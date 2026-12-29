// THE SEAPLANE, and the one mission that uses it.
//
//   "You might notice I also added this plane to the lineup, which doesn't actually work yet, but
//    I made to hopefully add flying missions later. [...] Brian wants you to go pick up a load of
//    powdered sugar, wink wink, at the trailer park and bring it to the sea plane off the end of
//    the pier. Then he wants you to fly it across the island to drop it off on a drop spot on the
//    beach. I made the flying mechanics pretty easy and basic, so the plane pretty much just
//    steers like a car. And since the package keeps some of the plane speed when you drop it, you
//    have to let go a little early. So there's a tiny bit of skill involved."
//
// Two things in there are the design, and both are deliberate:
//
//   IT STEERS LIKE A CAR. No pitch, no roll, no stall, no throttle curve. The same two inputs
//   that drive everything else on this island fly this, and the plane simply sits at a height.
//   A flight model would be a second game to learn for one mission.
//
//   THE PACKAGE KEEPS THE PLANE'S SPEED. That single line is the whole skill: the drop is a
//   projectile, so releasing over the X puts the sugar well past it. You have to let go early,
//   and how early depends on how fast you are going. It is also the only part of this that can
//   be got wrong quietly, so it is a function with a check on it rather than a few lines inside
//   a frame.

import { solid } from './pixels.js'

const T = window.THREE

export const PLANE = {
  speed: 46,         // m/s in the air - noticeably faster than any car, so the island shrinks
  turn: 1.15,        // rad/s, which is lazy enough that you have to plan a run at the beach
  height: 24,        // how high it flies, and the whole reason the drop needs leading
  gravity: 19.6,     // m/s^2 for the falling package - twice real, because real looks like a leaf
  liftAt: 10,        // m/s at which it leaves the water
  aboard: 7,         // metres: how close you have to be on foot to climb in
  onWater: 1,        // and below this height it is on the water, so you may climb out again
}

// `r` is how big the falling load is - the beach X has its own radius, this is the crate
// CAN YOU GET OUT? Down, and over something you can stand on.
//
// Height was the obvious half: stepping out at cruise drops you onto the island from twenty-four
// metres. The other half is that this is a SEAPLANE, so "landed" and "over land" are different
// questions - it sits perfectly happily on the sea. Taxi it out and climb out and the player
// ends up standing on open water, six hundred metres from the island, with nothing to do but
// get back in. Walk away from the plane first and there is not even that.
//
// `overWater` is passed in rather than looked up, so this stays a rule about the plane and does
// not drag the whole island into a file about flying.
export const canExit = (plane, overWater = false) =>
  (plane.y ?? 0) <= PLANE.onWater && !overWater

export const PACK = { r: 1.1, drag: .04 }

// HOW LONG A PACKAGE DROPPED FROM `height` STAYS IN THE AIR. Plain projectile fall, no drag on
// the vertical: t = sqrt(2h/g).
export const fallTime = (h = PLANE.height, g = PLANE.gravity) => Math.sqrt(2 * h / g)

// WHERE IT WILL LAND IF YOU RELEASE NOW. This is the number the whole mission turns on, and it
// is why you let go early: at 46 m/s and 24 m up, the sugar travels 72 metres past the point you
// released it. Releasing over the X misses the X by the length of the beach.
export function landingSpot(plane, h = PLANE.height) {
  const t = fallTime(h)
  // THE PLANE'S OWN SPEED, not the top speed. This read PLANE.speed, so the lead was the same
  // whether you came in flat out or crawling - and the lead changing with your speed IS the
  // "tiny bit of skill" the video is talking about. With a constant lead the drop is a fixed
  // offset you learn once and never think about again.
  const v = plane.v ?? PLANE.speed
  return {
    x: plane.x + Math.sin(plane.a) * v * t,
    z: plane.z + Math.cos(plane.a) * v * t,
    after: t,
  }
}

// so the HUD can draw a marker where the drop would land, which is how a player learns the lead
export const leadDistance = (h = PLANE.height, v = PLANE.speed) => v * fallTime(h)

// FLYING, which is driving with the collisions left out. `steer` is -1..1 and `gas` is 0..1,
// exactly as the car takes them.
export function stepPlane(p, input, dt) {
  const gas = input.gas || 0
  const steer = input.steer || 0
  p.v = (p.v ?? 0) + (gas > 0 ? 30 : -14) * dt
  p.v = Math.max(0, Math.min(PLANE.speed, p.v))
  // it turns more slowly the slower it goes, like anything with wings, and not at all stopped
  p.a = (p.a ?? 0) + steer * PLANE.turn * dt * Math.min(1, p.v / PLANE.liftAt)
  p.x = (p.x ?? 0) + Math.sin(p.a) * p.v * dt
  p.z = (p.z ?? 0) + Math.cos(p.a) * p.v * dt
  // height follows speed: below liftAt it is on the water, above it climbs to its cruise
  const want = p.v >= PLANE.liftAt ? PLANE.height : 0
  p.y = (p.y ?? 0) + (want - (p.y ?? 0)) * Math.min(1, dt * 1.1)
  p.flying = p.y > PLANE.onWater
  return p
}

// LET GO. The package leaves with the plane's own velocity, which is the point.
export function release(plane) {
  return {
    x: plane.x, y: plane.y ?? PLANE.height, z: plane.z,
    vx: Math.sin(plane.a) * plane.v,
    vz: Math.cos(plane.a) * plane.v,
    vy: 0, live: true, landed: false,
  }
}

export function stepPackage(pkg, dt) {
  if (!pkg || !pkg.live || pkg.landed) return pkg
  pkg.vy -= PLANE.gravity * dt
  pkg.x += pkg.vx * dt
  pkg.z += pkg.vz * dt
  pkg.y += pkg.vy * dt
  // a little drag on the horizontal, so a drop from very fast is not a perfectly flat throw
  pkg.vx -= pkg.vx * PACK.drag * dt
  pkg.vz -= pkg.vz * PACK.drag * dt
  if (pkg.y <= 0) { pkg.y = 0; pkg.landed = true }
  return pkg
}

// ----------------------------------------------------------------------------- what it looks like

export function buildPlane(paint = '#e8e4d8') {
  const g = new T.Group()
  const mat = c => solid(T, { color: c })
  const add = (w, h, d, x, y, z, c) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  add(1.9, 1.5, 8.4, 0, 1.4, 0, paint)            // fuselage
  add(13.5, .34, 2.1, 0, 2.3, .3, paint)          // the wing, high and straight: a seaplane's
  add(5.2, .3, 1.3, 0, 2.5, -3.5, paint)          // tailplane
  add(.34, 2.0, 1.4, 0, 3.1, -3.6, paint)         // fin
  add(1.3, 1.1, 1.3, 0, 1.9, 4.2, '#3a4252')      // the nose and its glass
  for (const sx of [-1, 1]) add(.5, .7, 5.2, sx * 2.6, .35, .4, '#b9b4a6')   // and the floats
  g.userData.plane = true
  return g
}

// --------------------------------------------------------------------------------- THE BIPLANE
//
// REFERENCE-FRAMES.md, t=476, lists what his vehicle row has and this island did not: "A city
// BUS, a GARBAGE TRUCK, a BIPLANE, a seaplane." The first three are in now. This is the fourth,
// and it is a real aircraft you walk up to and fly rather than scenery in the sky - his is in
// the LINEUP, which is a row of things you can get into.
//
// IT FLIES THE SAME WAY, deliberately. stepPlane is the whole flight model and it is shared:
// "I made the flying mechanics pretty easy and basic, so the plane pretty much just steers like
// a car." A second flight model would be a second game to learn for the sake of one more shape.
//
// WHAT MAKES IT READ AS A BIPLANE from 52 degrees up is the SECOND WING. From above you see a
// wing, and one wing is a seaplane; two wings with daylight between them, offset so the lower
// one shows past the upper, is the only thing at this size that says biplane. The struts are
// three meshes that are mostly there for the shadow they cast between the wings.
export const BIPLANE_AT = { x: -502, z: 281, a: Math.PI / 2 }

export function buildBiplane(paint = '#c4553f') {
  const g = new T.Group()
  const mat = c => solid(T, { color: c })
  const add = (w, h, d, x, y, z, c) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  add(1.5, 1.3, 7.0, 0, 1.3, 0, paint)             // fuselage, shorter and fatter than the seaplane's
  add(10.6, .30, 1.9, 0, 2.5, .6, paint)           // UPPER wing, over the cockpit
  add(9.4, .30, 1.7, 0, 1.0, -.2, paint)           // LOWER wing, set back so both show from above
  for (const sx of [-1, 1]) {
    add(.22, 1.2, .22, sx * 2.4, 1.75, .4, '#8e8574')     // the struts between the wings
    add(.22, 1.2, .22, sx * 4.3, 1.75, .4, '#8e8574')
  }
  add(3.8, .26, 1.2, 0, 1.9, -3.0, paint)          // tailplane
  add(.26, 1.5, 1.1, 0, 2.5, -3.1, paint)          // fin
  add(1.2, 1.0, .9, 0, 1.5, 3.3, '#2e3442')        // the cowling
  add(.30, 2.8, .18, 0, 1.5, 3.8, '#3d4454')       // and the propeller disc, edge on
  for (const sx of [-1, 1]) add(.34, .62, .62, sx * 1.5, .32, 1.1, '#191d28')   // wheels, not floats
  add(.26, .44, .44, 0, .24, -2.9, '#191d28')                                    // and a tailwheel
  g.userData.plane = true
  g.userData.biplane = true
  return g
}
