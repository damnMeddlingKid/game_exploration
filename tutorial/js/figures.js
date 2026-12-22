// The interactive drawings inside the lessons. Each one is FIGURES.name(element).
// y goes up in every lesson, so each figure flips it in its own small mapping function.

const FIGURES = {};
const $n = (n, digits = 2) => String(Number(n.toFixed(digits))).replace('-', '\u2212');

const svg = (w, h, label, body) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
const line = (a, b, cls = '', more = '') => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${cls}" ${more}/>`;
const dot = (p, r = 6, cls = 'f-ink') => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" class="${cls}"/>`;
const text = (p, s, cls = '', anchor = 'start') => `<text x="${p[0]}" y="${p[1]}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
const poly = (pts, cls = '', more = '') => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" class="${cls}" ${more}/>`;
function arrow(a, b, cls = 's-ink') {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const head = [0.45, -0.45].map((d) => [b[0] - 12 * Math.cos(t + d), b[1] - 12 * Math.sin(t + d)]);
  return line(a, [b[0] - 6 * Math.cos(t), b[1] - 6 * Math.sin(t)], cls + ' thick') + poly([b, ...head], cls.replace('s-', 'f-'));
}

// Drag anywhere in the drawing; `move` receives coordinates in viewBox units.
function draggable(holder, move) {
  const go = (e) => {
    const box = holder.querySelector('svg');
    const r = box.getBoundingClientRect();
    move(((e.clientX - r.left) / r.width) * box.viewBox.baseVal.width, ((e.clientY - r.top) / r.height) * box.viewBox.baseVal.height);
  };
  holder.classList.add('drag');
  holder.addEventListener('pointerdown', (e) => { holder.setPointerCapture(e.pointerId); go(e); });
  holder.addEventListener('pointermove', (e) => { if (holder.hasPointerCapture(e.pointerId)) go(e); });
}

const slider = (id, label, min, max, step, value) =>
  `<label class="slider" for="${id}">${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A slider that also plays by itself. Stops for people who ask for less motion.
function player(el, id, label, seconds, draw, still = 0.2) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const row = document.createElement('div');
  row.className = 'controls';
  row.innerHTML = `<button type="button" class="small">${calm ? 'Play' : 'Pause'}</button>${slider(id, label, 0, 1, 0.001, still)}`;
  el.append(row);
  const button = row.querySelector('button');
  const input = row.querySelector('input');
  let playing = !calm;
  let last = 0;
  const set = (on) => { playing = on; button.textContent = on ? 'Pause' : 'Play'; };
  button.onclick = () => set(!playing);
  input.oninput = () => { set(false); draw(Number(input.value)); };
  draw(still);
  requestAnimationFrame(function tick(now) {
    if (!el.isConnected) return;
    if (playing && last) {
      input.value = (Number(input.value) + (now - last) / 1000 / seconds) % 1;
      draw(Number(input.value));
    }
    last = now;
    requestAnimationFrame(tick);
  });
}

// ---------- 1. screen ----------

FIGURES.screen = (el) => {
  const W = 480, H = 330, x0 = 60, y0 = 290, s = 0.75; // 480 x 360 pixels drawn at 0.75
  let p = { x: 120, y: 80 };
  el.innerHTML = '<div class="canvas"></div>';
  const holder = el.firstChild;
  const map = (x, y) => [x0 + x * s, y0 - y * s];
  const draw = () => {
    const c = map(240, 180);
    const q = map(p.x + 240, p.y + 180);
    const right = p.x > 90;
    holder.innerHTML = svg(W, H, 'The screen with a draggable point, showing its position from the center and from the corner',
      `<rect x="${x0}" y="${y0 - 270}" width="360" height="270" class="screen"/>` +
      line(map(0, 180), map(480, 180), 'guide') + line(map(240, 0), map(240, 360), 'guide') +
      line(c, [q[0], c[1]], 's-x thick') + line([q[0], c[1]], q, 's-y thick') +
      dot(c, 4, 'f-paper') + text([c[0] - 8, c[1] + 20], 'center', 't-paper', 'end') +
      dot(map(0, 0), 5, 'f-ink') + text([x0 - 4, y0 + 22], 'pixel (0, 0)') + text([x0 + 360, y0 + 22], '480 wide', '', 'end') +
      `<text transform="translate(${x0 - 12} ${y0 - 135}) rotate(-90)" text-anchor="middle">360 high</text>` +
      dot(q, 9, 'f-pink') +
      text([q[0] + (right ? -14 : 14), q[1] - 14], `pixel (${p.x + 240}, ${p.y + 180})`, 't-paper bold', right ? 'end' : 'start'));
    note.innerHTML = `From the center: <b class="x">${$n(p.x)}</b> across, <b class="y">${$n(p.y)}</b> up. <br>As a pixel: <b class="x">${$n(p.x)} + 240 = ${p.x + 240}</b>, <b class="y">${$n(p.y)} + 180 = ${p.y + 180}</b>.`;
  };
  const note = document.createElement('p');
  note.className = 'readout';
  el.append(note);
  draw();
  draggable(holder, (x, y) => {
    p = { x: clamp(Math.round((x - x0) / s) - 240, -240, 239), y: clamp(Math.round((y0 - y) / s) - 180, -180, 179) };
    draw();
  });
};

// ---------- 2. projection ----------

FIGURES.axes = (el) => {
  const o = [150, 170];
  const box = (x, y, z) => [o[0] + (x + 0.9) * 50 + (z + 0.9) * 62, o[1] + (x + 0.9) * 10 - (y - 1) * 50 - (z + 0.9) * 26];
  const pts = [[0,0,1],[1,0,1],[1,1,1],[0,1,1],[0,0,2],[1,0,2],[1,1,2],[0,1,2]].map((p) => box(...p));
  el.innerHTML = '<div class="canvas">' + svg(480, 230, 'Three axes from your eye: x to the right, y up, z forward',
    arrow(o, [o[0] + 110, o[1] + 22], 's-x') + text([o[0] + 118, o[1] + 34], 'x: right', 'x bold') +
    arrow(o, [o[0], 40], 's-y') + text([o[0] - 10, 34], 'y: up', 'y bold', 'middle') +
    arrow(o, [o[0] + 290, o[1] - 122], 's-z') + text([o[0] + 215, 34], 'z: away from you', 'z bold') + text([o[0] + 232, o[1] + 34], 'a crate') +
    [[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7],[0,1],[1,2],[2,3],[3,0]].map(([a, b]) => line(pts[a], pts[b], 's-soft')).join('') +
    dot(o, 9, 'f-pink') + text([o[0] - 14, o[1] + 26], 'your eye, at (0, 0, 0)', '', 'middle')) + '</div>';
};

FIGURES.projection = (el) => {
  const W = 480, H = 260, eye = [40, 215], unit = 52, tall = 2;
  el.innerHTML = '<div class="canvas"></div><p class="readout"></p>' + '<div class="controls">' + slider('fig-far', 'Move the tree', 2, 8, 0.1, 4) + '</div>';
  const [holder, note] = [el.children[0], el.children[1]];
  const draw = (z) => {
    const X = (d) => eye[0] + d * unit;
    const Y = (h) => eye[1] - h * unit;
    const hit = tall / z;
    holder.innerHTML = svg(W, H, 'Side view: light from a tree to the eye crosses a window one step in front of the eye',
      line([10, eye[1]], [W - 10, eye[1]], 's-soft') +
      line([X(1), Y(0)], [X(1), Y(2.9)], 's-ink thick') + text([X(1), Y(3.05)], 'window, 1 step away', '', 'middle') +
      line(eye, [X(z), Y(tall)], 's-pink dash') +
      `<path d="M${X(z) - 17} ${Y(0.6)} L${X(z)} ${Y(tall)} L${X(z) + 17} ${Y(0.6)} Z" class="f-tree"/><rect x="${X(z) - 3}" y="${Y(0.6)}" width="6" height="${0.6 * unit}" class="f-trunk"/>` +
      line([X(1), Y(0)], [X(1), Y(hit)], 's-pink fat') + dot([X(1), Y(hit)], 5, 'f-pink') +
      dot(eye, 8, 'f-ink') + text([eye[0] - 24, eye[1] + 26], 'eye') +
      text([X(z), eye[1] + 26], `z = ${$n(z, 1)}`, 'z bold', 'middle') +
      (z < 7.2 ? text([X(z) + 24, Y(1.1)], 'y = 2', 'y bold') : text([X(z) - 24, Y(0.35)], 'y = 2', 'y bold', 'end')));
    note.innerHTML = `Height on the window: <b class="y">2</b> / <b class="z">${$n(z, 1)}</b> = <b class="pink">${$n(hit)}</b>`;
  };
  draw(4);
  el.querySelector('input').oninput = (e) => draw(Number(e.target.value));
};

// ---------- 3. local and world ----------

const topCrate = (cx, cy, r, angle, cls) => {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [cx + r * (x * Math.cos(angle) + z * Math.sin(angle)), cy - r * (z * Math.cos(angle) - x * Math.sin(angle))]);
  return poly(p, cls) + line(p[0], p[2], 's-paper') + line(p[1], p[3], 's-paper');
};
const topCamera = (x, y, cls = 'f-ink') => poly([[x - 9, y + 9], [x + 9, y + 9], [x + 9, y - 5], [x - 9, y - 5]], cls) + poly([[x - 4, y - 5], [x + 4, y - 5], [x + 10, y - 15], [x - 10, y - 15]], cls);

FIGURES.spin = (el) => {
  el.innerHTML = '<div class="pair"><div><h4>Move, then spin</h4><div class="canvas"></div></div><div><h4>Spin, then move</h4><div class="canvas"></div></div></div>';
  const [wrong, right] = el.querySelectorAll('.canvas');
  const eye = [120, 125], far = 72;
  player(el, 'fig-spin', 'Angle', 7, (t) => {
    const a = t * Math.PI * 2;
    const base = (body, you = topCamera(...eye) + text([eye[0], eye[1] + 30], 'you', '', 'middle')) => svg(240, 240, 'Seen from above', body + you);
    wrong.innerHTML = base(`<circle cx="${eye[0]}" cy="${eye[1]}" r="${far}" class="orbit"/>` + topCrate(eye[0] + far * Math.sin(a), eye[1] - far * Math.cos(a), 19, a, 'f-pink'));
    right.innerHTML = base(`<g opacity=".4">${topCrate(...eye, 19, a, 'f-wood')}</g>` + line([eye[0], eye[1] - 24], [eye[0], eye[1] - far + 28], 's-ink dash') + topCrate(eye[0], eye[1] - far, 19, a, 'f-wood') +
      text([eye[0] + 34, eye[1] + 5], '1. spin here') + text([eye[0] + 34, eye[1] - far + 5], '2. move there'),
      dot(eye, 4) + text([eye[0], eye[1] + 44], '(0, 0, 0)', '', 'middle'));
  }, 0.12);
};

FIGURES.spaces = (el) => {
  const crate = (x, y, r, a, cls) => topCrate(x, y, r, a, cls);
  el.innerHTML = '<div class="pair"><div><h4>Local space: one crate</h4><div class="canvas">' +
    svg(240, 210, 'One crate around its own center, corners at plus and minus 1',
      line([20, 105], [220, 105], 's-soft') + line([120, 10], [120, 200], 's-soft') + crate(120, 105, 48, 0, 'f-wood') + dot([120, 105], 5, 'f-ink') +
      text([174, 54], '(1, 1)') + text([66, 54], '(\u22121, 1)', '', 'end') + text([174, 166], '(1, \u22121)') + text([66, 166], '(\u22121, \u22121)', '', 'end')) +
    '</div></div><div><h4>World space: used three times</h4><div class="canvas">' +
    svg(240, 210, 'The same crate placed three times at different positions and angles',
      crate(52, 86, 16, 0.5, 'f-pink') + text([52, 128], 'at (\u22122.6, 7)', '', 'middle') + crate(120, 42, 16, 0, 'f-wood') + text([120, 84], 'at (0, 9)', '', 'middle') +
      crate(188, 86, 16, 1.1, 'f-blue') + text([188, 128], 'at (2.6, 7)', '', 'middle') + topCamera(120, 176) + text([120, 204], 'you', '', 'middle')) +
    '</div></div></div>';
};

// ---------- 4. view ----------

FIGURES.cameraLie = (el) => {
  el.innerHTML = '<div class="pair">' + ['The camera moves', 'The world moves'].map((h) => `<div><h4>${h}</h4><div class="canvas clip"></div><div class="canvas clip photo"></div></div>`).join('') + '</div><p class="readout"></p>';
  const [topA, photoA, topB, photoB] = el.querySelectorAll('.canvas');
  const note = el.querySelector('.readout');
  const crates = [{ x: -1.1, z: 4, c: 'pink' }, { x: 1.2, z: 5.6, c: 'blue' }];
  const S = 30;
  const X = (x) => 120 + x * S, Y = (z) => 205 - z * S;
  const top = (cam, shift) => svg(240, 230, 'Seen from above',
    // the floor grid is part of the world, so it moves with it
    Array.from({ length: 13 }, (_, i) => line([X(i - 6 + shift.x), 0], [X(i - 6 + shift.x), 230], 's-faint')).join('') +
    Array.from({ length: 13 }, (_, i) => line([0, Y(i - 3 + shift.z)], [240, Y(i - 3 + shift.z)], 's-faint')).join('') +
    crates.map((k) => topCrate(X(k.x + shift.x), Y(k.z + shift.z), S * 0.6, 0, 'f-' + k.c)).join('') + topCamera(X(cam.x), Y(cam.z)));
  // What the camera photographs. Only the positions relative to the camera are used.
  const photo = (cam, shift) => {
    const F = 150;
    const P = (x, y, z) => [120 + (F * x) / z, 75 - (F * y) / z];
    return svg(240, 150, 'What the camera sees', '<rect width="240" height="150" class="screen"/>' +
      [...crates].reverse().map((k) => {
        const x = k.x + shift.x - cam.x, z = k.z + shift.z - cam.z, h = 0.6;
        const side = x > 0 ? -h : h;
        return poly([P(x + side, -h, z - h), P(x + side, h, z - h), P(x + side, h, z + h), P(x + side, -h, z + h)], 'f-' + k.c + ' shade') +
          poly([P(x - h, -h, z - h), P(x - h, h, z - h), P(x + h, h, z - h), P(x + h, -h, z - h)], 'f-' + k.c);
      }).join('') + text([10, 22], 'photo', 't-paper'));
  };
  const zero = { x: 0, z: 0 };
  player(el, 'fig-lie', 'Move', 7, (t) => {
    const a = t * Math.PI * 2;
    const cam = { x: 1.3 * Math.sin(a), z: 0.8 - 0.8 * Math.cos(a) };
    const shift = { x: -cam.x, z: -cam.z };
    topA.innerHTML = top(cam, zero);
    photoA.innerHTML = photo(cam, zero);
    topB.innerHTML = top(zero, shift);
    photoB.innerHTML = photo(zero, shift);
    note.innerHTML = `Left: camera at <b class="x">x ${$n(cam.x, 1)}</b>, <b class="z">z ${$n(cam.z, 1)}</b>. Right: every crate shifted by <b class="x">x ${$n(shift.x, 1)}</b>, <b class="z">z ${$n(shift.z, 1)}</b>. Same photo.`;
  }, 0.18);
};

// ---------- 5. triangles ----------

const side = (a, b, p) => (b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1]);

// A grid with a in the middle and two points to drag: b and p. One square is one unit.
// `turned` scores p against the edge's normal instead of the edge itself.
function scoreFigure(el, turned) {
  const U = 28, O = [240, 132];
  const M = ([x, y]) => [O[0] + x * U, O[1] - y * U];
  const at = { p: turned ? [5, 1] : [5, -1], b: [2, 4] };
  el.innerHTML = '<div class="canvas clip"></div><p class="readout"></p>';
  const holder = el.firstChild;
  const label = (q, dx, dy, s, cls = '') => text([M(q)[0] + dx, M(q)[1] + dy], s, 'bold ' + cls, 'middle');
  const grid = Array.from({ length: 17 }, (_, i) => line([M([i - 8, 0])[0], 0], [M([i - 8, 0])[0], 264], 's-faint')).join('') +
    Array.from({ length: 9 }, (_, i) => line([0, M([0, i - 4])[1]], [480, M([0, i - 4])[1]], 's-faint')).join('');
  const draw = () => {
    const { p, b } = at;
    const n = turned ? [b[1], -b[0]] : b; // the arrow that p is compared with
    const v = n[0] * p[0] + n[1] * p[1];
    const far = (k, m) => M([n[0] * k - n[1] * m, n[1] * k + n[0] * m]); // k along n, m sideways
    holder.innerHTML = svg(480, 264, turned ? 'An edge, its normal, and the arrow to p' : 'The arrow to b and the arrow to p',
      poly([far(0, -20), far(0, 20), far(20, 20), far(20, -20)], 'half') + grid + line(far(0, -20), far(0, 20), 's-soft') +
      arrow(M([0, 0]), M(b), 's-ink') + (turned ? arrow(M([0, 0]), M(n), 's-sun') + label(n, 0, 20, 'normal') : '') +
      arrow(M([0, 0]), M(p), 's-pink') + dot(M(b), 9) + dot(M(p), 9, 'f-pink') + dot(M([0, 0]), 5) +
      label([0, 0], -14, 5, 'a') + label(b, -18, 5, 'b') + label(p, 18, 5, 'p'));
    const word = v > 0 ? (turned ? 'right' : 'ahead') : v < 0 ? (turned ? 'left' : 'behind') : turned ? 'on the line' : 'exactly to the side';
    const vec = (q) => `(<b class="x">${$n(q[0])}</b>, <b class="y">${$n(q[1])}</b>)`;
    el.children[1].innerHTML = `${turned ? 'Normal' : 'Arrow to b'} ${vec(n)}, arrow to p ${vec(p)}<br><b class="x">${$n(n[0])} \u00d7 ${$n(p[0])}</b> + <b class="y">${$n(n[1])} \u00d7 ${$n(p[1])}</b> = <b>${$n(v)}</b>: ${word}`;
  };
  draw();
  let grabbed = 'p';
  holder.addEventListener('pointerdown', () => { grabbed = null; });
  draggable(holder, (x, y) => {
    const near = (q) => Math.hypot(M(q)[0] - x, M(q)[1] - y);
    grabbed ||= near(at.b) < near(at.p) ? 'b' : 'p';
    const q = [clamp(Math.round((x - O[0]) / U), -8, 8), clamp(Math.round((O[1] - y) / U), -4, 4)];
    if (grabbed === 'b' && !q[0] && !q[1]) return; // an arrow needs some length
    at[grabbed] = q;
    draw();
  });
}
FIGURES.ahead = (el) => scoreFigure(el, false);
FIGURES.edge = (el) => scoreFigure(el, true);

// The arrow (2, 4) and its two parts, turning a quarter turn clockwise to (4, -2).
FIGURES.turn = (el) => {
  el.innerHTML = '<div class="canvas clip"></div>';
  const U = 32, O = [190, 150];
  player(el, 'fig-turn', 'Turn', 5, (t) => {
    const k = clamp((t - 0.2) / 0.45, 0, 1);
    const ang = (k * k * (3 - 2 * k) * Math.PI) / 2;
    const R = ([x, y]) => [O[0] + (x * Math.cos(ang) + y * Math.sin(ang)) * U, O[1] - (y * Math.cos(ang) - x * Math.sin(ang)) * U];
    const [a, c, b] = [[0, 0], [0, 4], [2, 4]].map(R);
    const mid = (p, q, dx, dy) => [(p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2 + dy + 5];
    const out = 18; // labels sit outside the corner
    const away = ([x, y]) => [x * Math.cos(ang) + y * Math.sin(ang), -(y * Math.cos(ang) - x * Math.sin(ang))];
    const l1 = away([-out, 0]), l2 = away([0, out]);
    el.firstChild.innerHTML = svg(480, 240, 'An arrow and its two parts, turning a quarter turn clockwise',
      Array.from({ length: 16 }, (_, i) => line([O[0] + (i - 5) * U, 0], [O[0] + (i - 5) * U, 240], 's-faint')).join('') + Array.from({ length: 8 }, (_, i) => line([0, O[1] + (i - 4) * U], [480, O[1] + (i - 4) * U], 's-faint')).join('') +
      (k > 0 ? `<g opacity=".35">${arrow(O, [O[0] + 2 * U, O[1] - 4 * U])}</g>` : '') + line(a, c, 's-y fat') + line(c, b, 's-x fat') + arrow(a, b, k === 1 ? 's-sun' : 's-ink') + dot(a, 5) +
      text(mid(a, c, ...l1), '4', 'y bold', 'middle') + text(mid(c, b, ...l2), '2', 'x bold', 'middle') +
      (k === 0 ? text([b[0] + 12, b[1] + 6], '2 right, 4 up', 'bold') : k === 1 ? text([b[0] + 12, b[1] + 6], '4 right, 2 down', 'bold') : ''));
  }, 0.7);
};

FIGURES.inside = (el) => {
  const A = [110, 50], B = [390, 140], C = [150, 225]; // clockwise on screen
  let p = [215, 140];
  el.innerHTML = '<div class="canvas"></div><p class="readout"></p>';
  const holder = el.firstChild;
  // Drawing coordinates have y down, so negate the sum to get the lesson's y-up answer.
  const test = (a, b) => -side(a, b, p) >= 0;
  const draw = () => {
    const r = [test(A, B), test(B, C), test(C, A)];
    const all = r.every(Boolean);
    const e = (a, b, ok) => arrow(a, b, ok ? 's-y' : 's-x');
    holder.innerHTML = svg(480, 270, 'A triangle with a draggable point tested against all three edges',
      poly([A, B, C], all ? 'f-pinksoft' : 'f-soft') + e(A, B, r[0]) + e(B, C, r[1]) + e(C, A, r[2]) +
      text([A[0] - 8, A[1] - 8], 'a', 'bold', 'end') + text([B[0] + 10, B[1] + 5], 'b', 'bold') + text([C[0] - 8, C[1] + 18], 'c', 'bold', 'end') +
      dot(p, 9, 'f-pink') + text([p[0] + 16, p[1] + 5], 'p', 'bold'));
    const word = (ok) => `<b class="${ok ? 'y' : 'x'}">${ok ? 'right' : 'left'}</b>`;
    el.children[1].innerHTML = `a\u2192b: ${word(r[0])} &nbsp; b\u2192c: ${word(r[1])} &nbsp; c\u2192a: ${word(r[2])} &nbsp; so p is <b>${all ? 'inside' : 'outside'}</b>`;
  };
  draw();
  draggable(holder, (x, y) => { p = [clamp(x, 10, 470), clamp(y, 10, 260)]; draw(); });
};

FIGURES.fill = (el) => {
  const N = 24, R = 13, U = 20;
  const A = [2.2, 11.6], B = [21.4, 7.4], C = [6.3, 1.3]; // y up, clockwise
  el.innerHTML = '<div class="canvas"></div>';
  player(el, 'fig-fill', 'Pixels tested', 9, (t) => {
    const x0 = 2, x1 = 21, y0 = 1, y1 = 11;
    const total = (x1 - x0 + 1) * (y1 - y0 + 1);
    const done = Math.floor(t * 1.15 * total);
    let cells = '', n = 0, last = null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++, n++) {
      if (n > done) break;
      const c = [x + 0.5, y + 0.5];
      const inside = side(A, B, c) >= 0 && side(B, C, c) >= 0 && side(C, A, c) >= 0;
      last = [x, y];
      cells += `<rect x="${x * U}" y="${(R - 1 - y) * U}" width="${U - 1}" height="${U - 1}" class="${inside ? 'f-pink' : 'f-soft'}"/>`;
    }
    const m = (p) => [p[0] * U, (R - p[1]) * U];
    el.firstChild.innerHTML = svg(N * U, R * U, 'Pixels in a box around the triangle are tested one by one',
      `<rect width="${N * U}" height="${R * U}" class="screen"/>` + cells +
      `<rect x="${x0 * U}" y="${(R - 1 - y1) * U}" width="${(x1 - x0 + 1) * U}" height="${(y1 - y0 + 1) * U}" class="box"/>` +
      poly([m(A), m(B), m(C)], 'outline') + (last && done < total ? `<rect x="${last[0] * U}" y="${(R - 1 - last[1]) * U}" width="${U - 1}" height="${U - 1}" class="cursor"/>` : ''));
  }, 0.55);
};

// ---------- 6. shading ----------

FIGURES.normal = (el) => {
  // A tile lying on a floor grid, seen from slightly above, with the arrow standing on it.
  const P = (x, z, y = 0) => [240 + x * 44 + z * 24, 178 - z * 26 - y * 44];
  const tile = [[-2, -1.2], [-1.4, 1.7], [2.4, -0.4]], m = [-0.3, 0];
  const grid = Array.from({ length: 9 }, (_, i) => line(P(i - 4, -2), P(i - 4, 2.4), 's-faint')).join('') + Array.from({ length: 5 }, (_, i) => line(P(-4, i - 2), P(4, i - 2), 's-faint')).join('');
  const mark = [P(m[0] + 0.45, 0), P(m[0] + 0.45, 0, 0.45), P(m[0], 0, 0.45)];
  el.innerHTML = '<div class="canvas">' + svg(480, 240, 'A triangle lying flat like a floor tile, with the normal standing straight up on it',
    grid + poly(tile.map((q) => P(...q)), 'f-wood') + arrow(P(...m), P(...m, 3.2), 's-sun') +
    `<polyline points="${mark.map((q) => q.join()).join(' ')}" class="corner"/>` + text([P(...m, 3.2)[0] + 14, P(...m, 3.2)[1] + 12], 'normal', 'bold')) + '</div>';
};

FIGURES.light = (el) => {
  el.innerHTML = '<div class="canvas"></div><p class="readout"></p><div class="controls">' + slider('fig-sun', 'Light', -180, 180, 1, 0) + slider('fig-light', 'Surface', -180, 180, 1, 37) + '</div>';
  const [sunInput, tiltInput] = el.querySelectorAll('input');
  const draw = () => {
    const rad = (input) => (Number(input.value) * Math.PI) / 180;
    // Both arrows as [right, up], each 1 long.
    const [s, n] = [sunInput, tiltInput].map((i) => [Math.sin(rad(i)), Math.cos(rad(i))]);
    const o = [170, 135];
    const at = (v, k) => [o[0] + v[0] * k, o[1] - v[1] * k];
    const along = [n[1], -n[0]];
    const corner = (k, m) => [o[0] + along[0] * k + n[0] * m, o[1] - along[1] * k - n[1] * m];
    const score = n[0] * s[0] + n[1] * s[1];
    const rgb = [236, 170, 120].map((v) => Math.round(v * (0.2 + 0.8 * Math.max(0, score)))).join(',');
    el.firstChild.innerHTML = svg(480, 270, 'A light and a tilted surface with its normal, and how bright the surface is',
      dot(at(s, 112), 14, 'f-sun') + arrow(o, at(s, 90), 's-pink') + poly([corner(-70, 0), corner(70, 0), corner(70, -13), corner(-70, -13)], 'f-wood') + arrow(o, at(n, 72), 's-sun') +
      `<rect x="340" y="70" width="110" height="110" rx="4" fill="rgb(${rgb})"/>` + text([395, 203], 'how it looks', '', 'middle') +
      text([12, 24], 'pink: toLight', 'pink bold') + text([12, 44], 'yellow: normal', 'sun bold'));
    const f = (v) => $n(v, 1);
    el.children[1].innerHTML = `normal (<b class="x">${f(n[0])}</b>, <b class="y">${f(n[1])}</b>), toLight (<b class="x">${f(s[0])}</b>, <b class="y">${f(s[1])}</b>)<br><b class="x">${f(n[0])} \u00d7 ${f(s[0])}</b> + <b class="y">${f(n[1])} \u00d7 ${f(s[1])}</b> = facing <b>${f(score)}</b>`;
  };
  sunInput.oninput = tiltInput.oninput = draw;
  draw();
};

// ---------- 7. depth ----------

FIGURES.depth = (el) => {
  const W = 9, H = 6;
  // near and far shapes with one depth each, drawn near first
  const shapes = [
    { name: 'near pink square', cls: 'f-pink', depth: 3, has: (x, y) => x >= 1 && x <= 5 && y >= 1 && y <= 4 },
    { name: 'far blue square', cls: 'f-blue', depth: 7, has: (x, y) => x >= 4 && x <= 7 && y >= 0 && y <= 3 },
  ];
  el.innerHTML = `<div class="pair"><div><h4>Screen</h4><div class="canvas"></div></div><div><h4>Depth buffer</h4><div class="canvas"></div></div></div><p class="readout"></p>
    <div class="controls"><button type="button" class="small" id="fig-depth-next">Draw the pink square</button><label class="check" for="fig-depth-on"><input type="checkbox" id="fig-depth-on" checked> Use the depth buffer</label></div>`;
  const [screen, buffer] = el.querySelectorAll('.canvas');
  const note = el.querySelector('.readout');
  const button = el.querySelector('button');
  const box = el.querySelector('input');
  let step = 2;
  const draw = () => {
    const color = {}, depth = {};
    let lost = 0;
    shapes.slice(0, step).forEach((s) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y * W + x;
        if (!s.has(x, y)) continue;
        if (box.checked && s.depth >= (depth[k] ?? Infinity)) { lost++; continue; }
        color[k] = s.cls;
        depth[k] = s.depth;
      }
    });
    const grid = (cell) => { let out = ''; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out += cell(x * 26 + 3, (H - 1 - y) * 26 + 3, y * W + x); return out; };
    screen.innerHTML = svg(240, 162, 'The picture so far', grid((x, y, k) => `<rect x="${x}" y="${y}" width="25" height="25" class="${color[k] || 'screen'}"/>`));
    buffer.innerHTML = svg(240, 162, 'The saved depth of every pixel', grid((x, y, k) => `<rect x="${x}" y="${y}" width="25" height="25" class="f-soft"/>` + text([x + 12.5, y + 18], box.checked ? depth[k] ?? '\u221e' : '', depth[k] ? 'bold' : 'dim', 'middle')));
    button.textContent = ['Draw the pink square', 'Draw the blue square', 'Start again'][step];
    note.innerHTML = [
      box.checked ? 'Every slot starts at infinity: nothing has been drawn yet.' : 'No depth buffer: every pixel is simply painted over.',
      'Pink is <b>3</b> away.' + (box.checked ? ' It is nearer than infinity, so it wins everywhere and its depth is saved.' : ''),
      box.checked ? `Blue is <b>7</b> away. On ${lost} pixels the saved 3 is nearer, so blue is skipped there.` : 'Blue is <b>7</b> away, but it was drawn last, so it covers pink. Wrong!',
    ][step];
  };
  button.onclick = () => { step = (step + 1) % 3; draw(); };
  box.onchange = draw;
  draw();
};

// ---------- 8. texture ----------

FIGURES.uv = (el) => {
  const T = [[0.08, 0.1], [0.3, 0.92], [0.92, 0.35]]; // u, v of a, b, c
  const S = [[45, 190], [70, 30], [215, 130]]; // the same corners on screen
  let w = [0.12, 0.76, 0.12];
  el.innerHTML = '<div class="pair"><div><h4>Triangle on screen (drag)</h4><div class="canvas"></div></div><div><h4>Texture image</h4><div class="canvas"></div></div></div><p class="readout"></p>';
  const [left, right] = el.querySelectorAll('.canvas');
  const mix = (pts) => [0, 1].map((i) => w[0] * pts[0][i] + w[1] * pts[1][i] + w[2] * pts[2][i]);
  const M = ([u, v]) => [30 + u * 180, 200 - v * 180];
  const names = ['a', 'b', 'c'];
  const draw = () => {
    const p = mix(S), uv = mix(T);
    left.innerHTML = svg(240, 225, 'A triangle on screen with a draggable point', poly(S, 'f-soft') + S.map((s, i) => line(p, s, 's-pink', `style="stroke-width:${1 + w[i] * 9}"`) + text([s[0] + (i === 2 ? 8 : -10), s[1] + (i === 0 ? 18 : 0)], names[i], 'bold', i === 2 ? 'start' : 'end')).join('') + dot(p, 9, 'f-pink'));
    right.innerHTML = svg(240, 225, 'The matching spot in the texture', `<image href="${CRATE_IMAGE}" x="30" y="20" width="180" height="180"/>` + poly(T.map(M), 'outline') +
      T.map((t, i) => text([M(t)[0] + (i === 2 ? 6 : -2), M(t)[1] - 6], names[i], 'halo bold', i === 2 ? 'start' : 'end')).join('') + dot(M(uv), 9, 'f-pink') +
      text([30, 219], 'u = 0', 'x bold') + text([210, 219], 'u = 1', 'x bold', 'end') + text([24, 200], 'v = 0', 'y bold', 'end').replace('v = 0', '0') + text([24, 32], '1', 'y bold', 'end'));
    el.querySelector('.readout').innerHTML = `Weights: a <b>${$n(w[0])}</b>, b <b>${$n(w[1])}</b>, c <b>${$n(w[2])}</b> &nbsp; so <b class="x">u ${$n(uv[0])}</b>, <b class="y">v ${$n(uv[1])}</b>`;
  };
  draw();
  draggable(left, (x, y) => {
    const p = [x, y], total = side(S[0], S[1], S[2]);
    const raw = [side(S[1], S[2], p) / total, side(S[2], S[0], p) / total, side(S[0], S[1], p) / total].map((v) => Math.max(0, v));
    const sum = raw[0] + raw[1] + raw[2];
    w = raw.map((v) => v / sum);
    draw();
  });
};

FIGURES.halfway = (el) => {
  const eye = [130, 60], unit = 33, floor = 190;
  const X = (z) => eye[0] + z * unit;
  // Floor from z = 2 to 10, eye 2.7 units up. Halfway between the two rays on the window:
  const drop = (floor - eye[1]) / unit;
  const win = 1;
  const y = (z) => eye[1] + (drop / z) * win * unit;
  const midY = (y(2) + y(10)) / 2;
  const z = drop / ((midY - eye[1]) / unit);
  el.innerHTML = '<div class="canvas">' + svg(480, 245, 'Halfway between two points on the window is not halfway along the floor',
    line([X(2), floor], [X(10), floor], 's-ink fat') +
    line(eye, [X(2), floor], 's-soft') + line(eye, [X(10), floor], 's-soft') + line(eye, [X(z), floor], 's-pink dash') +
    line([X(win), 30], [X(win), 205], 's-ink thick') + text([X(win), 22], 'window', '', 'middle') +
    dot([X(win), y(2)], 5) + dot([X(win), y(10)], 5) + dot([X(win), midY], 6, 'f-pink') +
    dot(eye, 8) + text([eye[0] - 8, eye[1] - 14], 'eye', '', 'middle') +
    text([X(2), floor + 24], 'near edge', '', 'middle') + text([X(10) - 8, floor + 24], 'far edge', '', 'middle') +
    text([X(2), floor + 42], 'z = 2', 'z bold', 'middle') + text([X(10) - 8, floor + 42], 'z = 10', 'z bold', 'middle') +
    dot([X(z), floor], 7, 'f-pink') + text([X(z) + 12, floor - 14], '17% along', 'pink bold') +
    line([108, midY], [X(win) - 8, midY], 's-pink') + text([102, midY - 3], 'halfway on', 'pink bold', 'end') + text([102, midY + 14], 'the window', 'pink bold', 'end') +
    dot([X(6), floor], 6, 'f-ink') + text([X(6), floor + 24], 'halfway on the floor', '', 'middle')) + '</div>';
};
