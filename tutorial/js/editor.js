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
    holder.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="code"><pre aria-hidden="true"></pre><textarea id="code" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Your code. Press Escape and then Tab to leave the editor."></textarea></div>';
    this.gutter = holder.querySelector('.gutter');
    this.pre = holder.querySelector('pre');
    this.area = holder.querySelector('textarea');
    this.onChange = onChange;
    let leaving = false;
    this.area.addEventListener('input', () => { this.badLine = null; this.paint(); onChange(this.value); });
    this.area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); return; }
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

  // execCommand keeps the browser's undo history working; the fallback does not.
  insert(s) {
    if (document.execCommand('insertText', false, s)) return;
    this.area.setRangeText(s, this.area.selectionStart, this.area.selectionEnd, 'end');
    this.area.dispatchEvent(new Event('input'));
  }

  get value() { return this.area.value; }
  set value(v) { this.area.value = v; this.badLine = null; this.paint(); }

  mark(line) { this.badLine = line; this.paint(); }

  paint() {
    this.pre.innerHTML = highlight(this.value) + '\n';
    this.gutter.innerHTML = this.value.split('\n').map((_, i) => `<span${i + 1 === this.badLine ? ' class="bad"' : ''}>${i + 1}</span>`).join('');
  }
}
