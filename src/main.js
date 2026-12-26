// NEON KEYS - step 1: the look.
//
// Nothing moves yet and that is deliberate. This step exists to settle the two things every later
// step inherits and neither of which can be changed cheaply afterwards: the size of the frame, and
// the angle it is drawn from. Both are checked against the reference by eye, which is the only way
// an art direction can be checked.
//
// On screen: sea, a sand spit, grass, a strip of road, a kerb, and three boxes standing on it at
// known heights - a 3 m building, a 1.4 m van and a 0.6 m kerbside box. Three heights because one
// box tells you nothing about a camera angle; three tell you how fast things grow upward on screen,
// which is exactly what the pitch controls.

import { makeView, aimAt, resize, PPM, WIDTH, HEIGHT } from './view.js'
import { groundTex, PAL, sheet, tex, grain, mix } from './pixels.js'

const T = window.THREE
const view = makeView(document.getElementById('screen'))
const { scene, cam, gl } = view

// ---------------------------------------------------------------------------------- the ground
// One mesh per surface, each a flat plane at its own tiny height so they never z-fight. The world
// is 160 m across for now; step 3 replaces all of this with a real island.
function slab(kind, x, z, w, d, y) {
  const t = groundTex(kind)
  t.repeat.set(w / 4, d / 4)                      // a tile is 4 m, as pixels.js says
  const m = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshLambertMaterial({ map: t })
  )
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  scene.add(m)
  return m
}

// THE COASTLINE, which is the shot the reference opens its beach scenes with: sea at the bottom
// of the frame, a strip of sand, the coast road, then the town on grass behind it. Laid out in
// metres from the camera's own 30 m depth of view so all four bands are in one frame - a layout
// that puts the sea behind the camera teaches you nothing about how the sea looks.
slab('sea',   0,  10, 220, 60, -0.06)
slab('sand',  0, -23, 220, 11, -0.03)
slab('grass', 0, -50, 220, 30,  0.00)
slab('road',  0, -32, 220,  9,  0.02)

// the kerb: a thin raised lip either side of the road, which is what tells you at a glance that
// the road is a road and not a grey field
for (const z of [-36.9, -27.1]) {
  const k = new T.Mesh(
    new T.BoxGeometry(220, .22, .7),
    new T.MeshLambertMaterial({ color: PAL.kerb[1] })
  )
  k.position.set(0, .11, z)
  scene.add(k)
}

// the centre line, dashed
for (let x = -104; x < 104; x += 7) {
  const d = new T.Mesh(
    new T.PlaneGeometry(2.8, .45),
    new T.MeshBasicMaterial({ color: PAL.line })
  )
  d.rotation.x = -Math.PI / 2
  d.position.set(x, .045, -32)
  scene.add(d)
}

// ------------------------------------------------------------------- three boxes of known height
// A stand-in building, a stand-in van, a stand-in bollard. Their job is to be measured, not admired.
function box(x, z, w, h, d, col) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshLambertMaterial({ color: col })
  )
  m.position.set(x, h / 2, z)
  scene.add(m)
  return m
}
box(-11, -45, 9, 3.0, 7, '#e5d2b0')      // building: stucco
box(  2, -44, 2.2, 1.4, 4.4, '#d8484a')  // van
box(  9, -38, .6, .6, .6,   '#2f6f4e')   // kerbside box

// ------------------------------------------------------------------------------------- the frame
aimAt(cam, 0, -33)
addEventListener('resize', () => resize(view))

// A still frame needs no loop, but one render on the next tick lets the textures finish uploading.
requestAnimationFrame(() => {
  gl.render(scene, cam)
  document.getElementById('boot').classList.add('gone')
})

// the handle every check and screenshot uses, as in the other project here
window.__nk = { view, scene, cam, T, WIDTH, HEIGHT, PPM,
  shot: () => { gl.render(scene, cam); return true } }
