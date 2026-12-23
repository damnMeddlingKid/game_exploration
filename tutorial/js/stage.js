// A small stage for 3D dioramas, drawn with lines and flat shapes on a normal canvas.
// Drag it to look around. Everything on it is sorted by distance and painted far to near.
//
//   new Stage(element, {
//     label,                         // read out by screen readers
//     poses: { side: {...}, ... },   // named places to look from, one button each if they have a `name`
//     start,                         // the pose to begin with
//     arrive,                        // glide to this pose the first time the stage scrolls into view
//     draw(stage),                   // describe the scene: stage.line, stage.solid, stage.text ...
//     tick(dt),                      // optional; return true while something is still moving
//     middle, fit,                   // where in the box the view is centered, and how much of its height it fills
//     grips: [{ label, get, at, set }],  // things to grab: at(params) is a place, get/set read and write params
//   })
//
// A pose looks at the point `at` from `dist` away: yaw 0 looks along z, pitch looks down.
// `lens` is the zoom, as a share of the stage's height. Points are arrays [x, y, z].

const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); },
};

// The stage is dark in both themes, like the viewer.
const LOOK = {
  ink: '#f4f0fa', dim: '#a79fc2', faint: '#40345e', x: '#ff8a70', y: '#6fd388', z: '#82b1ff', pink: '#ff77ae', sun: '#ffd25e',
  wood: [214, 160, 104], rose: [240, 105, 160], blue: [100, 156, 236], leaf: [86, 178, 112], bark: [150, 104, 66], sand: [236, 196, 150],
};
const CRATE = {
  points: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1], [-1, -1, 1], [-1, 1, 1], [1, 1, 1], [1, -1, 1]],
  faces: [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [3, 2, 6, 7], [1, 5, 6, 2], [4, 0, 3, 7]], // clockwise from outside
  edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
};
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (rgb, light = 1, alpha = 1) => `rgba(${rgb.map((v) => Math.round(Math.min(255, v * light))).join()},${alpha})`;

class Stage {
  constructor(el, options) {
    Object.assign(this, { aspect: 0.64, middle: [0.5, 0.5], fit: 1, grips: [], turn: [-1e9, 1e9], tilt: [0, 88] }, options);
    this.pose = { ride: 0, ...options.start };
    this.origin = [0, 0, 0]; // poses with ride: 1 are measured from here, so the view can travel along
    this.box = document.createElement('div');
    this.box.className = 'stage3d fresh'; // fresh: nobody has touched it, so the grips blink
    this.box.innerHTML = `<canvas tabindex="0" role="application" aria-label="${this.label} Arrow keys turn the view."></canvas>`;
    el.append(this.box);
    this.canvas = this.box.firstChild;
    this.g = this.canvas.getContext('2d');
    this.pings = [];
    this.grips.forEach((grip) => this.addGrip(grip));
    const named = Object.entries(this.poses || {}).filter(([, p]) => p.name);
    if (named.length) {
      const row = document.createElement('div');
      row.className = 'controls looks';
      row.innerHTML = '<span>Look from</span>' + named.map(([id, p]) => `<button type="button" class="small" data-pose="${id}">${p.name}</button>`).join('');
      row.onclick = (e) => { if (e.target.dataset.pose) this.go(this.poses[e.target.dataset.pose]); };
      el.append(row);
      this.looks = row;
    }
    this.listen();
    new ResizeObserver(() => { this.dirty = true; }).observe(this.box);
    new IntersectionObserver(([seen]) => {
      this.seen = seen.isIntersecting;
      if (this.arrive && seen.intersectionRatio > 0.7) { this.go(this.arrive, 2.4); this.arrive = null; }
      if (this.seen && !this.running) { this.running = true; this.last = 0; requestAnimationFrame((t) => this.loop(t)); }
    }, { threshold: [0, 0.72] }).observe(this.box);
  }

  // A stage without a box or buttons, to draw one small picture with.
  static bare(canvas) {
    return Object.assign(Object.create(Stage.prototype), { canvas, g: canvas.getContext('2d'), origin: [0, 0, 0], middle: [0.5, 0.5], fit: 1 });
  }

  // ---------- looking around ----------

  listen() {
    const c = this.canvas;
    let from = null, start = null;
    c.addEventListener('pointerdown', (e) => { start = from = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); this.hold(); });
    c.addEventListener('pointermove', (e) => {
      if (!from || !c.hasPointerCapture(e.pointerId)) return;
      this.orbit((e.clientX - from[0]) * 0.45, (e.clientY - from[1]) * 0.35);
      from = [e.clientX, e.clientY];
    });
    // a tap that isn't a drag
    c.addEventListener('pointerup', (e) => {
      if (!this.tap || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
      const r = c.getBoundingClientRect();
      this.tap(e.clientX - r.left, e.clientY - r.top);
      this.dirty = true;
    });
    c.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
      if (d) { e.preventDefault(); this.hold(); this.orbit(...d); }
    });
  }

  hold() { this.arrive = this.trip = null; this.box.classList.remove('fresh'); }

  orbit(yaw, pitch) {
    const p = this.pose;
    p.yaw = clamp(p.yaw + yaw, ...this.turn);
    p.pitch = clamp(p.pitch + pitch, ...this.tilt);
    this.dirty = true;
  }

  // Glide to another pose. `done` runs on arrival.
  go(pose, seconds = 1.3, done) {
    const from = { ...this.pose };
    const to = { ride: 0, ...pose };
    from.yaw = to.yaw + ((((from.yaw - to.yaw) % 360) + 540) % 360) - 180; // the short way round
    this.trip = { from, to, t: 0, seconds: CALM ? 0.001 : seconds, done };
    this.dirty = true;
  }

  travel(dt) {
    const trip = this.trip;
    trip.t = Math.min(1, trip.t + dt / trip.seconds);
    const k = smooth(trip.t);
    const { from, to } = trip;
    for (const n of ['yaw', 'pitch', 'ride']) this.pose[n] = from[n] + (to[n] - from[n]) * k;
    for (const n of ['dist', 'lens']) this.pose[n] = from[n] * (to[n] / from[n]) ** k; // zooming feels even this way
    this.pose.at = V.mix(from.at, to.at, k);
    if (trip.t === 1) { this.trip = null; trip.done?.(); }
  }

  loop(now) {
    if (!this.seen || !this.box.isConnected) { this.running = false; return; }
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    if (this.trip) { this.travel(dt); this.dirty = true; }
    if (this.tick?.(dt)) this.dirty = true;
    if (this.pings.length) { this.pings = this.pings.filter((p) => (p.age += dt / 0.9) < 1); this.dirty = true; }
    if (this.dirty) { this.dirty = false; this.paint(); }
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- things to grab ----------

  // A grip is a real button on top of the drawing, so touch and the keyboard work too.
  addGrip(grip) {
    const b = grip.button = document.createElement('button');
    b.type = 'button';
    b.className = 'grip';
    b.setAttribute('aria-label', `${grip.label}. Arrow keys move it.`);
    b.title = grip.label;
    this.box.append(b);
    const pull = (camera, sx, sy) => { grip.set(this.reach(grip, camera, sx, sy)); this.dirty = true; };
    let held = null;
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      this.hold();
      if (!this.c) this.paint(); // touched before it was ever drawn
      const [x, y] = this.screen(this.cam(grip.at(grip.get())));
      held = { camera: this.c, dx: x - e.clientX, dy: y - e.clientY };
    });
    b.addEventListener('pointermove', (e) => { if (held) pull(held.camera, e.clientX + held.dx, e.clientY + held.dy); });
    for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => { held = null; });
    b.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      if (!this.c) this.paint(); // reached with Tab before it was ever on screen
      const [x, y] = this.screen(this.cam(grip.at(grip.get())));
      const step = grip.step || 14;
      pull(this.c, x + d[0] * step, y + d[1] * step);
    });
  }

  // Which params put the grip under the pointer? Try, see how far off it is, and correct a few times.
  reach(grip, camera, sx, sy) {
    let p = grip.get();
    const shot = (q) => this.screen(this.cam(grip.at(q), camera), camera);
    for (let i = 0; i < 6; i++) {
      const s = shot(p);
      const [ex, ey] = [sx - s[0], sy - s[1]];
      const [u, v = [0, 0]] = p.map((_, k) => { const q = [...p]; q[k] += 0.01; const t = shot(q); return [(t[0] - s[0]) * 100, (t[1] - s[1]) * 100]; });
      const soft = 0.01 * (u[0] ** 2 + u[1] ** 2 + v[0] ** 2 + v[1] ** 2) + 0.001;
      const [a, b, d] = [u[0] ** 2 + u[1] ** 2 + soft, u[0] * v[0] + u[1] * v[1], v[0] ** 2 + v[1] ** 2 + soft];
      const [m, n] = [u[0] * ex + u[1] * ey, v[0] * ex + v[1] * ey];
      const det = a * d - b * b;
      const step = [(d * m - b * n) / det, (a * n - b * m) / det];
      p = p.map((q, k) => q + step[k]);
    }
    return p;
  }

  // ---------- the camera ----------

  aim(pose, w, h, left = 0, top = 0) {
    const [y, p] = [(pose.yaw * Math.PI) / 180, (pose.pitch * Math.PI) / 180];
    const ahead = [Math.sin(y) * Math.cos(p), -Math.sin(p), Math.cos(y) * Math.cos(p)];
    const at = V.add(pose.at, this.origin, pose.ride || 0);
    this.c = {
      ahead, right: [Math.cos(y), 0, -Math.sin(y)], up: [Math.sin(y) * Math.sin(p), Math.cos(p), Math.cos(y) * Math.sin(p)],
      eye: V.add(at, ahead, -pose.dist), k: pose.lens * h * this.fit, x: left + w * this.middle[0], y: top + h * this.middle[1],
    };
  }

  cam(p, c = this.c) { const d = V.sub(p, c.eye); return [V.dot(d, c.right), V.dot(d, c.up), V.dot(d, c.ahead)]; }
  screen(q, c = this.c) { return [c.x + (c.k * q[0]) / q[2], c.y - (c.k * q[1]) / q[2]]; }
  // Where you look at when you point there: the spot on the plane where x, y or z (axis 0, 1 or 2) has this value.
  onPlane(sx, sy, axis, value) {
    const c = this.c, way = V.add(V.add(c.ahead, c.right, (sx - c.x) / c.k), c.up, (c.y - sy) / c.k);
    const t = (value - c.eye[axis]) / way[axis];
    return t > 0 ? V.add(c.eye, way, t) : null;
  }
  far(p) { return Math.hypot(...V.sub(p, this.c.eye)); }
  // How many screen pixels one step is, over there.
  scale(p) { return this.c.k / Math.max(0.05, this.cam(p)[2]); }

  paint() {
    const w = this.box.clientWidth, h = Math.round(w * this.aspect), ratio = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (this.canvas.width !== Math.round(w * ratio)) { this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(h * ratio); }
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.shot(this.pose, this.draw, w, h);
    this.inset?.(w, h);
    this.aim(this.pose, w, h);
    for (const { p, age } of this.pings) {
      const q = this.cam(p);
      if (q[2] < 0.05) continue;
      const g = this.g;
      g.globalAlpha = (1 - age) ** 2; g.strokeStyle = LOOK.sun; g.lineWidth = 5;
      for (const k of [1, 0.6]) { g.beginPath(); g.arc(...this.screen(q), 10 + 90 * k * age ** 0.5, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
    for (const grip of this.grips) {
      const q = this.cam((grip.show || (() => grip.at(grip.get())))());
      const [x, y] = this.screen(q);
      grip.button.hidden = q[2] < 0.1 || grip.hide?.() || x < 0 || y < 0 || x > w || y > h;
      grip.button.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  // Two rings of light, for the moment something fits.
  ping(p) { if (!CALM) this.pings.push({ p, age: 0 }); this.dirty = true; }

  // A second picture in the top right corner, taken by an eye at `from` that looks along z.
  photo(from, draw, w, name, share = 0.33) {
    const { origin } = this;
    const pw = Math.min(share * 600, w * share), ph = pw * 0.75, left = w - pw - 10, g = this.g;
    this.origin = from;
    this.shot({ ...EYE_VIEW, lens: 300 / 360, ride: 1 }, draw, pw, ph, left, 10);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(left, 10, pw, ph);
    g.fillStyle = '#fff'; g.font = "700 14px 'Atkinson Hyperlegible Next', system-ui"; g.textAlign = 'left';
    g.fillText(name, left + 8, 28);
    this.origin = origin;
  }

  // Draw a scene from a pose into a rectangle of the canvas.
  shot(pose, draw, w, h, left = 0, top = 0) {
    const g = this.g;
    this.aim(pose, w, h, left, top);
    this.items = [];
    this.labels = [];
    this.floorY = undefined; // crates drop a shadow on it
    g.save();
    g.beginPath(); g.rect(left, top, w, h); g.clip();
    const sky = g.createRadialGradient(left + w / 2, top + h * 0.45, 0, left + w / 2, top + h * 0.45, w * 0.62); // light where you look
    sky.addColorStop(0, '#33284f'); sky.addColorStop(1, '#1c162d');
    g.fillStyle = sky; g.fillRect(left, top, w, h);
    g.lineJoin = g.lineCap = 'round';
    draw.call(this, this);
    this.items.sort((a, b) => b.d - a.d);
    for (const item of this.items) { item.paint(g); g.globalAlpha = 1; }
    for (const item of this.labels) item(g);
    g.restore();
  }

  // ---------- drawing ----------
  // `bias` pulls something toward the front, in steps. `floor: true` paints it before everything else.

  put(middle, paint, { bias = 0, floor = false } = {}) { this.items.push({ d: floor ? 1e9 : this.far(middle) - bias, paint }); }

  // Cut away what is behind the camera.
  clip(points) {
    const q = points.map((p) => this.cam(p)), out = [];
    const near = 0.05;
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length];
      if (a[2] >= near) out.push(a);
      if ((a[2] >= near) !== (b[2] >= near)) out.push(V.mix(a, b, (near - a[2]) / (b[2] - a[2])));
    });
    return out.map((p) => this.screen(p));
  }

  path(g, s, closed) { g.beginPath(); s.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (closed) g.closePath(); }

  poly(points, { fill, stroke, width = 1.5, alpha = 1, dash, ...order }) {
    const s = this.clip(points);
    if (s.length < 3) return;
    const middle = points.reduce((a, b) => V.add(a, b, 1 / points.length), [0, 0, 0]);
    this.put(middle, (g) => {
      this.path(g, s, true);
      g.globalAlpha = alpha;
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); }
    }, order);
  }

  // Long lines are cut in pieces, so each piece can be behind one thing and in front of another.
  line(a, b, color, width = 2, { dash, alpha = 1, parts = 1, ...order } = {}) {
    for (let i = 0; i < parts; i++) {
      const [p, q] = [V.mix(a, b, i / parts), V.mix(a, b, (i + 1) / parts)];
      const s = this.clip([p, q]);
      if (s.length < 2) continue;
      this.put(V.mix(p, q, 0.5), (g) => {
        this.path(g, s);
        g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width;
        g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
      }, order);
    }
  }

  // Many thin lines at once, for big models.
  wires(points, edges, color, width = 1, { alpha = 1, ...order } = {}) {
    const q = points.map((p) => { const c = p && this.cam(p); return c && c[2] > 0.05 ? this.screen(c) : null; });
    const some = points.find(Boolean);
    if (some) this.put(some, (g) => {
      g.beginPath();
      for (const [a, b] of edges) if (q[a] && q[b]) { g.moveTo(...q[a]); g.lineTo(...q[b]); }
      g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.stroke();
    }, order);
  }

  arrow(a, b, color, width = 3.5, order = {}) {
    const [q, p] = [this.cam(b), this.cam(a)];
    if (q[2] < 0.05 || p[2] < 0.05) return;
    const [s, e] = [this.screen(p), this.screen(q)];
    const long = Math.hypot(e[0] - s[0], e[1] - s[1]), size = Math.min(13, long * 0.6), t = Math.atan2(e[1] - s[1], e[0] - s[0]);
    this.put(V.mix(a, b, 0.6), (g) => {
      g.strokeStyle = g.fillStyle = color; g.lineWidth = width;
      this.path(g, [s, [e[0] - Math.cos(t) * size * 0.7, e[1] - Math.sin(t) * size * 0.7]]); g.stroke();
      this.path(g, [e, ...[0.45, -0.45].map((d) => [e[0] - size * Math.cos(t + d), e[1] - size * Math.sin(t + d)])], true); g.fill();
    }, order);
  }

  dot(p, r, color, { ring, alpha = 1, ...order } = {}) {
    const q = this.cam(p);
    if (q[2] < 0.05) return;
    const [x, y] = this.screen(q);
    this.put(p, (g) => {
      g.globalAlpha = alpha; g.beginPath(); g.arc(x, y, r, 0, 7);
      if (color) { g.fillStyle = color; g.fill(); }
      if (ring) { g.strokeStyle = ring; g.lineWidth = 2; g.stroke(); }
    }, order);
  }

  // Labels always end up on top.
  text(p, words, color = LOOK.ink, { dx = 0, dy = 0, align = 'center', bold = true } = {}) {
    const q = this.cam(p);
    if (q[2] < 0.05) return;
    const [x, y] = this.screen(q);
    this.labels.push((g) => {
      g.font = `${bold ? 700 : 400} 14px 'Atkinson Hyperlegible Next', system-ui, sans-serif`;
      g.textAlign = align;
      g.strokeStyle = '#231b36'; g.lineWidth = 4; g.strokeText(words, x + dx, y + dy);
      g.fillStyle = color; g.fillText(words, x + dx, y + dy);
    });
  }

  // Flat shaded faces, clockwise from outside. Faces that look away are skipped.
  solid(points, faces, rgb, { alpha = 1, edge = 0.72, light, ...order } = {}) {
    for (const f of faces) {
      const p = f.map((i) => points[i]);
      const out = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]));
      if (V.dot(out, V.sub(p[0], this.c.eye)) >= 0) continue;
      const n = V.unit(out);
      const l = light ? light(n) : 0.62 + 0.42 * Math.max(0, V.dot(n, [0.45, 0.77, -0.45]));
      this.poly(p, { fill: css(rgb, l, alpha), stroke: css(rgb, l * edge, alpha), width: 1, ...order });
    }
  }

  // A rectangle of a canvas, laid over a rectangle in space. Cut into tiles because a canvas can only skew.
  image(source, corner, across, up, { alpha = 1, ...order } = {}) {
    const [N, M] = [12, 9], g = this.g;
    const at = (i, j) => this.cam(V.add(V.add(corner, across, i / N), up, j / M));
    if ([[0, 0], [N, 0], [0, M], [N, M]].some(([i, j]) => at(i, j)[2] < 0.05)) return;
    this.put(V.add(V.add(corner, across, 0.5), up, 0.5), () => {
      const [w, h] = [source.width / N, source.height / M];
      g.imageSmoothingQuality = 'high'; g.globalAlpha = alpha;
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const [a, b, c] = [at(i, j + 1), at(i + 1, j + 1), at(i, j)].map((q) => this.screen(q));
        g.save();
        g.transform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / h, (c[1] - a[1]) / h, a[0], a[1]);
        g.drawImage(source, i * w, (M - 1 - j) * h, w, h, 0, 0, w * 1.03, h * 1.03);
        g.restore();
      }
    }, order);
  }

  // ---------- props ----------

  grid(y, x0, x1, z0, z1) {
    this.floorY = y;
    const edge = (v, lo, hi) => Math.min(1, 0.2 + 2.4 * Math.min(v - lo, hi - v) / (hi - lo));
    for (let x = x0; x <= x1; x++) this.fading([x, y, z0], [x, y, z1], edge(x, x0, x1));
    for (let z = z0; z <= z1; z++) this.fading([x0, y, z], [x1, y, z], edge(z, z0, z1));
  }

  // A line of the floor. It fades out at both ends, so a floor has no hard edge.
  fading(a, b, alpha = 1) {
    const s = this.clip([a, b]);
    if (s.length < 2) return;
    this.put(a, (g) => {
      const fade = g.createLinearGradient(...s[0], ...s[1]);
      for (const [at, color] of [[0, '#56477f00'], [0.25, '#56477f'], [0.75, '#56477f'], [1, '#56477f00']]) fade.addColorStop(at, color);
      this.path(g, s);
      g.globalAlpha = alpha; g.strokeStyle = fade; g.lineWidth = 1; g.stroke();
    }, { floor: true });
  }

  // The shadow of some points on the floor, from the light that also shades them. It shows how high a thing hangs.
  shadow(points, y = this.floorY, alpha = 1) {
    if (y === undefined) return;
    const flat = points.map((p) => [p[0] - 0.58 * (p[1] - y), p[2] + 0.58 * (p[1] - y)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => list.reduce((out, p) => { // the outline around them
      while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) >= (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0])) out.pop();
      return [...out, p];
    }, []);
    const hull = [...half(flat).slice(0, -1), ...half([...flat].reverse()).slice(0, -1)];
    const mid = [0, 1].map((k) => hull.reduce((sum, p) => sum + p[k], 0) / hull.length);
    for (const [size, dark] of [[1.1, 0.13], [1.03, 0.16], [0.95, 0.2]]) this.poly(hull.map((p) => [mid[0] + (p[0] - mid[0]) * size, y, mid[1] + (p[1] - mid[1]) * size]), { fill: '#0b0614', alpha: dark * alpha, floor: true });
  }

  // `corners` is the list of 8 it is made from.
  crate(center, angle, rgb, size = 1, corners = CRATE.points) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const p = corners.map(([x, y, z]) => V.add(center, [x * c + z * s, y, z * c - x * s], size));
    return this.planks(p, rgb);
  }

  // The picture from chapter 1 on the four sides of a crate, given its corners.
  art(p, frontOnly, alpha = 1) {
    for (const side of frontOnly ? [0] : [0, 1, 2, 3]) {
      const [a, b, c, d] = CRATE.faces[side].map((i) => p[i]);
      if (!a || !b || !c || !d || V.dot(V.cross(V.sub(b, a), V.sub(c, a)), V.sub(a, this.c.eye)) >= 0) continue;
      for (const [x, y] of Art.onCrate(120)) this.dot(V.mix(V.mix(a, d, (x + 1) / 2), V.mix(b, c, (x + 1) / 2), (y + 1) / 2), clamp(0.022 * this.scale(a), 0.7, 3), '#fff8e6', { bias: 0.6, alpha });
    }
  }

  // A crate from its 8 corners, wherever they are. Any further points are dots on its front (see Art.onCrate).
  planks(p, rgb) {
    this.shadow(p.slice(0, 8));
    this.solid(p, CRATE.faces, rgb);
    const center = p.slice(0, 8).reduce((a, b) => V.add(a, b, 1 / 8), [0, 0, 0]);
    const front = V.dot(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), V.sub(p[0], this.c.eye)) < 0;
    if (front) for (const d of p.slice(8)) this.dot(d, clamp(0.05 * this.scale(d), 0.8, 4), '#fff8e6', { bias: 0.3 });
    for (const f of CRATE.faces) { // a frame of planks on every side
      const q = f.map((i) => p[i]), mid = V.mix(q[0], q[2], 0.5);
      if (V.dot(V.sub(mid, center), V.sub(mid, this.c.eye)) >= 0) continue;
      this.poly(q.map((v) => V.mix(v, mid, 0.2)), { stroke: css(rgb, 0.55), bias: 0.02 });
      this.line(V.mix(q[0], mid, 0.2), V.mix(q[2], mid, 0.2), css(rgb, 0.55), 1.5, { bias: 0.02 });
    }
    return p;
  }

  // An empty frame that waits for a crate.
  mark(center, angle, size = 1) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const p = CRATE.points.map(([x, y, z]) => V.add(center, [x * c + z * s, y, z * c - x * s], size));
    for (const [a, b] of CRATE.edges) this.line(p[a], p[b], LOOK.sun, 2, { dash: [6, 5], bias: 0.05 });
  }

  // A measuring tape with a mark at every whole step.
  tape(a, b, color, order = {}) {
    const long = Math.hypot(...V.sub(b, a));
    if (long < 0.01) return;
    this.line(a, b, color, 4, { parts: 6, ...order });
    for (let i = 1; i < long + 0.01; i++) this.dot(V.mix(a, b, i / long), 3.5, '#fff', { bias: 0.05, ...order });
  }

  // The sun, with its glow.
  sun(p, r = 0.17) {
    const q = this.cam(p);
    if (q[2] < 0.05) return;
    const [x, y] = this.screen(q), R = r * this.scale(p);
    this.put(p, (g) => {
      const glow = g.createRadialGradient(x, y, R * 0.3, x, y, R * 5);
      glow.addColorStop(0, '#ffd25e88'); glow.addColorStop(1, '#ffd25e00');
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, R * 5, 0, 7); g.fill();
      g.fillStyle = LOOK.sun; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
      g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(x, y, R * 0.6, 0, 7); g.fill();
    });
  }

  // A pin that shows which way a surface faces. `lit` says how much light it catches.
  nail(foot, n, long, width, lit = 1) {
    const tip = V.add(foot, n, long), color = lit > 0.02 ? LOOK.sun : LOOK.dim;
    this.line(foot, tip, color, width, { alpha: 0.35 + 0.65 * lit });
    this.dot(tip, width * 1.25, color, { alpha: 0.35 + 0.65 * lit });
  }

  // A triangle cut out of a picture. `uv` says where in the picture each corner sits.
  // A canvas can only skew pictures, so it is cut into N * N small triangles.
  sticker(points, uv, picture, { shade = 0, N = 5, ...order } = {}) {
    if (!picture.complete || points.some((p) => this.cam(p)[2] < 0.05)) return;
    const [w, h] = [picture.width, picture.height];
    const at = (list, i, j) => V.add(V.add(list[0], V.sub(list[1], list[0]), i / N), V.sub(list[2], list[0]), j / N);
    const flat = uv.map(([u, v]) => [u * w, (1 - v) * h, 0]);
    const one = (g, ...ij) => {
      const [a, b, c] = ij.map(([i, j]) => this.screen(this.cam(at(points, i, j)))), [p, q, r] = ij.map(([i, j]) => at(flat, i, j));
      const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      g.save();
      this.path(g, [a, b, c].map((s) => { const l = Math.hypot(s[0] - m[0], s[1] - m[1]) || 1; return s.map((v, k) => v + (v - m[k]) / l); }), true); // a pixel larger, to hide the seams
      g.clip();
      const det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      const [sx, sy] = [0, 1].map((k) => [((b[k] - a[k]) * (r[1] - p[1]) - (c[k] - a[k]) * (q[1] - p[1])) / det, ((c[k] - a[k]) * (q[0] - p[0]) - (b[k] - a[k]) * (r[0] - p[0])) / det]);
      g.transform(sx[0], sy[0], sx[1], sy[1], a[0] - sx[0] * p[0] - sx[1] * p[1], a[1] - sy[0] * p[0] - sy[1] * p[1]);
      g.drawImage(picture, 0, 0);
      g.restore();
    };
    this.put(points.reduce((a, b) => V.add(a, b, 1 / 3), [0, 0, 0]), (g) => {
      for (let i = 0; i < N; i++) for (let j = 0; i + j < N; j++) {
        one(g, [i, j], [i + 1, j], [i, j + 1]);
        if (i + j < N - 1) one(g, [i + 1, j], [i + 1, j + 1], [i, j + 1]);
      }
      if (shade) { this.path(g, points.map((p) => this.screen(this.cam(p))), true); g.fillStyle = `rgba(20,12,30,${shade})`; g.fill(); }
    }, order);
  }

  // The camera: a box with a lens that looks along z.
  camera(at) {
    this.solid(CRATE.points.map(([a, b, c]) => V.add(at, [a * 0.3, b * 0.22, c * 0.32])), CRATE.faces, [236, 230, 246]);
    this.solid(CRATE.points.map(([a, b, c]) => V.add(at, [a * (c > 0 ? 0.24 : 0.12), b * (c > 0 ? 0.2 : 0.1), 0.45 + c * 0.13])), CRATE.faces, [160, 145, 190]);
  }

  // An eyeball that looks along z. It fades when you step into its place.
  eyeball(p, floor, alpha = 1) {
    const near = clamp((this.far(p) - 0.5) / 1.2, 0, 1) * alpha, r = 0.17;
    if (!near) return;
    if (floor !== undefined) this.line([p[0], floor, p[2]], V.add(p, [0, -r, 0]), LOOK.dim, 2, { alpha: near });
    // white, iris and pupil are three balls, each poking out of the last
    for (const [out, size, light, dark] of [[0, r, '#fff', '#b9aed3'], [0.075, 0.12, '#7fb0ff', '#2f5cae'], [0.14, 0.066, '#3a3150', '#120e1a']]) {
      const at = V.add(p, [0, 0, out]), R = size * this.scale(at);
      const [x, y] = this.screen(this.cam(at));
      this.put(at, (g) => {
        g.globalAlpha = near;
        const ball = g.createRadialGradient(x - R * 0.3, y - R * 0.4, R * 0.1, x, y, R * 1.1);
        ball.addColorStop(0, light); ball.addColorStop(1, dark);
        g.fillStyle = ball; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
      });
    }
  }

  // The window, one step ahead of the eye. It is exactly the size of the screen: 480 / ZOOM by 360 / ZOOM.
  glass(eye, floor, tint = 0.13) {
    const at = (x, y) => V.add(eye, [x, y, 1]);
    const frame = [at(-0.8, -0.6), at(-0.8, 0.6), at(0.8, 0.6), at(0.8, -0.6)];
    this.poly(frame, { fill: `rgba(150,190,255,${tint})` });
    this.poly(frame, { stroke: '#cfe0ff', width: 2.5, bias: 0.01 });
    if (floor !== undefined) this.line(at(0, -0.6), [eye[0], floor, eye[2] + 1], LOOK.dim, 2);
  }
}
