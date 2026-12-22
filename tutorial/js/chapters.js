// Everything the reader reads. Each chapter: lesson HTML, starter code, hints and a solution.
// `parts` splits an exercise in two: the first `first` checks belong to part 1.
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
<p>A renderer has one job: decide the color of every pixel. Our screen is a grid of pixels, 480 wide and 360 high. Pixel (0, 0) is the bottom left corner, and y goes up, like a graph on paper.</p>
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
    done: 'Your first function works, and every later chapter will use it. Next, we make things look far away.',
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
<p>Why does dividing work? Follow the line from your eye to the treetop, with the tree at 4. It climbs ${Y('2')} over ${Z('4')} steps, so after one step it has climbed ${Y('2')} / ${Z('4')} = 0.5. The window is one step away, so that's the height on the glass. For any point it's ${Y('y')} / ${Z('z')}, and sideways it's ${X('x')} / ${Z('z')}.</p>
<p>One problem is left. The results are tiny numbers like 0.5, and half a pixel is nothing. So we multiply by a constant called <code>ZOOM</code>, which works like the zoom on a camera. We picked 300 because it looks good on this screen.</p>
<h2>Your turn</h2>
<p>The viewer has the 8 corners of a crate. We connect them with lines for you. Right now z is ignored and nothing is zoomed, so the whole crate is a speck in the middle.</p>
<p>Finish <code>project</code>: divide by z, then multiply by <code>ZOOM</code>. Your <code>toScreen</code> then turns the result into a pixel. This crate sits to the right and a bit low, so it won't end up in the center.</p>
<pre class="use">const flat = project(corner);   // this chapter
const pixel = toScreen(flat);   // chapter 1</pre>`,
    starter: `function project(point) {
  // point has x, y and z.
  // TODO: divide by z, so far things get small.
  // Then multiply by ZOOM.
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
    done: 'That is real 3D. Drag the distance slider under the viewer and watch the crate shrink as z grows. Next, we make it spin.',
  },
  {
    id: 'local-world',
    title: 'Local and world space',
    step: 'World',
    names: ['localToWorld'],
    lesson: `
<p>Last chapter's crate was 4 steps away because every corner had about 4 in its z. Now we want it to spin. The obvious way goes wrong.</p>
<p>We give you a helper, <code>rotateY(point, angle)</code>, that takes a point and returns it turned, like on a merry-go-round. A merry-go-round turns around its middle, and the middle here is always (0, 0, 0). That's where you're standing, so the crate circles around you.</p>
<p><strong>Look at the viewer now.</strong> The starter code moves each crate to its place and then spins it. The crates fly past instead of turning on the spot.</p>
${fig('spin', 'Seen from above. The only difference is the order of the two steps.')}
<p>The fix is to spin the crate while its own middle is at (0, 0, 0), and move it to its place afterwards.</p>
<p>That gives us two sets of numbers, and both have names:</p>
<ul>
<li><strong>Local space</strong>: corners measured from the middle of the crate itself. These numbers stay the same wherever the crate goes.</li>
<li><strong>World space</strong>: corners measured from one fixed spot that everything shares. For now you're standing on that spot. In the next chapter you'll walk away from it.</li>
</ul>
<p>Here are both, seen from above, so each pair of numbers is (${X('x')}, ${Z('z')}):</p>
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
    done: 'Three crates from one list of 8 corners, each spinning in place. Next, you get to walk around them.',
  },
  {
    id: 'view',
    title: 'View space: the camera is a lie',
    step: 'View',
    names: ['worldToView'],
    lesson: `
<p>Let's walk around. That needs a camera we can move. But your <code>project</code> function only works if the eye is at (0, 0, 0).</p>
<p>Here's the trick every 3D game uses: <strong>we only pretend the camera moves.</strong> We remember where it should be, and move the whole world the opposite way.</p>
<p>Think of sitting in a train when the train next to yours starts to roll. For a moment you can't tell which one is moving. A picture can't tell either. Stepping 2 to the right looks exactly like everything else sliding 2 to the left.</p>
${fig('cameraLie', 'Top: seen from above. Bottom: the photo each camera takes. The two photos always match.')}
<p>The photos match because a photo only depends on where things are <em>compared to the camera</em>. Positions measured from the camera are called <strong>view space</strong>. Say the camera is at x = 2 and a crate is at x = 5. Then the crate is 5 &minus; 2 = 3 to the right of the camera. So we subtract the camera's position.</p>
<h2>Your turn</h2>
<p>Finish <code>worldToView</code>. The camera has a <code>camera.position</code> with x, y and z. In the viewer <code>camera.position</code> is already changing, but you won't see it until your function uses it.</p>
<pre class="use">const world = localToWorld(corner, crate);  // chapter 3
const view  = worldToView(world, camera);   // this chapter
const pixel = toScreen(project(view));      // chapters 1 and 2</pre>
<p class="aside">To keep things simple, our camera moves but doesn't turn.</p>`,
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
    done: 'Click the viewer and use the arrow keys, or hold the buttons under it, to walk around. You can see right through everything, though. Next, we fix that.',
  },
  {
    id: 'triangles',
    title: 'Filling triangles',
    step: 'Triangles',
    names: ['edge', 'insideTriangle'],
    parts: { first: 3, done: 'edge works. Now use it in insideTriangle.' },
    lesson: `
<p>Dots and lines are a skeleton. To get solid objects we fill in triangles. Any shape can be built from them: each side of a crate is two.</p>
<p>To fill a triangle, we go through the pixels around it and ask each one: <em>are you inside?</em> If yes, color it.</p>
${fig('fill', 'We only test pixels in a box around the triangle, to save time.')}
<h2>Which side of a line?</h2>
<p>First, a smaller question. Walk along an edge from <b>a</b> to <b>b</b>. Is the point <b>p</b> on your right or on your left?</p>
${fig('edge', 'Drag p, then drag b to tilt the edge. The number is positive on the right, negative on the left and 0 on the line.')}
<p>One formula answers it for an edge in any direction:</p>
<pre class="use">(b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y)</pre>
<p>You can copy it as it is. Just remember: <strong>positive means right</strong>.</p>
<p>If you're curious: when the edge goes straight up, the second half is 0. What's left is "how far up the edge goes" times "how far right p is", which is positive when p is on the right. When the edge leans, the second half corrects for the lean.</p>
<h2>Your turn, part 1</h2>
<p>Return that number from <code>edge</code> and press Run. The picture won't change yet, but the checks will tell you if it's right.</p>
<h2>Three edges make a triangle</h2>
<p>Seen from the front, our triangles always list their corners clockwise. So if you walk around from a to b to c and back to a, the inside is on your right the whole way.</p>
${fig('inside', 'Drag the point. Edges turn green when the point is on their right.')}
<h2>Your turn, part 2</h2>
<p><code>insideTriangle</code> gets three corners and a point. Use <code>edge</code> on all three sides and return <code>true</code> if the point is inside. A result of 0 means the point is exactly on the line, and that counts as inside too. The viewer shows outlines until your function fills them in.</p>
<pre class="use">// a, b and c are pixels now: they went through
// everything you wrote in chapters 1 to 4
for (each pixel p in the box around a, b, c) {
  if (insideTriangle(a, b, c, p)) setPixel(p, color);
}</pre>
<p class="aside">You get something for free. When a triangle faces away from you, its corners run the other way around, like a clock seen from behind. So every pixel fails the test. The back of each crate is skipped without any extra code.</p>`,
    starter: `function edge(a, b, p) {
  // TODO part 1: return a positive number when p is to the right
  // of the line from a to b.
  return 0;
}

function insideTriangle(a, b, c, p) {
  // TODO part 2: return true when p is not on the
  // left of any of the three edges.
  return false;
}`,
    hints: [
      'edge is the formula from the lesson with return in front of it.',
      'In insideTriangle, call edge three times: edge(a, b, p), edge(b, c, p) and edge(c, a, p).',
      'Check each one with >= 0, and join the three checks with &&.',
    ],
    solution: `function edge(a, b, p) {
  return (b.y - a.y) * (p.x - a.x) - (b.x - a.x) * (p.y - a.y);
}

function insideTriangle(a, b, c, p) {
  return edge(a, b, p) >= 0 &&
         edge(b, c, p) >= 0 &&
         edge(c, a, p) >= 0;
}`,
    done: 'Solid crates. Each triangle has its own color here so you can see the two that make up each side. With one color per crate they would look flat, so next we need light.',
  },
  {
    id: 'shading',
    title: 'Shading with normals',
    step: 'Shade',
    names: ['faceNormal', 'brightness'],
    parts: { first: 2, done: 'Your normals stick straight out. Now use them in brightness.' },
    lesson: `
<p>Paint every triangle the same color and you get a flat cutout. Our eyes read shape from light: surfaces that face the light are bright, and surfaces that face away are dark.</p>
<p>So for each triangle we need to know which way it faces. That's an arrow sticking straight out of it, called the <strong>normal</strong>.</p>
${fig('normal', 'Two edges lie flat on the triangle. The normal is at a right angle to both.')}
<p>In code, an arrow is an <code>{ x, y, z }</code> object, just like a point. The numbers say how far it goes right, up and away from you.</p>
<p>There's a standard recipe called the <strong>cross product</strong>: give it two arrows, and it returns a third at a right angle to both. You don't need its formula, because we give you three helpers:</p>
<ul>
<li><code>subtract(b, a)</code> gives the arrow <strong>from a to b</strong>: the end minus the start, like getting from 2 to 5 is 5 &minus; 2.</li>
<li><code>cross(first, second)</code> gives the arrow at a right angle to both.</li>
<li><code>normalize(arrow)</code> makes an arrow exactly 1 long and keeps its direction. Without it, big triangles would come out brighter than small ones.</li>
</ul>
<h2>Your turn, part 1: which way does it face?</h2>
<p>Write <code>faceNormal</code>: cross the arrow from a to b with the arrow from a to c, in that order, and normalize the result. Then press Run.</p>
<p>The viewer draws your normals as yellow pins on a crate. Right now they all point at you. When your function is right, they stick straight out of each side.</p>
<h2>Your turn, part 2: how bright is it?</h2>
<p>Now compare the normal with <code>toLight</code>, an arrow that is 1 long and points to the light. We want one number for how well they line up: 1 for the same direction, 0 for a right angle and &minus;1 for opposite.</p>
${fig('light', 'Tilt the surface. Yellow points to the light and pink is the normal.')}
<p>To get that number, compare the arrows one direction at a time. Multiply their x parts: if both go the same way, the result adds to the score, and if they go opposite ways, it takes away. Do the same for y and z, and add it all up. This is called the <strong>dot product</strong>.</p>
<pre class="use">facing = normal.x * toLight.x +
         normal.y * toLight.y +
         normal.z * toLight.z</pre>
<p>Try it with a light straight above, so <code>toLight</code> is (0, 1, 0):</p>
<ul>
<li>A floor's normal is (0, 1, 0). You get 0 + 1 + 0 = 1, fully lit.</li>
<li>The slope in the drawing has (0.6, 0.8, 0). You get 0 + 0.8 + 0 = 0.8, mostly lit.</li>
<li>A wall's normal is (1, 0, 0). You get 0 + 0 + 0 = 0, no light.</li>
</ul>
<p>A surface that faces away gets no light at all, so anything below 0 becomes 0. And because dark sides are rarely fully black, everything starts with 0.2 and gets up to 0.8 more from the light.</p>
<p>Write that in <code>brightness</code>. The light in the viewer comes from the upper right. Here's how both functions are used:</p>
<pre class="use">// a, b and c are 3D corners again, from localToWorld
const normal = faceNormal(a, b, c);
const light  = brightness(normal, toLight);  // 0.2 to 1
// every pixel in this triangle: color * light</pre>
<p class="aside">One normal per triangle is called flat shading. That's why you can see the monkey's facets.</p>`,
    starter: `function faceNormal(a, b, c) {
  // TODO part 1: cross the arrow from a to b
  // with the arrow from a to c, then normalize.
  return { x: 0, y: 0, z: -1 };
}

function brightness(normal, toLight) {
  // TODO part 2: work out facing and don't let it go below 0.
  // Then return 0.2 + 0.8 * facing.
  return 1;
}`,
    hints: [
      'The arrow from a to b is subtract(b, a). The arrow from a to c is subtract(c, a).',
      'Give those two arrows to cross, and give the result of that to normalize.',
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
    done: 'Meet the monkey: 967 triangles, all lit by your code. Something looks wrong around its eyes and ears, though. That is the next chapter.',
  },
  {
    id: 'depth',
    title: 'The depth buffer: what is in front?',
    step: 'Depth',
    names: ['isClosest'],
    lesson: `
<p>In the last chapter, the monkey's eyes and ears looked scrambled. The two crates in the viewer have the same problem: the blue one is behind, but it covers the pink one. We draw triangles one after another, and each one paints over whatever was there before. If a far triangle comes last, it covers a near one.</p>
<p>The fix is to give every pixel a memory. Next to its color, we save how far away the thing we drew there is. All those numbers together are called the <strong>depth buffer</strong>.</p>
<p>Before painting a pixel, compare. If the new thing is nearer than the saved one, paint it and save its depth. If not, skip it.</p>
${fig('depth', 'Draw the blue square. Then turn the depth buffer off to see what goes wrong.')}
<p>The buffer is one long list with a slot for every pixel, row after row from the bottom. Row ${Y('y')} starts at slot ${Y('y')} * WIDTH, and then you go ${X('x')} slots further:</p>
<pre class="use">// pixel (3, 2) is slot 2 * 480 + 3 = 963
const index = y * WIDTH + x;</pre>
<h2>Your turn</h2>
<p><code>isClosest</code> does two jobs. It answers yes or no, and when the answer is yes, it saves the new depth. It gets the pixel's x and y, the <code>depth</code> of the new thing there, and the <code>depthBuffer</code>. Every slot starts at <code>Infinity</code> in each new picture.</p>
<pre class="use">if (insideTriangle(a, b, c, p) &amp;&amp;
    isClosest(x, y, depth, depthBuffer)) {
  setPixel(p, color * light);
}</pre>
<p class="aside">Where does a pixel's depth come from? We only know z at the three corners, so the viewer blends those for you. You'll see how blending works in the next chapter.</p>`,
    starter: `function isClosest(x, y, depth, depthBuffer) {
  // TODO: find this pixel's slot in depthBuffer.
  // If depth is smaller than the saved number,
  // save it and return true. Otherwise return false.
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
    done: 'Near things now cover far things. The monkey has its face back. You have a complete 3D renderer. The last chapter is a bonus.',
  },
  {
    id: 'texture',
    title: 'Bonus: textures',
    step: 'Texture',
    names: ['pixelUV'],
    parts: { first: 2, done: 'The blend works. Now fix the bend.' },
    lesson: `
<p>So far each triangle has one color. A <strong>texture</strong> is an image we wrap around the model, like a sticker. For every pixel we need to know which spot of the image to copy.</p>
<p>Spots in the image are called ${X('u')} (across) and ${Y('v')} (up). Both go from 0 to 1. Every corner of a triangle comes with its own u and v, chosen by the artist. For a pixel in between, we blend the three corners.</p>
${fig('uv', 'Drag the point. The nearer it is to a corner, the thicker the line and the more that corner counts.')}
<p>How much each corner counts is its <strong>weight</strong>. The three weights always add up to 1. The viewer works them out for you.</p>
<h2>Your turn, part 1: blend</h2>
<p>Multiply each corner's u by its weight and add them up. Do the same for v:</p>
<pre class="use">u = weights.a * a.u + weights.b * b.u + weights.c * c.u</pre>
<p>Write that in <code>pixelUV</code> and press Run. The corners <code>a</code>, <code>b</code> and <code>c</code> each have a <code>u</code>, <code>v</code> and <code>z</code>. The floor comes out as crooked stripes. That's not your mistake: part 2 fixes it.</p>
<pre class="use">const { u, v } = pixelUV(weights, a, b, c);
setPixel(p, imageColor(u, v) * light);</pre>
<h2>Your turn, part 2: fix the bend</h2>
<p>The blend is even across the <em>screen</em>. But halfway across the screen isn't halfway along the floor:</p>
${fig('halfway', 'Seen from the side. Follow the pink line from the middle of the window down to the floor.')}
<p>For the pixel in the middle, our blend takes half from the near edge and half from the far edge. But the pixel really shows a spot close to the near edge. So <strong>near corners should count for more, and far corners for less</strong>.</p>
<p>Dividing each weight by z turns out to be exactly the right amount, because dividing by z is what shrank the far part of the floor in the first place. With the same weight of 0.5, a corner at z = 2 gets 0.25 and one at z = 10 gets only 0.05.</p>
<ol>
<li>Divide each corner's weight by that corner's z.</li>
<li>The new weights don't add up to 1 anymore. Add them up and call the result <code>total</code>.</li>
<li>Blend u and v with the new weights, then divide both by <code>total</code>. That makes the weights add up to 1 again.</li>
</ol>
<p>This is called <strong>perspective correct</strong> texturing. The first PlayStation skipped it, which is why floors and walls bend in its games.</p>`,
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
  2: { scenes: [['cube', 'Crate']], distance: true },
  3: { scenes: [['crates', 'Crates']] },
  4: { scenes: [['crates', 'Crates']], camera: true, drift: true },
  5: { scenes: [['crates', 'Crates'], ['crate', 'One crate']], camera: true },
  6: { scenes: [['normals', 'Normals'], ['monkey', 'Monkey'], ['crates', 'Crates']], camera: true, passScene: 'monkey' },
  7: { scenes: [['overlap', 'Two crates'], ['monkey', 'Monkey']], camera: true, passScene: 'monkey' },
  8: { scenes: [['floor', 'Floor'], ['crate', 'Crate'], ['everything', 'Everything']], camera: true },
};
