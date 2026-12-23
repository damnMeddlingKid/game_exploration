// Everything the reader reads. Each chapter: lesson HTML, starter code, hints and a solution.
// `parts` splits an exercise in two: the first `first` checks belong to part 1.
// While the code still contains `second`, part 2 counts as not started.
// <figure data-fig="name"> is filled in by FIGURES.name in figures.js.

// The caption says what to do, so it comes first.
const fig = (name, caption) => `<figure><figcaption>${caption}</figcaption><div data-fig="${name}"></div></figure>`;
// A button in the text next to the viewer that scrolls to a drawing in the lesson.
const see = (name, words) => `<button type="button" class="see" data-see="${name}">${words}</button>`;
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
<p>A screen is a grid of pixels. Ours is 480 wide and 360 high, and pixel (0,&nbsp;0) is in the bottom left corner. This face got stuck there.</p>
${fig('middle', 'Drag the face until it is happy.')}
<h2>Why was it in the corner?</h2>
<p>To the code, a face is a list of dots, measured from the nose. The nose is (0, 0), and one eye is (&minus;42, 40): 42 to the left and 40 up. We'll do all our math like that, with (0, 0) in the middle. Only at the very end do we turn a point into a pixel, with the rule you just found.</p>
<h2>Your turn</h2>
<p>Teach your rule to the code. <code>toScreen</code> gets one <code>point</code> of the face and should return its pixel. To go right, add to ${X('x')}. To go up, add to ${Y('y')}. <code>WIDTH</code> and <code>HEIGHT</code> are the size of the screen.</p>
<p>The code runs while you type. At the top is your machine: a point rolls along, and falls out where your piece is missing.</p>`,
    starter: `function toScreen(point) {
  // point.x and point.y are measured from the center.
  // WIDTH and HEIGHT are the size of the screen.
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
    done: 'Your first piece is in the machine. Now use it: draw something of your own. You\'ll see it again.',
  },
  {
    id: 'projection',
    title: 'Projection: far things look small',
    step: 'Project',
    names: ['project'],
    lesson: `
<p>A 3D point has one more number, ${Z('z')}: how many steps in front of you it is.</p>
${fig('axes', 'Pull the three handles to fit the crate into the yellow frame.')}
<p>${X('x')} is right, ${Y('y')} is up, ${Z('z')} is away from you. They keep these colors.</p>
<h2>Catch it on the window</h2>
<p>The screen is flat, so we have to turn (x, y, z) into just (x, y). This is called <strong>projection</strong>. Imagine you look at a tree through a window, which is one step away. A straight line runs from the treetop to your eye. Where it crosses the glass is where you'd paint the treetop.</p>
${fig('projection', 'Move the pink pin until the line hits the treetop.')}
<p>That's why far things look small. The rule is the same for ${X('x')}, how far to the side something is.</p>
<h2>Your turn</h2>
<p>Your answers were in steps, like 0.5. The screen counts pixels, and we use 300 for every step. So first do what the window did, and then multiply by <code>ZOOM</code>, which is 300. That turns 0.5 into 150 pixels.</p>
<p>Your function gets the 8 corners of a crate, one at a time. We draw the lines between them. You'll only see the crate once both steps are in.</p>
<p class="aside">We build the machine from back to front. This piece goes before your <code>toScreen</code>, which finishes the job.</p>`,
    starter: `function project(point) {
  // point has x, y and z.
  // TODO: do what the window did to the treetop.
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
    done: 'That is real 3D. This picture is the window from the lesson. Throw a few crates through it.',
  },
  {
    id: 'local-world',
    title: 'Local and world space',
    step: 'World',
    names: ['localToWorld'],
    lesson: `
<p>Your crates should spin on the spot. Instead, they fly past you. Find out why:</p>
${fig('spin', 'Get the crate into the yellow frame, with the same tilt. Turn the disc, or move the crate.')}
<p>We give you that merry-go-round as a helper: <code>rotateY(point, angle)</code> returns the point, turned around (0, 0, 0). So spin a crate while its own middle is at (0, 0, 0), and move it to its place afterwards.</p>
<h2>One list, many crates</h2>
<p>That means we can store a crate once, measured from its own middle.</p>
${fig('spaces', 'Stamp a few crates. Then pull the pink corner of the list.')}
<ul>
<li><strong>Local space</strong>: measured from the crate's own middle, like the list.</li>
<li><strong>World space</strong>: measured from one spot that everything shares. For now, that's where you stand.</li>
</ul>
<h2>Your turn</h2>
<p>Rewrite <code>localToWorld</code> so the crates spin in place. The <code>object</code> is one of the crates. <code>object.position</code> has an x, y and z, and <code>object.angle</code> is how far it has turned (6.28 is once around).</p>`,
    starter: `function localToWorld(point, object) {
  // This makes the crates fly past you.
  // TODO: make them spin in place.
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
    done: 'Three crates from one list of 8 corners. Now build something with it in the lesson.',
  },
  {
    id: 'view',
    title: 'View space: the camera is a lie',
    step: 'View',
    names: ['worldToView'],
    lesson: `
<p>Let's walk around. But your <code>project</code> only works if the eye is at (0, 0, 0). So for every point we need to know: where is it, <em>measured from the camera?</em></p>
${fig('cameraLie', 'Drive the camera until the pink crate is <span>1 to your right</span>.')}
<p>These new numbers, measured from the camera, are called <strong>view space</strong>.</p>
<p>It's like sitting in a train when the one next to you starts to roll: from inside, you can't tell which one is moving. Your <code>project</code> needs the camera to stay at (0, 0, 0), so we let the world move. In every 3D game you've played, <strong>the camera never moved. The whole world moved the opposite way.</strong></p>
<h2>Your turn</h2>
<p>Finish <code>worldToView</code>. <code>camera.position</code> has an x, y and z.</p>
<p class="aside">To keep things simple, our camera moves but doesn't turn.</p>`,
    starter: `function worldToView(point, camera) {
  // TODO: return the point, measured from the camera.
  return {
    x: point.x,
    y: point.y,
    z: point.z,
  };
}`,
    hints: [
      'If the camera is at x = 2, a point at x = 5 is 3 to the right of it. What did you do to 5 and 2?',
      'x becomes point.x - camera.position.x. y and z work the same way.',
    ],
    solution: `function worldToView(point, camera) {
  return {
    x: point.x - camera.position.x,
    y: point.y - camera.position.y,
    z: point.z - camera.position.z,
  };
}`,
    done: 'You hold the camera now. Walk around with the stick or the arrow keys, or take some photos in the lesson.',
  },
  {
    id: 'sides',
    title: 'Which side of a line?',
    step: 'Sides',
    names: ['dot', 'edge'],
    parts: { first: 3, hint: 1, done: 'Your dot knows ahead from behind.', task: `Now <code>edge</code>: green on the right of the line, red on the left. ${see('steer', 'How?')}`, second: 'const ab = { x: b.x - a.x, y: b.y - a.y }; return 0;' },
    lesson: `
<p>Now we make things solid. Look at the picture on the right: three lines, and what is on the right of all three is a triangle. So we need code that knows <strong>left from right</strong>.</p>
<h2>First: ahead or behind?</h2>
<p>That's easier, so we start there. You stand at <b>a</b> and look toward <b>b</b>. Every square has a score for how far ahead of you it is.</p>
${fig('field', 'Drag p around, and find three squares with a 0: not ahead, and not behind.')}
<p>Where does the score come from? Watch the bars. The ${X('x')} bar asks: do both arrows go the same way, left or right? If they do, it's a plus. If not, it's a minus. The ${Y('y')} bar asks the same about up and down. Add the bars, and the longer one wins.</p>
<p>This score is called the <strong>dot product</strong>.</p>
<h2>Your turn, part 1</h2>
<p>Write <code>dot</code>. It gets two arrows, each an <code>{ x, y }</code> object, and returns their score.</p>
<h2>Now: left or right?</h2>
<p>Your <code>dot</code> tells ahead from behind. So turn the arrow until it points to your right. What is ahead of the arrow is now on your right.</p>
${fig('steer', 'Turn the yellow arrow until only the squares on your right are green.')}
<h2>Your turn, part 2</h2>
<p>Write <code>edge</code> in the three steps you see in the code. The arrow from one point to another is always the end minus the start, like <code>ab</code>.</p>`,
    starter: `function dot(arrow1, arrow2) {
  // TODO part 1: do what the two bars do, and add them.
  return 0;
}

function edge(a, b, p) {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  // TODO part 2:
  // 1. const right = { ... }  ab, turned a quarter
  // 2. const ap = { ... }     the arrow from a to p
  // 3. return the dot of right and ap
  return 0;
}`,
    hints: [
      'dot is arrow1.x * arrow2.x plus the same thing for y.',
      'The line (3, 1) turned into the arrow (1, -3). So right is { x: ab.y, y: -ab.x }.',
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
    done: 'Three sides, one <code>edge</code>. What is left when all three say "right"?',
  },
  {
    id: 'triangles',
    title: 'Filling triangles',
    step: 'Triangles',
    names: ['insideTriangle'],
    lesson: `
<p>Any shape can be built from triangles. Each side of a crate is two. Someone has to color in their pixels, so let's start with you, and the white triangle.</p>
${fig('byhand', 'Paint every pixel that has its middle inside.')}
<p>So we need one question that a loop can ask every pixel: <em>are you inside?</em> You already have the tool for it: your <code>edge</code>, three times.</p>
${fig('cuts', 'Walk from a to b to c and back. Press the three cuts, and everything on your left falls off.')}
<p>We always list a triangle's corners clockwise. So if you walk from a to b to c and back to a, the inside is on your right the whole way. From behind it's on your left, so backs are never painted.</p>
<h2>Your turn</h2>
<p><code>insideTriangle</code> gets three corners and a point. Ask your <code>edge</code> about all three sides: a to b, b to c, and c to a. Return <code>true</code> if every answer is 0 or more. Get one triangle right, and all the crates turn solid.</p>`,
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
    done: `Solid crates! Two triangles per side, all painted by ${see('cuts', 'your function')}.`,
  },
  {
    id: 'shading',
    title: 'Shading: which way does it face?',
    step: 'Shade',
    names: ['brightness'],
    lesson: `
<p>We read shape from light: what faces the light is bright, and what faces away is dark. The way a triangle faces is an arrow sticking straight out of it, its <strong>normal</strong>. (Your yellow arrow in chapter 5 was the normal of a line.) Every triangle in our models comes with one.</p>
${fig('tilt', 'Drag the yellow arrow. Make the tile as bright as you can, then as dark as you can.')}
<p>Those are the bars from chapter 5: the dot product, of the normal and <code>toLight</code>. Now it has a third part, for ${Z('z')}, where minus means toward you. The score goes from &minus;1 to 1, and we'll call it <code>facing</code>.</p>
<h2>From score to brightness</h2>
<p>Every triangle gets its own brightness: 1 is the full color and 0 is black. It comes from two lamps: the room light, which reaches everything, and the sun. Here only the room light is on. Can you tell what this is?</p>
${fig('lamp', 'Turn the room light down, until you see the shape best.')}
<p>That's the whole rule: 0.2, plus 0.8 times <code>facing</code>. One catch: the sun never takes light away. So a score below 0 counts as 0, and <code>Math.max(0, facing)</code> does that.</p>
<h2>Your turn</h2>
<p>Finish <code>brightness</code>. Your <code>dot</code> only knows x and y, so write out all three parts here: x, y and ${Z('z')}. You can drag the sun on the right, too.</p>`,
    starter: `function brightness(normal, toLight) {
  // TODO: work out facing, with x, y and z.
  // Then return the light from the room plus the light from the sun.
  return 1;
}`,
    hints: [
      'facing is normal.x * toLight.x, plus the same thing for y, plus the same thing for z.',
      'The brightness is 0.2 + 0.8 * facing. If facing is negative, use 0 instead: Math.max(0, facing) does that.',
    ],
    solution: `function brightness(normal, toLight) {
  const facing = normal.x * toLight.x +
                 normal.y * toLight.y +
                 normal.z * toLight.z;
  return 0.2 + 0.8 * Math.max(0, facing);
}`,
    done: `967 triangles, all ${see('lamp', 'lit by your code')}. But something is wrong around the eyes and ears.`,
  },
  {
    id: 'depth',
    title: 'The depth buffer: what is in front?',
    step: 'Depth',
    names: ['isClosest'],
    lesson: `
<p>The monkey's eyes are broken because we draw one triangle after another, and each one paints over whatever was there before. Would another order help?</p>
${fig('depth', 'Blue pixels show the wrong triangle. Try to get rid of them all.')}
<p>So the order doesn't matter if every pixel remembers one number: the ${Z('z')} of what we drew there. A new triangle has to be nearer than that.</p>
<ul>
<li>Is the new z smaller? Paint the pixel, and save the new z.</li>
<li>If not, skip it.</li>
<li>An empty pixel remembers <code>Infinity</code>, so the first triangle always wins.</li>
</ul>
<h2>Where is that number?</h2>
<p>All the numbers together are the <strong>depth buffer</strong>. It isn't a grid but one long list, with a slot for every pixel. A tiny screen of 6 by 4 pixels needs 24 slots:</p>
${fig('slots', 'Drag along the list and let go at the right slot.')}
<h2>Your turn</h2>
<p>Before we paint a pixel, we ask <code>isClosest</code>. It gets the pixel's x and y, the z of the new triangle there as <code>depth</code>, and the <code>depthBuffer</code>. Find the pixel's slot. If <code>depth</code> is smaller than the number in it, save it there and return <code>true</code>. Otherwise return <code>false</code>.</p>
<p class="aside">We work out <code>depth</code> for you, from the z of the triangle's corners. And on the map, this piece goes before Shade: no need to light a pixel that is hidden.</p>`,
    starter: `function isClosest(x, y, depth, depthBuffer) {
  // TODO: find this pixel's slot, compare, and remember.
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
    done: `The eyes are fixed. That's a complete 3D renderer! ${see('depth', 'See your depth buffer')}`,
  },
  {
    id: 'texture',
    title: 'Bonus: textures',
    step: 'Texture',
    names: ['pixelUV'],
    parts: { first: 2, hint: 1, done: `The picture sticks to the crate. But the floor is crooked! ${see('halfway', 'Find out why')}`, task: 'Straighten it: far corners should count for less.' },
    lesson: `
<p>A <strong>texture</strong> is an image we wrap around the model, like a sticker. For every pixel we need to know which spot of the image to copy. Spots are called ${X('u')} (across) and ${Y('v')} (up), both from 0 to 1.</p>
${fig('uv', 'Drag the pink point around. Which corner counts most?')}
<p>Each corner knows its own spot in the image. For a pixel in between, we blend the three. How much a corner counts is its <strong>weight</strong>. The weights add up to 1, and we work them out for you.</p>
<h2>Your turn, part 1: blend</h2>
<p>Do what the bars do: weight &times; u for every corner, and add them up. Then the same for v, and return both.</p>
<h2>Your turn, part 2: straighten the floor</h2>
<p>You could stop here. But part 1 bends a floor, and two more lines fix it. The weights are measured on the <em>screen</em>, and there the far part of a floor is squeezed into a thin strip.</p>
${fig('halfway', 'The pink line is halfway up the floor on the screen. Drag the yellow line to where that is on the real floor.')}
<p>A triangle has three corners instead of two edges, but it's the same rule: a corner that is 5 times as far away counts 5 times less. So divide each weight by its corner's ${Z('z')}.</p>
<p>Now the weights don't add up to 1 anymore. Say they add up to 0.4. Then your blend is only 0.4 of what it should be, so divide it by 0.4 to get it all back.</p>
<p class="aside">This is called perspective correct texturing. The first PlayStation skipped it, which is why floors and walls bend in its games.</p>`,
    starter: `function pixelUV(weights, a, b, c) {
  // weights.a, weights.b and weights.c add up to 1.
  // a, b and c each have u, v and z.
  // TODO part 1: blend u and v using the weights.
  // TODO part 2: a corner twice as far away counts half as much.
  return { u: 0, v: 0 };
}`,
    hints: [
      'Part 1: u is weights.a * a.u + weights.b * b.u + weights.c * c.u. Then the same for v, and return { u, v }.',
      'Part 2: make new weights first: const wa = weights.a / a.z; and the same for wb and wc.',
      'They add up to const total = wa + wb + wc; so divide by that. u becomes (wa * a.u + wb * b.u + wc * c.u) / total.',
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
    done: `That was the last piece! The floor is ${see('halfway', 'straight')}, and everything here is yours.`,
  },
];

// The exercise panel. now: what is wrong with the picture, while the reader is still in the lesson, and `first` the
// scene for that. task: the one thing to do. from, to: the pieces before and after the reader's function.
// test: the scene until the chapter is passed, if it isn't the first of `scenes`.
const VIEWS = {
  1: { scenes: [['smiley', 'Smiley']], now: 'This picture is drawn by code. It has the same problem.', task: 'Get every dot into its place.', from: 'the face\'s list of dots', to: 'the screen', game: ['middle', 'Draw your own'] },
  2: { scenes: [['cube', 'Crate']], now: 'There should be a crate here. All you see is one dot in the middle.', task: 'Get the corners of the crate into their rings.', from: 'the crate\'s list of corners', to: 'your toScreen', stick: 'distance', game: ['projection', 'Throw crates'] },
  3: { scenes: [['crates', 'Crates']], now: 'These crates should spin in place. But they come flying past.', loop: [-1.1, 1.6], task: 'Put the three crates in their places, and make them spin there.', from: 'the crate\'s list of corners', to: 'your project', game: ['spaces', 'Build'] },
  4: { scenes: [['crates', 'Crates']], now: 'The camera is moving here. But nobody told your crates.', task: 'Make your crates keep up with the camera.', from: 'your localToWorld', to: 'your project', stick: 'camera', drift: true, game: ['cameraLie', 'Take photos'] },
  5: { first: 'goal', scenes: [['ahead', 'Ahead'], ['closing', 'Three sides'], ['sides', 'One side']], part2: 'sides', passScene: 'closing', whatIf: 'sides', now: 'Three lines cut a triangle out of the screen. Your code will do this soon.', task: 'Your <code>dot</code> says 0 everywhere. Make the squares ahead of the arrow green, and those behind it red.', from: 'two corners and a square', to: 'chapter 6, which asks it about every pixel' },
  6: { scenes: [['crates', 'Crates']], test: 'triangle', passScene: 'crates', now: 'Your crate is still see-through.', task: 'Fill the triangle, and nothing outside it.', from: 'your toScreen', to: 'the screen', stick: 'camera' },
  7: { scenes: [['normals', 'Crate'], ['monkey', 'Monkey']], passScene: 'monkey', now: 'Your crate, in one flat color. It doesn\'t look like a crate at all.', task: 'Give each side the brightness of its ring.', from: 'the model and the sun', to: 'the screen', stick: 'camera', sun: true },
  8: { scenes: [['monkey', 'Monkey'], ['overlap', 'Two crates']], now: 'Something is wrong around the eyes and ears.', task: 'Let the nearest triangle win. The ring shows the color this pixel should have.', from: 'your insideTriangle', to: 'the screen', stick: 'camera' },
  9: { scenes: [['crate', 'Crate'], ['floor', 'Floor'], ['everything', 'Everything']], part2: 'floor', passScene: 'everything', whatIf: 'floor', now: 'Every pixel of your crate copies the same spot of the picture.', task: 'Stick the picture on the crate. Every pixel should copy the color in its ring.', from: 'the model and its image', to: 'your brightness', stick: 'camera' },
};

// One more scene that opens when the chapter is passed. Chapters 1 to 4 have a game in the lesson instead.
const BONUS = {
  triangles: { scene: 'rain', name: 'Crate rain', text: '34 crates, 408 triangles, one function.' },
  depth: { scene: 'ghosts', name: 'Ghost crates', text: 'Objects can even pass through each other. Every pixel sorts it out by itself.' },
};

// Small changes to try after passing. Guess first, then press.
// Each: [text to look for, what to put there, a question, what happened]
// $name in the text stands for whatever the reader called that variable. A list holds other ways to write it.
const TO_Y = ['point.y + HEIGHT / 2', 'HEIGHT / 2 + point.y', 'point.y + (HEIGHT / 2)', '(HEIGHT / 2) + point.y'];
const WHAT_IFS = {
  screen: [
    [TO_Y, 'HEIGHT / 2 - point.y', 'what if it was minus?', 'Upside down. Many screens really do count y from the top, and this is how you fix that.'],
    [TO_Y, 'point.y + 14 * Math.sin(point.x / 14) + HEIGHT / 2', 'what if it had waves?', 'Seasick. Your function decides where every dot goes, and it can be any rule you like.'],
  ],
  projection: [
    ['/ point.z', '* point.z / 16', 'what if you multiply?', 'Far things look big now, so the back of the crate is larger than the front. Push it away with the stick.'],
    ['/ point.z', '/ 4', 'what if z didn\'t matter?', 'Near and far look the same, so the crate is a flat square. Some old strategy games draw this way.'],
  ],
  'local-world': [
    ['rotateY(point, object.angle)', 'rotateY(point, object.angle + point.y)', 'what if the top turned further?', 'Wrung out like a towel. Every corner is asked separately, so the top can turn further than the bottom.'],
    [['$spun.y + object.position.y', 'object.position.y + $spun.y'], '$spun.y * Math.sin(object.angle * 2) + object.position.y', 'what if you squash y first?', 'Local space is a handy place to squash things, because the crate is still around (0, 0, 0).'],
  ],
  view: [
    ['point.x - camera.position.x', 'point.x + camera.position.x', 'what if it was plus?', 'Left is right. The world now moves along with you, instead of the other way.'],
    ['point.y - camera.position.y', 'point.y - camera.position.y - 0.05 * (point.x ** 2 + (point.z - 5) ** 2)', 'what if far things sank?', 'The world bends down in every direction, like on a tiny planet. Some games do exactly this.'],
  ],
  sides: [
    [['x: $ab.y, y: -$ab.x', 'y: -$ab.x, x: $ab.y'], 'x: -$ab.y, y: $ab.x', 'what if you turn the other way?', 'A quarter turn the other way points left, so green means left.'],
    [['return dot($right, $ap)'], 'return dot($right, $ap) * dot(ab, $ap)', 'what if you multiply by ahead?', 'Right times ahead. Two minuses make a plus, so the picture has four corners.'],
  ],
  triangles: [
    ['>= 0', '<= 0', 'what if everything was flipped?', 'Inside-out crates. Now only the triangles that face away from you are painted, so you look into each crate.'],
    ['>= 0', '>= 500', 'what if 0 wasn\'t enough?', 'The score grows as you move away from a line. Ask for more than 0 and every triangle shrinks away from its sides.'],
  ],
  shading: [
    ['return 0.2 + 0.8 * Math.max(0, $facing)', 'return $facing > 0.5 ? 1 : $facing > 0 ? 0.6 : 0.3', 'what if there were only 3 shades?', 'A cartoon. Only three brightnesses, and the shape is still easy to read.'],
    ['Math.max(0, $facing)', '(1 - Math.abs(normal.z))', 'what if edges glowed?', 'Only surfaces you see from the side are bright, as if the monkey glows around its edges.'],
  ],
  depth: [
    ['depth < depthBuffer[$index]', 'depth > depthBuffer[$index]', 'what if far things won?', 'Nothing at all! Every slot starts at Infinity, and no depth is larger than that.'],
    ['depth < depthBuffer[$index]', 'depth - Math.random() * 5 < depthBuffer[$index]', 'what if you add some luck?', 'Every pixel now rolls a die, and sometimes the far crate wins. A cheap way to make things see-through.'],
  ],
  texture: [
    [['b.v + $wc * c.v) / $total', 'b.v + c.v * $wc) / $total'], 'b.v + $wc * c.v) / $total * 3', 'what if v ran 3 times as fast?', 'The same picture, repeated three times in one direction.'],
    [/\/ *[abc]\.z/g, '/ 1', 'what if z didn\'t matter?', 'Welcome back to 1994.'],
  ],
};
