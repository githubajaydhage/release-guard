import { button, scene } from './scene.mjs';
const $ = id => document.getElementById(id), el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const svg = (tag, at, text) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); if (text) n.textContent = text; return n; };
const data = await (await fetch('releases.json')).json(), n = x => x.toLocaleString('en'), errors = data.releases.find(r => r.id === 'errors');
$('title').textContent = `The same bad release: ${n(errors.plain.bad)} visitors hit without the guard, ${n(errors.guarded.bad)} with it.`;
function ending(r, way) {
  const e = r.ended;
  if (!e) return 'It was still going on when we stopped watching.';
  if (e.how === 'back') return `The guard took it back after ${e.seconds} seconds. ${r.pods === 1 ? 'Only one pod in ten' : `${r.pods} of 10 pods`} ever ran it.`;
  if (e.how === 'stuck') return `Kubernetes gave up after ${e.seconds} seconds and left the release half done. The old version kept working.`;
  return `Every pod had it after ${e.seconds} seconds.` + (r.last ? ' Visitors were still hit when we stopped watching, and it goes on until somebody notices.' : way === 'guarded' ? ' The guard looked twice and let it pass.' : '');
}
function chart(r, top) {
  const w = 560, h = 170, step = (w - 40) / data.seconds, s = svg('svg', { class: 'chart', viewBox: `0 0 ${w} ${h + 24}`, role: 'img', 'aria-label': `Visitors with a bad experience, second by second. ${n(r.bad)} in total.` }), x = i => 36 + i * step;
  for (let i = 0; i < r.perSecond.length; i++) { const y = r.perSecond[i] / top * (h - 18); if (y) s.append(svg('rect', { class: 'bars', x: x(i).toFixed(1), y: (h - y).toFixed(1), width: (step * .8).toFixed(1), height: y.toFixed(1) })); }
  s.append(svg('line', { class: 'base', x1: 36, x2: w, y1: h, y2: h }), svg('line', { class: 'mark', x1: x(data.at), x2: x(data.at), y1: 0, y2: h }), svg('text', { x: x(data.at) + 6, y: 11 }, 'release'), svg('text', { x: 0, y: 22 }, String(top)), svg('text', { x: 0, y: h }, '0'), svg('text', { x: 36, y: h + 18 }, '0 s'), svg('text', { x: w, y: h + 18, 'text-anchor': 'end' }, `${data.seconds} s`));
  return s;
}
// The same release as a picture: ten pods, and visitors who come in every second. Red squares are visitors who were hit.
function picture(host, r, way) {
  const x = r[way], e = x.ended, end = data.at + (e?.seconds ?? data.seconds), fine = r.id === 'good', view = scene(host, `Ten pods of the shop, ${way === 'plain' ? 'released as usual' : 'released with the guard'}`, (m, narrow) => {
    m.size(...(narrow ? [360, 190] : [860, 170])); const at = narrow ? [30, 66] : [50, 80]; m.icon('person', ...at, 32); m.text(at[0] - 25, at[1] + 34, 'Visitors', 'small');
    const hit = m.text(narrow ? 112 : 690, narrow ? 172 : 88, '0', 'big'); m.text(narrow ? 205 : 690, narrow ? 168 : 112, 'visitors hit', 'small');
    return { people: at, hit, pods: Array.from({ length: 10 }, (_, i) => narrow ? m.pod(126 + i % 5 * 52, 44 + (i / 5 | 0) * 58, '1', '', 36) : m.pod(250 + i % 5 * 90, 50 + (i / 5 | 0) * 70, '1', '', 42)) };
  });
  const pods = t => { if (t < data.at) return 0; if (e?.how === 'stuck') return 3; if (e?.how === 'back') return t < end ? 1 : 0; const q = (t - data.at) / (end - data.at || 1); return way === 'plain' ? Math.min(10, Math.ceil(q * 10)) : q < 0.45 ? 1 : q < 0.95 ? 5 : 10; };
  view.note.textContent = ending(r[way], way);
  return () => view.run(async (p, w) => {
    let hit = 0, due = 0.9, was = 0; p.say('Every pod runs the old version, and visitors are happy.');
    for (let t = 0; t < x.perSecond.length; t++) {
      const now = pods(t); if (now !== was) { w.pods.forEach((q, i) => q.set(i < now ? fine ? 'new' : 'bad' : '', i < now ? '2' : '1')); if (!was) p.say(way === 'plain' ? 'The new version replaces one pod after the other.' : 'One pod gets the new version. The guard counts errors and slow answers.'); else if (now > was && way === 'guarded') p.say('It looks healthy, so more pods get it.'); was = now; }
      due += x.perSecond[t] / (x.visitors / x.perSecond.length); const bad = due >= 1; if (bad) due--; hit += x.perSecond[t]; w.hit.textContent = n(hit);
      const pod = w.pods[bad && now ? Math.random() * now | 0 : Math.random() * 10 | 0].at; p.fly([w.people, pod]).then(() => p.fly([pod, w.people], bad ? 'bad' : 'ok')).catch(() => {}); await p.wait(120);
      if (t === Math.round(end)) p.say(ending(x, way));
    }
    await p.wait(1200); p.say(ending(x, way));
  });
}
function show(r, b) {
  document.querySelectorAll('#pick button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const top = Math.max(10, Math.ceil(Math.max(...r.plain.perSecond, ...r.guarded.perSecond) / 10) * 10);
  const host = {}; $('ways').replaceChildren(...[['plain', 'As usual'], ['guarded', 'With the guard']].map(([way, title]) => { const x = r[way]; return el('section', 'plate way', el('h2', '', title), el('b', `big ${x.bad > 5 ? 'bad' : 'ok'}`, n(x.bad)), el('p', '', `of ${n(x.visitors)} visitors got an error or waited longer than half a second.`), host[way] = el('div', 'scene bare'), chart(x, top)); }));
  const plays = ['plain', 'guarded'].map(way => picture(host[way], r, way)); $('go').replaceChildren(button('Release it now', () => plays.forEach(play => play()), ''), `Watch ${data.seconds} seconds in ${Math.round(data.seconds * 0.12)}. Both sides get the same version.`);
}
for (const r of data.releases) { const b = el('button', '', r.title); b.type = 'button'; b.onclick = () => show(r, b); $('pick').append(b); }
show(data.releases[0], $('pick').firstChild);
$('made').textContent = `Measured on ${new Date(data.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} on Kubernetes ${data.kubernetes}. It runs again with every change to the code and every week.`;
