// What every drawing in the lessons is made of: sliders, numbers to drag, dot-product bars, the notebook.
// Each drawing is FIGURES.name(element). The 3D ones are in dioramas.js, the flat ones in toys.js.

const FIGURES = {};
const TOUCH = matchMedia('(pointer: coarse)').matches;
// Pages melt into each other, except in Safari and everything on iOS, where that can leave the page stuck.
const MELTS = Boolean(document.startViewTransition) && !('GestureEvent' in window);

// On iOS a tap first pretends to be a mouse. If anything on the page moves at that moment, as it does all the time
// here, the click never comes. So a tap makes its own click.
{
  let tap = null;
  addEventListener('touchstart', (e) => { const [t] = e.touches; tap = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: e.timeStamp, el: e.target.closest?.('button, summary, canvas, a[href^="#"]') } : null; }, { passive: true });
  addEventListener('touchend', (e) => {
    const [t] = e.changedTouches, { el } = tap || {};
    if (!el?.isConnected || el.disabled || !e.cancelable || e.timeStamp - tap.at > 800 || Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10) return;
    e.preventDefault();
    if (document.activeElement?.tagName === 'TEXTAREA' && !el.closest('.editor')) document.activeElement.blur(); // away with the keyboard
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY }));
  }, { passive: false });
}
const $n = (n, digits = 2) => String(Number(n.toFixed(digits))).replace('-', '\u2212');

const slider = (id, label, min, max, step, value) =>
  `<label class="slider" for="${id}">${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const html = (parent, s) => { parent.insertAdjacentHTML('beforeend', s); return parent.lastElementChild; };
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k); // starts and stops gently
const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
// Move `from` a bit closer to `to`. Lands exactly, so a toy knows when to stop drawing.
const glide = (from, to, dt, speed = 10) => (CALM || Math.abs(to - from) < 0.002 ? to : mix(from, to, 1 - Math.exp(-speed * dt)));
const vec = (...v) => `(${v.map((n, i) => `<b class="${'xyz'[i]}">${$n(n, 1)}</b>`).join(', ')})`;

// A number to drag sideways. set() shows a value without calling back.
function scrubber(holder, { label, min, max, value, onChange }) {
  const el = html(holder, `<span class="scrub" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}"></span>`);
  let from = null;
  const set = (v) => { value = clamp(Math.round(v), min, max); el.textContent = $n(value); el.setAttribute('aria-valuenow', value); };
  const change = (v) => { set(v); onChange(value); };
  el.addEventListener('pointerdown', (e) => { from = { x: e.clientX, value }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) change(from.value + (e.clientX - from.x)); });
  el.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 20, PageDown: -20 }[e.key];
    if (d) { e.preventDefault(); change(value + d); }
  });
  set(value);
  return { set };
}

// The parts of a dot product, laid end to end. Where the last bar stops is the score.
// `names` label the rows, for sums where nothing is ever negative: those bars start at the left edge.
function tug(el, range, names) {
  const box = html(el, `<div class="tug ${names ? 'plus' : ''}"></div>`);
  return (p, q, word, total = 'score') => {
    let from = 0;
    const at = (v) => (names ? clamp(v / range, 0, 1) * 100 : 50 + clamp(v / range, -1, 1) * 50);
    box.innerHTML = p.map((v, i) => {
      const part = v * q[i], to = from + part;
      const [lo, hi] = [Math.min(at(from), at(to)), Math.max(at(from), at(to))];
      from = to;
      const c = names ? 'x' : 'xyz'[i], digits = names ? 2 : 1;
      return `<span class="${c}">${names ? names[i] + ' ' : ''}<b>${$n(v, digits)} \u00d7 ${$n(q[i], digits)}</b></span><div><i style="left:${lo}%;width:${hi - lo}%;background:var(--${c})"></i></div>`;
    }).join('') + `<span>${total} <b>${$n(from, p.length > 2 ? 2 : 1)}</b></span><div class="sum"><i style="left:${at(from)}%"></i><em style="${at(from) > 45 ? `right:${100 - at(from)}%` : `left:${at(from)}%`}">${word}</em></div>`;
    return from;
  };
}

// Bring something new into view, but not while a finger is still dragging.
let pressing = false;
for (const [type, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) addEventListener(type, () => { pressing = on; }, true);
function reveal(el) {
  if (pressing) return addEventListener('pointerup', () => setTimeout(reveal, 0, el), { once: true });
  if (el.isConnected) el.scrollIntoView({ block: 'nearest', behavior: CALM ? 'auto' : 'smooth' });
}

// Solved puzzles, one per row. `ask` adds a last row with the answer hidden until it is pressed.
// With `name`, every solved puzzle becomes a check for the reader's function of that name: a last column shows
// what it says, live, from the moment the reader starts to write. A row then takes a test:
//   { call: [arguments], want: { y: 150 }, screen, tell(ok) }   tell replaces the usual words
function notebook(el, head, name) {
  const table = html(el, `<table class="notebook"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}${name ? `<th class="theirs">Your <code>${name}</code>${name === 'project' ? ', in pixels' : ''}</th>` : ''}</tr></thead><tbody></tbody></table>`);
  table.hidden = true;
  const compare = () => table.classList.add('tested');
  if (name) Yours.when(Yours.STARTED, compare);
  const passed = [];
  let total = null;
  const row = (cells, test) => {
    table.hidden = false;
    const tr = html(table.tBodies[0], `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}${name ? '<td class="theirs"></td>' : ''}</tr>`);
    reveal(tr);
    if (!test) return tr;
    const n = passed.push(false) - 1, { call, want, screen, tell } = test;
    Yours.ask(name, ([got]) => {
      const keys = Object.keys(want), ok = Boolean(got) && keys.every((k) => Math.abs(got[k] - want[k]) < 0.01);
      const part = (p) => wrote(keys.length > 1 ? Object.fromEntries(keys.map((k) => [k, p[k]])) : p[keys[0]]);
      const words = tell ? tell(ok) : `<b class="${ok ? 'ok' : 'no'}">${got ? part(got) : '?'}</b>${ok ? '' : ` <small>should be ${part(want)}</small>`}`;
      if (tr.said !== words) tr.lastChild.innerHTML = tr.said = words;
      passed[n] = ok;
      if (total) total.innerHTML = `<b class="${passed.every(Boolean) ? 'ok' : 'no'}">${passed.filter(Boolean).length} of ${passed.length}</b>`;
    }, screen)([call]);
    return tr;
  };
  return {
    row, compare,
    ask(first, answer, then) {
      const tr = row([].concat(first, '<button type="button" class="small">Guess the rule, then press</button>'));
      if (name) { total = tr.lastChild; Yours.changed(); }
      tr.querySelector('button').onclick = (e) => { e.target.parentNode.innerHTML = answer; then?.(); };
    },
  };
}
