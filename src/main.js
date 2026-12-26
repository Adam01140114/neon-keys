// NEON KEYS - steps 1 and 2: the look, and a car you can drive.
//
// Step 1 settled the frame (426x240, blown up) and the camera (orthographic, fixed 3/4). This step
// puts a car on the road and makes driving it feel like driving. Everything else is still a
// stand-in: the island is four coloured bands and the town is three boxes. That is on purpose -
// handling is the thing a game of this kind lives or dies on, so it gets settled before anything
// is built on top of it.

import { makeView, aimAt, resize, PPM } from './view.js'
import { groundTex, PAL } from './pixels.js'
import { buildCar, newCar, stepCar, PAINT, CAR } from './car.js'

const T = window.THREE
const view = makeView(document.getElementById('screen'))
const { scene, cam, gl } = view

// ---------------------------------------------------------------------------------- the ground
function slab(kind, x, z, w, d, y) {
  const t = groundTex(kind)
  t.repeat.set(w / 4, d / 4)
  const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshLambertMaterial({ map: t }))
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  scene.add(m)
  return m
}
slab('sea',   0,  10, 900, 300, -0.06)
slab('sand',  0, -23, 900,  11, -0.03)
slab('grass', 0, -70, 900, 100,  0.00)
slab('road',  0, -32, 900,   9,  0.02)

for (const z of [-36.9, -27.1]) {
  const k = new T.Mesh(new T.BoxGeometry(900, .22, .7),
    new T.MeshLambertMaterial({ color: PAL.kerb[1] }))
  k.position.set(0, .11, z); scene.add(k)
}
for (let x = -440; x < 440; x += 7) {
  const d = new T.Mesh(new T.PlaneGeometry(2.8, .45), new T.MeshBasicMaterial({ color: PAL.line }))
  d.rotation.x = -Math.PI / 2
  d.position.set(x, .045, -32); scene.add(d)
}

// a few stand-in buildings and parked cars, spaced along the road, so there is something to
// measure your speed against. Without landmarks a car on an empty plane feels like it is not moving.
for (let i = -12; i <= 12; i++) {
  const b = new T.Mesh(new T.BoxGeometry(9 + (i % 3) * 2, 3 + (i % 4), 7),
    new T.MeshLambertMaterial({ color: ['#e5d2b0', '#d9c0a0', '#cdd8dd'][((i % 3) + 3) % 3] }))
  b.position.set(i * 26, (3 + (i % 4)) / 2, -45)
  scene.add(b)
  if (i % 2) {
    const p = buildCar(PAINT[((i * 7) % PAINT.length + PAINT.length) % PAINT.length])
    p.position.set(i * 26 + 9, 0, -38.5)
    p.rotation.y = Math.PI / 2
    scene.add(p)
  }
}

// ------------------------------------------------------------------------------------- the car
const me = newCar(0, -34, Math.PI / 2, PAINT[0])
me.mesh = buildCar(me.paint)
scene.add(me.mesh)

// ------------------------------------------------------------------------------------ the input
const keys = new Set()
addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault()
  keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
const held = (...c) => c.some(k => keys.has(k))

function readInput() {
  return {
    gas:   held('KeyW', 'ArrowUp') ? 1 : 0,
    brake: held('KeyS', 'ArrowDown') ? 1 : 0,
    steer: (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0),
    hand:  held('Space'),
  }
}

// ------------------------------------------------------------------------------------- the loop
// A FIXED TIMESTEP. The handling model approaches its targets exponentially and would otherwise
// behave differently on a 120 Hz screen than on a 60 Hz one - the car would corner better on a
// better monitor, which is the kind of bug that is almost impossible to notice and impossible to
// tune around. The accumulator is clamped so a backgrounded tab does not come back and simulate
// four seconds of driving in one frame.
const STEP = 1 / 120
let acc = 0, last = performance.now() / 1000

function frame(now) {
  requestAnimationFrame(frame)
  now /= 1000
  acc += Math.min(.25, now - last)
  last = now

  const input = readInput()
  while (acc >= STEP) { stepCar(me, input, STEP); acc -= STEP }

  me.mesh.position.set(me.x, 0, me.z)
  me.mesh.rotation.y = me.a

  // The camera sits ahead of the car by a little of its own velocity, so you see where you are
  // going rather than where you are. Snapped to the pixel grid by aimAt - without that the whole
  // world shimmers as you drive, which is the single most common way pixel art in 3D goes wrong.
  aimAt(cam, me.x + me.vx * .45, me.z + me.vz * .45)

  gl.render(scene, cam)
}
requestAnimationFrame(frame)
addEventListener('resize', () => resize(view))
document.getElementById('boot').classList.add('gone')

window.__nk = { view, scene, cam, T, me, PPM, CAR,
  put: (x, z, a) => { me.x = x; me.z = z; me.a = a ?? me.a; me.v = me.vx = me.vz = 0 },
  drive: (secs, input) => {            // for checks: run the model without a browser frame
    const n = Math.round(secs / STEP)
    for (let i = 0; i < n; i++) stepCar(me, { gas: 0, brake: 0, steer: 0, hand: false, ...input }, STEP)
    return { x: me.x, z: me.z, a: me.a, v: me.v, slip: me.slip }
  } }
