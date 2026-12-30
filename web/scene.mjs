// A small moving picture: boxes, pods, and dots that travel between them. Each page tells its own story with it.
const still = matchMedia('(prefers-reduced-motion:reduce)'), STOP = {}, ICONS = {
  person: 'M12 2.500a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400zM2.500 22c0-5 4.200-8 9.500-8s9.500 3 9.500 8z',
  robot: 'M11 1.500h2V6h6a2.500 2.500 0 0 1 2.500 2.500v10A2.500 2.500 0 0 1 19 21H5a2.500 2.500 0 0 1-2.500-2.500v-10A2.500 2.500 0 0 1 5 6h6zM7 10.500v4h3v-4zm7 0v4h3v-4z',
  bell: 'M12 2a6 6 0 0 1 6 6v5l2.500 4.500h-17L6 13V8a6 6 0 0 1 6-6zM9.300 19h5.400a2.700 2.700 0 0 1-5.400 0z' };
const svg = (tag, at = {}, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); n.append(...kids); return n; };
export const button = (text, click, cls = 'quiet') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = () => click(b); return b; };

export function scene(host, label, draw) {
  const pic = svg('svg', { role: 'img', 'aria-label': label }), note = document.createElement('p'); note.className = 'say'; note.setAttribute('aria-live', 'polite'); host.append(pic, note);
  const text = (x, y, t, cls = '') => { const n = svg('text', { x, y, class: cls }); n.textContent = t; pic.append(n); return n; };
  const make = {
    text, size: (w, h) => pic.setAttribute('viewBox', `0 0 ${w} ${h}`),
    icon(name, x, y, size = 28) { const n = svg('path', { d: ICONS[name], class: 'icon', 'fill-rule': 'evenodd', transform: `translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})` }); pic.append(n); return n; },
    line: (...points) => pic.append(svg('polyline', { class: 'way', points: points.join(' ') })),
    box(x, y, w, h, title, sub = '') {
      const a = svg('text', { x: x + 11, y: y + 22 }), b = svg('text', { x: x + 11, y: y + 41, class: 'small' }), g = svg('g', { class: 'box' }, svg('rect', { x, y, width: w, height: h, rx: 5 }), a, b); a.textContent = title; b.textContent = sub; pic.append(g);
      return { x, y, w, h, at: [x + w / 2, y + h / 2], left: [x, y + h / 2], right: [x + w, y + h / 2], top: [x + w / 2, y], foot: [x + w / 2, y + h], state: s => g.setAttribute('class', 'box ' + s), sub: t => { b.textContent = t; }, title: t => { a.textContent = t; } };
    },
    pod(x, y, t = '', s = '', size = 28) {
      const l = svg('text', { x, y: y + 5 }), g = svg('g', {}, svg('rect', { x: x - size / 2, y: y - size / 2, width: size, height: size, rx: 4 }), l), set = (state = '', text = t) => { g.setAttribute('class', 'pod ' + state); l.textContent = text; }; set(s); pic.append(g);
      return { at: [x, y], set };
    } };
  let turn = 0, narrow = null, world, last;
  const build = () => { pic.replaceChildren(); world = draw(make, narrow); };
  const run = async story => {
    const mine = ++turn, check = () => { if (mine !== turn) throw STOP; }; last = story; build();
    const frames = (ms, each) => new Promise((ok, no) => { const start = performance.now(), step = now => { if (mine !== turn) return no(STOP); const q = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1; each(q); if (q < 1) requestAnimationFrame(step); else ok(); }; requestAnimationFrame(step); });
    const p = {
      say: t => { check(); note.textContent = t; },
      wait: async ms => { await new Promise(r => setTimeout(r, ms)); check(); },
      count: (from, to, ms, each) => frames(ms, q => each(from + (to - from) * q)),
      async fly(points, cls = '', ms) {
        check(); const parts = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), all = parts.reduce((a, b) => a + b, 0) || 1;
        const n = cls.includes('bad') ? svg('rect', { x: -5.5, y: -5.5, width: 11, height: 11, class: 'dot ' + cls }) : svg('circle', { r: cls.includes('large') ? 13 : 5.5, class: 'dot ' + cls }); pic.append(n);
        try { await frames(still.matches ? 250 : ms || all * 3, q => { if (still.matches) q = 1; let d = q * all, i = 0; while (i < parts.length - 1 && d > parts[i]) d -= parts[i++]; const [a, b] = [points[i], points[i + 1]], f = parts[i] ? d / parts[i] : 1; n.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * f} ${a[1] + (b[1] - a[1]) * f})`); }); } finally { n.remove(); }
      },
      stream(every, send) { let on = true; (async () => { while (on) { send().catch(() => {}); await p.wait(every); } })().catch(() => {}); return () => { on = false; }; } };
    try { await story(p, world); } catch (e) { if (e !== STOP) throw e; }
  };
  new ResizeObserver(() => { const now = host.clientWidth < 620; if (now === narrow) return; narrow = now; if (last) run(last); else build(); }).observe(host);
  narrow = host.clientWidth < 620; build();
  return { run, note };
}
// A row of buttons of which one is chosen
export function choose(host, names, pick) {
  const all = names.map((name, i) => button(name, b => { for (const x of all) x.setAttribute('aria-pressed', x === b); pick(i); })); host.append(...all); return all;
}
