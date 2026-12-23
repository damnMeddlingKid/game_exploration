// The ride. The picture in the viewer hangs in a window between your eye and the world, and you
// can pull back from it. How far back you are is also where you are in the pipeline:
//
//   corner - world - view - project - screen - sides - triangles - depth - texture - shade - eye
//
// Everything drawn here comes from one `trace` that the worker sends with each frame: what the
// reader's functions returned for every corner, and for one followed corner, triangle and pixel.
//   stopAt(id, trace)       what a stop looks like, as a list of numbers
//   drawJourney(stage, ..)  the scene at any point of the way: between two stops, the numbers blend
//   Ride                    lays the scene over a viewer, and moves through it

const PX = 1 / 300; // the window is one step away, so there a pixel is 1 / ZOOM of a step wide

// ---------- what a stop looks like ----------

// Numbers from 0 to 1 say how much of something there is.
function stopAt(id, trace) {
  const n = trace.chapter;
  const side = n >= 8 ? 1 : -1; // with a depth buffer, stand on the left, where you can see behind the near crate
  const stop = {
    yaw: 36 * side, pitch: 20, lens: 1.35, // the direction we look in. How far away we stand is up to `frameOf`
    grid: 1, eye: 1, glass: 1, body: 1, // things in the world
    slide: 1,        // has worldToView moved the world yet?
    rings: 0, tape: 0, // how far from you, and the way from (0, 0, 0) to the corner we follow
    rays: 0, flat: 0, // lines of sight, and the corners on the glass
    axes: 0, zx: 0, zy: 0, zz: 0, // the three directions, and where their (0, 0, 0) is
    push: 0,         // pixels: 0 on the glass, 1 each as far away as the depth buffer says
    light: 0,        // the sun and the two arrows
  };
  const last = id === stopsOf(n).at(-2).id; // the first stop when you pull back always shows the whole scene
  const set = (more) => Object.assign(stop, more);
  if (id === 'eye') set({ ...EYE_VIEW, lens: 300 / 360, grid: 0, axes: 0, body: n >= 8 ? 0 : 1 });
  else if (id === 'corner' && n >= 3) set({ yaw: 28 * side, pitch: 22, grid: 0.4, eye: 0, glass: 0, slide: 0, axes: 1 });
  else if (id === 'corner') set({ axes: 1, ...(n === 1 ? { flat: 1, zz: 1 } : { tape: 1 }) });
  else if (id === 'world') set({ yaw: 34 * side, pitch: 30, slide: 0, axes: 1, tape: 1 });
  else if (id === 'view') set({ yaw: 34 * side, pitch: 30, axes: 1, tape: 1, rings: 1, grid: 0.35 });
  else if (id === 'project') set({ yaw: 30 * side, pitch: 15, flat: 1, rays: 1, axes: 1, zz: 1, grid: 0.6 });
  else if (id === 'screen') set({ yaw: 30 * side, pitch: 12, flat: 1, rays: 0.5, axes: 1, zx: -0.8, zy: -0.6, zz: 1, grid: 0.6 });
  else set({ zx: -0.8, zy: -0.6, zz: 1 });
  if (n === 1 && id !== 'eye') set({ yaw: -46, pitch: 16, grid: 0, body: 0 });
  if (id === 'sides' || id === 'triangles') set({ yaw: 20 * side, pitch: 9, body: 0.25, eye: 0.15 });
  if (id === 'depth') set({ yaw: 56, pitch: 26, push: 1, body: 0 });
  if (id === 'texture') set({ yaw: 46, pitch: 18, push: 1, body: 0 });
  if (id === 'shade') set({ light: 1, ...(n >= 8 ? { push: 1, body: 0 } : {}) });
  if (last && n > 1 && (id === 'screen' || id === 'sides' || id === 'triangles')) set({ yaw: 34 * side, pitch: 18, body: 1, eye: 1 });
  return stop;
}

// What has to be in the frame at a stop: a list of balls, [x, y, z, radius].
function subjects(id, trace) {
  const n = trace.chapter, last = id === stopsOf(n).at(-2).id;
  const ball = (object) => {
    const list = bodyOf3(object, id), count = list.length / 3;
    const mid = [0, 1, 2].map((k) => { let sum = 0; for (let i = 0; i < count; i++) sum += list[i * 3 + k]; return sum / count; });
    let far = 0;
    for (let i = 0; i < count; i++) far = Math.max(far, Math.hypot(list[i * 3] - mid[0], list[i * 3 + 1] - mid[1], list[i * 3 + 2] - mid[2]));
    return [...mid, far];
  };
  const { x, y, z } = trace.camera, eye = id === 'world' && n >= 4 ? [x, y, z] : [0, 0, 0];
  const you = [[...eye, 0.25], ...[[-0.8, -0.6], [-0.8, 0.6], [0.8, 0.6], [0.8, -0.6]].map(([a, b]) => [eye[0] + a, eye[1] + b, eye[2] + 1, 0.05])];
  const star = trace.objects[trace.follow.object];
  if (n === 1) return you;
  if (id === 'corner' && n >= 3) return [ball(star), [2, 0, 0, 0.1], [0, 2, 0, 0.1], [0, 0, 2, 0.1]];
  if ((id === 'screen' || id === 'sides' || id === 'triangles') && !last) return id === 'screen' ? you : you.slice(1);
  const things = trace.objects.filter((o) => !['floor', 'tiles'].includes(o.model)).map(ball).filter((b) => b[2] - eye[2] < 13 && b[2] - eye[2] > -9);
  if (!things.length) things.push([0, -0.8, 4.5, 2.6]); // only a floor
  const sun = id === 'shade' ? [[...sunSpot(trace), 0.4]] : [];
  const way = id === 'world' || id === 'view' || id === 'corner' ? at3(bodyOf3(star, id), trace.follow.corner) : null;
  return [...you, ...things, ...sun, ...(way ? [[0, 0, 0, 0.3], [way[0], 0, 0, 0.1], [way[0], 0, way[2], 0.1]] : [])];
}

// Stand as close as possible with all of them in the picture, which is 4 wide and 3 high.
// Every ball pushes the camera back until it fits between the left and right, and the top and bottom of the frame.
function frameOf(balls, { yaw, pitch, lens }) {
  const [a, b] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  const ahead = [Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)];
  const right = [Math.cos(a), 0, -Math.sin(a)], up = [Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)];
  const high = 0.43 / lens; // a bit less than half, for some air around it
  const fit = (axis, half) => {
    let [lo, hi] = [-Infinity, Infinity];
    for (const p of balls) {
      const at = V.dot(p, axis), away = V.dot(p, ahead), r = p[3] * Math.hypot(1, half);
      lo = Math.max(lo, at + r - half * away);
      hi = Math.min(hi, at - r + half * away);
    }
    return { middle: (lo + hi) / 2, back: (hi - lo) / (2 * half) };
  };
  const [w, h] = [fit(right, high * (4 / 3)), fit(up, high)];
  const back = Math.min(w.back, h.back);
  const mid = balls.reduce((sum, p) => sum + V.dot(p, ahead), 0) / balls.length; // what we turn around
  const at = V.add(V.add(V.add([0, 0, 0], right, w.middle), up, h.middle), ahead, mid);
  return { dist: Math.max(0.5, mid - back), x: at[0], y: at[1], z: at[2] };
}

// The camera eases from stop to stop. Distances and zoom feel even when they are multiplied.
const blend = (a, b, f) => Object.fromEntries(Object.keys(a).map((k) => [k, k === 'dist' || k === 'lens' ? a[k] * (b[k] / a[k]) ** f : mix(a[k], b[k], f)]));

// ---------- where a corner is ----------

const at3 = (list, i) => (list && list[i * 3] === list[i * 3] ? [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]] : null); // NaN: behind the eye

// As a place in the world: the last answer that still had a z.
function bodyOf3(object, id) {
  const p = object.points;
  return id === 'corner' ? p.corner : id === 'world' ? p.world : p.view || p.world || p.corner;
}
// As pixels, on the glass.
const flatOf = (object, id) => (id === 'corner' ? object.points.corner : id === 'project' ? object.points.project : object.points.screen);

// Spin first or move first? Travel along whichever of the two ends where the reader's code put it.
function spinAndMove(object, p, end, f) {
  const turn = (q, a) => [q[0] * Math.cos(a) + q[2] * Math.sin(a), q[1], q[2] * Math.cos(a) - q[0] * Math.sin(a)];
  const add = (q, k) => [q[0] + object.position.x * k, q[1] + object.position.y * k, q[2] + object.position.z * k];
  const angle = Math.atan2(Math.sin(object.angle), Math.cos(object.angle));
  const [first, second] = [Math.min(1, f * 2), Math.max(0, f * 2 - 1)];
  const near = (q) => Math.hypot(q[0] - end[0], q[1] - end[1], q[2] - end[2]) < 0.01;
  if (near(add(turn(p, angle), 1))) return add(turn(p, angle * smooth(first)), smooth(second));
  if (near(turn(add(p, 1), angle))) return turn(add(p, smooth(first)), angle * smooth(second));
  return V.mix(p, end, smooth(f));
}

// ---------- pixels ----------

const canvases = new WeakMap(); // pixel data -> canvas, so it can be scaled
function asCanvas(data) {
  if (data instanceof HTMLCanvasElement) return data;
  if (!canvases.has(data)) {
    const w = data.length > 96 * 72 * 4 ? 480 : 96, c = newCanvas(w, w * 0.75);
    c.getContext('2d').putImageData(new ImageData(data, w, w * 0.75), 0, 0);
    canvases.set(data, c);
  }
  return canvases.get(data);
}

// near = light and warm, far = dark and cold
const DEPTH_COLORS = [[255, 226, 150], [255, 120, 140], [150, 82, 200], [62, 66, 150], [62, 66, 150]];
const heat = Uint32Array.from({ length: 256 }, (_, j) => {
  const f = (j / 255) * 3, i = Math.floor(f);
  const [r, g, b] = DEPTH_COLORS[i].map((v, k) => Math.round(mix(v, DEPTH_COLORS[i + 1][k], f - i)));
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
});
function depthPicture(depth) {
  const w = depth.length > 96 * 72 ? 480 : 96, h = w * 0.75;
  let lo = Infinity, hi = 0;
  for (const d of depth) if (d < Infinity) { lo = Math.min(lo, d); hi = Math.max(hi, d); }
  const out = new Uint32Array(w * h).fill(0xff442830), k = 255 / Math.max(hi - lo, 0.001);
  // The depth buffer counts rows from the bottom, a canvas from the top.
  if (w === 480) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = depth[(h - 1 - y) * w + x]; if (d < Infinity) out[y * w + x] = heat[((d - lo) * k) | 0]; }
  else depth.forEach((d, i) => { if (d < Infinity) out[i] = heat[((d - lo) * k) | 0]; });
  return new Uint8ClampedArray(out.buffer);
}

// The sheet holds what is painted right now. The next picture is painted over the last one, row by row.
const sheet = newCanvas(480, 360).getContext('2d', { willReadFrequently: true });
function paintSheet(trace, final, from, to, raw) {
  const last = stopsOf(trace.chapter).at(-2).id;
  const layer = (id) => {
    if (id === 'eye' || id === 'shade' || (id === last && id !== 'sides' && trace.chapter > 1)) return final;
    if (id === 'depth') return trace.heat ||= depthPicture(trace.big.depth || trace.thumbs.depth);
    return trace.big[id] || trace.thumbs[id];
  };
  sheet.clearRect(0, 0, 480, 360);
  sheet.imageSmoothingEnabled = false;
  const put = (image, share) => {
    if (!image || !share) return;
    const c = asCanvas(image), rows = Math.ceil(360 * share), k = c.width / 480;
    sheet.drawImage(c, 0, 0, c.width, rows * k, 0, 0, 480, rows);
    if (share < 1) { sheet.fillStyle = '#ffffff'; sheet.fillRect(0, rows, 480, 2); }
  };
  const [a, b] = [layer(from), layer(to)];
  put(a, 1);
  if (b !== a) put(b, raw);
  return Boolean(a || (b && raw));
}

// Every painted pixel as one small square in space, nearest on top: a depth buffer of its own.
// depth has one number per pixel, or one for every 5 by 5 in the small pictures on top of the page.
function splat(s, eye, depth, push, ratio) {
  const full = depth.length > 96 * 72, W = full ? 480 : 96, step = 480 / W;
  const colors = new Uint32Array(sheet.getImageData(0, 0, 480, 360).data.buffer);
  const [w, h] = s.size.map((v) => Math.round(v * ratio));
  if (s.layer?.canvas.width !== w || s.layer.canvas.height !== h) {
    s.layer = newCanvas(w, h).getContext('2d');
    s.image2 = s.layer.createImageData(w, h);
    s.nearest = new Float32Array(w * h);
  }
  const out = new Uint32Array(s.image2.data.buffer), nearest = s.nearest;
  out.fill(0); nearest.fill(Infinity);
  const blank = 0xff442830; // the background color, as one number
  const { c } = s, k = c.k * ratio, [x0, y0] = [c.x * ratio, c.y * ratio];
  const e = V.sub(eye, c.eye), [R, U, A] = [c.right, c.up, c.ahead];
  const [er, eu, ea] = [V.dot(e, R), V.dot(e, U), V.dot(e, A)];
  for (let i = 0; i < depth.length; i++) {
    const px = (i % W) * step + (step >> 1), row = ((i / W) | 0) * step + (step >> 1);
    const py = full ? 359 - row : row; // from the top
    const color = colors[py * 480 + px], z = depth[i];
    if (!color || (color === blank && z === Infinity)) continue;
    const d = z === Infinity ? 1 : z ** push;
    const dx = (px + 0.5 - 240) * PX * d, dy = (359.5 - py - 180) * PX * d;
    const far = ea + dx * A[0] + dy * A[1] + d * A[2];
    if (far < 0.05) continue;
    const sx = x0 + (k * (er + dx * R[0] + dy * R[1] + d * R[2])) / far;
    const sy = y0 - (k * (eu + dx * U[0] + dy * U[1] + d * U[2])) / far;
    const half = Math.max(0.5, Math.min(4, d * PX * step * (k / far) * 0.75));
    const xa = Math.max(0, Math.round(sx - half)), xb = Math.min(w, Math.round(sx + half));
    const ya = Math.max(0, Math.round(sy - half)), yb = Math.min(h, Math.round(sy + half));
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const j = y * w + x;
      if (far < nearest[j]) { nearest[j] = far; out[j] = color; }
    }
  }
  s.layer.putImageData(s.image2, 0, 0);
  s.put(eye, (g) => g.drawImage(s.layer.canvas, 0, 0, ...s.size), { floor: true });
}

// ---------- the scene ----------

// s = 2.5 is halfway between stop 2 and stop 3. `steady` remembers the frames, so they can follow things calmly.
function poseAt(trace, s, look = { yaw: 0, pitch: 0 }, steady) {
  const stops = stopsOf(trace.chapter);
  const k = Math.min(Math.floor(s), stops.length - 1), raw = s - k;
  const [from, to] = [stops[k].id, (stops[k + 1] || stops[k]).id];
  const composed = (id) => {
    const stop = stopAt(id, trace);
    if (id === 'eye') return { ...stop, x: 0, y: 0, z: 6 };
    stop.yaw += look.yaw;
    stop.pitch = clamp(stop.pitch + look.pitch, -8, 85);
    let frame = frameOf(subjects(id, trace), stop);
    if (steady) frame = steady[id] = steady[id] ? blend(steady[id], frame, steady.pace) : frame;
    return { ...stop, ...frame };
  };
  const now = blend(composed(from), composed(to), smooth(raw));
  return { from, to, raw, now, pose: { yaw: now.yaw, pitch: now.pitch, dist: now.dist, at: [now.x, now.y, now.z], lens: now.lens } };
}

// Where the sun hangs for an arrow toLight: close to the thing we follow.
function sunSpot(trace, toLight = trace.toLight) {
  const list = bodyOf3(trace.objects[trace.follow.object], 'eye'), count = list.length / 3;
  let mid = [0, 0, 0];
  for (let i = 0; i < count; i++) mid = V.add(mid, at3(list, i), 1 / count);
  return V.add(mid, [toLight.x, toLight.y, toLight.z], 2.9);
}

function drawJourney(s, trace, { from, to, raw, now }, more = {}) {
  const f = smooth(raw), n = trace.chapter, small = more.small;
  const fat = small ? 1.3 : 1;
  const { object: star, corner: mark, tri, pixel } = trace.follow;
  const cam = [trace.camera.x, trace.camera.y, trace.camera.z];
  const moved = 'view' in trace.objects[star].points || n >= 4 ? V.mix([0, 0, 0], cam, now.slide) : [0, 0, 0];
  const eye = V.sub(n >= 4 ? cam : [0, 0, 0], moved);
  const glass = (x, y) => [eye[0] + x, eye[1] + y, eye[2] + 1];
  const floor = -1.7;

  // the floor belongs to the world, so it slides when the world does
  if (now.grid > 0.02) {
    const add = (a, b, v) => s.fading(V.sub(a, moved), V.sub(b, moved), now.grid * Math.min(1, 1.25 - Math.abs(v)));
    for (let x = -8; x <= 8; x += small ? 4 : 1) add([x, floor, -4], [x, floor, 14], x / 8);
    for (let z = -4; z <= 14; z += small ? 4 : 1) add([-8, floor, z], [8, floor, z], (z - 5) / 9);
  }

  // Seen from you: rings on the floor, 2, 4, 6 and 8 steps around your feet
  if (now.rings > 0.02) for (const r of [2, 4, 6, 8]) {
    const ring = Array.from({ length: 48 }, (_, i) => [eye[0] + r * Math.sin(i * 0.1309), floor - moved[1], eye[2] + r * Math.cos(i * 0.1309)]);
    s.wires(ring, ring.map((_, i) => [i, (i + 1) % 48]), LOOK.z, fat, { alpha: now.rings * 0.75, floor: true });
    if (!small && raw === 0) s.text(ring[0], String(r), LOOK.z, { dy: 4 });
  }

  // ---- the objects, wherever the reader's functions have taken them so far
  const spinning = from === 'corner' && to === 'world';
  const painted = paintSheet(trace, more.final, from, to, raw);
  const depth = trace.big.depth || trace.thumbs.depth;
  const deep = depth && now.push > 0.001;
  if (deep) splat(s, eye, depth, now.push, more.ratio || 1);
  const bodies = trace.objects.map((object, o) => {
    const [a, b] = [bodyOf3(object, from), bodyOf3(object, to)];
    return Array.from({ length: a.length / 3 }, (_, i) => {
      const [p, q] = [at3(a, i), at3(b, i)];
      return a === b || raw === 0 ? p : spinning ? spinAndMove(object, p, q, raw) : V.mix(p, q, f);
    });
  });
  // The reader's drawing travels on the sides of its crate.
  if (trace.art && !small && now.body > 0.1) trace.objects.forEach((object, o) => {
    if (object.model === 'crate' && !(from === 'corner' && n >= 3 && raw === 0 && o !== star)) s.art(bodies[o], n <= 5, now.body);
  });
  // On the glass: the zero point plus the reader's numbers. toScreen moves the zero point to the corner
  // of the glass, so the picture only stays in its place if the numbers change just as much.
  const flats = now.flat > 0.02 && trace.objects.map((object, o) => bodies[o].map((body, i) => {
    const on = (id) => {
      const p = id === 'view' || (id === 'corner' && n > 1) ? null : at3(flatOf(object, id), i);
      return p && [p[0] * PX, p[1] * PX];
    };
    const [p, q] = [on(from), on(to)];
    if (!q && !p) return null;
    if (!p && q) return V.mix(body, glass(now.zx + q[0], now.zy + q[1]), f); // on its way along its line of sight
    const v = q ? V.mix(p, q, f) : p;
    return glass(now.zx + v[0], now.zy + v[1]);
  }));

  trace.objects.forEach((object, o) => {
    const main = o === star, many = bodies[o].length > 24;
    // In local space there is one crate. The others split off from it on their way to the world.
    const together = from === 'corner' && n >= 3 && !(main || object.model === trace.objects[star].model) ? f : 1;
    const alpha = now.body * together;
    const [body, color] = [bodies[o], object.color];
    if (alpha > 0.02 && object.triangles.length) {
      const own = from === 'corner' && raw === 0 && !main; // they would all lie on top of each other
      if (!own) {
        if (!small && !['floor', 'tiles'].includes(object.model)) s.shadow(body, floor - moved[1], alpha * now.grid);
        if (many && small) s.wires(body, object.edges, css(color, 0.9), 0.6, { alpha });
        else s.solid(body, object.triangles, color, { alpha: n <= 5 ? alpha * 0.55 : alpha, edge: many ? 0.95 : 1 });
        if (!many) for (const [a, b] of object.edges) s.line(body[a], body[b], css(color, 1.15), fat * 1.8, { bias: 0.02, alpha });
        if (!many && !small && n <= 5) for (const p of body) s.dot(p, 3, '#fff', { bias: 0.1, alpha });
      }
    }
    if (deep && !many && !small) for (const [a, b] of object.edges) s.line(body[a], body[b], css(color, 1.1), 1, { alpha: 0.35 * now.push, floor: true });
    if (!flats) return;
    const flat = flats[o], arrived = to === 'project' ? f : 1;
    if (many && n > 1) s.wires(flat, object.edges, css(color), fat * 0.8, { alpha: now.flat, bias: 0.05 });
    else {
      for (const [a, b] of object.edges) if (flat[a] && flat[b]) s.line(flat[a], flat[b], css(color, 1.2), fat * 1.7, { bias: 0.08, alpha: now.flat });
      flat.forEach((p, i) => {
        if (!p) return;
        const b = V.sub(body[i], eye);
        if (n > 1 && b[2] > 0.1) {
          s.line(eye, body[i], main && i === mark ? LOOK.pink : css(color, 1.2), main && i === mark ? 2.5 : 1.1, { parts: small ? 3 : 10, alpha: now.rays * (main && i === mark ? 1 : small ? 0.3 : 0.55) });
          if (!small) s.dot(V.add(eye, b, 1 / b[2]), 5, null, { ring: css(color, 1.2), bias: 0.06, alpha: now.rays * arrived });
        }
        s.dot(p, small ? 1.4 : n === 1 ? 3.4 : 2.7, n === 1 ? css(color) : '#fff', { bias: 0.1, alpha: now.flat });
      });
    }
  });

  // ---- the window, with whatever is painted on it
  if (now.glass > 0.02) {
    const frame = [[-0.8, -0.6], [-0.8, 0.6], [0.8, 0.6], [0.8, -0.6]].map(([x, y]) => glass(x, y));
    if (painted && !deep) {
      if (!small) s.image(sheet.canvas, glass(-0.8, -0.6), [1.6, 0, 0], [0, 1.2, 0], { alpha: now.glass });
      else s.image(sheet.canvas, glass(-0.8, -0.6), [1.6, 0, 0], [0, 1.2, 0]);
    }
    s.poly(frame, { fill: 'rgba(150,190,255,0.1)', alpha: now.glass, bias: -0.01 });
    if (more.rim !== 0) s.poly(frame, { stroke: '#cfe0ff', width: 2.2 * fat, bias: 0.01, alpha: now.glass * (more.rim ?? 1) });
  }
  if (now.eye > 0.02 && !small) s.eyeball(eye, undefined, now.eye);
  else if (now.eye > 0.5) s.dot(eye, 2.6, '#fff');

  // ---- the three directions, drawn where the numbers are measured from
  if (now.axes > 0.02) {
    const zero = [now.zx, now.zy, now.zz], long = mix(n >= 3 && from === 'corner' ? 1.9 : 1.5, 0.32, now.zz);
    const order = { bias: now.zz > 0.5 ? 0.12 : 0, alpha: now.axes };
    s.line(zero, V.add(zero, [long, 0, 0]), LOOK.x, fat * 2.6, order);
    s.line(zero, V.add(zero, [0, long, 0]), LOOK.y, fat * 2.6, order);
    if (now.zz < 0.9) s.line(zero, V.add(zero, [0, 0, long]), LOOK.z, fat * 2.6, { ...order, alpha: now.axes * (1 - now.zz) });
    if (!small && raw === 0 && now.eye > 0.5) s.text(zero, now.zz ? '(0, 0)' : '(0, 0, 0)', LOOK.dim, { dy: 20, bold: false });
  }

  // ---- the one we follow
  const body = bodies[star], flat = flats && flats[star];
  if (now.tape > 0.02 && body[mark]) { // 3 to the right, 2 up, 5 ahead
    const [x, y, z] = body[mark], order = { alpha: now.tape, bias: 0.05 };
    const way = [[0, 0, 0], [x, 0, 0], [x, 0, z], [x, y, z]];
    if (small) way.slice(1).forEach((p, i) => s.line(way[i], p, [LOOK.x, LOOK.z, LOOK.y][i], 2, order));
    else way.slice(1).forEach((p, i) => s.tape(way[i], p, [LOOK.x, LOOK.z, LOOK.y][i], order));
  }
  const pixels = isPixelStage(from) || from === 'eye';
  const onGlass = (i) => { const p = at3(trace.objects[star].points.screen, i); return p && glass(p[0] * PX - 0.8, p[1] * PX - 0.6); };
  if (!pixels) {
    const p = (now.flat > 0.5 && flat?.[mark]) || body[mark];
    if (tri && now.body > 0.1 && now.flat < 0.5) s.poly(tri.map((i) => body[i]), { fill: LOOK.pink, alpha: 0.4, bias: 0.05 });
    if (p) s.dot(p, small ? 3.4 : 6, LOOK.pink, { ring: '#fff', bias: 0.4 });
    if (p && !small && to !== 'eye') {
      const v = pointAt(trace, raw < 0.5 ? from : to);
      const digits = now.zz > 0.5 ? 0 : 1;
      if (v) s.text(p, `(${v.map((k) => (Number.isFinite(k) ? $n(k, digits) : '?')).join(', ')})`, LOOK.ink, { dx: 13, dy: -11, align: 'left' });
    }
  } else if (tri && pixel && !small) followPixel(s, trace, { from, to, raw, now, eye, glass, onGlass, body });
  else if (tri && small && from !== 'eye' && !deep) s.poly(tri.map(onGlass).filter(Boolean), { stroke: '#fff', width: 1.6, bias: 0.1 });
}

// One pixel and the triangle that won it. What lights up depends on the stop.
function followPixel(s, trace, { from, to, raw, now, eye, glass, onGlass, body }) {
  const { tri, pixel } = trace.follow;
  const show = to === 'eye' ? 1 - smooth(raw) : 1; // out of the way before you're back
  if (from === 'eye' || show < 0.02) return;
  const id = raw < 0.5 || to === 'eye' ? from : to;
  const way = [(pixel.x + 0.5 - 240) * PX, (pixel.y + 0.5 - 180) * PX, 1];
  const along = (d) => V.add(eye, way, d);
  const t = tri.map(onGlass);
  const flat = 1 - now.push;
  if (t.every(Boolean) && flat > 0.1) {
    if (id === 'sides' && trace.scores) t.forEach((p, i) => {
      const q = t[(i + 1) % 3], yes = trace.scores[i] >= 0;
      s.line(p, q, yes ? LOOK.y : LOOK.x, i ? 3 : 5, { bias: 0.1, alpha: flat });
      const mid = V.mix(p, q, 0.5);
      s.text(mid, yes ? '+' : '\u2212', yes ? LOOK.y : LOOK.x, { dy: -6 });
    });
    else s.poly(t, { stroke: '#fff', width: 2, bias: 0.1, alpha: show * flat });
  }
  if (now.push > 0.1) s.poly(tri.map((i) => body[i]), { stroke: '#fff', width: 2, bias: 1, alpha: show * now.push });

  // the line of sight through this pixel, and everything it meets
  const hit = along(trace.contest?.filter((k) => k.won).pop()?.depth || 1);
  const far = now.push > 0.1 || id === 'shade';
  if (far) s.line(eye, id === 'depth' ? along(Math.max(...trace.contest.map((k) => k.depth))) : hit, LOOK.pink, 2.5, { parts: 12, bias: 0.3, alpha: show });
  if (id === 'depth') for (const k of trace.contest) {
    const p = along(k.depth);
    s.dot(p, k.won ? 7 : 5, css(k.color, 1.1), { ring: k.won ? '#fff' : '#ffffff88', bias: 3 });
    if (trace.contest.length < 5) s.text(p, $n(k.depth, 1), k.won ? LOOK.ink : LOOK.dim, { dy: k.won ? -14 : 22 });
  }
  if (now.light * show > 0.05 && trace.normal) {
    const sun = sunSpot(trace), { normal, toLight } = trace;
    const v = (a) => [a.x, a.y, a.z];
    s.arrow(hit, V.add(hit, v(normal), 1.1), LOOK.sun, 3.5, { bias: 3 });
    s.arrow(hit, V.add(hit, v(toLight), 1.1), '#ffffff', 3, { bias: 3 });
    s.line(V.add(hit, v(toLight), 1.1), sun, '#ffffff', 1, { dash: [3, 6], alpha: 0.5 * show });
    s.text(V.add(hit, v(normal), 1.1), 'normal', LOOK.sun, { dy: -10 });
    const r = 0.24 * s.scale(sun), [x, y] = s.screen(s.cam(sun));
    s.put(sun, (g) => {
      const ball = g.createRadialGradient(x, y, r * 0.3, x, y, r * 3);
      ball.addColorStop(0, '#fff3c4'); ball.addColorStop(0.3, '#ffd25e'); ball.addColorStop(0.34, '#ffd25e66'); ball.addColorStop(1, '#ffd25e00');
      g.globalAlpha = show; g.fillStyle = ball; g.beginPath(); g.arc(x, y, r * 3, 0, 7); g.fill();
    }, { bias: 2 });
  }
  if (id === 'texture' && trace.uv) s.labels.push((g) => { // the image, and the spot this pixel copies
    const image = textureOf(trace.objects[trace.follow.object].texture), w = 104, wide = s.size[0] > 900;
    const [x0, y0] = wide ? [s.size[0] - w - 24, 64] : [12, 44];
    g.imageSmoothingEnabled = true;
    g.drawImage(image, x0, y0, w, w);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x0, y0, w, w);
    const [x, y] = [x0 + clamp(trace.uv.u, 0, 1) * w, y0 + (1 - clamp(trace.uv.v, 0, 1)) * w];
    const [px, py] = s.screen(s.cam(hit));
    g.strokeStyle = LOOK.pink; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke();
    g.fillStyle = LOOK.pink; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
  });
  const at = far ? hit : along(1), r = far ? 5 : 4 * PX;
  if (far && id !== 'depth') s.dot(at, r, LOOK.pink, { ring: '#fff', bias: 3, alpha: show });
  if (!far) s.poly([[-r, -r], [-r, r], [r, r], [r, -r]].map(([x, y]) => V.add(at, [x, y, 0])), { fill: LOOK.pink, stroke: '#fff', width: 2, bias: 0.2 });
}

const textures = { crate: CRATE_PICTURE };
function textureOf(name) {
  if (!textures[name]) {
    const c = textures[name] = newCanvas(48, 48), g = c.getContext('2d');
    for (let v = 0; v < 12; v++) for (let u = 0; u < 8; u++) { g.fillStyle = (u + v) % 2 ? '#ce3c76' : '#f0ece4'; g.fillRect(u * 6, 44 - v * 4, 6, 4); }
  }
  return textures[name];
}

// ---------- the words for a stop ----------

const chip = (rgb) => `<i class="chip" style="background:${tint(rgb)}"></i>`;

// Read from the picture back to the corners, these answer "why is this pixel this color?" again and again.
function tellStop(trace, id, pinned) {
  const { follow, contest } = trace, n = trace.chapter;
  const thing = { crate: 'crate', monkey: 'monkey', floor: 'floor', tiles: 'floor' }[trace.objects[follow.object].model];
  const v = (step) => saying(trace, step);
  if (pinned && !follow.tri && isPixelStage(id)) return `${chip(trace.rgb)}Background. All <b>${trace.asked}</b> triangles said no.`;
  switch (id) {
    case 'shade': return `${chip((n >= 9 ? trace.plain : trace.objects[follow.object].color).map((v) => v * trace.light))}is ${chip(n >= 9 ? trace.plain : trace.objects[follow.object].color)}\u00d7 <b>${$n(trace.light, 2)}</b>. ${n >= 8 ? 'Only the pixels you can see were kept.' : `This triangle ${trace.light > 0.75 ? 'faces the sun' : trace.light > 0.21 ? 'is tilted' : 'faces away'}.`}`;
    case 'texture': return trace.uv ? `${chip(trace.plain)}is copied from this spot of the image.` : `The ${thing} has no image, so it keeps its one color.`;
    case 'depth': return trace.thumbs.depth.every((d) => d === Infinity) ? 'Your <code>depthBuffer</code> is still empty, so no pixel knows how far back it belongs.' : !contest?.length ? 'Nothing is painted here yet.' : contest.length > 1 ? `<b>${contest.length}</b> triangles want this pixel. ${contest.filter((k) => k.won).length ? `The one at <b class="z">${$n(contest.filter((k) => k.won).pop().depth, 1)}</b> wins.` : ''}` : `Only one triangle wants this pixel. It's <b class="z">${$n(trace.depth, 1)}</b> away.`;
    case 'triangles': return trace.inside ? `All three sides say yes, so this pixel is painted.${contest?.length > 1 && n < 8 ? ` <b>${contest.length}</b> triangles did that, and the last one stays.` : ''}` : 'Not painted: <code>insideTriangle</code> says no.';
    case 'sides': return trace.scores ? 'Is the pixel on the right of each side? <span class="y">+</span> is yes, <span class="x">\u2212</span> is no.' : 'Your <code>edge</code> will color this window.';
    case 'screen': return n === 1 ? `Now measured from the bottom left corner: ${v('screen')}.` : `Same spot, now measured from the bottom left: ${v('screen')}.`;
    case 'project': return 'Rings: where the lines cross the window. Dots: where your code puts them.';
    case 'view': return `The world slid over, so you are at (0, 0, 0). Measured from you: ${v('view')}.`;
    case 'world': return n >= 4 ? `Everything in its place: ${v('world')}. Drag the eye, and this doesn't change.` : `Every crate goes to its place. This corner is now at ${v('world')}.`;
    case 'corner': return n === 1 ? `The dots, measured from the middle: ${v('corner')}.` : n === 2 ? `One corner of the crate, measured from your eye: ${v('corner')}.`
      : `It all starts with corner ${v('corner')} in the ${thing}'s own list.${thing === 'crate' ? ' Pull it.' : ''}`;
  }
  return pinned ? `${chip(trace.rgb)}Why is this pixel this color?` : n >= 6 ? 'Drag the picture, or click one of its pixels.' : 'Drag the picture to step out of it.';
}

// ---------- the ride itself ----------

// stage: the box around the viewer's canvas. row: gets the two buttons and the words between them.
// wide: fills its own box all the time, with the window somewhere inside it (start and finish pages).
class Ride {
  constructor({ stage, row, state, onMove, wide = false }) {
    this.state = state;
    this.wide = wide;
    this.row = row;
    this.onMove = onMove || (() => {});
    this.stops = stopsOf(state.chapter);
    this.end = this.stops.length - 1;
    this.final = stage.querySelector('canvas');
    this.box = stage;
    this.look = { yaw: 0, pitch: 0 };
    this.steady = { pace: 1 };
    state.follow = { object: 0, corner: state.chapter === 1 ? 5 : 2 };

    this.holder = document.createElement('div');
    this.holder.className = 'outside';
    this.final.after(this.holder);
    this.stage = new Stage(this.holder, {
      label: 'Your picture hanging in a window, with your eye in front of it and the world behind it.',
      start: { ...EYE_VIEW, lens: 1 }, aspect: 0.75, turn: [-1e9, 1e9], tilt: [-90, 90],
      grips: this.grips(),
      draw: (s) => {
        if (!this.trace) return;
        s.size = [this.holder.clientWidth, this.wide ? this.holder.clientHeight : this.holder.clientWidth * 0.75];
        drawJourney(s, this.trace, this.at, { final: this.final, ratio: wide ? 1 : Math.min(2, devicePixelRatio || 1), rim: this.resting ? 0 : 1 });
      },
    });
    this.stage.orbit = (yaw, pitch) => {
      if (this.resting) this.go(this.end - 1, 1.3);
      this.look.yaw = clamp(this.look.yaw + yaw, -110, 110);
      this.look.pitch = clamp(this.look.pitch + pitch, -40, 60);
    };
    const hold = this.stage.hold;
    this.stage.hold = () => { hold.call(this.stage); this.touched = true; if (this.touring) this.stopTour(); };

    this.title = document.createElement('code');
    this.title.className = 'stop';
    this.holder.append(this.title);

    row.innerHTML = '<button type="button" class="back"></button><p></p><button type="button" class="on"></button>';
    [this.backButton, this.words, this.onButton] = row.children;
    this.backButton.onclick = () => { this.stopTour(); this.step(-1); };
    this.onButton.onclick = () => { this.stopTour(); this.step(1); };
    this.pressing();
    this.jump(this.end);
  }

  get resting() { return this.s >= this.end; }
  get id() { return this.stops[Math.round(this.s)].id; }
  near(id) { return this.trace && Math.abs(this.s - this.stops.findIndex((k) => k.id === id)) < 0.2; }

  // ---------- things to grab in the scene ----------

  grips() {
    const { state } = this;
    const eye = () => state.camera.position;
    const pulled = () => { const p = this.trace && at3(this.trace.objects[this.trace.follow.object].points.corner, this.trace.follow.corner); return p || [0, 0, 0]; };
    return [
      { // the pink corner, at the very start: pull the crate out of shape
        label: 'Corner', hide: () => !(this.near('corner') && this.canPull), get: () => [0, 0],
        at: ([a, b]) => V.add(V.add(pulled(), this.stage.c.right, a), this.stage.c.up, b),
        set: ([a, b]) => {
          const { right, up } = this.stage.c;
          const [x, y, z] = V.add(V.add(pulled(), right, a), up, b).map((v) => clamp(Math.round(v * 100) / 100, -2.6, 2.6));
          state.pull = { corner: this.trace.follow.corner, to: { x, y, z } };
        },
      },
      { // the eye, while it is still a thing in the world
        label: 'Your eye', hide: () => !(state.chapter >= 4 && this.near('world')), get: () => [eye().x, eye().z], at: ([x, z]) => [x, eye().y, z],
        set: ([x, z]) => { state.drift = false; this.moved = true; eye().x = clamp(x, -4, 4); eye().z = clamp(z, -3, 5); },
      },
      { // the sun, on the same disc of directions as in the picture
        label: 'Sun', hide: () => !(state.sun?.move && this.near('shade')), get: () => (state.sun?.at ? [...state.sun.at] : [0, 0]),
        at: (p) => (state.sun?.move && this.trace ? sunSpot(this.trace, state.sun.aim(...p)) : [0, 0, 0]),
        set: (p) => state.sun.move(...p),
      },
    ];
  }

  get canPull() { return this.state.chapter >= 3 && this.trace.objects[this.trace.follow.object].model === 'crate'; }

  // ---------- picking a pixel, and dragging the picture ----------

  pressing() {
    let from = null, turned = false;
    const down = (e) => { from = [e.clientX, e.clientY]; turned = false; };
    this.final.addEventListener('pointerdown', (e) => { if (this.trace && !this.final.classList.contains('live')) down(e); });
    this.final.addEventListener('pointermove', (e) => {
      if (!from || !e.buttons) return;
      const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]];
      if (!turned && Math.hypot(dx, dy) < 8) return;
      if (!turned) { turned = true; this.final.setPointerCapture(e.pointerId); this.stage.hold(); }
      this.stage.orbit(dx * 0.45, dy * 0.35);
      from = [e.clientX, e.clientY];
    });
    for (const type of ['pointerup', 'pointercancel']) this.final.addEventListener(type, () => { from = null; });
    this.final.addEventListener('click', (e) => { if (!turned && this.trace) this.ask(this.pixelAt(e, this.final)); });
    this.final.addEventListener('keydown', (e) => this.keys(e));
    // The window can also be clicked while you're outside.
    const c = this.stage.canvas;
    let start = null;
    c.addEventListener('pointerdown', (e) => { start = [e.clientX, e.clientY]; });
    c.addEventListener('click', (e) => {
      if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6 || !this.trace) return;
      const p = this.throughGlass(e);
      if (p) this.ask(p);
    });
  }

  pixelAt(e, el) {
    const r = el.getBoundingClientRect();
    return { x: clamp(Math.floor(((e.clientX - r.left) / r.width) * 480), 0, 479), y: clamp(359 - Math.floor(((e.clientY - r.top) / r.height) * 360), 0, 359) };
  }

  // Which pixel of the window is under the pointer?
  throughGlass(e) {
    const { c } = this.stage, r = this.stage.canvas.getBoundingClientRect();
    if (this.at.now.slide < 1) return null;
    const way = V.add(V.add(c.ahead, c.right, (e.clientX - r.left - c.x) / c.k), c.up, -(e.clientY - r.top - c.y) / c.k);
    const p = V.add(c.eye, way, (1 - c.eye[2]) / way[2]);
    const [x, y] = [Math.floor(p[0] / PX + 240), Math.floor(p[1] / PX + 180)];
    return x >= 0 && x < 480 && y >= 0 && y < 360 ? { x, y } : null;
  }

  // Enter picks the middle pixel, Shift + arrows move it, Escape lets go.
  keys(e) {
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
    const at = this.asked || { x: 240, y: 180 };
    if (e.key === 'Enter') this.ask(at);
    else if (e.key === 'Escape') this.ask(null);
    else if (e.shiftKey && step) { e.preventDefault(); e.stopImmediatePropagation(); this.ask({ x: clamp(at.x + step[0], 0, 479), y: clamp(at.y + step[1], 0, 359) }); }
  }

  // Follow this pixel. While there are no solid triangles yet, follow the nearest corner instead.
  ask(pixel) {
    this.stopTour();
    const n = this.state.chapter;
    this.asked = n >= 6 ? pixel : null;
    if (!pixel) this.state.follow = { ...this.home };
    else if (n >= 6) this.state.follow = { pixel };
    else if (n !== 5) {
      let best = Infinity;
      this.trace.objects.forEach((o, object) => {
        for (let corner = 0; corner < o.points.screen.length / 3; corner++) {
          const p = at3(o.points.screen, corner), d = p ? Math.hypot(p[0] - pixel.x, p[1] - pixel.y) : Infinity;
          if (d < best) { best = d; this.state.follow = { object, corner }; }
        }
      });
    }
    // Pull back far enough to see the answer.
    if (pixel && this.resting) this.go(this.end - 1, 1.1);
    this.label();
  }

  // ---------- moving along ----------

  // One stop back or on. "Why?" skips stops that have nothing to say about this pixel.
  step(d) {
    let to = clamp((this.goal ? this.goal.to : Math.round(this.s)) + d, 0, this.end);
    if (this.asked && d < 0 && this.stops[to].id === 'texture' && !this.trace?.uv) to--;
    this.go(to, 1.1);
  }
  lookAt(id) {
    this.stopTour();
    const to = this.stops.findIndex((s) => s.id === id);
    // Asking for the stop you're at brings the picture back.
    if (to >= 0) this.go(!this.goal && this.s === to ? this.end : to, Math.max(1.2, Math.abs(to - this.s) / 1.6));
  }
  // speed: stops per second. hold: seconds to wait at every stop on the way.
  go(to, speed = 1.2, hold = 0, then) {
    this.goal = { to, speed, hold, then, wait: 0 };
    if (CALM) { this.goal = null; this.jump(to); then?.(); }
  }

  // By itself: into the machine, through one piece of it or through all of them, and home into the picture.
  // Touch anything and it stops. `pause`: seconds to look around at every stop.
  film(first, last, pause, then) {
    if (CALM) return then?.();
    this.touring = true;
    this.steady = { pace: 1 };
    this.jump(first);
    this.holder.animate([{ opacity: 0 }, { opacity: 1 }], 400);
    const home = () => this.go(this.end, Math.max(0.9, (this.end - last) / 1.8), 0, () => { this.touring = false; then?.(); });
    this.rest(pause, () => this.go(last, 0.9, pause, () => this.rest(pause + 0.8, home)));
  }
  // The new piece at work, right after it was finished.
  premiere(id, then) {
    const at = this.stops.findIndex((s) => s.id === id);
    this.film(Math.max(0, at - 1), at, 0.7, then);
  }
  rest(seconds, then) { if (this.touring) this.goal = { to: this.s, speed: 1, wait: seconds, then }; }
  stopTour() { if (this.touring) { this.touring = false; this.goal = null; } }

  jump(s) {
    this.s = clamp(s, 0, this.end);
    this.holder.hidden = this.resting && !this.wide;
    this.box.classList.toggle('out', !this.resting);
    const need = [...new Set([Math.floor(this.s), Math.ceil(this.s)].map((i) => this.stops[i].id))];
    this.state.big = this.resting ? [] : [...need.filter((id) => ['sides', 'triangles', 'texture'].includes(id)), ...(need.some((id) => stopHasDepth(id)) && this.state.chapter >= 8 ? ['depth'] : [])];
    if (this.resting) { this.look = { yaw: 0, pitch: 0 }; this.steady = { pace: 1 }; }
    this.stage.dirty = true;
    this.onMove(this.s, this.resting ? null : this.id);
    this.label();
  }

  label() {
    const to = Math.round(this.s), before = this.stops[to - 1], after = this.stops[to + 1];
    const set = (el, html) => { if (el.innerHTML !== html) el.innerHTML = html; };
    const name = (s) => (s.chapter ? CHAPTERS[s.chapter - 1].step : s.label);
    set(this.backButton, this.asked && to > 0 && to < this.end ? '\u25c0 But why?' : this.resting ? (this.asked ? '\u25c0 Why?' : '\u25c0 Pull back') : `\u25c0 ${before ? name(before) : 'Start'}`);
    set(this.onButton, `${after ? name(after) : ''} \u25b6`);
    this.backButton.disabled = !before || !this.trace;
    this.onButton.style.visibility = this.resting ? 'hidden' : '';
    if (!this.trace) return set(this.words, '');
    const stop = this.stops[to];
    set(this.title, this.resting || !stop.fn ? '' : `${stop.fn}()`);
    set(this.words, `${tellStop(this.trace, stop.id, Boolean(this.asked))}${this.state.pull && to === 0 ? ' <button type="button" class="undo">Undo</button>' : ''}`);
    const undo = this.words.querySelector('.undo');
    if (undo) undo.onclick = () => { this.state.pull = null; };
  }

  // Where the window is on the screen, while you look through it on a wide page.
  window() {
    const { c } = this.stage;
    if (!c || !this.resting) return null;
    const [a, b] = [[-0.8, 0.6, 1], [0.8, 0.6, 1]].map((p) => this.stage.screen(this.stage.cam(p)));
    return { left: a[0], top: a[1], width: b[0] - a[0] };
  }

  // Called once per screen refresh.
  tick(dt) {
    const g = this.goal;
    if (g?.wait > 0) g.wait -= dt;
    else if (g) {
      const d = Math.sign(g.to - this.s) * dt * g.speed, next = this.s + d;
      if (Math.abs(g.to - this.s) <= Math.abs(d) || !d) { this.goal = null; this.jump(g.to); g.then?.(); }
      else {
        const stop = d > 0 ? Math.floor(next) : Math.ceil(next);
        const passes = g.hold && (d > 0 ? stop > this.s + 1e-6 : stop < this.s - 1e-6);
        this.jump(passes ? stop : next);
        if (passes) g.wait = g.hold;
      }
    }
    if (this.touring) this.look.yaw = 7 * Math.sin((this.clock = (this.clock || 0) + dt) * 0.5);
    if (this.trace) this.standAside(dt);
    if (!this.trace || (this.resting && !this.wide)) return;
    if (this.wide) {
      const [w, h] = [this.holder.clientWidth, this.holder.clientHeight], beside = w > 900;
      Object.assign(this.stage, { aspect: h / w, middle: beside ? [0.69, 0.47] : [0.5, 0.5], fit: beside ? Math.min(0.8, (w * 0.54 * 0.75) / h) : Math.min(0.96, (w * 0.72) / h) });
    }
    this.steady.pace = 1 - Math.exp(-5 * dt);
    this.at = poseAt(this.trace, this.s, this.look, this.steady);
    this.stage.pose = { ...this.at.pose, ride: 0 };
    if (this.resting && !this.news) return;
    this.news = false;
    this.stage.dirty = true;
  }

  // If you stand exactly at (0, 0, 0), measuring from there or from you is the same. So take a step to the
  // side at those two stops, and back again afterwards.
  standAside(dt) {
    const { state } = this, p = state.camera.position;
    const here = state.chapter >= 4 && !this.resting && ['world', 'view'].includes(this.id);
    if (here && this.home0 === undefined && Math.hypot(p.x, p.y, p.z) < 0.7 && !state.drift) this.home0 = p.x;
    if (this.home0 === undefined) return;
    if (state.push || this.moved) { this.home0 = undefined; this.moved = false; return; } // you walk yourself
    p.x = glide(p.x, here ? 1.5 : this.home0, dt, 4);
    if (!here && p.x === this.home0) this.home0 = undefined;
  }

  show(trace) {
    this.trace = trace;
    this.news = true;
    // Follow a crate to begin with, if there is one.
    if (!this.settled) {
      this.settled = true;
      const crate = trace.objects.findIndex((o) => o.model === 'crate');
      this.home = { object: Math.max(0, crate), corner: this.state.follow.corner ?? 2 };
      if (!this.asked) this.state.follow = { ...this.home };
    }
    this.at ||= poseAt(trace, this.s, this.look);
    this.label();
  }
}
const stopHasDepth = (id) => ['depth', 'texture', 'shade', 'eye'].includes(id);
