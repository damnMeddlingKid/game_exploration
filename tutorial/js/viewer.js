// The viewer: a canvas that shows what the reader's code draws, and the ways to move the camera and the sun.

// The pixels of the picture on the crates, for the worker.
const crateTexture = CRATE_PICTURE.decode().then(() => {
  const { width, height } = CRATE_PICTURE, g = newCanvas(width, height).getContext('2d');
  g.drawImage(CRATE_PICTURE, 0, 0);
  return g.getImageData(0, 0, width, height);
}, () => null);

const STILL = ['cube', 'ahead', 'sides']; // scenes in which nothing moves by itself

// Shows one scene. load(parts) swaps the code; the clock and camera carry on.
//   state.chapter   which functions the picture is drawn with
//   state.lesson    whose checks to run, if that is another chapter
//   state.hold      the things in the scene keep still
//   state.hush      everything keeps still, because someone is busy with a drawing in the lesson
//   state.swing     [from, to]: time goes back and forth between these two
// second: another picture on the same page. The drawings in the lesson only listen to the first.
function makeViewer(canvas, state, { second = false } = {}) {
  const g = canvas.getContext('2d');
  let runner = null;
  let alive = true;
  let last = 0;
  let ride = null;
  let shows = [];
  let turn = 0;
  let drew;
  const first = new Promise((done) => { drew = done; });
  let trying = null; // code that is still being typed: it takes over once it has drawn a picture
  const moment = () => {
    const { chapter, scene, part, beat, t, camera, distance, sun, follow, big, pull, things, slices } = state;
    // From chapter 7 on, comparing means drawing everything twice, so do it in every third frame.
    const compare = state.compare && (chapter < 7 || turn++ % 3 === 0);
    return { chapter, scene, part, beat: chapter === 4 ? beat : 0, t, camera, distance, sun: sun && { ...sun, aim: undefined, move: undefined }, follow, big, pull, things, slices, compare, asks: second ? [] : Yours.pending(),
      was: state.was && { spots: state.was.spots, k: spring(state.was.t) }, bend: state.snap === undefined ? 1 : spring(state.snap), fill: state.fill,
      // The face or the reader's drawing goes on the crates when there is nothing left to compare.
      art: state.compare ? null : Art.dots || (chapter <= 3 ? FACE : null) };
  };
  // When the code changes, the picture flies from where the old code put things to where the new code does.
  // The worker does the flying: it gets the last corners (`was`), and how far along we are.
  const depart = () => {
    state.was = !CALM && state.chapter <= 3 && state.spots ? { spots: state.spots, t: 0 } : null;
    return state.was;
  };
  const spring = (t) => 1 - Math.exp(-5 * t) * Math.cos(7 * t); // shoots past 1 a little, and settles
  const animate = (dt) => {
    if (state.was && (state.was.t += dt) > 1) state.was = null;
    if (state.fill !== undefined && (state.fill += dt / 2.8) >= 1) state.fill = undefined;
    if (state.snap !== undefined && (state.snap += dt) > 1.4) state.snap = undefined;
  };
  const draw = (frame) => {
    state.spots = frame.trace?.objects.map((o) => o.points.screen);
    g.putImageData(new ImageData(frame.pixels, 480, 360), 0, 0);
    if (!second) Yours.receive(frame.answers);
    if (frame.trace) for (const show of shows) show(frame.trace);
    state.drawn?.(frame);
    if (!second) Yours.watch(frame.trace);
    drew();
  };
  // When nobody is looking, or the picture has been the same for a while, 4 pictures a second are enough.
  let seen = true, before = '', same = 0, sent = 0;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas.closest('.stage'));
  const request = (now) => {
    const { asks, compare, ...rest } = moment(), text = JSON.stringify(rest);
    same = text === before ? same + 1 : 0;
    before = text;
    const watched = seen || Yours.watchers.some((w) => w.seen);
    if (!asks.length && (!watched || same > 60) && now - sent < 250) return;
    sent = now;
    runner.frame({ ...rest, asks, compare });
  };
  const loop = (now) => {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (!state.paused && !state.hush) {
      state.beat += dt;
      if (state.swing) { const [from, to] = state.swing, way = (state.swung = (state.swung || 0) + dt) % (2 * (to - from)); state.t = way < to - from ? from + way : 2 * to - from - way; }
      else if (!state.hold && !STILL.includes(state.scene)) state.t += dt;
    }
    animate(dt);
    if (!state.hush) state.update?.(dt);
    ride?.tick(dt);
    if (runner) request(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return {
    first, // resolves when the first picture is there
    also(view) { shows.push(view); },
    // Everything on the page that draws the data on its way gets each new trace.
    show(r, ...views) { ride = r; shows = [(trace) => r.show(trace), ...views]; },
    async load(parts, check, on = {}) {
      const texture = await crateTexture;
      if (!alive) return;
      trying?.stop();
      trying = null;
      runner?.stop();
      state.changed?.();
      depart();
      Yours.changed();
      same = 0;
      runner = new Runner(parts, { chapter: state.lesson || state.chapter, check, monkey: MONKEY, texture }, {
        ...on,
        frame: draw,
      });
    },
    // Like load, but the picture on show stays until the new code has drawn one without an error.
    async attempt(parts, on) {
      const texture = await crateTexture;
      if (!alive) return;
      trying?.stop();
      const mine = trying = new Runner(parts, { chapter: state.lesson || state.chapter, check: true, monkey: MONKEY, texture }, {
        log: on.log,
        checks: (checks) => { mine.checks = checks; mine.frame(moment()); },
        error: (message, line) => { if (trying === mine) { trying = null; on.broken(message, line); } else on.error(message, line); },
        frame: (frame) => {
          if (trying === mine) { trying = null; runner?.stop(); runner = mine; same = 0; state.changed?.(); Yours.changed(); on.checks(mine.checks); if (depart() || state.snap === 0) return; } // this one has already landed
          draw(frame);
        },
      });
    },
    stop() { alive = false; runner?.stop(); trying?.stop(); },
  };
}

const freshState = (more) => ({ t: CALM ? 1 : 0, beat: CALM ? 7 : 0, paused: CALM, camera: { position: { x: 0, y: 0, z: 0 } }, distance: 4, ...more });

// The sun in chapter 6. In the middle it shines from behind you, at the rim from the side.
function addSun(stage, state) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'grip';
  b.setAttribute('aria-label', 'Light. Arrow keys move it.');
  stage.append(b);
  let [x, y] = [0.8, 0.75]; // from the middle, 1 is the edge of the picture
  const aim = (x, y) => {
    const reach = Math.hypot(x, y), turn = Math.min(1.9, reach * 1.05);
    const k = reach ? Math.sin(turn) / reach : 0;
    return { x: x * k, y: y * k, z: -Math.cos(turn) };
  };
  const place = () => {
    Object.assign(state.sun, { x: 240 + x * 240, y: 180 + y * 180, at: [x, y], toLight: state.sun.aim(x, y) });
    b.style.left = `${50 + x * 50}%`;
    b.style.top = `${50 - y * 50}%`;
  };
  const move = (nx, ny) => { x = clamp(nx, -0.88, 0.88); y = clamp(ny, -0.84, 0.84); place(); };
  state.sun = { aim, move }; // the ride has the same sun, hanging in the scene
  b.addEventListener('pointerdown', (e) => b.setPointerCapture(e.pointerId));
  b.addEventListener('pointermove', (e) => {
    if (!b.hasPointerCapture(e.pointerId)) return;
    const r = stage.getBoundingClientRect();
    move(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  });
  b.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d) { e.preventDefault(); move(x + d[0] * 0.06, y + d[1] * 0.06); }
  });
  place();
}

// Arrow keys on the canvas, or hold a button, to move the camera.
function steer(canvas, buttons, state) {
  const held = new Set();
  const moves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['z', 1], ArrowDown: ['z', -1] };
  const press = (key) => { held.add(key); state.drift = false; };
  canvas.addEventListener('keydown', (e) => { if (moves[e.key] && !e.shiftKey && !state.away) { e.preventDefault(); press(e.key); } });
  canvas.addEventListener('blur', () => held.clear());
  const up = (e) => held.delete(e.key);
  const clear = () => held.clear();
  addEventListener('keyup', up);
  addEventListener('pointerup', clear);
  addEventListener('pointercancel', clear);
  for (const b of buttons) {
    b.addEventListener('pointerdown', () => press(b.dataset.move));
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(b.dataset.move); } });
    b.addEventListener('keyup', clear);
  }
  const p = state.camera.position;
  let clock = 0;
  state.update = (dt) => {
    if (state.drift && !state.paused) {
      clock += dt;
      p.x = 1.6 * Math.sin(clock * 0.9);
      p.z = 0.9 - 0.9 * Math.cos(clock * 0.9);
    }
    if (state.push) {
      p.x = clamp(p.x + state.push.x * dt * 2.6, -4, 4);
      p.z = clamp(p.z + state.push.y * dt * 2.6, -4, 5);
    }
    for (const key of held) {
      const [axis, sign] = moves[key];
      p[axis] = clamp(p[axis] + sign * dt * 2.2, -4, axis === 'x' ? 4 : 5);
    }
    if (state.push || held.size || state.away) state.goal = null; // you walk yourself
    if (state.goal) {
      for (const k of ['x', 'y', 'z']) p[k] = glide(p[k], state.goal[k], dt, 3.5);
      if (['x', 'y', 'z'].every((k) => p[k] === state.goal[k])) state.goal = null;
    }
  };
  return () => { removeEventListener('keyup', up); removeEventListener('pointerup', clear); removeEventListener('pointercancel', clear); };
}

