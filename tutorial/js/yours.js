// Lets the drawings in a lesson use the function the reader is writing in the exercise next to it.
//
//   const ask = Yours.ask('project', onNews);   // once, when the drawing is made
//   const answers = ask([[p], [q]]);            // while drawing: a list of calls, each a list of arguments
//
// The page never runs the reader's code itself. The questions travel to the worker along with the next
// frame of the viewer, so an endless loop is stopped there like any other. `ask` gives back the last
// answers at once (null before there are any), and calls onNews when newer ones are in. An answer is null
// if that call went wrong. New code, also a what-if, is asked everything again.
//
//   askYours(el, 'dot', redraw)                 // the same for a drawing that only switches over once the function works
//   watchViewer(el, show)                       // follow what the viewer draws, frame by frame, once it works
//   Yours.game(el, start)                       // what the button next to the picture starts (`game` in VIEWS)
//   Yours.when(Yours.STARTED or Yours.WORKS, fn)
//   notebook(el, head, 'project')               // in figures.js: solved puzzles that check the reader's function

const Yours = {
  STARTED: 1, // the code is no longer the starter code
  WORKS: 2, // it has passed once
  phase: 0, name: '', questions: new Map(), waiting: [], games: {}, watchers: [], onPlay: null,

  // ---------- for the page ----------

  page(name) { Object.assign(this, { phase: 0, name, questions: new Map(), waiting: [], games: {}, watchers: [], onPlay: null }); },
  reach(phase) {
    if (phase <= this.phase) return;
    this.phase = phase;
    this.waiting = this.waiting.filter((w) => (w.phase <= phase ? (w.fn(), false) : true));
  },
  pending() { return [...this.questions.values()].filter((q) => q.calls && q.answered !== q.version && (!q.ready || q.ready())).map(({ id, version, name, screen, calls }) => ({ id, version, name, screen, calls })); },
  receive(list = []) {
    for (const { id, version, answers } of list) {
      const q = this.questions.get(id);
      if (q) { Object.assign(q, { answers, answered: version }); q.onNews?.(answers, version); }
    }
  },
  watch(trace) { if (trace && this.phase >= this.WORKS) for (const w of this.watchers) if (w.seen) w.show(trace); },
  changed() { for (const q of this.questions.values()) q.answered = -1; },

  // ---------- for the drawings ----------

  when(phase, fn) { if (this.phase >= phase) fn(); else this.waiting.push({ phase, fn }); },
  // screen: [width, height], to pretend that the screen has another size
  ask(name, onNews, screen) {
    const q = { id: this.questions.size, name, onNews, screen, version: 0, answered: -1, answers: null };
    this.questions.set(q.id, q);
    return (calls, on = screen) => {
      const text = JSON.stringify([calls, on]);
      if (text !== q.text) { Object.assign(q, { text, calls, screen: on }); q.version++; }
      return q.answers;
    };
  },
  game(el, start) {
    let open = false;
    this.games[el.dataset.fig] = () => {
      if (open) return;
      open = true;
      html(el.querySelector('.stage3d, .toy'), `<p class="runs">runs on your <b>${this.name}</b></p>`);
      this.onPlay?.();
      start();
    };
  },
};

// The picture the reader drew in chapter 1: dots measured from the middle. It is on their crates from then on.
const Art = {
  KEY: 'rasterizer-tutorial-drawing',
  dots: null, // null: they drew nothing, so the face is used
  set(dots) { this.dots = dots.length ? dots : null; },
  keep() { try { localStorage.setItem(this.KEY, JSON.stringify(this.dots)); } catch { /* private mode */ } },
  // At most n of its dots, on the front of a crate that goes from -1 to 1.
  onCrate(n) {
    const dots = this.dots || FACE, size = Math.max(120, ...dots.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
    const step = Math.max(1, dots.length / n);
    return Array.from({ length: Math.min(n, dots.length) }, (_, i) => dots[Math.floor(i * step)]).map((p) => [(p.x / size) * 0.8, (p.y / size) * 0.8, -1]);
  },
};
try {
  const dots = JSON.parse(localStorage.getItem(Art.KEY));
  if (Array.isArray(dots) && dots.length && dots.every((p) => Number.isFinite(p?.x) && Number.isFinite(p.y))) Art.dots = dots;
} catch { /* same */ }

// The face from chapter 1. Its last three dots are the eyes and the nose.
const FACE = [
  ...Array.from({ length: 40 }, (_, i) => ({ x: 120 * Math.cos((i / 40) * 6.2832), y: 120 * Math.sin((i / 40) * 6.2832) })),
  ...Array.from({ length: 13 }, (_, i) => ({ x: 70 * Math.cos(3.5 + i * 0.215), y: 70 * Math.sin(3.5 + i * 0.215) })),
  { x: -42, y: 40 }, { x: 42, y: 40 }, { x: 0, y: 0 },
];
const xyzOf = ([x, y, z]) => ({ x, y, z });
const listOf = (p) => p && [p.x, p.y, p.z];

function whenSeen(el, thing) {
  new IntersectionObserver(([e]) => { thing.seen = e.isIntersecting; }, { rootMargin: '80px' }).observe(el);
  return thing;
}

// mine.ask(calls, about) asks, mine.values has the answers. `about` is anything the drawing wants
// back with them (as mine.asked), such as which pixels it asked about.
function askYours(el, name, redraw) {
  const badge = html(el.querySelector('.toy, .stage3d'), `<p class="runs" hidden>runs on your <b>${name}</b></p>`);
  let q = null;
  const asks = new Map(); // version -> about: a drawing that moves has asked again before the answer is back
  const mine = whenSeen(el, {
    values: null, asked: undefined, sent: null,
    ask(calls, about) { mine.sent = { version: ++q.version, about }; asks.set(q.version, about); q.calls = calls; },
  });
  Yours.ask(name, (answers, version) => {
    mine.values = answers.some((a) => a === null) ? null : answers;
    if (mine.values) mine.asked = asks.get(version);
    for (const v of asks.keys()) if (v < version) asks.delete(v);
    badge.hidden = !mine.values;
    redraw();
  });
  q = [...Yours.questions.values()].at(-1);
  q.ready = () => mine.seen && Yours.phase >= Yours.WORKS;
  return mine;
}
function watchViewer(el, show) { Yours.watchers.push(whenSeen(el, { show })); }
