// The machine: the reader's pipeline, as a list of stages, and the map of it on top of every page.
//
// The worker sends a `trace` with every frame: what each of the reader's functions
// returned for every corner, for one followed corner, and for one followed pixel.
// The map draws it small, and ride.js lets you travel through it.

// In the order the data travels, which is not the order of the chapters.
const STAGES = [
  { id: 'corner', label: 'Corners' },
  { id: 'world', chapter: 3, fn: 'localToWorld' },
  { id: 'view', chapter: 4, fn: 'worldToView' },
  { id: 'project', chapter: 2, fn: 'project' },
  { id: 'screen', chapter: 1, fn: 'toScreen' },
  { id: 'sides', chapter: 5, fn: 'edge' },
  { id: 'triangles', chapter: 6, fn: 'insideTriangle' },
  { id: 'depth', chapter: 8, fn: 'isClosest' },
  { id: 'texture', chapter: 9, fn: 'pixelUV' },
  { id: 'shade', chapter: 7, fn: 'brightness' },
];
const EYE = { id: 'eye', label: 'Your eye' };
const stopsOf = (n) => [...STAGES.filter((s) => !s.chapter || s.chapter <= n), EYE];
const isPixelStage = (id) => ['sides', 'triangles', 'depth', 'texture', 'shade'].includes(id);

const tint = (rgb, alpha = 1) => `rgb(${rgb.map(Math.round).join(' ')} / ${alpha})`;

// ---------- numbers ----------

const pointAt = (trace, id, i = trace.follow.corner) => {
  const list = trace.objects[trace.follow.object].points[id];
  return list && [...list.slice(i * 3, i * 3 + (id === 'project' || id === 'screen' || trace.chapter === 1 ? 2 : 3))];
};
const xyz = (p, digits = 1) => p.map((v, i) => `<b class="${'xyz'[i]}">${Number.isFinite(v) ? $n(v, digits) : '?'}</b>`).join(' ');

// What one stage says about the followed corner or pixel, as short HTML.
function saying(trace, id) {
  const p = pointAt(trace, id);
  if (p) return `(${xyz(p, id === 'screen' || id === 'project' || trace.chapter === 1 ? 0 : 1).replaceAll('</b> <b', '</b>, <b')})`;
  if (id === 'sides' && trace.scores) return trace.scores.map((s) => `<b class="${s > 0 ? 'y' : s < 0 ? 'x' : ''}">${s > 0 ? '+' : s < 0 ? '\u2212' : '0'}</b>`).join(' ');
  if (id === 'triangles') return trace.inside ? '<b class="y">inside</b>' : trace.follow.tri ? '<b class="x">outside</b>' : 'nobody';
  if (!trace.follow.tri) return '\u2013';
  if (id === 'depth' && trace.depth) return `<b class="z">${$n(trace.depth, 2)}</b> away`;
  if (id === 'texture') return trace.uv ? `<b class="x">${$n(trace.uv.u, 2)}</b> <b class="y">${$n(trace.uv.v, 2)}</b>` : 'plain';
  if (id === 'shade') return `\u00d7 <b>${$n(trace.light, 2)}</b>`;
  return '';
}

// ---------- the map ----------

// The journey from the world, far on the left, to your eye on the right. It only shows what you have
// built so far, so it grows: each new piece opens a gap in the rail, at the place where the data needs it.
// Pieces that come later are small dots. Drag along the map to ride.
//
// One point on the rail carries its numbers with it, and each function it rolls through changes them.
// That is all a pipeline is, so nothing else on the map needs a number.
class Strip {
  constructor(el) {
    this.el = el;
    el.innerHTML = `<canvas class="flow" aria-hidden="true"></canvas><div class="row"></div><span class="carried" aria-hidden="true"></span>
      <button type="button" class="you" role="slider" aria-label="Where you are on the way from the corners to your eye" aria-valuemin="0"></button>`;
    [this.canvas, this.row, this.carried, this.you] = el.children;
    this.packets = [];
    this.cells = [];
    this.wait = 0;
    this.turn = 0;
    addEventListener('resize', () => this.measure());
    document.fonts?.ready.then(() => this.measure());
    this.riding();
    let last = 0;
    const loop = (now) => { this.flow(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
    if (!CALM) requestAnimationFrame(loop);
  }

  clear() { this.cells = []; this.trace = null; this.row.innerHTML = this.carried.innerHTML = ''; }

  // n: this page's chapter, or 9. passed: (chapter) => done? ride: the Ride on this page.
  set({ n, current, passed, ride }) {
    this.ride = ride;
    this.n = n;
    this.trace = null;
    this.packets = [];
    const stops = stopsOf(n);
    this.row.innerHTML = [...STAGES, EYE].map((s) => {
      const c = s.chapter && CHAPTERS[s.chapter - 1];
      if (c && s.chapter > n) return `<i class="yet" title="Chapter ${s.chapter} puts a piece here"></i>`;
      const kind = !c || passed(c) ? 'built' : c.id === current ? 'hole' : 'ours';
      return `<div class="cell ${kind} ${c && c.id === current ? 'here' : ''}" data-stage="${s.id}" style="view-transition-name:piece-${s.id}"><span class="name">${c ? c.step : s.label}</span>
        <button type="button" aria-label="Look at this stop: ${s.fn || s.label}"><canvas width="192" height="144"></canvas></button></div>`;
    }).join('');
    this.cells = [...this.row.querySelectorAll('.cell')].map((el, i) => {
      const canvas = el.querySelector('canvas');
      return { id: stops[i].id, el, stage: Stage.bare(canvas) };
    });
    this.you.setAttribute('aria-valuemax', stops.length - 1);
    this.move(ride.s, null);
    this.measure();
    const here = this.row.querySelector('.hole');
    if (here && !document.startViewTransition) { here.classList.add('opens'); here.onanimationend = () => { here.classList.remove('opens'); this.measure(); }; }
  }

  // One small picture per frame is enough to keep them all alive.
  show(trace, final) {
    const first = !this.trace;
    this.trace = trace;
    for (let i = 0; i < (first ? this.cells.length : 1); i++) this.picture(this.turn = (this.turn + 1) % this.cells.length, final);
  }

  picture(i, final) {
    const { stage, id } = this.cells[i], g = stage.g;
    if (id === 'eye') return g.drawImage(final, 0, 0, 192, 144);
    if (isPixelStage(id) && !this.trace.thumbs[id]) return;
    g.setTransform(2, 0, 0, 2, 0, 0); // drawn as if it were 96 wide, so lines stay thick enough
    const at = poseAt(this.trace, i);
    stage.size = [96, 72];
    // A tiny picture has to come closer.
    stage.shot({ ...at.pose, dist: at.pose.dist * 0.92 }, () => drawJourney(stage, this.trace, at, { small: true, final, ratio: 2 }), 96, 72);
  }

  // The traveller is at stop s.
  move(s, id) {
    this.s = s;
    for (const c of this.cells) c.el.classList.toggle('looking', c.id === (id || 'eye'));
    this.you.setAttribute('aria-valuenow', s.toFixed(1));
    this.you.setAttribute('aria-valuetext', stopsOf(this.n)[Math.round(s)].label || id);
    this.place();
    if (CALM && this.cells[0]?.y) this.carry(this.cells[0].y);
  }
  place() {
    const k = Math.floor(this.s), [a, b] = [this.cells[k], this.cells[k + 1]];
    if (a?.x) this.you.style.transform = `translate(${this.youX = b ? mix(a.x, b.x, this.s - k) : a.x}px, ${a.y}px)`;
  }

  // Drag along the map, or click a stop.
  riding() {
    let from = null, moved = false;
    this.el.addEventListener('pointerdown', (e) => { from = e.clientX; moved = false; });
    this.el.addEventListener('pointermove', (e) => {
      if (from === null || !e.buttons || !this.ride.trace) return;
      if (!moved && Math.abs(e.clientX - from) < 6) return;
      if (!moved) { moved = true; this.el.setPointerCapture(e.pointerId); this.ride.stopTour(); this.ride.goal = null; }
      const x = e.clientX - this.el.getBoundingClientRect().left;
      let i = this.cells.findIndex((c) => c.x > x);
      if (i < 0) i = this.cells.length;
      const [a, b] = [this.cells[i - 1], this.cells[i]];
      this.ride.jump(!a ? 0 : !b ? this.ride.end : i - 1 + (x - a.x) / (b.x - a.x));
    });
    this.el.addEventListener('pointerup', () => { // let go, and it settles at the nearest stop
      if (moved) this.ride.go(Math.round(this.ride.s), 2);
      from = null;
    });
    this.el.addEventListener('pointercancel', () => { from = null; });
    this.el.addEventListener('click', (e) => {
      const cell = !moved && e.target.closest('.cell');
      if (cell) this.ride.lookAt(cell.dataset.stage);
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
    this.el.classList.toggle('compact', (box.width - 26 * (STAGES.length + 1 - this.cells.length)) / this.cells.length < 78);
    for (const c of this.cells) {
      const r = c.el.querySelector('button').getBoundingClientRect();
      c.x = r.left + r.width / 2 - box.left;
      c.half = r.width / 2;
      c.y = r.bottom + 8 - box.top;
    }
    this.gaps = [...this.row.querySelectorAll('.yet')].map((el) => el.getBoundingClientRect()).map((r) => r.left + r.width / 2 - box.left);
    this.place();
    if (CALM) this.flow(0); // just the rail
  }

  // The numbers under the point that carries them. While you ride, you carry them.
  carry(y) {
    const riding = this.ride && !this.ride.resting && this.ride.trace;
    const p = !riding && this.packets.find((k) => k.chosen);
    if (!p && !riding) { this.carried.textContent = this.said = ''; return; }
    if (p) {
      // Numbers change in the middle of a piece, and then stay, so there is time to read them.
      const done = [...this.cells].reverse().find((c) => c.id !== 'eye' && p.x >= c.x);
      if (done && p.done !== done.id && !p.vy) { p.done = done.id; p.words = saying(this.trace, done.id); }
    }
    const words = riding ? (this.ride.id === 'eye' ? '' : saying(this.trace, this.ride.id)) : p.words || '';
    if (words !== this.said) {
      this.carried.innerHTML = this.said = words;
      this.half = this.carried.offsetWidth / 2;
      if (p && !CALM) this.carried.animate([{ scale: 1.35 }, { scale: 1 }], 260);
    }
    const { half } = this, x = riding ? this.youX : p.x;
    this.carried.style.background = p?.vy ? 'none' : '';
    this.carried.style.opacity = p?.vy ? Math.max(0, 1 - p.y / 14) : 1;
    this.carried.style.translate = `${clamp(x, half, this.el.clientWidth - half) - half}px ${y + 9 + (p?.y || 0)}px`; // not `transform`, which would grow along with `scale`
  }

  // The rail, and the data on it. Corners roll along. After Screen three of them travel as a triangle,
  // and inside the triangle stage it turns into pixels, which take on their color as they go.
  flow(dt) {
    if (!this.cells.length || document.hidden) return;
    const g = this.canvas.getContext('2d'), { cells } = this, trace = this.trace;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const at = (id) => cells.find((c) => c.id === id);
    const hole = cells.find((c) => c.el.classList.contains('hole'));
    const [start, end, y] = [cells[0].x, cells[cells.length - 1].x, cells[0].y];
    g.lineWidth = 4;
    g.strokeStyle = '#6d5f91';
    g.beginPath(); g.moveTo(start, y); g.lineTo(hole ? hole.x - hole.half : end, y);
    g.stroke();
    if (hole) { g.setLineDash([4, 6]); g.beginPath(); g.moveTo(hole.x + hole.half, y); g.lineTo(end, y); g.stroke(); g.setLineDash([]); }
    g.fillStyle = '#2a2140'; g.strokeStyle = '#8f83ab'; g.lineWidth = 2;
    for (const x of this.gaps) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke(); }
    if (!trace) return;
    this.wait -= dt;
    if (this.quiet) this.packets = [];
    else if (this.wait < 0) {
      this.wait = this.burst > 0 ? 0.16 : 1.1;
      this.burst -= 1;
      this.packets.push({ x: start, y: 0, vy: 0, chosen: !this.packets.some((p) => p.chosen) });
    }
    const past = (id, x) => x > (at(id)?.x ?? Infinity);
    for (const p of this.packets) {
      const cell = cells.find((c) => p.x < c.x + c.half);
      if (cell && cell !== p.cell) {
        p.cell = cell;
        if (this.burst > 0) { cell.el.classList.add('hit'); setTimeout(() => cell.el.classList.remove('hit'), 220); }
      }
      // The missing piece: everything that gets here falls out of the machine.
      if (hole && p.x > hole.x - hole.half && !p.vy) p.vy = 20;
      if (p.vy) { p.vy += 420 * dt; p.y += p.vy * dt; p.x += 26 * dt; } else p.x += 95 * dt;
      g.globalAlpha = Math.max(0, p.vy ? 1 - p.y / 70 : Math.min(1, (end - p.x) / 14));
      const [px, py] = [p.x, y + p.y];
      if (past('triangles', p.x)) {
        g.fillStyle = tint((past('shade', p.x) && trace.rgb) || (past('texture', p.x) && trace.plain) || [255, 92, 157]);
        g.strokeStyle = '#ffffffaa';
        g.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
          const [qx, qy] = [px + ((i % 2) - 0.5) * 7, py + ((i >> 1) - 0.5) * 7];
          g.fillRect(qx - 3, qy - 3, 6, 6);
          g.strokeRect(qx - 3, qy - 3, 6, 6);
        }
      } else {
        g.fillStyle = '#ff5c9d';
        g.beginPath();
        if (past('screen', p.x) && this.n >= 5) { g.moveTo(px - 7, py + 5); g.lineTo(px, py - 7); g.lineTo(px + 7, py + 4); } else g.arc(px, py, 5, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    this.carry(y);
    this.packets = this.packets.filter((p) => p.x < end && p.y < 70);
  }
}
