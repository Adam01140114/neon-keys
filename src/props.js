// WHAT STANDS BESIDE THE ROAD.
//
// This is the step where the town stops being a plan. The buildings and the streets were the
// structure; palms, bins, benches, lamps, hedges, parked cars and neon are what make a frame look
// like somewhere rather than like a diagram of somewhere.
//
// THE SHADOWS ARE THE SINGLE BIGGEST THING HERE, and they are the reason this file exists at all
// rather than a few more boxes in world.js. Every reference frame with a palm in it has a long
// hard shadow thrown diagonally across the sand or the pavement, and that is most of what gives
// those pictures their late-afternoon weight. They are NOT rendered shadows: three.js shadow maps
// at this resolution produce a soft grey smear with stair-stepped edges that fight the pixel grid,
// cost a depth pass, and look worse than nothing. Each shadow here is a flat quad laid on the
// ground, stretched along the sun's own direction by the thing's height. Hard-edged, free, and it
// lands exactly on the pixel grid because it is geometry like everything else.

import { mix, pick, PAL, sheet, tex, solid } from './pixels.js'
import { drawTextTo } from './hud.js'
import { TOWN, onRoad } from './world.js'
import { PITCH, YAW, PPM, LIGHT } from './view.js'

const T = window.THREE

// The sun, as a direction on the ground plus a length multiplier. Low and from the north-west, so
// shadows run down and to the right across the frame - the same way they fall in the reference's
// beach shot, which is what pins the time of day at late afternoon.
// THE DIRECTION THE SHADOWS FALL, and it has to agree with the light that is actually in the
// scene. view.js puts the sun at (-.5, 1, .35), so the light travels toward (+.5, -.35) across
// the ground and a shadow goes that way. This read (.62, .78): the x agreed and the Z WAS
// INVERTED, so every shadow on the island lay on the same side as the light rather than opposite
// it. It looked plausible in an isometric view, which is why it stood - nothing compared the two
// numbers until a mutation that flipped the whole vector survived and sent me looking.
// AND THE LENGTH WAS NEVER MEASURED EITHER. It was 2.35 - a thing of height 1 throwing a
// shadow 2.35 along the ground, which is a sun 23 degrees above the horizon. The light in
// view.js is at (-.5, 1, .35): its horizontal part is .61 against a vertical of 1, so the sun
// that SHADES the buildings is 58 degrees up and the shadows they CAST were drawn for a
// different time of day, nearly four times too long.
//
// It cost 29.8% of every frame. A shadow on tarmac is the darkest thing in the picture, and a
// third of the screen being the darkest thing in it is what put a fifth of our pixels below
// value .34 where his frames keep 7%. The strength was never the problem - his shadows drop a
// surface by 44.7 levels and ours by 44.4, which is the same shadow - there was simply four
// times too much of it.
const flat = Math.hypot(LIGHT.x, LIGHT.z)
export const SUN = { x: -LIGHT.x / flat, z: -LIGHT.z / flat, long: flat / LIGHT.y }

// EXPORTED because the day-night cycle fades every cast shadow in the world by setting the
// opacity on this ONE object. A shadow needs a sun; at midnight there is nothing to cast one.
// PURPLE, WHICH IS WHAT THE VIDEO SAYS, and this was blue on the wrong side of blue. 2:39:
// "the shadows are purple rather than gray because outside shadows are lit by the blue sky."
// It was 0x1b2742 - red 27, green 39 - so green led red and the tint was a CYAN blue, the
// opposite side of blue from purple. The check asked only whether blue beat red, which a cyan
// passes as happily as a violet.
//
// Worked back from his frames instead: his lit tan reads #bfad91 and the same tan in shadow
// #635b61, which at this opacity puts his tint near (19, 20, 55) - red and green level, blue
// well over. 0x231f45 is that, and it is also what the sentence above describes.
export const shadowMat = new T.MeshBasicMaterial({
  color: 0x231f45, transparent: true, opacity: .26, depthWrite: false,
})

// A shadow for a thing `h` tall and `r` across, lying on the ground at y, pointing down-sun.
// The quad is longer than it is wide and is anchored at the thing's foot rather than its centre,
// which is what makes it read as cast rather than as a mat the object is standing on.
// EXPORTED, because buildings cast too. Every prop on the island had a shadow and the buildings
// - the tallest things in it - had none: the dark bands on the road beside them were their own
// unlit sides, not anything they threw. His frames have the storage units and the houses laying
// shadow across their aprons, and it is most of what makes his light feel like afternoon.
// ABOVE THE KERB, AND THE KERB IS TALLER THAN ITS POSITION SAYS. A pavement is box(w, .3, d)
// sitting at y .15 - and that .15 is the box's CENTRE, so its top surface is at .30. Shadows
// defaulted to .03, which was buried; raising them to .17 felt like the fix and was still inside
// the kerb, which is why doing it bought almost nothing and the pools stayed clipped. .34 clears
// the top. A position is not a height when the thing has thickness.
// A PERSON'S SHADOW. Four identical lines lived in BOTH crime.js (the player on foot) and
// life.js (every pedestrian), each with the sun written out as .62 and .78 - so when SUN was
// corrected, every walker's shadow in the game kept pointing the old, wrong way while the
// buildings' turned. They also sat at y .04, under the pavement, and walkers stand on pavements.
//
// One function now, reading SUN like everything else.
export function walkerShadow() {
  const sh = new T.Mesh(new T.PlaneGeometry(.9, 4.4), shadowMat)
  sh.rotation.x = -Math.PI / 2
  sh.rotation.z = -Math.atan2(SUN.x, SUN.z)
  sh.position.set(SUN.x * 2.2, .34, SUN.z * 2.2)
  return sh
}

// ONE MESH FOR EVERY STATIC SHADOW IN THE TOWN.
//
// Shaping each shadow to its caster made them bigger and cost EIGHT FRAMES A SECOND, measured
// with the material hidden and shown at the same spot: 53 against 45. The cost is not the
// pixels, it is that fifteen hundred TRANSPARENT quads cannot batch and have to be depth-sorted
// against each other every single frame - the same rule the back yards taught about alphaTest
// trees, arriving from the other direction.
//
// Buildings do not move. Their shadows can be one geometry built once, which is one draw call
// and no sorting at all, and the day-night cycle still fades them because it sets opacity on the
// one shared material.
const batch = { on: false, pos: [] }
export function beginShadows() { batch.on = true; batch.pos.length = 0 }

function pushShadow(x, z, across, along, y) {
  // the quad lies flat, running down-sun from the thing's foot
  const dx = SUN.x, dz = SUN.z            // SUN is already unit length
  const px = SUN.z, pz = -SUN.x           // across the light
  const cx = x + dx * along * .5, cz = z + dz * along * .5
  const hx = dx * along * .5, hz = dz * along * .5
  const wx = px * across * .5, wz = pz * across * .5
  const c = [
    [cx - hx - wx, cz - hz - wz], [cx + hx - wx, cz + hz - wz],
    [cx + hx + wx, cz + hz + wz], [cx - hx + wx, cz - hz + wz],
  ]
  for (const i of [0, 1, 2, 0, 2, 3]) batch.pos.push(c[i][0], y, c[i][1])
}

// the same quad, but centred on a point rather than running from a foot - which is what a
// shadow mesh that has already been built and positioned gives us
function pushQuadAt(cx, cz, across, along, y) {
  const dx = SUN.x, dz = SUN.z, px = SUN.z, pz = -SUN.x
  const hx = dx * along * .5, hz = dz * along * .5
  const wx = px * across * .5, wz = pz * across * .5
  const c = [
    [cx - hx - wx, cz - hz - wz], [cx + hx - wx, cz + hz - wz],
    [cx + hx + wx, cz + hz + wz], [cx - hx + wx, cz - hz + wz],
  ]
  for (const i of [0, 1, 2, 0, 2, 3]) batch.pos.push(c[i][0], y, c[i][1])
}

// SWEEP UP EVERY SHADOW THE PROPS BUILT INSIDE THEMSELVES.
//
// A tree, a lamp, a hedge and a bin each build their own shadow as a child of their own group,
// which is the right shape for the code and the wrong shape for the renderer: 1,829 separate
// TRANSPARENT meshes, none of which can batch and all of which get sorted against each other
// every frame. Measured: seven frames a second, against one and a bit for the fifteen hundred
// building shadows that were already merged.
//
// They never move, so after the town is built their quads are lifted out, written into the same
// merged geometry in world space, and the originals dropped. Anything added to the scene LATER -
// people, cars - still carries its own, because those do move.
export function mergeLooseShadows(scene) {
  const loose = []
  scene.traverse(o => {
    if (o.isMesh && o.material === shadowMat && !(o.userData && o.userData.shadowBatch)) loose.push(o)
  })
  // NOT beginShadows() - that empties the batch, and the buildings have already filled it. The
  // first version called it here and silently threw away every building shadow on the island.
  batch.on = true
  for (const m of loose) {
    let x = 0, y = 0, z = 0, n = m
    while (n) { x += n.position?.x ?? 0; y += n.position?.y ?? 0; z += n.position?.z ?? 0; n = n.parent }
    const g = m.geometry.parameters || {}
    pushQuadAt(x, z, g.width || 1, g.height || 1, y)
    if (m.parent) m.parent.remove(m)
    m.geometry.dispose?.()
  }
  return loose.length
}

export function finishShadows(scene) {
  batch.on = false
  if (!batch.pos.length) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(batch.pos), 3))
  const m = new T.Mesh(g, shadowMat)
  m.frustumCulled = false        // it is the whole island; culling it is all or nothing
  m.renderOrder = -1             // under everything that stands on it
  m.userData.shadowBatch = batch.pos.length / 18
  scene.add(m)
  batch.pos.length = 0
  return m
}

// SHAPED LIKE THE THING THAT CASTS IT. This took a width of r * 1.6 and a length of r plus the
// height, whatever the footprint actually was - so a long thin shop and a square house threw the
// same streak, and a building's shadow was a band of the wrong width lying beside it. Robert:
// "our shadows are also weird".
//
// The silhouette of a box on flat ground under a directional light is as wide as the box
// measured ACROSS the light and as long as the box measured ALONG it, plus the height smeared
// down-sun. Both of those are exact for a rectangle and cost two multiplies:
//
//   across = |w * sz| + |d * sx|        along = |w * sx| + |d * sz|
//
// so a shop running east-west now throws a wide short shadow and the same shop turned ninety
// degrees throws a narrow long one, which is what makes them read as cast rather than painted.
export function shadow(group, w, d, h, y = .34) {
  // A SHADOW MADE OF NaN IS INVISIBLE AND SILENT. This signature used to be (group, r, h), and
  // widening it to (group, w, d, h) left six callers passing the height where the depth now goes
  // - so h was undefined, the length was NaN, and every vertex in the town's shadows came out
  // NaN. Nothing threw. Nothing drew. The frame rate even improved.
  if (!(w > 0) || !(d > 0) || !(h >= 0)) throw new Error(`shadow(${w}, ${d}, ${h}) is not a size`)
  const sx = Math.abs(SUN.x), sz = Math.abs(SUN.z)
  const across = Math.abs(w * sz) + Math.abs(d * sx)
  const along = Math.abs(w * sx) + Math.abs(d * sz) + h * SUN.long
  const m = new T.Mesh(new T.PlaneGeometry(across, along), shadowMat)
  m.rotation.x = -Math.PI / 2
  m.rotation.z = -Math.atan2(SUN.x, SUN.z)
  // anchored at the foot, not the centre: that is what makes it read as cast rather than as a
  // mat the thing is standing on
  m.position.set(SUN.x * along * .5, y, SUN.z * along * .5)
  group.add(m)
}

// A SHADOW AT A KNOWN PLACE, rather than inside a group. Buildings know where they stand, so
// theirs can go straight into the batch above as world-space triangles.
export function shadowAt(x, z, w, d, h, y = .34) {
  const sx = Math.abs(SUN.x), sz = Math.abs(SUN.z)
  const across = Math.abs(w * sz) + Math.abs(d * sx)
  const along = Math.abs(w * sx) + Math.abs(d * sz) + h * SUN.long
  if (batch.on) { pushShadow(x, z, across, along, y); return null }
  const g = new T.Group()
  g.position.set(x, 0, z)
  shadow(g, w, d, h, y)
  return g
}

function box(g, x, y, z, w, h, d, col) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d),
    solid(T, { color: col }))
  m.position.set(x, y, z); g.add(m); return m
}

// ---------------------------------------------------------------------------------------- palms
// A palm is a bare leaning trunk and a crown of fronds. At 5 pixels per metre a frond is one pixel
// thick, so they are drawn as flat angled slabs rather than modelled - what carries at this size
// is the SILHOUETTE: a thin stalk and a ragged star on top, nothing in between.
const FROND = ['#2e7d4f', '#357f3f', '#276b45']
export function palm(n) {
  const g = new T.Group()
  const h = 6.5 + (n % 5) * 1.1
  const lean = ((n >>> 4) % 7 - 3) * .035
  const trunk = box(g, 0, h / 2, 0, .42, h, .42, '#9a7f5c')
  trunk.rotation.z = lean
  // a couple of collar rings where the old fronds came off
  box(g, Math.sin(lean) * h * .4, h * .42, 0, .54, .3, .54, '#866c4d')
  const col = pick(FROND, n >>> 7)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + (n % 11) * .1
    const droop = .55 + ((n >>> (i + 3)) % 5) * .07
    const f = box(g, Math.sin(lean) * h + Math.sin(a) * 1.5, h - .25, Math.cos(a) * 1.5,
      3.3, .3, 1.1, col)
    f.rotation.y = -a
    f.rotation.z = droop            // fronds hang, which is the whole shape of a palm
  }
  box(g, Math.sin(lean) * h, h - .1, 0, 1.0, .5, 1.0, col)   // the crown knot
  shadow(g, 1.9, 1.9, h)
  g.userData.prop = 'palm'   // so the town's mix of street furniture can be counted, not assumed
  return g
}

// ----------------------------------------------------------------------------------- shade trees
// His island is not all palms. The wide shots have big round-crowned trees along the verges, a
// good number of them turning - rust and amber among the greens - and they fill the frame in a
// way a palm cannot, because a palm is mostly empty air.
//
// Built as three overlapping crown slabs rather than a sphere: at five pixels to the metre a
// sphere costs its triangles and reads as exactly the same blob, while three offset boxes give
// the lumpy silhouette that says foliage. The turning ones are a fifth of them, picked off the
// same hash as everything else, so a street looks mixed without anyone placing them.
const LEAF = ['#3f7a35', '#468539', '#36702f', '#2f6a3a']
const TURNING = ['#b8642c', '#a8532b', '#c2853a']
// AND THE ONES IN FLOWER, which are a quarter of the colour in his frames and were missing here
// entirely. Two of his wide shots are green all over bar a handful of trees in full red, and
// measured against ours that is where most of the vivid area comes from: his frames hold .315 of
// the picture at S>.45 and V>.35 against our .165. A canopy is the biggest single-coloured thing
// at street level, so a red one is worth more vivid area than every sign in the district.
// Sampled off his t=1042, where one reads #db442c.
export const BLOOM = ['#d8452c', '#c73a52', '#e0613a']
// TREES ARE SPRITES, not models. The video: "I also knew I needed trees. And instead of making
// them 3D models, I decided to take advantage of the camera and set them up like the characters -
// 2D sprites that face the camera."
//
// "Take advantage of the camera" is the whole trick, and it is worth spelling out: this camera
// NEVER MOVES in angle. It is orthographic at a fixed pitch and yaw. So a billboard that faces
// it is not a per-frame calculation at all - it is one fixed rotation, set when the tree is
// built and never touched again. A tree costs one quad instead of four boxes, and the town has
// hundreds of them.
//
// The sprite itself is drawn here rather than loaded, like everything else in this project, so
// each tree's shape comes off its own position hash.
const TREE_PX = 32              // the sprite is drawn at 32x32 and never filtered
const TREE_TEX = new Map()      // one texture per (leaf colour, shape) pair, shared by every tree

function treeTexture(col, shape) {
  const key = col + shape
  if (TREE_TEX.has(key)) return TREE_TEX.get(key)
  const sh = sheet(TREE_PX, TREE_PX)
  const { x } = sh
  x.clearRect(0, 0, TREE_PX, TREE_PX)
  // trunk: a couple of pixels wide, standing on the bottom edge
  x.fillStyle = '#7a5c3f'
  x.fillRect(14, 18, 4, 14)
  x.fillStyle = '#6a4e35'
  x.fillRect(14, 18, 1, 14)
  // canopy: three overlapping blobs, their offsets taken from the shape number so the town is
  // not full of one tree repeated
  const blob = (cx, cy, r, c) => {
    x.fillStyle = c
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
      if (dx * dx + dy * dy <= r * r) x.fillRect(cx + dx, cy + dy, 1, 1)
  }
  const lit = shadeHex(col, 1.16), dark = shadeHex(col, .74)
  blob(16, 13, 9, col)
  blob(16 + ((shape % 3) - 1) * 3, 9, 6, lit)
  blob(16 + ((shape >>> 2) % 3 - 1) * 4, 17, 6, dark)
  blob(12, 11, 4, lit)
  const t = tex(sh)
  TREE_TEX.set(key, t)
  return t
}

// a hex colour times a factor, clamped - the canopy's own lit and shadow tones
function shadeHex(hex, f) {
  // `rgb`, not `n`: every `n` in this project is a mix() hash, and the check that forbids signed
  // shifts of those reads names. A colour is not a hash and shifting it signed is safe, but
  // borrowing the name of the thing the rule is about is how a real one gets waved through later.
  const rgb = parseInt(hex.slice(1), 16)
  const c = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255]
    .map(v => Math.max(0, Math.min(255, Math.round(v * f))))
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
}

function tree(n) {
  const g = new T.Group()
  const h = 5.2 + (n % 4) * .9
  // a fifth turning, one in eleven in flower, the rest green - off the same hash as everything
  // else, so a street mixes without anyone placing it
  const col = (n >>> 6) % 11 === 3 ? pick(BLOOM, n >>> 9)
            : (n >>> 6) % 5 === 0 ? pick(TURNING, n >>> 9)
            : pick(LEAF, n >>> 9)
  // WIDER CANOPIES, which cost nothing. A tree is one quad whatever its size, so canopy spread
  // is the only way to add foliage to a frame without adding meshes to the town - and his are
  // broad. .78 of the height was a tall thin thing; his read closer to square.
  const wide = h * .95
// CUT OUT, NOT BLENDED. These used to say `transparent: true` alongside the alphaTest, and the
// two mean different things: alphaTest throws a texel away, `transparent` moves the whole mesh
// into the blended queue, which is sorted back to front every frame and DRAWN AFTER EVERYTHING
// OPAQUE. Nothing about this art needs blending - every texel is fully on or fully off.
//
// It cost the effect Robert asked for by name. The see-through silhouette is opaque and tests
// against the depth already written; trees and people were blended, so they had not been drawn
// when the silhouette ran and it could not see them. "You can see your car when it's being
// blocked by a building/tree" worked behind buildings and never once behind a tree.
  const m = new T.Mesh(new T.PlaneGeometry(wide, h),
    new T.MeshBasicMaterial({ map: treeTexture(col, (n >>> 11) & 15), transparent: false,
                              alphaTest: .5, side: T.DoubleSide }))
  // THE FIXED ROTATION THAT FACES THE CAMERA. Yaw to turn it to the camera's heading, then tilt
  // back by whatever is left of a right angle after the pitch, so the quad is square-on to the
  // view ray and the tree is never foreshortened.
  m.rotation.order = 'YXZ'
  m.rotation.y = YAW
  m.rotation.x = -(Math.PI / 2 - PITCH)
  m.position.y = h * .5
  g.add(m)
  shadow(g, h * .34, h * .34, h)
  g.userData.prop = 'tree'   // so the town's mix of street furniture can be counted, not assumed
  // WHICH PALETTE THIS ONE CAME OUT OF, hung on the tree rather than worked out again. The
  // colour is baked into a canvas texture, and a check running headless has no texels to read -
  // so without this the only thing a check could ask is whether the SOURCE still mentions BLOOM,
  // which is asking the rule instead of the result. Three mutations survived a sweep on exactly
  // that: no tree in flower, thin canopies and half-empty kerbs all passed unnoticed.
  g.userData.leaf = col
  return g
}

// A MAILBOX, which is the one thing left on the reference's kerbs that ours did not have. Two
// boxes: a post and a tin on top of it. It costs nothing extra because it takes a slot in the
// frontage mix rather than adding one - the bins had three and now have two.
function mailbox(n) {
  const g = new T.Group()
  box(g, 0, .55, 0, .12, 1.1, .12, '#6a5c48')
  box(g, 0, 1.18, .06, .34, .3, .52, pick(['#b9b4a6', '#8d949c', '#a8622f'], n >>> 7))
  g.userData.prop = 'mailbox'
  return g
}

// ------------------------------------------------------------------------------- street furniture
// STREET LIGHTING, MEASURED BEFORE IT WAS CHANGED. At one in the morning the road averaged 22.9
// in luminance and the grass beside it 19.6 - three levels out of 255 - and not one pixel in the
// whole frame was above 150. A driving game whose road vanishes for a third of its day.
//
// The lamp already existed; it just did not light anything. Its head was a Lambert material, so
// it went dark with everything else, and lamps were one of eight random pieces of street
// furniture rather than something a street has.
//
// ONE MATERIAL EACH, SHARED BY EVERY LAMP IN THE TOWN. Five hundred lamps each owning their
// materials is five hundred objects to update at dusk; three shared ones is three. main.js writes
// the night value to these once a frame and the whole town follows.
export const LAMP = {
  // unlit, so it stays the same brightness whatever the sun is doing - this is the bulb
  head: new T.MeshBasicMaterial({ color: 0xf3e2a8 }),
  // the pool on the road: additive, so it BRIGHTENS what is under it. A solid light-coloured
  // patch reads as a stain on the tarmac rather than as light falling on it.
  pool: new T.MeshBasicMaterial({
    color: 0xffce85, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  }),
}

// The lamp's materials are shared; WHEN they come on is sky.js's `lit`, because deciding that
// EVERY LIGHT IN THE TOWN, FROM ONE NUMBER. The lamps, the lit windows and the headlights come
// on together because they come on for the same reason - it is getting dark - and the one thing
// they must never do is disagree. They were three separate lines in main.js's frame loop, which
// no check can import, so a sweep could switch the street lamps off entirely and the suite stayed
// green.
//
// `dusk` is sky.js's `lit`. It takes the window material and the beams it should drive, so a
// check can hand it a 0 and a 1 and watch something change.
export function applyLights(dusk, { windowLit, beams = [] } = {}) {
  const glass = [0x3c, 0x58, 0x78], warm = [0xff, 0xd2, 0x8a]
  const mix = (a, b) => Math.round(a + (b - a) * dusk)
  if (windowLit) windowLit.color.setRGB(mix(glass[0], warm[0]) / 255, mix(glass[1], warm[1]) / 255, mix(glass[2], warm[2]) / 255)
  LAMP.pool.opacity = dusk * .55
  LAMP.head.color.setHex(dusk > .4 ? 0xfff0c0 : 0xf3e2a8)
  for (const b of beams) if (b) b.opacity = dusk * .32
  return { pool: LAMP.pool.opacity, beam: dusk * .32 }
}

// here made it the second definition of dusk in the codebase.
function streetLamp(n) {
  const g = new T.Group()
  box(g, 0, 2.6, 0, .26, 5.2, .26, '#5b6372')
  box(g, .9, 5.1, 0, 2.0, .22, .22, '#5b6372')
  const head = new T.Mesh(new T.BoxGeometry(.8, .26, .5), LAMP.head)
  head.position.set(1.8, 4.9, 0)
  g.add(head)
  // the pool of light, laid flat on the road the arm reaches over
  const pool = new T.Mesh(new T.CircleGeometry(7.4, 12), LAMP.pool)
  pool.rotation.x = -Math.PI / 2
  // ABOVE THE KERB'S TOP at .30, not its centre at .15 - see shadow() above. And above the
  // shadows at .34, because lamplight falls ON shadowed ground rather than under it.
  pool.position.set(3.4, .36, 0)
  g.add(pool)
  shadow(g, .8, .8, 5.2)
  g.userData.prop = 'lamp'   // so the town's mix of street furniture can be counted, not assumed
  return g
}
// POWER POLES, AND THE WIRES BETWEEN THEM. There is not one of his street-level frames without
// them: a creosote pole on the kerb, a crossarm near the top, and two wires running off to the
// next one, cutting across the whole picture at an angle nothing else in the town has.
//
// They are worth more than their size suggests. Every other line in this game runs along the
// road grid or stands upright; a slack wire crossing a junction is the one diagonal, and a
// diagonal is what stops a grid of boxes reading as a grid of boxes.
//
// The wire is .16 m thick, not the .05 a real one would be. At 8 pixels to the metre .05 is a
// third of a pixel - it would drop in and out between frames as the camera moved. .16 is about
// one pixel and holds still, which is what being drawn at 480x270 asks for.
const POLE = { high: 7.4, thick: .28, arm: 1.9, wire: .16, wood: '#6b513c', iron: '#3c3a39' }

export function powerPole(n, spanX, spanZ) {
  const g = new T.Group()
  box(g, 0, POLE.high / 2, 0, POLE.thick, POLE.high, POLE.thick, POLE.wood)
  box(g, 0, POLE.high - .7, 0, POLE.arm, .18, .18, POLE.iron)
  box(g, 0, POLE.high - 1.5, 0, POLE.arm * .7, .16, .16, POLE.iron)
  // the two wires, drawn as one long thin box each running to where the next pole stands. They
  // are children of the pole, so the pole's own rotation carries them down the street.
  if (spanX || spanZ) {
    const len = Math.hypot(spanX, spanZ)
    for (const [dy, out] of [[POLE.high - .7, POLE.arm * .34], [POLE.high - 1.5, -POLE.arm * .24]]) {
      const w = new T.Mesh(new T.BoxGeometry(POLE.wire, POLE.wire, len), solid(T, { color: POLE.iron }))
      w.position.set(out, dy, len / 2)
      g.add(w)
    }
  }
  shadow(g, POLE.thick, POLE.thick, POLE.high)
  g.userData.prop = 'pole'   // so the town's mix of street furniture can be counted, not assumed
  return g
}
export function bin(n) {
  const g = new T.Group()
  box(g, 0, .55, 0, .8, 1.1, .8, pick(['#2f6f4e', '#44515f'], n))
  box(g, 0, 1.15, 0, .92, .16, .92, '#262c38')
  shadow(g, .6, .6, 1.2)
  g.userData.prop = 'bin'   // so the town's mix of street furniture can be counted, not assumed
  return g
}
export function bench(n) {
  const g = new T.Group()
  box(g, 0, .45, 0, 2.2, .14, .7, '#a87f4e')
  box(g, 0, .78, -.3, 2.2, .5, .14, '#a87f4e')
  for (const s of [-1, 1]) box(g, s * .9, .22, 0, .14, .45, .64, '#4a505c')
  shadow(g, 1.3, 1.3, .9)
  g.userData.prop = 'bench'   // so the town's mix of street furniture can be counted, not assumed
  return g
}
export function hedge(n, w = 3.4) {
  const g = new T.Group()
  box(g, 0, .7, 0, w, 1.4, 1.1, pick(['#2f6b34', '#366f36', '#2a5f30'], n))
  shadow(g, w * .6, w * .6, 1.4)
  g.userData.prop = 'hedge'   // so the town's mix of street furniture can be counted, not assumed
  return g
}

// ------------------------------------------------------------------------------------------ neon
// A SIGN IS WHAT A BUILDING SAYS IT IS. The reference's diner frame is carried almost entirely by
// a cyan-and-red neon sign over a doorway, so these are not decoration - they are the thing that
// turns a stucco box into a shop you could name. Drawn as an emissive slab: Basic, not Lambert, so
// the sun does not shade it and it reads as lit rather than as painted.
// NAMED PLACES, NOT TRADES. His map plan labels every business on the island - Walt's Hardware,
// Earl's Barber, Lucky Pawn, Big Bob's, Salty's, North End Auto - and his street shots show them
// drawn on two-line boards, a name over a trade, the way DOT'S DINER is lettered in teal over
// red. A town signed DINER / BAR / MOTEL is a set of categories; a town signed DOCS and SALTYS
// is a place somebody lives.
//
// No apostrophes: the font has none, and a pixel sign reads perfectly well without one.
const SIGN_SHOPS = [
  { name: 'DOTS',    trade: 'DINER' },
  { name: 'SALTYS',  trade: 'BAR' },
  { name: 'WALTS',   trade: 'HARDWARE' },
  { name: 'EARLS',   trade: 'BARBER' },
  { name: 'LUCKY',   trade: 'PAWN' },
  { name: 'BIG BOBS', trade: 'TACOS' },
  { name: 'DOCS',    trade: 'LIQUOR' },
  { name: 'WELCHS',  trade: 'MARKET' },
  { name: 'NORTH END', trade: 'AUTO' },
  { name: 'SECOND TIME', trade: 'TIRES' },
  { name: 'PEARL AND SON', trade: 'JEWELER' },
  { name: 'SEA GRAPE', trade: 'MOTEL' },
  { name: 'THE PALMS', trade: 'CAFE' },
  { name: 'KEY',     trade: 'LAUNDRY' },
  { name: 'MARINA',  trade: 'SUPPLY' },
]
// the panel the trade sits on, which is where most of a sign's colour comes from
const SIGN_PANEL = ['#c4342f', '#1f6f8a', '#b8582a', '#2f6a3f', '#8a2f5a']
const SIGN_COLS = [PAL.neonCyan, PAL.neonPink, PAL.neonAmber, '#7af07a']
export function neonFor(n, w) {
  const g = new T.Group()
  const col = pick(SIGN_COLS, n)
  const shop = pick(SIGN_SHOPS, n >>> 3)
  const panel = pick(SIGN_PANEL, n >>> 7)

  // THE SIGN IS A TEXTURE WITH THE SHOP'S NAME ON IT, on two lines: the name lit in neon over a
  // coloured panel carrying the trade, which is how his diner board is lettered.
  //
  // AT THE SCALE THE GAME IS ACTUALLY DRAWN AT, read from view.js rather than typed here. This
  // was a hard-coded 5, which was right until the camera moved to 7 px/m to match his framing -
  // after which every sign in the town was drawn at five sevenths of the pixels it was shown at
  // and blown up, so the one thing a sign is for went soft. A number that has to agree with
  // another number in another file does not get typed twice.
  const H = 14
  const fits = (txt, wide) => txt.length * 4 - 1 <= wide - 2
  const px = Math.max(28, Math.round(w * PPM))
  const sh = sheet(px, H)
  sh.x.fillStyle = '#121726'
  sh.x.fillRect(0, 0, px, H)
  // the trade's panel along the bottom, then a hairline of neon along the top
  sh.x.fillStyle = panel
  sh.x.fillRect(0, 8, px, H - 8)
  sh.x.fillStyle = col
  sh.x.fillRect(0, 0, px, 1)

  // A NAME THAT DOES NOT FIT IS NOT DRAWN AT ALL - half a word on a shopfront looks like a bug,
  // and at this size there is no room to shrink into.
  const put = (txt, y, c) => {
    if (!fits(txt, px)) return false
    drawTextTo(sh.x, txt, Math.max(1, Math.round((px - (txt.length * 4 - 1)) / 2)), y, c, 1)
    return true
  }
  if (!put(shop.name, 2, col)) put(shop.trade, 2, col)
  put(shop.trade, 9, '#f4efe2')

  const board = new T.Mesh(
    new T.PlaneGeometry(w * .8, w * .8 * H / px),
    new T.MeshBasicMaterial({ map: tex(sh), transparent: false })
  )
  g.add(board)
  // what this shop is called, so a check can read the sign rather than guess at it
  g.word = shop.name
  g.trade = shop.trade
  return g
}

// ------------------------------------------------------------------------------- dressing a block
// Called once per block by world.js. Everything is hashed off the block so a street is the same
// street every time you drive down it.
// how full a back yard is, and how far in from the block edge it starts - far enough that
// nothing lands inside the ring of buildings round the outside
// AND WHAT A YARD COSTS. Three to six things per block was 1,046 extra meshes and took the
// frame rate from a steady 60 to 55 - eight per cent for the back gardens, which is a lot. The
// cost is not the mesh count: a tree is a QUAD WITH alphaTest, which cannot batch and has to be
// sorted, while a hedge is an ordinary opaque box. So a yard leans to hedges and holds fewer
// things, and the look survives because a hedge at five pixels per metre is a green mass and so
// is a tree.
// HOW FULL THE MIDDLE OF A BLOCK IS. Two to four things in a 54-metre yard is a lawn with a
// few dots on it, and from this camera a block interior was a quarter of the frame in one flat
// green. His blocks are planted over: measured, his frames are 25.6% foliage against our 17.4%.
// Raised with the sprites now drawn as opaque cut-outs rather than blended, which is what makes
// the extra ones affordable - the old note here, that 1,046 trees cost five frames a second, was
// measured when every one of them was being sorted against the others every frame.
const YARD = { least: 5, most: 9, clear: 15, treeIn: 6 }

// A FENCE ROUND THE BACK GARDEN - the last prop in the reference's street-level frames that had
// no equivalent here.
//
// It is FOUR OPAQUE BOXES A BLOCK, not a row of pickets. The yards taught the rule: a tree is a
// quad with alphaTest, which cannot batch and has to be sorted, and 1,046 of them cost five
// frames a second; a hedge is an ordinary opaque box and costs nothing worth measuring. A picket
// at seven pixels per metre is one pixel wide, so pickets as geometry would be hundreds of
// meshes to draw something no one can see. One low rail per side reads as a fence and batches.
//
// Housing only. Downtown and the Strip have no front gardens to bound, and his do not either.
const FENCE = { at: 12.4, high: .9, thick: .14, skip: 5 }
const FENCE_PAINT = ['#cdc8bd', '#c6c3bb', '#b9b2a4', '#c9c4c4']
const fencedDistrict = name => name !== 'DOWNTOWN' && name !== 'THE STRIP'

function fenceSide(long, n) {
  const g = new T.Group()
  box(g, 0, FENCE.high / 2, 0, long, FENCE.high, FENCE.thick, pick(FENCE_PAINT, n >>> 9))
  g.userData.prop = 'fence'
  return g
}

export function dressBlock(scene, c, r, bx, bz, b, pave, addParked, district, nameAt) {
  const n0 = mix(c + 90, r + 90, 17)

  // the fence goes up before the yard is planted, so a hedge can stand against it
  if (district && fencedDistrict(district.name)) {
    for (let side = 0; side < 4; side++) {
      const n = mix(n0 + 611, side, 23)
      if (n % FENCE.skip === 0) continue          // a gap where a garden opens onto the next
      const long = FENCE.at * 2
      const m = fenceSide(long, n)
      const off = FENCE.at
      // EACH FENCE ASKS WHERE IT IS, not where its block is. A fence sits 12.4 m either side of
      // the centre, so a block straddling a district line put six of them downtown - found by
      // asking the position rather than bounding the count.
      const fx = side === 2 ? bx - off : side === 3 ? bx + off : bx
      if (nameAt && !fencedDistrict(nameAt(fx))) continue
      if (side === 0) m.position.set(bx, 0, bz - off)
      else if (side === 1) m.position.set(bx, 0, bz + off)
      else if (side === 2) { m.position.set(bx - off, 0, bz); m.rotation.y = Math.PI / 2 }
      else { m.position.set(bx + off, 0, bz); m.rotation.y = Math.PI / 2 }
      scene.add(m)
    }
  }

  // THE YARD IN THE MIDDLE. The buildings ring the edge of a block and the inside was left as
  // bare lawn - a flat green rectangle in the middle of every block in the town, which from this
  // camera is a lot of nothing. The reference's blocks are full: trees over the back gardens,
  // hedges between them, things in the yards.
  //
  // The ring of buildings sits a building's depth in from the edge, so anything inside INNER is
  // in open ground and cannot land in a wall. No wall test is needed, and none is available
  // here - this file does not know what a building is.
  const INNER = b / 2 - YARD.clear
  const many = YARD.least + (n0 >>> 5) % (YARD.most - YARD.least + 1)
  for (let i = 0; i < many; i++) {
    const n = mix(n0 + i * 31, c * 7 + r, 53)
    const ox = (((n >>> 3) % 1000) / 1000 - .5) * 2 * INNER
    const oz = (((n >>> 13) % 1000) / 1000 - .5) * 2 * INNER
    const what = n % 10
    const g = what < YARD.treeIn ? tree(n) : hedge(n, 2 + (n >>> 23) % 3)
    g.position.set(bx + ox, 0, bz + oz)
    g.rotation.y = ((n >>> 19) % 4) * Math.PI / 2
    scene.add(g)
  }

  // palms along the kerb, on the pavement, spaced so they never stand in a junction
  for (let side = 0; side < 4; side++) {
    // THREE OR FOUR, NEVER TWO. Both ends of a frontage are always a lamp (below), so a frontage
    // of two was two lamps and nothing else - and half of them were. That left the bin, the bench
    // and the hedge fighting over the single middle slot of the other half, and the town ended up
    // with nine bins in it. Three or four means every frontage has at least one slot that is free
    // to be something other than a light.
    // FIVE OR SIX, NOT THREE OR FOUR. Planting the yards moved nothing a driver can see: the
    // green share of a street view stayed at .174 against his .256, because a block's interior
    // is behind its own buildings from this camera. What a street shows is its KERB, and both
    // ends of a frontage are a lamp, so three slots meant one or two things per side that were
    // not a light. Doubled, and the mix below leans harder on canopies.
    const count = 5 + (mix(n0, side, 5) % 2)
    for (let i = 0; i < count; i++) {
      const n = mix(n0, side * 31 + i, 77)
      if (n % 7 === 0) continue
      const t = (i + 1) / (count + 1) - .5
      const along = t * (b - 8)
      const off = b / 2 + pave * .55
      let x = bx, z = bz
      if (side === 0) { x += along; z -= off }
      else if (side === 1) { x += along; z += off }
      else if (side === 2) { x -= off; z += along }
      else { x += off; z += along }
      if (onRoad(x, z)) continue

      // A LAMP AT EACH END OF EVERY FRONTAGE, before anything else gets a say. Lighting is not
      // decoration you roll for - a street either has lights down it or it does not, and this one
      // did not, because a lamp was one of eight things that might turn up in a given spot.
      // A LAMP AT EVERY END WAS TOO MANY LAMPS. Street lighting wants to run down a street rather
      // than be rolled for, which is why the ends were reserved for it - but reserving BOTH ends
      // of every frontage put 846 lamps in the town against 510 pieces of vegetation, and the
      // reference's streets are green with lamps between the trees rather than the other way
      // round. One end per frontage is still a lit street; the other end is planted.
      const ends = i === 0 || (i === count - 1 && ((n >>> 17) & 1) === 0)
      // the middle slots, rebalanced. A palm is still the commonest thing on a kerb, but a bin and
      // a bench are now ordinary street furniture rather than a 1-in-10 roll on a slot that half
      // the frontages did not have.
      // AND MORE OF IT IS A TREE. A leafy canopy is the thing that reads at five pixels per
      // metre - a palm is a trunk and a few pixels of frond, and a bin is three pixels. The
      // reference's streets are lined with canopies; ours were lined with bins and benches.
      // TWENTY-TWO SLOTS, counted out so nothing falls off the end. Leaning the mix towards
      // canopies by moving the tree's upper bound swallowed the bin's slot whole and the town
      // built with no bins at all - the ranges are a ladder and raising one rung treads on the
      // next. Written out as a ladder with its totals so it can be read in one look:
      //   palm 4, tree 11, lamp 1, bin 2, mailbox 1, bench 2, hedge 1 - of 22.
      const what = n % 22
      const g = ends ? streetLamp(n)
              : what < 4 ? palm(n)
              : what < 15 ? tree(n)
              : what < 16 ? streetLamp(n)
              : what < 18 ? bin(n)
              : what < 19 ? mailbox(n)
              : what < 21 ? bench(n)
              : hedge(n)
      g.position.set(x, 0, z)
      g.rotation.y = (side < 2 ? 0 : Math.PI / 2) + ((n >>> 9) % 5 - 2) * .05
      scene.add(g)
    }
  }

  // a yard hedge or two in the middle of the block, so the inside of a block is not bare grass
  for (let i = 0; i < 2; i++) {
    const n = mix(n0, 200 + i, 13)
    if (n % 3) continue
    const g = hedge(n, 5)
    g.position.set(bx + ((n >>> 5) % 20 - 10), 0, bz + ((n >>> 11) % 20 - 10))
    g.rotation.y = (n % 2) * Math.PI / 2
    scene.add(g)
  }

  // cars at the kerb. The reference's streets are lined with them and they do most of the work of
  // making a street look used rather than swept.
  for (let side = 0; side < 4; side++) {
    const n = mix(n0, 400 + side, 23)
    if (n % 3 === 0) continue
    const t = ((n >>> 4) % 100) / 100 - .5
    const along = t * (b - 14)
    const off = b / 2 + pave + 1.9
    let x = bx, z = bz, rot = Math.PI / 2
    if (side === 0) { x += along; z -= off }
    else if (side === 1) { x += along; z += off }
    else if (side === 2) { x -= off; z += along; rot = 0 }
    else { x += off; z += along; rot = 0 }
    addParked(x, z, rot, n)
  }
}

// THE HARBOUR, and the fish house. The video: "up at the top, a little downtown area, a small
// harbor with a row of shops and the fish house and marina across the water."
//
// We had a district CALLED the marina and nothing in it that a marina has. This is a quay along
// the eastern shore with a row of low shops facing the water, a fish house at the end of it with
// its own pitched roof, and bollards and moored boats on the water beside it - the things that
// make a waterfront read as a waterfront rather than as a street that happens to stop.
export const HARBOUR = { x: 515, z: 0, run: 110, shops: 5 }

export function buildHarbour(scene) {
  const g = new T.Group()
  const put = (w, h2, d, x, y, z, c) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h2, d), solid(T, { color: c }))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  // THE QUAY: a stone lip along the water, raised a step above the ground
  put(9, .7, HARBOUR.run, 11, .35, 0, '#b9b4a6')
  // bollards along its edge, every eight metres
  for (let z = -HARBOUR.run / 2 + 6; z < HARBOUR.run / 2; z += 8) put(.5, .9, .5, 14.4, .9, z, '#6f767f')

  // A ROW OF SHOPS facing the water, each one a different front - the thing the video calls out
  const fronts = ['#d8484a', '#e8973a', '#2f7fd8', '#4aa35c', '#a86fd0']
  for (let i = 0; i < HARBOUR.shops; i++) {
    const z = -HARBOUR.run / 2 + 14 + i * 18
    put(10, 5.4, 12, -2, 2.7, z, '#cbc8c1')              // the shop
    put(10.4, .5, 13, -2, 5.5, z, '#8d949c')             // its parapet
    put(.3, 1.6, 9, 3.2, 1.9, z, '#2b4a66')              // glass on the water side
    put(1.1, .2, 9.4, 3.9, 3.5, z, fronts[i % fronts.length])   // and an awning over it
  }

  // THE FISH HOUSE at the end: bigger, pitched roof, and a sign board on the front
  const fx = -4, fz = HARBOUR.run / 2 + 6
  put(16, 6.2, 14, fx, 3.1, fz, '#c9c6be')
  for (let i = 0; i < 5; i++) {                           // a pitch, as stacked slabs
    const t = i / 5
    put(16 - t * 13, .7, 14 - t * 11, fx, 6.4 + i * .62, fz, '#51708f')
  }
  put(11, 1.5, .3, fx, 5.2, fz - 7.2, '#1d6f86')          // the sign board
  put(9.4, .9, .34, fx, 5.2, fz - 7.35, '#e9ecf2')        // and its lettering block

  g.position.set(HARBOUR.x, 0, HARBOUR.z)
  scene.add(g)
  return g
}
