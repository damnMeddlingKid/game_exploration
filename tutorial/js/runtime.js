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

  let toLight = normalize({ x: 1, y: 1.4, z: -1 }); // the page can move the light
  const NEAR = 0.1; // anything closer than this is behind or touching the camera
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const depthBuffer = new Float64Array(WIDTH * HEIGHT);
  // Half-finished pictures, kept so the page can show what goes on inside the machine.
  const layers = { triangles: new Uint8ClampedArray(pixels.length), texture: new Uint8ClampedArray(pixels.length) };
  const models = {};
  let crateTexture = null;
  let painted = 0; // pixels filled so far
  let [left, right] = [0, WIDTH]; // triangles are only filled between these columns
  let was = null; // { spots, k }: right after the code changed, corners are on their way from their old spots (chapters 1 to 3)
  let fill = 1, turnOf = 0, total = 0; // chapter 5, right after the pass: how many of the triangles are painted, 0 to 1, and which one we're at
  let bend = 1; // chapter 8: how much depth the floor has while it snaps straight, from 0 to 1
  let placed = []; // every object with its corners, after each of the reader's functions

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
    edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
  };

  // The same floor, cut into tiles, so the last page can bend it.
  models.tiles = (() => {
    const N = 6, points = [], uv = [], triangles = [], edges = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      points.push({ x: -2.4 + (4.8 * i) / N, y: 0, z: -2.6 + (7.6 * j) / N });
      uv.push({ u: i / N, v: j / N });
      const k = j * (N + 1) + i;
      if (i < N && j < N) triangles.push([k, k + N + 1, k + N + 2], [k, k + N + 2, k + 1]);
      if (i < N && j % N === 0) edges.push([k, k + 1]);
      if (j < N && i % N === 0) edges.push([k, k + N + 1]);
    }
    return { points, triangles, edges, uvs: triangles.map((t) => t.map((k) => uv[k])) };
  })();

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
    for (const layer of Object.values(layers)) layer.set(pixels);
  }

  function keep(layer, x, y, r, g, b) {
    const i = ((HEIGHT - 1 - y) * WIDTH + x) * 4;
    layer[i] = r;
    layer[i + 1] = g;
    layer[i + 2] = b;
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
    const result = fn({ ...args[0] }, ...args.slice(1)); // a copy, in case they change the point itself
    if (result === undefined) throw new Error(`${name} didn't return anything. Is there a return at the end?`);
    if (result === null || typeof result !== 'object') throw new Error(`${name} should return an object with ${keys.join(', ')}.${String(result).includes('[object') ? ' JavaScript can\'t add two objects with +. Add x, y and z one by one.' : ''}`);
    for (const k of keys)
      if (typeof result[k] !== 'number' || Number.isNaN(result[k]))
        throw new Error(`${name} returned an object whose ${k} is ${result[k]}. It should be a number, so check the names you used.${name === 'worldToView' ? ' The camera\'s x is camera.position.x.' : ''}`);
    return result;
  }

  const toWorld = (p, object) => ask('localToWorld', localToWorld, ['x', 'y', 'z'], p, object);
  const toView = (p, camera) => ask('worldToView', worldToView, ['x', 'y', 'z'], p, camera);
  // For the reader, (0, 0) is the middle of the screen. Only in here pixels are counted from the bottom left.
  const fromCorner = (p, z) => ({ x: p.x + WIDTH / 2, y: p.y + HEIGHT / 2, z });
  const fromMiddle = (p) => ({ x: p.x - WIDTH / 2, y: p.y - HEIGHT / 2 });
  const toFlat = (p) => ask('project', project, ['x', 'y'], p);
  // Is pixel spot p in triangle a, b, c? The reader's function gets them measured from the middle.
  const isInside = (a, b, c, p) => insideTriangle(fromMiddle(a), fromMiddle(b), fromMiddle(c), fromMiddle(p));
  // From a point in front of the camera to a pixel. z rides along for later chapters.
  const toPixel = (p) => fromCorner(toFlat(p), p.z);

  // ---------- drawing ----------

  function drawWire(screen, edges, color, dots) {
    for (const [a, b] of edges)
      if (screen[a] && screen[b]) drawLine(screen[a], screen[b], ...color);
    if (dots) for (const s of screen) if (s) drawDot(s, 255, 255, 255, screen.length > 30 ? 1 : 3);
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

  function fillTriangle(a, b, c, color, tint, uvs, texture, light, chapter) {
    const minX = Math.max(left, Math.floor(Math.min(a.x, b.x, c.x)));
    const maxX = Math.min(right - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const total = chapter >= 7 ? edge(a, b, c) : 1;
    const middles = [a, b, c].map(fromMiddle);
    const corners = uvs && [a, b, c].map((p, i) => ({ u: uvs[i].u, v: uvs[i].v, z: p.z }));
    if (bend !== 1 && corners) { const mid = (a.z + b.z + c.z) / 3; for (const p of corners) p.z = Math.max(0.3, mid + (p.z - mid) * bend); }

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        if (!insideTriangle(...middles, { x: p.x - WIDTH / 2, y: p.y - HEIGHT / 2 })) continue;
        let [r, g, bl] = color;
        keep(layers.triangles, x, y, ...tint);
        if (chapter >= 7) {
          const w = { a: edge(b, c, p) / total, b: edge(c, a, p) / total, c: edge(a, b, p) / total };
          const depth = 1 / (w.a / a.z + w.b / b.z + w.c / c.z);
          if (!isClosest(x, y, depth, depthBuffer)) continue;
          if (texture && corners) {
            const { u, v } = pixelUV(w, ...corners);
            [r, g, bl] = sampleTexture(texture, u, v);
          }
          keep(layers.texture, x, y, r, g, bl);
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

  // Send the corners of one object through the reader's functions, and keep every result on the way.
  function carry(object, corner, camera, chapter) {
    const steps = { corner };
    let p = corner;
    if (chapter >= 2) {
      p = p.map((q) => toWorld(q, object));
      // A moon's place is measured from its planet, so it goes through localToWorld again.
      for (let o = object.parent; o; o = o.parent) p = p.map((q) => toWorld(q, o));
      steps.world = p;
    }
    if (chapter >= 3) p = steps.view = p.map((q) => toView(q, camera));
    steps.project = p.map((q) => (q.z > NEAR ? toFlat(q) : null));
    steps.screen = steps.project.map((q, i) => q && fromCorner(q, p[i].z));
    return steps;
  }
  // The pictures, the ride and all the numbers on the page come from this one trip.
  function place(object, corner, camera, chapter) {
    const steps = carry(object, corner, camera, chapter);
    const from = was && chapter <= 3 && was.spots[placed.length];
    if (from?.length === corner.length * 3) steps.screen = steps.screen.map((q, i) => {
      const [x, y] = [from[i * 3], from[i * 3 + 1]].map((v) => Math.min(800, Math.max(-320, v))); // not from miles away
      return q && x === x && y === y ? { ...q, x: x + (q.x - x) * was.k, y: y + (q.y - y) * was.k } : q;
    });
    placed.push({ object, model: models[object.model] || { triangles: [], edges: [] }, steps });
    return steps;
  }

  // The reader's drawing (or the face, see yours.js) is on every crate: on the front of see-through crates, on
  // all four sides of solid ones. Its dots make the same trip as the corners.
  let art = null; // dots, measured from the middle
  let crowd = 1; // how many objects there are
  function drawArt({ object, steps }, camera, chapter) {
    if (!art || was || object.model !== 'crate' || object.size < 0.25) return;
    const solid = chapter >= 5;
    const size = Math.max(120, ...art.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)])) / 0.4;
    for (const side of solid ? [[0, 1, 2, 3], [7, 6, 5, 4], [3, 2, 6, 7], [4, 5, 1, 0]] : [[0, 1, 2, 3]]) {
      const [a, b, c] = side.map((i) => steps.screen[i]);
      if (solid && (!a || !b || !c || (b.y - a.y) * (c.x - a.x) <= (b.x - a.x) * (c.y - a.y))) continue; // we see its back
      const light = chapter < 6 ? 1 : brightness(faceNormal(...side.slice(0, 3).map((i) => steps.world[i])), toLight);
      const color = (solid ? [255, 248, 230] : [255, 205, 120]).map((v) => v * light);
      const [p, up, , right] = side.map((i) => steps.corner[i]);
      const on = (k, u, v) => p[k] + (right[k] - p[k]) * u + (up[k] - p[k]) * v;
      const step = Math.ceil((art.length * crowd) / 1500); // fewer dots on each if there are many crates
      const dots = art.filter((_, i) => i % step === 0).map(({ x, y }) => { const [u, v] = [0.5 + x / size, 0.5 + y / size]; return { x: on('x', u, v), y: on('y', u, v), z: on('z', u, v) }; });
      for (const q of carry(object, dots, camera, chapter).screen) {
        if (!q || !(q.x >= 0 && q.x < WIDTH && q.y >= 0 && q.y < HEIGHT)) continue;
        if (chapter >= 7 && q.z > depthBuffer[Math.floor(q.y) * WIDTH + Math.floor(q.x)] * 1.02) continue; // something is in front
        drawDot(q, ...color, Math.min(3, Math.round(7 / q.z)));
      }
    }
  }
  const cornersOf = (object) => { const k = object.size || 1; return models[object.model].points.map((p) => ({ x: p.x * k, y: p.y * k, z: p.z * k })); };

  function drawObject(object, camera, chapter) {
    const model = models[object.model];
    if (!model) return;
    const { world, screen } = place(object, cornersOf(object), camera, chapter);
    if (chapter <= 3) { drawWire(screen, model.edges, object.color, true); return drawArt(placed.at(-1), camera, chapter); }

    if (fill < 1) drawWire(screen, model.edges, [140, 126, 172], false);
    const before = painted;
    model.triangles.forEach(([i, j, k], n) => {
      const a = screen[i], b = screen[j], c = screen[k];
      if (!a || !b || !c) return;
      let color = object.color;
      let light = 1;
      if (chapter === 5) color = TRI_COLORS[n % TRI_COLORS.length];
      if (fill < 1) { // it comes in white
        const age = fill * 1.1 - turnOf++ / total;
        if (age < 0) return;
        color = color.map((v) => v + (255 - v) * Math.max(0, 1 - age / 0.1));
      }
      if (chapter >= 6) {
        const normal = faceNormal(world[i], world[j], world[k]);
        light = brightness(normal, toLight);
      }
      const texture = chapter >= 8 ? (object.texture === 'crate' ? crateTexture : object.texture) : null;
      fillTriangle(a, b, c, color, TRI_COLORS[n % TRI_COLORS.length], model.uvs && model.uvs[n], texture, light, chapter);
    });
    if (fill === 1 && painted > before) drawArt(placed.at(-1), camera, chapter);
    if (object.arrows) drawNormals(model, world, camera);
    // Outlines show where a crate is until the reader's code fills it.
    if (chapter === 5 && fill === 1 && painted === before) drawWire(screen, model.edges, [140, 126, 172], false);
  }

  // ---------- the scene ----------

  // One scene for the whole tutorial, the same as on the front page. Every chapter draws it with the functions that
  // are there so far. To change what is in it, change this list. CRATE is the place in the list of the crate that the
  // exercises look at, and SHOTS in chapters.js says from where.
  const WOOD = [214, 170, 120];
  const PINK = [236, 120, 170];
  const at = (x, y, z) => ({ x, y, z });
  const CRATE = 2;
  let EAR = 0; // the point of the monkey that gets a ring
  const workspace = (t) => [
    { model: 'floor', position: at(0, -1.2, 5), angle: 0, color: PINK, texture: 'checker' },
    { model: 'monkey', position: at(0, 0.45, 5), angle: Math.sin(t * 0.5) * 0.9, color: [226, 190, 160] },
    { model: 'crate', position: at(-2.6, -0.2, 7.4), angle: t * 0.4, color: WOOD, texture: 'crate' },
    { model: 'crate', position: at(2.6, -0.2, 7.4), angle: -t * 0.4, color: WOOD, texture: 'crate' },
  ];
  // The last page: the reader decides what is in it.
  const playground = (things) => [{ model: 'tiles', position: at(0, -1.2, 5), angle: 0, color: PINK, texture: 'checker' }, ...things];
  // The squares next to the code in chapter 4. The corners of this crate's side land on whole squares: (5, 4), (5, 7), (8, 8) and (8, 4).
  const SIDE = { model: 'crate', position: at(1.1606, 1, 5.1556), angle: 0.6751, color: WOOD };

  // ---------- chapter 4: squares that show what the reader's function returns ----------

  const SQUARE = 40; // pixels
  const [ROAD_A, ROAD_B] = [{ x: 5, y: 4 }, { x: 8, y: 8 }]; // two corners of the crate's side
  const squareAt = ({ x, y }) => ({ x: Math.round((x - 25.3) / SQUARE), y: Math.round((y - 20) / SQUARE) });
  const middleOf = (q) => ({ x: Math.round(25.3 + q.x * SQUARE), y: 20 + q.y * SQUARE });
  // What to ask about square p, in both parts of the exercise.
  const askSquare = (scene, p) => {
    const [a, b] = [ROAD_A, ROAD_B];
    return scene === 'ahead' ? [dot, { arrow1: { x: b.x - a.x, y: b.y - a.y }, arrow2: { x: p.x - a.x, y: p.y - a.y } }] : [edge, { a, b, p }];
  };
  const scoreOf = (scene, p) => { const [fn, inputs] = askSquare(scene, p); return fn(...Object.values(inputs)); };
  const scoreColor = (v) => (v > 0 ? [38, 92 + Math.min(70, v * 2.2), 72] : v < 0 ? [104 + Math.min(76, -v * 2.2), 44, 60] : v === 0 ? [172, 132, 58] : [70, 62, 92]);

  // 3 by 5 dots for each, one row after the other.
  const DIGITS = { 0: '25552', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', '-': '00700', '?': '71302', a: '06357', b: '44656', c: '03443' };
  const digits = (v) => (Number.isFinite(v) ? String(Math.round(v)) : '?');
  function drawText(text, middle, r, g, b) {
    const k = text.length > 3 ? 1.5 : 2.5;
    [...text].forEach((c, i) => [...DIGITS[c]].forEach((bits, row) => {
      for (let col = 0; col < 3; col++) if (bits & (4 >> col))
        for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) setPixel(middle.x + (i * 4 + col - text.length * 2 + 0.5) * k + x, middle.y + (2 - row) * k - y, r, g, b);
    }));
  }

  function drawArrow(a, b, r, g, bl) {
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1, [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    for (let d = -2; d <= 2; d += 0.5) {
      drawLine({ x: a.x - uy * d, y: a.y + ux * d }, { x: b.x - uy * d, y: b.y + ux * d }, r, g, bl);
      for (const s of [-1, 1]) drawLine({ x: b.x + ux * d, y: b.y + uy * d }, { x: b.x + ux * d - 18 * ux + s * 13 * uy, y: b.y + uy * d - 18 * uy - s * 13 * ux }, r, g, bl);
    }
  }

  // Every square is painted and numbered by the reader's function.
  function paintSquares(scene) {
    let empty = true; // a function that says 0 everywhere has no colors to show yet
    for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) if (scoreOf(scene, { x, y }) !== 0) empty = false;
    for (let y = 0; y < 9; y++) for (let x = -1; x < 12; x++) {
      const m = middleOf({ x, y });
      const v = scoreOf(scene, { x, y });
      const color = empty ? [58, 49, 84] : scoreColor(v);
      for (let j = -19; j < 20; j++) for (let i = -19; i < 20; i++) setPixel(m.x + i, m.y + j, ...color);
      if (x >= 0) drawText(digits(v), m, ...(empty ? [120, 108, 156] : v === 0 ? [255, 236, 190] : [236, 230, 246]));
    }
  }

  // The triangle that the exercises of chapters 4 and 5 are about: the biggest one of the crate that faces us.
  function chosenFace() {
    if (!placed[CRATE]) return null;
    const { model, steps } = placed[CRATE];
    let best = null, most = 0;
    for (const ids of model.triangles) {
      const [a, b, c] = ids.map((i) => steps.screen[i]);
      const size = a && b && c ? (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) : 0;
      if (size > most) [best, most] = [ids, size];
    }
    return best;
  }

  // Chapter 4: each side of the triangle in turn splits the whole picture in two. Then what is on the right of all
  // three lights up. `beat` counts seconds.
  function paintSides(beat, face) {
    if (typeof edge !== 'function') return;
    const corners = face.map(fromMiddle), now = beat % 9, turn = Math.floor(now / 2);
    const score = (i, x, y) => edge(corners[i], corners[(i + 1) % 3], { x: x + 0.5 - WIDTH / 2, y: y + 0.5 - HEIGHT / 2 });
    const show = Math.min(1, (turn < 3 ? now % 2 : now - 6) * 4);
    let any = false;
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
      if (turn < 3) {
        const v = score(turn, x, y);
        if (!v) continue;
        any = true;
        const [r, g, b] = v > 0 ? [44, 112, 78] : [122, 50, 64];
        setPixel(x, y, 48 + (r - 48) * show, 40 + (g - 40) * show, 68 + (b - 68) * show);
      } else if (score(0, x, y) > 0 && score(1, x, y) > 0 && score(2, x, y) > 0) setPixel(x, y, 255, 205, 120);
    }
    if (any) drawArrow(face[turn], face[(turn + 1) % 3], 255, 255, 255);
  }

  // The exercise of chapter 5: one triangle, and every pixel on the screen is asked about it.
  function paintTriangle([a, b, c]) {
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++)
        if (isInside(a, b, c, { x: x + 0.5, y: y + 0.5 })) setPixel(x, y, 255, 205, 120);
  }

  // Chapter 4, and the exercise of chapter 5: the scene in lines, with something painted behind them.
  function drawWired(all, { camera, chapter, beat }) {
    for (const object of all) place(object, cornersOf(object), camera, chapter);
    const ids = chosenFace(), face = ids?.map((i) => placed[CRATE].steps.screen[i]);
    if (face && chapter === 4) paintSides(beat, face);
    if (face && chapter === 5) paintTriangle(face);
    for (const it of placed) { drawWire(it.steps.screen, it.model.edges, it.object.color, true); drawArt(it, camera, chapter); }
    if (!face || chapter === 4) return;
    face.forEach((p, i) => drawLine(p, face[(i + 1) % 3], 255, 255, 255));
    const m = { x: (face[0].x + face[1].x + face[2].x) / 3, y: (face[0].y + face[1].y + face[2].y) / 3 };
    face.forEach((p, i) => { const long = Math.hypot(p.x - m.x, p.y - m.y); drawText('abc'[i], { x: p.x + ((p.x - m.x) / long) * 14, y: p.y + ((p.y - m.y) / long) * 14 }, 255, 255, 255); });
  }

  // A small sun in the corner the light comes from.
  function drawSun(c = { x: WIDTH - 44, y: HEIGHT - 44 }) {
    drawDot(c, 240, 185, 58, 11);
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      for (const d of [0, 1]) drawLine({ x: c.x + x * 17 + d, y: c.y + y * 17 }, { x: c.x + x * 25 + d, y: c.y + y * 25 }, 240, 185, 58);
    }
  }

  // The page can pull one corner of the crate out of shape. Every crate shares this list.
  const crateCorners = models.crate.points;
  function pullCorner(pull) {
    models.crate.points = pull ? crateCorners.map((p, i) => (i === pull.corner ? pull.to : p)) : crateCorners;
  }

  function render(data) {
    const { chapter, scene, part, t, camera, distance, sun, things } = data;
    clear();
    art = data.art;
    was = data.was;
    bend = data.bend ?? 1;
    fill = data.fill ?? 1;
    turnOf = 0;
    placed = [];
    if (sun) toLight = normalize(sun.toLight);
    if (chapter === 1) {
      const points = models.crate.points.map((p) => ({ x: p.x + 0.8, y: p.y - 0.6, z: p.z + distance }));
      drawWire(place({ model: 'crate', color: WOOD }, points, camera, chapter).screen, models.crate.edges, WOOD, true);
      return drawArt(placed[0], camera, chapter);
    }
    if (scene === 'ahead' || scene === 'sides') { // the squares of chapter 4
      const { screen } = place(SIDE, cornersOf(SIDE), camera, chapter);
      paintSquares(scene);
      drawWire(screen, models.crate.edges, [214, 196, 176], false);
      drawArrow(screen[0], screen[2], 255, 255, 255);
      drawDot(screen[0], 255, 205, 120, 7);
      drawText('a', { x: screen[0].x - 16, y: screen[0].y + 14 }, 255, 255, 255);
      drawText('b', { x: screen[2].x + 20, y: screen[2].y }, 255, 255, 255);
      return;
    }
    const all = scene === 'playground' ? playground(things || []) : workspace(t);
    crowd = all.length;
    if (chapter === 4 || part === 'triangle') return drawWired(all, data);
    if (part === 'normals') all[CRATE].arrows = true;
    total = all.reduce((sum, o) => sum + models[o.model].triangles.length, 0);
    for (const object of all) drawObject(object, camera, chapter);
    if (sun && !sun.hidden) drawSun(sun);
  }

  // The start page: one moment, drawn by several chapters next to each other. slices: [{ chapter, from, to }]
  function drawSlices(data) {
    const picture = new Uint32Array(pixels.length / 4), now = new Uint32Array(pixels.buffer);
    for (const { chapter, from, to } of data.slices) {
      [left, right] = [from, to];
      render({ ...data, chapter });
      for (let row = 0; row < now.length; row += WIDTH) picture.set(now.subarray(row + from, row + to), row + from);
    }
    [left, right] = [0, WIDTH];
    for (const { from } of data.slices.slice(1)) for (let row = 0; row < now.length; row += WIDTH) picture.fill(0xfffaf0f4, row + from - 1, row + from + 1);
    now.set(picture);
  }

  // ---------- looking inside the machine ----------

  const pack = (list) => Float32Array.from(list.flatMap((p) => (p ? [p.x, p.y, p.z || 0] : [NaN, NaN, NaN])));
  const small = (big) => { // every 5th pixel: 96 x 72
    const out = new Uint8ClampedArray(96 * 72 * 4);
    for (let y = 0; y < 72; y++)
      for (let x = 0; x < 96; x++) {
        const from = ((y * 5 + 2) * WIDTH + x * 5 + 2) * 4;
        for (let k = 0; k < 4; k++) out[(y * 96 + x) * 4 + k] = big[from + k];
      }
    return out;
  };
  const spare = new Float64Array(WIDTH * HEIGHT); // to replay the fight for one pixel

  // Call one of the reader's functions once, and note what every const and let in it became.
  function watch(fn, inputs) {
    __seen = {};
    const answer = fn(...Object.values(structuredClone(inputs)));
    const seen = {};
    const plain = (v) => ['number', 'boolean'].includes(typeof v) || (v && typeof v === 'object' && Object.values(v).every((k) => typeof k === 'number'));
    for (const [line, v] of Object.entries(__seen)) if (plain(v)) seen[line] = v;
    __seen = null;
    return { inputs, answer: plain(answer) ? answer : String(answer), seen };
  }

  // Run something with the right functions in place of the reader's.
  function withTruth(task) {
    const mine = __swap(__truth);
    try { return task(); } finally { __swap(mine); }
  }

  // The places in the picture where we compare: corners first, single pixels from chapter 4 on.
  let doubt = { x: 262, y: 190 }; // chapter 7: a pixel with the wrong color
  function probes(chapter, data, goal) {
    if (chapter === 1) return [{ corner: 2 }, { corner: 6 }, { corner: 0 }];
    if (chapter <= 3) return [{ object: CRATE, corner: 2 }, { object: 1, corner: EAR }, { object: CRATE + 1, corner: 2 }];
    if (chapter === 4) return (data.scene === 'ahead' ? [[9, 3], [2, 7], [3, 1], [9, 1]] : [[9, 4], [2, 6], [5, 1], [6, 7]]).map(([x, y]) => ({ pixel: middleOf({ x, y }) }));
    if (chapter === 5) { // the middle, near two corners, and just across every side
      const ids = chosenFace();
      if (!ids) return [];
      const f = ids.map((i) => placed[CRATE].steps.screen[i]), mid = (list) => ({ x: list.reduce((v, p) => v + p.x, 0) / list.length, y: list.reduce((v, p) => v + p.y, 0) / list.length });
      const m = mid(f), from = (p, k) => ({ pixel: { x: Math.floor(m.x + (p.x - m.x) * k), y: Math.floor(m.y + (p.y - m.y) * k) } });
      return [from(m, 1), from(f[0], 0.62), from(f[2], 0.6), from(mid([f[0], f[1]]), 1.9), from(mid([f[1], f[2]]), 1.9), from(mid([f[2], f[0]]), 2)];
    }
    if (chapter === 6) { // the middle of every side of the crate that we can see
      const { screen } = placed[CRATE].steps;
      return models.crate.triangles.filter((_, i) => i % 2 === 0).flatMap(([i, j, k]) => {
        const [a, b, c] = [screen[i], screen[j], screen[k]];
        if ((b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 900) return [];
        return [{ pixel: { x: Math.floor(a.x * 0.45 + c.x * 0.55), y: Math.floor(a.y * 0.55 + c.y * 0.45) } }];
      });
    }
    if (chapter === 7) {
      let best = Infinity;
      const was = doubt;
      for (let y = 4; y < HEIGHT; y += 8) for (let x = 4; x < WIDTH; x += 8) {
        const i = ((HEIGHT - 1 - y) * WIDTH + x) * 4;
        if (goal[i] === pixels[i] && goal[i + 2] === pixels[i + 2]) continue;
        const far = Math.hypot(x - was.x, y - was.y) + 30 * [[-8, 0], [8, 0], [0, -8], [0, 8]].filter(([dx, dy]) => { const j = i + (dx - dy * WIDTH) * 4; return goal[j] === pixels[j]; }).length;
        if (far < best) { best = far; doubt = { x, y }; }
      }
      return [{ pixel: doubt }];
    }
    if (data.part === 'floor') return [[90, 50], [240, 30], [390, 50]].map(([x, y]) => ({ pixel: { x, y } }));
    const { screen } = placed[CRATE].steps; // the crate: the middle of the biggest triangles that face us
    return models.crate.triangles.map((ids) => {
      const [a, b, c] = ids.map((i) => screen[i]);
      return a && b && c ? { size: (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y), pixel: { x: Math.floor((a.x + b.x + c.x) / 3), y: Math.floor((a.y + b.y + c.y) / 3) } } : { size: 0 };
    }).filter((k) => k.size > 400).sort((p, q) => q.size - p.size).slice(0, 3).map(({ pixel }) => ({ pixel }));
  }

  // Compare the reader's answers with the right ones, at the same places and the same moment.
  // at: where it should land. got: where it landed. The colors say the same for chapters about pixels.
  function compare(data, goal) {
    const { chapter } = data;
    const places = probes(chapter, data, goal);
    const look = (picture) => places.map((follow) => {
      const one = trace({ ...data, follow }, true);
      const { object, corner, pixel } = one.follow;
      const s = one.objects[object].points.screen;
      if (chapter <= 3) return { call: one.call, at: Number.isNaN(s[corner * 3]) ? null : { x: s[corner * 3], y: s[corner * 3 + 1] } };
      const sign = (v) => (v > 0 ? [111, 211, 136] : v < 0 ? [235, 92, 104] : [255, 214, 110]);
      const i = ((HEIGHT - 1 - pixel.y) * WIDTH + pixel.x) * 4;
      const color = chapter === 4 ? sign(one.call?.answer) : chapter === 5 ? (one.call?.answer ? [255, 205, 120] : [48, 40, 68])
        : chapter === 6 ? WOOD.map((v) => v * one.light) : [...picture.slice(i, i + 3)];
      return { call: one.call, at: pixel, color, contest: one.contest };
    });
    const mine = look(pixels), right = withTruth(() => {
      const mine = placed;
      placed = [];
      was = null; // the rings don't move
      for (const { object, steps } of mine) place(object, steps.corner, data.camera, chapter);
      const seen = look(goal);
      placed = mine;
      return seen;
    });
    return mine.map((m, i) => {
      const w = right[i];
      let { call } = m, want = w.call?.answer;
      if (chapter === 7) { // the first triangle that got the wrong answer
        const k = Math.max(0, w.contest.findIndex((c, j) => c.won !== m.contest[j]?.won));
        const [c, d] = [w.contest[k], m.contest[k]];
        if (c && d) { call = { inputs: { x: m.at.x, y: m.at.y, depth: d.depth, saved: c.saved }, answer: d.won, seen: {} }; want = c.won; }
      }
      const ok = !call ? true : typeof want === 'object' ? same(call.answer, want) : typeof want === 'number' ? close(call.answer, want) : call.answer === want;
      return { at: w.at, got: m.at, color: m.color, wanted: w.color, ok, call, want, square: chapter === 4 };
    });
  }

  // Until chapter 3, a faint drawing of where everything should be: lines of [x1, y1, x2, y2]. A dot is a line to itself.
  function ghost({ camera, chapter }) {
    if (chapter > 3) return null;
    return withTruth(() => placed.flatMap(({ object, model, steps }) => {
      const { screen } = carry(object, steps.corner, camera, chapter);
      const lines = model.edges.length < 30 ? model.edges : screen.map((_, i) => [i, i]); // the monkey has too many
      return lines.flatMap(([i, j]) => (screen[i] && screen[j] ? [[screen[i].x, screen[i].y, screen[j].x, screen[j].y]] : []));
    }));
  }

  // Follow one corner, or one pixel, through everything. Call it right after render.
  function trace({ chapter, scene, part, camera, follow, big = [] }, bare) {
    const objects = placed;
    const out = { chapter, scene, art: Boolean(art), camera: { ...camera.position }, toLight, thumbs: {}, big: {} };
    out.objects = objects.map(({ object, model, steps }) => ({
      model: object.model, color: object.color, texture: object.texture, position: object.position, angle: object.angle,
      edges: model.edges, triangles: model.triangles,
      points: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, pack(v)])),
    }));

    // Which triangle and which pixel?
    const corner = (o, i) => objects[o].steps.screen[i];
    const face = (o, n) => objects[o].model.triangles[n].map((i) => corner(o, i));
    const area = ([a, b, c]) => (a && b && c ? (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) : 0);
    let { object = 0, corner: at = 0, pixel = null } = follow;
    if (!objects[object] || !(at < objects[object].steps.corner.length)) object = at = 0;
    let tri = -1;
    const pinned = Boolean(pixel);
    if (chapter >= 4 && !pinned) {
      // A triangle that touches the corner and faces us, or else the biggest one that faces us.
      let best = 0;
      objects[object].model.triangles.forEach((ids, n) => {
        const score = area(face(object, n)) * (ids.includes(at) ? 1000 : 1);
        if (score > best) { best = score; tri = n; }
      });
      const ids = (chapter === 4 || part === 'triangle') && chosenFace();
      if (ids) { object = CRATE; tri = objects[object].model.triangles.indexOf(ids); at = ids[0]; }
      if (tri >= 0) {
        const [a, b, c] = face(object, tri);
        pixel = { x: Math.floor((a.x + b.x + c.x) / 3), y: Math.floor((a.y + b.y + c.y) / 3) };
      }
    }

    // Replay the fight for that pixel, in drawing order.
    const onScreen = pixel && pixel.x >= 0 && pixel.x < WIDTH && pixel.y >= 0 && pixel.y < HEIGHT;
    const p = pixel && { x: pixel.x + 0.5, y: pixel.y + 0.5 };
    const weigh = ([a, b, c]) => { const total = area([a, b, c]); return { a: area([b, c, p]) / total, b: area([c, a, p]) / total, c: area([a, b, p]) / total }; };
    const depthAt = (w, [a, b, c]) => 1 / (w.a / a.z + w.b / b.z + w.c / c.z);
    if (chapter >= 5 && onScreen) {
      out.contest = [];
      out.asked = 0;
      spare[pixel.y * WIDTH + pixel.x] = Infinity;
      objects.forEach((o, i) => o.model.triangles.forEach((_, n) => {
        const f = face(i, n);
        if (!f[0] || !f[1] || !f[2]) return;
        out.asked++;
        if (!isInside(...f, p)) return;
        const depth = depthAt(weigh(f), f);
        const saved = spare[pixel.y * WIDTH + pixel.x];
        const won = chapter < 7 || Boolean(isClosest(pixel.x, pixel.y, depth, spare));
        out.contest.push({ saved, object: i, tri: n, model: o.object.model, color: o.object.color, depth, won });
      }));
      if (pinned) {
        const winner = out.contest.filter((k) => k.won).pop();
        if (winner) {
          ({ object, tri } = winner);
          const near = (i) => Math.hypot(corner(object, i).x - p.x, corner(object, i).y - p.y);
          at = [...objects[object].model.triangles[tri]].sort((i, j) => near(i) - near(j))[0];
        }
      }
    }
    out.follow = { object, corner: at, pixel, pinned, tri: tri >= 0 ? objects[object].model.triangles[tri] : null };

    if (tri >= 0) {
      const f = face(object, tri);
      const { object: thing, model, steps } = objects[object];
      if (typeof edge === 'function') {
        out.scores = f.map((a, i) => edge(a, f[(i + 1) % 3], p));
        const paint = (w, h) => { // the first side, asked about every pixel
          const image = new Uint8ClampedArray(w * h * 4), k = WIDTH / w;
          for (let i = 0; i < w * h; i++) {
            const score = edge(f[0], f[1], { x: ((i % w) + 0.5) * k, y: (h - Math.floor(i / w) - 0.5) * k });
            image.set(score > 0 ? [52, 128, 84, 255] : score < 0 ? [142, 56, 66, 255] : [48, 40, 68, 255], i * 4);
          }
          return image;
        };
        if (!bare) out.thumbs.sides = paint(96, 72);
        if (big.includes('sides')) out.big.sides = paint(WIDTH, HEIGHT);
      }
      if (chapter >= 5) out.inside = Boolean(isInside(...f, p));
      if (chapter >= 7) out.depth = depthAt(weigh(f), f);
      if (chapter >= 6) {
        out.normal = faceNormal(...model.triangles[tri].map((i) => steps.world[i]));
        out.light = brightness(out.normal, toLight);
      }
      if (chapter >= 8 && model.uvs && thing.texture) out.uv = pixelUV(weigh(f), ...f.map((q, i) => ({ ...model.uvs[tri][i], z: q.z })));
    }
    if (onScreen) {
      const i = ((HEIGHT - 1 - pixel.y) * WIDTH + pixel.x) * 4;
      out.rgb = [...pixels.slice(i, i + 3)];
      out.plain = [...layers.texture.slice(i, i + 3)];
    }

    // What goes into this chapter's function for the followed corner or pixel.
    const here = objects[object].steps, ids = part === 'triangle' && chosenFace(), f = ids ? ids.map((i) => placed[CRATE].steps.screen[i]) : tri >= 0 && face(object, tri);
    const call = {
      1: () => [project, { point: here.corner[at] }],
      2: () => [localToWorld, { point: here.corner[at], object: objects[object].object }],
      3: () => [worldToView, { point: here.world[at], camera }],
      4: () => (['ahead', 'sides'].includes(scene) ? askSquare(scene, squareAt(p || middleOf({ x: 9, y: 4 }))) : f && [edge, { a: fromMiddle(f[0]), b: fromMiddle(f[1]), p: fromMiddle(p) }]),
      5: () => { const [a, b, c] = (f || []).map(fromMiddle); return a && [insideTriangle, { a, b, c, p: fromMiddle(p) }]; },
      6: () => f && [brightness, { normal: out.normal, toLight }],
      8: () => f && out.uv && [pixelUV, { weights: weigh(f), ...Object.fromEntries('abc'.split('').map((k, i) => [k, { ...objects[object].model.uvs[tri][i], z: f[i].z }])) }],
    }[chapter]?.();
    if (call) out.call = watch(...call);
    const last = chapter === 7 && out.contest?.at(-1);
    if (last) out.call = { inputs: { x: pixel.x, y: pixel.y, depth: last.depth, saved: last.saved }, answer: last.won, seen: {} };
    if (bare) return out;

    if (chapter >= 5) out.thumbs.triangles = small(part === 'triangle' ? pixels : layers.triangles);
    if (chapter >= 6) out.thumbs.shade = small(pixels);
    if (chapter >= 8) out.thumbs.texture = small(layers.texture);
    if (chapter >= 7) out.thumbs.depth = Float32Array.from({ length: 96 * 72 }, (_, i) => depthBuffer[((71 - Math.floor(i / 96)) * 5 + 2) * WIDTH + (i % 96) * 5 + 2]);
    for (const id of big) if (layers[id]) out.big[id] = layers[id].slice();
    if (big.includes('depth')) out.big.depth = new Float32Array(depthBuffer);
    return out;
  }

  // The drawings in the lesson ask what the reader's function makes of their own numbers (see yours.js).
  function answer({ id, version, name, calls }) {
    const fn = __yours()[name], logs = __logs;
    __logs = Infinity; // only the picture may log
    const good = (v) => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every((k) => Number.isFinite(k)) : typeof v === 'boolean');
    const one = name !== 'isClosest' ? (args) => { const v = fn(...args); return good(v) ? v : null; }
      // A whole story of paint on an empty buffer: who won, and what the slot holds after that.
      : ([x, y, depth]) => [Boolean(fn(x, y, depth, spare)), spare[y * WIDTH + x]];
    if (name === 'isClosest') spare.fill(Infinity);
    const answers = calls.map((args) => { try { return one(args); } catch { return null; } });
    __logs = logs;
    return { id, version, answers };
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
    const off = Object.keys(want).filter((k) => !close(got[k], want[k])); // the same slip in only x or y counts too
    const known = mistakes.find(([wrong]) => off.every((k) => close(got[k], wrong[k])));
    return { label, ok: false, detail: `Expected ${show(want)} but got ${show(got)}.`, advice: known && known[1], state: known && known[2] };
  }

  function value(label, name, fn, args, test, want, advice = '') {
    if (typeof fn !== 'function') throw new Error(`I can't find a function called ${name}. Was it renamed or deleted?`);
    const got = fn(...args);
    if (got === undefined) throw new Error(`${name} didn't return anything. Is there a return at the end?`);
    if (test(got)) return { label, ok: true };
    if (got && typeof got === 'object') advice = `${name} should return one answer, not an object with several.`;
    if (Number.isNaN(got)) advice = 'You can\'t multiply two whole objects. Multiply their parts: x by x, y by y, and so on.';
    return { label, ok: false, detail: `Expected ${want} but got ${show(got)}.`, advice };
  }

  const CHECKS = {
    1: () => [
      expect('The near corner (1.8, 0.4, 3) should land at (180, 40)', 'project', project, [{ x: 1.8, y: 0.4, z: 3 }], { x: 180, y: 40 },
        [[{ x: 0.6, y: 0.4 / 3 }, 'The division is right, but the crate is still less than a pixel wide. Now multiply by ZOOM.'], [{ x: 1.8 / 900, y: 0.4 / 900 }, 'Far too small. Divide by z first and then multiply by ZOOM: (x / z) * ZOOM.'],
          [{ x: 540, y: 120 }, 'Zoomed, but near and far corners are in the same place. Now divide by point.z too.'], [{ x: 1620, y: 360 }, 'Far corners fly off the screen. Divide by z instead of multiplying.'],
          [{ x: 180, y: 0.4 }, 'x is right. Do the same for y.'], [{ x: -1.2, y: -2.6 }, 'Twice as far should look half as big. Divide by z, don\'t subtract it.'], [{ x: -360, y: -780 }, 'Twice as far should look half as big. Divide by z, don\'t subtract it.'], [{ x: 0.6, y: 0.4 }, 'x is divided now. Do the same for y, and then multiply both by ZOOM.']]),
      expect('The same corner further back, (1.8, 0.4, 5), should land closer to the middle, at (108, 24)', 'project', project, [{ x: 1.8, y: 0.4, z: 5 }], { x: 108, y: 24 }),
      expect('The bottom left corner (-0.2, -1.6, 3) should land at (-20, -160)', 'project', project, [{ x: -0.2, y: -1.6, z: 3 }], { x: -20, y: -160 }),
    ],
    2: () => {
      const p = { x: 1, y: 1, z: 0 };
      const spun = { position: { x: 0, y: 0, z: 5 }, angle: Math.PI / 2 };
      return [
        expect('With no spin, the crate just moves to its position', 'localToWorld', localToWorld, [p, { position: { x: 3, y: 0, z: 5 }, angle: 0 }], { x: 4, y: 1, z: 5 },
          [[p, 'The point was not moved. Add object.position to it.']]),
        expect('With no position, the crate just spins', 'localToWorld', localToWorld, [p, { position: { x: 0, y: 0, z: 0 }, angle: Math.PI / 2 }], { x: 0, y: 1, z: -1 },
          [[{ x: NaN, y: 1, z: 0 }, 'x is spun, but z still comes from the old point.'], [{ x: 1, y: 1, z: NaN }, 'z is spun, but x still comes from the old point.'], [p, 'The point was not spun. rotateY returns a new point, so use the one it returns.']]),
        expect('With both, it spins in place', 'localToWorld', localToWorld, [p, spun], { x: 0, y: 1, z: 4 },
          [[{ x: 5, y: 1, z: -1 }, 'This still moves first and spins second, so the crate swings around you.']]),
      ];
    },
    3: () => [
      expect('With the camera at (0, 0, 0), nothing changes', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 0, z: 0 } }], { x: 1, y: 2, z: 5 },
        [[{ x: -1, y: -2, z: -5 }, 'Everything is mirrored. Start with the point, and take away the camera.']]),
      expect('Camera moves 2 right, so the point moves 2 left', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 2, y: 0, z: 0 } }], { x: -1, y: 2, z: 5 },
        [[{ x: 3, y: 2, z: 5 }, 'The world moved the same way as the camera. It has to go the opposite way.'], [{ x: 1, y: 2, z: 5 }, 'The point did not move. Use camera.position.']]),
      expect('Camera moves up 1 and forward 3', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 1, z: 3 } }], { x: 1, y: 1, z: 2 },
        [[{ x: 1, y: 2, z: 2 }, 'x and z are right. Do the same for y.'], [{ x: 1, y: 1, z: 5 }, 'x and y are right. Do the same for z.'], [{ x: 1, y: 2, z: 5 }, 'x is right. Do the same for y and z.']]),
    ],
    4: () => {
      const parts = 'Look at the bars again. Each one multiplies two numbers, and the score is both bars together.';
      const score = (label, p, q, want) => value(label, 'dot', dot, [p, q], (g) => close(g, want), num(want), parts);
      // Name the slip behind a wrong side: no turn, a turn to the left, or p used instead of the arrow to p.
      const side = (label, a, b, p) => {
        const ab = { x: b.x - a.x, y: b.y - a.y };
        const ap = { x: p.x - a.x, y: p.y - a.y };
        const want = ab.y * ap.x - ab.x * ap.y;
        const got = typeof edge === 'function' ? edge(a, b, p) : 0;
        const slip = got === 0 ? 'It is still returning 0.'
          : close(got, ab.x * ap.x + ab.y * ap.y) ? 'This tells you ahead or behind. Give the arrow to b its quarter turn first.'
          : close(got, -want) ? 'Left and right are swapped, so one of your two arrows points the wrong way. Is the minus on the correct number? And does ap go from a to p, so p minus a?'
          : close(got, ab.y * ap.x + ab.x * ap.y) ? 'Almost a quarter turn. What went right now goes down, and down is negative.'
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
    5: () => {
      const a = { x: 0, y: 0 }, b = { x: 0, y: 10 }, c = { x: 10, y: 0 };
      const yes = typeof insideTriangle === 'function' && [[3, 3], [8, 8], [-2, 3], [3, -2]].every(([x, y]) => insideTriangle(a, b, c, { x, y }) === true);
      const agree = yes ? 'Every pixel gets a yes here. Does each edge ask about p? And are all three joined with &&?' : 'All three edges have to agree. Give each one its own >= 0, and join them with &&.';
      const test = (label, p, want, advice) => value(label, 'insideTriangle', insideTriangle, [a, b, c, p], (g) => g === want, String(want), typeof insideTriangle(a, b, c, { x: 3, y: 3 }) === 'number' ? 'edge returns a number, so check that each one is >= 0.' : advice);
      return [
        test('A point in the middle is inside', { x: 3, y: 3 }, true, 'Go around in order: a to b, b to c, c to a.'),
        test('A point exactly on an edge is inside', { x: 0, y: 5 }, true, 'On the line, edge gives 0, and that counts as inside. Use >= instead of >.'),
        test('A point past the slanted edge is outside', { x: 8, y: 8 }, false, agree),
        test('A point left of the triangle is outside', { x: -2, y: 3 }, false, agree),
        test('A point below the triangle is outside', { x: 3, y: -2 }, false, agree),
      ];
    },
    6: () => {
      const up = { x: 0, y: 1, z: 0 };
      const s = Math.SQRT1_2;
      const formula = 'Start with 0.2 and add 0.8 times facing.';
      const slope = typeof brightness === 'function' ? brightness({ x: s, y: 0, z: -s }, { x: 0, y: 0, z: -1 }) : NaN;
      const flat = close(slope, 0) || close(slope, 0.2); // that slope only has z in common with the light
      const test = (label, normal, toLight, want, advice) => value(label, 'brightness', brightness, [normal, toLight], (g) => close(g, want), num(want), flat ? 'z is missing. If you called dot from chapter 4, it only uses x and y. Write out all three parts here.' : advice);
      return [
        test('Facing the light gives 1', up, up, 1, formula),
        test('A slope that scores 0.5 gives 0.6', up, { x: Math.sqrt(3) / 2, y: 0.5, z: 0 }, 0.6, typeof brightness === 'function' && close(brightness(up, { x: Math.sqrt(3) / 2, y: 0.5, z: 0 }), 0.5) ? 'That\'s facing, and it\'s right! Now make it a brightness: 0.2 + 0.8 * facing.' : 'Work out facing with the three multiplications. ' + formula),
        test('Facing away gives 0.2, never less', up, { x: 0, y: -1, z: 0 }, 0.2, typeof brightness === 'function' && brightness(up, { x: 0, y: -1, z: 0 }) < 0 ? 'The side that faces away is too dark. The sun never takes light away, so facing should not go below 0.' : 'A side that faces away still gets the 0.2 of the room light.'),
        test('x, y and z all count', { x: s, y: 0, z: -s }, { x: 0, y: 0, z: -1 }, 0.2 + 0.8 * s, 'Multiply x by x, y by y and z by z, and add the three.'),
      ];
    },
    7: () => {
      const buffer = new Float64Array(WIDTH * HEIGHT).fill(Infinity);
      const call = (x, y, d) => isClosest(x, y, d, buffer);
      const i = 20 * WIDTH + 10;
      const out = [];
      // With 1 saved everywhere, only a flipped < lets a depth of 5 through.
      const flipped = typeof isClosest === 'function' && isClosest(10, 20, 5, new Float64Array(WIDTH * HEIGHT).fill(1)) === true;
      const firstAdvice = flipped ? 'Nothing gets painted, because the comparison is the wrong way around. An empty slot holds Infinity, and smaller means nearer.'
        : 'The first thing on an empty pixel should win. Did you look in the right slot? depthBuffer is one long list, row after row. Skip the full rows below this pixel, then count x more.';
      let early;
      out.push(value('The first thing drawn on a pixel always wins', 'isClosest', (...a) => (early = call(...a)), [10, 20, 5], (g) => g === true, 'true', firstAdvice));
      out.push({ label: 'Its depth is written into depthBuffer', ok: buffer[i] === 5, detail: firstAdvice, advice: early === false ? undefined : buffer.indexOf(5) >= 0 ? `Right idea, wrong slot. Pixel (10, 20) went into slot ${buffer.indexOf(5)} instead of ${i}. Every full row below this pixel takes WIDTH slots. Then count x more.` : 'The comparison is right, but nothing was saved for the next triangle. When the new depth wins, write it into the slot.' });
      out.push(value('Something farther away loses', 'isClosest', call, [10, 20, 8], (g) => g === false, 'false', 'Compare depth with the number already in the buffer.'));
      out.push({ label: 'Losing leaves the saved depth alone', ok: buffer[i] === 5, detail: `The slot should still hold 5 but holds ${num(buffer[i])}. Only save when the new depth is smaller.` });
      out.push(value('Something nearer wins', 'isClosest', call, [10, 20, 2], (g) => g === true, 'true', 'Smaller depth means nearer.'));
      out.push(value('Other pixels are not affected', 'isClosest', call, [11, 20, 9], (g) => g === true, 'true', 'Each pixel needs its own slot: skip y full rows of WIDTH slots, then x more.'));
      return out;
    },
    8: () => {
      const w = { a: 0.5, b: 0.25, c: 0.25 };
      const flat = [{ u: 0, v: 0, z: 4 }, { u: 0, v: 1, z: 4 }, { u: 1, v: 1, z: 4 }];
      const deep = [{ u: 0, v: 0, z: 2 }, { u: 0, v: 1, z: 8 }, { u: 1, v: 1, z: 8 }];
      return [
        expect('On corner a, you get exactly a\'s u and v', 'pixelUV', pixelUV, [{ a: 1, b: 0, c: 0 }, { u: 0.3, v: 0.7, z: 4 }, flat[1], flat[2]], { u: 0.3, v: 0.7 },
          [[{ u: 1.3, v: 2.7 }, 'You added the corners whole. Multiply each one by its weight first.'], [{ u: 1.3 / 3, v: 0.9 }, 'All three corners count the same here. Use the weights.'], [{ u: 0.3, v: 0 }, 'u is right, so the picture is smeared into stripes. Now do the same for v.'], [{ u: 0, v: 0.7 }, 'v is right, so the picture is smeared into stripes. Now do the same for u.'], [{ u: 0.3, v: 0.3 }, 'u is right. But v still uses the u of the corners.'], [{ u: 0.075, v: 0.175 }, 'Almost. The new weights don\'t add up to 1 anymore. Divide u and v by what they do add up to.', 'part 2']]),
        expect('The corners blend by weight', 'pixelUV', pixelUV, [w, ...flat], { u: 0.25, v: 0.5 },
          [[{ u: 0.25, v: 0 }, 'u is right, so the picture is smeared into stripes. Now do the same for v.'], [{ u: 0, v: 0.5 }, 'v is right, so the picture is smeared into stripes. Now do the same for u.'], [{ u: 0, v: 0 }, 'Every pixel copies the same spot. Blend u and v from the three corners.']]),
        expect('Far corners count for less', 'pixelUV', pixelUV, [w, ...deep], { u: 0.1, v: 0.2 },
          [[{ u: 0.25, v: 0.5 }, 'The floor bends because z is still ignored.', 'next'], [{ u: 0.03125, v: 0.0625 }, 'Almost. The new weights don\'t add up to 1 anymore. Divide u and v by what they do add up to.'], [{ u: 0.4, v: 0.8 }, 'Now the far corners count for more. Divide each weight by z, don\'t multiply.']]),
      ];
    },
  };

  // ---------- talking to the page ----------

  self.onmessage = ({ data }) => {
    try {
      if (data.type === 'start') {
        const m = data.monkey;
        models.monkey = { points: m.points.map(([x, y, z]) => ({ x, y, z })), triangles: m.triangles, edges: [] };
        for (const [i, j, k] of m.triangles) for (const [a, b] of [[i, j], [j, k], [k, i]]) if (a < b) models.monkey.edges.push([a, b]);
        EAR = m.points.reduce((best, [x], i) => (x > m.points[best][0] ? i : best), 0);
        crateTexture = data.texture;
        const checks = data.chapter in CHECKS && data.check ? CHECKS[data.chapter]() : [];
        self.postMessage({ type: 'checks', checks });
      } else {
        pullCorner(data.pull);
        const goal = data.compare && data.chapter >= 7 ? withTruth(() => { render({ ...data, was: null }); return pixels.slice(); }) : null;
        if (data.slices) drawSlices(data); else render(data);
        const frame = { type: 'frame', pixels: pixels.slice(), trace: data.follow ? trace(data) : null };
        if (data.compare) { frame.marks = compare(data, goal); frame.ghost = ghost(data); }
        if (data.asks?.length) frame.answers = data.asks.map(answer);
        self.postMessage(frame, [frame.pixels.buffer]);
      }
    } catch (error) {
      self.postMessage({ type: 'error', during: data.type, message: String(error?.message || error), stack: String(error?.stack || '') });
    }
  };
}
