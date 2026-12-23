// The workbench around the reader's function: what is on the picture, what goes in and what comes out.
//
// With every frame the worker compares the reader's function with the right one, in the same places
// at the same moment (see `compare` in runtime.js). That gives a list of marks:
//   { at, got, color, wanted, ok, call: { inputs, answer, seen }, want }
// A ring shows where a dot should be, or which color a pixel should have. The dot is what the reader's code made of it.

const showColor = (c) => `rgb(${c.map((v) => Math.round(Math.min(255, v))).join()})`;

class Marks {
  constructor(stage, onPick) {
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('viewBox', '0 0 480 360');
    this.svg.setAttribute('class', 'marks');
    this.svg.innerHTML = '<path class="ghost"/><g></g>';
    [this.ghost, this.list] = this.svg.children;
    stage.append(this.svg);
    this.items = [];
    this.onPick = onPick;
    this.focus = 0;
  }

  // New code was loaded: dots glide from where they were to their new places.
  changed() { for (const m of this.items) m.from = m.now; }

  clear() { this.list.innerHTML = ''; this.ghost.removeAttribute('d'); this.items = []; }

  show(marks, dt, ghost) {
    if (ghost) this.ghost.setAttribute('d', ghost.map(([a, b, c, d]) => `M${a} ${360 - b}L${c} ${360 - d}`).join(''));
    if (this.items.length !== marks.length) {
      this.list.innerHTML = marks.map((_, i) => `<g data-i="${i}"><line/><path class="off"/><circle class="under" r="13"/><circle class="ring" r="13"/><circle class="got" r="6.5"/><circle class="hit" r="24"/></g>`).join('');
      this.items = marks.map((_, i) => ({ el: this.list.children[i], away: { x: 0, y: 0 } }));
      this.items.forEach((m, i) => { m.el.querySelector('.hit').onclick = () => { this.focus = i; this.onPick?.(); }; });
    }
    // Stay with one mark until it is right, then go on to one that isn't.
    if (marks[this.focus]?.ok !== false) this.focus = Math.max(0, marks.findIndex((m) => !m.ok));
    marks.forEach((m, i) => {
      this.items[i].ok = m.ok;
      const item = this.items[i], [line, off, under, ring, got] = item.el.children;
      item.el.hidden = !m.at;
      item.el.style.display = m.at ? '' : 'none';
      if (!m.at) return;
      const at = { x: m.at.x, y: 360 - m.at.y };
      const pixel = Boolean(m.wanted);
      const real = m.got ? { x: clamp(m.got.x, -9999, 9999), y: clamp(360 - m.got.y, -9999, 9999) } : { x: 240, y: 420 };
      if (item.from) { item.away = { x: item.from.x - real.x, y: item.from.y - real.y }; item.from = null; }
      const k = CALM || Math.hypot(item.away.x, item.away.y) > 2000 ? 0 : Math.exp(-7 * dt);
      item.away = { x: item.away.x * k, y: item.away.y * k };
      const p = item.now = { x: real.x + item.away.x, y: real.y + item.away.y };
      // A dot outside the picture waits at the edge, as an arrow.
      const q = { x: clamp(p.x, 10, 470), y: clamp(p.y, 10, 350) };
      const lost = !pixel && (Math.abs(p.x - q.x) > 4 || Math.abs(p.y - q.y) > 4);
      const landed = m.ok && (pixel || Math.hypot(p.x - at.x, p.y - at.y) < 3);
      item.el.setAttribute('class', `${landed ? 'ok' : ''} ${i === this.focus && !m.ok ? 'focus' : ''} ${pixel ? 'pixel' : ''} ${m.square ? 'square' : ''}`);
      for (const c of [under, ring, item.el.lastChild]) { c.setAttribute('cx', at.x); c.setAttribute('cy', at.y); }
      got.setAttribute('cx', q.x); got.setAttribute('cy', q.y);
      got.style.display = lost ? 'none' : '';
      off.style.display = lost ? '' : 'none';
      if (lost) off.setAttribute('d', `M8 0L-7 -7L-3 0L-7 7Z`), off.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${(Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI})`);
      ring.style.stroke = pixel ? showColor(m.wanted) : '';
      got.style.fill = pixel ? showColor(m.color) : '';
      got.setAttribute('r', pixel ? 10.5 : 6.5);
      if (!pixel) for (const [k2, v] of Object.entries({ x1: q.x, y1: q.y, x2: at.x, y2: at.y })) line.setAttribute(k2, v);
      line.style.display = pixel ? 'none' : '';
    });
  }
}

// ---------- numbers, as the reader would write them ----------

function wrote(v) {
  if (v === undefined || v === null) return '?';
  if (typeof v === 'number') return Number.isFinite(v) ? $n(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2) : v > 0 ? 'Infinity' : String(v);
  if (typeof v !== 'object') return escapeHtml(String(v));
  const keys = Object.keys(v);
  return keys[0] === 'x' ? `(${keys.map((k) => `<b class="${k}">${wrote(v[k])}</b>`).join(', ')})`
    : `${keys.map((k) => `<b class="${{ u: 'x', v: 'y', z: 'z' }[k] || ''}">${k} ${wrote(v[k])}</b>`).join('&ensp;')}`;
}

// The inputs of one call. Only the parts of an object that the function uses.
function wroteInputs(inputs) {
  const out = [];
  for (const [name, v] of Object.entries(inputs)) {
    if (v?.position) { out.push([`${name}.position`, v.position]); if ('angle' in v) out.push([`${name}.angle`, v.angle % 6.2832]); }
    else out.push(name === 'saved' ? ['its slot in depthBuffer', v ?? Infinity] : [name, v]);
  }
  return out.map(([name, v]) => `<span>${name} <u>${wrote(v)}</u></span>`).join(' ');
}

// ---------- what if ----------

// Finds `from` in someone's own code, whatever the spacing and variable names, and puts `to` there.
function adapt(code, from, to) {
  for (const text of Array.isArray(from) ? from : [from]) {
    let find = text;
    if (typeof text === 'string') {
      const met = new Set();
      find = new RegExp(text.match(/\$?\w+|[^\s\w]/g).map((t) => {
        if (t[0] !== '$') return t.replace(/[^\w]/g, '\\$&');
        const name = t.slice(1), again = met.has(name);
        met.add(name);
        return again ? `\\k<${name}>` : `(?<${name}>\\w+)`;
      }).join('\\s*').replace(/^(?=\w)/, '(?<![\\w.])'), 'g');
    }
    let at = -1;
    const out = code.replace(find, (...all) => {
      const names = typeof all.at(-1) === 'object' ? all.at(-1) : {};
      const where = all.find((v) => typeof v === 'number');
      if (/\/\/.*$/.test(code.slice(0, where).split('\n').pop())) return all[0]; // inside a comment
      if (at < 0) at = where;
      return to.replace(/\$(\w+)/g, (_, name) => names[name] || name);
    });
    if (at >= 0) return { code: out, line: code.slice(0, at).split('\n').length };
  }
  return null;
}

// The what-ifs of a chapter, in the reader's own code. If their code is too different, in ours.
function whatIfsFor(chapter, code) {
  const lines = code.split('\n'), taken = new Set();
  return WHAT_IFS[chapter.id].map(([from, to, question, said], i) => {
    const own = adapt(code, from, to);
    // The button goes next to that line, or lower if there is no room. On a phone it goes under the code.
    let spot = own?.line || 1;
    if (innerWidth <= 560) spot = lines.length + 1 + i * 1.2;
    else while (taken.has(spot) || (lines[spot - 1] || '').length > 32) spot++;
    taken.add(spot);
    return { i, question, said, spot, ...(own || { ...adapt(chapter.solution, from, to), ours: true }) };
  });
}

// ---------- a stick to walk with ----------

// Drag the knob, or give it focus and use the arrow keys. push({ x, y }) gets -1 to 1 on both axes.
function addStick(stage, label, upDown, push) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `stick${upDown ? ' updown' : ''}`;
  b.innerHTML = '<i></i>';
  b.title = label;
  b.setAttribute('aria-label', `${label}. Drag it, or use the arrow keys.`);
  stage.append(b);
  const held = new Set();
  const set = (x, y) => { if (upDown) x = 0; b.firstChild.style.transform = `translate(${x * 16}px, ${-y * 16}px)`; push({ x, y }); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove', (e) => {
    if (!b.hasPointerCapture(e.pointerId)) return;
    const r = b.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left - r.width / 2) / 26, (r.top + r.height / 2 - e.clientY) / 26];
    const long = Math.max(1, Math.hypot(x, y));
    set(x / long, y / long);
  });
  b.addEventListener('lostpointercapture', () => set(0, 0));
  const keys = (e, on) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (on) held.add(e.key); else held.delete(e.key);
    set(held.has('ArrowRight') - held.has('ArrowLeft'), held.has('ArrowUp') - held.has('ArrowDown'));
  };
  b.addEventListener('keydown', (e) => keys(e, true));
  b.addEventListener('keyup', (e) => keys(e, false));
  b.addEventListener('blur', () => { held.clear(); set(0, 0); });
}

// ---------- passing ----------

// The finished picture shrinks into its hole in the machine.
function flyInto(canvas, hole) {
  if (CALM || !hole) return Promise.resolve();
  const from = canvas.getBoundingClientRect(), to = hole.getBoundingClientRect();
  if (from.bottom < 0 || from.top > innerHeight || !to.width) return Promise.resolve();
  const ghost = newCanvas(480, 360);
  ghost.getContext('2d').drawImage(canvas, 0, 0);
  ghost.className = 'flying';
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(ghost);
  const [dx, dy, k] = [to.left - from.left, to.top - from.top, to.width / from.width];
  const move = (x, y, s, turn) => `translate(${x}px, ${y}px) scale(${s}) rotate(${turn}deg)`;
  return ghost.animate([
    { transform: move(0, 0, 1, 0), easing: 'ease-out' },
    { transform: move(from.width * 0.14, from.height * 0.12, 0.72, -3), offset: 0.3, easing: 'cubic-bezier(.6, 0, .8, .6)' },
    { transform: move(dx, dy, k, 0) },
  ], { duration: 950 }).finished.then(() => ghost.remove());
}
