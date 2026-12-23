// The part of the renderer that readers do not write.
//
// Both functions below are never called on the page. Their source text is pasted
// around the reader's code to make a Web Worker (see runner.js), so an endless
// loop in an exercise can be stopped without freezing the page.

// Everything here is in scope for the reader's code.
function runtimeHead() {
  let WIDTH = 480;
  let HEIGHT = 360;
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
  let was = null; // { spots, k }: right after the code changed, corners are on their way from their old spots (chapters 1 to 4)
  let fill = 1, turnOf = 0; // chapter 6, right after the pass: how many of the triangles are painted, 0 to 1, and which one we're at
  let bend = 1; // chapter 9: how much depth the floor has while it snaps straight, from 0 to 1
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
  // From a point in front of the camera to a pixel. z rides along for later chapters.
  function toPixel(p) {
    const flat = ask('project', project, ['x', 'y'], p);
    const s = ask('toScreen', toScreen, ['x', 'y'], flat);
    return { x: s.x, y: s.y, z: p.z };
  }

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
    const total = chapter >= 8 ? edge(a, b, c) : 1;
    const corners = uvs && [a, b, c].map((p, i) => ({ u: uvs[i].u, v: uvs[i].v, z: p.z }));
    if (bend !== 1 && corners) { const mid = (a.z + b.z + c.z) / 3; for (const p of corners) p.z = Math.max(0.3, mid + (p.z - mid) * bend); }

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = { x: x + 0.5, y: y + 0.5 };
        if (!insideTriangle(a, b, c, p)) continue;
        let [r, g, bl] = color;
        keep(layers.triangles, x, y, ...tint);
        if (chapter >= 8) {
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
    if (chapter >= 3) {
      p = p.map((q) => toWorld(q, object));
      // A moon's place is measured from its planet, so it goes through localToWorld again.
      for (let o = object.parent; o; o = o.parent) p = p.map((q) => toWorld(q, o));
      steps.world = p;
    }
    if (chapter >= 4) p = steps.view = p.map((q) => toView(q, camera));
    const seen = p; // measured from the eye
    if (chapter >= 2) p = steps.project = p.map((q) => (q.z > NEAR ? ask('project', project, ['x', 'y'], q) : null));
    steps.screen = p.map((q, i) => q && { ...ask('toScreen', toScreen, ['x', 'y'], q), z: seen[i].z }); // z rides along for later
    return steps;
  }
  // The pictures, the ride and all the numbers on the page come from this one trip.
  function place(object, corner, camera, chapter) {
    const steps = carry(object, corner, camera, chapter);
    const from = was && chapter <= 4 && was.spots[placed.length];
    if (from?.length === corner.length * 3) steps.screen = steps.screen.map((q, i) => {
      const [x, y] = [from[i * 3], from[i * 3 + 1]].map((v) => Math.min(800, Math.max(-320, v))); // not from miles away
      return q && x === x && y === y ? { ...q, x: x + (q.x - x) * was.k, y: y + (q.y - y) * was.k } : q;
    });
    placed.push({ object, model: models[object.model] || { triangles: [], edges: [] }, steps });
    return steps;
  }

  // The picture the reader drew in chapter 1 is on every crate: on the front of see-through crates, on
  // all four sides of solid ones. Its dots make the same trip as the corners.
  let art = null; // dots, measured from the middle
  let crowd = 1; // how many objects there are
  function drawArt({ object, steps }, camera, chapter) {
    if (!art || was || object.model !== 'crate' || object.size < 0.25) return;
    const solid = chapter >= 6;
    const size = Math.max(120, ...art.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)])) / 0.4;
    for (const side of solid ? [[0, 1, 2, 3], [7, 6, 5, 4], [3, 2, 6, 7], [4, 5, 1, 0]] : [[0, 1, 2, 3]]) {
      const [a, b, c] = side.map((i) => steps.screen[i]);
      if (solid && (!a || !b || !c || (b.y - a.y) * (c.x - a.x) <= (b.x - a.x) * (c.y - a.y))) continue; // we see its back
      const light = chapter < 7 ? 1 : brightness(faceNormal(...side.slice(0, 3).map((i) => steps.world[i])), toLight);
      const color = (solid ? [255, 248, 230] : [255, 205, 120]).map((v) => v * light);
      const [p, up, , right] = side.map((i) => steps.corner[i]);
      const on = (k, u, v) => p[k] + (right[k] - p[k]) * u + (up[k] - p[k]) * v;
      const step = Math.ceil((art.length * crowd) / 1500); // fewer dots on each if there are many crates
      const dots = art.filter((_, i) => i % step === 0).map(({ x, y }) => { const [u, v] = [0.5 + x / size, 0.5 + y / size]; return { x: on('x', u, v), y: on('y', u, v), z: on('z', u, v) }; });
      for (const q of carry(object, dots, camera, chapter).screen) {
        if (!q || !(q.x >= 0 && q.x < WIDTH && q.y >= 0 && q.y < HEIGHT)) continue;
        if (chapter >= 8 && q.z > depthBuffer[Math.floor(q.y) * WIDTH + Math.floor(q.x)] * 1.02) continue; // something is in front
        drawDot(q, ...color, Math.min(3, Math.round(7 / q.z)));
      }
    }
  }
  const cornersOf = (object) => { const k = object.size || 1; return models[object.model].points.map((p) => ({ x: p.x * k, y: p.y * k, z: p.z * k })); };

  function drawObject(object, camera, chapter) {
    const model = models[object.model];
    if (!model) return;
    const { world, screen } = place(object, cornersOf(object), camera, chapter);
    if (chapter <= 4) { drawWire(screen, model.edges, object.color, true); return drawArt(placed.at(-1), camera, chapter); }

    if (fill < 1) drawWire(screen, model.edges, [140, 126, 172], false);
    const before = painted;
    model.triangles.forEach(([i, j, k], n) => {
      const a = screen[i], b = screen[j], c = screen[k];
      if (!a || !b || !c) return;
      let color = object.color;
      let light = 1;
      if (chapter === 6) color = TRI_COLORS[n % TRI_COLORS.length];
      if (fill < 1 && (b.y - a.y) * (c.x - a.x) > (b.x - a.x) * (c.y - a.y)) { // one of about 16 that face us. It comes in white.
        const age = fill * 17 - turnOf++;
        if (age < 0) return;
        color = color.map((v) => v + (255 - v) * Math.max(0, 1 - age / 2.5));
      }
      if (chapter >= 7) {
        const normal = faceNormal(world[i], world[j], world[k]);
        light = brightness(normal, toLight);
      }
      const texture = chapter >= 9 ? (object.texture === 'crate' ? crateTexture : object.texture) : null;
      fillTriangle(a, b, c, color, TRI_COLORS[n % TRI_COLORS.length], model.uvs && model.uvs[n], texture, light, chapter);
    });
    if (fill === 1 && painted > before) drawArt(placed.at(-1), camera, chapter);
    if (object.arrows) drawNormals(model, world, camera);
    // Outlines show where a crate is until the reader's code fills it.
    if (chapter === 6 && fill === 1 && painted === before) drawWire(screen, model.edges, [140, 126, 172], false);
  }

  // ---------- scenes, one or more per chapter ----------

  const WOOD = [214, 170, 120];
  const PINK = [236, 120, 170];
  const BLUE = [120, 170, 240];
  const at = (x, y, z) => ({ x, y, z });

  let SMILEY = []; // FACE in yours.js

  function threeCrates(t) {
    return [
      { model: 'crate', position: at(-2.6, -0.4, 7), angle: t * 0.7, color: PINK },
      { model: 'crate', position: at(0, 0.5, 9), angle: -t * 0.5, color: WOOD },
      { model: 'crate', position: at(2.6, -0.4, 7), angle: t, color: BLUE },
    ];
  }

  // One more scene for after a pass (see `BONUS` in chapters.js).
  const wrap = (v, size) => ((v % size) + size) % size;
  const scatter = (i, k) => wrap(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, 1); // the same "random" number every time
  const BONUS = {
    rain: (t) => Array.from({ length: 34 }, (_, i) => ({
      model: 'crate', color: [PINK, BLUE, WOOD][i % 3], size: 0.32 + 0.2 * scatter(i, 2), angle: t * (1 + 2 * scatter(i, 3)) + i,
      position: at(scatter(i, 4) * 8 - 4, 5 - wrap(t * (1.6 + scatter(i, 5)) + scatter(i, 6) * 10, 10), 5 + (34 - i) * 0.12),
    })),
    ghosts: (t) => [
      { model: 'monkey', position: at(0, 0, 4), angle: t * 0.5, color: [226, 190, 160] },
      { model: 'crate', size: 0.62, position: at(1.5 * Math.sin(t * 0.8), 0, 4 + 0.5 * Math.cos(t * 0.8)), angle: t, color: PINK },
      { model: 'crate', size: 0.4, position: at(-1.3 * Math.sin(t * 1.1), 0.6 * Math.sin(t), 4), angle: -t * 1.5, color: BLUE },
    ],
  };

  const SCENES = {
    ...BONUS,
    // The last page: the reader decides what is in it.
    playground: (t, camera, things = []) => [{ model: 'tiles', position: at(0, -1.2, 5), angle: 0, color: PINK, texture: 'checker' }, ...things],
    crates: threeCrates,
    // Chapter 5: placed so that the corners of its side land on whole squares: (5, 4), (5, 7), (8, 8) and (8, 4).
    side: () => [{ model: 'crate', position: at(1.1606, 1, 5.1556), angle: 0.6751, color: WOOD }],
    triangle: (t) => [{ model: 'crate', position: at(-0.1, -0.15, 4.1), angle: 0.55 + 0.2 * Math.sin(t * 0.5), color: WOOD }],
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

  // ---------- chapter 5: squares that show what the reader's function returns ----------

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

  // The three sides of a triangle slide in, one after the other, until only the triangle is left. Then its neighbor joins.
  // With `limit` 0 a side keeps what is on its right. A lower limit moves the cut to the left.
  function paintClosing(t, screen) {
    const slide = (start) => { const k = Math.min(1, Math.max(0, (t % 15 - start) / 1.3)); return k * k * (3 - 2 * k); };
    const [a, b, c, d] = screen;
    const inside = (p, q, r, at) => edge(p, q, at) >= 0 && edge(q, r, at) >= 0 && edge(r, p, at) >= 0;
    const sides = [[a, c], [c, d], [d, a]].map(([u, v], i) => [u, v, -500 * Math.hypot(v.x - u.x, v.y - u.y) * (1 - slide(0.6 + i * 1.7))]);
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
      const at = { x: x + 0.5, y: y + 0.5 };
      if (sides.every(([u, v, limit]) => edge(u, v, at) >= limit)) setPixel(x, y, 255, 205, 120);
      else if (t % 15 > 7.5 && inside(a, b, c, at)) setPixel(x, y, 255, 150, 190);
    }
    if (t % 15 < 7.5) sides.forEach(([u, v], i) => { if (slide(0.6 + i * 1.7) > 0) drawArrow(u, v, 255, 255, 255); });
  }

  // Chapter 6 starts with one triangle of a crate, and asks about every pixel on the screen.
  function paintTriangle([a, b, c]) {
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++)
        if (insideTriangle(a, b, c, { x: x + 0.5, y: y + 0.5 })) setPixel(x, y, 255, 205, 120);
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
    const { chapter, scene, t, camera, distance, sun, things } = data;
    clear();
    art = data.art;
    was = data.was;
    bend = data.bend ?? 1;
    fill = data.fill ?? 1;
    turnOf = 0;
    placed = [];
    if (sun) toLight = normalize(sun.toLight);
    if (chapter === 1) {
      drawLine({ x: 0, y: HEIGHT / 2 }, { x: WIDTH, y: HEIGHT / 2 }, 86, 75, 114);
      drawLine({ x: WIDTH / 2, y: 0 }, { x: WIDTH / 2, y: HEIGHT }, 86, 75, 114);
      for (const p of place({ color: [255, 205, 120] }, art || SMILEY, camera, chapter).screen) drawDot(p, 255, 205, 120);
      return;
    }
    if (chapter === 2) {
      const points = models.crate.points.map((p) => ({ x: p.x + 0.8, y: p.y - 0.6, z: p.z + distance }));
      drawWire(place({ model: 'crate', color: WOOD }, points, camera, chapter).screen, models.crate.edges, WOOD, true);
      return drawArt(placed[0], camera, chapter);
    }
    if (chapter === 5 || scene === 'triangle') {
      const [object] = SCENES[chapter === 5 ? 'side' : 'triangle'](t);
      const { screen } = place(object, cornersOf(object), camera, chapter);
      if (scene === 'triangle') paintTriangle(screen);
      else if (scene === 'closing') paintClosing(t, screen);
      else if (scene === 'goal') withTruth(() => paintClosing(t, screen)); // what the chapter is for
      else paintSquares(scene);
      drawWire(screen, models.crate.edges, chapter === 5 && !['closing', 'goal'].includes(scene) ? [214, 196, 176] : [150, 134, 186], false);
      if (scene === 'triangle') for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) drawLine(screen[i], screen[j], 255, 255, 255);
      if (scene === 'triangle') ['a', 'b', 'c'].forEach((name, i) => drawText(name, { x: screen[i].x + [-14, -14, 14][i], y: screen[i].y + [-4, 6, 8][i] }, 255, 255, 255));
      if (scene === 'ahead' || scene === 'sides') { drawArrow(screen[0], screen[2], 255, 255, 255); drawDot(screen[0], 255, 205, 120, 7); drawText('a', { x: screen[0].x - 16, y: screen[0].y + 14 }, 255, 255, 255); drawText('b', { x: screen[2].x + 20, y: screen[2].y }, 255, 255, 255); }
      return;
    }
    const all = SCENES[scene](t, camera, things);
    crowd = all.length;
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

  // The places in the picture where we compare: corners first, single pixels from chapter 5 on.
  let doubt = { x: 262, y: 190 }; // chapter 8: a pixel with the wrong color
  function probes(chapter, data, goal) {
    if (chapter === 1) return [{ corner: 53 }, { corner: 55 }, { corner: 10 }];
    if (chapter === 2) return [{ corner: 2 }, { corner: 6 }, { corner: 0 }];
    if (chapter <= 4) return [{ object: 0, corner: 2 }, { object: 1, corner: 2 }, { object: 2, corner: 2 }];
    if (chapter === 5) return (data.scene === 'ahead' ? [[9, 3], [2, 7], [3, 1], [9, 1]] : [[9, 4], [2, 6], [5, 1], [6, 7]]).map(([x, y]) => ({ pixel: middleOf({ x, y }) }));
    if (chapter === 6) { // the middle, near two corners, and just across every side
      const f = placed[0].steps.screen.slice(0, 3), mid = (list) => ({ x: list.reduce((v, p) => v + p.x, 0) / list.length, y: list.reduce((v, p) => v + p.y, 0) / list.length });
      const m = mid(f), from = (p, k) => ({ pixel: { x: Math.floor(m.x + (p.x - m.x) * k), y: Math.floor(m.y + (p.y - m.y) * k) } });
      return [from(m, 1), from(f[0], 0.62), from(f[2], 0.6), from(mid([f[0], f[1]]), 1.9), from(mid([f[1], f[2]]), 1.9), from(mid([f[2], f[0]]), 2)];
    }
    if (chapter === 7) { // the middle of every side of the crate that we can see
      const { screen } = placed[0].steps;
      return models.crate.triangles.filter((_, i) => i % 2 === 0).flatMap(([i, j, k]) => {
        const [a, b, c] = [screen[i], screen[j], screen[k]];
        if ((b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 900) return [];
        return [{ pixel: { x: Math.floor(a.x * 0.45 + c.x * 0.55), y: Math.floor(a.y * 0.55 + c.y * 0.45) } }];
      });
    }
    if (chapter === 8) {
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
    if (data.scene === 'crate') return [[240, 200], [195, 130], [290, 140]].map(([x, y]) => ({ pixel: { x, y } }));
    return [[200, 60], [300, 105], [215, 128]].map(([x, y]) => ({ pixel: { x, y } }));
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
      if (chapter <= 4) return { call: one.call, at: Number.isNaN(s[corner * 3]) ? null : { x: s[corner * 3], y: s[corner * 3 + 1] } };
      const sign = (v) => (v > 0 ? [111, 211, 136] : v < 0 ? [235, 92, 104] : [255, 214, 110]);
      const i = ((HEIGHT - 1 - pixel.y) * WIDTH + pixel.x) * 4;
      const color = chapter === 5 ? sign(one.call?.answer) : chapter === 6 ? (one.call?.answer ? [255, 205, 120] : [48, 40, 68])
        : chapter === 7 ? WOOD.map((v) => v * one.light) : [...picture.slice(i, i + 3)];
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
      if (chapter === 8) { // the first triangle that got the wrong answer
        const k = Math.max(0, w.contest.findIndex((c, j) => c.won !== m.contest[j]?.won));
        const [c, d] = [w.contest[k], m.contest[k]];
        if (c && d) { call = { inputs: { x: m.at.x, y: m.at.y, depth: d.depth, saved: c.saved }, answer: d.won, seen: {} }; want = c.won; }
      }
      const ok = !call ? true : typeof want === 'object' ? same(call.answer, want) : typeof want === 'number' ? close(call.answer, want) : call.answer === want;
      return { at: w.at, got: m.at, color: m.color, wanted: w.color, ok, call, want, square: chapter === 5 };
    });
  }

  // Until chapter 4, a faint drawing of where everything should be: lines of [x1, y1, x2, y2]. A dot is a line to itself.
  function ghost({ camera, chapter }) {
    if (chapter > 4) return null;
    return withTruth(() => placed.flatMap(({ object, model, steps }) => {
      const { screen } = carry(object, steps.corner, camera, chapter);
      return (model.edges.length ? model.edges : screen.map((_, i) => [i, i])).flatMap(([i, j]) => (screen[i] && screen[j] ? [[screen[i].x, screen[i].y, screen[j].x, screen[j].y]] : []));
    }));
  }

  // Follow one corner, or one pixel, through everything. Call it right after render.
  function trace({ chapter, scene, t, camera, follow, big = [] }, bare) {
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
    if (chapter >= 5 && !pinned) {
      // A triangle that touches the corner and faces us, or else the biggest one that faces us.
      let best = 0;
      objects[object].model.triangles.forEach((ids, n) => {
        const score = area(face(object, n)) * (ids.includes(at) ? 1000 : 1);
        if (score > best) { best = score; tri = n; }
      });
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
    if (chapter >= 6 && onScreen) {
      out.contest = [];
      out.asked = 0;
      spare[pixel.y * WIDTH + pixel.x] = Infinity;
      objects.forEach((o, i) => o.model.triangles.forEach((_, n) => {
        const f = face(i, n);
        if (!f[0] || !f[1] || !f[2]) return;
        out.asked++;
        if (!insideTriangle(...f, p)) return;
        const depth = depthAt(weigh(f), f);
        const saved = spare[pixel.y * WIDTH + pixel.x];
        const won = chapter < 8 || Boolean(isClosest(pixel.x, pixel.y, depth, spare));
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
      if (chapter >= 6) out.inside = Boolean(insideTriangle(...f, p));
      if (chapter >= 8) out.depth = depthAt(weigh(f), f);
      if (chapter >= 7) {
        out.normal = faceNormal(...model.triangles[tri].map((i) => steps.world[i]));
        out.light = brightness(out.normal, toLight);
      }
      if (chapter >= 9 && model.uvs && thing.texture) out.uv = pixelUV(weigh(f), ...f.map((q, i) => ({ ...model.uvs[tri][i], z: q.z })));
    }
    if (onScreen) {
      const i = ((HEIGHT - 1 - pixel.y) * WIDTH + pixel.x) * 4;
      out.rgb = [...pixels.slice(i, i + 3)];
      out.plain = [...layers.texture.slice(i, i + 3)];
    }

    // What goes into this chapter's function for the followed corner or pixel.
    const here = objects[object].steps, f = tri >= 0 ? face(object, tri) : chapter === 6 && pinned && face(0, 0);
    const call = {
      1: () => [toScreen, { point: here.corner[at] }],
      2: () => [project, { point: here.corner[at] }],
      3: () => [localToWorld, { point: here.corner[at], object: objects[object].object }],
      4: () => [worldToView, { point: here.world[at], camera }],
      5: () => askSquare(scene, squareAt(p || middleOf({ x: 9, y: 4 }))),
      6: () => { const [a, b, c] = (scene === 'triangle' ? face(0, 0) : f || []).map(({ x, y }) => ({ x, y })); return a && [insideTriangle, { a, b, c, p }]; },
      7: () => f && [brightness, { normal: out.normal, toLight }],
      9: () => f && out.uv && [pixelUV, { weights: weigh(f), ...Object.fromEntries('abc'.split('').map((k, i) => [k, { ...objects[object].model.uvs[tri][i], z: f[i].z }])) }],
    }[chapter]?.();
    if (call) out.call = watch(...call);
    const last = chapter === 8 && out.contest?.at(-1);
    if (last) out.call = { inputs: { x: pixel.x, y: pixel.y, depth: last.depth, saved: last.saved }, answer: last.won, seen: {} };
    if (bare) return out;

    if (chapter >= 6) out.thumbs.triangles = small(scene === 'triangle' ? pixels : layers.triangles);
    if (chapter >= 7) out.thumbs.shade = small(pixels);
    if (chapter >= 9) out.thumbs.texture = small(layers.texture);
    if (chapter >= 8) out.thumbs.depth = Float32Array.from({ length: 96 * 72 }, (_, i) => depthBuffer[((71 - Math.floor(i / 96)) * 5 + 2) * WIDTH + (i % 96) * 5 + 2]);
    for (const id of big) if (layers[id]) out.big[id] = layers[id].slice();
    if (big.includes('depth')) out.big.depth = new Float32Array(depthBuffer);
    return out;
  }

  // The drawings in the lesson ask what the reader's function makes of their own numbers (see yours.js).
  function answer({ id, version, name, calls, screen }) {
    const fn = __yours()[name], size = [WIDTH, HEIGHT], logs = __logs;
    if (screen) [WIDTH, HEIGHT] = screen;
    __logs = Infinity; // only the picture may log
    const good = (v) => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every((k) => Number.isFinite(k)) : typeof v === 'boolean');
    const one = name !== 'isClosest' ? (args) => { const v = fn(...args); return good(v) ? v : null; }
      // A whole story of paint on an empty buffer: who won, and what the slot holds after that.
      : ([x, y, depth]) => [Boolean(fn(x, y, depth, spare)), spare[y * WIDTH + x]];
    if (name === 'isClosest') spare.fill(Infinity);
    const answers = calls.map((args) => { try { return one(args); } catch { return null; } });
    [WIDTH, HEIGHT] = size;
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

  // Try something on a screen of another size.
  function elsewhere(width, height, task) {
    const size = [WIDTH, HEIGHT];
    [WIDTH, HEIGHT] = [width, height];
    try { return task(); } finally { [WIDTH, HEIGHT] = size; }
  }

  const CHECKS = {
    1: () => [
      expect('The nose, (0, 0), should land on pixel (240, 180)', 'toScreen', toScreen, [{ x: 0, y: 0 }], { x: 240, y: 180 },
        [[{ x: 480, y: 360 }, 'That is the full size. Use half of it.'], [{ x: 180, y: 240 }, 'x and y are swapped. Half the width goes with x, and half the height goes with y.'],
          [{ x: 240, y: 0 }, 'Sideways is right. Now do the same for y, with HEIGHT.'], [{ x: 0, y: 180 }, 'Up is right. Now do the same for x, with WIDTH.'], [{ x: 480, y: 0 }, 'That is the full width. Use half of it.'], [{ x: -240, y: -180 }, 'That moved it the other way. Add instead.']]),
      expect('The left eye, (-42, 40), should land on (198, 220)', 'toScreen', toScreen, [{ x: -42, y: 40 }], { x: 198, y: 220 },
        [[{ x: 198, y: 140 }, 'The face is upside down. Here y goes up, so add it.'], [{ x: 240, y: 180 }, 'Every dot lands on the same pixel. Start from point.x and point.y, and add to them.']]),
      elsewhere(220, 300, () => expect('On a phone of 220 by 300, the nose should land on (110, 150)', 'toScreen', toScreen, [{ x: 0, y: 0 }], { x: 110, y: 150 },
        [[{ x: 240, y: 180 }, '240 and 180 only fit this screen. Use WIDTH and HEIGHT, and it fits on a phone too.']])),
    ],
    2: () => [
      expect('The near corner (1.8, 0.4, 3) should land at (180, 40)', 'project', project, [{ x: 1.8, y: 0.4, z: 3 }], { x: 180, y: 40 },
        [[{ x: 0.6, y: 0.4 / 3 }, 'The division is right, but the crate is still less than a pixel wide. Now multiply by ZOOM.'], [{ x: 1.8 / 900, y: 0.4 / 900 }, 'Far too small. Divide by z first and then multiply by ZOOM: (x / z) * ZOOM.'],
          [{ x: 540, y: 120 }, 'Zoomed, but near and far corners are in the same place. Now divide by point.z too.'], [{ x: 1620, y: 360 }, 'Far corners fly off the screen. Divide by z instead of multiplying.'],
          [{ x: 180, y: 0.4 }, 'x is right. Do the same for y.'], [{ x: -1.2, y: -2.6 }, 'Twice as far should look half as big. Divide by z, don\'t subtract it.'], [{ x: -360, y: -780 }, 'Twice as far should look half as big. Divide by z, don\'t subtract it.'], [{ x: 0.6, y: 0.4 }, 'x is divided now. Do the same for y, and then multiply both by ZOOM.']]),
      expect('The same corner further back, (1.8, 0.4, 5), should land closer to the middle, at (108, 24)', 'project', project, [{ x: 1.8, y: 0.4, z: 5 }], { x: 108, y: 24 }),
      expect('The bottom left corner (-0.2, -1.6, 3) should land at (-20, -160)', 'project', project, [{ x: -0.2, y: -1.6, z: 3 }], { x: -20, y: -160 }),
    ],
    3: () => {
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
    4: () => [
      expect('With the camera at (0, 0, 0), nothing changes', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 0, z: 0 } }], { x: 1, y: 2, z: 5 },
        [[{ x: -1, y: -2, z: -5 }, 'Everything is mirrored. Start with the point, and take away the camera.']]),
      expect('Camera moves 2 right, so the point moves 2 left', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 2, y: 0, z: 0 } }], { x: -1, y: 2, z: 5 },
        [[{ x: 3, y: 2, z: 5 }, 'The world moved the same way as the camera. It has to go the opposite way.'], [{ x: 1, y: 2, z: 5 }, 'The point did not move. Use camera.position.']]),
      expect('Camera moves up 1 and forward 3', 'worldToView', worldToView, [{ x: 1, y: 2, z: 5 }, { position: { x: 0, y: 1, z: 3 } }], { x: 1, y: 1, z: 2 },
        [[{ x: 1, y: 2, z: 2 }, 'x and z are right. Do the same for y.'], [{ x: 1, y: 1, z: 5 }, 'x and y are right. Do the same for z.'], [{ x: 1, y: 2, z: 5 }, 'x is right. Do the same for y and z.']]),
    ],
    5: () => {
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
    6: () => {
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
    7: () => {
      const up = { x: 0, y: 1, z: 0 };
      const s = Math.SQRT1_2;
      const formula = 'Start with 0.2 and add 0.8 times facing.';
      const slope = typeof brightness === 'function' ? brightness({ x: s, y: 0, z: -s }, { x: 0, y: 0, z: -1 }) : NaN;
      const flat = close(slope, 0) || close(slope, 0.2); // that slope only has z in common with the light
      const test = (label, normal, toLight, want, advice) => value(label, 'brightness', brightness, [normal, toLight], (g) => close(g, want), num(want), flat ? 'z is missing. If you called dot from chapter 5, it only uses x and y. Write out all three parts here.' : advice);
      return [
        test('Facing the light gives 1', up, up, 1, formula),
        test('A slope that scores 0.5 gives 0.6', up, { x: Math.sqrt(3) / 2, y: 0.5, z: 0 }, 0.6, typeof brightness === 'function' && close(brightness(up, { x: Math.sqrt(3) / 2, y: 0.5, z: 0 }), 0.5) ? 'That\'s facing, and it\'s right! Now make it a brightness: 0.2 + 0.8 * facing.' : 'Work out facing with the three multiplications. ' + formula),
        test('Facing away gives 0.2, never less', up, { x: 0, y: -1, z: 0 }, 0.2, typeof brightness === 'function' && brightness(up, { x: 0, y: -1, z: 0 }) < 0 ? 'The side that faces away is too dark. The sun never takes light away, so facing should not go below 0.' : 'A side that faces away still gets the 0.2 of the room light.'),
        test('x, y and z all count', { x: s, y: 0, z: -s }, { x: 0, y: 0, z: -1 }, 0.2 + 0.8 * s, 'Multiply x by x, y by y and z by z, and add the three.'),
      ];
    },
    8: () => {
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
    9: () => {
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
        crateTexture = data.texture;
        SMILEY = data.face;
        const checks = data.chapter in CHECKS && data.check ? CHECKS[data.chapter]() : [];
        self.postMessage({ type: 'checks', checks });
      } else {
        pullCorner(data.pull);
        const goal = data.compare && data.chapter >= 8 ? withTruth(() => { render({ ...data, was: null }); return pixels.slice(); }) : null;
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
