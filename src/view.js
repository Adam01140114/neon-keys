// THE CAMERA, AND THE FRAME IT DRAWS INTO.
//
// Two decisions here and the whole art direction rests on them.
//
// 1. LOW RESOLUTION, BLOWN UP. The renderer is told to draw WIDTH x HEIGHT (426x240) and style.css
//    scales that to the window with nearest-neighbour. Rendering full-size and then pixelating as
//    a post-process would look similar in a still and wrong in motion: edges would crawl, because
//    the geometry would still be moving on a fine grid underneath. Drawing small means a car
//    genuinely occupies 30 pixels and moves in whole ones.
//
// 2. ORTHOGRAPHIC, AT A FIXED 3/4 ANGLE. Measured off the reference frames rather than guessed:
//    in the diner shot you can see a building's FRONT and its ROOF at the same time, which fixes
//    the pitch around 50 degrees - a true top-down (GTA 1, 90 degrees) shows only roofs, and an
//    isometric 30 would show far more wall than that frame has. The yaw is there because the
//    beach-house in the 16:20 frame shows two faces, which no un-yawed camera can do.
//
//    Orthographic and not perspective: at this scale perspective would fan the far side of a
//    street outwards and the pixel grid would stop lining up with the ground.
//
// THE CAMERA NEVER ROTATES. One fixed angle for the whole game, like the reference. That is what
// lets every sprite be drawn once, from one side, and still look correct everywhere.

import { skyAt } from './sky.js'
const T = window.THREE

// Exported because a check reads them: the frame's size in metres is WIDTH / PPM, and the traffic
// spawn ring is sized against it. They were made private in an export audit that asked only
// whether another MODULE imported them - the checks are a consumer too, which is the rule that
// audit wrote down and that this is the first case of.
// 480x270, WHICH IS 1920x1080 EXACTLY FOUR TIMES OVER.
//
// It was 426x240. That is 16:9 and wide enough to read a street, but it divides nothing anybody
// owns: a 1920-wide screen takes 4.5 of them, so the integer upscale below had to drop to 4 and
// letterbox away a fifth of the screen - and on a narrower window it fell to 1x and the game
// came up postage-stamp sized. 480x270 goes into 1920x1080 four times with nothing left over,
// and into 1440x810 three times.
//
// Robert: "its like this one is a werid resolution or smthn, the one in the video looked a lot
// cleaner."
// WHERE THE SUN HANGS. One place, because two things read it and they used to disagree: this
// file shades the buildings with it, and props.js lays every cast shadow on the ground from it.
// The shadow length is not a number anybody gets to choose - it is how far along the ground a
// thing of height 1 reaches, which is the light's horizontal part over its vertical part, and
// props.js works it out from here rather than carrying its own.
export const LIGHT = { x: -.5, y: 1, z: .35 }

export const WIDTH = 480, HEIGHT = 270
// Exported because a check reads them: these two angles ARE the art direction, and the comment at
// the top of this file says so at length while nothing held them to it. A camera at 20 degrees is
// a different game.
// AIMING AT SOMETHING THAT IS NOT ON THE GROUND. The camera looks at a point on the ground, so
// anything with height appears further up the screen than the point it stands on - a lamp post
// leans away from you, which is right. A PLANE at cruise height is a whole screen away from the
// ground beneath it, and following its x and z put it off the top edge entirely: you flew by
// watching the island slide past, with no aircraft anywhere in shot.
//
// The ground point that puts a thing of height y in the middle is y / tan(PITCH) further along
// the camera's own heading. On the ground this is zero and nothing changes.
export const groundAimFor = (x, z, y, pitch = PITCH, yaw = YAW) => {
  // MINUS, toward the camera. Plus put the plane twice as far off the top of the screen as
  // leaving it alone did - the correction and the error added up instead of cancelling, which is
  // the clearest possible sign you have the direction backwards and the cleanest way to find out:
  // measure where the thing actually projects rather than reasoning about the sign.
  const k = (y || 0) / Math.tan(pitch)
  return { x: x - Math.sin(yaw) * k, z: z - Math.cos(yaw) * k }
}

export const PITCH = 52 * Math.PI / 180  // degrees above the horizon
export const YAW   = 32 * Math.PI / 180  // and round from due north
// PIXELS PER METRE - the scale of the whole game, and the number that decides how much town you
// can see at once. Set to 8 first, which put a 4.2 m car at 34 pixels and looked right in
// isolation - and then the town went in and the frame held four buildings. Measured off the
// reference instead: in its beach shot a car is about a twentieth of the frame width, so on a
// 426-wide frame that is roughly 21 pixels for 4.2 m. Five. The frame is 85 m across at that,
// which is a street and its far side rather than a doorway.
// PIXELS PER METRE, and the number the reference is actually drawn at.
//
// This was 5, which puts 85 metres across a 426-pixel frame. Grenzo's street-level frames hold
// roughly 60, so everything in his is drawn about half again as large - and that is most of what
// "more detailed" means when you put the two side by side. At 5 a car is twenty pixels and its
// lights are one; at 7 it is thirty and you can see which way it faces.
//
// It COSTS NOTHING and in fact helps: a tighter view holds fewer objects, so the frame rate is
// unchanged at 60. What it costs is warning - 61 metres of road ahead instead of 85 - which is
// a real trade and the reason the number is written down here with its reasoning rather than
// tuned quietly.
export const PPM   = 8

// BLACK OUTLINES ROUND EVERYTHING, which the video calls "a big part of the pixel art style" and
// which is the last thing on its list that this game did not do.
//
// There are two ways to outline a 3D scene and only one of them is affordable here. The usual
// trick is an inverted hull - draw every object a second time, slightly larger, inside out, in
// black. This town has three and a half THOUSAND solids, so that is three and a half thousand
// extra draw calls a frame to add a line round each one.
//
// The other way costs one. Render the scene to a texture, keep its DEPTH, then draw a single
// full-screen quad that compares each pixel's depth with its neighbours'. Where they disagree
// sharply there is an edge, and an edge gets painted black. One extra pass, whatever the town
// contains, and the line lands exactly on the pixel grid because the pass runs at 426x240.
//
// Depth and not colour, deliberately: a colour edge detector draws lines round the painted
// markings on the road and round every window, and misses the silhouette of a pale building
// against a pale sky. Depth sees shape, which is what an outline is for.
const OUTLINE_FRAG = `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 texel;
  uniform float near;
  uniform float far;
  uniform float thresh;
  varying vec2 vUv;

  // the camera is ORTHOGRAPHIC, so the depth buffer is already linear in view space - no
  // perspective divide to undo, which is why this is three lines rather than a page
  float depthAt(vec2 uv) {
    return texture2D(tDepth, uv).x;
  }

  void main() {
    vec4 col = texture2D(tDiffuse, vUv);
    float d = depthAt(vUv);
    // the four neighbours, one pixel out. A cross rather than a full ring: at this resolution a
    // diagonal-aware kernel thickens every line to two pixels and the look falls apart.
    float a = depthAt(vUv + vec2(texel.x, 0.0));
    float b = depthAt(vUv - vec2(texel.x, 0.0));
    float c = depthAt(vUv + vec2(0.0, texel.y));
    float e = depthAt(vUv - vec2(0.0, texel.y));
    float diff = max(max(abs(d - a), abs(d - b)), max(abs(d - c), abs(d - e)));
    // only the NEARER side of a discontinuity draws the line, so an edge is one pixel wide and
    // sits on the object rather than smeared across both sides of it
    float nearer = step(d, min(min(a, b), min(c, e)) + 0.0000001);
    float edge = step(thresh, diff) * nearer;
    // FULLY BLACK, not a dark tint. At 0.86 the line read as a shaded edge rather than drawn-on
    // ink, which is the opposite of what an outline is for in pixel art - it is a deliberate
    // graphic element, not shading. Compared side by side at this resolution the tinted version
    // simply looked like the shadow the building already casts.
    gl_FragColor = vec4(mix(col.rgb, vec3(0.0), edge), col.a);
  }
`

const OUTLINE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

// HOW FAR APART two neighbouring depths have to be to count as an edge. Swept against the
// running game, and swept a second time because the first reading was taken on the wrong side of
// the knee.
//
// The sweep, three places on the island, share of the frame coming back near-black:
//
//     0.0002   1.25%        0.0008   0.41%
//     0.0004   0.68%        0.0012   0.40%
//     0.0006   0.44%        0.0016   0.40%
//                           0.0032   0.35%
//
// It is FLAT from 0.0008 to 0.0016 and climbs steeply below 0.0006. The flat part is the set of
// real silhouettes - every object in the town, found and no more - and the climb below it is
// speckle: window bands, roof trim and anything slightly sloped, each firing a loose black dot.
// At 0.0002 the picture had dotted lines crawling over every wall, which is what an outline is
// least supposed to look like. His frames are 0.30% near-black; this plateau is 0.40%.
//
// The old note here read the climb as the plateau and set the value at the bottom of it. Taking
// one reading and a direction is not a sweep - the shape is the whole information, and the knee
// is the answer.
const OUTLINE_THRESH = 0.0010

export function makeOutline(T2, w, h) {
  const target = new T2.WebGLRenderTarget(w, h, {
    minFilter: T2.NearestFilter, magFilter: T2.NearestFilter,
    format: T2.RGBAFormat, stencilBuffer: false,
  })
  target.depthTexture = new T2.DepthTexture(w, h)
  target.depthTexture.type = T2.UnsignedShortType
  const mat = new T2.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: target.texture },
      tDepth: { value: target.depthTexture },
      texel: { value: new T2.Vector2(1 / w, 1 / h) },
      near: { value: 1 }, far: { value: 400 },
      thresh: { value: OUTLINE_THRESH },
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    depthTest: false, depthWrite: false,
  })
  const quad = new T2.Mesh(new T2.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const scene = new T2.Scene()
  scene.add(quad)
  const cam = new T2.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return { target, scene, cam, mat }
}

// ---------------------------------------------------------------------- seeing through the town
//
// THE EFFECT ROBERT NAMED, and the one gap my transcript pass never even recorded: in his game
// the car stays visible when a building or a tree is in front of it. Without it a chase behind a
// row of shops is a chase you cannot see, and the car reads as having fallen through the world -
// which is exactly the "glitchy knock off" feeling he described.
//
// HOW IT WORKS. The player is drawn a SECOND time, in one flat colour, with the depth test
// INVERTED: GreaterDepth passes only where the fragment lies BEHIND what is already in the depth
// buffer, so the silhouette appears exactly on the pixels where something covers the car and
// nowhere else. It writes no depth, so it cannot disturb the outline pass that reads the depth
// texture afterwards.
//
// ONE FLAT COLOUR, not the car's own materials. Cloning the real materials would let the car's
// far side paint over its near side - every face is "behind" some other face of the same car -
// and the result flickers as it turns. A single colour makes self-overlap invisible, which is
// why the classic version of this effect is a silhouette rather than a ghost.
// not exported: a check that read this compared the silhouette's brightness against the very
// number a mutation sets to zero, and passed on a silhouette lifted to nothing
const GHOST = { lift: 1.35, least: .55 }

// the silhouette is the car's own paint, lifted towards white so it reads against the pale
// stucco this town is built from - a dark silhouette on a cream wall is a hole, not a car
export function ghostColour(T2, hex) {
  const c = new T2.Color(hex)
  c.setRGB(
    Math.min(1, Math.max(c.r * GHOST.lift, GHOST.least)),
    Math.min(1, Math.max(c.g * GHOST.lift, GHOST.least)),
    Math.min(1, Math.max(c.b * GHOST.lift, GHOST.least)))
  return c
}

// WHAT ORDER THE LAST TWO THINGS ARE DRAWN IN, and it is the whole correctness of the effect.
//
// "Only where something is in front" is a depth test, and a depth test can only answer against
// whatever has already been drawn. The silhouette used to be drawn LAST, after the player's own
// car - so for every one of its fragments the thing in front was the CAR ITSELF. A car is a body
// slab with a cabin sitting on it, and the body is behind the cabin, so the ghost's body passed
// the test over the real cabin and painted it out. Measured on a hatch in open daylight: 31% of
// the car was flat ghost pink and the roof's darker tone, the one thing that stops a car reading
// as a lozenge, had gone entirely.
//
// The fix is not a new test, it is an order. The world draws, then the silhouette - which now
// sees only the world in front of it - then the car over the top of its own ghost.
export const PASS = { ghost: 500, worn: 600 }

// renderOrder is per MESH; setting it on a group does nothing, because a group is never drawn.
export function drawInPass(obj, order) {
  if (obj) obj.traverse(o => { if (o.isMesh) o.renderOrder = order })
}

// A FLAT SILHOUETTE OF A TEXTURED THING. The player on foot is one quad with a person painted on
// it, and a plain colour on that quad is a rectangle - which is what the ghost was when you got
// out of the car, assuming it was the right shape at all. Every opaque texel becomes white so
// the material's own colour is what comes through, and the alpha is kept so the shape is the
// person's. The headless stub hands back an empty image here and the texture comes out blank,
// which costs nothing: nothing in the suite reads a ghost's texels.
function silhouette(T2, map) {
  const img = map.image
  if (!img || !img.width) return map
  const c = document.createElement('canvas')
  c.width = img.width; c.height = img.height
  const x = c.getContext('2d')
  x.drawImage(img, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height)
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 255; d.data[i + 1] = 255; d.data[i + 2] = 255 }
  x.putImageData(d, 0, 0)
  const t = new T2.CanvasTexture(c)
  t.magFilter = t.minFilter = T2.NearestFilter
  return t
}

export function makeGhost(T2, mesh, hex) {
  const colour = ghostColour(T2, hex || '#d8d2c0')
  const plain = new T2.MeshBasicMaterial({
    color: colour,
    depthFunc: T2.GreaterDepth,   // only where something is IN FRONT
    depthWrite: false,            // never disturb the depth the outline pass reads
    transparent: false, fog: false,
  })
  const mapped = new Map()
  const matFor = src => {
    if (!src || !src.map) return plain
    if (!mapped.has(src.map)) mapped.set(src.map, new T2.MeshBasicMaterial({
      color: colour, map: silhouette(T2, src.map),
      alphaTest: src.alphaTest || .5, transparent: !!src.transparent,
      depthFunc: T2.GreaterDepth, depthWrite: false, fog: false,
    }))
    return mapped.get(src.map)
  }
  const g = mesh.clone(true)
  // ONLY THE BODY GHOSTS. The headlight beam is a CHILD of the car, so the first version of this
  // cloned it too - and a big transparent cone painted flat and drawn wherever it lay behind
  // something put a pink slab across the road and the grass beside it. Anything that is not
  // solid bodywork (the beam, a glow, a marker) is dropped rather than silhouetted.
  const drop = []
  g.traverse(o => { if (o.userData && o.userData.noGhost) drop.push(o) })
  for (const o of drop) if (o.parent) o.parent.remove(o)
  g.traverse(o => { if (o.isMesh) { o.material = matFor(o.material); o.renderOrder = PASS.ghost } })
  g.userData.ghost = true
  return g
}

export function makeView(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: false })
  // ANTIALIAS OFF, PIXEL RATIO 1. Both would be fighting the point: a smoothed edge on a 426-wide
  // frame is a grey pixel where the art wants a hard one, and a retina ratio would quietly draw
  // the frame at 2x and undo the resolution choice above.
  gl.setPixelRatio(1)
  gl.setSize(WIDTH, HEIGHT, false)
  gl.setClearColor(0x1a9aa8)

  const scene = new T.Scene()

  // The frustum is sized in METRES from the frame size and PPM, so "8 pixels per metre" is true
  // on screen rather than approximately true: 426/8 = 53.25 m across, 30 m deep.
  const halfW = WIDTH / PPM / 2, halfH = HEIGHT / PPM / 2
  const cam = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, -200, 400)

  // Lighting that keeps the pixels flat. A single soft directional plus a strong ambient: enough
  // to tell a wall from a roof, not enough to shade a face into a gradient, which would break the
  // limited-palette look the sprites are drawn with.
  // THE FIRST FRAME'S LIGHT COMES FROM THE DAY TABLE, not from literals here. These were
  // written as 0xfff1cf and 0xbfd4ff - and that blue ambient is the one sky.js STOPPED using
  // when the island was matched to the reference, so this file was still carrying the colour the
  // game had abandoned. It never showed, because apply() overwrites both on the first frame, but
  // a constant that has quietly drifted from its twin is a bug that has not gone off yet.
  const noon = skyAt(12)
  const sun = new T.DirectionalLight(noon.sunCol, noon.sunPow)
  sun.position.set(LIGHT.x, LIGHT.y, LIGHT.z)
  scene.add(sun, new T.AmbientLight(noon.ambCol, noon.ambPow))

  return { gl, scene, cam, aim: aimAt.bind(null, cam) }
}

// Point the camera at a place on the ground, from the fixed angle.
//
// THE SNAP IS NOT A DETAIL. Without it the camera slides between pixels and the entire world
// shimmers as you drive - every edge in the frame crawls by a pixel and back. Rounding the eye to
// whole screen pixels costs a camera that lags its target by up to half a pixel, and buys a
// picture that is genuinely still. This is the thing that separates pixel art in 3D from a 3D
// game with a pixelated filter on it.
export function aimAt(cam, x, z, snap = true) {
  const d = 120                                   // far enough back that nothing clips the near plane
  let ex = x + Math.sin(YAW) * Math.cos(PITCH) * d
  let ez = z + Math.cos(YAW) * Math.cos(PITCH) * d
  const ey = Math.sin(PITCH) * d

  if (snap) {
    // round the TARGET along the camera's own screen axes, not along world x/z, or the snap is
    // itself at an angle to the pixel grid and does nothing
    const rx = Math.cos(YAW), rz = -Math.sin(YAW)          // screen-right, on the ground
    const u = (x * rx + z * rz)
    const v = (x * -rz + z * rx)
    const su = Math.round(u * PPM) / PPM
    const sv = Math.round(v * PPM) / PPM
    const sx = su * rx + sv * -rz
    const sz = su * rz + sv * rx
    ex += sx - x; ez += sz - z
    x = sx; z = sz
  }
  cam.position.set(ex, ey, ez)
  cam.lookAt(x, 0, z)
  cam.updateProjectionMatrix()
  return [x, z]
}

// Fit the upscaled canvas into the window without ever stretching a pixel out of square.
// style.css does the work with object-fit; this only keeps the backing store honest if the
// window changes shape.
// EVERY PIXEL A CRISP SQUARE, which is the thing the video opens by insisting on:
//
//   "the game actually draws itself at a smaller resolution and blows it up so that every pixel
//    is a crisp square"
//
// The canvas was stretched with CSS width:100%;height:100%, so a 426-wide frame landed on an
// 820-wide window at 1.925x. With image-rendering:pixelated that does NOT give you big pixels -
// it gives you a mixture of two-pixel and one-pixel columns, in a pattern that crawls as the
// camera moves. It also stretched the two axes by different amounts, so the pixels were not even
// square. That is most of what "ours looks like a weird resolution" is.
//
// So the upscale is an INTEGER, worked out here and written onto the canvas in CSS pixels, with
// the leftover left as letterbox. A 1512x900 window takes 3x and shows 1278x720 of game.
export function scaleOf(winW, winH) {
  return Math.max(1, Math.min(Math.floor(winW / WIDTH), Math.floor(winH / HEIGHT)))
}

export function resize(view) {
  view.gl.setSize(WIDTH, HEIGHT, false)
  const k = scaleOf(window.innerWidth || WIDTH, window.innerHeight || HEIGHT)
  const w = WIDTH * k, h = HEIGHT * k
  for (const id of ['screen', 'hud']) {
    const el = document.getElementById(id)
    if (!el) continue
    el.style.width = w + 'px'
    el.style.height = h + 'px'
    el.style.left = Math.floor(((window.innerWidth || w) - w) / 2) + 'px'
    el.style.top = Math.floor(((window.innerHeight || h) - h) / 2) + 'px'
    el.style.right = 'auto'
    el.style.bottom = 'auto'
  }
  return k
}
