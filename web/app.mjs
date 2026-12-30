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
  const w = 560, h = 170, step = (w - 40) / data.seconds, s = svg('svg', { viewBox: `0 0 ${w} ${h + 24}`, role: 'img', 'aria-label': `Visitors with a bad experience, second by second. ${n(r.bad)} in total.` }), x = i => 36 + i * step;
  for (let i = 0; i < r.perSecond.length; i++) { const y = r.perSecond[i] / top * (h - 18); if (y) s.append(svg('rect', { class: 'bars', x: x(i).toFixed(1), y: (h - y).toFixed(1), width: (step * .8).toFixed(1), height: y.toFixed(1) })); }
  s.append(svg('line', { class: 'base', x1: 36, x2: w, y1: h, y2: h }), svg('line', { class: 'mark', x1: x(data.at), x2: x(data.at), y1: 0, y2: h }), svg('text', { x: x(data.at) + 6, y: 11 }, 'release'), svg('text', { x: 0, y: 22 }, String(top)), svg('text', { x: 0, y: h }, '0'), svg('text', { x: 36, y: h + 18 }, '0 s'), svg('text', { x: w, y: h + 18, 'text-anchor': 'end' }, `${data.seconds} s`));
  return s;
}
function show(r, b) {
  document.querySelectorAll('#pick button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const top = Math.max(10, Math.ceil(Math.max(...r.plain.perSecond, ...r.guarded.perSecond) / 10) * 10);
  $('ways').replaceChildren(...[['plain', 'As usual'], ['guarded', 'With the guard']].map(([way, title]) => { const x = r[way]; return el('section', 'plate way', el('h2', '', title), el('b', `big ${x.bad > 5 ? 'bad' : 'ok'}`, n(x.bad)), el('p', '', `of ${n(x.visitors)} visitors got an error or waited longer than half a second.`), chart(x, top), el('p', '', ending(x, way))); }));
}
for (const r of data.releases) { const b = el('button', '', r.title); b.type = 'button'; b.onclick = () => show(r, b); $('pick').append(b); }
show(data.releases[0], $('pick').firstChild);
$('made').textContent = `Measured on ${new Date(data.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} on Kubernetes ${data.kubernetes}. It runs again with every change and every week.`;
