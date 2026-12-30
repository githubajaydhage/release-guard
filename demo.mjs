// Releases four versions of a shop, once as usual and once with the guard, while 50 visitors a second come in.
// Usage: node demo.mjs, or node demo.mjs errors good for some of them (needs a cluster you can throw away, with the image shop:demo loaded)
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const SECONDS = 130, AT = 10, RELEASES = [
  { id: 'errors', title: 'One request in five fails', set: ['ERRORS=20'], why: /no-errors/ },
  { id: 'slow', title: 'Every page takes 0.7 seconds longer', set: ['SLOW=700'], why: /not-slow/ },
  { id: 'crash', title: 'The new version does not start', set: ['CRASH=1'], why: /timed out progressing/ },
  { id: 'good', title: 'The new version is fine', set: ['VERSION=2'] }].filter(r => process.argv.length < 3 || process.argv.includes(r.id));
const sleep = ms => new Promise(r => setTimeout(r, ms)), file = name => new URL(`k8s/${name}.yaml`, import.meta.url).pathname;
const k = (args, input) => { const r = spawnSync('kubectl', args, { input, encoding: 'utf8', maxBuffer: 1e9 }); if (r.status !== 0) throw new Error(`kubectl ${args.join(' ')}: ${r.stderr.slice(0, 600)}`); return r.stdout.trim(); };
const KIND = { plain: 'deployment', guarded: 'rollouts.argoproj.io' };
const state = way => JSON.parse(k(['get', KIND[way], 'shop', '-n', 'shop', '-o', 'json']));
const ready = async way => { for (let i = 0; i < 240; i++) { const s = state(way); if (s.status?.availableReplicas === 10 && s.status.updatedReplicas === 10 && (way === 'plain' || s.status.phase === 'Healthy')) return; await sleep(500); } throw new Error('the shop does not get ready'); };

async function release(way, set) {
  for (const w of ['plain', 'guarded']) k(['delete', '-f', file(w), '--ignore-not-found', '--wait']);
  k(['apply', '-f', file(way)]); await ready(way); await sleep(3000);
  let out = ''; const visitors = spawn('kubectl', ['run', 'visitors', '-n', 'shop', '--rm', '-i', '--quiet', '--restart=Never', '--image=docker.io/library/shop:demo', '--image-pull-policy=Never', '--', 'visit', 'http://shop/', String(SECONDS)]);
  visitors.stdout.on('data', d => { out += d; }); const done = new Promise(r => visitors.on('close', r));
  for (let i = 0; i < 60 && k(['get', 'pod', 'visitors', '-n', 'shop', '--ignore-not-found', '-o', 'jsonpath={.status.phase}']) !== 'Running'; i++) await sleep(250);
  await sleep(AT * 1000);
  const [name, value] = set[0].split('='), patch = [{ op: 'replace', path: '/spec/template/spec/containers/0/env', value: [{ name: 'VERSION', value: '2' }, ...(name === 'VERSION' ? [] : [{ name, value }])] }];
  const start = Date.now(); k(['patch', KIND[way], 'shop', '-n', 'shop', '--type=json', '-p', JSON.stringify(patch)]);
  let ended = null, pods = 0; // how it ended, and on how many pods visitors met the new version
  while (visitors.exitCode === null) {
    const s = state(way); pods = Math.max(pods, s.status.updatedReplicas || 0);
    if (!ended && Date.now() - start > 4000) {
      const all = s.status.updatedReplicas === 10 && s.status.availableReplicas === 10;
      const text = way === 'plain' ? (s.status.conditions.some(c => c.type === 'Progressing' && c.status === 'False') ? 'stuck' : all && 'everywhere') : (s.status.phase === 'Degraded' ? 'back' : s.status.phase === 'Healthy' && all && 'everywhere');
      if (text) ended = { how: text, seconds: Math.round((Date.now() - start) / 1000), why: (s.status.message || '').slice(0, 300) };
    }
    await sleep(500);
  }
  await done;
  const seconds = JSON.parse(out.slice(out.indexOf('['))), sum = key => seconds.reduce((n, s) => n + s[key], 0);
  const result = { visitors: sum('good') + sum('bad'), bad: sum('bad'), last: seconds.slice(-10).reduce((n, s) => n + s.bad, 0) > 5, pods, ended, perSecond: seconds.map(s => s.bad) };
  console.log(way, set[0], JSON.stringify({ ...result, perSecond: undefined })); return result;
}
const releases = [];
for (const r of RELEASES) releases.push({ id: r.id, title: r.title, plain: await release('plain', r.set), guarded: await release('guarded', r.set) });
writeFileSync(new URL('web/releases.json', import.meta.url), JSON.stringify({ date: new Date().toISOString().slice(0, 10), kubernetes: JSON.parse(k(['version', '-o', 'json'])).serverVersion.gitVersion, at: AT, seconds: SECONDS, releases }) + '\n');
// The guard has to stop the bad versions for the right reason, and must not stand in the way of a good one
const wrong = releases.filter((r, i) => { const { how, why } = r.guarded.ended || {}, bad = RELEASES[i].why; return bad ? how !== 'back' || !bad.test(why) : how !== 'everywhere'; }).map(r => r.id);
if (wrong.length) { console.error('The guard decided wrongly:', wrong.join(', ')); process.exit(1); }
