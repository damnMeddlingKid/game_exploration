// The machine: the reader's pipeline, as a list of stages, and the map of it on top of every page.
//
// The worker sends a `trace` with every frame: what each of the reader's functions
// returned for every corner, for one followed corner, and for one followed pixel.
// The map on top shows it in small pictures, and ride.js lets you travel through it.

// In the order the data travels, which is not the order of the chapters.
const STAGES = [
  { id: 'corner', label: 'Corners' },
  { id: 'world', chapter: 2, fn: 'localToWorld' },
  { id: 'view', chapter: 3, fn: 'worldToView' },
  { id: 'project', chapter: 1, fn: 'project' },
  { id: 'sides', chapter: 4, fn: 'edge' },
  { id: 'triangles', chapter: 5, fn: 'insideTriangle' },
  { id: 'depth', chapter: 7, fn: 'isClosest' },
  { id: 'texture', chapter: 8, fn: 'pixelUV' },
  { id: 'shade', chapter: 6, fn: 'brightness' },
];
const EYE = { id: 'eye', label: 'Your eye' };
const stopsOf = (n) => [...STAGES.filter((s) => !s.chapter || s.chapter <= n), EYE];
const isPixelStage = (id) => ['sides', 'triangles', 'depth', 'texture', 'shade'].includes(id);

const tint = (rgb, alpha = 1) => `rgb(${rgb.map(Math.round).join(' ')} / ${alpha})`;

// ---------- numbers ----------

const pointAt = (trace, id, i = trace.follow.corner) => {
  const list = trace.objects[trace.follow.object].points[id];
  return list && [...list.slice(i * 3, i * 3 + (id === 'project' ? 2 : 3))];
};
const xyz = (p, digits = 1) => p.map((v, i) => `<b class="${'xyz'[i]}">${Number.isFinite(v) ? $n(v, digits) : '?'}</b>`).join(' ');

// What one stage says about the followed corner or pixel, as short HTML.
function saying(trace, id) {
  const p = pointAt(trace, id);
  if (p) return `(${xyz(p, id === 'project' ? 0 : 1).replaceAll('</b> <b', '</b>, <b')})`;
  if (id === 'sides' && trace.scores) return trace.scores.map((s) => `<b class="${s > 0 ? 'y' : s < 0 ? 'x' : ''}">${s > 0 ? '+' : s < 0 ? '\u2212' : '0'}</b>`).join(' ');
  if (id === 'triangles') return trace.inside ? '<b class="y">inside</b>' : trace.follow.tri ? '<b class="x">outside</b>' : 'nobody';
  if (!trace.follow.tri) return '\u2013';
  if (id === 'depth' && trace.depth) return `<b class="z">${$n(trace.depth, 2)}</b> away`;
  if (id === 'texture') return trace.uv ? `<b class="x">${$n(trace.uv.u, 2)}</b> <b class="y">${$n(trace.uv.v, 2)}</b>` : 'plain';
  if (id === 'shade') return `\u00d7 <b>${$n(trace.light, 2)}</b>`;
  return '';
}

// ---------- the map ----------

// One thin row on top: the names of all the pieces, from the world on the left to your eye on the right, with
// a rail under them. Points roll along it, and fall out where a piece is missing. Point at a name to see what the
// data looks like there, and click it to ride there in the picture. The rail can be dragged, too.
class Strip {
  constructor(el) {
    this.el = el;
    el.innerHTML = `<div class="row"></div><canvas class="flow" aria-hidden="true"></canvas>
      <button type="button" class="you" role="slider" aria-label="Where you are on the way from the corners to your eye" aria-valuemin="0"></button>
      <div class="peek" hidden><canvas width="416" height="312"></canvas><p></p></div>`;
    [this.row, this.canvas, this.you, this.card] = el.children;
    this.small = Stage.bare(this.card.firstChild);
    this.packets = [];
    this.cells = [];
    this.wait = 0;
    addEventListener('resize', () => this.measure());
    document.fonts?.ready.then(() => this.measure());
    this.riding();
    this.peeking();
    let last = 0;
    const loop = (now) => { this.flow(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
    if (!CALM) requestAnimationFrame(loop);
  }

  clear() { this.cells = []; this.trace = null; this.row.innerHTML = ''; this.peek(null); }

  // n: this page's chapter, or 8. passed: (chapter) => done? ride: the Ride on this page.
  set({ n, current, passed, ride }) {
    this.ride = ride;
    this.n = n;
    this.trace = null;
    this.packets = [];
    this.peek(null);
    this.row.innerHTML = [...STAGES, EYE].map((s) => {
      const c = s.chapter && CHAPTERS[s.chapter - 1];
      const kind = !c || passed(c) ? 'built' : c.id === current ? 'hole' : s.chapter > n ? 'yet' : 'ours';
      return `<button type="button" class="cell ${kind} ${c && c.id === current ? 'here' : ''}" data-stage="${s.id}"><span class="name">${c ? c.step : s.label}</span></button>`;
    }).join('');
    this.cells = [...this.row.children].map((el) => ({ id: el.dataset.stage, el }));
    this.move(ride.s, null);
    this.measure();
  }

  // A new frame. The card is the only thing here that shows it.
  show(trace, final) {
    this.trace = trace;
    this.final = final;
    if (this.peeked) this.picture();
  }

  // ---------- the card under a name ----------

  peeking() {
    this.row.addEventListener('pointerover', (e) => { const cell = e.pointerType === 'mouse' && e.target.closest('.cell'); if (cell) this.peek(cell.dataset.stage); });
    this.row.addEventListener('pointerleave', () => { if (!TOUCH) this.peek(null); });
    this.row.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) this.peek(e.target.dataset.stage); });
    this.row.addEventListener('focusout', () => this.peek(null));
    addEventListener('pointerdown', (e) => { if (!this.row.contains(e.target)) this.peek(null); });
  }
  peek(id) {
    this.peeked = id;
    this.card.hidden = !id;
    if (!id) return;
    const cell = this.cells.find((c) => c.id === id), s = STAGES.find((k) => k.id === id) || EYE, kind = ['hole', 'yet', 'ours'].find((k) => cell.el.classList.contains(k));
    this.card.lastChild.innerHTML = !s.chapter ? (id === 'eye' ? 'The finished picture' : 'Where it all starts: lists of corners')
      : { hole: `Your <code>${s.fn}</code> goes here. That's this chapter.`, yet: `Chapter ${s.chapter} puts a piece here.`, ours: `Our <code>${s.fn}</code>, until you finish chapter ${s.chapter}.` }[kind] || `Your <code>${s.fn}</code>, from chapter ${s.chapter}`;
    const wide = this.card.offsetWidth / 2, box = this.el.getBoundingClientRect();
    this.card.style.left = `${clamp(cell.x, wide + 8 - box.left, innerWidth - box.left - wide - 8)}px`;
    this.picture();
  }
  picture() {
    const { small, trace, peeked: id } = this, i = trace ? stopsOf(trace.chapter).findIndex((s) => s.id === id) : -1;
    const drawn = i >= 0 && (id === 'eye' || !isPixelStage(id) || trace.thumbs[id]);
    small.canvas.hidden = !drawn;
    if (!drawn) return;
    if (id === 'eye') { small.g.setTransform(1, 0, 0, 1, 0, 0); return small.g.drawImage(this.final, 0, 0, 416, 312); }
    small.g.setTransform(2, 0, 0, 2, 0, 0);
    const at = poseAt(trace, i);
    small.size = [208, 156];
    small.shot({ ...at.pose, dist: at.pose.dist * 0.94 }, () => drawJourney(small, trace, at, { small: true, final: this.final, ratio: 2 }), 208, 156);
  }

  // ---------- riding ----------

  // Where the stops of the ride are on the rail: { id, x }
  get stops() { return this.ride.stops.map((s) => this.cells.find((c) => c.id === s.id)); }

  // The traveller is at stop s.
  move(s, id) {
    this.s = s;
    if (!this.cells.length) return;
    for (const c of this.cells) c.el.classList.toggle('looking', c.id === id);
    this.el.classList.toggle('away', id !== null);
    this.you.setAttribute('aria-valuemax', this.ride.end);
    this.you.setAttribute('aria-valuenow', s.toFixed(1));
    this.you.setAttribute('aria-valuetext', this.stops[Math.round(s)].el.textContent);
    this.place();
  }
  place() {
    if (!this.ride || !this.cells[0]?.x) return;
    const k = Math.floor(this.s), [a, b] = [this.stops[k], this.stops[k + 1]];
    if (a) this.you.style.transform = `translate(${b ? mix(a.x, b.x, this.s - k) : a.x}px, ${this.y}px)`;
  }

  // Drag along the map, or click a stop.
  riding() {
    let from = null, moved = false;
    this.el.addEventListener('pointerdown', (e) => { from = e.clientX; moved = false; });
    this.el.addEventListener('pointermove', (e) => {
      if (from === null || !e.buttons || !this.ride?.trace) return;
      if (!moved && Math.abs(e.clientX - from) < 6) return;
      if (!moved) { moved = true; this.el.setPointerCapture(e.pointerId); this.ride.stopTour(); this.ride.goal = null; this.peek(null); }
      const x = e.clientX - this.el.getBoundingClientRect().left, { stops } = this;
      let i = stops.findIndex((c) => c.x > x);
      if (i < 0) i = stops.length;
      const [a, b] = [stops[i - 1], stops[i]];
      this.ride.jump(!a ? 0 : !b ? this.ride.end : i - 1 + (x - a.x) / (b.x - a.x));
    });
    this.el.addEventListener('pointerup', () => { // let go, and it settles at the nearest stop
      if (moved) this.ride.go(Math.round(this.ride.s), 2);
      from = null;
    });
    this.el.addEventListener('pointercancel', () => { from = null; });
    this.el.addEventListener('click', (e) => {
      const cell = !moved && e.target.closest('.cell');
      if (cell) { this.peek(cell.dataset.stage); this.ride.lookAt(cell.dataset.stage); }
      moved = false;
    });
    this.you.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (d) { e.preventDefault(); this.ride.stopTour(); this.ride.step(d); }
    });
  }

  // A function passed: its piece drops into the machine, and a burst of data runs through it.
  snap(id) {
    const el = this.cells.find((c) => c.id === id)?.el;
    if (el) {
      el.classList.remove('hole', 'ours');
      el.classList.add('built', 'snap');
      setTimeout(() => el.classList.remove('snap'), 900);
    }
    this.packets = [];
    this.wait = 0.7;
    this.burst = 9;
    if (CALM) this.flow(0);
  }

  measure() {
    const box = this.el.getBoundingClientRect(), ratio = this.ratio = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = box.width * ratio;
    this.canvas.height = (box.height + 60) * ratio;
    this.canvas.style.height = `${box.height + 60}px`;
    this.el.classList.toggle('compact', box.width < 640); // then only the name of this chapter fits
    this.y = box.height - 9;
    for (const c of this.cells) {
      const r = c.el.getBoundingClientRect();
      c.x = r.left + r.width / 2 - box.left;
      c.half = Math.min(r.width / 2, 24);
    }
    this.place();
    if (CALM) this.flow(0); // just the rail
  }

  // The rail, and the data on it. Corners roll along. After Project three of them travel as a triangle,
  // and inside the triangle stage it turns into pixels, which take on their color as they go.
  flow(dt) {
    if (!this.cells.length || document.hidden) return;
    const g = this.canvas.getContext('2d'), { cells, trace, y } = this;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const at = (id) => cells.find((c) => c.id === id);
    const hole = cells.find((c) => c.el.classList.contains('hole'));
    const [start, end] = [cells[0].x, cells[cells.length - 1].x];
    const line = (from, to, dash) => { g.setLineDash(dash); g.beginPath(); g.moveTo(from, y); g.lineTo(to, y); g.stroke(); g.setLineDash([]); };
    g.lineWidth = 3;
    g.strokeStyle = '#6d5f91';
    if (hole) { line(start, hole.x - hole.half, []); line(hole.x + hole.half, end, [3, 5]); } else line(start, end, []);
    // A dot for every piece: full once it is there.
    for (const c of cells) {
      if (c === hole) continue;
      const yet = c.el.classList.contains('yet'), ours = c.el.classList.contains('ours');
      g.beginPath(); g.arc(c.x, y, 4, 0, 7);
      g.fillStyle = yet || ours ? '#2a2140' : '#cfc6e2'; g.fill();
      g.strokeStyle = yet ? '#6d5f91' : '#cfc6e2'; g.lineWidth = 1.5; g.stroke();
    }
    if (!trace) return;
    this.wait -= dt;
    if (this.quiet) this.packets = [];
    else if (this.wait < 0) {
      this.wait = this.burst > 0 ? 0.16 : 1.1;
      this.burst -= 1;
      this.packets.push({ x: start, y: 0, vy: 0 });
    }
    const past = (id, x) => x > at(id).x;
    for (const p of this.packets) {
      const cell = cells.find((c) => p.x < c.x + c.half);
      if (cell && cell !== p.cell) {
        p.cell = cell;
        if (this.burst > 0) { cell.el.classList.add('hit'); setTimeout(() => cell.el.classList.remove('hit'), 220); }
      }
      // The missing piece: everything that gets here falls out of the machine.
      if (hole && p.x > hole.x - hole.half && !p.vy) p.vy = 20;
      if (p.vy) { p.vy += 420 * dt; p.y += p.vy * dt; p.x += 26 * dt; } else p.x += 95 * dt;
      g.globalAlpha = Math.max(0, p.vy ? 1 - p.y / 50 : Math.min(1, (end - p.x) / 14));
      const [px, py] = [p.x, y + p.y];
      if (this.n >= 5 && past('triangles', p.x)) {
        g.fillStyle = tint((past('shade', p.x) && trace.rgb) || (past('texture', p.x) && trace.plain) || [255, 92, 157]);
        for (let i = 0; i < 4; i++) g.fillRect(px + ((i % 2) - 0.5) * 6 - 2.5, py + ((i >> 1) - 0.5) * 6 - 2.5, 5, 5);
      } else {
        g.fillStyle = '#ff5c9d';
        g.beginPath();
        if (past('project', p.x) && this.n >= 4) { g.moveTo(px - 6, py + 5); g.lineTo(px, py - 6); g.lineTo(px + 6, py + 5); } else g.arc(px, py, 4.5, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    this.packets = this.packets.filter((p) => p.x < end && p.y < 50);
  }
}
