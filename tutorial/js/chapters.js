// Everything the reader reads. Each chapter: lesson HTML, starter code, hints and a solution.
// `parts` splits an exercise in two: the first `first` checks belong to part 1.
// While the code still contains `second`, part 2 counts as not started.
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
<p>By the end of this tutorial, your own code will draw a lit 3D scene. A program that does that is called a renderer, and it has one job: decide the color of every pixel. Our screen is a grid of pixels, 480 wide and 360 high. Pixel (0, 0) is the bottom left corner, and y goes up, like a graph on paper.</p>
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
<p>Now for the third dimension. A 3D point has one more number, ${Z('z')}: how many steps in front of you it is. Your eye is at (0, 0, 0).</p>
${fig('axes', 'These three directions keep their colors for the whole tutorial.')}
<p>The screen is flat, so we have to turn (x, y, z) into just (x, y). This is called <strong>projection</strong>. The rule comes from something you already know: far things look small.</p>
<p>Imagine looking at a tree through a window. Trace a straight line from the treetop to your eye. Where it crosses the glass is where you'd draw the treetop.</p>
${fig('projection', 'Seen from the side. Move the tree and watch the pink mark on the window.')}
<p>Why does dividing work? Follow the line from your eye to the treetop, with the tree at 4. It climbs ${Y('2')} over ${Z('4')} steps, so after one step it has climbed ${Y('2')} / ${Z('4')} = 0.5. The window is one step away, so that's the height on the glass. For any point it's ${Y('y')} / ${Z('z')}, and it works the same way sideways, with ${X('x')} / ${Z('z')}.</p>
<p>One problem is left. Our 3D numbers count steps, not pixels, so the results are tiny, like 0.5. So we multiply by a constant called <code>ZOOM</code>, which works like the zoom on a camera. Ours is 300, so 0.5 becomes 150 pixels. A bigger number zooms in, and a smaller one zooms out.</p>
<h2>Your turn</h2>
<p>The viewer has the 8 corners of a crate. We connect them with lines for you. Right now z is ignored and nothing is zoomed, so the whole crate is a speck in the middle.</p>
<p>Finish <code>project</code>: divide by z, then multiply by <code>ZOOM</code>. You'll only see the crate once both steps are in. Your <code>toScreen</code> then turns the result into a pixel. This crate sits to the right and a bit low, so it won't end up in the center.</p>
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
<p>Let's make the crate spin. In the last chapter, every corner was measured from your eye. This time the corners are measured from the crate's own middle, so a corner is just (1, 1, 1). Two things then happen to each corner: it spins, and it moves to the crate's place.</p>
<p>We give you a helper, <code>rotateY(point, angle)</code>, that takes a point and returns it turned, like on a merry-go-round. It always turns things around (0, 0, 0), which is where you're standing. So if a crate is already in its place, it circles around you.</p>
<p><strong>Look at the viewer now.</strong> The starter code moves each crate to its place and then spins it. The crates fly past instead of turning on the spot.</p>
${fig('spin', 'Seen from above. The only difference is the order of the two steps.')}
<p>The fix is to spin the crate while its own middle is at (0, 0, 0), and move it to its place afterwards.</p>
<p>So every corner has two sets of numbers, one before the move and one after. Both have names:</p>
<ul>
<li><strong>Local space</strong>: corners measured from the middle of the crate itself. These numbers stay the same wherever the crate goes.</li>
<li><strong>World space</strong>: corners measured from one fixed spot that everything shares. For now you're standing on that spot. In the next chapter you'll walk away from it.</li>
</ul>
<p>Here are both, seen from above, so each pair of numbers is (${X('x')}, ${Z('z')}):</p>
${fig('spaces', 'One list of corners is enough for any number of crates. Each crate only adds a position and an angle.')}
<h2>Your turn</h2>
<p>Rewrite <code>localToWorld</code> so it spins first and moves second. The <code>object</code> is one of the crates. <code>object.position</code> has an x, y and z, and <code>object.angle</code> is how far the crate has turned.</p>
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
<p>The photos match because a photo only depends on where things are <em>compared to the camera</em>. Positions measured from the camera are called <strong>view space</strong>. Say the camera is at x = 2 and a crate is at x = 5. Then the crate is 5 &minus; 2 = 3 to the right of the camera. So we subtract the camera's position, which is the same as sliding the world the opposite way.</p>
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
    done: 'Click the viewer and use the arrow keys, or hold the buttons under it, to walk around. You can see right through everything, though. Fixing that starts in the next chapter.',
  },
  {
    id: 'sides',
    title: 'Which side of a line?',
    step: 'Sides',
    names: ['dot', 'edge'],
    parts: { first: 3, done: 'dot works, and the viewer shows it.', second: 'const ab = { x: b.x - a.x, y: b.y - a.y }; return 0;' },
    lesson: `
<p>To make things solid, we'll fill in triangles. For that we need to know if a pixel is inside one. And that comes down to a smaller question: is a point on the <strong>left or right of a line?</strong></p>
<p>We'll work with arrows. An arrow is an <code>{ x, y }</code> object that says how far to go right and how far to go up. To get the arrow from one point to another, subtract: the end minus the start.</p>
<h2>Ahead or behind?</h2>
<p>Let's start with something easier. You stand at <b>a</b> and look toward <b>b</b>. Is the point <b>p</b> ahead of you or behind you?</p>
<p>Compare two arrows: the one to b and the one to p. Do they agree?</p>
<ul>
<li>Multiply their ${X('x')} parts. If both go right, or both go left, the result is positive: they agree. If one goes right and the other left, it's negative: they disagree.</li>
<li>Do the same with their ${Y('y')} parts, for up and down.</li>
<li>Add the two results. That's the score.</li>
</ul>
${fig('ahead', 'Drag p and b. The score is positive ahead of you, negative behind you, and 0 exactly to the side.')}
<p>At the start, ${X('x')} agrees (2 &times; 5 = 10) and ${Y('y')} disagrees (4 &times; &minus;1 = &minus;4). They agree more than they disagree, so the score is positive, 6, and p is ahead. Straight to the side, the two cancel out to exactly 0.</p>
<p>This score is called the <strong>dot product</strong>. You'll use it again for light.</p>
<h2>Your turn, part 1</h2>
<p>Write <code>dot</code>. It gets two arrows and returns their score. Then press Run. The viewer asks your function about every pixel, and paints positive scores green and negative ones red.</p>
<h2>Left or right?</h2>
<p>Your score says if p is ahead of where an arrow points. So let's use an arrow that points to your <em>right</em> as you look from a to b. Then "ahead" means "on the right".</p>
<p>To make that arrow, give the one from a to b a quarter turn clockwise:</p>
${fig('turn', 'Watch where each part of the arrow ends up.')}
<p>The 4 that went up now goes right. The 2 that went right now goes down, so it gets a minus. That's how (${X('2')}, ${Y('4')}) turns into (${X('4')}, ${Y('&minus;2')}): the new x is the old y, and the new y is minus the old x.</p>
<p>Check it with your score: 2 &times; 4 + 4 &times; &minus;2 = 0. Exactly to the side, as it should be. An arrow at a right angle to something is called its <strong>normal</strong>.</p>
${fig('edge', 'The same calculation as before, now with the normal. Drag p to both sides, then drag b.')}
<h2>Your turn, part 2</h2>
<p>Write <code>edge</code> in four small steps:</p>
<ol>
<li>Get the arrow from a to b. We did this one for you.</li>
<li>Give it a quarter turn clockwise, so it points right.</li>
<li>Get the arrow from a to p.</li>
<li>Return the dot product of the arrows from steps 2 and 3.</li>
</ol>
<p>Then press Run. Now green should mean right.</p>`,
    starter: `function dot(arrow1, arrow2) {
  // TODO part 1: multiply the x parts, multiply the y parts,
  // and add the two results.
  return 0;
}

function edge(a, b, p) {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  // TODO part 2:
  // 2. give ab a quarter turn, so it points right
  // 3. get the arrow from a to p
  // 4. return the dot product of those two
  return 0;
}`,
    hints: [
      'dot is arrow1.x * arrow2.x plus the same thing for y.',
      'In the drawing, (2, 4) turned into (4, -2). So ab turns into { x: ab.y, y: -ab.x }.',
      'The arrow from a to p works just like ab, with p in place of b.',
    ],
    solution: `function dot(arrow1, arrow2) {
  return arrow1.x * arrow2.x + arrow1.y * arrow2.y;
}

function edge(a, b, p) {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  const right = { x: ab.y, y: -ab.x };
  const ap = { x: p.x - a.x, y: p.y - a.y };
  return dot(right, ap);
}`,
    done: 'Every pixel now knows which side of the line it is on. Put three of those lines together and you get a triangle.',
  },
  {
    id: 'triangles',
    title: 'Filling triangles',
    step: 'Triangles',
    names: ['insideTriangle'],
    lesson: `
<p>Any shape can be built from triangles: each side of a crate is two. To fill one, we go through the pixels around it and ask each one: <em>are you inside?</em> If yes, color it.</p>
${fig('fill', 'We only test pixels in a box around the triangle, to save time.')}
<p>You already have the tool for this. We always list a triangle's corners clockwise. So if you walk around from a to b to c and back to a, the inside is on your right the whole way.</p>
${fig('inside', 'Drag the point. Edges turn green when the point is on their right.')}
<h2>Your turn</h2>
<p><code>insideTriangle</code> gets three corners and a point. Use your <code>edge</code> on all three sides, and return <code>true</code> if the point is inside. A result of 0 means the point is exactly on the line, and that counts as inside too. The viewer shows outlines until your function fills them in.</p>
<pre class="use">// a, b and c are pixels now: they went through
// everything you wrote in chapters 1 to 4
for (each pixel p in the box around a, b, c) {
  if (insideTriangle(a, b, c, p)) setPixel(p, color);
}</pre>
<p class="aside">You get something for free. Corners go clockwise as seen from outside the object. When a triangle faces away from you, they run the other way around, like a clock seen from behind. So every pixel fails the test. The back of each crate is skipped without any extra code.</p>`,
    starter: `function insideTriangle(a, b, c, p) {
  // TODO: return true when edge gives
  // 0 or more for all three sides.
  return false;
}`,
    hints: [
      'Call edge three times: edge(a, b, p), edge(b, c, p) and edge(c, a, p).',
      'Check each one with >= 0, and join the three checks with &&.',
    ],
    solution: `function insideTriangle(a, b, c, p) {
  return edge(a, b, p) >= 0 &&
         edge(b, c, p) >= 0 &&
         edge(c, a, p) >= 0;
}`,
    done: 'Solid crates. Each triangle has its own color here, so you can see the two that make up each side. With just one color, all you would see is a flat shape. So next we need light.',
  },
  {
    id: 'shading',
    title: 'Shading: which way does it face?',
    step: 'Shade',
    names: ['brightness'],
    lesson: `
<p>Paint a whole object in one color and you get a flat cutout. Our eyes read shape from light: surfaces that face the light are bright, and surfaces that face away are dark.</p>
<p>So we need to know which way each triangle faces. That's an arrow sticking straight out of it, its <strong>normal</strong>. Like in chapter 5 it's at a right angle, this time to the whole triangle. Every triangle in our models comes with one, and the viewer shows them as yellow pins on the crate.</p>
${fig('normal', 'The normal sticks straight out of the triangle, like a nail in a floorboard.')}
<p>Arrows in 3D have a third part: <code>{ x, y, z }</code> says how far to go right, up and away from you. A floor's normal goes straight up, so it's (${X('0')}, ${Y('1')}, ${Z('0')}).</p>
<h2>Does it face the light?</h2>
<p>There's a second arrow, <code>toLight</code>, which points to the light. The more it agrees with the normal, the brighter the triangle.</p>
<p>You know how to measure that: it's a dot product, like in chapter 5. Multiply the matching parts and add up the results. This time there are three parts, x, y and z. Your <code>dot</code> only knows x and y, so write this one out.</p>
${fig('light', 'Move the light and tilt the surface. This drawing is flat, so there is no z.')}
<p>Longer arrows would give bigger scores, so we made every arrow the same length for you: 1. Now only the direction matters. We'll call this score <code>facing</code>:</p>
<ul>
<li>1 when the arrows point the same way</li>
<li>0 when they're at a right angle</li>
<li>&minus;1 when they're opposite</li>
</ul>
<h2>From score to brightness</h2>
<p>A brightness of 1 shows the full color and 0 is black.</p>
<ul>
<li>A surface that faces away gets no light at all. It can't get less than none, so if <code>facing</code> is below 0, use 0.</li>
<li>In a real room, some light bounces everywhere, so dark sides aren't black. Give every triangle 0.2 to start with.</li>
<li>That leaves 0.8 for the light. Multiply it by <code>facing</code> and add it on. With a <code>facing</code> of 0.5 you get 0.2 + 0.8 &times; 0.5 = 0.6.</li>
</ul>
<h2>Your turn</h2>
<p>Finish <code>brightness</code>. Work out <code>facing</code>, keep it from going below 0, and return the brightness. The light comes from the upper right, a little behind you. The sun in the viewer only shows the direction.</p>
<pre class="use">const light = brightness(normal, toLight);
// every pixel in this triangle: color * light</pre>
<p class="aside">One normal per triangle is called flat shading. That's why the monkey will look like it's made of flat patches.</p>`,
    starter: `function brightness(normal, toLight) {
  // TODO: work out facing, the dot product of the two arrows.
  // If it's below 0, use 0.
  // Then return 0.2, plus 0.8 times facing.
  return 1;
}`,
    hints: [
      'facing is normal.x * toLight.x, plus the same thing for y, plus the same thing for z.',
      'Math.max(0, facing) gives facing, or 0 if facing is negative.',
    ],
    solution: `function brightness(normal, toLight) {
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
<p>In the viewer, the blue crate is behind the pink one, but it covers it. The monkey's eyes and ears had the same problem. We draw triangles one after another, and each one paints over whatever was there before. If a far triangle comes last, it covers a near one.</p>
<p>The fix is to give every pixel a memory. Besides its color, each pixel also remembers the z of what we drew there. All those numbers together are called the <strong>depth buffer</strong>.</p>
<p>Before painting a pixel, compare. If the new z is smaller than the saved one, paint the pixel and save the new z. If not, skip it. Every slot starts at <code>Infinity</code>, so anything is nearer than an empty slot.</p>
${fig('depth', 'The pink square was drawn first and the blue one second. Turn the depth buffer off to see what goes wrong.')}
<p>The buffer is one long list with a slot for every pixel, row after row from the bottom. Row ${Y('y')} starts at slot ${Y('y')} * WIDTH, and then you go ${X('x')} slots further:</p>
<pre class="use">// pixel (3, 2) is slot 2 * 480 + 3 = 963
const index = y * WIDTH + x;</pre>
<h2>Your turn</h2>
<p><code>isClosest</code> does two jobs. It answers yes or no, and when the answer is yes, it saves the new depth. It gets the pixel's x and y, the <code>depth</code> of the new thing there, and the <code>depthBuffer</code>.</p>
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
    done: 'Near things now cover far things. Click Monkey above the viewer to see its face fixed too. You have a complete 3D renderer. The last chapter is a bonus.',
  },
  {
    id: 'texture',
    title: 'Bonus: textures',
    step: 'Texture',
    names: ['pixelUV'],
    parts: { first: 2, done: 'The blend works. Now straighten the floor.' },
    lesson: `
<p>So far each triangle has one color. A <strong>texture</strong> is an image we wrap around the model, like a sticker. For every pixel we need to know which spot of the image to copy.</p>
<p>Spots in the image are called ${X('u')} (across) and ${Y('v')} (up). Both go from 0 to 1. Every corner of a triangle comes with its own u and v, stored with the model. For a pixel in between, we blend the three corners.</p>
<p>How much each corner counts is its <strong>weight</strong>. The three weights always add up to 1. The viewer works them out for you.</p>
${fig('uv', 'Drag the point toward a corner, and that corner counts for more.')}
<h2>Your turn, part 1: blend</h2>
<p>Multiply each corner's u by its weight and add them up. Do the same for v:</p>
<pre class="use">u = weights.a * a.u + weights.b * b.u + weights.c * c.u</pre>
<p>Write that in <code>pixelUV</code> and press Run. The corners <code>a</code>, <code>b</code> and <code>c</code> each have a <code>u</code>, a <code>v</code> and a <code>z</code>, which is how far away the corner is. The floor comes out as crooked stripes. That's not your mistake: part 2 fixes it.</p>
<pre class="use">const { u, v } = pixelUV(weights, a, b, c);
setPixel(p, imageColor(u, v) * light);</pre>
<h2>Your turn, part 2: straighten the floor</h2>
<p>The blend is even across the <em>screen</em>. But halfway across the screen isn't halfway along the floor:</p>
${fig('halfway', 'Seen from the side. Follow the pink line from the middle of the window down to the floor.')}
<p>For the pixel in the middle, our blend takes half from the near edge and half from the far edge. But the pixel really shows a spot close to the near edge. So <strong>near corners should count for more, and far corners for less</strong>.</p>
<p>How much less? Dividing by z, the same thing that shrinks far things on the screen, turns out to be exactly right. Let's check it on the drawing:</p>
<ol>
<li>Divide each corner's weight by its z. Near gets 0.5 / 2 = 0.25 and far gets 0.5 / 10 = 0.05.</li>
<li>Add up the new weights and call that <code>total</code>. Here it's 0.3.</li>
<li>Blend u and v with the new weights, just like in part 1.</li>
<li>Divide u and v by <code>total</code>. That makes the weights add up to 1 again.</li>
</ol>
<p>Now near counts for 0.25 / 0.3 = 83% and far for 17%. So we land 17% of the way to the far edge, and that's the pink dot.</p>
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
  5: { scenes: [['ahead', 'Ahead or behind'], ['sides', 'Left or right']], passScene: 'sides' },
  6: { scenes: [['crates', 'Crates'], ['crate', 'One crate']], camera: true },
  7: { scenes: [['normals', 'Crate'], ['monkey', 'Monkey']], camera: true, passScene: 'monkey' },
  8: { scenes: [['overlap', 'Two crates'], ['monkey', 'Monkey']], camera: true },
  9: { scenes: [['floor', 'Floor'], ['crate', 'Crate'], ['everything', 'Everything']], camera: true },
};
