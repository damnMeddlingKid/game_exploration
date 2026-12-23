# Build a 3D renderer

An interactive tutorial based on `main.py`. Readers write one or two small JavaScript functions per chapter, and a viewer runs them right away.

Open `index.html` in a browser. There is no build step, and it also works from any static host, such as GitHub Pages.

Lessons:

- `js/chapters.js`: everything the reader reads: lessons, starter code, hints, solutions, what-ifs
- `js/figures.js`: the parts every drawing shares: sliders, numbers to drag, dot-product bars, the notebook
- `js/toys.js`, `js/dioramas.js`: the drawings, flat and in 3D
- `js/stage.js`: the small 3D engine under the 3D drawings and the ride
- `js/yours.js`: lets the drawings run on the reader's own functions, and keeps the drawing on the crates

Exercises:

- `js/runtime.js`: the rest of the renderer, the scenes and the checks. It runs in a Web Worker, around the reader's code
- `js/runner.js`: makes that worker and talks to it, so an endless loop can't freeze the page
- `js/viewer.js`: the canvas that shows the worker's pictures, the camera keys and the sun
- `js/bench.js`: rings and dots on the picture, live inputs and outputs, what-ifs, the stick
- `js/editor.js`: the code editor

The journey:

- `js/machine.js`: the stages of the pipeline, and the map of them on top of the page
- `js/ride.js`: pulling back from the picture and riding through the pipeline, in 3D
- `js/playground.js`: the last page, a scene to arrange and save

`js/app.js` has the pages and the reader's progress. `js/models.js` is generated from `models/` by `tools/build_data.py`.

## Checking a change

`node tools/check.js` opens every page at two sizes, and tests that every starter fails and every solution passes. It needs [Playwright](https://playwright.dev), which isn't part of the site: run `npm i playwright && npx playwright install chromium` in this folder or one above it.

The site is made for browsers from 2024 on. In slightly older ones it is always light, and pages change without moving.

## Where it differs from `main.py`

- y points up everywhere; the viewer flips it once when it writes a pixel
- (0, 0) is the middle of the screen; the runtime finds the pixel
- points are plain `{ x, y, z }` objects, with no matrices
- the depth buffer stores distance (smaller is nearer) instead of 1 / z
- the light comes from above
