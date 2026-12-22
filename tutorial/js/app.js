// Pages, progress and the viewer.
{
  const KEY = 'rasterizer-tutorial';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const main = document.getElementById('main');
  const nav = document.getElementById('nav');

  // saved[id] = { code: what is in the editor, passed: the last version that passed all checks }
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode: progress lasts until reload */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* same */ } };
  const passed = (c) => Boolean(saved[c.id]?.passed);

  const crateTexture = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      resolve(g.getImageData(0, 0, img.width, img.height));
    };
    img.onerror = () => resolve(null);
    img.src = CRATE_IMAGE;
  });

  // ---------- viewer ----------

  let stopPage = () => {};

  // Shows one scene. load(parts) swaps the code; the clock and camera carry on.
  function makeViewer(canvas, state) {
    const g = canvas.getContext('2d');
    let runner = null;
    let alive = true;
    let last = 0;
    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(0.1, (now - last) / 1000 || 0);
      last = now;
      if (!state.paused) state.t += dt;
      state.update?.(dt);
      runner?.frame({ chapter: state.chapter, scene: state.scene, t: state.t, camera: state.camera, distance: state.distance });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return {
      async load(parts, check, on = {}) {
        const texture = await crateTexture;
        if (!alive) return;
        runner?.stop();
        runner = new Runner(parts, { chapter: state.chapter, check, monkey: MONKEY, texture }, {
          ...on,
          frame: (pixels) => g.putImageData(new ImageData(pixels, 480, 360), 0, 0),
        });
      },
      stop() { alive = false; runner?.stop(); },
    };
  }

  // Chapters before n use the reader's own passing code, or ours if they skipped ahead.
  const partsBefore = (n) => CHAPTERS.slice(0, n - 1).map((c) => ({ names: c.names, code: saved[c.id]?.passed || c.solution }));
  const solutions = () => CHAPTERS.map((c) => ({ names: c.names, code: c.solution }));
  const freshState = (more) => ({ t: calm ? 1 : 0, paused: calm, camera: { position: { x: 0, y: 0, z: 0 } }, distance: 4, ...more });

  // ---------- navigation ----------

  function drawNav(current) {
    nav.innerHTML = CHAPTERS.map((c, i) => `<a href="#${c.id}" class="${passed(c) ? 'done' : ''}" ${c.id === current ? 'aria-current="page"' : ''} title="${c.title}"><span>${i + 1}</span>${c.step}</a>`).join('');
    nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function fillFigures() {
    for (const el of main.querySelectorAll('[data-fig]')) FIGURES[el.dataset.fig](el);
  }

  // ---------- pages ----------

  function startPage() {
    const next = CHAPTERS.find((c) => !passed(c)) || CHAPTERS[0];
    const begun = CHAPTERS.some(passed);
    main.innerHTML = `
<section class="hero">
  <div>
    <h1>Build a 3D renderer from scratch</h1>
    <p>Nine short chapters. In each one you read a little, write one or two small JavaScript functions, and see the result right away. By the end your own code draws this picture, pixel by pixel.</p>
    <p>You need to know how to write a function. For math, plus, minus, times and divide are enough.</p>
    <a class="button" href="#${next.id}">${begun ? 'Continue with chapter ' + (CHAPTERS.indexOf(next) + 1) : 'Start chapter 1'}</a>
  </div>
  <canvas width="480" height="360" role="img" aria-label="A monkey head and two crates on a checkered floor"></canvas>
</section>
<section class="toc">
  <h2>What you'll build</h2>
  <ol>${CHAPTERS.map((c) => `<li><a href="#${c.id}">${c.title}</a>${passed(c) ? ' <span class="tick">done</span>' : ''}</li>`).join('')}</ol>
  <p>Every chapter uses the functions you wrote before it. Your code is saved in this browser.</p>
</section>`;
    const viewer = makeViewer(main.querySelector('canvas'), freshState({ chapter: 9, scene: 'everything' }));
    viewer.load(solutions(), false);
    stopPage = viewer.stop;
  }

  function finishPage() {
    const missing = CHAPTERS.filter((c) => !passed(c));
    main.innerHTML = `
<section class="hero">
  <div>
    <h1>${missing.length ? 'Almost there' : 'You built a 3D renderer'}</h1>
    <p>${missing.length ? `This picture still uses our version of ${missing.map((c) => `<a href="#${c.id}">${c.step}</a>`).join(', ')}. Finish those and it's all yours.` : 'Every pixel here was placed by functions you wrote. Graphics cards do these same steps, just on thousands of pixels at once.'}</p>
    <p>Click the picture and use the arrow keys to walk around.</p>
  </div>
  <canvas width="480" height="360" tabindex="0" aria-label="Your renderer. Arrow keys move the camera."></canvas>
</section>
<section class="toc">
  <h2>The whole journey of a point</h2>
  <pre class="use">const world = localToWorld(corner, object);  // place it in the world
const view  = worldToView(world, camera);    // move the world around the camera
const flat  = project(view);                 // far things get small
const pixel = toScreen(flat);                // measure from the corner

// then, for every pixel p in every triangle a, b, c
if (insideTriangle(a, b, c, p) &amp;&amp; isClosest(x, y, depth, depthBuffer)) {
  const { u, v } = pixelUV(weights, a, b, c);
  setPixel(p, textureColor(u, v) * brightness(normal, toLight));
}</pre>
  <h2>Where to go next</h2>
  <ul>
    <li>Turn the camera: spin the world with <code>rotateY</code> inside <code>worldToView</code>, after subtracting the position.</li>
    <li>Smooth shading: one normal per corner, blended like u and v.</li>
    <li>Look up matrices. They pack the moving and spinning from chapters 3 and 4 into one multiplication.</li>
  </ul>
  <h2>Your code</h2>
  <button type="button" class="small" id="copy">Copy all</button>
  <pre class="mine"></pre>
</section>`;
    const code = CHAPTERS.map((c, i) => `// Chapter ${i + 1}: ${c.title}${passed(c) ? '' : ' (our version)'}\n${saved[c.id]?.passed || c.solution}`).join('\n\n');
    main.querySelector('.mine').innerHTML = highlight(code);
    const copy = main.querySelector('#copy');
    copy.onclick = () => navigator.clipboard.writeText(code).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Select the text below to copy it'; });
    const canvas = main.querySelector('canvas');
    const state = freshState({ chapter: 9, scene: 'everything' });
    const release = steer(canvas, [], state);
    const viewer = makeViewer(canvas, state);
    viewer.load(partsBefore(10), false);
    stopPage = () => { viewer.stop(); release(); };
  }

  // Arrow keys on the canvas, or hold a button, to move the camera.
  function steer(canvas, buttons, state) {
    const held = new Set();
    const moves = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['z', 1], ArrowDown: ['z', -1] };
    const press = (key) => { held.add(key); state.drift = false; };
    canvas.addEventListener('keydown', (e) => { if (moves[e.key]) { e.preventDefault(); press(e.key); } });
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
      for (const key of held) {
        const [axis, sign] = moves[key];
        p[axis] = clamp(p[axis] + sign * dt * 2.2, axis === 'x' ? -4 : -4, axis === 'x' ? 4 : 5);
      }
    };
    return () => { removeEventListener('keyup', up); removeEventListener('pointerup', clear); removeEventListener('pointercancel', clear); };
  }

  function chapterPage(c) {
    const n = CHAPTERS.indexOf(c) + 1;
    const next = CHAPTERS[n];
    const view = VIEWS[n];
    const skipped = CHAPTERS.slice(0, n - 1).filter((k) => !passed(k));
    const mine = (saved[c.id] ||= { code: c.starter });
    main.innerHTML = `
<div class="chapter">
  <article>
    <h1>${n}. ${c.title}</h1>
    ${c.lesson}
  </article>
  <section class="work" aria-label="Exercise">
    <div class="scroller">
    <div class="viewer">
      <div class="bar">
        ${view.scenes.length > 1 ? `<div class="tabs" role="group" aria-label="Scene">${view.scenes.map(([id, label], i) => `<button type="button" data-scene="${id}" aria-pressed="${i === 0}">${label}</button>`).join('')}</div>` : '<span>Viewer</span>'}
        <button type="button" id="goal" aria-pressed="false">Show the goal</button>
        <button type="button" id="pause">${calm ? 'Play' : 'Pause'}</button>
      </div>
      <div class="stage"><canvas width="480" height="360" ${view.camera ? 'tabindex="0" aria-label="Viewer. Arrow keys move the camera."' : 'role="img" aria-label="Viewer showing what your code draws"'}></canvas><p class="flag" hidden>This is the goal, drawn with our code</p></div>
      ${view.distance ? `<div class="controls">${slider('distance', 'Distance', 2.5, 14, 0.1, 4)}</div>` : ''}
      ${view.camera ? '<div class="pad"><span>Move the camera</span><button type="button" data-move="ArrowLeft">Left</button><button type="button" data-move="ArrowRight">Right</button><button type="button" data-move="ArrowUp">Forward</button><button type="button" data-move="ArrowDown">Back</button></div>' : ''}
      ${skipped.length ? `<p class="skipped">Not finished yet, so using our version: ${skipped.map((k) => `<a href="#${k.id}">${k.step}</a>`).join(', ')}</p>` : ''}
    </div>
    <div class="editor"></div>
    <div id="help"></div>
    </div>
    <div class="dock">
    <div id="result" aria-live="polite"></div>
    <div class="actions">
      <button type="button" class="button" id="run">Run</button>
      <span class="keys">or Ctrl + Enter</span>
      <button type="button" class="small" id="hint">Hint</button>
      <button type="button" class="small" id="solution">Show solution</button>
      <button type="button" class="small" id="reset">Start over</button>
    </div>
    </div>
  </section>
</div>`;
    fillFigures();

    const get = (id) => main.querySelector('#' + id);
    const result = get('result');
    const canvas = main.querySelector('canvas');
    const state = freshState({ chapter: n, scene: view.scenes[0][0], drift: Boolean(view.drift) });
    const release = view.camera ? steer(canvas, main.querySelectorAll('[data-move]'), state) : () => {};
    const viewer = makeViewer(canvas, state);
    const editor = new Editor(main.querySelector('.editor'), {
      onChange: (code) => { mine.code = code; save(); },
      onRun: () => run(true),
    });
    editor.value = mine.code;

    let logs = [];
    const printLogs = () => logs.length ? `<pre class="logs">${escapeHtml(logs.join('\n'))}</pre>` : '';

    // checking = false on page load: draw with the code as it is, without grading it.
    function run(checking) {
      setGoal(false);
      logs = [];
      editor.mark(null);
      const code = editor.value;
      const parts = [...partsBefore(n), { names: c.names, code, mine: true }];
      viewer.load(parts, checking, {
        log: (t) => { logs.push(t); const box = result.querySelector('.logs'); if (box) box.textContent = logs.join('\n'); else result.insertAdjacentHTML('beforeend', printLogs()); },
        checks: (checks) => {
          if (!checking) return;
          const ok = checks.every((k) => k.ok);
          const first = checks.find((k) => !k.ok); // one problem at a time
          const half = c.parts && !ok && (checks.indexOf(first) >= c.parts.first || first.state === 'part 2');
          if (ok) {
            mine.passed = code;
            save();
            drawNav(c.id);
            if (view.passScene) showScene(view.passScene);
          }
          // Part 2 still holds the starter code, so don't call it wrong yet.
          const bare = (text) => text.replace(/\/\/.*$/gm, '').replace(/\s+/g, '');
          const waiting = half && (first.state === 'next' || (c.parts.second && bare(code).includes(bare(c.parts.second))));
          if (half && !waiting && view.passScene) showScene(view.passScene);
          result.innerHTML = `
<ul class="checks">${ok ? `<li class="ok"><b>Pass</b><span>All ${checks.length} checks</span></li>` : `${half ? `<li class="ok"><b>Part 1</b><span>Done! ${c.parts.done}</span></li>` : ''}<li class="no"><b>${half ? 'Part 2' : 'Not yet'}</b><span>${waiting ? 'Not started yet. Keep reading.' : `${escapeHtml(first.label)}<em>${escapeHtml(first.detail)}</em>${half ? '' : `<small>${checks.filter((k) => k.ok).length} of ${checks.length} checks pass</small>`}`}</span></li>`}</ul>
${ok ? `<div class="won"><p>${c.done}</p><a class="button" href="#${next ? next.id : 'finish'}">${next ? `Next: ${next.title}` : 'See what you built'}</a></div>` : ''}${printLogs()}`;
          showResult();
        },
        error: (message, line) => {
          editor.mark(line);
          const bare = message.match(/^([xyz]) is not defined/);
          if (bare) message += `. Did you mean point.${bare[1]}?`;
          result.innerHTML = `<p class="error"><b>${line ? `Line ${line}:` : "That didn't work."}</b> ${escapeHtml(message)}</p>${printLogs()}`;
          showResult();
        },
      });
    }

    // Bring the picture back into view on wide screens, the verdict on narrow ones.
    function showResult() {
      const behavior = calm ? 'auto' : 'smooth';
      if (matchMedia('(min-width: 961px)').matches) main.querySelector('.scroller').scrollTo({ top: 0, behavior });
      else result.scrollIntoView({ block: 'nearest', behavior });
    }

    const goal = get('goal');
    function setGoal(on) {
      goal.setAttribute('aria-pressed', on);
      goal.textContent = on ? 'Back to mine' : 'Show the goal';
      main.querySelector('.flag').hidden = !on;
    }
    goal.onclick = () => {
      if (goal.getAttribute('aria-pressed') === 'true') return run(false);
      setGoal(true);
      viewer.load(solutions(), false);
    };
    get('pause').onclick = (e) => { state.paused = !state.paused; e.target.textContent = state.paused ? 'Play' : 'Pause'; };
    for (const b of main.querySelectorAll('[data-scene]')) b.onclick = () => showScene(b.dataset.scene);
    function showScene(id) {
      // The monkey looks at you at t = 0, so restart the clock when it appears.
      if (id === 'monkey' && state.scene !== id && !calm) state.t = 0;
      state.scene = id;
      for (const o of main.querySelectorAll('[data-scene]')) o.setAttribute('aria-pressed', o.dataset.scene === id);
    }
    if (view.distance) get('distance').oninput = (e) => { state.distance = Number(e.target.value); };
    get('run').onclick = () => run(true);

    let shown = 0;
    const help = get('help');
    get('hint').onclick = (e) => {
      help.insertAdjacentHTML('beforeend', `<p class="hint"><b>Hint ${shown + 1}</b> ${escapeHtml(c.hints[shown])}</p>`);
      help.lastChild.scrollIntoView({ block: 'nearest' });
      shown++;
      e.target.textContent = 'Another hint';
      e.target.disabled = shown === c.hints.length;
    };
    get('solution').onclick = (e) => {
      const open = help.querySelector('.solution');
      e.target.textContent = open ? 'Show solution' : 'Hide solution';
      if (open) return open.remove();
      help.insertAdjacentHTML('beforeend', `<div class="solution"><pre>${highlight(c.solution)}</pre></div>`);
      help.lastChild.scrollIntoView({ block: 'nearest' });
    };
    get('reset').onclick = (e) => {
      if (e.target.dataset.sure) {
        editor.value = mine.code = c.starter;
        save();
        delete e.target.dataset.sure;
        e.target.textContent = 'Start over';
        result.innerHTML = '';
        run(false);
      } else {
        e.target.dataset.sure = 1;
        e.target.textContent = 'Erase my code?';
        setTimeout(() => { if (e.target.dataset.sure) { delete e.target.dataset.sure; e.target.textContent = 'Start over'; } }, 4000);
      }
    };

    run(false);
    stopPage = () => { viewer.stop(); release(); };
  }

  function route() {
    stopPage();
    stopPage = () => {};
    const id = location.hash.slice(1);
    const c = CHAPTERS.find((k) => k.id === id);
    drawNav(id);
    if (c) chapterPage(c);
    else if (id === 'finish') finishPage();
    else startPage();
    scrollTo(0, 0);
  }

  addEventListener('hashchange', route);
  route();
}
