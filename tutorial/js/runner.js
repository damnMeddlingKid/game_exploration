// Builds a Web Worker out of the runtime plus the reader's functions, and talks to it.

const LIMIT_MS = 3000; // a frame or a check that takes longer than this is stuck

function bodyOf(fn) {
  const text = fn.toString();
  return text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'));
}

const ALL_NAMES = CHAPTERS.flatMap((c) => c.names);

// Where the statement that starts here ends: at a `;`, or without one at the end of a line that is complete.
function endOf(code, from) {
  const skip = /\/\/.*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y;
  let depth = 0, last = from; // last: just after the last character that isn't space or a comment
  for (let i = from; i < code.length; i++) {
    skip.lastIndex = i;
    const quiet = skip.exec(code)?.[0];
    if (quiet) { i += quiet.length - 1; if (quiet[0] !== '/') last = i + 1; continue; }
    const c = code[i];
    if (!depth && c === ';') return i + 1;
    if (!depth && c === '\n' && !/[=+\-*/%<>&|^?:,.!]$/.test(code.slice(from, last)) && !/^\s*[=+\-*/%<>&|^?:,.([`]/.test(code.slice(i).replace(/^\s*\/\/.*/gm, ''))) return last;
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c) && --depth < 0) return last;
    if (/\S/.test(c)) last = i + 1;
  }
  return last;
}

// Report every `const name = ...` to __see, on the same line, so the page can show its value.
// Not the ones inside a for ( ).
function watched(code) {
  const spots = [];
  for (const m of code.matchAll(/(?<![\w.])(?:const|let|var)\s+(\w+)\s*=(?!=)/g)) {
    if (/for\s*\(\s*$|\/\/.*$/.test(code.slice(0, m.index))) continue;
    const at = endOf(code, m.index + m[0].length), line = code.slice(0, at).split('\n').length;
    spots.push([at, `;__see(${line}, ${m[1]});`]);
  }
  spots.sort((a, b) => b[0] - a[0]);
  const out = spots.reduce((text, [at, more]) => text.slice(0, at) + more + text.slice(at), code);
  try { new Function(out); return out; } catch { return code; } // this only reads it, nothing runs
}

// Safari has its own words for the same mistakes.
const inPlainWords = (message) => (/Assignment to constant|assign to readonly property/.test(message) ? 'A const can\'t change. Use let instead.'
  : message.replace(/Can't find variable: (\w+)/, '$1 is not defined'));

// Safari hides what went wrong in a worker behind "Script error". So read the code once more, here, to find the mistake.
function mistakeIn(code) {
  const read = (text) => { try { new Function(text); } catch (e) { return e; } return null; }; // this only reads it, nothing runs
  const e = read(code);
  if (e?.name !== 'SyntaxError') return null;
  const line = e.line - read(')').line + 1; // Safari counts from a few lines higher
  return { text: `SyntaxError: ${e.message}`, line: line >= 1 && line <= code.split('\n').length ? line : null };
}

// What console.log shows for a value. JSON alone would turn NaN into null.
function say(v) {
  if (typeof v !== 'object' || v === null) return String(v);
  try { return JSON.stringify(v, (_, k) => (typeof k === 'number' && !Number.isFinite(k) ? String(k) : k)); } catch { return String(v); }
}

// parts: [{ names: ['toScreen'], code: '...', mine: true }]. `mine` marks the code in the editor.
// size = 4 makes a picture 4 times as wide and high: only the three constants change, the functions don't.
function buildSource(parts, size = 1) {
  let source = `'use strict';\n${bodyOf(runtimeHead).replace(/(WIDTH|HEIGHT|ZOOM) = (\d+)/g, (_, name, n) => `${name} = ${n * size}`)}\n`;
  // Keep the first few console.log lines of the current exercise, drop the rest.
  source += `let __logs = 0;\n${say}\nconst console = new Proxy({}, { get: () => (...a) => { if (__logs++ < 20) self.postMessage({ type: 'log', text: a.map(say).join(' ').slice(0, 500) }); } });\n`;
  source += 'let __seen = null; const __see = (line, value) => { if (__seen) __seen[line] = value; };\n';
  // The right functions too, so the picture can show where things should be.
  source += `var ${ALL_NAMES.join(', ')};\nconst __truth = (function () {\n${CHAPTERS.map((c) => c.solution).join('\n')}\nreturn { ${ALL_NAMES.join(', ')} };\n})();\n`;
  source += `function __swap(next) { const old = { ${ALL_NAMES.join(', ')} }; ({ ${ALL_NAMES.join(', ')} } = next); return old; }\n`;
  source += `const __yours = () => ({ ${ALL_NAMES.join(', ')} });\n`;
  let mineStart = 0;
  let mineEnd = 0;
  parts.forEach(({ names, code, mine }, i) => {
    source += `let __part${i};\ntry { __part${i} = (function () {\n`;
    if (mine) mineStart = source.split('\n').length;
    source += mine ? watched(code) : code;
    if (mine) mineEnd = source.split('\n').length;
    source += `\nreturn { ${names.map((n) => `${n}: typeof ${n} === 'function' ? ${n} : undefined`).join(', ')} };\n})(); } catch (e) { self.postMessage({ type: 'error', message: String(e?.message || e), stack: String(e?.stack || '') }); throw e; }\n`;
    source += names.map((n) => `var ${n} = __part${i}.${n};\n`).join('');
  });
  return { source: source + bodyOf(runtimeTail), mineStart, mineEnd };
}

class Runner {
  // on: { checks, frame, error, log }
  constructor(parts, start, on) {
    const { source, mineStart, mineEnd } = buildSource(parts, start.size);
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
      const hidden = (!e.message || /^Script error/.test(e.message)) && (mistakeIn(parts.find((p) => p.mine)?.code || '') || { text: 'SyntaxError: The code can\'t be read', line: null });
      const line = hidden ? hidden.line : inside ? e.lineno - mineStart + 1 : null;
      const text = hidden ? hidden.text : String(e.message).replace(/^Uncaught /, '');
      this.fail(line || !text.includes('SyntaxError') ? text : `${text}. Check that every { and ( has a matching } and ).`, line);
    };
    this.send({ type: 'start', ...start });
  }

  send(message) {
    this.busy = true;
    this.wait();
    this.worker.postMessage(message);
  }

  wait() {
    const start = performance.now();
    this.timer = setTimeout(() => {
      // A sleeping laptop or a hidden tab isn't an endless loop.
      if (document.hidden || performance.now() - start > LIMIT_MS + 1000) this.wait();
      else this.fail('Your code ran for 3 seconds without finishing. Is there a loop that never ends?', null);
    }, LIMIT_MS);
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
      this.on.frame?.(data);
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
