// The drawings where the third dimension is the point. Each one is FIGURES.name(element), like
// those in figures.js, but it is a Stage you can turn.

const EYE_VIEW = { yaw: 0, pitch: 0, dist: 6, at: [0, 0, 6] }; // stands exactly at (0, 0, 0)

function parts(el, more = '') {
  el.innerHTML = `<div></div><p class="readout"></p>${more}`;
  return [el.children[0], el.children[1]];
}

// ---------- 2. projection ----------

// Put the crate in the frame. Each handle only moves it in its own direction.
FIGURES.axes = (el) => {
  const [holder, note] = parts(el);
  const frame = [2, 1, 3];
  let fits = false, p = [0, 0, 2], seen = [...p];
  const color = [LOOK.x, LOOK.y, LOOK.z];
  const arm = (i, long, from = p) => from.map((v, k) => v + (k === i ? long : 0));
  const long = () => clamp(700 / holder.clientWidth, 1.3, 2); // longer arms on a small screen, so thumbs fit
  const world = (s) => {
    s.grid(-1.5, -4, 4, -1, 10);
    if (!fits) s.mark(frame, 0, 0.5);
    s.crate(seen, 0, LOOK.wood, 0.45);
  };
  const stage = new Stage(holder, {
    label: 'An eye, a crate with three handles, and an empty frame to put the crate in.',
    start: { yaw: -42, pitch: 26, dist: 14, at: [1.05, 0.85, 2.7], lens: 1.75 }, turn: [-80, 60], tilt: [4, 80],
    grips: ['Left and right', 'Up and down', 'Toward you and away'].map((label, i) => ({
      label, step: 40, get: () => [p[i]], at: ([v]) => { const q = arm(i, 0); q[i] = v + long(); return q; }, show: () => arm(i, long(), seen),
      set: ([v]) => { p[i] = clamp(Math.round(v), [-3, -1, 1][i], [3, 2, 9][i]); fit(); },
    })),
    tick(dt) {
      const before = seen.join();
      seen = seen.map((v, i) => glide(v, p[i], dt, 16));
      if (!fits && seen.join() === frame.join()) { stage.ping(frame); fits = true; fit(); }
      return seen.join() !== before;
    },
    draw(s) {
      world(s);
      // the way from the eye to the crate: first x, then y, then z
      const a = [seen[0], 0, 0], b = [seen[0], seen[1], 0];
      s.tape([0, 0, 0], a, LOOK.x); s.tape(a, b, LOOK.y); s.tape(b, seen, LOOK.z);
      color.forEach((c, i) => s.arrow(arm(i, 0.45, seen), arm(i, long(), seen), c, 5, { bias: 2 }));
      s.eyeball([0, 0, 0], -1.5);
      s.text([0, 0, 0], 'your eye, (0, 0, 0)', LOOK.ink, { dy: 32 });
    },
    inset(w) { this.photo([0, 0, 0], world, w, 'what you see'); },
  });
  const fit = () => {
    note.innerHTML = `The crate is at ${vec(...p)}. ` + (fits ? 'It fits. Now you can put it anywhere.' : p.filter((v, i) => v !== frame[i]).length > 1 ? '' : p[0] !== frame[0] ? 'Only x is off.' : p[1] !== frame[1] ? 'Only y is off.' : 'Only z is off.');
    stage.dirty = true;
  };
  fit();
};

// Find where the line to the treetop crosses the window. Three trees, then the drawing turns out to be a place.
FIGURES.projection = (el) => {
  const [holder, note] = parts(el);
  const trees = [[2, 4], [2, 8], [1, 4]]; // how high and how far each treetop is
  let level = 0, solved = false, free = false;
  let [x, y, z] = [0, ...trees[0]];
  let pin = 0.12, stairs = 0, blink = 0;
  const s0 = () => (stage.c ? stage.far([0, 0, 0]) : 9); // how far we are from standing at the eye
  let crates = null; // thrown ones: { way, z, turn, rgb }. way is where on the window they go through.
  const ask = Yours.ask('project', () => { stage.dirty = true; }), face = Art.onCrate(30);
  const ring = [0, 1, 2, 3, 4].map((i) => [Math.sin((i * 2 * Math.PI) / 5), Math.cos((i * 2 * Math.PI) / 5)]);
  const side = () => ({ yaw: -90, pitch: 0, dist: 60, at: [0, 0.45, z / 2 + 0.1], lens: 88 / (z + 2.8) });
  const poses = {
    side: { name: 'the side', ...side() },
    outside: { name: 'outside', yaw: -38, pitch: 17, dist: 9.4, at: [0.1, 0.2, 2.7], lens: 1.45 },
    eye: { name: 'the eye', ...EYE_VIEW, lens: 0.7 },
  };
  const stage = new Stage(holder, {
    label: 'An eye, a window one step in front of it, and a tree behind the window.',
    poses, start: poses.side, turn: [-170, 170], tilt: [-6, 80],
    grips: [
      { label: 'Where the line crosses the window', step: 1.5, get: () => [pin], at: ([h]) => [0, h, 1], hide: () => solved || free, set: ([h]) => { if (solved) return; pin = clamp(h, 0, 0.6); if (Math.abs(pin * z - y) < 0.16) hit(); } },
      { label: 'Tree', hide: () => !free || crates, get: () => [x, z], at: ([a, b]) => [a, -0.4, b], set: ([a, b]) => { x = clamp(a, -2, 2); z = clamp(b, 3.4, 9); poses.side = { name: 'the side', ...side() }; say(); } },
    ],
    tick(dt) {
      if (crates) return fly(dt);
      blink = free && s0() < 0.3 ? blink + dt : 0;
      if (blink) return true;
      const old = stairs; stairs = glide(stairs, solved ? z : 0, dt, 5); return stairs !== old;
    },
    draw(s) {
      if (crates) return drawThrown(s);
      const eye = [0, 0, 0], top = [x, y, z];
      const glass = (p) => [p[0] / p[2], p[1] / p[2], 1];
      s.grid(-1, -3, 3, -1, 10);
      // the tree: a five-sided cone on a trunk
      const low = y / 2 - 1, wide = 0.5 + y / 4;
      const leaf = [...ring.map(([a, b]) => [x + a * wide, low, z + b * wide]), top];
      const leaves = [0, 1, 2, 3, 4].map((i) => [i, 5, (i + 1) % 5]);
      const stem = ring.flatMap(([a, b]) => [[x + a * 0.2, -1, z + b * 0.2], [x + a * 0.2, low, z + b * 0.2]]);
      const bark = [0, 1, 2, 3, 4].map((i) => [i * 2, i * 2 + 1, ((i + 1) % 5) * 2 + 1, ((i + 1) % 5) * 2]);
      s.poly(ring.map(([a, b]) => [x + a * 0.8, -1, z + b * 0.8]), { fill: '#00000055', floor: true });
      s.solid(stem, bark, LOOK.bark);
      s.solid(leaf, leaves, LOOK.leaf);
      s.glass(eye, -1);
      s.eyeball(eye, -1);
      const away = clamp(s.far(eye) - 1, 0, 1); // labels for things we stand in would be in the way
      if (away) { s.text(eye, 'eye', LOOK.ink, { dy: 34 }); s.text([0, 0.6, 1], 'window', '#cfe0ff', { dy: -12 }); }
      if (away || !free) s.text(top, `${$n(y)} up`, LOOK.y, { dx: 12, dy: -6, align: 'left' });
      s.line([x, 0, z], top, LOOK.y, 4, { bias: 1.2 });
      s.tape(eye, [x, 0, z], LOOK.z);
      if (away) s.text([x * 0.62, 0, z * 0.62], `${$n(z, 1)} away`, LOOK.z, { dy: 24 });
      if (!free) {
        // a line from the eye, through your pin, as far as the tree
        const end = [0, pin * z, z];
        s.line(eye, end, LOOK.pink, 2.5, { parts: 8, bias: 0.3 });
        s.dot(end, 5, solved ? LOOK.pink : null, { ring: LOOK.pink, bias: 1.3 });
        s.dot([0, pin, 1], 6, LOOK.pink, { ring: '#fff', bias: 0.5 });
        for (let i = 1; i <= stairs + 0.01; i++) { // every step ahead climbs the same bit
          s.line([0, pin * (i - 1), i - 1], [0, pin * (i - 1), i], LOOK.z, 2, { bias: 1.4 });
          s.line([0, pin * (i - 1), i], [0, pin * i, i], LOOK.sun, 4, { bias: 1.4 });
        }
        if (solved) s.text([0, pin / 2, 1], $n(pin), LOOK.sun, { dx: 8, dy: 5, align: 'left' });
        return;
      }
      // the picture on the glass, the same faces and corners
      const flat = leaf.map(glass), paint = away || CALM ? 0.75 : 0.5 + 0.5 * Math.cos(blink * 1.6); // standing at the eye, it comes and goes over the tree
      for (const f of leaves) {
        const p = f.map((i) => leaf[i]);
        if (V.dot(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), p[0]) < 0) s.poly(f.map((i) => flat[i]), { fill: '#ff77ae', stroke: '#ffd0e4', width: 1, alpha: paint, bias: 0.05 });
      }
      leaf.forEach((p, i) => {
        s.line(eye, p, i === 5 ? LOOK.pink : '#d9c7f2', i === 5 ? 2.5 : 1, { parts: 12, alpha: i === 5 ? 1 : 0.45 });
        s.dot(p, i === 5 ? 5 : 3, LOOK.ink, { bias: 0.1 });
        s.dot(flat[i], i === 5 ? 5 : 3, LOOK.pink, { ring: '#fff', bias: 0.2 });
      });
      s.line([flat[5][0], 0, 1], flat[5], LOOK.y, 4, { bias: 0.2 });
    },
  });
  stage.looks.hidden = true; // first the puzzle
  const next = html(html(el, '<div class="controls"></div>'), '<button type="button" class="small" hidden></button>');

  // Crates that fly straight away from the eye. Their picture on the window is what the reader's project says.
  const colors = [LOOK.rose, LOOK.blue, LOOK.wood, LOOK.leaf];
  let stood = false; // at the eye
  let thrown = 0, seen = false; // seen: one made it all the way
  const fly = (dt) => {
    if (CALM || !crates.length) return false;
    for (const c of crates) { c.z += dt * 4; c.turn += dt * 1.5; if (c.z > 13 && !seen) { seen = true; say(); } }
    crates = crates.filter((c) => c.z < 15);
    return true;
  };
  const toss = (a, b) => {
    const one = (z) => ({ way: [clamp(a, -0.7, 0.7), clamp(b, -0.5, 0.5)], z, turn: 0.4 + z * 0.3, rgb: colors[thrown % 4] });
    crates = CALM ? [2, 4, 8].map(one) : [...crates, one(1.7)].slice(-6); // calm: three moments of the same flight
    seen ||= CALM;
    thrown++; say();
  };
  const drawThrown = (s) => {
    const eye = [0, 0, 0], size = 0.42;
    s.grid(-1, -5, 5, -1, 15);
    s.glass(eye, -1);
    s.eyeball(eye, -1);
    const list = crates.map((c) => {
      const [k, d] = [Math.cos(c.turn), Math.sin(c.turn)], mid = V.mul([...c.way, 1], c.z);
      return [...[...CRATE.points, ...face].map(([a, b, e]) => V.add(mid, [a * k + e * d, b, e * k - a * d], size)), mid];
    });
    const answers = ask(list.flat().map((p) => [xyzOf(p)])) || []; // every corner, every dot of the drawing, and the middle
    crates.forEach((c, i) => {
      const p = list[i], mid = p.at(-1), flat = answers.slice(i * p.length, (i + 1) * p.length).map((a) => a && [a.x / 300, a.y / 300, 1]);
      s.planks(p.slice(0, -1), c.rgb);
      s.line(eye, mid, LOOK.pink, 1.5, { parts: 14, alpha: 0.7 });
      if (flat.length < p.length) return;
      for (const [a, b] of CRATE.edges) if (flat[a] && flat[b]) s.line(flat[a], flat[b], css(c.rgb, 1.25), 1.4, { bias: 0.05 });
      if (c.z < 5) for (const q of flat.slice(8, -1)) if (q) s.dot(q, 1.1, '#fff8e6', { bias: 0.06 });
      if (flat.at(-1)) s.dot(flat.at(-1), 3.5, LOOK.pink, { ring: '#fff', bias: 0.4 });
    });
  };
  Yours.game(el, () => {
    stage.looks.hidden = false;
    crates = []; free = true;
    next.hidden = false; next.textContent = 'Throw a crate';
    next.onclick = () => toss(Math.sin(thrown * 2.4 + 0.6) * 0.5, Math.cos(thrown * 1.7) * 0.32);
    poses.side = { name: 'the side', yaw: -90, pitch: 0, dist: 60, at: [0, 0.2, 6.5], lens: 6.6 };
    poses.outside = { ...poses.outside, at: [0.25, 0.35, 3.1], dist: 9 };
    stage.tap = (x, y) => { const p = stage.onPlane(x, y, 2, 1); if (p) toss(p[0], p[1]); };
    stage.go(poses.outside, 1.2);
    say();
    setTimeout(() => toss(0.3, 0.15), CALM ? 0 : 900);
  });
  const book = notebook(el, ['Treetop', 'Height on the window, in steps'], 'project');
  const row = (a, b) => [`<b class="y">${a}</b> up, <b class="z">${b}</b> away`, `<b class="sun">${$n(a / b)}</b>`];
  const hit = () => {
    pin = y / z; solved = true;
    book.row(row(y, z), { call: [{ x: 0, y, z }], want: { y: (y / z) * 300 } });
    stage.ping([0, y, z]);
    next.hidden = level === 2;
    next.textContent = level < 2 ? 'Next tree' : 'Look at it in 3D';
    if (level === 2) book.ask('<b class="y">y</b> up, <b class="z">z</b> away', '<b class="y">y</b> / <b class="z">z</b>', () => { next.hidden = false; });
    say();
  };
  next.onclick = () => {
    if (free) { const there = s0() < 0.3; stage.go(there ? poses.outside : poses.eye, 2.2); next.textContent = there ? 'Stand at the eye' : 'Step back out'; stood ||= !there; setTimeout(say, there || CALM ? 0 : 2300); return; }
    next.hidden = true; solved = false; stairs = 0;
    if (level < 2) { [y, z] = trees[++level]; pin = level === 1 ? 0.5 : 0.05; poses.side = { name: 'the side', ...side() }; stage.go(poses.side, 0.9); }
    else { free = true; stage.looks.hidden = false; [y, z] = trees[0]; stage.go(poses.outside, 2.2); next.hidden = false; next.textContent = 'Stand at the eye'; }
    say();
  };
  const say = () => {
    note.innerHTML = crates ? (seen ? 'Watch the pink dot: it stays put. Everything on one line from your eye lands on the same spot, and only shrinks.' : 'Tap the window, or press the button.')
      : free && stood && s0() < 0.3 ? 'Your picture covers the tree <em>exactly</em>. From here, nobody can tell them apart.'
      : free ? `On the window: <b class="y">2</b> / <b class="z">${$n(z, 1)}</b> = <b class="pink">${$n(2 / z)}</b> up, <b class="x">${$n(x, 1)}</b> / <b class="z">${$n(z, 1)}</b> = <b class="pink">${$n(x / z)}</b> across`
      : solved ? `${z} equal steps ahead, and each one climbs <b class="sun">${$n(pin)}</b>. The window is at the first step.`
        : '';
    stage.dirty = true;
  };
  say();
};

// ---------- 3. local and world ----------

// A merry-go-round. Whatever stands on it goes along, and it only turns around its own middle.
FIGURES.spin = (el) => {
  const [holder, note] = parts(el, '<div class="controls"><button type="button" class="small">Move it 5 ahead</button><button type="button" class="small">Start over</button></div>');
  const [move, again] = el.querySelectorAll('.controls button');
  const GOAL = [0, 0, 5], TILT = Math.PI / 4, R = 6.6, EDGE = -2.45;
  let turn, at, angle, moved, slide, first, fits = false;
  const wrote = new Set();
  const reset = () => { turn = 0; at = [0, 0, 0]; angle = 0; moved = false; slide = 1; first = null; fits = false; };
  reset();
  const rotate = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  const now = () => (first === 'spin' && moved ? [0, 0, 5 * smooth(slide)] : at.map((v, i) => v - (1 - smooth(slide)) * GOAL[i]));
  const disc = Array.from({ length: 49 }, (_, i) => (i * Math.PI) / 24);
  const stage = new Stage(holder, {
    label: 'A merry-go-round seen from above, with a crate on it and an empty frame at its edge.',
    start: { yaw: -16, pitch: 48, dist: 22, at: [0, -0.6, 0.2], lens: 1.42 }, tilt: [12, 88],
    grips: [{ label: 'Turn the merry-go-round', step: 26, get: () => [turn + EDGE], at: ([a]) => [Math.sin(a) * R, -0.7, Math.cos(a) * R], set: ([a]) => spin(clamp(a - EDGE - turn, -0.35, 0.35)) }],
    tick(dt) {
      if (slide >= 1) return false;
      slide = Math.min(1, slide + dt / (CALM ? 0.001 : 0.9));
      if (slide === 1) check();
      return true;
    },
    draw(s) {
      const rim = (a, r = R, y = -0.7) => [Math.sin(a) * r, y, Math.cos(a) * r];
      for (let i = 0; i < 48; i++) {
        s.poly([rim(disc[i] + turn), rim(disc[i + 1] + turn), rim(0, 0)], { fill: Math.floor(i / 6) % 2 ? '#4b3d70' : '#3a2f59', stroke: Math.floor(i / 6) % 2 ? '#4b3d70' : '#3a2f59', width: 1, floor: true });
      }
      const edge = disc.map((a) => rim(a));
      for (let i = 0; i < 48; i++) s.line(edge[i], edge[i + 1], '#8f7cc4', 4, { floor: true });
      s.line([0, -0.7, 0], [0, -0.7, 5], LOOK.z, 3, { dash: [8, 7], floor: true });
      s.dot([0, -0.7, 0], 5, LOOK.ink, { floor: true });
      if (!fits) s.mark(GOAL, TILT, 0.72);
      if (first === 'spin' && moved) s.poly(CRATE.faces[4].map((i) => rotate([CRATE.points[i][0] * 0.7, -0.68, CRATE.points[i][2] * 0.7], angle)), { stroke: css(LOOK.wood), dash: [5, 5], width: 2, bias: 0.1 });
      s.floorY = -0.7;
      s.crate(now(), angle, LOOK.wood, 0.7);
      s.text([0, -0.7, 0], '(0, 0, 0)', LOOK.dim, { dy: 28 });
    },
  });
  // Turning takes along whatever is on the disc, except that a crate you spun first keeps its order: spin, then move.
  const spin = (by) => {
    turn += by; angle += by;
    if (first === null && Math.abs(turn) > 0.12) first = 'spin';
    if (first === 'move') at = rotate(at, by);
    else if (!fits && Math.abs(Math.sin(2 * (angle - TILT))) < 0.36 && Math.cos(4 * (angle - TILT)) > 0) { const snap = TILT + Math.round((angle - TILT) / (Math.PI / 2)) * (Math.PI / 2) - angle; angle += snap; turn += snap; }
    if (first === 'move' && Math.hypot(at[0], at[2] - 5) > 1.2 && !wrote.has('move')) jot('move', 'Move, then spin', 'It flies around the middle');
    say();
  };
  const check = () => {
    if (first === 'spin' && Math.cos(4 * (angle - TILT)) > 0.98) {
      fits = true;
      stage.ping(GOAL);
      if (!wrote.has('spin')) jot('spin', 'Spin, then move', 'It fits, and it turns on the spot');
    }
    say();
  };
  move.onclick = () => { first ||= 'move'; moved = true; slide = 0; at = first === 'spin' ? [...GOAL] : V.add(at, GOAL); say(); };
  again.onclick = () => { reset(); say(); };
  // The same two orders, for a corner of a crate at (0, 0, 5): which one does the reader's function follow?
  const book = notebook(el, ['What you did', 'What the crate did'], 'localToWorld');
  const jot = (order, ...words) => {
    const p = [1, 1, -1], angle = 0.8, end = order === 'spin' ? V.add(rotate(p, angle), GOAL) : rotate(V.add(p, GOAL), angle);
    wrote.add(order);
    book.row(words, { call: [xyzOf(p), { position: xyzOf(GOAL), angle }], want: xyzOf(end), tell: (ok) => (ok ? `<b class="${order === 'spin' ? 'ok' : 'no'}">does this</b>` : '') });
    if (wrote.size === 2) book.compare();
  };
  const say = () => {
    move.disabled = moved;
    again.disabled = !first;
    note.innerHTML = fits ? 'It fits. Turn the disc some more: the crate stays in its place.'
      : first === 'move' && wrote.has('move') ? 'Now it swings around the middle. Start over, and try another order.'
      : first === 'move' && slide === 1 ? 'Right place, wrong tilt. Can you fix it by turning the disc?'
        : first === 'spin' && moved && slide === 1 ? 'Right place, wrong tilt. Keep turning the disc.'
          : first === 'spin' ? 'It turns on the spot. Give it the same tilt as the frame.' : '';
    if (first === 'spin' && moved && slide === 1 && !fits && Math.cos(4 * (angle - TILT)) > 0.98) return check();
    stage.dirty = true;
  };
  say();
};

// One list of 8 corners, stamped as often as you like. Bend the list, and every crate bends.
FIGURES.spaces = (el) => {
  const [holder, note] = parts(el, '<div class="controls"><button type="button" class="small">Stamp another crate</button></div>');
  const spots = [[-3, 6, 0.5, LOOK.rose], [0, 8.5, 0, LOOK.wood], [3, 6, 1.1, LOOK.blue], [-5.4, 9.5, 0.9, LOOK.leaf], [5.2, 9.8, 0.2, LOOK.sand], [-2.7, 12.4, 0.3, LOOK.blue], [2.6, 12.6, 0.7, LOOK.rose], [-7.2, 13.4, 1.2, LOOK.wood], [7, 14, 0.5, LOOK.leaf]];
  let count = 1, pop = 0;
  let built = null, clock = 0; // the reader's own crates: { x, y, z, turn, rgb, fall }
  const ask = Yours.ask('localToWorld', () => { stage.dirty = true; }), face = Art.onCrate(30);
  const corners = CRATE.points.map((p) => [...p]), top = corners[6];
  const stage = new Stage(holder, {
    label: 'One crate at the middle of the world, and copies of it further back.',
    start: { yaw: -12, pitch: 27, dist: 17, at: [0.5, 0.2, 4.1], lens: 1.5 }, aspect: 0.68, turn: [-70, 70], tilt: [8, 85],
    grips: [{ label: 'One corner of the list', get: () => [top[0], top[1]], at: ([a, b]) => [a, b, top[2]], set: ([a, b]) => { top[0] = clamp(Math.round(a * 10) / 10, 0.2, 2.2); top[1] = clamp(Math.round(b * 10) / 10, 0.2, 2.6); say(); } }],
    tick(dt) {
      if (built) return drop(dt);
      const old = pop; pop = glide(pop, 1, dt, 6); return pop !== old;
    },
    draw(s) {
      s.grid(-1, -8, 8, -2, 15);
      if (built) drawBuilt(s);
      else spots.slice(0, count).forEach(([x, z, angle, rgb], i) => {
        const fly = i === count - 1 ? pop : 1;
        const place = [x * fly, Math.sin(fly * Math.PI) * 1.6, z * fly];
        const p = s.crate(place, angle * fly, rgb, 1, corners);
        s.line(top, p[6], LOOK.pink, 1.5, { parts: 14, alpha: 0.6 });
        s.dot(p[6], 5, LOOK.pink, { ring: '#fff', bias: 0.4 });
        if (i < 3 && fly === 1) s.text(p[6], `(${p[6].map((v) => $n(v, 1)).join(', ')})`, LOOK.ink, { dy: -14 });
      });
      for (const [a, b] of CRATE.edges) s.line(corners[a], corners[b], LOOK.ink, 2);
      corners.forEach((p, i) => s.dot(p, i === 6 ? 6 : 4, i === 6 ? LOOK.pink : LOOK.ink, { ring: i === 6 ? '#fff' : null, bias: 0.1 }));
      s.dot([0, 0, 0], 4, LOOK.dim);
      s.text(top, `(${top.map((v) => $n(v, 1)).join(', ')})`, LOOK.pink, { dx: 14, dy: 26, align: 'left' });
      s.text([0, -1, -1], 'the list', LOOK.ink, { dy: 26 });
    },
  });
  const button = el.querySelector('.controls button');
  // Every crate is the list plus one object, and the reader's localToWorld puts the two together.
  const drawBuilt = (s) => {
    const list = [...corners, ...face];
    const answers = ask(built.flatMap((b) => {
      const object = { position: { x: b.x, y: b.y + b.fall, z: b.z }, angle: clock * b.turn };
      return list.map((p) => [xyzOf(p), object]);
    })) || [];
    built.forEach((b, i) => {
      const p = answers.slice(i * list.length, (i + 1) * list.length).map(listOf);
      if (p.length === list.length && p.every(Boolean)) s.planks(p, b.rgb);
    });
  };
  const drop = (dt) => {
    if (CALM) return false;
    clock += dt;
    for (const b of built) if (b.fall > 0) { b.speed += dt * 30; b.fall = Math.max(0, b.fall - b.speed * dt); }
    return built.length > 0;
  };
  const colors = [LOOK.rose, LOOK.blue, LOOK.wood, LOOK.leaf, LOOK.sand];
  const put = (x, z) => {
    if (built.length >= 24) return;
    const under = built.filter((b) => b.x === x && b.z === z).length;
    built.push({ x, z, y: under * 2, fall: CALM ? 0 : 5, speed: 0, turn: under % 2 ? -0.5 : 0.5, rgb: colors[built.length % 5] });
    say();
  };
  Yours.game(el, () => {
    const spots = [[-3, 7], [0, 7], [3, 7], [-3, 7], [0, 10], [3, 10], [0, 7], [-3, 10]];
    built = [];
    button.disabled = false; button.textContent = 'Drop a crate';
    button.onclick = () => put(...spots[built.length % spots.length]);
    html(button.parentNode, '<button type="button" class="small">Wipe</button>').onclick = () => { built = []; say(); };
    // Tap a crate to put one on top, or the floor to start a new pile.
    stage.tap = (x, y) => {
      const near = (b) => { const at = [b.x, b.y, b.z], q = stage.screen(stage.cam(at)); return Math.hypot(q[0] - x, q[1] - y) < stage.scale(at) * 1.1 ? stage.far(at) : Infinity; };
      const hit = [...built].sort((a, b) => near(a) - near(b))[0], floor = stage.onPlane(x, y, 1, -1), snap = (v) => Math.round(v / 3) * 3;
      if (hit && near(hit) < Infinity) put(hit.x, hit.z);
      else if (floor) put(clamp(snap(floor[0]), -9, 9), clamp(snap(floor[2] - 1) + 1, 4, 16));
    };
    stage.go({ yaw: -10, pitch: 20, dist: 21, at: [0.3, 1.5, 5], lens: 1.35 }, 1.2);
    [[-3, 7], [3, 7], [3, 7]].forEach(([x, z], i) => setTimeout(() => put(x, z), CALM ? 0 : 700 + i * 350));
    say();
  });
  button.onclick = () => { count++; pop = CALM ? 1 : 0; button.disabled = count === spots.length; say(); };
  const say = () => {
    note.innerHTML = built ? `Tap the floor to drop a crate, or a crate to put one on top. <b>${built.length}</b> on stage, still <b>8 corners</b> stored. Pull the pink one!`
      : `Stored: <b>8 corners</b>. On stage: <b>${count} crate${count > 1 ? 's' : ''}</b>, each with a position and an angle.`;
    stage.dirty = true;
  };
  say();
};

// ---------- 4. view ----------

// Drive the camera until the crate is where the note asks for it. Then look through the camera while something
// moves, and say what it was. You are always wrong: the photo is the same both ways.
FIGURES.cameraLie = (el) => {
  const [holder, note] = parts(el, `<div class="controls" hidden><button type="button" class="small play">Look through the camera</button></div>
    <div class="controls bet" role="group" aria-label="What moved?" hidden><button type="button" class="small">The camera</button><button type="button" class="small">The whole world</button></div>
    <div class="controls hold" role="group" aria-label="What stands still" hidden><span>Hold still</span>
    <button type="button" class="small" aria-pressed="true">the world</button><button type="button" class="small" aria-pressed="false">the camera</button></div>`);
  const cam = [0, 0, 0];
  const crates = [[[2, -0.4, 5], LOOK.rose, 0.5], [[-1.6, -0.4, 6.4], LOOK.blue, -0.3]];
  const wants = [[1, '1 to your right'], [-1, '1 to your left']];
  let level = 0;
  const far = crates[0][0];
  // Once the reader's worldToView works, it takes the photo, and there are shots to match.
  const shots = [[1.5, 1], [-2, 0.5], [3, 2], [0, 2.5], [-1, -1], [2.5, -0.5]];
  let shot = -1, flash = 0;
  const ask = Yours.ask('worldToView', () => { stage.dirty = true; }), face = Art.onCrate(30);
  const bodies = crates.map(([at, , angle]) => [...CRATE.points, ...face].map(([x, y, z]) => V.add(at, [x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle)], 0.6)));
  const lines = [...Array.from({ length: 19 }, (_, i) => [[i - 9, -1, -5], [i - 9, -1, 14]]), ...Array.from({ length: 20 }, (_, i) => [[-9, -1, i - 5], [9, -1, i - 5]])];
  const theirPhoto = (s) => { // everything measured from the camera, so the eye stays at (0, 0, 0)
    const camera = { position: xyzOf(cam) }, all = [...lines, ...bodies];
    const seen = (ask(all.flat().map((p) => [xyzOf(p), camera])) || []).map(listOf);
    if (seen.length && seen.every(Boolean)) {
      lines.forEach((_, i) => s.line(seen[i * 2], seen[i * 2 + 1], LOOK.faint, 1, { floor: true }));
      bodies.forEach((p, i) => { const from = lines.length * 2 + i * p.length; s.planks(seen.slice(from, from + p.length), crates[i][1]); });
    }
    const [x, z] = shots[shot % shots.length];
    for (const [at, , angle] of crates) s.mark(V.sub(at, [x, 0, z]), angle, 0.6);
  };
  // The bet. drive: the camera on its way, { from, to, t, then }. After the bet, told is what they said, and seen what they have watched.
  let betting = false, inside = false, drive = null, told = '';
  const seen = new Set();
  const [peek, bet, hold] = el.querySelectorAll('.controls');
  const steer = (to, then) => { drive = { from: cam[0], to, t: 0, then }; };
  const world = (s) => {
    s.grid(-1, -9, 9, -5, 14);
    for (const [at, color, angle] of crates) s.crate(at, angle, color, 0.6);
  };
  const goal = (i) => (shot < 0 ? undefined : shots[shot % shots.length][i]);
  const whole = (v, to) => (to !== undefined && Math.abs(v - to) < 0.3 ? to : Math.abs(v - Math.round(v)) < 0.22 ? Math.round(v) : v);
  const OUTSIDE = { yaw: -24, pitch: 38, dist: 12, at: [1, 0.2, 2.8], lens: 1.22 };
  const stage = new Stage(holder, {
    label: 'A camera and two crates on a floor, with the photo the camera takes.',
    start: OUTSIDE, tilt: [5, 88], aspect: 0.7,
    grips: [{ label: 'Camera', get step() { return holder.clientWidth / 23; }, hide: () => betting || drive, get: () => [cam[0], cam[2]], at: ([x, z]) => [x, 0, z], set: ([x, z]) => { cam[0] = whole(clamp(x, -2.5, 3.5), goal(0)); cam[2] = whole(clamp(z, -1, 2.5), goal(1)); stage.origin = [...cam]; look(); } }],
    draw(s) {
      world(s);
      inside = s.far(cam) < 0.8;
      if (inside) return;
      // how far the crate is from the camera, first across and then ahead
      const bend = [far[0], -1, cam[2]], from = [cam[0], -1, cam[2]], to = [far[0], -1, far[2]];
      s.tape(from, bend, LOOK.x);
      s.tape(bend, to, LOOK.z);
      s.line(from, [...cam], LOOK.dim, 2);
      s.dot([0, -1, 0], 4, LOOK.dim); s.text([0, -1, 0], '(0, 0, 0)', LOOK.dim, { dy: 40, dx: -10 });
      if (cam[0] !== far[0]) s.text(V.mix(from, bend, 0.5), $n(far[0] - cam[0], 1), LOOK.x, { dy: 22 });
      s.text(V.mix(bend, to, 0.45), $n(far[2] - cam[2], 1), LOOK.z, { dx: 26 });
      s.camera(cam);
    },
    tick(dt) {
      if (drive) {
        const d = drive;
        d.t = CALM ? 1 : Math.min(1, d.t + dt / 2.2);
        cam[0] = mix(d.from, d.to, smooth(d.t)); cam[1] = 0; stage.origin = [...cam];
        if (d.t === 1) { drive = null; d.then?.(); }
        return true;
      }
      if (!flash) return false;
      flash = glide(flash, 0, dt, 4);
      return true;
    },
    inset(w) {
      if (inside) return; // the whole drawing is the photo now
      if (shot < 0) return this.photo(cam, world, w, 'the photo');
      this.photo([0, 0, 0], theirPhoto, w, 'your photo', 0.42);
      const pw = Math.min(252, w * 0.42);
      this.g.fillStyle = `rgba(255,255,255,${flash})`; this.g.fillRect(w - pw - 10, 10, pw, pw * 0.75);
    },
  });
  Yours.game(el, () => {
    shot = 0; level = wants.length;
    peek.hidden = bet.hidden = true; hold.hidden = betting = false; drive = null;
    stage.go({ yaw: -8, pitch: 48, dist: 14.5, at: [2.1, 0.6, 3.6], lens: 1.15 }, 1);
    look();
  });
  const book = notebook(el, ['The crate', 'The camera', 'Seen from the camera'], 'worldToView');
  // What is wrong with the photo, in the words of the photographer.
  const off = () => {
    const [x, z] = [goal(0) - cam[0], goal(1) - cam[2]];
    const words = [Math.abs(x) > 0.02 && `too far ${x > 0 ? 'left' : 'right'}`, Math.abs(z) > 0.02 && `too ${z > 0 ? 'far away' : 'close'}`].filter(Boolean);
    return words.length ? `<br>You're ${words.join(' and ')}.` : '';
  };
  const goalWords = el.parentNode.querySelector('figcaption span');
  const look = () => {
    const x = far[0] - cam[0];
    if (level < wants.length && Math.abs(x - wants[level][0]) < 0.01) {
      book.row([`at <b class="x">${$n(far[0])}</b>`, `at <b class="x">${$n(cam[0])}</b>`, `<b class="x">${$n(x)}</b>`], { call: [xyzOf(far), { position: xyzOf(cam) }], want: { x } });
      stage.ping(far);
      if (++level === wants.length) { book.ask(['at <b class="x">a</b>', 'at <b class="x">b</b>'], '<b class="x">a \u2212 b</b>', () => { peek.hidden = shot >= 0; }); }
    }
    if (shot >= 0 && Math.hypot(cam[0] - goal(0), cam[2] - goal(1)) < 0.02) { stage.ping([...cam]); shot++; flash = CALM ? 0 : 1; }
    if (level < wants.length) goalWords.textContent = wants[level][1]; else goalWords.parentNode.textContent = 'What moves: the camera, or the world?';
    note.innerHTML = shot >= 0 ? `Drive until the crates fill the yellow frames. Photos taken: <b>${shot}</b>.${off()}`
      : level < wants.length ? ''
      : told || (betting ? (bet.hidden ? 'Watch the crates.' : 'What just moved?') : '');
    stage.dirty = true;
  };
  peek.firstChild.onclick = () => {
    betting = peek.hidden = true;
    stage.go({ ...EYE_VIEW, at: [0, 0, 0], dist: 0.05, lens: 300 / 360, ride: 1 }, 1.6);
    cam[2] = 0;
    stage.box.scrollIntoView({ block: 'center', behavior: CALM ? 'auto' : 'smooth' });
    steer(0, () => steer(2, () => { bet.hidden = false; reveal(bet); look(); }));
    look();
  };
  const buttons = [...hold.querySelectorAll('button')];
  // The same move again, with the world (0) or the camera (1) standing still.
  const replay = (still, words) => {
    buttons.forEach((o, i) => o.setAttribute('aria-pressed', i === still));
    seen.add(still); told = words; betting = true;
    stage.go({ ...(inside ? OUTSIDE : stage.pose), ride: still }, 1.6);
    steer(0, () => steer(2, () => { betting = false; hold.hidden = false; told = seen.size === 2 ? 'Two stories, one photo. It can\'t tell you which one is true.' : `${words} Now try the other one.`; look(); reveal(hold); }));
    look();
  };
  [...bet.children].forEach((b, i) => {
    b.onclick = () => { bet.hidden = true; replay(i ? 0 : 1, i ? 'You can\'t tell from in there! This time <b>the camera</b> moved. The world stood still.' : 'You can\'t tell from in there! This time <b>the whole world</b> moved. The camera stood still.'); };
  });
  buttons.forEach((b, i) => {
    b.onclick = () => {
      if (shot < 0) return replay(i, i ? 'The camera stands still. Watch the photo.' : 'The world stands still. Watch the photo.');
      buttons.forEach((o) => o.setAttribute('aria-pressed', o === b));
      stage.go({ ...stage.pose, ride: i }, 0.8, look);
    };
  });
  look();
};

// ---------- 5. sides of a line ----------

// green ahead, red behind, yellow for exactly 0
const scoreRgb = (v) => (v > 0 ? [52, Math.min(180, 112 + v * 2.2), 84] : v < 0 ? [Math.min(205, 132 - v * 2.2), 56, 74] : [240, 190, 84]);

// The dot product as a landscape. Every square you visit rises to its score.
FIGURES.field = (el) => {
  const NX = 7, NY = 4, S = 0.4, K = 0.035, BASE = -1.5;
  const [holder] = parts(el);
  el.querySelector('.readout').remove();
  let b = [2, 4], p = [5, -1], waited = 0;
  const cells = [];
  for (let y = -NY; y <= NY; y++) for (let x = -NX; x <= NX; x++) cells.push({ x, y, up: BASE, wait: Infinity }); // wait: seconds until it rises
  const zeros = new Set();
  let found = 0; // 1: all three zeros, 2: b was dragged after that
  const right = ([x, y]) => b[0] * x + b[1] * y;
  const level = (v) => clamp(v * K, BASE + 0.08, 2.2);
  const where = ([x, y], h = level(right([x, y]))) => [x * S, h, y * S];
  const score = (c) => mine.values && mine.asked === b.join() ? Number(mine.values[cells.indexOf(c)]) || 0 : right([c.x, c.y]);
  const grip = (label, get, set, reach) => ({ label, step: 24, get, at: (q) => where(q), set: (q) => set(q.map((v, i) => clamp(Math.round(v), -reach[i], reach[i]))) });

  const stage = new Stage(holder, {
    label: 'You stand at a and look toward b. Every square you visit rises to its score.',
    start: { yaw: 0, pitch: 88, dist: 12, at: [0, 0, 0], lens: 2.75 }, arrive: { yaw: -16, pitch: 44, dist: 12, at: [0, -0.35, 0], lens: 2.5 },
    tilt: [15, 88], aspect: 0.6,
    grips: [grip('Point p', () => p, (q) => setP(q), [NX, NY]), grip('Point b', () => b, (q) => setB(q), [5, NY])],
    tick(dt) {
      let moving = false;
      for (const c of cells) {
        if (c.wait === Infinity) continue;
        c.wait -= dt;
        if (c.wait > 0) { moving = true; continue; }
        const to = level(score(c));
        if (c.up !== to) { c.up = glide(c.up, to, dt, 9); moving = true; }
      }
      waited += dt;
      return moving;
    },
    draw(s) {
      const eye = s.c.eye, r = S * 0.47;
      s.put([0, 0, 0], (g) => {
        const quad = (pts, color) => { s.path(g, s.clip(pts), true); g.fillStyle = color; g.fill(); };
        for (const c of [...cells].sort((m, n) => s.far(where([n.x, n.y], 0)) - s.far(where([m.x, m.y], 0)))) {
          const [x, , z] = where([c.x, c.y], 0), h = c.up, out = c.wait <= 0;
          const v = score(c), rgb = out ? scoreRgb(v) : [64, 53, 96];
          const [x0, x1, z0, z1] = [x - r, x + r, z - r, z + r];
          if (out) {
            if (eye[2] < z0) quad([[x0, BASE, z0], [x0, h, z0], [x1, h, z0], [x1, BASE, z0]], css(rgb, 0.66));
            if (eye[2] > z1) quad([[x0, BASE, z1], [x0, h, z1], [x1, h, z1], [x1, BASE, z1]], css(rgb, 0.66));
            if (eye[0] < x0) quad([[x0, BASE, z0], [x0, h, z0], [x0, h, z1], [x0, BASE, z1]], css(rgb, 0.5));
            if (eye[0] > x1) quad([[x1, BASE, z0], [x1, h, z0], [x1, h, z1], [x1, BASE, z1]], css(rgb, 0.5));
          }
          quad([[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]], css(rgb, out ? 1 : 0.8));
          if (out && Math.abs(level(v) - h) < 0.2) {
            const q = s.cam([x, h, z]), [sx, sy] = s.screen(q), size = clamp(s.scale([x, h, z]) * S * 0.42, 8, 16);
            g.font = `700 ${size}px 'Atkinson Hyperlegible Next', system-ui`; g.textAlign = 'center'; g.fillStyle = v ? '#ffffffd8' : '#2a2140';
            g.fillText($n(v, 0), sx, sy + size * 0.35);
          }
        }
      });
      const top = { bias: 50 }, a = where([0, 0]);
      // The place where the score is 0 runs straight to your left and right.
      if (found) { const n = Math.hypot(...b); s.line(where([(-b[1] / n) * 5, (b[0] / n) * 5]), where([(b[1] / n) * 5, (-b[0] / n) * 5]), LOOK.sun, 3, top); }
      s.arrow(a, where(b), LOOK.ink, 4, top); s.arrow(a, where(p), LOOK.pink, 4, top);
      s.dot(a, 6, LOOK.ink, top); s.dot(where(b), 8, LOOK.ink, top); s.dot(where(p), 8, LOOK.pink, { ...top, ring: '#fff' });
      s.text(a, 'a', LOOK.ink, { dx: -14, dy: 16 }); s.text(where(b), 'b', LOOK.ink, { dy: -14 }); s.text(where(p), 'p', LOOK.pink, { dx: 16, dy: 18 });
    },
  });
  const mine = askYours(el, 'dot', () => { if (mine.values) showAll(0.03); stage.dirty = true; });
  const bars = tug(el, 45);
  const note = html(el, '<p class="readout"></p>');
  const showAll = (pace) => { for (const c of cells) if (c.wait === Infinity) c.wait = Math.hypot(c.x, c.y) * pace; };
  const visit = (q) => { const c = cells[(q[1] + NY) * (2 * NX + 1) + q[0] + NX]; if (c.wait === Infinity) c.wait = 0; };
  const show = () => {
    const v = right(p);
    visit(p);
    if (v === 0 && (p[0] || p[1])) zeros.add(p.join());
    if (zeros.size >= 3 && !found) { found = 1; showAll(0.09); } // here is the whole hill
    note.innerHTML = found === 2 ? 'Wherever you look, it goes up in front of you and down behind you.'
      : found ? 'All the zeros lie on one line, straight to your left and right. Now drag <b>b</b>.' : `Squares with a 0: <b>${zeros.size} of 3</b>`;
    bars(b, p, v > 0 ? 'ahead' : v < 0 ? 'behind' : 'exactly to the side');
    stage.dirty = true;
  };
  const setP = (q) => {
    const n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])); // also the squares a quick sweep jumped over
    for (let i = 1; i < n; i++) visit([Math.round(mix(p[0], q[0], i / n)), Math.round(mix(p[1], q[1], i / n))]);
    p = q; show();
  };
  const ask = () => mine.ask(cells.map((c) => [{ x: b[0], y: b[1] }, { x: c.x, y: c.y }]), b.join());
  const setB = (q) => { if ((q[0] || q[1]) && q.join() !== b.join()) { b = q; if (found) found = 2; else zeros.clear(); ask(); show(); } };
  ask(); show();
};

// ---------- 7. shading ----------

// A direction as two angles, so one drag of a grip can bend it: [sideways, up].
const bent = ([a, b]) => [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)];
const glow = (n, to, room = 0.2) => room + (1 - room) * Math.max(0, V.dot(n, to));

// One tile with a nail through it. Tilt it to catch the light.
FIGURES.tilt = (el) => {
  const [holder, note] = parts(el);
  const light = V.unit([1, 1.4, -1]); // the same light as in the viewer
  const best = [Math.atan2(light[0], -light[2]), Math.asin(light[1])];
  let aim = [-0.6, 0.05];
  const stage = new Stage(holder, {
    label: 'A tile with a nail sticking out of it, and the sun.',
    start: { yaw: 12, pitch: 8, dist: 9, at: [0.15, 0.38, 0], lens: 2.7 }, aspect: 0.5, tilt: [-60, 80],
    grips: [{ label: 'Normal', step: 30, get: () => aim, at: (p) => V.add([0, 0, 0], bent(p), 1.15), set: ([a, b]) => { aim = [a, clamp(b, -1.5, 1.5)]; if (V.dot(bent(aim), light) > 0.996) aim = [...best]; say(); } }],
    draw(s) {
      const n = bent(aim), u = V.unit(V.cross([0.2, 1, 0.1], n)), v = V.cross(n, u);
      const corner = (i, deep) => { const t = (-i / 3) * 6.2832 + 0.5; return V.add(V.add(V.add([0, 0, 0], u, 1.15 * Math.cos(t)), v, 1.15 * Math.sin(t)), n, deep); };
      const p = [0, 1, 2].flatMap((i) => [corner(i, 0), corner(i, -0.14)]);
      s.solid(p, [[0, 2, 4], [5, 3, 1], [1, 3, 2, 0], [3, 5, 4, 2], [5, 1, 0, 4]].map((f) => turnOut(p, f, V.mul(n, -0.07))), LOOK.sand, { light: (m) => (V.dot(m, n) > 0.9 ? glow(m, light) : 0.09) }); // its back and sides don't count
      s.line([0, 0, 0], V.add([0, 0, 0], light, 1.9), LOOK.pink, 2, { dash: [6, 6], bias: 0.2 });
      s.arrow([0, 0, 0], V.add([0, 0, 0], light, 0.95), LOOK.pink, 4, { bias: 0.25 });
      s.arrow([0, 0, 0], V.add([0, 0, 0], n, 1.15), LOOK.sun, 5.5, { bias: 0.3 });
      s.sun(V.add([0, 0, 0], light, 1.95));
      s.text(V.add([0, 0, 0], n, 1.15), 'normal', LOOK.sun, { dx: n[0] < 0 ? -26 : 26, dy: 5, align: n[0] < 0 ? 'right' : 'left' });
      s.text(V.add([0, 0, 0], light, 1.95), 'toLight', LOOK.pink, { dx: 26, dy: 5, align: 'left' });
    },
  });
  const bars = tug(el, 1.25);
  const say = () => {
    const n = bent(aim), f = V.dot(n, light);
    note.innerHTML = `The tile: <span class="patch" style="background:${css(LOOK.sand, glow(n, light))}"></span>${f < -0.05 ? ` The light is behind it, and it can't get darker than this.${V.dot(n, stage.c?.eye || [0, 0, -1]) < 0 ? ' We see its back.' : ''}` : f > 0.997 ? ' As bright as it gets!' : ''}`;
    bars(n, light, f > 0.997 ? 'straight ahead!' : f > 0.05 ? 'light is ahead' : f < -0.05 ? 'light is behind' : 'exactly to the side');
    stage.dirty = true;
  };
  say();
};
V.mul = (a, k) => a.map((v) => v * k);
// The same corners, in the order that runs clockwise when seen from outside.
const turnOut = (points, face, inside) => {
  const [a, b, c] = face.map((i) => points[i]);
  return V.dot(V.cross(V.sub(b, a), V.sub(c, a)), V.sub(a, inside)) > 0 ? face : [...face].reverse();
};

// Balls of 20, 80, 320 and 1280 triangles: cut every triangle in four, again and again.
const BALLS = (() => {
  const f = (1 + Math.sqrt(5)) / 2;
  const p = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]].map(V.unit);
  let t = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((c) => turnOut(p, c, [0, 0, 0]).map((i) => p[i]));
  const all = [t], m = (a, b) => V.unit(V.add(a, b));
  for (let i = 0; i < 3; i++) all.push(t = t.flatMap(([a, b, c]) => { const [d, e, g] = [m(a, b), m(b, c), m(c, a)]; return [[a, d, g], [d, b, e], [g, e, c], [d, e, g]]; }));
  return all;
})();

// The models of the chapter, as triangles of three points: balls that get rounder, and the monkey.
const LIT = [['20', 0], ['80', 1], ['320', 2], ['Monkey', 3]].map(([name, i]) => ({ name, triangles: i < 3 ? BALLS[i] : MONKEY.triangles.map((t) => t.map((k) => MONKEY.points[k].map((v) => v * 1.12))) }));

// A ball of triangles, each with its own nail. Carry the sun around it, also behind it.
FIGURES.lamp = (el) => {
  const [holder, note] = parts(el, `<div class="controls">${slider('toy-room', 'Room light', 0, 1, 0.05, 1)}</div>
    <div class="controls hold" hidden><span>Triangles</span>${LIT.map(({ name }, i) => `<button type="button" class="small" data-lit="${i}">${name}</button>`).join('')}</div>`);
  let sun = [0.9, 0.6], room = 1, which = 3, spin = 0.3, found = false; // first only a cutout: when everything is bright, nothing has a shape
  const stage = new Stage(holder, {
    label: 'A ball made of triangles, each with a nail, and a sun to carry around it.',
    start: { yaw: 0, pitch: 12, dist: 9, at: [0, 0, 0], lens: 1.95 }, aspect: 0.56, tilt: [-60, 80],
    grips: [{ label: 'Sun', step: 30, hide: () => !found, get: () => sun, at: (p) => V.mul(bent(p), 2), set: ([a, b]) => { sun = [a, clamp(b, -1.2, 1.2)]; } }],
    tick(dt) { if (CALM) return false; spin += dt * 0.12; return true; },
    draw(s) {
      const to = bent(sun), turn = which === 3 ? 0.5 * Math.sin(spin * 4) : spin, [c, d] = [Math.cos(turn), Math.sin(turn)];
      const all = LIT[which].triangles.map((t) => { const p = t.map(([x, y, z]) => [x * c + z * d, y, z * c - x * d]); return { p, n: V.unit(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))) }; });
      mine.ask(all.map(({ n }) => [n, to].map(([x, y, z]) => ({ x, y, z }))), which);
      const yours = mine.asked === which && mine.values;
      all.forEach(({ p, n }, i) => {
        const facing = Math.max(0, V.dot(n, to)), light = yours ? Number(yours[i]) || 0 : glow(n, to, room);
        s.solid(p, [[0, 1, 2]], LOOK.sand, { edge: 1, light: () => light });
        if (which < 2) s.nail(V.mul(V.unit(p.reduce((a, b) => V.add(a, b))), 0.93), n, 0.35, 2 + 1.6 * facing, facing);
      });
      s.sun(V.mul(to, 2));
    },
  });
  const say = () => {
    if (room < 0.4) found = true; // now there is something to see, so the sun and the other shapes join in
    el.querySelector('.hold').hidden = false; el.querySelector('.hold').style.visibility = found ? '' : 'hidden'; // keeps its place
    for (const b of el.querySelectorAll('[data-lit]')) b.setAttribute('aria-pressed', which === Number(b.dataset.lit));
    note.innerHTML = mine.values ? 'Now your code decides how bright every triangle is.' : `${$n(room)} from the room + ${$n(1 - room)} \u00d7 facing from the sun<br>${room > 0.95 ? '&nbsp;' : room > 0.35 ? 'Still a bit flat.' : room < 0.12 ? 'The dark side is lost in black.' : '<b>Good.</b> From now on, 0.2 from the room and 0.8 from the sun. Now carry the sun around.'}`;
    el.querySelector('.slider').parentNode.hidden = Boolean(mine.values);
    stage.dirty = true;
  };
  const mine = askYours(el, 'brightness', () => { if (mine.values && !mine.before) { mine.before = true; which = 3; room = 0.2; } say(); }); // the first thing your code lights is the monkey
  el.querySelector('#toy-room').oninput = (e) => { room = Number(e.target.value); say(); };
  el.querySelector('.hold').onclick = (e) => { if (e.target.dataset.lit) { which = Number(e.target.dataset.lit); say(); } };
  say();
};

// ---------- 8. depth ----------

// The monkey from chapter 7 with its broken eyes, painted triangle by triangle. No order gets it right.
// Then every pixel gets a memory, shown as a pin: the nearer, the longer. The face comes out of the screen.
// Once the chapter is passed, the pins are the reader's own buffer, live from the viewer.
FIGURES.depth = (el) => {
  const NX = 64, NY = 48, SIZE = 0.088, DEEP = 2.3; // pins, the size of a pixel, and how far the longest one sticks out
  const orders = { listed: ['As they come', () => 0], far: ['Far ones first', (a, b) => b.away - a.away], near: ['Near ones first', (a, b) => a.away - b.away] };
  const [holder, note] = parts(el, `<div class="controls paint"><span>Paint</span>${Object.entries(orders).map(([k, [name]]) => `<button type="button" class="small" data-order="${k}">${name}</button>`).join('')}</div>
    <div class="controls"><button type="button" class="small play" data-do="memory" hidden>Give every pixel a memory</button><button type="button" class="small" data-do="live" hidden></button></div>
    <div class="controls">${slider('fig-turn', 'Turn the monkey', -1.2, 1.2, 0.01, 0.3)}</div>`);
  const turn = el.querySelector('#fig-turn'), ask = el.querySelector('[data-do=memory]');
  let counts = {}, star = null, heard = []; // wrong pixels for every order; one pixel to follow, and what it was offered
  let live = false, seen = null; // the last trace of the viewer
  let memory = false, order = 'listed', queue = [], misses = [], clock = 0, pulse = 0;
  let near = 2.2, far = 4; // the depths on show: a pin is as long as its pixel is near

  const cells = Array.from({ length: NX * NY }, (_, i) => ({ x: i % NX, y: Math.floor(i / NX), up: 0 })); // up: how far the pin is out, 0 to 1
  const side = (a, b, p) => (b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1]); // plus: p is on the right
  const light = V.unit([1, 1.4, -1]);
  // Every triangle that faces us, with the pixels it covers and their z.
  let triangles = [];
  const survey = () => {
    const [c, s] = [Math.cos(turn.value), Math.sin(turn.value)], AWAY = 3.1, ZOOM = 54;
    const world = MONKEY.points.map(([x, y, z]) => [x * c + z * s, y, z * c - x * s + AWAY]);
    const flat = world.map(([x, y, z]) => [NX / 2 + (x / z) * ZOOM, NY / 2 + (y / z) * ZOOM, z]);
    for (const cell of cells) { cell.best = Infinity; cell.truth = null; }
    triangles = MONKEY.triangles.map((t) => {
      const k = t.map((i) => flat[i]), [p, q, r] = k, total = side(p, q, r), covers = [];
      if (total <= 0) return { covers };
      const [w0, w1, w2] = t.map((i) => world[i]), rgb = LOOK.sand.map((v) => v * glow(V.unit(V.cross(V.sub(w1, w0), V.sub(w2, w0))), light));
      const range = (i) => [Math.max(0, Math.floor(Math.min(...k.map((v) => v[i])))), Math.min(i ? NY : NX, Math.ceil(Math.max(...k.map((v) => v[i]))))];
      const [[x0, x1], [y0, y1]] = [range(0), range(1)];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const at = [x + 0.5, y + 0.5], a = side(q, r, at) / total, b = side(r, p, at) / total, d = 1 - a - b;
        if (a < 0 || b < 0 || d < 0) continue;
        const z = 1 / (a / p[2] + b / q[2] + d / r[2]), cell = cells[y * NX + x];
        covers.push([cell, z]);
        if (z < cell.best) { cell.best = z; cell.truth = rgb; }
      }
      return { covers, rgb, away: (p[2] + q[2] + r[2]) / 3 };
    }).filter((t) => t.covers.length);
    // Follow the pixel that is in most doubt: it changes its mind, and it says no.
    for (const c of cells) c.tale = { saved: Infinity, yes: 0, no: 0 };
    for (const { covers } of triangles) for (const [{ tale }, z] of covers) if (z < tale.saved) { tale.saved = z; tale.yes++; } else tale.no++;
    const doubt = ({ tale: { yes, no } }) => Math.min(yes, 2) + Math.min(no, 1) - 0.1 * (yes + no);
    star = cells.reduce((a, b) => (doubt(b) > doubt(a) ? b : a));
  };
  const wipe = () => { heard = []; for (const c of cells) { c.saved = Infinity; c.rgb = null; } };
  const hear = (c, z, won) => { if (c === star) heard.push(`<b class="z">${z.toFixed(2)}</b> ${won ? 'saved' : 'skipped'}`); };
  const offer = ({ c, z, rgb }) => {
    const won = !memory || z < c.saved;
    hear(c, z, won);
    if (!won) return false;
    c.saved = z; c.rgb = rgb;
    return true;
  };
  const wrong = () => cells.filter((c) => c.rgb !== c.truth);
  const story = () => [...triangles].sort(orders[order][1]).flatMap(({ covers, rgb }) => covers.map(([c, z]) => ({ c, z, rgb })));
  const askMine = (told) => mine.ask(told.map(({ c, z }) => [c.x, c.y, z]), told);
  // The same story, told by the reader's isClosest.
  const useMine = () => {
    if (live || !memory || queue.length || !mine.values || mine.asked !== mine.sent.about) return;
    wipe();
    mine.asked.forEach(({ c, z, rgb }, i) => { const [won, saved] = mine.values[i]; hear(c, z, won); if (won) c.rgb = rgb; c.saved = typeof saved === 'number' ? saved : Infinity; });
  };
  const settle = () => { // the paint is dry
    useMine();
    if (order === 'far') ask.hidden = false;
    say();
  };
  const paint = (slowly) => {
    wipe();
    const told = story();
    if (memory) askMine(told);
    misses = [];
    queue = slowly && !CALM ? told.map((q, i) => ({ ...q, when: clock + (i / told.length) * 2.6 })) : [];
    if (!queue.length) { told.forEach(offer); useMine(); }
    if (slowly && !queue.length) settle(); else say();
  };
  const say = () => {
    const bad = queue.length ? 0 : wrong().length;
    if (!queue.length && !live) counts[order] = bad;
    const story = heard.length ? `<br>The pixel in the ring: ${heard.join(', ')}.` : '<br>&nbsp;';
    note.innerHTML = live ? 'Every pin is one number in <b>your</b> depth buffer, right now. Drag to look from the side.'
      : queue.length ? (memory ? `Every pixel asks: is this nearer than my number?${story}` : 'Every triangle covers whatever was there.')
        : memory ? `<b>${bad}</b> wrong${bad ? '' : ', in any order'}. The longer the pin, the nearer.${story}`
          : `<b>${bad}</b> pixels show the wrong triangle.${order === 'far' ? ' So close! But a triangle can be near on one end and far on the other, so no order is always right.' : ''}`;
    for (const b of el.querySelectorAll('[data-order]')) { const o = b.dataset.order; b.setAttribute('aria-pressed', o === order); b.innerHTML = orders[o][0] + (o in counts ? `: <b>${counts[o]}</b>` : ''); }
    el.querySelector('.paint').hidden = turn.closest('.controls').hidden = live;
    if (memory) ask.hidden = true;
    stage.looks.hidden = !memory;
    stage.dirty = true;
  };
  const poses = {
    front: { name: 'the front', yaw: 0, pitch: 0, dist: 60, at: [0, 0, 0], lens: 13 },
    between: { name: 'between', yaw: 30, pitch: 12, dist: 12, at: [0, 0, -0.9], lens: 2.1 },
    side: { name: 'the side', yaw: 86, pitch: 4, dist: 60, at: [0, 0, -0.9], lens: 12.2 },
  };
  // the sides of a pin: cold and dark for far, light and warm for near, as on the map on top
  const heatOf = (up) => { const f = clamp((1 - up) * 3, 0, 3), i = Math.floor(f); return V.mix(DEPTH_COLORS[i], DEPTH_COLORS[i + 1], f - i); };
  const at = (x, y, up) => [(x - NX / 2) * SIZE, (y - NY / 2) * SIZE, -up * DEEP];
  const stage = new Stage(holder, {
    label: 'A small screen with a monkey on it. Every pixel can come out as a pin that shows how near it is.',
    poses, start: poses.front, turn: [-88, 90], tilt: [-60, 80], aspect: 0.64,
    tick(dt) {
      clock += dt; pulse += dt;
      let moving = queue.length > 0 || misses.length > 0;
      const before = queue.length;
      let n = 0;
      while (n < before && queue[n].when <= clock) { const q = queue[n++]; if (!offer(q) && misses.length < 40) misses.push({ ...q, born: clock }); }
      if (n) { queue = queue.slice(n); if (!queue.length) settle(); }
      misses = misses.filter((m) => clock - m.born < 0.7);
      if (live) { // keep the nearest and the farthest pin in the box
        let [lo, hi] = [Infinity, 0];
        for (const c of cells) if (c.saved < Infinity) { lo = Math.min(lo, c.saved); hi = Math.max(hi, c.saved); }
        if (hi) { near = glide(near, lo, dt, 6); far = glide(far, Math.max(hi, lo + 1.2), dt, 6); }
      }
      for (const c of cells) {
        const goal = memory && c.saved < Infinity ? clamp(0.12 + 0.88 * ((far - c.saved) / (far - near)), 0.05, 1.05) : 0; // without memory the screen stays flat
        if (c.up === goal) continue;
        c.up = glide(c.up, goal, dt, live ? 25 : 9);
        moving = true;
      }
      return moving || (!memory && !CALM && !queue.length); // the marks on wrong pixels pulse
    },
    draw(s) {
      const eye = s.c.eye, cx = eye[0] / SIZE + NX / 2, cy = eye[1] / SIZE + NY / 2;
      // Pins only hide each other sideways, so paint the ones farthest off to the side first.
      for (const c of cells) c.gap = Math.abs(c.x + 0.5 - cx) + Math.abs(c.y + 0.5 - cy);
      const g2 = (g, p, color) => { s.path(g, s.clip(p), true); g.fillStyle = color; g.fill(); };
      const mark = CALM ? 0.8 : 0.8 + 0.2 * Math.sin(pulse * 5), judged = !memory && !queue.length;
      s.put([0, 0, 0], (g) => {
        g2(g, [at(-0.6, -0.6, 0), at(-0.6, NY + 0.6, 0), at(NX + 0.6, NY + 0.6, 0), at(NX + 0.6, -0.6, 0)], '#3a2f59');
        for (const c of [...cells].sort((a, b) => b.gap - a.gap)) {
          const { x, y, up } = c, warm = heatOf(up), color = c.rgb || [58, 48, 88], e = 0.04;
          const [x0, y0, x1, y1] = [x + e, y + e, x + 1 - e, y + 1 - e];
          // the side of a pin, down to where its neighbor hides it
          const wall = (sees, dx, dy, a, b, shade) => {
            if (!sees || !up) return;
            const next = x + dx < 0 || x + dx >= NX || y + dy < 0 || y + dy >= NY ? 0 : cells[(y + dy) * NX + x + dx].up;
            if (up - next > 0.004) g2(g, [at(...a, up), at(...b, up), at(...b, next), at(...a, next)], css(warm, shade));
          };
          wall(cx < x, -1, 0, [x0, y0], [x0, y1], 0.62); wall(cx > x + 1, 1, 0, [x1, y0], [x1, y1], 0.5);
          wall(cy > y + 1, 0, 1, [x0, y1], [x1, y1], 0.82); wall(cy < y, 0, -1, [x0, y0], [x1, y0], 0.4);
          g2(g, [at(x0, y0, up), at(x0, y1, up), at(x1, y1, up), at(x1, y0, up)], css(color));
          if (judged && c.rgb && c.rgb !== c.truth) g2(g, [at(x0, y0, up), at(x0, y1, up), at(x1, y1, up), at(x1, y0, up)], css([96, 214, 240], 1, mark));
        }
      });
      for (const m of misses) { // the ones that heard no
        const age = (clock - m.born) / 0.7, up = 0.12 + 0.88 * ((far - m.z) / (far - near)) + age * age * 0.7;
        if (memory) s.poly([[0, 0], [0, 1], [1, 1], [1, 0]].map(([a, b]) => at(m.c.x + a, m.c.y + b, up)), { stroke: LOOK.sun, width: 2, alpha: 1 - age, bias: 20 });
      }
      if (memory && !live) s.poly([[-0.6, -0.6], [-0.6, 1.6], [1.6, 1.6], [1.6, -0.6]].map(([a, b]) => at(star.x + a, star.y + b, star.up)), { stroke: '#fff', width: 3, bias: 25 });
      if (memory && Math.abs(s.pose.yaw) > 60) {
        const low = (up) => at(0, -2.4, up);
        s.arrow(low(1.15), low(0), LOOK.z, 3, { bias: 20 });
        s.text(low(1.15), 'near', LOOK.ink, { dy: 22 }); s.text(low(0.55), 'z', LOOK.z, { dy: 22 }); s.text(low(0), 'far', LOOK.dim, { dy: 22 });
      }
    },
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-order], [data-do]');
    if (!b) return;
    if (b.dataset.do === 'live') return goLive(!live);
    if (b.dataset.do === 'memory') { memory = true; order = 'listed'; counts = {}; reveal(holder); stage.hold(); stage.go(poses.between, 2.8); }
    else { order = b.dataset.order; reveal(holder); }
    paint(true);
  });
  turn.oninput = () => { counts = {}; survey(); paint(false); };
  const mine = askYours(el, 'isClosest', () => { useMine(); say(); });

  // The viewer on the pins. Its trace has a small copy of the depth buffer and of the picture, 96 by 72, top row first.
  const button = el.querySelector('[data-do=live]');
  const goLive = (on) => {
    live = on; queue = []; misses = [];
    button.textContent = live ? 'Back to the experiment' : 'Show my own depth buffer';
    memory = true;
    if (live) { copy(); stage.hold(); stage.go(poses.between, 1.6); } else { [near, far] = [2.2, 4]; paint(false); }
    say();
  };
  const copy = () => {
    if (!seen?.thumbs.depth) return;
    const close = seen.scene === 'monkey'; // only the middle of the picture, because the rest is empty
    for (const c of cells) {
      const i = close ? (59 - c.y) * 96 + 16 + c.x : (71 - Math.floor((c.y + 0.5) * 1.5)) * 96 + Math.floor((c.x + 0.5) * 1.5);
      c.saved = seen.thumbs.depth[i];
      c.rgb = c.saved < Infinity ? seen.thumbs.shade.subarray(i * 4, i * 4 + 3).reduce((list, v) => [...list, v], []) : null;
    }
    stage.dirty = true;
  };
  watchViewer(el, (trace) => { const first = !seen; seen = trace; if (first) { button.hidden = false; goLive(true); } if (live) copy(); });
  survey(); paint(false); settle();
};

// ---------- 9. texture ----------

const CRATE_PICTURE = Object.assign(new Image(), { src: CRATE_IMAGE });

// Peel a triangle off the crate and lay it back in the picture it was cut from.
FIGURES.uv = (el) => {
  const [holder, note] = parts(el, '<div class="controls"><button type="button" class="small">Peel it off</button></div>');
  const T = [[0.08, 0.1], [0.3, 0.92], [0.92, 0.35]]; // u, v of a, b, c
  const CENTER = [-1.75, 0, 0.2], [C, S] = [Math.cos(0.5), Math.sin(0.5)], names = ['a', 'b', 'c'];
  const onCrate = (x, y, z) => V.add(CENTER, [x * C + z * S, y, z * C - x * S]);
  const sheet = ([u, v]) => [0.75 + u * 2, -1 + v * 2, -0.5];
  const face = ([u, v], up = 0) => onCrate(u * 2 - 1, v * 2 - 1, -1.01 - up);
  let w = [0.3, 0.4, 0.3], peel = 0, goal = 0;
  const mix = (pts) => pts[0].map((_, i) => w[0] * pts[0][i] + w[1] * pts[1][i] + w[2] * pts[2][i]);
  // the corners let go one after another
  const place = (t, i) => { const k = smooth(clamp(peel * 1.3 - [0.3, 0.15, 0][i], 0, 1)); return V.add(V.mix(face(t, 0.01), sheet(t), k), [0, 0, -1], Math.sin(k * Math.PI) * 0.6); };
  const stage = new Stage(holder, {
    label: 'A crate with a triangle of its picture, next to the whole picture laid flat.',
    start: { yaw: 0, pitch: 10, dist: 11, at: [0.25, 0, 0], lens: 2.6 }, aspect: 0.48, turn: [-60, 50], tilt: [-20, 60],
    grips: [{ label: 'Point on the triangle', get: () => [w[1], w[2]], at: ([b, c]) => mixed([1 - b - c, b, c]), set: ([b, c]) => {
      const raw = [1 - b - c, b, c].map((v) => Math.max(0, v)), sum = raw[0] + raw[1] + raw[2];
      w = raw.map((v) => v / sum); say();
    } }],
    tick(dt) { if (peel === goal) return false; peel = CALM ? goal : clamp(peel + Math.sign(goal - peel) * dt / 1.7, 0, 1); return true; },
    draw(s) {
      const pic = CRATE_PICTURE;
      if (!pic.complete) pic.addEventListener('load', () => { s.dirty = true; }, { once: true });
      // the crate, all in stickers
      const p = CRATE.points.map((q) => onCrate(...q));
      for (const f of CRATE.faces) {
        const q = f.map((i) => p[i]), n = V.unit(V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0])));
        if (V.dot(n, V.sub(q[0], s.c.eye)) >= 0) continue;
        const shade = 0.5 - 0.5 * Math.max(0, V.dot(n, [0.35, 0.6, -0.72]));
        s.sticker([q[0], q[1], q[2]], [[0, 0], [0, 1], [1, 1]], pic, { shade, N: 4 });
        s.sticker([q[0], q[2], q[3]], [[0, 0], [1, 1], [1, 0]], pic, { shade, N: 4 });
      }
      // the picture, flat
      const [o, r, u, q] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(sheet);
      s.sticker([o, u, q], [[0, 0], [0, 1], [1, 1]], pic, { bias: -0.5, N: 3 });
      s.sticker([o, q, r], [[0, 0], [1, 1], [1, 0]], pic, { bias: -0.5, N: 3 });
      s.arrow(V.add(o, [-0.1, -0.12, 0]), V.add(r, [0, -0.12, 0]), LOOK.x, 3); s.arrow(V.add(o, [-0.1, -0.12, 0]), V.add(u, [-0.1, 0, 0]), LOOK.y, 3);
      s.text(r, 'u = 1', LOOK.x, { dy: 28, dx: -6 }); s.text(u, 'v = 1', LOOK.y, { dx: -12, dy: 4, align: 'right' }); s.text(o, '0', LOOK.dim, { dx: -14, dy: 24 });
      // the triangle: the hole it leaves, the piece itself, and its place in the picture
      const now = T.map(place);
      if (peel > 0) s.poly(T.map((t) => face(t, 0.003)), { fill: '#1d1829', alpha: 0.8, bias: 0.3 });
      s.poly(T.map(sheet), { stroke: '#fff', width: 2, dash: [5, 4], bias: 0.1 });
      if (peel > 0) s.sticker(now, T, pic, { bias: 2 });
      s.poly(now, { stroke: '#fff', width: 2.5, bias: 2.1 });
      // the point, in both places
      const home = T.map((t) => face(t, 0.02)), at = mix(home), spot = mix(T.map(sheet));
      home.forEach((c, i) => { s.line(at, c, LOOK.pink, 1.5 + w[i] * 8, { bias: 3 }); });
      s.line(at, spot, LOOK.pink, 1.5, { dash: [4, 5], bias: 3 });
      s.dot(at, 7, LOOK.pink, { ring: '#fff', bias: 3.2 }); s.dot(spot, 7, LOOK.pink, { ring: '#fff', bias: 3.2 });
      const middle = mix(home.map((c) => c)), m = home.reduce((a, b) => V.add(a, b, 1 / 3), [0, 0, 0]);
      for (const [list, mid] of [[home, m], [T.map(sheet), T.map(sheet).reduce((a, b) => V.add(a, b, 1 / 3), [0, 0, 0])]]) list.forEach((c, i) => s.text(V.add(c, V.unit(V.sub(c, mid)), 0.17), names[i], LOOK.ink, { dy: 5 }));
      return middle;
    },
  });
  const mixed = (k) => { const old = w; w = k; const at = mix(T.map((t) => face(t, 0.02))); w = old; return at; };
  html(el, '<p class="readout"><small>For each corner: its weight \u00d7 its u</small></p>');
  const bars = tug(el, 1, names);
  el.querySelector('.controls button').onclick = (e) => { goal = 1 - goal; e.target.textContent = goal ? 'Stick it back on' : 'Peel it off'; stage.dirty = true; };
  const say = () => {
    const [u, v] = mix(T);
    note.innerHTML = `Copy the color at <b class="x">u ${$n(u)}</b>, <b class="y">v ${$n(v)}</b>.`;
    bars(w, T.map((t) => t[0]), 'across', 'u =');
    stage.dirty = true;
  };
  say();
};

// The middle of the window, but where on the floor is that? First a guess, then the real line.
FIGURES.halfway = (el) => {
  const [holder, note] = parts(el, '<div class="controls"><button type="button" class="small">Check my guess</button></div>');
  const button = el.querySelector('button');
  const [NEAR, DEEP, W] = [2, -1.3, 1.1];
  let far = 10, t = 0.5, guess = 7.5, phase = 'guess', shot = 0;
  const onGlass = (k) => DEEP / NEAR + (DEEP / far - DEEP / NEAR) * k; // height on the window
  const land = (k) => DEEP / onGlass(k); // z on the floor
  const share = (z) => (z - NEAR) / (far - NEAR); // how far along the floor, 0 to 1
  const poses = {
    eye: { name: 'the eye', ...EYE_VIEW, lens: 0.78 },
    side: { name: 'the side', yaw: -90, pitch: 0, dist: 60, at: [0, -0.35, 5.2], lens: 8.7 },
    outside: { name: 'outside', yaw: -50, pitch: 20, dist: 11, at: [-0.05, -0.9, 3.9], lens: 1.66 },
  };
  const stage = new Stage(holder, {
    label: 'A striped floor seen through a window.',
    poses, start: poses.eye, arrive: poses.outside, turn: [-175, 175], tilt: [-5, 85], aspect: 0.54,
    grips: [
      { label: 'Your guess on the floor', hide: () => phase !== 'guess', step: 10, get: () => [guess], at: ([z]) => [0, DEEP, z], set: ([z]) => { guess = clamp(z, NEAR, far); reveal(button); say(); } },
      { label: 'Far edge of the floor', hide: () => phase !== 'far', step: 16, get: () => [far], at: ([z]) => [0, DEEP, z], set: ([z]) => { if (phase !== 'far') return; far = Math.abs(z - 6) < 0.9 ? 6 : clamp(z, 3, 10); ask(); say(); } },
      { label: 'Point on the window', hide: () => phase !== 'free', step: 5, get: () => [t], at: ([k]) => [0, onGlass(k), 1], set: ([k]) => { t = clamp(k, 0, 1); say(); } },
    ],
    tick(dt) {
      if (phase === 'guess' || shot === 1) return false;
      shot = Math.min(1, shot + dt / (CALM ? 0.001 : 0.8));
      if (shot === 1) hit();
      return true;
    },
    draw(s) {
      for (let i = NEAR; i < far; i++) for (let j = 0; j < 2; j++) {
        const x = (j - 1) * W;
        s.poly([[x, DEEP, i], [x, DEEP, Math.min(far, i + 1)], [x + W, DEEP, Math.min(far, i + 1)], [x + W, DEEP, i]], { fill: (i + j) % 2 ? '#c9427f' : '#ece4d8', floor: true });
      }
      s.glass([0, 0, 0], undefined, 0.08);
      // the floor's own picture on the window, and the middle of it
      const [low, high] = [onGlass(0), onGlass(1)], [a, b] = [W / NEAR, W / far];
      s.poly([[-a, low, 1], [-b, high, 1], [b, high, 1], [a, low, 1]], { stroke: '#fff', width: 1.5, bias: 0.03 });
      // Ten even steps on the window. The dots are where they land on the floor, or where the reader's pixelUV says so.
      if (phase === 'free') for (let i = 1; i < 10; i++) {
        const y = onGlass(i / 10), v = mine.values?.[i - 1]?.v, z = Number.isFinite(v) ? NEAR + (far - NEAR) * v : land(i / 10);
        s.line([-W / land(i / 10), y, 1], [W / land(i / 10), y, 1], '#fff', 1.2, { alpha: 0.7, bias: 0.02 });
        s.line([0, y, 1], [0, DEEP, z], '#d9c7f2', 1, { alpha: 0.45, parts: 6 });
        if (mine.values && z > 0 && z <= far) s.line([-W, DEEP, z], [W, DEEP, z], '#8fe3a5', 2.5, { bias: 0.06 });
        s.dot([0, DEEP, z], 3, '#2a2140', { ring: '#fff', bias: 0.2 });
      }
      const [y, z] = [onGlass(t), land(t)];
      s.line([-W / z, y, 1], [W / z, y, 1], LOOK.pink, 3, { bias: 0.1 });
      s.dot([0, y, 1], 5, LOOK.pink, { ring: '#fff', bias: 0.4 });
      if (phase === 'guess') {
        s.line([-W, DEEP, guess], [W, DEEP, guess], LOOK.sun, 4, { bias: 0.1 });
        s.text([W, DEEP, guess], 'your guess', LOOK.sun, { dx: 10, dy: 14, align: 'left' });
      } else {
        if (far === 10) s.line([-W, DEEP, guess], [W, DEEP, guess], LOOK.sun, 3, { bias: 0.05, alpha: 0.7 });
        const end = V.mix([0, 0, 0], [0, DEEP, z], shot);
        s.line([0, 0, 0], end, LOOK.pink, 3, { parts: 12, bias: 0.05 });
        if (shot === 1) { s.line([-W, DEEP, z], [W, DEEP, z], LOOK.pink, 4, { bias: 0.1 }); s.dot([0, DEEP, z], 7, LOOK.pink, { ring: '#fff', bias: 0.4 }); }
      }
      s.eyeball([0, 0, 0]);
      if (Math.abs(s.pose.yaw) < 4 && s.pose.pitch < 4) return;
      s.text([W, DEEP, NEAR], 'near edge, z = 2', LOOK.z, { dy: 22 });
      s.text([-W, DEEP, far], `far edge, z = ${$n(far, 1)}`, LOOK.z, { dy: -12 });
      s.text([0, 0.6, 1], 'window', '#cfe0ff', { dy: -10 });
    },
  });
  stage.looks.hidden = true;
  const book = notebook(el, ['A corner', 'counts']);
  const jot = () => { book.row([`<b class="z">${far / NEAR} times</b> as far`, `<b>${far / NEAR} times</b> less`]); stage.ping([0, DEEP, land(0.5)]); };
  const hit = () => { phase = 'far'; jot(); say(); };
  const say = () => {
    const pct = (k) => `<b class="pink">${Math.round(k * 100)}%</b>`;
    if (phase === 'far' && far === 6) { jot(); book.ask('<b class="z">10 times</b> as far', '<b>10 times</b> less'); phase = 'free'; stage.looks.hidden = false; }
    note.innerHTML = phase === 'guess' ? 'How far along the floor is that?'
      : phase === 'shoot' ? '&nbsp;'
        : phase === 'far' ? `Not even close to the middle! The near edge pulls 5 times as hard, because the far edge is 5 times as far away. Now pull the far edge to <b class="z">z = 6</b>.`
          : mine.values ? 'Ten even steps on the window. The green lines are where your code puts them on the floor.' : `${pct(t)} of the way up the screen is ${pct(share(land(t)))} along the floor.`;
    stage.dirty = true;
  };
  const mine = askYours(el, 'pixelUV', () => {
    if (mine.values && phase !== 'free') { phase = 'free'; shot = 1; stage.looks.hidden = false; button.parentNode.hidden = true; stage.hold(); stage.go(poses.outside, 1.6); }
    say();
  });
  const ask = () => mine.ask(Array.from({ length: 9 }, (_, i) => [{ a: 0.9 - i / 10, b: (i + 1) / 10, c: 0 }, { u: 0, v: 0, z: NEAR }, { u: 0, v: 1, z: far }, { u: 1, v: 1, z: far }]));
  ask();
  button.onclick = () => { phase = 'shoot'; button.parentNode.hidden = true; stage.hold(); say(); };
  say();
};
