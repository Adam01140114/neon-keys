// NEON KEYS - steps 1 to 4: the look, a car, the island and the town.
//
// Step 1 settled the frame (426x240, blown up) and the camera (orthographic, fixed 3/4). This step
// puts a car on the road and makes driving it feel like driving. Everything else is still a
// stand-in: the island is four coloured bands and the town is three boxes. That is on purpose -
// handling is the thing a game of this kind lives or dies on, so it gets settled before anything
// is built on top of it.

import { makeView, aimAt, resize, PPM } from './view.js'
import { groundTex, PAL } from './pixels.js'
import { buildWorld, TOWN, onRoad } from './world.js'
import { makeTraffic, makeWalkers, stepTraffic, stepWalkers } from './life.js'
import { makeHud, drawHud } from './hud.js'
import { buildCar, newCar, stepCar, PAINT, CAR } from './car.js'

const T = window.THREE
const view = makeView(document.getElementById('screen'))
const { scene, cam, gl } = view

// --------------------------------------------------------------------------------- the island
// Everything about the town is in world.js and is a pure function of position - no Math.random()
// anywhere, so driving away and coming back gives the same town, and two screenshots differ only
// by whatever was changed between them.
buildWorld(scene)

// ----------------------------------------------------------------------------------- the living
// Pools, not lists: a fixed number of cars and people, born just outside the frame and recycled
// once they fall behind, so the cost is flat however long you drive.
const traffic = makeTraffic(scene)
const walkers = makeWalkers(scene)
const hud = makeHud()

// The player's state that the HUD reads. Money and wanted are stubs until step 8 puts police in -
// the readouts are built now so the layout is settled before anything depends on it.
const you = { money: 1250, wanted: 0, place: 'NEON KEYS' }
const PLACES = ['NORTH KEY', 'THE STRIP', 'OLD TOWN', 'SOUTH SHORE', 'MARINA']

// ------------------------------------------------------------------------------------- the car
// start on the highway, pointing east along the island's spine
const me = newCar(-TOWN.width / 2 + 20, 0, Math.PI / 2, PAINT[0])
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

  // Traffic and people run on the real frame time rather than the fixed step: they have no
  // exponential terms that would care, and stepping 22 cars at 120 Hz is work nobody can see.
  const dt = Math.min(.05, now - (frame.last || now)); frame.last = now
  stepTraffic(traffic, me, dt, now)
  stepWalkers(walkers, me, dt, now)

  me.mesh.position.set(me.x, 0, me.z)
  me.mesh.rotation.y = me.a

  // The camera sits ahead of the car by a little of its own velocity, so you see where you are
  // going rather than where you are. Snapped to the pixel grid by aimAt - without that the whole
  // world shimmers as you drive, which is the single most common way pixel art in 3D goes wrong.
  aimAt(cam, me.x + me.vx * .45, me.z + me.vz * .45)

  gl.render(scene, cam)

  // the place name comes from where you are, so the town reads as having districts
  const col = Math.floor((me.x + TOWN.width / 2) / TOWN.pitchX)
  you.place = PLACES[((col % PLACES.length) + PLACES.length) % PLACES.length]
  drawHud(hud, { money: you.money, wanted: you.wanted, place: you.place,
    speed: me.v, x: me.x, z: me.z, heading: me.a })
}
requestAnimationFrame(frame)
addEventListener('resize', () => resize(view))
document.getElementById('boot').classList.add('gone')

window.__nk = { view, scene, cam, T, me, PPM, CAR, traffic, walkers, hud, you,
  put: (x, z, a) => { me.x = x; me.z = z; me.a = a ?? me.a; me.v = me.vx = me.vz = 0 },
  drive: (secs, input) => {            // for checks: run the model without a browser frame
    const n = Math.round(secs / STEP)
    for (let i = 0; i < n; i++) stepCar(me, { gas: 0, brake: 0, steer: 0, hand: false, ...input }, STEP)
    return { x: me.x, z: me.z, a: me.a, v: me.v, slip: me.slip }
  } }
