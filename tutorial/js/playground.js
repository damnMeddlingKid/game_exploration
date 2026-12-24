// The last page: a scene to arrange, drawn by the reader's own code.
//
// Every crate and monkey is a button on top of the picture, as big as the thing itself: drag it over the
// floor, or use the arrow keys. A thing that meets another one climbs on top of it, so you can build towers.

const FLOOR = -1.2;
const LOW = Math.min(...MONKEY.points.map((p) => p[1])), TALL = Math.max(...MONKEY.points.map((p) => p[1])) - LOW;

// [chapter, which of its what-ifs, the end of the sentence "What if ..."]
const TWISTS = [
  ['projection', 1, 'far things didn\'t shrink?'], ['local-world', 0, 'tops turned further?'],
  ['view', 1, 'the world was round?'], ['triangles', 0, 'you only saw the backs?'], ['shading', 0, 'light had 3 steps?'],
  ['texture', 0, 'images ran 3 times as fast?'],
];

class Playground {
  // holder: a box exactly over the picture. state: what the viewer sends to the worker with every frame.
  constructor(holder, state) {
    this.holder = holder;
    this.state = state;
    this.things = [];
    this.count = 0;
    this.tools = html(holder, '<div class="tools" hidden><button type="button">Spin</button><button type="button">Remove</button></div>');
    const [spin, remove] = this.tools.children;
    spin.onclick = () => { this.chosen.spin = this.chosen.spin ? 0 : 0.8; };
    remove.onclick = () => this.remove(this.chosen);
    this.add('crate', { x: -2.4, z: 6.6, spin: 0.4 });
    this.add('crate', { x: 2.3, z: 6.2, spin: -0.4 });
    this.add('monkey', { x: 0, z: 4.6, spin: 0 });
  }

  // Without a place it falls from the sky, somewhere in sight. It lands on the floor if one of ten tries finds room.
  add(model, { x, z, spin = 0, high } = {}) {
    const { x: ex, z: ez } = this.state.camera.position;
    for (let i = 0; i < 10 && (x === undefined || this.things.some((k) => Math.hypot(k.x - x, k.z - z) < 1.7)); i++) { x = Math.random() * 4.4 - 2.2 + ex; z = 3.6 + Math.random() * 3.6 + ez; }
    const crate = model === 'crate', size = crate ? 0.75 : 0.8;
    const colors = [[226, 190, 160], [240, 120, 170], [120, 170, 240], [130, 205, 150]];
    const thing = {
      model, size, x, z, spin, angle: crate ? 0.6 * Math.random() : 0, fall: 0,
      color: crate ? [214, 170, 120] : colors[this.things.filter((k) => k.model === model).length % 4], texture: crate ? 'crate' : undefined,
      low: crate ? size : -LOW * size, tall: crate ? size * 2 : TALL * size, // from its (0, 0, 0) down to its foot, and its height
      foot: high ?? FLOOR, rank: ++this.count,
    };
    thing.button = html(this.holder, `<button type="button" class="thing" aria-label="${model}. Drag it, or move it with the arrow keys. Delete removes it."></button>`);
    this.things.push(thing);
    this.holding(thing);
    return thing;
  }

  remove(thing) {
    if (!thing) return;
    this.things = this.things.filter((k) => k !== thing);
    thing.button.remove();
    this.choose(null);
  }
  choose(thing) { this.chosen = thing; this.tools.hidden = !thing; }

  holding(thing) {
    const b = thing.button;
    let from = null;
    const pixel = (e) => { const r = this.holder.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 480 - 240, 180 - ((e.clientY - r.top) / r.height) * 360]; };
    const eye = this.state.camera.position;
    const take = () => { thing.rank = ++this.count; this.choose(thing); };
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      take();
      // Where on the screen does it touch the floor? That spot follows the pointer.
      const z = thing.z - eye.z, [px, py] = pixel(e);
      from = { dx: ((thing.x - eye.x) / z) * 300 - px, dy: ((FLOOR - eye.y) / z) * 300 - py };
    });
    b.addEventListener('pointermove', (e) => {
      if (!from) return;
      const [px, py] = pixel(e), [x, y] = [px + from.dx, py + from.dy];
      // Held over the top half of something, it goes on top of that.
      const under = this.things.find((k) => k !== thing && k.box && x > k.box[0] && x < k.box[1] && y > (k.box[2] + k.box[3]) / 2 && y < k.box[3] + 60);
      if (under) return this.move(thing, under.x, under.z);
      const z = clamp((300 * (FLOOR - eye.y)) / Math.min(-1, y), 2.4, 11); // projection, backwards
      this.move(thing, (x * z) / 300 + eye.x, z + eye.z);
    });
    for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => { from = null; });
    b.addEventListener('focus', () => this.choose(thing));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (d) { e.preventDefault(); e.stopPropagation(); if (this.things.some((k) => k.rank > thing.rank)) take(); this.move(thing, thing.x + d[0] * 0.15, thing.z + d[1] * 0.15); }
      else if (e.key === 'Delete' || e.key === 'Backspace') this.remove(thing);
    });
  }
  move(thing, x, z) { thing.x = clamp(x, -6, 6); thing.z = clamp(z, -2, 12); }

  // Whatever came later stands on top of what was there before.
  tick(dt) {
    const sorted = [...this.things].sort((a, b) => a.rank - b.rank);
    sorted.forEach((thing, i) => {
      thing.angle += thing.spin * dt;
      let ground = FLOOR;
      for (const k of sorted.slice(0, i)) if (Math.hypot(k.x - thing.x, k.z - thing.z) < (k.size + thing.size) * 0.85) ground = Math.max(ground, k.foot + k.tall);
      if (thing.foot > ground + 0.001 && !CALM) { // fall, and bounce a little
        thing.fall -= 14 * dt;
        thing.foot += thing.fall * dt;
        if (thing.foot < ground) { thing.foot = ground; thing.fall = thing.fall < -2 ? -thing.fall * 0.32 : 0; }
      } else if (thing.fall > 0) { thing.fall -= 14 * dt; thing.foot = Math.max(ground, thing.foot + thing.fall * dt); } else { thing.fall = 0; thing.foot = CALM ? ground : glide(thing.foot, ground, dt, 18); }
    });
    this.state.things = this.things.map((k) => ({ model: k.model, size: k.size, color: k.color, texture: k.texture, angle: k.angle, position: { x: k.x, y: k.foot + k.low, z: k.z } }));
  }

  // Put each button where the reader's functions put the thing.
  show(trace) {
    this.things.forEach((thing, i) => {
      const list = trace.objects[i + 1]?.points.screen; // 0 is the floor
      if (!list) return;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k < list.length; k += 3) if (list[k] === list[k]) { x0 = Math.min(x0, list[k]); x1 = Math.max(x1, list[k]); y0 = Math.min(y0, list[k + 1]); y1 = Math.max(y1, list[k + 1]); }
      [x0, x1] = [clamp(x0, 0, 480), clamp(x1, 0, 480)]; [y0, y1] = [clamp(y0, 0, 360), clamp(y1, 0, 360)];
      thing.box = [x0 - 240, x1 - 240, y0 - 180, y1 - 180]; // from the middle, like the pointer
      thing.button.hidden = !(x1 - x0 > 8 && y1 - y0 > 8);
      Object.assign(thing.button.style, { left: `${x0 / 4.8}%`, width: `${(x1 - x0) / 4.8}%`, top: `${100 - y1 / 3.6}%`, height: `${(y1 - y0) / 3.6}%`, zIndex: 1000 - Math.round(thing.z * 20) });
      if (thing === this.chosen) Object.assign(this.tools.style, { left: `${clamp((x0 + x1) / 9.6, 16, 84)}%`, top: `${clamp(100 - y1 / 3.6, 10, 90)}%` });
    });
  }
}

// The side of a crate to draw on. The pen leaves a dot every 9 steps, and the dots go through the reader's code.
function drawingPad(el) {
  const at = (p) => [150 + p.x, 150 - p.y];
  const toy = makeToy(el, 300, 300, 'The side of a crate. Draw on it.', (g) => {
    g.drawImage(CRATE_PICTURE, 0, 0, 300, 300);
    for (const p of Art.dots || []) toy.dot(at(p), 3.6, '#fff8e6');
    if (!Art.dots) toy.label('Draw here', 150, 155, INK.paper);
  });
  toy.box.classList.add('draws');
  let tip = { x: 0, y: 0 }, pen = null;
  const put = (p) => {
    tip = { x: Math.round(clamp(p.x, -120, 120)), y: Math.round(clamp(p.y, -120, 120)) };
    Art.set([...(Art.dots || []), tip].slice(-400));
    toy.wake();
  };
  toy.handle({
    label: 'Pen', main: true, at: () => at(tip),
    move(x, y) {
      const p = { x: x - 150, y: 150 - y }, from = pen;
      if (!from) return put(pen = p);
      const far = Math.hypot(p.x - from.x, p.y - from.y);
      for (let d = 9; d <= far; d += 9) put(pen = { x: mix(from.x, p.x, d / far), y: mix(from.y, p.y, d / far) });
    },
    drop() { pen = null; Art.keep(); },
    nudge(dx, dy) { put({ x: tip.x + dx * 9, y: tip.y - dy * 9 }); Art.keep(); },
  });
  html(el, '<div class="controls"><button type="button" class="small">Wipe</button></div>').firstChild.onclick = () => { Art.set([]); Art.keep(); toy.wake(); };
}

// Draws the scene once more and saves it. If the reader's code uses WIDTH, HEIGHT and ZOOM, it can draw
// a picture 4 times as wide and high. If it has plain numbers in it, the small picture is enlarged.
async function savePicture(texture, parts, moment) {
  const small = document.querySelector('.stage canvas');
  let picture = small;
  if (!parts.some((p) => ['project', 'isClosest'].includes(p.names[0]) && /\b(180|240|300|360|480)\b/.test(p.code))) {
    picture = await new Promise((done) => {
      const size = 4;
      const runner = new Runner(parts, { size, chapter: 8, check: false, monkey: MONKEY, texture }, {
        checks: () => runner.frame({ ...moment, follow: null, compare: false }),
        frame: ({ pixels }) => { runner.stop(); const c = newCanvas(480 * size, 360 * size); c.getContext('2d').putImageData(new ImageData(pixels, c.width, c.height), 0, 0); done(c); },
        error: () => done(small),
      });
    });
  }
  const out = newCanvas(1920, 1440), g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(picture, 0, 0, 1920, 1440);
  const url = URL.createObjectURL(await new Promise((done) => { out.toBlob(done); }));
  Object.assign(document.createElement('a'), { href: url, download: 'my-renderer.png' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return picture !== small;
}
