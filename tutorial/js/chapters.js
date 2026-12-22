// Everything the reader reads. Each chapter: lesson HTML, starter code, hints and a solution.
// <figure data-fig="name"> is filled in by FIGURES.name in figures.js.

const fig = (name, caption) => `<figure><div data-fig="${name}"></div><figcaption>${caption}</figcaption></figure>`;
const X = (s) => `<b class="x">${s}</b>`;
const Y = (s) => `<b class="y">${s}</b>`;
const Z = (s) => `<b class="z">${s}</b>`;

const CHAPTERS = [
  {
    id: 'screen',
    title: 'Screen coordinates',
    step: 'Screen',
    names: ['toScreen'],
    lesson: `
<p>A renderer has one job: decide the color of every pixel. Our screen is a grid of pixels, 480 wide and 360 high. The pixel in the bottom left corner is (0, 0).</p>
<p>That corner is an awkward place to measure from. When you look at something, the thing straight ahead of you is in the <em>middle</em> of your view. So we'll do all our math with (0, 0) in the middle, and turn the result into a pixel at the very end.</p>
${fig('screen', 'Drag the pink point. Red is how far across it is, green is how far up.')}
<p>Getting from one to the other is a shift. The center of the screen is half the width across and half the height up, so we add those amounts.</p>
<h2>Your turn</h2>
<p>The viewer has a list of dots that make a smiley face, all measured from the center. Right now they're used as pixels without any shift, so the face sits in the corner with most of it cut off.</p>
<p>Finish <code>toScreen</code>. It gets one <code>point</code>, and should return that point shifted to the middle. Use the constants <code>WIDTH</code> (480) and <code>HEIGHT</code> (360).</p>`,
    starter: `function toScreen(point) {
  // point.x and point.y are measured from the center.
  // TODO: shift them so that (0, 0) lands in the middle.
  return {
    x: point.x,
    y: point.y,
  };
}`,
    hints: [
      'The center of the screen is at x = WIDTH / 2. What do you add to 0 to get there?',
      'x becomes point.x + WIDTH / 2. Do the same for y with HEIGHT.',
    ],
    solution: `function toScreen(point) {
  return {
    x: point.x + WIDTH / 2,
    y: point.y + HEIGHT / 2,
  };
}`,
    done: 'Your first function works, and every chapter from here on will use it.',
  },
  {
    id: 'projection',
    title: 'Projection: far things look small',
    step: 'Project',
    names: ['project'],
    lesson: `
<p>Now for the third dimension. A 3D point has one more number, ${Z('z')}: how far in front of you it is. Your eye is at (0, 0, 0).</p>
${fig('axes', 'These three directions keep their colors for the whole tutorial.')}
<p>The screen is flat, so we have to turn (x, y, z) into just (x, y). This is called <strong>projection</strong>. The rule comes from something you already know: far things look small.</p>
<p>Imagine looking at a tree through a window. Trace a straight line from the treetop to your eye. Where it crosses the glass is where you'd draw the treetop.</p>
${fig('projection', 'Seen from the side. Move the tree and watch the pink mark on the window.')}
<p>Why does dividing work? The line climbs ${Y('y')} steps up over ${Z('z')} steps forward. So in one step forward it climbs ${Y('y')} / ${Z('z')}, and the window is one step away. The same is true sideways, with ${X('x')} / ${Z('z')}.</p>
<p>One problem is left. The results are tiny numbers like 0.5, and half a pixel is nothing. So we multiply by a constant called <code>ZOOM</code>, which is 300 here. A bigger number would make everything look bigger, like the zoom on a camera.</p>
<h2>Your turn</h2>
<p>The viewer has the 8 corners of a cube. We connect them with lines for you. Right now z is ignored and nothing is zoomed, so the whole cube is a speck in the middle.</p>
<p>Finish <code>project</code>: divide by z, then multiply by <code>ZOOM</code>. Your <code>toScreen</code> then moves the result to the middle.</p>
<pre class="use">const flat = project(corner);   // this chapter
const pixel = toScreen(flat);   // chapter 1</pre>`,
    starter: `function project(point) {
  // point has x, y and z.
  // TODO: divide by z so far things get small, then multiply by ZOOM.
  return {
    x: point.x,
    y: point.y,
  };
}`,
    hints: [
      'Do x and y separately. Each is divided by the same point.z.',
      'x becomes (point.x / point.z) * ZOOM. y works the same way.',
    ],
    solution: `function project(point) {
  return {
    x: (point.x / point.z) * ZOOM,
    y: (point.y / point.z) * ZOOM,
  };
}`,
    done: 'That is real 3D. Drag the distance slider under the viewer and watch the cube shrink as z grows.',
  },
  {
    id: 'local-world',
    title: 'Local and world space',
    step: 'World',
    names: ['localToWorld'],
    lesson: `
<p>The cube in the last chapter had its position mixed into its corners. It was 4 steps away because each corner had about 4 in its z. That's fine until you want to do something with it, like make it spin.</p>
<p>We give you a helper, <code>rotateY(point, angle)</code>, that spins a point like a merry-go-round. A merry-go-round turns around its middle, and the middle here is always (0, 0, 0). Remember who is standing there? You are.</p>
<p><strong>Look at the viewer now.</strong> The starter code moves each crate to its place and then spins it. The crates fly around you instead of turning on the spot.</p>
${fig('spin', 'Seen from above. The only difference is the order of the two steps.')}
<p>The fix is to spin the crate while its own middle is at (0, 0, 0), and move it to its place afterwards.</p>
<p>That gives us two sets of numbers, and both have names:</p>
<ul>
<li><strong>Local space</strong>: corners measured from the middle of the crate itself. They never change.</li>
<li><strong>World space</strong>: corners measured from one shared point, after the crate has been spun and placed.</li>
</ul>
${fig('spaces', 'One list of corners is enough for any number of crates. Each crate only adds a position and an angle.')}
<h2>Your turn</h2>
<p>Rewrite <code>localToWorld</code> so it spins first and moves second. <code>object.position</code> has an x, y and z, and <code>object.angle</code> is how far the crate has turned.</p>
<pre class="use">const world = localToWorld(corner, crate);  // this chapter
const pixel = toScreen(project(world));     // chapters 1 and 2</pre>`,
    starter: `function localToWorld(point, object) {
  // This moves first and spins second, which is the wrong order.
  // TODO: spin the point first, then add the position.
  const moved = {
    x: point.x + object.position.x,
    y: point.y + object.position.y,
    z: point.z + object.position.z,
  };
  return rotateY(moved, object.angle);
}`,
    hints: [
      'Start with const spun = rotateY(point, object.angle);',
      'Then return an object that adds object.position.x to spun.x, and the same for y and z.',
    ],
    solution: `function localToWorld(point, object) {
  const spun = rotateY(point, object.angle);
  return {
    x: spun.x + object.position.x,
    y: spun.y + object.position.y,
    z: spun.z + object.position.z,
  };
}`,
    done: 'Three crates from one list of 8 corners, each spinning in place.',
  },
  {
    id: 'view',
    title: 'View space: the camera is a lie',
    step: 'View',
    names: ['worldToView'],
    lesson: `
<p>Let's walk around. That needs a camera we can move. But look at your <code>project</code> function: it only works if the eye is at (0, 0, 0). There's no camera in it at all.</p>
<p>Here's the trick every 3D game uses: <strong>the camera never moves. We move the whole world instead.</strong></p>
<p>Think of sitting in a train when the train next to yours starts to roll. For a moment you can't tell which one is moving. A picture can't tell either. Stepping 2 to the right looks exactly like everything else sliding 2 to the left.</p>
${fig('cameraLie', 'Top: seen from above. Bottom: the photo each camera takes. The two photos always match.')}
<p>The photos match because a photo only depends on where things are <em>compared to the camera</em>. Those positions are called <strong>view space</strong>. To get them, subtract the camera's position from the point.</p>
<h2>Your turn</h2>
<p>Finish <code>worldToView</code>. The camera has a <code>camera.position</code> with x, y and z. In the viewer the camera is already drifting around, but nothing moves until your function uses it.</p>
<pre class="use">const world = localToWorld(corner, crate);  // chapter 3
const view  = worldToView(world, camera);   // this chapter
const pixel = toScreen(project(view));      // chapters 1 and 2</pre>
<p class="aside">Our camera moves but doesn't turn. Turning uses the same trick: to look left, spin the whole world to the right.</p>`,
    starter: `function worldToView(point, camera) {
  // TODO: move the world the opposite way to the camera.
  return {
    x: point.x,
    y: point.y,
    z: point.z,
  };
}`,
    hints: [
      'If the camera is at x = 2, a point at x = 5 is only 3 to the right of it. What did you do to 5 and 2?',
      'x becomes point.x - camera.position.x. y and z work the same way.',
    ],
    solution: `function worldToView(point, camera) {
  return {
    x: point.x - camera.position.x,
    y: point.y - camera.position.y,
    z: point.z - camera.position.z,
  };
}`,
    done: 'Click the viewer and use the arrow keys, or hold the buttons under it, to walk around.',
  },
  {
    id: 'triangles',
    title: 'Filling triangles',
    step: 'Triangles',
    names: ['edge', 'insideTriangle'],
    lesson: `
<p>Dots and lines are a skeleton. To get solid objects we fill in triangles. Any shape can be built from them: each side of a crate is two.</p>
<p>To fill a triangle, we go through the pixels around it and ask each one: <em>are you inside?</em> If yes, color it.</p>
${fig('fill', 'We only test pixels in a box around the triangle, to save time.')}
<h2>Which side of a line?</h2>
<p>First, a smaller question. Walk along an edge from <b>a</b> to <b>b</b>. Is the point <b>p</b> on your right or on your left?</p>
${fig('edge', 'Drag p. The number is positive on the right, negative on the left and 0 on the line.')}
<p>One formula answers it for an edge in any direction:</p>
<pre class="use">(b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y)</pre>
<p>In the drawing the edge goes straight up, so <code>b.x - a.x</code> is 0 and the second half disappears. What's left is "how far up the edge goes" times "how far right p is". That's positive when p is on the right. The second half does the same job for edges that go sideways, and a slanted edge is a mix of both. You don't need to memorize it. Just remember: <strong>positive means right</strong>.</p>
<h2>Three edges make a triangle</h2>
<p>Our triangles always list their corners clockwise. So if you walk around from a to b to c and back to a, the inside is on your right the whole way.</p>
${fig('inside', 'Drag the point. Edges turn green when the point is on their right.')}
<h2>Your turn</h2>
<p>Write two functions. <code>edge</code> returns the number from the formula. <code>insideTriangle</code> returns <code>true</code> when <code>edge</code> is 0 or more for all three edges. The viewer shows outlines until your functions fill them in.</p>
<pre class="use">for (each pixel p in the box around a, b, c) {
  if (insideTriangle(p, a, b, c)) setPixel(p, color);
}</pre>
<p class="aside">You get something for free. When a triangle faces away from you, its corners run the other way around, so every pixel fails the test. The back of each crate is skipped without any extra code.</p>`,
    starter: `function edge(a, b, p) {
  // TODO: return a positive number when p is to the right
  // of the line from a to b.
  return 0;
}

function insideTriangle(p, a, b, c) {
  // TODO: return true when p is on the right side of all three edges.
  return false;
}`,
    hints: [
      'edge is the formula from the lesson with return in front of it.',
      'In insideTriangle, call edge three times: edge(a, b, p), edge(b, c, p) and edge(c, a, p).',
      'Join the three tests with &&, each one checking >= 0.',
    ],
    solution: `function edge(a, b, p) {
  return (b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y);
}

function insideTriangle(p, a, b, c) {
  return edge(a, b, p) >= 0 &&
         edge(b, c, p) >= 0 &&
         edge(c, a, p) >= 0;
}`,
    done: 'Solid crates. Each triangle has its own color here so you can see the two that make up each side.',
  },
  {
    id: 'shading',
    title: 'Shading with normals',
    step: 'Shade',
    names: ['faceNormal', 'brightness'],
    lesson: `
<p>Paint every triangle the same color and you get a flat cutout. Our eyes read shape from light: surfaces that face the light are bright, and surfaces that face away are dark.</p>
<p>So for each triangle we need to know which way it faces. That's an arrow sticking straight out of it, called the <strong>normal</strong>.</p>
${fig('normal', 'Two edges lie flat on the triangle. The normal is at a right angle to both.')}
<p>There's a standard recipe called the <strong>cross product</strong>: give it two arrows, and it returns a third at a right angle to both. You don't need its formula, because we give you three helpers:</p>
<ul>
<li><code>subtract(p, q)</code> gives the arrow from q to p.</li>
<li><code>cross(p, q)</code> gives an arrow at a right angle to both. The order matters: swap them and it points the opposite way.</li>
<li><code>normalize(p)</code> makes an arrow exactly 1 long and keeps its direction.</li>
</ul>
<h2>How bright?</h2>
<p>Now compare two arrows: the normal, and the direction to the light. If you multiply their matching parts and add up the results, you get one number that says how well they line up. This is called the <strong>dot product</strong>.</p>
<pre class="use">facing = normal.x * toLight.x +
         normal.y * toLight.y +
         normal.z * toLight.z</pre>
<p>When both arrows are 1 long, the answer is 1 if they point the same way, 0 at a right angle and &minus;1 if they're opposite.</p>
${fig('light', 'Tilt the surface. Yellow points to the light and pink is the normal.')}
<p>A surface can't be darker than dark, so we treat anything below 0 as 0. And because real shadows are never fully black, everything gets a little light to start with: 0.2, plus up to 0.8 from the light.</p>
<h2>Your turn</h2>
<p>Write <code>faceNormal</code> with the three helpers: cross the arrow from a to b with the arrow from a to c, in that order, and normalize the result. Then write <code>brightness</code>.</p>
<pre class="use">// a, b and c are in world space
const normal = faceNormal(a, b, c);
const light  = brightness(normal, toLight);  // 0.2 to 1
// every pixel in this triangle: color * light</pre>
<p class="aside">One normal per triangle is called flat shading. Many games use one normal per corner and blend them, which makes round things look smooth. The brightness math stays the same.</p>`,
    starter: `function faceNormal(a, b, c) {
  // TODO: cross the arrow from a to b with the arrow from a to c,
  // then normalize the result.
  return { x: 0, y: 0, z: -1 };
}

function brightness(normal, toLight) {
  // TODO: work out facing, don't let it go below 0,
  // then return 0.2 + 0.8 * facing.
  return 1;
}`,
    hints: [
      'The arrow from a to b is subtract(b, a). The arrow from a to c is subtract(c, a).',
      'faceNormal is normalize(cross(subtract(b, a), subtract(c, a))).',
      'Math.max(0, facing) gives facing, or 0 if facing is negative.',
    ],
    solution: `function faceNormal(a, b, c) {
  const ab = subtract(b, a);
  const ac = subtract(c, a);
  return normalize(cross(ab, ac));
}

function brightness(normal, toLight) {
  const facing = normal.x * toLight.x +
                 normal.y * toLight.y +
                 normal.z * toLight.z;
  return 0.2 + 0.8 * Math.max(0, facing);
}`,
    done: 'The cutout is a monkey head now. Something looks wrong around its ears and eyes, though. That is the next chapter.',
  },
  {
    id: 'depth',
    title: 'The depth buffer: what is in front?',
    step: 'Depth',
    names: ['isClosest'],
    lesson: `
<p>In the last chapter, parts of the monkey's ears showed through its head. We draw triangles one after another, and each one paints over whatever was there before. If a far triangle comes last, it covers a near one.</p>
<p>The fix is to give every pixel a memory. Next to its color, we save how far away the thing we drew there is. All those numbers together are called the <strong>depth buffer</strong>.</p>
<p>Before painting a pixel, compare. If the new thing is nearer than the saved one, paint it and save its depth. If not, skip it.</p>
${fig('depth', 'Press the button to draw two squares. Then turn the depth buffer off and draw them again.')}
<p>The buffer is one long list with a slot for every pixel, row after row. Row ${Y('y')} starts at slot ${Y('y')} * WIDTH, and then you go ${X('x')} slots further:</p>
<pre class="use">const index = y * WIDTH + x;</pre>
<h2>Your turn</h2>
<p>Finish <code>isClosest</code>. It gets the pixel's x and y, the <code>depth</code> of the new thing there, and the <code>depthBuffer</code>. Every slot starts at <code>Infinity</code> at the beginning of each frame.</p>
<pre class="use">if (insideTriangle(p, a, b, c) &amp;&amp;
    isClosest(x, y, depth, depthBuffer)) {
  setPixel(p, color * light);
}</pre>
<p class="aside">Where does a pixel's depth come from? We only know z at the three corners, so the viewer blends those for you. You'll see how blending works in the next chapter.</p>`,
    starter: `function isClosest(x, y, depth, depthBuffer) {
  // TODO: find this pixel's slot in depthBuffer.
  // If depth is smaller than the saved number, save it and return true.
  // Otherwise return false.
  return true;
}`,
    hints: [
      'Start with const index = y * WIDTH + x; and compare depth with depthBuffer[index].',
      'Inside if (depth < depthBuffer[index]) { ... } save the new depth and return true. After the if, return false.',
    ],
    solution: `function isClosest(x, y, depth, depthBuffer) {
  const index = y * WIDTH + x;
  if (depth < depthBuffer[index]) {
    depthBuffer[index] = depth;
    return true;
  }
  return false;
}`,
    done: 'Near things now cover far things, whatever order you draw them in. You have a complete 3D renderer. The last chapter is a bonus.',
  },
  {
    id: 'texture',
    title: 'Bonus: textures',
    step: 'Texture',
    names: ['pixelUV'],
    lesson: `
<p>So far each triangle has one color. A <strong>texture</strong> is an image we wrap around the model, like a sticker. For every pixel we need to know which spot of the image to copy.</p>
<p>Spots in the image are called ${X('u')} (across) and ${Y('v')} (up). Both go from 0 to 1. Every corner of a triangle comes with its own u and v, chosen by the artist. For a pixel in between, we blend the three corners.</p>
${fig('uv', 'Drag the point. The nearer it is to a corner, the thicker the line and the more that corner counts.')}
<p>How much each corner counts is its <strong>weight</strong>. The three weights always add up to 1. The viewer works them out with your <code>edge</code> function and hands them to you.</p>
<h2>Part 1: blend</h2>
<p>Multiply each corner's u by its weight and add them up. Do the same for v:</p>
<pre class="use">u = weights.a * a.u + weights.b * b.u + weights.c * c.u</pre>
<p>Write that in <code>pixelUV</code> and press Run. The first two checks pass, but the floor looks bent. The squares don't line up where the two triangles meet.</p>
<h2>Part 2: fix the bend</h2>
<p>The blend is even across the <em>screen</em>. But the floor isn't even across the screen: its far half is squeezed into a thin strip.</p>
${fig('halfway', 'Seen from the side. Halfway on the window hits the floor much closer than halfway.')}
<p>The squeeze came from dividing by z in <code>project</code>. So we have to divide by z here too, and then undo it:</p>
<ol>
<li>Divide each corner's weight by that corner's z. Far corners now count for less.</li>
<li>Those new weights no longer add up to 1. Add them up and call the result <code>total</code>.</li>
<li>Blend u and v with the new weights, then divide by <code>total</code> to make up for it.</li>
</ol>
<p>This is called <strong>perspective correct</strong> texturing. The first PlayStation skipped it, which is why its floors and walls wobble.</p>
<h2>Your turn</h2>
<p>Start with part 1, look at the floor, then change your code for part 2. The corners <code>a</code>, <code>b</code> and <code>c</code> each have a <code>u</code>, <code>v</code> and <code>z</code>.</p>`,
    starter: `function pixelUV(weights, a, b, c) {
  // weights.a, weights.b and weights.c add up to 1.
  // a, b and c each have u, v and z.
  // TODO part 1: blend u and v using the weights.
  // TODO part 2: make far corners count for less.
  return { u: 0, v: 0 };
}`,
    hints: [
      'Part 1: write the line from the lesson for u, then the same line for v, and return { u, v }.',
      'Part 2: make new weights first: const wa = weights.a / a.z; and the same for wb and wc.',
      'Then const total = wa + wb + wc; and u becomes (wa * a.u + wb * b.u + wc * c.u) / total.',
    ],
    solution: `function pixelUV(weights, a, b, c) {
  const wa = weights.a / a.z;
  const wb = weights.b / b.z;
  const wc = weights.c / c.z;
  const total = wa + wb + wc;
  return {
    u: (wa * a.u + wb * b.u + wc * c.u) / total,
    v: (wa * a.v + wb * b.v + wc * c.v) / total,
  };
}`,
    done: 'The floor is straight. Try the other scenes above the viewer, then look at everything you built.',
  },
];

// What the viewer offers in each chapter.
const VIEWS = {
  1: { scenes: [['smiley', 'Smiley']] },
  2: { scenes: [['cube', 'Cube']], distance: true },
  3: { scenes: [['crates', 'Crates']] },
  4: { scenes: [['crates', 'Crates']], camera: true, drift: true },
  5: { scenes: [['crates', 'Crates'], ['crate', 'One crate']], camera: true },
  6: { scenes: [['monkey', 'Monkey'], ['crates', 'Crates']], camera: true },
  7: { scenes: [['monkey', 'Monkey'], ['overlap', 'Two crates']], camera: true },
  8: { scenes: [['floor', 'Floor'], ['crate', 'Crate'], ['everything', 'Everything']], camera: true },
};
