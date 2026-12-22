// Builds a Web Worker out of the runtime plus the reader's functions, and talks to it.

const LIMIT_MS = 3000; // a frame or a check that takes longer than this is stuck

function bodyOf(fn) {
  const text = fn.toString();
  return text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'));
}

// parts: [{ names: ['toScreen'], code: '...', mine: true }]. `mine` marks the code in the editor.
function buildSource(parts) {
  let source = `'use strict';\n${bodyOf(runtimeHead)}\n`;
  // Keep the first few console.log lines of the current exercise, drop the rest.
  source += `let __logs = 0; const console = { log: (...a) => { if (__logs++ < 20) self.postMessage({ type: 'log', text: a.map((v) => typeof v === 'string' ? v : JSON.stringify(v)).join(' ') }); } };\n`;
  let mineStart = 0;
  let mineEnd = 0;
  parts.forEach(({ names, code, mine }, i) => {
    source += `const __part${i} = (function () {\n`;
    if (mine) mineStart = source.split('\n').length;
    source += code;
    if (mine) mineEnd = source.split('\n').length;
    source += `\nreturn { ${names.map((n) => `${n}: typeof ${n} === 'function' ? ${n} : undefined`).join(', ')} };\n})();\n`;
    source += names.map((n) => `var ${n} = __part${i}.${n};\n`).join('');
  });
  return { source: source + bodyOf(runtimeTail), mineStart, mineEnd };
}

class Runner {
  // on: { checks, frame, error, log }
  constructor(parts, start, on) {
    const { source, mineStart, mineEnd } = buildSource(parts);
    this.on = on;
    this.dead = false;
    this.busy = false;
    this.ready = false;
    this.lines = [mineStart, mineEnd];
    this.url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    this.worker = new Worker(this.url);
    this.worker.onmessage = ({ data }) => this.receive(data);
    this.worker.onerror = (e) => {
      e.preventDefault();
      // The browser reports a missing bracket past the end of the reader's code.
      const inside = e.lineno >= mineStart && e.lineno <= mineEnd;
      const line = inside ? e.lineno - mineStart + 1 : null;
      const text = String(e.message).replace(/^Uncaught /, '');
      this.fail(line ? text : `${text}. Check that every { and ( has a matching } and ).`, line);
    };
    this.send({ type: 'start', ...start });
  }

  send(message) {
    this.busy = true;
    this.timer = setTimeout(() => this.fail('Your code ran for 3 seconds without finishing. Is there a loop that never ends?', null), LIMIT_MS);
    this.worker.postMessage(message);
  }

  frame(options) {
    if (this.dead || this.busy || !this.ready) return;
    this.send({ type: 'frame', ...options });
  }

  receive(data) {
    if (this.dead) return;
    if (data.type === 'log') return this.on.log?.(data.text);
    clearTimeout(this.timer);
    this.busy = false;
    if (data.type === 'checks') {
      this.ready = true;
      this.on.checks?.(data.checks);
    } else if (data.type === 'frame') {
      this.on.frame?.(data.pixels);
    } else if (data.type === 'error') {
      this.fail(data.message, this.lineFrom(data.stack));
    }
  }

  // First line number in the stack that belongs to the reader's code.
  lineFrom(stack) {
    const [start, end] = this.lines;
    for (const m of stack.matchAll(/:(\d+):\d+/g)) {
      const n = Number(m[1]);
      if (n >= start && n <= end) return n - start + 1;
    }
    return null;
  }

  fail(message, line) {
    if (this.dead) return;
    this.stop();
    this.on.error?.(message, line);
  }

  stop() {
    this.dead = true;
    clearTimeout(this.timer);
    this.worker.terminate();
    URL.revokeObjectURL(this.url);
  }
}
