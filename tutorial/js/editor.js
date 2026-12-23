// A small code editor: a see-through textarea on top of colored text.

const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

function highlight(code) {
  const token = /(\/\/.*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|\b(function|return|const|let|var|if|else|for|while|true|false|new|of|in|null|undefined|Infinity)\b|\b(\d+(?:\.\d+)?)\b/g;
  let out = '';
  let last = 0;
  for (const m of code.matchAll(token)) {
    const kind = m[1] ? 'com' : m[2] ? 'str' : m[3] ? 'key' : 'num';
    out += escapeHtml(code.slice(last, m.index)) + `<i class="${kind}">${escapeHtml(m[0])}</i>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

class Editor {
  constructor(holder, { onChange, onRun }) {
    holder.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="code"><pre aria-hidden="true"></pre><div class="notes"></div><textarea id="code" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" aria-label="Your code. Press Escape and then Tab to leave the editor."></textarea></div><div class="notes chips"></div>';
    this.gutter = holder.querySelector('.gutter');
    this.pre = holder.querySelector('pre');
    this.area = holder.querySelector('textarea');
    [this.notes, this.chips] = holder.querySelectorAll('.notes');
    this.onChange = onChange;
    this.scrubNumbers();
    let leaving = false;
    this.area.addEventListener('input', () => { this.badLine = null; this.paint(); onChange(this.value); });
    this.area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); return; }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const at = this.area.selectionStart, num = this.numberAt(at);
        if (num) { e.preventDefault(); this.setNumber(num, e.key === 'ArrowUp' ? 1 : -1); this.area.setSelectionRange(at, at); }
        return;
      }
      if (e.key === 'Escape') { leaving = true; return; }
      if (e.key === 'Tab' && !leaving && !e.shiftKey) { e.preventDefault(); this.insert('  '); }
      if (e.key === 'Enter') {
        e.preventDefault();
        const before = this.value.slice(0, this.area.selectionStart);
        const indent = before.slice(before.lastIndexOf('\n') + 1).match(/^\s*/)[0];
        this.insert('\n' + indent + (/[{([]\s*$/.test(before) ? '  ' : ''));
      }
      if (e.key === '}') {
        const start = this.area.selectionStart;
        const from = this.value.lastIndexOf('\n', start - 1) + 1;
        const lead = this.value.slice(from, start);
        if (lead.length >= 2 && !lead.trim() && start === this.area.selectionEnd) this.area.setSelectionRange(start - 2, start);
      }
      leaving = false;
    });
  }

  // The number that covers a position in the text, if any.
  numberAt(at) {
    for (const m of this.value.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?!\w)/g))
      if (m.index <= at && at <= m.index + m[0].length) return { from: m.index, length: m[0].length, text: m[0] };
    return null;
  }

  // Replace a number by itself plus some steps. 0.25 moves by 0.01, 240 by 1.
  setNumber(num, steps) {
    const digits = (num.text.split('.')[1] || '').length;
    const next = Math.max(0, Number(num.text) + steps / 10 ** digits).toFixed(digits);
    this.area.setRangeText(next, num.from, num.from + num.length, 'preserve');
    this.paint();
    this.onChange(this.value, true);
    return next.length;
  }

  // Drag a number in the code sideways to change it.
  scrubNumbers() {
    const area = this.area;
    let grab = null;
    const under = (e) => {
      const r = area.getBoundingClientRect(), css = getComputedStyle(area);
      const g = newCanvas(1, 1).getContext('2d');
      g.font = `${css.fontSize} ${css.fontFamily}`;
      const row = Math.floor((e.clientY - r.top) / parseFloat(css.lineHeight));
      const column = (e.clientX - r.left - parseFloat(css.paddingLeft)) / g.measureText('0').width;
      const lines = this.value.split('\n');
      if (row < 0 || row >= lines.length || column > lines[row].length) return null;
      const at = lines.slice(0, row).join('\n').length + (row ? 1 : 0) + Math.floor(column);
      const num = this.numberAt(at);
      return num && at < num.from + num.length ? num : null;
    };
    area.addEventListener('pointerdown', (e) => { const num = !e.shiftKey && !area.readOnly && under(e); grab = num ? { num, x: e.clientX, y: e.clientY, length: num.length, on: false } : null; });
    area.addEventListener('pointermove', (e) => {
      if (!grab) { area.style.cursor = e.pointerType === 'mouse' && under(e) ? 'ew-resize' : ''; return; }
      const dx = e.clientX - grab.x;
      if (!grab.on && Math.abs(dx) < Math.max(4, Math.abs(e.clientY - grab.y))) return;
      if (!grab.on) { grab.on = true; area.setPointerCapture(e.pointerId); }
      e.preventDefault();
      grab.length = this.setNumber({ ...grab.num, length: grab.length }, Math.round(dx / 3));
    });
    area.addEventListener('dragstart', (e) => { if (grab) e.preventDefault(); });
    for (const type of ['mousemove', 'touchmove']) area.addEventListener(type, (e) => { if (grab?.on) e.preventDefault(); }, { passive: false });
    for (const end of ['pointerup', 'pointercancel']) area.addEventListener(end, () => { grab = null; });
  }

  // execCommand keeps the browser's undo history working; the fallback does not.
  insert(s) {
    if (document.execCommand('insertText', false, s)) return;
    this.area.setRangeText(s, this.area.selectionStart, this.area.selectionEnd, 'end');
    this.area.dispatchEvent(new Event('input'));
  }

  get value() { return this.area.value; }
  set value(v) { this.area.value = v; this.badLine = null; this.paint(); }

  // Values after the end of a line: { 3: '<b>0.5</b>' }. chips: [[line, html]], on the right. While other
  // code is on show, the lines that differ light up.
  annotate(values, chips = []) {
    const lines = this.value.split('\n');
    const own = this.own?.split('\n');
    const bands = own ? lines.flatMap((l, i) => (l === own[i] ? [] : [i + 1])) : [];
    const top = (n) => `top:${(n - 1) * 1.5}em`;
    const shape = JSON.stringify([Object.keys(values), chips, bands, lines.map((l) => l.length)]);
    if (shape !== this.shape) { // values change all the time, buttons must stay put to be clickable
      this.shape = shape;
      this.notes.innerHTML = bands.map((n) => `<i class="band" style="${top(n)}"></i>`).join('')
        + Object.keys(values).map((n) => `<span data-line="${n}" style="${top(n)};left:${(lines[n - 1] || '').length + 2}ch"></span>`).join('');
      this.chips.innerHTML = chips.map(([n, html]) => `<div style="${top(n)}">${html}</div>`).join('');
    }
    for (const el of this.notes.querySelectorAll('[data-line]')) if (el.said !== values[el.dataset.line]) el.innerHTML = el.said = values[el.dataset.line];
  }

  // Show other code for a moment, without touching the reader's. null puts theirs back.
  show(code) {
    if (code === null) { if (this.own !== undefined) this.value = this.own; this.own = undefined; } else { this.own ??= this.value; this.value = code; }
    this.area.readOnly = code !== null;
  }

  mark(line) { this.badLine = line; this.paint(); }

  // A long line makes the letters a bit smaller, so its end stays in sight. (Phones zoom in on small letters.)
  fit() {
    const holder = this.gutter.parentNode, room = holder.clientWidth - this.gutter.offsetWidth - 20;
    const long = Math.max(...this.value.split('\n').map((l) => l.length)) + 1;
    holder.style.fontSize = holder.clientWidth > 480 && !TOUCH && long * 8.45 > room ? `${Math.max(10, (14 * room) / (long * 8.45)).toFixed(1)}px` : '';
  }

  paint() {
    this.pre.innerHTML = highlight(this.value) + '\n';
    this.gutter.innerHTML = this.value.split('\n').map((_, i) => `<span${i + 1 === this.badLine ? ' class="bad"' : ''}>${i + 1}</span>`).join('');
    this.fit();
  }
}
