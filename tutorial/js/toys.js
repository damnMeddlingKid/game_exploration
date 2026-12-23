// Toys: the figures where the reader finds a rule by hand before the text names it.
// Each one is FIGURES.name(element), like the drawings in figures.js.
//
// makeToy is a canvas that only draws while something moves, with handles to drag or steer by keyboard.
// The colors are those of the 3D stages.

const INK = {
  bg: '#1d1829', cell: '#2f2547', edge: '#51437a', dim: LOOK.dim, paper: LOOK.ink, pink: LOOK.pink,
  x: LOOK.x, y: LOOK.y, z: LOOK.z, sun: LOOK.sun, green: '#2f7d55', red: '#8e3842',
};

// draw(g, dt) paints one picture, in a w x h space, and returns true while something is still moving.
function makeToy(el, w, h, label, draw) {
  const box = html(el, `<div class="toy fresh" style="aspect-ratio:${w}/${h}"><canvas role="img" aria-label="${label}"></canvas></div>`);
  const canvas = box.firstChild;
  const g = canvas.getContext('2d');
  const handles = [];
  let running = false, visible = false, last = 0;
  const toy = {
    box, g, k: 1, tap: null,
    wake() { if (!running && visible) { running = true; last = 0; requestAnimationFrame(tick); } },
    // at() gives its place, move(x, y) follows a pointer, nudge(dx, dy) an arrow key.
    // The handle marked `main` also comes when you press anywhere else.
    handle(o) {
      o.button = html(box, `<button type="button" class="handle" aria-label="${o.label}. Move with the arrow keys."></button>`);
      o.button.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        touched();
        o.nudge(...d);
        toy.wake();
      });
      handles.push(o);
      return o;
    },
    label(s, x, y, color = INK.paper, align = 'center', bold = true) {
      g.font = `${bold ? 700 : 400} ${toy.font}px 'Atkinson Hyperlegible Next', system-ui, sans-serif`;
      g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = INK.bg + 'cc';
      g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
    },
    line(a, b, color, width = 2, dash = []) {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = dash.length ? 'butt' : 'round'; g.setLineDash(dash);
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]);
    },
    arrow(a, b, color, width = 4) {
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]), s = Math.min(16, Math.hypot(b[0] - a[0], b[1] - a[1]));
      toy.line(a, [b[0] - s * 0.7 * Math.cos(t), b[1] - s * 0.7 * Math.sin(t)], color, width);
      toy.poly([b, ...[0.45, -0.45].map((d) => [b[0] - s * Math.cos(t + d), b[1] - s * Math.sin(t + d)])], color);
    },
    dot(p, r, color) { g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], Math.max(0, r), 0, 7); g.fill(); },
    poly(pts, fill, stroke, width = 2) {
      g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.lineJoin = 'round'; g.stroke(); }
    },
  };
  const touched = () => box.classList.remove('fresh');
  function tick(now) {
    if (!box.isConnected || !visible) { running = false; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const wide = Math.round(box.clientWidth * Math.min(3, devicePixelRatio || 1));
    if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round((wide * h) / w); }
    toy.k = box.clientWidth / w;
    toy.font = Math.max(14, 12.5 / toy.k); // stays readable on a phone
    g.setTransform(canvas.width / w, 0, 0, canvas.width / w, 0, 0);
    g.clearRect(0, 0, w, h);
    const moving = draw(g, dt);
    for (const o of handles) {
      const [x, y] = o.at();
      Object.assign(o.button.style, { left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` });
      o.button.hidden = Boolean(o.off?.());
    }
    if (moving || !dt) requestAnimationFrame(tick);
    else running = false;
  }
  // Dragging
  let held = null, asleep = null;
  const main = () => handles.find((o) => o.main && !o.off?.());
  const grab = (handle, e) => {
    const [x, y] = place(e);
    held = handle; asleep = null;
    if (!held) return toy.tap?.(x, y);
    box.setPointerCapture(e.pointerId);
    held.button.focus({ preventScroll: true, focusVisible: false });
    held.move(x, y);
    e.preventDefault();
  };
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1) * w, clamp((e.clientY - r.top) / r.height, 0, 1) * h]; };
  box.addEventListener('pointerdown', (e) => {
    const [x, y] = place(e);
    const reach = Math.max(26, 26 / toy.k);
    const far = (o) => Math.hypot(o.at()[0] - x, o.at()[1] - y);
    const live = handles.filter((o) => !o.off?.());
    const near = live.filter((o) => far(o) < reach).sort((p, q) => far(p) - far(q))[0];
    touched();
    // A finger that lands somewhere else may only want to scroll the page. So wait for a tap or a sideways move.
    if (!near && e.pointerType === 'touch' && getComputedStyle(box).touchAction !== 'none') asleep = { x: e.clientX, y: e.clientY };
    else grab(near || main(), e);
    toy.wake();
  });
  box.addEventListener('pointermove', (e) => {
    if (asleep && Math.abs(e.clientX - asleep.x) > Math.abs(e.clientY - asleep.y)) grab(main(), e);
    if (held && box.hasPointerCapture(e.pointerId)) { held.move(...place(e)); toy.wake(); }
  });
  box.addEventListener('pointerup', (e) => { if (asleep) grab(main(), e); toy.wake(); });
  box.addEventListener('pointercancel', () => { asleep = null; });
  box.addEventListener('lostpointercapture', () => { held?.drop?.(); held = null; toy.wake(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; toy.wake(); }, { rootMargin: '80px' }).observe(box);
  new ResizeObserver(() => toy.wake()).observe(box);
  return toy;
}

// ---------- 1. A face that wants to be in the middle ----------

FIGURES.middle = (el) => {
  const S = 0.72, x0 = 67, y0 = 284; // where pixel (0, 0) is drawn, and at what scale
  const screens = [{ w: 480, h: 360, name: 'Our screen' }, { w: 220, h: 360, name: 'A phone' }, { w: 480, h: 180, name: 'A wide one' }];
  let level = 0, solved = false;
  const add = { x: 0, y: 0 };
  const size = { w: 480, h: 360 };
  let joy = 0, hop = 0, mouse = null;
  // Once the reader's toScreen works, it takes over: they draw, and it says where each dot goes.
  let playing = false, pen = null;
  const ask = Yours.ask('toScreen', () => toy.wake());
  const at = (x, y) => [x0 + x * S, y0 - y * S];
  const want = () => ({ x: screens[level].w / 2, y: screens[level].h / 2 });

  const toy = makeToy(el, 480, 312, 'A face made of dots on a screen. Move it to the middle.', (g, dt) => {
    const s = screens[level], c = want();
    size.w = glide(size.w, s.w, dt); size.h = glide(size.h, s.h, dt);
    // The closer to the middle, the happier it is.
    joy = glide(joy, clamp(1 - Math.hypot(add.x - c.x, add.y - c.y) / 170, 0, 1), dt, 14);
    hop = glide(hop, 0, dt, 5);
    const corner = at(0, size.h);
    g.fillStyle = '#302844'; g.fillRect(corner[0], corner[1], size.w * S, size.h * S);
    if (playing) { drawing(g, s, corner); return size.w !== s.w || size.h !== s.h; }
    const up = Math.sin(hop * 9) * hop * 22;
    const face = (ghost) => {
      g.globalAlpha = ghost ? 0.2 : 1;
      const put = (x, y, r = 4.2) => toy.dot(at(add.x + x, add.y + y + up), r * S, '#ffcd78');
      for (let i = 0; i < 36; i++) put(80 * Math.cos((i / 36) * 6.2832), 80 * Math.sin((i / 36) * 6.2832));
      const smile = joy * 2 - 1;
      for (let i = -6; i <= 6; i++) put(i * 7, -30 + smile * (i * i - 14) * 0.62);
      // Eyes look at the spot where the face wants to be.
      const goal = !solved ? [c.x, c.y] : mouse ? [(mouse[0] - x0) / S, (y0 - mouse[1]) / S] : [add.x, add.y]; // happy: they follow you
      const look = Math.atan2(goal[1] - add.y, goal[0] - add.x), far = Math.min(5, Math.hypot(goal[1] - add.y, goal[0] - add.x) / 8);
      for (const e of [-28, 28]) {
        toy.dot(at(add.x + e, add.y + 24 + up), 14 * S, INK.paper);
        toy.dot(at(add.x + e + Math.cos(look) * far, add.y + 24 + up + Math.sin(look) * far), 7 * S, INK.bg);
      }
      g.globalAlpha = 1;
    };
    face(true);
    g.save(); g.beginPath(); g.rect(corner[0], corner[1], size.w * S, size.h * S); g.clip(); face(false); g.restore();
    toy.dot(at(0, 0), 5, INK.paper);
    toy.label('(0, 0)', x0 - 2, y0 + 20, INK.dim, 'left', false);
    toy.label(`${s.w} wide, ${s.h} high`, x0 + size.w * S, y0 + 20, INK.dim, 'right', false);
    const nose = at(add.x, add.y + up);
    toy.dot(nose, 4, INK.pink);
    toy.label(`(${add.x}, ${add.y})`, nose[0], Math.max(18, nose[1] - 90 * S - 8), INK.paper);
    return hop > 0 || size.w !== s.w || size.h !== s.h || joy !== clamp(1 - Math.hypot(add.x - c.x, add.y - c.y) / 170, 0, 1);
  });

  toy.box.addEventListener('pointermove', (e) => { const r = toy.box.getBoundingClientRect(); mouse = [((e.clientX - r.left) / r.width) * 480, ((e.clientY - r.top) / r.height) * 312]; toy.wake(); });
  toy.box.addEventListener('pointerleave', () => { mouse = null; toy.wake(); });

  // Their own picture. The dots are kept as measured from the middle.
  const drawing = (g, s, corner) => {
    const dots = Art.dots || [], [zero, ...out] = ask([{ x: 0, y: 0 }, ...dots].map((p) => [p]), [s.w, s.h]) || [];
    if (zero) {
      const [x, y] = at(zero.x, zero.y);
      toy.line([x, y0 - size.h * S], [x, y0], '#ffffff22', 1.5); toy.line([x0, y], [x0 + size.w * S, y], '#ffffff22', 1.5);
      toy.label('(0, 0)', x + 6, y + 18, INK.dim, 'left', false);
      if (!dots.length) toy.label('Draw something', x, y - 24, INK.paper);
    }
    g.save(); g.beginPath(); g.rect(corner[0], corner[1], size.w * S, size.h * S); g.clip();
    for (const p of out) if (p) toy.dot(at(p.x, p.y), 3.2, '#ffcd78');
    g.restore();
    toy.label(`${s.w} wide, ${s.h} high`, x0 + size.w * S, y0 + 20, INK.dim, 'right', false);
    const p = dots.at(-1), q = p && out[dots.length - 1];
    note.innerHTML = q ? `You drew ${vec(p.x, p.y)}, your code says pixel ${vec(q.x, q.y)}.` : 'Draw around the middle. Your code finds the pixels.';
  };

  const row = html(el, '<p class="slots">Every dot moved <span></span> <b class="x">right</b> and <span></span> <b class="y">up</b></p>');
  const holders = row.querySelectorAll('span');
  const boxes = ['x', 'y'].map((k, i) => scrubber(holders[i], { label: i ? 'How far up' : 'How far right', min: 0, max: i ? 360 : 480, value: 0, onChange: (v) => { add[k] = v; look(); } }));
  const note = html(el, '<p class="readout" hidden></p>');
  const [next, wipe] = html(el, '<div class="controls"><button type="button" class="small" hidden>Try another screen</button><button type="button" class="small" hidden>Wipe</button></div>').children;
  Yours.game(el, () => {
    playing = true; level = 0; row.hidden = true;
    next.hidden = wipe.hidden = note.hidden = false;
    toy.box.classList.add('draws');
    toy.wake();
  });
  wipe.onclick = () => { Art.set([]); Art.keep(); toy.wake(); };
  const book = notebook(el, ['Screen', 'Every dot moved'], 'toScreen');
  const look = () => {
    const c = want();
    if (!solved && add.x === c.x && add.y === c.y) {
      solved = true; hop = CALM ? 0 : 1;
      const s = screens[level];
      book.row([`${s.name}<br>${s.w}\u00a0\u00d7\u00a0${s.h}`, `<b class="x">${add.x} right</b>, <b class="y">${add.y} up</b>`], { call: [{ x: 0, y: 0 }], want: { x: s.w / 2, y: s.h / 2 }, screen: [s.w, s.h] });
      if (level < screens.length - 1) next.hidden = false;
      else book.ask('Any screen', '<b class="x">half the width</b> right,<br><b class="y">half the height</b> up');
    }
    boxes[0].set(add.x); boxes[1].set(add.y);
    toy.wake();
  };
  next.onclick = () => {
    if (playing) { level = (level + 1) % screens.length; return toy.wake(); }
    level++; solved = false; next.hidden = true; look();
  };
  const snap = (v, c) => (Math.abs(v - c) < 5 ? c : Math.round(v));
  toy.handle({
    label: 'The face', main: true, off: () => playing, at: () => at(add.x, add.y),
    move(x, y) { add.x = snap(clamp((x - x0) / S, 0, 480), want().x); add.y = snap(clamp((y0 - y) / S, 0, 360), want().y); look(); },
    nudge(dx, dy) { add.x = clamp(add.x + dx * 10, 0, 480); add.y = clamp(add.y - dy * 10, 0, 360); look(); },
  });
  // The pen leaves a dot every 9 pixels.
  let tip = { x: 0, y: 0 };
  const put = (p) => {
    tip = { x: Math.round(clamp(p.x, -want().x, want().x)), y: Math.round(clamp(p.y, -want().y, want().y)) };
    Art.set([...(Art.dots || []), tip].slice(-400));
    toy.wake();
  };
  toy.handle({
    label: 'Pen', main: true, off: () => !playing, at: () => at(tip.x + want().x, tip.y + want().y),
    move(x, y) {
      const p = { x: (x - x0) / S - want().x, y: (y0 - y) / S - want().y }, from = pen;
      if (!from) return put(pen = p);
      const far = Math.hypot(p.x - from.x, p.y - from.y);
      for (let d = 9; d <= far; d += 9) put(pen = { x: mix(from.x, p.x, d / far), y: mix(from.y, p.y, d / far) });
    },
    drop() { pen = null; Art.keep(); },
    nudge(dx, dy) { put({ x: tip.x + dx * 9, y: tip.y - dy * 9 }); Art.keep(); },
  });
};

// ---------- 5. Sides of a line ----------

// The side of a crate that is also in the viewer of chapter 5, measured in squares from its bottom left corner.
const SIDE = { a: [0, 0], b: [0, 3], c: [3, 4], d: [3, 0], far: [[4, 2.82], [4, 0]] };

// Walk around a triangle. On every side the yellow arrow starts as a copy of the line. It takes its two parts along
// when you turn it, so a quarter turn shows where they go. The squares are those of `field`, seen from above.
// What is on the left of a finished side stays dark, so in the end only the triangle is left.
FIGURES.steer = (el) => {
  const U = 33, at = ([x, y]) => [195 + x * U, 258 - y * U], from = (x, y) => [(x - 195) / U, (258 - y) / U];
  const corners = [SIDE.a, SIDE.b, SIDE.c], names = ['a', 'b', 'c'], QUARTER = Math.PI / 2;
  let level = 0, solved = false, close = 0, turn = 0; // turn: how far the arrow is turned clockwise from the line
  const line = (k = level) => { const [s, e] = [corners[k], corners[(k + 1) % 3]]; return [e[0] - s[0], e[1] - s[1]]; };
  const turned = ([x, y]) => (solved ? [y, -x] : [x * Math.cos(turn) + y * Math.sin(turn), y * Math.cos(turn) - x * Math.sin(turn)]);
  const plus = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const score = (n, s, [x, y]) => Math.round(n[0] * (x - s[0]) + n[1] * (y - s[1]));
  const LAST = 1; // two lines are enough to see the rule
  const finished = () => level === LAST && solved;
  const gone = (p) => { for (let k = 0; k < (finished() ? 3 : level); k++) { const [x, y] = line(k); if (score([y, -x], corners[k], p) < 0) return k + 1; } return 0; };

  const toy = makeToy(el, 480, 296, 'Numbered squares around one side of a crate, a line along its edge, and a yellow arrow that decides which squares are green', (g, dt) => {
    close = glide(close, finished() ? 1 : 0, dt, 1.4);
    const s = corners[level], b = line(), n = turned(b), last = finished();
    g.font = `700 ${Math.max(12, 10 / toy.k)}px 'Atkinson Hyperlegible Next', system-ui`; g.textAlign = 'center';
    for (let i = -6; i <= 9; i++) for (let j = -2; j <= 8; j++) {
      const [x, y] = at([i, j]), out = gone([i, j]), v = score(n, s, [i, j]);
      if (out && out <= level) continue;
      g.globalAlpha = out ? 1 - close : 1;
      g.fillStyle = css(scoreRgb(v), 0.92); g.fillRect(x - U / 2 + 1, y - U / 2 + 1, U - 2, U - 2);
      g.fillStyle = v ? '#ffffffb0' : '#2a2140'; g.fillText($n(v, 0), x, y + 4);
    }
    g.globalAlpha = 1;
    // the crate
    toy.poly([SIDE.d, SIDE.c, ...SIDE.far].map(at), null, '#e8c08cc0', 2);
    toy.poly([SIDE.a, SIDE.b, SIDE.c, SIDE.d].map(at), null, '#e8c08c', 2);
    if (close > 0) { g.globalAlpha = close; toy.poly(corners.map(at), INK.sun, INK.paper, 2.5); g.globalAlpha = 1; }
    if (!last) {
      const far = b.map((v) => v * 20), up = turned([0, b[1]]), [A, B, tip] = [s, plus(s, b), plus(s, n)].map(at);
      toy.line(at(plus(s, far.map((v) => -v))), at(plus(s, far)), '#ffffffa0', 2, [7, 7]);
      toy.arrow(A, B, INK.paper, 5);
      // its two parts, up and across, turn along with it
      const knee = at(plus(s, up));
      for (const [p, q, color] of [[A, knee, INK.y], [knee, tip, INK.x]]) { toy.line(p, q, INK.bg, 9); toy.line(p, q, color, 5); }
      toy.arrow(A, tip, INK.bg, 8); toy.arrow(A, tip, INK.sun, 4);
      toy.dot(tip, 8, INK.sun);
    }
    corners.forEach((c, k) => { const q = at(c); toy.dot(q, k === level && !last ? 7 : 5, INK.paper); toy.label(names[k], q[0] + [-14, -14, 14][k], q[1] + [16, -4, -6][k]); });
    return close > 0 && close < 1;
  });
  const note = html(el, '<p class="readout tall"></p>');
  const next = html(html(el, '<div class="controls"></div>'), '<button type="button" class="small" hidden>Around the corner</button>');
  const book = notebook(el, ['Line', 'Arrow to the right']);
  const way = ([x, y]) => (x ? `${Math.abs(x)} ${x > 0 ? 'right' : 'left'}` : `${Math.abs(y)} ${y > 0 ? 'up' : 'down'}`);
  const show = () => {
    const [x, y] = line();
    const became = [[[0, y], [y, 0], 'y'], [[x, 0], [0, -x], 'x']].filter(([p]) => p[0] || p[1]).map(([p, q, c]) => `<b class="${c}">${way(p)}</b> became <b class="${c}">${way(q)}</b>`).join(', ');
    if (finished()) el.parentNode.querySelector('figcaption').textContent = 'The third side works the same way, and then only the triangle is left.';
    note.innerHTML = finished() ? `${became}.` : solved ? `A quarter turn: ${became}.` : `You walk from ${names[level]} to ${names[(level + 1) % 3]}.`;
    toy.wake();
  };
  const solve = () => {
    const [x, y] = line();
    solved = true;
    book.row([`${names[level]} to ${names[(level + 1) % 3]}: ${vec(x, y)}`, `(<b class="y">${$n(y)}</b>, <b class="x">${$n(-x)}</b>)`]);
    if (level === LAST) book.ask('(<b class="x">x</b>, <b class="y">y</b>)', '(<b class="y">y</b>, <b class="x">\u2212x</b>)<br><small>Up becomes right. Right becomes down, and down is a minus.</small>');
    if (level < LAST) { next.hidden = false; setTimeout(() => { if (!next.hidden) next.click(); }, 2600); } // the second line is what shows the rule
  };
  next.onclick = () => { next.hidden = true; level++; turn = 0; solved = false; show(); };
  const spin = (v) => {
    if (solved) return;
    turn = Math.atan2(Math.sin(v), Math.cos(v));
    if (Math.abs(turn - QUARTER) < 0.09) solve();
    show();
  };
  toy.handle({
    label: 'The yellow arrow', main: true, off: () => solved,
    at: () => { const n = turned(line()), k = Math.min(1, 3.4 / Math.hypot(...n)); return at(plus(corners[level], n.map((v) => v * k))); },
    move(x, y) { const [i, j] = from(x, y), s = corners[level], b = line(); if (Math.hypot(i - s[0], j - s[1]) > 0.4) spin(Math.atan2(b[1], b[0]) - Math.atan2(j - s[1], i - s[0])); },
    nudge(dx, dy) { spin(turn + (dx + dy) * 0.1); },
  });
  show();
};

// ---------- 6. Filling triangles ----------

// Clockwise corners, measured like the canvas (y down), so "right of the line" is a plus.
const rightOf = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;

// The small screen of both drawings in this chapter, and the crate on it. Its corners go through the same steps as in chapters 2 and 3.
const TINY = {
  C: 12, NX: 40, NY: 23,
  middle: (i) => [(i % 40 + 0.5) * 12, (Math.floor(i / 40) + 0.5) * 12],
  crate: (angle, moved = []) => CRATE.points.map(([x, y, z], i) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)], away = z * c - x * s + 5.2, [mx, my] = moved[i] || [0, 0];
    return [232 + ((x * c + z * s) / away) * 385 + mx, 146 - ((y + 0.25) / away) * 385 + my];
  }),
  triangles: CRATE.faces.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]),
  color: (k) => `hsl(${[334, 24, 205, 260, 45, 150][k >> 1]} ${k % 2 ? 62 : 75}% ${k % 2 ? 55 : 66}%)`,
  // Which triangle paints this pixel?
  owner(P, p) {
    for (let k = 11; k >= 0; k--) { const [a, b, c] = TINY.triangles[k].map((v) => P[v]); if (rightOf(a, b, p) && rightOf(b, c, p) && rightOf(c, a, p)) return k; }
    return -1;
  },
  // Where the reader painted, measured along two sides of the triangle, so their paint turns with the crate.
  painted: new Set(),
  spot([a, b, c], p) {
    const by = (q, r) => (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0]);
    const u = by(p, c) / by(b, c), v = by(b, p) / by(b, c);
    return u >= 0 && v >= 0 && u + v <= 1 ? `${Math.round(u * 9)} ${Math.round(v * 9)}` : '';
  },
};

// Be the renderer: paint one triangle of a crate by hand, and find out how long a whole picture would take.
// Then a loop does the rest. The pixels you painted stay in the picture.
FIGURES.byhand = (el) => {
  const { C, NX, NY, middle, triangles } = TINY, PICTURE = 28000; // about the number of pixels in the three crates
  const P = TINY.crate(0.75), T = triangles[0].map((v) => P[v]), all = Array.from({ length: NX * NY }, (_, i) => i);
  const owner = all.map((i) => TINY.owner(P, middle(i))), inside = (i) => owner[i] === 0, total = all.filter(inside).length;
  let cell = 14 * NX + 15, paint = new Map(), mine = new Set(), wrong = 0, spent = 0, stroke = 0, sweep = -1; // sweep: the pixel the loop is at
  const toy = makeToy(el, 480, NY * C, 'A crate of lines over a grid of pixels. Paint the pixels inside its marked triangle.', (g, dt) => {
    let moving = false;
    if (sweep >= 0) {
      const to = Math.min(all.length, sweep + Math.max(1, Math.ceil(dt * 420)));
      for (; sweep < to; sweep++) if (!mine.has(sweep)) { if (owner[sweep] >= 0) paint.set(sweep, 0.3); else paint.delete(sweep); }
      if (sweep >= all.length) { sweep = -2; report(); }
      moving = true;
    }
    for (const i of all) {
      const [x, y] = middle(i), v = paint.get(i);
      g.fillStyle = INK.cell; g.fillRect(x - C / 2 + 0.5, y - C / 2 + 0.5, C - 1, C - 1);
      if (v === undefined) continue;
      if (v > 0) { // right: pops in and stays
        const k = glide(v, 1, dt, 14), r = (C / 2 - 0.5) * k; paint.set(i, k); if (k < 1) moving = true;
        g.fillStyle = mine.has(i) ? INK.sun : TINY.color(owner[i]); g.fillRect(x - r, y - r, 2 * r, 2 * r);
      } else { // wrong: shows itself, then washes off
        const k = v + dt * 1.4;
        if (k >= 0) paint.delete(i); else { paint.set(i, k); moving = true; }
        g.fillStyle = `rgba(255,138,112,${-k * 0.8})`; g.fillRect(x - C / 2 + 0.5, y - C / 2 + 0.5, C - 1, C - 1);
      }
    }
    if (sweep !== -2) for (const [a, b] of CRATE.edges) toy.line(P[a], P[b], '#d6a06888', 2);
    if (sweep === -1) {
      toy.poly(T, null, INK.paper, 3);
      const m = middle(cell); // the pixel under your finger, and the spot that counts
      g.strokeStyle = INK.paper; g.lineWidth = 2.5; g.strokeRect(m[0] - C / 2, m[1] - C / 2, C, C);
      toy.dot(m, 2, INK.paper);
    } else if (sweep >= 0) { // the loop at work, one row after the other
      const [x, y] = middle(sweep), light = g.createLinearGradient(0, y - 40, 0, y);
      light.addColorStop(0, '#ffffff00'); light.addColorStop(1, '#ffffff30');
      g.fillStyle = light; g.fillRect(0, y - 40, 480, 40 + C / 2);
      toy.dot([x, y], 7, INK.paper);
    }
    return moving;
  });
  const note = html(el, '<p class="readout"></p>');
  const buttons = html(el, '<div class="controls"><button type="button" class="small" hidden>Let a loop do the rest</button></div>');
  const report = () => {
    if (mine.size + wrong > 8) buttons.firstChild.hidden = false; // you know the feeling by now
    const hours = ((spent / mine.size) * PICTURE) / 3600;
    const slow = hours >= 1 ? `${$n(hours, 1)} hours` : `${Math.max(1, Math.round(hours * 60))} minutes`;
    const speed = `At your speed, one picture takes <b>${slow}</b>.`;
    note.innerHTML = sweep === -2 ? `The loop asked all ${all.length} pixels, for every triangle.${mine.size ? ' The yellow ones are yours.' : ''}`
      : !mine.size ? `${total} pixels to go.` : mine.size === total ? `All ${total}! ${speed}` : `<b>${mine.size}</b> of ${total} pixels${wrong ? `, ${wrong} washed off` : ''}. ${speed}`;
    buttons.firstChild.style.visibility = sweep === -1 ? '' : 'hidden';
    buttons.firstChild.classList.toggle('play', mine.size === total && sweep === -1);
  };
  const reset = () => { paint = new Map(); mine = new Set(); TINY.painted.clear(); wrong = spent = 0; sweep = -1; report(); toy.wake(); };
  buttons.firstChild.onclick = () => { for (const i of paint.keys()) if (!mine.has(i)) paint.delete(i); sweep = 0; report(); toy.wake(); };
  const touch = (i) => {
    const now = performance.now();
    if (sweep !== -1) return;
    spent += clamp((now - stroke) / 1000, 0.05, 1.5); // pauses to read don't count
    stroke = now;
    cell = i;
    if (paint.get(i) === undefined) { if (inside(i)) { paint.set(i, 0.3); mine.add(i); TINY.painted.add(TINY.spot(T, middle(i))); } else { paint.set(i, -1); wrong++; } }
    report();
  };
  toy.handle({
    label: 'Your brush', main: true, off: () => sweep !== -1, at: () => middle(cell),
    move: (x, y) => { const i = clamp(Math.floor(y / C), 0, NY - 1) * NX + clamp(Math.floor(x / C), 0, NX - 1); if (i !== cell || paint.get(i) === undefined) touch(i); },
    nudge: (dx, dy) => touch(clamp(Math.floor(cell / NX) + dy, 0, NY - 1) * NX + clamp((cell % NX) + dx, 0, NX - 1)),
  });
  toy.box.classList.add('paints');
  reset();
};

// Start with a screen full of pixels and make three cuts. What survives is a triangle, and behind the
// pixels stood a crate. After that the whole crate is painted the same way, and you can turn it around.
FIGURES.cuts = (el) => {
  const { C, NX, NY, middle, triangles, color } = TINY, H = NY * C;
  const cut = [false, false, false], names = ['a', 'b', 'c'];
  const cells = Array.from({ length: NX * NY }, (_, i) => ({ i, at: middle(i), size: 1, on: true }));
  let falling = [], angle = 0.75, shown = angle, whole = false, moved = [[0, 0], [0, 0], [0, 0]];
  let owners = null, told = '';

  const corners = () => TINY.crate(shown, moved);
  // Which triangle paints this pixel? With one triangle, only the cuts made so far count.
  const ownerOf = (P, p) => {
    if (!whole) return triangles[0].every((v, k) => !cut[k] || rightOf(P[v], P[triangles[0][(k + 1) % 3]], p)) ? 0 : -1;
    return TINY.owner(P, p);
  };
  // The same question for the reader's insideTriangle. Only pixels in the box around a triangle are asked, as in the renderer.
  const askMine = (P) => {
    if (!cut.every(Boolean)) return;
    const flat = ([x, y]) => ({ x, y: H - y }), calls = [], about = [];
    triangles.forEach((t, k) => {
      if (!whole && k) return;
      const q = t.map((v) => P[v]), [xs, ys] = [q.map((v) => v[0]), q.map((v) => v[1])], f = q.map(flat);
      for (const { i, at: [x, y] } of cells) if (x > Math.min(...xs) - C && x < Math.max(...xs) + C && y > Math.min(...ys) - C && y < Math.max(...ys) + C) { calls.push([...f, flat([x, y])]); about.push([i, k]); }
    });
    mine.ask(calls, about);
  };

  const toy = makeToy(el, 480, H, 'A screen full of pixels, and a triangle to cut out of it', (g, dt) => {
    shown = CALM ? angle : glide(shown, angle, dt, 16);
    const P = corners(), Q = triangles[0].map((v) => P[v]), key = [whole, cut, P].join();
    if (key !== told) { told = key; owners = null; askMine(P); }
    let moving = shown !== angle, count = 0;
    g.fillStyle = INK.bg; g.fillRect(0, 0, 480, H);
    const faces = triangles.map((t) => rightOf(...t.map((v) => P[v])));
    if (!whole) for (const [m, n] of CRATE.edges) toy.line(P[m], P[n], '#d6a068', 2.5); // behind the pixels
    for (const cell of cells) {
      const [x, y] = cell.at, k = owners ? owners[cell.i] : ownerOf(P, [x, y]);
      if (k < 0) {
        if (cell.on && !whole && !CALM && falling.length < 900) { // pushed off to the left of the side that cut it
          const lost = [0, 1, 2].find((n) => cut[n] && !rightOf(Q[n], Q[(n + 1) % 3], [x, y])) ?? 0;
          const [a, b] = [Q[lost], Q[(lost + 1) % 3]], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, push = 60 + Math.random() * 110;
          falling.push({ x, y, vx: ((b[1] - a[1]) / n) * push, vy: ((a[0] - b[0]) / n) * push, r: 0, vr: Math.random() * 8 - 4 });
        }
        cell.on = false; cell.size = 0;
        continue;
      }
      cell.on = true; count++;
      cell.size = glide(cell.size, 1, dt, 16);
      if (cell.size < 1) moving = true;
      const r = (C / 2 - 0.5) * cell.size;
      g.fillStyle = k === 0 && TINY.painted.has(TINY.spot(Q, cell.at)) ? INK.sun : whole ? color(k) : INK.pink; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.fillStyle = '#c94a80';
    falling = falling.filter((f) => {
      f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.vr * dt;
      g.save(); g.translate(f.x, f.y); g.rotate(f.r); g.fillRect(-5, -5, 10, 10); g.restore();
      return f.y < 300;
    });
    if (whole) triangles.forEach((t, k) => { if (faces[k]) toy.poly(t.map((v) => P[v]), null, '#1d182966', 1.5); });
    if (!whole) Q.forEach((a, k) => {
      const b = Q[(k + 1) % 3], d = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...d) || 1;
      if (cut[k]) toy.line([a[0] - (d[0] / n) * 600, a[1] - (d[1] / n) * 600], [a[0] + (d[0] / n) * 600, a[1] + (d[1] / n) * 600], '#ffffff40', 1.5, [5, 5]);
      toy.arrow(a, [b[0] - (d[0] / n) * 9, b[1] - (d[1] / n) * 9], cut[k] ? INK.y : INK.paper, 3.5);
    });
    const m = [0, 1].map((i) => (Q[0][i] + Q[1][i] + Q[2][i]) / 3);
    if (!whole || rightOf(...Q)) Q.forEach((q, k) => { toy.dot(q, whole ? 4 : 7, INK.paper); const d = Math.hypot(q[0] - m[0], q[1] - m[1]) || 1; toy.label(names[k], q[0] + ((q[0] - m[0]) / d) * 20, clamp(q[1] + ((q[1] - m[1]) / d) * 18 + 5, 15, 268)); });
    const cuts = cut.filter(Boolean).length;
    say(whole ? 'All 12 triangles ask every pixel. Turn the crate: the ones that show their back never get a yes.'
      : cuts < 3 ? ['Something is hiding behind these pixels.', 'Two more sides.', 'One more.'][cuts]
        : count ? `<b>${count}</b> pixel${count > 1 ? 's are' : ' is'} on the right of all three.${paint.style.visibility ? ' Can you turn the crate until every pixel is gone?' : ''}`
          : rightOf(...Q) ? 'Your code paints nothing here.' : 'Nothing! From behind, a to b to c runs the other way around, so no pixel is on the right of all three.');
    if (!whole && cuts === 3 && !count) paint.style.visibility = ''; // it had its place already, so the slider doesn't move
    return moving || falling.length > 0;
  });
  const note = html(el, '<p class="readout tall"></p>');
  let said = '';
  const say = (s) => { if (s !== said) note.innerHTML = said = s; };
  const row = html(el, `<div class="controls">${[0, 1, 2].map((k) => `<button type="button" class="small" aria-pressed="false">Cut ${names[k]} \u2192 ${names[(k + 1) % 3]}</button>`).join('')}</div>`);
  const slide = html(el, `<div class="controls">${slider('toy-turn', 'Turn the crate', 0, 360, 1, 43)}<button type="button" class="small" style="visibility: hidden">Paint all 12 triangles</button></div>`);
  const input = slide.querySelector('input'), paint = slide.querySelector('button');
  const mine = askYours(el, 'insideTriangle', () => {
    owners = null;
    if (mine.values && mine.asked) { owners = cells.map(() => -1); mine.values.forEach((yes, j) => { const [i, k] = mine.asked[j]; if (yes === true && k > owners[i]) owners[i] = k; }); }
    toy.wake();
  });
  slide.hidden = true;
  const press = (k) => {
    cut[k] = !cut[k]; row.children[k].setAttribute('aria-pressed', cut[k]);
    if (cut.every(Boolean)) { slide.hidden = false; row.hidden = true; }
    toy.wake();
  };
  [...row.children].forEach((b, k) => { b.onclick = () => press(k); });
  input.oninput = () => { angle = (Number(input.value) * Math.PI) / 180; moved = [[0, 0], [0, 0], [0, 0]]; toy.wake(); };
  paint.onclick = () => { whole = !whole; paint.textContent = whole ? 'Only one triangle' : 'Paint all 12 triangles'; toy.wake(); };
  // A tap on a side makes that cut too.
  toy.tap = (x, y) => {
    const Q = corners(), far = [0, 1, 2].map((k) => { const [a, b] = [Q[k], Q[(k + 1) % 3]], d = [b[0] - a[0], b[1] - a[1]], t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1), 0, 1); return Math.hypot(a[0] + d[0] * t - x, a[1] + d[1] * t - y); });
    const k = far.indexOf(Math.min(...far));
    if (!row.hidden && far[k] < 26) press(k);
  };
  names.forEach((name, k) => {
    const put = (x, y) => { const [px, py] = corners()[k]; moved[k] = [moved[k][0] + clamp(x, 14, 466) - px, moved[k][1] + clamp(y, 14, 258) - py]; toy.wake(); };
    toy.handle({ label: `Corner ${name}`, off: () => whole || !cut.every(Boolean), at: () => corners()[k], move: put, nudge: (dx, dy) => { const [x, y] = corners()[k]; put(x + dx * 8, y + dy * 8); } });
  });
};

// ---------- 8. Depth ----------

// The screen is a grid, but the buffer is one long list. Which slot belongs to a pixel?
FIGURES.slots = (el) => {
  const NX = 6, NY = 4, C = 27, L = 19, asks = [[3, 1], [1, 3], [4, 2]];
  const gx = 159, gy = 142, lx = 12, ly = 196; // the grid's bottom left corner, and the list's top left one
  let level = 0, slot = 0, miss = -1, solved = false, open = 0;
  const colors = ['#5b4a8c', '#7a5aa6', '#5b4a8c', '#7a5aa6'];
  const answer = () => asks[level][1] * NX + asks[level][0];
  const toy = makeToy(el, 480, 250, 'A screen of 6 by 4 pixels, and a list with 24 slots.', (g, dt) => {
    open = glide(open, solved ? 1 : 0, dt, 7);
    const [px, py] = asks[level];
    for (let i = 0; i < NX * NY; i++) {
      const [x, y] = [i % NX, Math.floor(i / NX)];
      const before = solved && y < py, along = solved && y === py && x < px;
      const color = before ? LOOK.y : along ? LOOK.x : colors[y];
      for (const [left, top, size] of [[gx + x * C, gy - (y + 1) * C, C - 2], [lx + i * L, ly, L - 2]]) {
        g.globalAlpha = before || along ? 0.35 + 0.65 * open : 1;
        g.fillStyle = color; g.fillRect(left, top, size, size === L - 2 ? 26 : size);
        g.globalAlpha = 1;
      }
    }
    const cell = (x, y, color) => { g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(gx + x * C, gy - (y + 1) * C, C - 2, C - 2); };
    if (miss >= 0) cell(miss % NX, Math.floor(miss / NX), INK.dim);
    g.fillStyle = INK.pink; g.fillRect(gx + px * C, gy - (py + 1) * C, C - 2, C - 2);
    cell(px, py, INK.paper);
    if (solved) { g.fillStyle = INK.pink; g.fillRect(lx + slot * L, ly, L - 2, 26); }
    for (let x = 0; x < NX; x++) toy.label(x, gx + (x + 0.5) * C - 1, gy + 16, INK.x);
    for (let y = 0; y < NY; y++) toy.label(y, gx - 12, gy - (y + 0.5) * C + 4, INK.y);
    g.strokeStyle = INK.paper; g.lineWidth = 3; g.strokeRect(lx + slot * L - 1, ly - 1, L, 28);
    toy.label(`slot ${slot}`, clamp(lx + (slot + 0.5) * L, 34, 446), ly - 10);
    if (open > 0.3) {
      if (py) toy.label(`${py} full row${py > 1 ? 's' : ''} of 6`, lx + (py * NX * L) / 2, ly + 43, INK.y);
      toy.label(`${px} more`, lx + (py * NX + px / 2) * L + 4, ly + 43, INK.x);
    }
    return open !== (solved ? 1 : 0);
  });
  const note = html(el, '<p class="readout"></p>');
  const next = html(html(el, '<div class="controls"></div>'), '<button type="button" class="small" hidden>Next pixel</button>');
  const book = notebook(el, ['Pixel', 'Slot']);
  const say = () => {
    note.innerHTML = solved ? `Slot ${slot}: ${asks[level][1]} full row${asks[level][1] > 1 ? 's' : ''} of 6, then ${asks[level][0]} more.`
      : miss >= 0 ? `Slot ${miss} belongs to pixel ${vec(miss % NX, Math.floor(miss / NX))}. We want ${vec(...asks[level])}.`
        : `The list holds the bottom row first, then the row above it. Which slot is pixel ${vec(...asks[level])}?`;
    toy.wake();
  };
  const check = () => {
    if (solved) return;
    if (slot === answer()) {
      solved = true; miss = -1; next.hidden = level === asks.length - 1;
      const [x, y] = asks[level];
      book.row([vec(x, y), `<b>${slot}</b>`]);
      if (level === asks.length - 1) book.ask('(<b class="x">x</b>, <b class="y">y</b>), rows WIDTH long', '<b class="y">y</b> * WIDTH + <b class="x">x</b>');
    } else miss = slot;
    say();
  };
  next.onclick = () => { level++; solved = false; open = 0; next.hidden = true; say(); };
  const put = (i) => { if (!solved) { slot = clamp(i, 0, NX * NY - 1); miss = -1; } };
  const h = toy.handle({ label: 'The slot. Press Enter to choose it', main: true, off: () => solved, at: () => [lx + (slot + 0.5) * L - 1, ly + 13], move: (x) => put(Math.floor((x - lx) / L)), nudge: (dx) => put(slot + dx), drop: check });
  h.button.onclick = check;
  say();
};
