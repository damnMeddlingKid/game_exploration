// The part of the renderer that readers do not write.
//
// Both functions below are never called on the page. Their source text is pasted
// around the reader's code to make a Web Worker (see runner.js), so an endless
// loop in an exercise can be stopped without freezing the page.

// Everything here is in scope for the reader's code.
function runtimeHead() {
  const WIDTH = 480;
  const HEIGHT = 360;
  const ZOOM = 300;

  // Spin a point around the vertical axis through (0, 0, 0).
  function rotateY(point, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { x: point.x * c + point.z * s, y: point.y, z: point.z * c - point.x * s };
  }
}

function runtimeTail() {
  // The arrow that goes from q to p.
  function subtract(p, q) {
    return { x: p.x - q.x, y: p.y - q.y, z: p.z - q.z };
  }

  // An arrow at a right angle to both p and q.
  function cross(p, q) {
    return {
      x: p.y * q.z - p.z * q.y,
      y: p.z * q.x - p.x * q.z,
      z: p.x * q.y - p.y * q.x,
    };
  }

  // The same arrow, made exactly 1 long.
  function normalize(p) {
    const length = Math.hypot(p.x, p.y, p.z) || 1;
    return { x: p.x / length, y: p.y / length, z: p.z / length };
  }

  const TO_LIGHT = normalize({ x: 1, y: 1.4, z: -1 });
  const NEAR = 0.1; // anything closer than this is behind or touching the camera
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const depthBuffer = new Float64Array(WIDTH * HEIGHT);
  const models = {};
  let crateTexture = null;
  let painted = 0; // pixels filled so far

  // The direction a triangle faces. Readers get this ready-made.
  function faceNormal(a, b, c) {
    return normalize(cross(subtract(b, a), subtract(c, a)));
  }

  // ---------- models ----------

  // A 2 x 2 x 2 cube around (0, 0, 0). Each face lists its corners clockwise.
  models.crate = (() => {
    const p = [[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1],[-1,-1,1],[-1,1,1],[1,1,1],[1,-1,1]];
    const faces = [[0,1,2,3],[7,6,5,4],[4,5,1,0],[3,2,6,7],[1,5,6,2],[4,0,3,7]];
    const uv = [{ u: 0, v: 0 }, { u: 0, v: 1 }, { u: 1, v: 1 }, { u: 1, v: 0 }];
    return {
      points: p.map(([x, y, z]) => ({ x, y, z })),
      triangles: faces.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]),
      uvs: faces.flatMap(() => [[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]]),
      edges: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]],
    };
  })();

  models.floor = {
    points: [{ x: -2.4, y: 0, z: -2.6 }, { x: -2.4, y: 0, z: 5 }, { x: 2.4, y: 0, z: 5 }, { x: 2.4, y: 0, z: -2.6 }],
    triangles: [[0, 1, 2], [0, 2, 3]],
    uvs: [[{ u: 0, v: 0 }, { u: 0, v: 1 }, { u: 1, v: 1 }], [{ u: 0, v: 0 }, { u: 1, v: 1 }, { u: 1, v: 0 }]],
    edges: [],
  };

  // ---------- pixels ----------

  // Row 0 is the bottom row. The canvas counts from the top, so turn it over here, once.
  function setPixel(x, y, r, g, b) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!(x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT)) return;
    const i = ((HEIGHT - 1 - y) * WIDTH + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  }

  function clear() {
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 48; pixels[i + 1] = 40; pixels[i + 2] = 68; pixels[i + 3] = 255;
    }
    depthBuffer.fill(Infinity);
  }

  function drawDot(p, r, g, b, size = 3) {
    for (let dy = -size; dy <= size; dy++)
      for (let dx = -size; dx <= size; dx++)
        if (dx * dx + dy * dy <= size * size + 1) setPixel(p.x + dx, p.y + dy, r, g, b);
  }

  function drawLine(a, b, r, g, bl) {
    const steps = Math.min(2000, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))) || 1);
    for (let i = 0; i <= steps; i++)
      setPixel(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, r, g, bl);
  }

  // ---------- running the reader's functions ----------

  // Call one of the reader's functions and complain in plain words if the answer is unusable.
  function ask(name, fn, keys, ...args) {
    if (typeof fn !== 'function')
      throw new Error(`I can't find a function called ${name}. Was it renamed or deleted?`);
    const result = fn(...args);
    if (result === undefined) throw new Error(`${name} didn't return anything. Is there a return at the end?`);
    if (result === null || typeof result !== 'object') throw new Error(`${name} should return an object with ${keys.join(', ')}.${typeof result === 'string' ? ' JavaScript can\'t add two objects with +. Add x, y and z one by one.' : ''}`);
    for (const k of keys)
      if (typeof result[k] !== 'number' || Number.isNaN(result[k]))
        throw new Error(`${name} returned an object whose ${k} is ${result[k]}. It should be a number, so check the names you used.${name === 'worldToView' ? ' The camera\'s x is camera.position.x.' : ''}`);
    return result;
  }

  const toWorld = (p, object) => ask('localToWorld', localToWorld, ['x', 'y', 'z'], p, object);
  const toView = (p, camera) => ask('worldToView', worldToView, ['x', 'y', 'z'], p, camera);
  // From a point in front of the camera to a pixel. z rides along for later chapters.
  function toPixel(p) {
    const flat = ask('project', project, ['x', 'y'], p);
    const s = ask('toScreen', toScreen, ['x', 'y'], flat);
    return { x: s.x, y: s.y, z: p.z };
  }

  // ---------- drawing ----------

  function drawWire(points, edges, color, dots) {
    const screen = points.map((p) => (p.z > NEAR ? toPixel(p) : null));
    for (const [a, b] of edges)
      if (screen[a] && screen[b]) drawLine(screen[a], screen[b], ...color);
    if (dots) for (const s of screen) if (s) drawDot(s, 255, 255, 255);
  }

  function sampleTexture(texture, u, v) {
    if (texture === 'checker') {
      const on = (Math.floor(u * 8) + Math.floor(v * 12)) % 2 === 0;
      return on ? [240, 236, 228] : [206, 60, 118];
    }
    const { width, height, data } = texture;
    const col = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
    const row = Math.min(height - 1, Math.max(0, Math.floor((1 - v) * height)));
    const i = (row * width + col) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  }

  function fillTriangle(a, b, c, color, uvs, texture, light, chapter) {
    const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const total = chapter >= 8 ? edge(a, b, c) : 1;
    const corners = uvs && [a, b, c].map((p, i) => ({ u: uvs[i].u, v: uvs[i].v, z: p.z }));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        if (!insideTriangle(a, b, c, p)) continue;
        let [r, g, bl] = color;
        if (chapter >= 8) {
          const w = { a: edge(b, c, p) / total, b: edge(c, a, p) / total, c: edge(a, b, p) / total };
          const depth = 1 / (w.a / a.z + w.b / b.z + w.c / c.z);
          if (!isClosest(x, y, depth, depthBuffer)) continue;
          if (texture && corners) {
            const { u, v } = pixelUV(w, ...corners);
            [r, g, bl] = sampleTexture(texture, u, v);
          }
        }
        setPixel(x, y, r * light, g * light, bl * light);
        painted++;
      }
    }
  }

  // One arrow per triangle, from its middle, along its normal.
  function drawNormals(model, world, camera) {
    for (const [i, j, k] of model.triangles) {
      const [a, b, c] = [world[i], world[j], world[k]];
      const mid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
      const eye = camera.position;
      // Skip triangles that face away from the camera, as the fill does.
      const out = cross(subtract(b, a), subtract(c, a));
      if (out.x * (a.x - eye.x) + out.y * (a.y - eye.y) + out.z * (a.z - eye.z) >= 0) continue;
      const n = faceNormal(a, b, c);
      const [from, to] = [mid, { x: mid.x + n.x * 1.3, y: mid.y + n.y * 1.3, z: mid.z + n.z * 1.3 }].map((p) => toView(p, camera));
      if (from.z < NEAR || to.z < NEAR) continue;
      const [s, e] = [toPixel(from), toPixel(to)];
      for (const d of [-1, 0, 1]) { drawLine({ x: s.x + d, y: s.y }, { x: e.x + d, y: e.y }, 255, 240, 120); drawLine({ x: s.x, y: s.y + d }, { x: e.x, y: e.y + d }, 255, 240, 120); }
      drawDot(e, 255, 240, 120, 5);
    }
  }

  const TRI_COLORS = [[232,93,117],[244,162,97],[233,196,106],[96,190,152],[84,160,222],[150,120,220],
                      [240,130,180],[120,200,210],[200,210,110],[230,120,80],[110,130,230],[190,140,200]];

  function drawObject(object, camera, chapter) {
    const model = models[object.model];
    if (!model) return;
    const world = model.points.map((p) => toWorld(p, object));
    const view = chapter >= 4 ? world.map((p) => toView(p, camera)) : world;
    if (chapter <= 4) return drawWire(view, model.edges, object.color, true);

    const screen = view.map((p) => (p.z > NEAR ? toPixel(p) : null));
    const before = painted;
    model.triangles.forEach(([i, j, k], n) => {
      const a = screen[i], b = screen[j], c = screen[k];
      if (!a || !b || !c) return;
      let color = object.color;
      let light = 1;
      if (chapter === 6) color = TRI_COLORS[n % TRI_COLORS.length];
      if (chapter >= 7) {
        const normal = faceNormal(world[i], world[j], world[k]);
        light = brightness(normal, TO_LIGHT);
      }
      const texture = chapter >= 9 ? (object.texture === 'crate' ? crateTexture : object.texture) : null;
      fillTriangle(a, b, c, color, model.uvs && model.uvs[n], texture, light, chapter);
    });
    if (object.arrows) drawNormals(model, world, camera);
    // Outlines show where a crate is until the reader's code fills it.
    if (chapter === 6 && painted === before) drawWire(view, model.edges, [140, 126, 172], false);
  }

  // ---------- scenes, one or more per chapter ----------

  const WOOD = [214, 170, 120];
  const PINK = [236, 120, 170];
  const BLUE = [120, 170, 240];
  const at = (x, y, z) => ({ x, y, z });

  const SMILEY = (() => {
    const list = [];
    for (let i = 0; i < 40; i++) list.push({ x: 120 * Math.cos((i / 40) * 6.2832), y: 120 * Math.sin((i / 40) * 6.2832) });
    for (let i = 0; i <= 12; i++) list.push({ x: 70 * Math.cos(3.5 + i * 0.215), y: 70 * Math.sin(3.5 + i * 0.215) });
    list.push({ x: -42, y: 40 }, { x: 42, y: 40 });
    return list;
  })();

  function threeCrates(t) {
    return [
      { model: 'crate', position: at(-2.6, -0.4, 7), angle: t * 0.7, color: PINK },
      { model: 'crate', position: at(0, 0.5, 9), angle: -t * 0.5, color: WOOD },
      { model: 'crate', position: at(2.6, -0.4, 7), angle: t, color: BLUE },
    ];
  }

  const SCENES = {
    crates: threeCrates,
    crate: (t) => [{ model: 'crate', position: at(0, -0.2, 4.4), angle: t * 0.6, color: WOOD, texture: 'crate' }],
    normals: (t) => [{ model: 'crate', position: at(0, -1.5, 6.2), angle: 0.7 + t * 0.4, color: WOOD, arrows: true }],
    monkey: (t) => [{ model: 'monkey', position: at(0, 0, 3.6), angle: Math.sin(t * 0.6) * 0.6, color: [226, 190, 160] }],
    // The near crate is listed first, so without a depth buffer the far one covers it.
    overlap: (t) => [
      { model: 'crate', position: at(-0.6, -0.3, 4.6), angle: 0.5 + t * 0.5, color: PINK, texture: 'crate' },
      { model: 'crate', position: at(1, 0.4, 7.4), angle: -t * 0.4, color: BLUE, texture: 'crate' },
    ],
    floor: () => [{ model: 'floor', position: at(0, -1, 4), angle: 0, color: PINK, texture: 'checker' }],
    everything: (t) => [
      { model: 'floor', position: at(0, -1.2, 5), angle: 0, color: PINK, texture: 'checker' },
      { model: 'monkey', position: at(0, 0.45, 5), angle: Math.sin(t * 0.5) * 0.9, color: [226, 190, 160] },
      { model: 'crate', position: at(-2.6, -0.2, 7.4), angle: t * 0.4, color: WOOD, texture: 'crate' },
      { model: 'crate', position: at(2.6, -0.2, 7.4), angle: -t * 0.4, color: WOOD, texture: 'crate' },
    ],
  };

  // Ask the reader's function about every pixel: green for positive, red for negative.
  function paintSides(scene, t) {
    const a = { x: WIDTH / 2, y: HEIGHT / 2 };
    const b = { x: a.x + 110 * Math.sin(0.5 + t * 0.4), y: a.y + 110 * Math.cos(0.5 + t * 0.4) };
    const ab = { x: b.x - a.x, y: b.y - a.y };
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        const score = scene === 'ahead' ? dot(ab, { x: p.x - a.x, y: p.y - a.y }) : edge(a, b, p);
        if (score > 0) setPixel(x, y, 52, 128, 84);
        else if (score < 0) setPixel(x, y, 142, 56, 66);
      }
    }
    // The arrow from a to b.
    const [ux, uy] = [ab.x / 110, ab.y / 110];
    for (let d = -2; d <= 2; d++) {
      drawLine({ x: a.x - uy * d, y: a.y + ux * d }, { x: b.x - uy * d, y: b.y + ux * d }, 255, 255, 255);
      for (const s of [-1, 1]) drawLine({ x: b.x + ux * d, y: b.y + uy * d }, { x: b.x + ux * d - 20 * ux + s * 14 * uy, y: b.y + uy * d - 20 * uy - s * 14 * ux }, 255, 255, 255);
    }
    drawDot(a, 255, 205, 120, 7);
  }

  // A small sun in the corner the light comes from.
  function drawSun() {
    const c = { x: WIDTH - 44, y: HEIGHT - 44 };
    drawDot(c, 240, 185, 58, 11);
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      for (const d of [0, 1]) drawLine({ x: c.x + x * 17 + d, y: c.y + y * 17 }, { x: c.x + x * 25 + d, y: c.y + y * 25 }, 240, 185, 58);
    }
  }

  function render({ chapter, scene, t, camera, distance }) {
    clear();
    if (chapter === 1) {
      drawLine({ x: 0, y: HEIGHT / 2 }, { x: WIDTH, y: HEIGHT / 2 }, 86, 75, 114);
      drawLine({ x: WIDTH / 2, y: 0 }, { x: WIDTH / 2, y: HEIGHT }, 86, 75, 114);
      for (const p of SMILEY) drawDot(ask('toScreen', toScreen, ['x', 'y'], p), 255, 205, 120);
      return;
    }
    if (chapter === 2) {
      const points = models.crate.points.map((p) => ({ x: p.x + 0.8, y: p.y - 0.6, z: p.z + distance }));
      return drawWire(points, models.crate.edges, WOOD, true);
    }
    if (chapter === 5) return paintSides(scene, t);
    for (const object of SCENES[scene](t)) drawObject(object, camera, chapter);
    if (chapter === 7) drawSun();
  }

  // ---------- checks ----------

  const close = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.002;
  const same = (got, want) => Object.keys(want).every((k) => close(got[k], want[k]));
  const num = (n) => (typeof n === 'number' ? String(Math.round(n * 1000) / 1000) : String(n));
  const show = (o) => (o && typeof o === 'object' ? `{ ${Object.keys(o).map((k) => `${k}: ${num(o[k])}`).join(', ')} }` : num(o));

  // Compare one call with the right answer. `mistakes` maps a likely wrong answer to advice.
  // Its optional third item says where a two-part exercise stands: 'next' (part 2 not started) or 'part 2'.
  function expect(label, name, fn, args, want, mistakes = []) {
    const got = ask(name, fn, Object.keys(want), ...args);
    if (same(got, want)) return { label, ok: true };
    const known = mistakes.find(([wrong]) => same(got, wrong));
    return { label, ok: false, detail: `Expected ${show(want)} but got ${show(got)}.${known ? ' ' + known[1] : ''}`, state: known && known[2] };
  }

  function value(label, name, fn, args, test, want, advice = '') {
    if (typeof fn !== 'function') throw new Error(`I can't find a function called ${name}. Was it renamed or deleted?`);
    const got = fn(...args);
    if (got === undefined) throw new Error(`${name} didn't return anything. Is there a return at the end?`);
    if (test(got)) return { label, ok: true };
    if (Number.isNaN(got)) advice = 'You can\'t multiply two whole objects. Multiply their parts: x by x, y by y, and so on.';
    return { label, ok: false, detail: `Expected ${want} but got ${show(got)}. ${advice}` };
  }

  const CHECKS = {
    1: () => [
      expect('The center point (0, 0) lands on pixel (240, 180)', 'toScreen', toScreen, [{ x: 0, y: 0 }], { x: 240, y: 180 },
        [[{ x: 480, y: 360 }, 'That is the full size. Use half of it.'], [{ x: 180, y: 240 }, 'WIDTH goes with x and HEIGHT goes with y.']]),
      expect('A point left of center and above it, (-100, 50), lands on (140, 230)', 'toScreen', toScreen, [{ x: -100, y: 50 }], { x: 140, y: 230 },
        [[{ x: 140, y: 130 }, 'Here y goes up, so add it.']]),
    ],
    2: () => [
      expect('A point straight ahead lands in the center', 'project', project, [{ x: 0, y: 0, z: 5 }], { x: 0, y: 0 }),
      expect('The point (1, 2, 4) lands at (75, 150)', 'project', project, [{ x: 1, y: 2, z: 4 }], { x: 75, y: 150 },
        [[{ x: 0.25, y: 0.5 }, 'The division is right. Now multiply by ZOOM.'], [{ x: 1 / 1200, y: 2 / 1200 }, 'Far too small. Divide by z first and then multiply by ZOOM: (x / z) * ZOOM.'], [{ x: 300, y: 600 }, 'Now divide by point.z too.'], [{ x: 1200, y: 2400 }, 'Divide by z instead of multiplying.']]),
      expect('Twice as far away is half as big: (1, 2, 8) lands at (37.5, 75)', 'project', project, [{ x: 1, y: 2, z: 8 }], { x: 37.5, y: 75 }),
    ],
    3: () => {
      const p = { x: 1, y: 1, z: 0 };
      const spun = { position: { x: 0, y: 0, z: 5 }, angle: Math.PI / 2 };
      return [
        expect('With no spin, the crate just moves to its position', 'localToWorld', localToWorld, [p, { position: { x: 3, y: 0, z: 5 }, angle: 0 }], { x: 4, y: 1, z: 5 },
          [[p, 'The point was not moved. Add object.position to it.']]),
        expect('With no position, the crate just spins', 'localToWorld', localToWorld, [p, { position: { x: 0, y: 0, z: 0 }, angle: Math.PI / 2 }], { x: 0, y: 1, z: -1 },
          [[p, 'The point was not spun. rotateY returns a new point, so use the one it returns.']]),
        expect('With both, it spins in place', 'localToWorld', localToWorld, [p, spun], { x: 0, y: 1, z: 4 },
          [[{ x: 5, y: 1, z: -1 }, 'This still moves first and spins second, so the crate swings around you.']]),
      ];
    },
    4: () => [
      expect('With the camera at (0, 0, 0), nothing changes', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 0, z: 0 } }], { x: 1, y: 2, z: 5 }),
      expect('Camera moves 2 right, so the point moves 2 left', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 2, y: 0, z: 0 } }], { x: -1, y: 2, z: 5 },
        [[{ x: 3, y: 2, z: 5 }, 'The world moved the same way as the camera. It has to go the opposite way.'], [{ x: 1, y: 2, z: 5 }, 'The point did not move. Use camera.position.']]),
      expect('Camera moves up 1 and forward 3', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 1, z: 3 } }], { x: 1, y: 1, z: 2 }),
    ],
    5: () => {
      const parts = 'Multiply x by x and y by y, then add the two.';
      const score = (label, p, q, want) => value(label, 'dot', dot, [p, q], (g) => close(g, want), num(want), parts);
      // Name the slip behind a wrong side: no turn, a turn to the left, or p used instead of the arrow to p.
      const side = (label, a, b, p) => {
        const ab = { x: b.x - a.x, y: b.y - a.y };
        const ap = { x: p.x - a.x, y: p.y - a.y };
        const want = ab.y * ap.x - ab.x * ap.y;
        const got = typeof edge === 'function' ? edge(a, b, p) : 0;
        const slip = got === 0 ? 'It is still returning 0.'
          : close(got, ab.x * ap.x + ab.y * ap.y) ? 'This tells you ahead or behind. Give the arrow to b its quarter turn first.'
          : close(got, -want) ? 'Left and right are swapped. Check which part gets the minus sign in the quarter turn.'
          : close(got, ab.y * p.x - ab.x * p.y) ? 'Use the arrow from a to p, not p itself.'
          : 'Check that both arrows start at a: the end minus a.';
        return value(label, 'edge', edge, [a, b, p], (g) => close(g, want), num(want), slip);
      };
      return [
        score('dot: arrows that agree give a positive score', { x: 2, y: 4 }, { x: 5, y: 1 }, 14),
        score('dot: arrows that disagree give a negative score', { x: 2, y: 4 }, { x: -3, y: -1 }, -10),
        score('dot: arrows at a right angle give 0', { x: 2, y: 4 }, { x: 4, y: -2 }, 0),
        side('edge: a point on the right gives a positive number', { x: 1, y: 2 }, { x: 5, y: 4 }, { x: 4, y: 1 }),
        side('edge: a point on the left gives a negative number', { x: 1, y: 2 }, { x: 5, y: 4 }, { x: 2, y: 6 }),
        side('edge: it works for an edge that goes down, too', { x: 6, y: 9 }, { x: 5, y: 1 }, { x: 2, y: 4 }),
      ];
    },
    6: () => {
      const a = { x: 0, y: 0 }, b = { x: 0, y: 10 }, c = { x: 10, y: 0 };
      const agree = 'All three edges have to agree. Give each one its own >= 0, and join them with &&.';
      const test = (label, p, want, advice) => value(label, 'insideTriangle', insideTriangle, [a, b, c, p], (g) => g === want, String(want), typeof insideTriangle(a, b, c, { x: 3, y: 3 }) === 'number' ? 'edge returns a number, so check that each one is >= 0.' : advice);
      return [
        test('A point in the middle is inside', { x: 3, y: 3 }, true, 'Go around in order: a to b, b to c, c to a.'),
        test('A point exactly on an edge is inside', { x: 0, y: 5 }, true, 'On the line, edge gives 0, and that counts as inside. Use >= instead of >.'),
        test('A point past the slanted edge is outside', { x: 8, y: 8 }, false, agree),
        test('A point left of the triangle is outside', { x: -2, y: 3 }, false, agree),
        test('A point below the triangle is outside', { x: 3, y: -2 }, false, agree),
      ];
    },
    7: () => {
      const up = { x: 0, y: 1, z: 0 };
      const s = Math.SQRT1_2;
      const formula = 'Start with 0.2 and add 0.8 times facing.';
      const test = (label, normal, toLight, want, advice) => value(label, 'brightness', brightness, [normal, toLight], (g) => close(g, want), num(want), advice);
      return [
        test('Facing the light gives 1', up, up, 1, formula),
        test('A slope that scores 0.5 gives 0.6', up, { x: Math.sqrt(3) / 2, y: 0.5, z: 0 }, 0.6, 'Work out facing with the three multiplications. ' + formula),
        test('Facing away gives 0.2, never less', up, { x: 0, y: -1, z: 0 }, 0.2, 'Use Math.max(0, facing) so the score never goes below 0.'),
        test('x, y and z all count', { x: s, y: 0, z: -s }, { x: 0, y: 0, z: -1 }, 0.2 + 0.8 * s, 'z is missing. If you called dot from chapter 5, it only uses x and y. Write out all three parts here.'),
      ];
    },
    8: () => {
      const buffer = new Float64Array(WIDTH * HEIGHT).fill(Infinity);
      const call = (x, y, d) => isClosest(x, y, d, buffer);
      const i = 20 * WIDTH + 10;
      const out = [];
      // With 1 saved everywhere, only a flipped < lets a depth of 5 through.
      const flipped = typeof isClosest === 'function' && isClosest(10, 20, 5, new Float64Array(WIDTH * HEIGHT).fill(1)) === true;
      const firstAdvice = flipped ? 'The slot starts at Infinity and 5 is smaller, which means nearer. Check your < sign.'
        : 'The slot starts at Infinity, so 5 is nearer. depthBuffer is one long list, so read it with depthBuffer[y * WIDTH + x].';
      let early;
      out.push(value('The first thing drawn on a pixel always wins', 'isClosest', (...a) => (early = call(...a)), [10, 20, 5], (g) => g === true, 'true', firstAdvice));
      out.push({ label: 'Its depth is written into depthBuffer', ok: buffer[i] === 5, detail: early === false ? firstAdvice : buffer.indexOf(5) >= 0 ? `The 5 went into slot ${buffer.indexOf(5)} instead of ${i}. The slot is y * WIDTH + x.` : 'Nothing was saved. Set depthBuffer[index] = depth.' });
      out.push(value('Something farther away loses', 'isClosest', call, [10, 20, 8], (g) => g === false, 'false', 'Compare depth with the number already in the buffer.'));
      out.push({ label: 'Losing leaves the saved depth alone', ok: buffer[i] === 5, detail: `The slot should still hold 5 but holds ${num(buffer[i])}. Only save when the new depth is smaller.` });
      out.push(value('Something nearer wins', 'isClosest', call, [10, 20, 2], (g) => g === true, 'true', 'Smaller depth means nearer.'));
      out.push(value('Other pixels are not affected', 'isClosest', call, [11, 20, 9], (g) => g === true, 'true', 'Each pixel needs its own slot: y * WIDTH + x.'));
      return out;
    },
    9: () => {
      const w = { a: 0.5, b: 0.25, c: 0.25 };
      const flat = [{ u: 0, v: 0, z: 4 }, { u: 0, v: 1, z: 4 }, { u: 1, v: 1, z: 4 }];
      const deep = [{ u: 0, v: 0, z: 2 }, { u: 0, v: 1, z: 8 }, { u: 1, v: 1, z: 8 }];
      return [
        expect('On corner a, you get exactly a\'s u and v', 'pixelUV', pixelUV, [{ a: 1, b: 0, c: 0 }, { u: 0.3, v: 0.7, z: 4 }, flat[1], flat[2]], { u: 0.3, v: 0.7 },
          [[{ u: 0.075, v: 0.175 }, 'Almost. Now divide u and v by total.', 'part 2']]),
        expect('The corners blend by weight', 'pixelUV', pixelUV, [w, ...flat], { u: 0.25, v: 0.5 }),
        expect('Far corners count for less', 'pixelUV', pixelUV, [w, ...deep], { u: 0.1, v: 0.2 },
          [[{ u: 0.25, v: 0.5 }, 'The floor bends because z is still ignored.', 'next'], [{ u: 0.03125, v: 0.0625 }, 'Almost. Now divide u and v by total.']]),
      ];
    },
  };

  // ---------- talking to the page ----------

  self.onmessage = ({ data }) => {
    try {
      if (data.type === 'start') {
        const m = data.monkey;
        models.monkey = { points: m.points.map(([x, y, z]) => ({ x, y, z })), triangles: m.triangles, edges: [] };
        crateTexture = data.texture;
        const checks = data.chapter in CHECKS && data.check ? CHECKS[data.chapter]() : [];
        self.postMessage({ type: 'checks', checks });
      } else {
        render(data);
        self.postMessage({ type: 'frame', pixels: pixels.slice() });
      }
    } catch (error) {
      self.postMessage({ type: 'error', during: data.type, message: String(error.message || error), stack: String(error.stack || '') });
    }
  };
}
