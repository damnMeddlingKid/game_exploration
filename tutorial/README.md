# Build a 3D renderer

An interactive tutorial based on `main.py`. Readers write one or two small JavaScript functions per chapter, and a viewer runs them right away.

Open `index.html` in a browser. There is no build step, and it also works from any static host, such as GitHub Pages.

- `js/chapters.js`: all lesson text, starter code, hints and solutions
- `js/figures.js`: the interactive drawings
- `js/runtime.js`: the rest of the renderer, the scenes and the checks
- `js/runner.js`: runs the reader's code in a Web Worker, so an endless loop can't freeze the page
- `js/app.js`, `js/editor.js`: pages, progress and the code editor
- `js/models.js`: generated from `models/` by `tools/build_data.py`

## Where it differs from `main.py`

- y points up everywhere; the viewer flips it once when it writes a pixel
- points are plain `{ x, y, z }` objects, with no matrices
- the depth buffer stores distance (smaller is nearer) instead of 1 / z
- the light comes from above
