// Pages and progress.
{
  const KEY = 'rasterizer-tutorial';
  const main = document.getElementById('main');
  const nav = document.getElementById('nav');

  // saved[id] = { code: what is in the editor, passed: the last version that passed all checks }
  let saved = {};
  try {
    const found = Object.entries(JSON.parse(localStorage.getItem(KEY)) || {});
    saved = Object.fromEntries(found.filter(([, v]) => typeof v?.code === 'string' && ['string', 'undefined'].includes(typeof v.passed)));
  } catch { /* private mode: progress lasts until reload */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* same */ } };
  const passed = (c) => Boolean(saved[c.id]?.passed);

  let stopPage = () => {};
  const strip = new Strip(nav);
  const menu = document.getElementById('menu');

  // Chapters before n use the reader's own passing code, or ours if they skipped ahead.
  const partsBefore = (n) => CHAPTERS.slice(0, n - 1).map((c) => ({ names: c.names, code: saved[c.id]?.passed || c.solution }));

  function fillFigures() {
    for (const el of main.querySelectorAll('[data-fig]')) FIGURES[el.dataset.fig](el);
  }

  // ---------- pages ----------

  // The start page: one moment of one scene, cut into slices. Each slice is as far as your code will be after
  // those chapters. Point at one and it opens. The camera follows the pointer, because it's all really 3D.
  const SLICES = [
    { chapter: 3, id: 'projection', name: '1\u20133', words: 'Place every corner' },
    { chapter: 5, id: 'sides', name: '4\u20135', words: 'Fill the triangles' },
    { chapter: 6, id: 'shading', name: '6', words: 'Add light' },
    { chapter: 7, id: 'depth', name: '7', words: 'Hide what is behind' },
    { chapter: 8, id: 'texture', name: '8', words: 'Wrap images around' },
  ];

  function startPage() {
    const next = CHAPTERS.find((c) => !passed(c));
    const begun = CHAPTERS.some(passed);
    main.innerHTML = `
<section class="hero start">
  <div class="words">
    <h1>Build a 3D renderer from scratch</h1>
    <p>This picture has 172,800 pixels, and code has to find a color for every one of them. In eight short chapters you'll write that code yourself, one or two small JavaScript functions at a time.</p>
    <p>You need to know how to write a function. For math, plus, minus, times and divide are enough.</p>
    <a class="button" href="#${next ? next.id : 'finish'}">${!next ? 'See what you built' : begun ? 'Continue with chapter ' + (CHAPTERS.indexOf(next) + 1) : 'Start chapter 1'}</a>
  </div>
  <div class="slices">
    <div class="stage"><canvas width="480" height="360" role="img" aria-label="A monkey head and two crates on a checkered floor. From left to right it turns from lines into a finished picture."></canvas></div>
    <div class="names">${SLICES.map((s) => `<a href="#${s.id}" aria-label="Chapter ${s.name}: ${s.words}">${s.name}</a>`).join('')}</div>
    <p class="caption" aria-hidden="true"></p>
  </div>
</section>
<section class="toc">
  <h2>The eight chapters</h2>
  <ol>${CHAPTERS.map((c) => `<li><a href="#${c.id}">${c.title}</a>${passed(c) ? ' <span class="tick">done</span>' : ''}</li>`).join('')}</ol>
  <p>Every chapter uses the functions you wrote before it. Your code is saved in this browser.</p>
</section>`;
    const box = main.querySelector('.slices'), canvas = box.querySelector('canvas');
    const names = [...box.querySelectorAll('a')], caption = box.querySelector('.caption');
    const state = freshState({ chapter: 8, scene: 'everything', slices: [] });
    const viewer = makeViewer(canvas, state);
    Object.assign(state.camera.position, { y: 0.15, z: 1 });
    const wide = SLICES.map(() => 1);
    let open = null, look = null, clock = 0, lit = null;
    const edges = () => { const sum = wide.reduce((a, b) => a + b); let x = 0; return [0, ...wide.map((w) => (x += (w / sum) * 480))].map(Math.round); };
    const point = (e) => {
      const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 480;
      look = { x: x / 240 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
      open = clamp(edges().findIndex((edge) => edge > x) - 1, 0, 4);
    };
    canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
    canvas.addEventListener('pointermove', point);
    canvas.addEventListener('pointerdown', point);
    canvas.addEventListener('pointerleave', (e) => { look = null; if (e.pointerType !== 'touch') open = null; }); // a finger leaves its slice open
    names.forEach((a, i) => { for (const [type, v] of [['pointerenter', i], ['focus', i], ['pointerleave', null], ['blur', null]]) a.addEventListener(type, () => { open = v; }); });
    state.update = (dt) => {
      clock += dt;
      // The slices only move when you point at them. Left alone, just the titles light up, one after another.
      const show = open ?? (CALM ? 0 : Math.floor(clock / 2.2) % 5);
      wide.forEach((w, i) => { wide[i] = glide(w, i === open ? 9 : 1, dt, 5); });
      if (show !== lit) {
        lit = show;
        names.forEach((el, i) => el.classList.toggle('open', i === show));
        caption.textContent = `${show ? 'Chapter' + (show === 1 ? 's' : '') : 'Chapters'} ${SLICES[show].name}: ${SLICES[show].words.toLowerCase()}`;
      }
      const p = state.camera.position;
      p.x = glide(p.x, look ? look.x : 0, dt, 3);
      p.y = glide(p.y, 0.15 + (look ? look.y * 0.5 : 0), dt, 3);
      const at = edges();
      state.slices = SLICES.map(({ chapter }, i) => ({ chapter, from: at[i], to: at[i + 1] }));
    };
    viewer.load(partsBefore(10), false);
    stopPage = viewer.stop;
    return viewer.first;
  }

  // The finish: first a film of the whole way, with the reader's own code. It ends in the picture, and then
  // the picture is theirs to arrange (playground.js).
  function finishPage() {
    const missing = CHAPTERS.filter((c) => !passed(c));
    const codeOf = (c) => saved[c.id]?.passed || c.solution;
    main.innerHTML = `
<section class="hero finish">
  <div class="stage wide"><canvas width="480" height="360" hidden aria-label="Your renderer. Arrow keys move the camera."></canvas><div class="things"></div></div>
  <div class="words">
    <h1>${missing.length ? 'Almost there' : 'You built a 3D renderer'}</h1>
    <p>${missing.length ? `This picture still uses our version of ${missing.map((c) => `<a href="#${c.id}">${c.step}</a>`).join(', ')}. Finish those and it's all yours.` : '<span class="tour">From eight corners to a picture, and you wrote the heart of every step.</span><span class="play">It\'s yours now. First, drag the monkey onto a crate. Then carry the sun around them. And then try a what-if.</span>'}</p>
    <button type="button" class="small tour" id="skip">Go to the picture</button>
    <div class="play">
      <div class="row"><button type="button" class="small" data-add="crate">+ Crate</button><button type="button" class="small" data-add="monkey">+ Monkey</button><button type="button" class="small" id="draw" aria-expanded="false">Draw on the crates</button><button type="button" class="button" id="save">Save the picture</button></div>
      <div class="pad" hidden></div>
      <div class="twists"><span>What if</span>${TWISTS.map(([, , words], i) => `<button type="button" data-twist="${i}" aria-pressed="false">${words}</button>`).join('')}</div>
    </div>
    <pre class="part" aria-live="off" hidden></pre>
    <div class="ride"></div>
  </div>
</section>
<section class="toc">
  <h2>Your code</h2>
  <p>This is all of it. Graphics cards do these same steps, just on thousands of pixels at once.</p>
  <button type="button" class="small" id="copy">Copy all</button>
  <pre class="mine" tabindex="0" aria-label="Your code"></pre>
  <h2>Where to go next</h2>
  <ul>
    <li>Turn the camera: spin the world with <code>rotateY</code> inside <code>worldToView</code>, after subtracting the position.</li>
    <li>Smooth shading: one normal per corner, blended like u and v.</li>
    <li>Look up matrices. They pack the moving and spinning from chapters 2 and 3 into one multiplication.</li>
  </ul>
</section>`;
    const code = CHAPTERS.map((c, i) => `// Chapter ${i + 1}: ${c.title}${passed(c) ? '' : ' (our version)'}\n${codeOf(c)}`).join('\n\n');
    main.querySelector('.mine').innerHTML = highlight(code);
    const copy = main.querySelector('#copy');
    copy.onclick = () => navigator.clipboard.writeText(code).then(() => { copy.textContent = 'Copied'; }, () => { getSelection().selectAllChildren(main.querySelector('.mine')); copy.textContent = 'Selected. Now copy it'; });

    const state = freshState({ chapter: 8, scene: 'playground', t: 0, paused: false });
    const viewer = makeViewer(main.querySelector('canvas'), state);
    const hero = main.querySelector('.hero'), holder = main.querySelector('.things'), part = main.querySelector('.part');
    const ground = new Playground(holder, state);
    addSun(holder, state);

    // While you ride: the function at this stop. In the picture: the one you changed last.
    let shown, latest = null;
    const twisted = new Map(); // chapter id -> { i, code, line }
    const showCode = (stop) => {
      const stage = STAGES.find((s) => s.id === stop), id = stage?.chapter ? CHAPTERS[stage.chapter - 1].id : stop === null ? latest : stop;
      const text = stop === 'corner' ? '// 8 corners go in' : id && id !== 'eye' ? twisted.get(id)?.code || codeOf(CHAPTERS.find((c) => c.id === id)) : '';
      if (text === shown) return;
      shown = text;
      part.hidden = !text;
      part.innerHTML = highlight(text).split('\n').map((l, i) => (twisted.get(id)?.line === i + 1 ? `<mark>${l}</mark>` : l)).join('\n');
      part.classList.remove('comes'); void part.offsetWidth; part.classList.add('comes');
    };
    const ride = attachRide(viewer, state, {
      wide: true, onMove: (s, id) => { hero.classList.toggle('away', id !== null); showCode(id); },
      // The film plays once. After that you come here to play.
      first: () => { const seen = `${KEY}-film-${missing.length}`; try { if (sessionStorage.getItem(seen)) return; sessionStorage.setItem(seen, 1); } catch { /* private mode */ } ride.film(0, ride.end - 1, 0.5); },
    });
    viewer.also((trace) => ground.show(trace));
    main.querySelector('#skip').onclick = () => { ride.stopTour(); ride.go(ride.end, Math.max(1.2, (ride.end - ride.s) / 1.2)); };
    const release = steer(ride.stage.canvas, [], state);
    addStick(holder, 'Walk around', false, ({ x, y }) => { state.push = x || y ? { x, y } : null; });
    const walk = state.update;
    state.update = (dt) => {
      walk(dt);
      ground.tick(dt);
      const f = ride.window();
      if (f) Object.assign(holder.style, { left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, height: `${f.width * 0.75}px` });
    };
    for (const b of main.querySelectorAll('[data-add]')) b.onclick = () => {
      if (ground.things.length >= 12) ground.remove(ground.things[0]);
      ground.choose(ground.add(b.dataset.add, { high: 3 }));
    };

    const draw = main.querySelector('#draw'), pad = main.querySelector('.pad');
    draw.onclick = () => {
      if (!pad.firstChild) drawingPad(pad);
      pad.hidden = !pad.hidden;
      draw.setAttribute('aria-expanded', !pad.hidden);
    };

    // ---------- what if ----------
    const parts = () => CHAPTERS.map((c) => ({ names: c.names, code: twisted.get(c.id)?.code || codeOf(c) }));
    for (const b of main.querySelectorAll('[data-twist]')) b.onclick = () => {
      const [id, which] = TWISTS[b.dataset.twist], c = CHAPTERS.find((k) => k.id === id), [from, to] = WHAT_IFS[id][which];
      const on = !twisted.has(id);
      if (on) twisted.set(id, adapt(codeOf(c), from, to) || adapt(c.solution, from, to)); else twisted.delete(id);
      b.setAttribute('aria-pressed', on);
      latest = on ? id : [...twisted.keys()].pop() || null;
      const words = main.querySelector('span.play'), last = TWISTS.find(([k]) => k === latest);
      if (words) { words.own ??= words.textContent; words.textContent = last ? WHAT_IFS[last[0]][last[1]][3] : words.own; }
      showCode(null);
      viewer.load(parts(), false);
    };
    const keep = main.querySelector('#save');
    keep.onclick = async () => {
      keep.textContent = 'Drawing\u2026';
      const { t, camera, sun, things } = state;
      const big = await savePicture(await crateTexture, parts(), { chapter: 8, scene: 'playground', t, camera, distance: 4, things, sun: { toLight: sun.toLight, hidden: true } });
      keep.textContent = big ? 'Saved, in 2.7 million pixels' : 'Saved';
      setTimeout(() => { keep.textContent = 'Save the picture'; }, 3000);
    };
    viewer.load(parts(), false);
    stopPage = () => { viewer.stop(); release(); };
    return viewer.first;
  }

  // The ride, the map and the code with its numbers, all fed by one viewer.
  function attachRide(viewer, state, { wide, onMove, first, current } = {}) {
    const stage = main.querySelector('.stage');
    let ride = null;
    ride = new Ride({
      stage, row: main.querySelector('.ride'), state, wide,
      onMove: (s, id) => { state.away = id !== null; if (ride) strip.move(s, id); onMove?.(s, id); },
    });
    strip.set({ n: state.chapter, passed, ride, current });
    viewer.show(ride, (trace) => { strip.show(trace, ride.final); first?.(); first = null; });
    return ride;
  }

  // On a narrow screen the lesson and the exercise are one long page, with a bar that goes to the other one and
  // back to where you were. Wide screens show both and hide the bar.
  function addPages() {
    const bar = html(main, '<div class="pages" role="group" aria-label="Go to"><button type="button">Lesson</button><button type="button">Your code</button></div>');
    const work = main.querySelector('.work'), at = [0, null];
    const here = () => Number(work.getBoundingClientRect().top < innerHeight / 2);
    let resting = 0;
    const scrolled = () => {
      const now = here();
      [...bar.children].forEach((b, i) => b.setAttribute('aria-current', i === now));
      clearTimeout(resting);
      resting = setTimeout(() => { at[here()] = scrollY; }, 150);
    };
    [...bar.children].forEach((b, i) => {
      b.onclick = () => {
        const now = here();
        at[now] = i === now ? null : scrollY; // press it twice to go to its beginning
        if (at[i] === null) (i ? work : document.body).scrollIntoView(); else scrollTo(0, at[i]);
      };
    });
    addEventListener('scroll', scrolled, { passive: true });
    scrolled();
    // The lesson can grow while you type (its notebook tests your code). Keep the code where it is.
    const article = main.querySelector('article');
    let high = article.offsetHeight;
    const grows = new ResizeObserver(() => { const more = article.offsetHeight - high; high += more; if (bar.offsetHeight && here()) scrollBy(0, more); });
    grows.observe(article);
    return () => { removeEventListener('scroll', scrolled); grows.disconnect(); };
  }

  function chapterHtml(c, n) {
    const next = CHAPTERS[n], view = VIEWS[n];
    const skipped = CHAPTERS.slice(0, n - 1).some((k) => !passed(k));
    const wire = (cls, words) => `<div class="io ${cls}">${cls === 'in' ? `<small>${words}</small><code></code>` : `<code></code><small>${words}</small>`}</div>`;
    return `
<div class="chapter">
  <article>
    <h1>${n}. ${c.title}</h1>
    ${c.lesson}
  </article>
  <section class="work" data-n="${n}" aria-label="Exercise">
    <div class="desk">
      <div class="stage"><canvas width="480" height="360" ${view.stick === 'camera' ? 'tabindex="0" aria-label="Viewer. Arrow keys move the camera."' : 'role="img" aria-label="Viewer showing what your code draws"'}></canvas>
        <button type="button" id="pause" aria-label="Pause"></button><p class="flag" hidden></p><p class="stale" hidden>Your last version that ran</p></div>
      <div class="side">
        <div id="result" aria-live="polite"></div>
        <ul class="checks" hidden></ul>
        <div class="scenes" role="group" aria-label="More to look at" hidden></div>
        <div class="actions">
          <button type="button" class="button" id="run">Run</button>
          <a class="button" id="next" href="#${next ? next.id : 'finish'}">${next ? `Next: ${next.title.replace(/^Bonus: /, '').split(/[:?]/)[0]}` : 'See what you built'}</a>
          <button type="button" class="small" id="stuck">Stuck?</button>
        </div>
      </div>
      <p class="legend"><i class="ring"></i> where it should be <i class="got"></i> where your code puts it</p>
      <div class="ride"></div>
    </div>
    <div class="low scroller">
      <div class="bench">
        ${wire('in', `from ${view.from}`)}
        <div class="editor"></div>
        ${wire('out', `on to ${view.to}`)}
        <i class="drop" aria-hidden="true"></i>
      </div>
      <div id="help"></div>
      <button type="button" class="quiet" id="reset">Start over</button>
      ${skipped ? '<p class="skipped">The pieces with a dashed frame are ours. Yours replace them when you finish those chapters.</p>' : ''}
    </div>
  </section>
</div>`;
  }

  // The right side of the page has a mood, which decides what is visible (see "the panel" in style.css):
  //   todo     rings to hit, one task, Run
  //   wrong    the same, plus one sentence about what the picture shows
  //   won      the piece flies into the machine
  //   play     the picture is alive: Next, the ride, more scenes, and what-ifs in the code
  //   whatif   someone else's change is in the reader's code, for a moment
  function chapterPage(c) {
    const n = CHAPTERS.indexOf(c) + 1;
    const view = VIEWS[n];
    const bonus = BONUS[c.id];
    const mine = (saved[c.id] ||= { code: c.starter });
    main.innerHTML = chapterHtml(c, n);
    Yours.page(c.names.at(-1));
    fillFigures();
    const begun = () => { if (bare(mine.code) !== bare(c.starter)) Yours.reach(Yours.STARTED); };

    const get = (id) => main.querySelector('#' + id);
    const work = main.querySelector('.work');
    const stage = main.querySelector('.stage');
    const canvas = stage.querySelector('canvas');
    const result = get('result');
    const flag = main.querySelector('.flag');
    const stale = main.querySelector('.stale');
    const setFlag = (s) => { flag.hidden = !s; flag.textContent = s; };
    const setMood = (mood) => { work.dataset.mood = mood; };
    const playing = () => ['play', 'whatif'].includes(work.dataset.mood);
    const say = (html) => { result.innerHTML = `<div>${html}</div>${printLogs()}`; };

    let logs = [];
    const printLogs = () => (logs.length ? `<pre class="logs">${escapeHtml(logs.join('\n'))}</pre>` : '');
    const keepLogs = (t) => {
      logs.push(t);
      const box = result.querySelector('.logs');
      if (box) box.textContent = logs.join('\n'); else result.insertAdjacentHTML('beforeend', printLogs());
    };

    const pause = get('pause');

    // ---------- the picture ----------

    const begin = view.test || view.scenes[0][0];
    const state = freshState({ chapter: n, scene: view.first || begin, drift: Boolean(view.drift), compare: false });
    if (view.loop && !CALM) state.t = view.loop[0];
    if (view.first) state.t = 5.4; // chapter 4: the triangle is just cut out
    const viewer = makeViewer(canvas, state);
    const ride = attachRide(viewer, state, { onMove: (s, id) => main.querySelector('.work').toggleAttribute('data-away', id !== null), current: c.id });
    if (view.sun) addSun(stage, state);
    const release = steer(canvas, [], state);
    if (view.stick === 'camera') addStick(stage, 'Walk around', false, ({ x, y }) => { state.push = x || y ? { x, y } : null; if (state.push) state.drift = false; });
    if (view.stick === 'distance') {
      let speed = 0;
      addStick(stage, 'Push the crate away', true, ({ y }) => { speed = y; });
      state.update = (dt) => { state.distance = clamp(state.distance + speed * dt * 5, 2.5, 14); };
    }
    const marks = new Marks(stage, () => stage.scrollIntoView({ block: 'nearest' }));
    const legend = main.querySelector('.legend');
    if (n >= 4) legend.innerHTML = '<i class="ring"></i> the color it should have';

    // The values around and inside the reader's function, for the mark in focus. After passing: for the followed corner.
    const [inBox, outBox] = ['.in code', '.out code'].map((s) => main.querySelector(s));
    const put = (el, html) => { if (el.said !== html) el.innerHTML = el.said = html; };
    let slow = 0;
    let found = [];
    state.changed = () => { if (n > 3 || CALM) marks.changed(); }; // up to chapter 3 the dots fly along with the picture
    state.drawn = (frame) => {
      const now = performance.now(), dt = Math.min(0.1, (now - (state.before || now)) / 1000);
      state.before = now;
      if (view.loop && work.dataset.mood === 'before' && state.t > view.loop[1]) state.t = view.loop[0]; // no waiting for something to happen
      if (frame.marks && state.compare) marks.show(found = frame.marks, dt, frame.ghost);
      if (now - slow < 90) return; // numbers that change 60 times a second can't be read
      slow = now;
      const m = state.compare && found[marks.focus];
      const call = m ? m.call : frame.trace?.call;
      if (!call) return;
      put(inBox, wroteInputs(call.inputs));
      put(outBox, `<span class="${m && !m.ok ? 'bad' : 'good'}">${wrote(call.answer)}</span>${m && !m.ok ? ` <span>should be <u>${wrote(m.want)}</u></span>` : ''}`);
      annotate(call.seen);
    };

    // ---------- the code ----------

    const editor = new Editor(main.querySelector('.editor'), {
      onChange: (code, dragged) => { wake(); mine.code = code; save(); begun(); live(dragged); },
      onRun: () => run(true),
    });
    editor.value = mine.code;
    let trying = null; // the what-if on show: { code, line, i }
    let tried = 0;
    let seen = {};
    function annotate(values = seen) {
      seen = values;
      if (!stale.hidden) return editor.annotate({});
      const chips = playing() ? whatIfs.filter((w) => (trying ? trying === w : w.i <= tried)) : []; // the second comes after the first
      editor.annotate(Object.fromEntries(Object.entries(seen).map(([line, v]) => [line, wrote(v)])), chips.map((w) => [w.spot, `<button type="button" data-if="${w.i}" ${trying ? 'class="on"' : ''}>${trying ? 'put mine back' : w.question}</button>`]));
    }

    const parts = (code) => [...partsBefore(n), { names: c.names, code, mine: true }];
    const drop = main.querySelector('.drop');
    // A bit of data falls through the function. It stops at a line that doesn't work.
    function pour(line) {
      const editorTop = main.querySelector('.editor').offsetTop + 10;
      drop.classList.toggle('stuck', Boolean(line));
      drop.style.setProperty('--to', line ? `${editorTop + (line - 0.7) * parseFloat(getComputedStyle(editor.area).lineHeight)}px` : 'calc(100% - 16px)');
      drop.style.animation = 'none';
      void drop.offsetWidth;
      drop.style.animation = '';
    }

    // grade = false on page load: compare, but don't talk about it.
    function run(grade) {
      clearTimeout(timer);
      clearTimeout(nag);
      putBack(false);
      stale.hidden = true;
      logs = [];
      editor.mark(null);
      const code = editor.value;
      const on = handlers(code);
      viewer.load(parts(code), true, { ...on, checks: (checks) => { pour(); if (grade) on.checks(checks); } });
    }

    // Runs while you type. It doesn't interrupt: only when you stop for a while does it say what it sees.
    let timer = 0, nag = 0;
    function live(dragged) {
      clearTimeout(nag);
      if (dragged && timer) return; // while dragging a number, keep up a steady pace
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = 0;
        const code = editor.value;
        logs = [];
        if (!playing()) { setMood('todo'); say(task()); }
        const on = handlers(code);
        const later = (what) => { clearTimeout(nag); nag = setTimeout(what, 1500); };
        viewer.attempt(parts(code), {
          ...on,
          broken: (message, line) => { stale.hidden = false; annotate({}); pour(line || 1); later(() => on.error(message, line)); },
          checks: (checks) => {
            stale.hidden = true;
            pour();
            const half = part === 1 && c.parts && checks.slice(0, c.parts.first).every((k) => k.ok);
            if (half || checks.every((k) => k.ok)) on.checks(checks); else later(() => on.checks(checks));
          },
        });
      }, dragged ? 90 : 300);
    }

    // ---------- what the panel says ----------

    let part = 1;
    const task = () => (part === 2 ? c.parts.task : view.task);
    const bare = (text) => text.replace(/\/\/.*$/gm, '').replace(/\s+/g, '');

    function handlers(code) {
      return {
        log: keepLogs,
        checks: (checks) => {
          const first = checks.find((k) => !k.ok); // one problem at a time
          main.querySelector('ul.checks').innerHTML = checks.map((k) => `<li class="${k.ok ? 'ok' : 'no'}">${escapeHtml(k.label)}</li>`).join('');
          work.toggleAttribute('data-broken', Boolean(first && mine.passed && playing()));
          if (!first) return win(code);
          if (mine.passed && playing()) return say(`<p class="checks">${first.advice || 'That broke it. Your last working version is still in the machine.'}</p>`);
          const half = c.parts && (checks.indexOf(first) >= c.parts.first || first.state === 'part 2');
          if (half && part === 1) {
            part = 2;
            get('help').innerHTML = ''; // those hints were about part 1
            work.classList.add('cheer'); // time to enjoy part 1, without rings
            setTimeout(() => { work.classList.remove('cheer'); if (work.isConnected && !playing()) showScene(view.part2); }, CALM ? 0 : 4000);
          }
          // Part 2 still holds the starter code, so don't call it wrong yet.
          const waiting = half && (first.state === 'next' || (c.parts.second && bare(code).includes(bare(c.parts.second))));
          if (waiting) { setMood('todo'); return say(`<p class="checks good">Part 1 done. ${c.parts.done}</p><p>${c.parts.task}</p>`); }
          setMood('wrong');
          const untouched = bare(code) === bare(c.starter);
          const fine = n !== 6 && marks.items.length && marks.items.every((m) => m.ok); // the picture looks right, but isn't always
          say(untouched ? `<p class="checks">Nothing has changed yet. The TODO marks the spot.</p>`
            : `<p class="checks">${fine ? 'These spots are right, but not every case is. ' : ''}${escapeHtml(first.advice || first.label + '.')}</p>${first.advice ? '' : `<p class="detail">${escapeHtml(first.detail)}</p>`}`);
        },
        error: (message, line) => {
          editor.mark(line);
          pour(line || 1);
          message = inPlainWords(message);
          const lone = message.match(/^([xyz]) is not defined/);
          if (lone) message += `. Did you mean point.${lone[1]}?`;
          if (!playing()) setMood('wrong'); else work.toggleAttribute('data-broken', true);
          message = message.replace(/^SyntaxError: /, '');
          say(`<p class="error"><b>${line ? `Line ${line}:` : "That didn't work."}</b> ${escapeHtml(message)}</p>`);
        },
      };
    }

    // One beat: everything lands, the piece flies into the machine, the picture comes alive.
    async function win(code) {
      const first = !mine.passed;
      mine.passed = code;
      save();
      whatIfs = whatIfsFor(c, mine.passed);
      if (!first) { if (work.dataset.mood !== 'play') play(); else say(c.done); return; }
      setMood('won');
      say('<p class="checks good">That\'s it!</p>');
      if (n === 8 && !CALM) state.snap = 0; // the floor snaps straight
      const wait = (ms) => new Promise((done) => { setTimeout(done, CALM ? 0 : ms); });
      await wait(n === 8 ? 1900 : n <= 3 ? 1000 : 650);
      if (!work.isConnected) return;
      state.compare = false;
      if (view.passScene) { marks.clear(); showScene(view.passScene); }
      if (n === 5 && !CALM) state.fill = 0; // the crates turn solid, one triangle after another
      await wait(n === 5 ? 3600 : view.passScene ? 500 : 0);
      if (!work.isConnected) return;
      const hole = document.querySelector('nav .hole button');
      reach(hole);
      await flyInto(canvas, hole);
      if (!work.isConnected) return;
      strip.snap(STAGES.find((s) => s.chapter === n).id);
      await wait(300);
      if (!work.isConnected) return;
      play();
      premiere();
    }

    // Right after a piece lands, look at it from outside while it works. But
    // chapters 4 and 5 are about the picture itself. The first time, the picture then tips over a bit: you can take hold of it.
    function premiere() {
      if (n === 4 || n === 5) return;
      ride.premiere(STAGES.find((s) => s.chapter === n).id, () => { if (n === 1 && !CALM) stage.classList.add('tips'); });
    }

    function play() {
      setMood('play');
      state.compare = false;
      marks.clear();
      if (state.scene === view.test) showScene(view.passScene);
      Yours.reach(Yours.WORKS);
      say(c.done);
      const scenes = [...view.scenes.filter(([id]) => id !== 'ahead'), ...(bonus ? [[bonus.scene, bonus.name]] : [])];
      const box = main.querySelector('.scenes');
      box.hidden = scenes.length < 2 && !view.game;
      box.innerHTML = scenes.length < 2 ? '' : scenes.map(([id, name]) => `<button type="button" data-scene="${id}" aria-pressed="${id === state.scene}">${name}</button>`).join('');
      for (const b of box.children) b.onclick = () => { showScene(b.dataset.scene); say(bonus?.scene === b.dataset.scene ? bonus.text : c.done); };
      if (view.game) { // the drawing in the lesson now runs on this code, and has something new to do
        const b = html(box, `<button type="button" class="game">\u25c2 ${view.game[1]}</button>`);
        b.onclick = () => {
          const figure = main.querySelector(`[data-fig=${view.game[0]}]`);
          Yours.games[view.game[0]]?.();
          figure.querySelector('.stage3d, .toy').scrollIntoView({ block: 'center', behavior: CALM ? 'auto' : 'smooth' });
        };
      }
      annotate({});
    }

    // ---------- what if ----------

    let whatIfs = [], before = null; // before: the scene to come back to
    editor.chips.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (trying) return putBack(true);
      const w = whatIfs[b.dataset.if];
      if (editor.value !== mine.passed && !w.ours) whatIfs = whatIfsFor(c, mine.passed);
      trying = w;
      setMood('whatif');
      if (view.whatIf) { before = state.scene; showScene(view.whatIf); }
      else if (bonus && state.scene === bonus.scene) showScene(view.passScene || view.scenes[0][0]);
      editor.show(w.code);
      logs = [];
      viewer.load(parts(w.code), false, { error: (message) => say(escapeHtml(inPlainWords(message))) });
      setFlag(w.question[0].toUpperCase() + w.question.slice(1));
      pour();
      say(w.said + (w.ours ? ' <small>Shown in our version of the code.</small>' : ''));
      annotate({});
    });
    function putBack(reload) {
      if (!trying) return;
      tried = trying.i + 1;
      trying = null;
      setFlag('');
      editor.show(null);
      setMood('play');
      if (before) { showScene(before); before = null; }
      say(c.done);
      if (reload) { viewer.load(parts(editor.value), false); pour(); }
      annotate({});
    }

    // ---------- scenes, controls ----------

    const showPause = () => {
      pause.hidden = STILL.includes(state.scene);
      pause.textContent = state.paused ? '\u25b6' : '\u275a\u275a'; pause.setAttribute('aria-label', state.paused ? 'Play' : 'Pause'); };
    pause.onclick = () => { state.paused = !state.paused; showPause(); };
    function showScene(id) {
      // The monkey looks at you at t = 0, so restart the clock when it appears.
      if (id === 'monkey' && state.scene !== id && !CALM) state.t = 0;
      if (id === 'closing') state.t = CALM ? 6 : 0; // from the first cut, or right after the third
      state.scene = id;
      ride.settled = false;
      ride.ask(null);
      showPause();
      for (const o of main.querySelectorAll('[data-scene]')) o.setAttribute('aria-pressed', o.dataset.scene === id);
    }
    // Words that lead to a drawing in the lesson.
    result.addEventListener('click', (e) => { const to = e.target.dataset.see; if (to) main.querySelector(`[data-fig=${to}]`).closest('figure').scrollIntoView({ block: 'start', behavior: CALM ? 'auto' : 'smooth' }); });
    get('run').onclick = () => { wake(); run(true); };

    // One button, one step further each time: the hints, then the answer.
    let helped = 0;
    get('stuck').onclick = (e) => {
      const help = get('help');
      const steps = [...c.hints.map((h, i) => `<p class="hint"><b>Hint ${i + 1}</b> ${escapeHtml(h)}</p>`), `<div class="solution"><pre tabindex="0">${highlight(c.solution)}</pre></div>`];
      if (part === 2) helped = Math.max(helped, c.parts.hint); // part 1 is done
      help.insertAdjacentHTML('beforeend', steps[helped++]);
      help.lastChild.scrollIntoView({ block: 'nearest', behavior: CALM ? 'auto' : 'smooth' });
      e.target.textContent = helped < c.hints.length ? 'Another hint' : 'Show the answer';
      e.target.hidden = helped === steps.length;
    };
    get('reset').onclick = (e) => {
      if (e.target.dataset.sure) {
        putBack(false);
        editor.value = mine.code = c.starter;
        save();
        delete e.target.dataset.sure;
        e.target.textContent = 'Start over';
        run(false);
      } else {
        e.target.dataset.sure = 1;
        e.target.textContent = 'Erase my code?';
        setTimeout(() => { if (e.target.dataset.sure) { delete e.target.dataset.sure; e.target.textContent = 'Start over'; } }, 4000);
      }
    };

    Yours.onPlay = () => { if (playing()) showScene(view.passScene || view.scenes[0][0]); };
    const forget = addPages();
    // The exercise waits until the reader gets to "Your turn", touches it, or has begun already.
    // Until then the drawing in the lesson is the only thing that asks for something.
    const turn = [...main.querySelectorAll('article h2')].find((h) => h.textContent.startsWith('Your turn'));
    const arrived = new IntersectionObserver(([e]) => { if (e.isIntersecting) wake(); }, { rootMargin: '99999px 0px -25%' });
    function wake() {
      if (!work.isConnected || work.dataset.mood !== 'before') return;
      arrived.disconnect();
      strip.quiet = false;
      state.compare = true;
      setMood('todo');
      get('run').textContent = 'Run';
      say(task());
      if (state.scene !== begin) showScene(begin);
    }
    work.addEventListener('pointerdown', (e) => { if (e.target.closest('.low')) wake(); });
    work.addEventListener('focusin', (e) => { if (e.target.closest('.low')) wake(); });

    setMood('before');
    strip.quiet = !passed(c);
    get('run').textContent = 'Go to the code';
    say(view.now);
    if (passed(c) || bare(mine.code) !== bare(c.starter)) wake(); else arrived.observe(turn);
    begun();
    showPause();
    if (passed(c)) { whatIfs = whatIfsFor(c, mine.passed); if (view.passScene) showScene(view.passScene); play(); }
    run(false);
    stopPage = () => { arrived.disconnect(); strip.quiet = false; clearTimeout(timer); clearTimeout(nag); viewer.stop(); release(); forget(); };
    return viewer.first;
  }

  // Slides the map (and only the map: the page must stay where it is) until a cell is in view.
  function reach(cell) {
    let box = cell?.parentElement;
    while (box && box.scrollWidth <= box.clientWidth) box = box.parentElement;
    if (!box || box === document.documentElement || box === document.body) return;
    const [a, b] = [cell.getBoundingClientRect(), box.getBoundingClientRect()];
    box.scrollLeft += Math.min(0, a.left - b.left) + Math.max(0, a.right - b.right);
  }

  function route() {
    stopPage();
    stopPage = () => {};
    const id = page;
    const c = CHAPTERS.find((k) => k.id === id);
    menu.innerHTML = `<summary>${c ? `Chapter ${CHAPTERS.indexOf(c) + 1} of ${CHAPTERS.length}` : 'Chapters'}</summary><ol>${CHAPTERS.map((k) => `<li><a href="#${k.id}" ${k === c ? 'aria-current="page"' : ''}>${k.title}${passed(k) ? ' <span class="tick">done</span>' : ''}</a></li>`).join('')}</ol>`;
    menu.open = false;
    document.body.classList.toggle('bare', !c && id !== 'finish'); // the map starts in chapter 1
    if (!c && id !== 'finish') strip.clear();
    const drawn = c ? chapterPage(c) : id === 'finish' ? finishPage() : startPage();
    scrollTo(0, 0);
    return drawn;
  }

  // Going on is a move along the machine: the pieces slide apart to open the next gap, and the picture
  // you just made melts into the next problem (see "from page to page" in style.css).
  let page = location.hash.slice(1), here = 0;
  function turnPage() {
    const at = ['', ...CHAPTERS.map((c) => c.id), 'finish'].indexOf(page);
    document.documentElement.classList.toggle('back', at < here);
    here = at;
    if (CALM || !MELTS || document.hidden) return route();
    const wait = new Promise((done) => { setTimeout(done, 450); });
    const turn = document.startViewTransition(() => Promise.race([route(), wait]));
    for (const step of [turn.ready, turn.finished]) step.catch(() => {}); // the next one came too soon
  }
  // Links turn the page themselves. The address only follows, because inside another page it may not change at all.
  function turnTo(id) {
    if (id === page) return;
    page = id;
    turnPage();
    try { location.hash = id; } catch { /* the page still turned */ }
  }
  addEventListener('hashchange', () => turnTo(location.hash.slice(1)));
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    menu.open = false;
    turnTo(a.getAttribute('href').slice(1));
  });

  addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  here = CHAPTERS.findIndex((c) => c.id === page) + 1;
  route();
}
