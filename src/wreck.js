// WHAT HAPPENS TO A CAR THAT HAS BEEN HIT ENOUGH, straight from the video's vehicle chapter:
//
//   "Every vehicle has health, and the harder you hit something, the more health it loses. Once
//    the car loses enough health, it starts smoking and doesn't go as fast. And then, if you hit
//    zero, it catches fire and eventually blows up. Also, as you can see, there are parts on each
//    vehicle that can fall off when enough damage is dealt. [...] The explosion can also cause
//    other cars to catch fire. So, you can set off a whole chain reaction."
//
// The state machine is here and the drawing is below it, so the rules can be checked without a
// canvas. A car is in exactly one of four states, and it only ever moves forward through them:
//   whole -> smoking -> burning -> gone
//
// It never moves back. A smoking car you repair at the garage is a new state set from outside,
// not this stepper walking backwards - a fire that puts itself out because you drove carefully
// is not a fire.

import { mix } from './pixels.js'

const T = window.THREE

export const BURN = {
  smokeAt: 34,      // hp at or below which it smokes, out of 100
  limp: .72,        // and what fraction of its speed it can still manage while it does
  fuse: 3.2,        // seconds between catching fire and going up
  blast: 11,        // metres the explosion reaches
  // THESE TWO TOGETHER DECIDE WHETHER CHAINS HAPPEN AT ALL, and the first pair I picked meant
  // they never did: 58 damage falling off with distance left a healthy car two metres from a
  // blast on 52 hp, comfortably above the 26 it needed to catch. One car went up and the street
  // just watched. The video is explicit that it does not work that way - "the explosion can also
  // cause other cars to catch fire, so you can set off a whole chain reaction" - so a blast now
  // very nearly destroys what it touches, and a car inside about half the radius lights up.
  blastHurt: 92,    // hp it takes off at the centre, falling to nothing at the edge
  chainAt: 34,      // a car left at or under this hp by a blast catches fire itself
  shove: 14,        // m/s the blast throws cars outward at its centre
}

const SMOKING = 'smoking'
const BURNING = 'burning'
const GONE = 'gone'

export const isSmoking = c => c.burn === SMOKING
export const isBurning = c => c.burn === BURNING
export const isGone = c => c.burn === GONE

// how fast this car is allowed to go, as a fraction of its own top speed
export const speedFactor = c => (c.burn === SMOKING || c.burn === BURNING) ? BURN.limp : 1

// SET THE STATE FROM THE HEALTH. Called whenever a car's hp changes, and only ever forward.
export function gradeDamage(c, t) {
  if (c.burn === GONE || c.burn === BURNING) return c.burn
  const hp = c.hp ?? 100
  if (hp <= 0) return ignite(c, t)
  if (hp <= BURN.smokeAt) c.burn = SMOKING
  return c.burn
}

// light it, and start the fuse. Safe to call on something already burning - it does not restart.
export function ignite(c, t) {
  if (c.burn === BURNING || c.burn === GONE) return c.burn
  c.burn = BURNING
  c.fuseAt = t + BURN.fuse
  return c.burn
}

// THE BLAST. Returns what it caught, so the caller can draw and the check can count.
// Everything inside the radius takes damage that falls off with distance, is thrown outward,
// and - if it is left weak enough - catches fire itself. That last line is the chain reaction.
function explode(car, others, t) {
  car.burn = GONE
  const caught = []
  for (const o of others) {
    if (o === car || !o.live || o.burn === GONE) continue
    const d = Math.hypot(o.x - car.x, o.z - car.z)
    if (d > BURN.blast) continue
    const near = 1 - d / BURN.blast                 // 1 at the centre, 0 at the edge
    o.hp = Math.max(0, (o.hp ?? 100) - BURN.blastHurt * near)
    const a = Math.atan2(o.x - car.x, o.z - car.z)
    o.vx = (o.vx || 0) + Math.sin(a) * BURN.shove * near
    o.vz = (o.vz || 0) + Math.cos(a) * BURN.shove * near
    if ((o.hp ?? 100) <= BURN.chainAt) { ignite(o, t); caught.push(o) }
    else gradeDamage(o, t)
  }
  return caught
}

// THE CLOCK. Call once a frame per car. Returns the list of cars the blast caught, or null if
// nothing went up - so one explosion can light the next on the following frame, and the chain
// runs itself without this function knowing anything about chains.
export function stepBurn(car, others, t) {
  if (car.burn !== BURNING) return null
  if (t < car.fuseAt) return null
  return explode(car, others, t)
}

// ----------------------------------------------------------------- what it looks like

// PARTS THAT COME OFF. "There are parts on each vehicle that can fall off when enough damage is
// dealt." One part per heavy hit, up to three: a door-sized plate that drops onto the road and
// stays there. It is drawn from the car's own paint, so a red car sheds red panels.
const MAX_PARTS = 3

export function shedPart(car, scene, paint) {
  if (!scene || (car.parts || 0) >= MAX_PARTS) return null
  car.parts = (car.parts || 0) + 1
  const m = new T.Mesh(new T.BoxGeometry(1.1, .16, .8),
    new T.MeshLambertMaterial({ color: paint || '#8a8f98' }))
  // Thrown clear of the car, flat on the road, at whatever angle it landed - and that angle comes
  // off the position hash, not Math.random. Everything in this town is built from where it is, so
  // the same drive twice is the same drive: a check that replays a crash has to see the same
  // panel in the same place, and the sweep's mutations would otherwise be comparing noise.
  const h = mix(Math.round(car.x), Math.round(car.z), car.parts)
  const a = (h % 1000) / 1000 * Math.PI * 2
  m.position.set(car.x + Math.sin(a) * 2.2, .22, car.z + Math.cos(a) * 2.2)
  m.rotation.y = ((h >>> 10) % 1000) / 1000 * Math.PI
  scene.add(m)
  return m
}

// smoke and flame, as a handful of flat quads that ride the car. Cheap on purpose: at five pixels
// per metre a plume is a dozen pixels, and a particle system would cost more than the whole town.
export function makePlume(scene) {
  const g = new T.Group()
  const puff = (col, size, y, op) => {
    const m = new T.Mesh(new T.PlaneGeometry(size, size),
      new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }))
    m.position.y = y
    m.rotation.x = -Math.PI / 4
    g.add(m)
    return m
  }
  g.userData.smoke = [puff('#4a4a52', 1.5, 2.0, .5), puff('#6a6a74', 1.1, 2.9, .34)]
  g.userData.fire = [puff('#ff8c28', 1.9, 1.2, .9), puff('#ffd04a', 1.2, 1.7, .8)]
  g.visible = false
  scene.add(g)
  return g
}

export function stepPlume(plume, car, t) {
  if (!plume) return
  const on = car.burn === SMOKING || car.burn === BURNING
  // `live !== false`, NOT `live`. The player's car has no `live` field at all - only traffic and
  // police carry one - so `on && car.live` came out undefined and the plume never showed for the
  // one car the player is actually looking at. Smoke on everyone else's car and none on yours is
  // the worst possible version of this feature.
  plume.visible = on && car.live !== false
  if (!on) return
  plume.position.set(car.x, 0, car.z)
  const fire = car.burn === BURNING
  for (const f of plume.userData.fire) f.visible = fire
  // the plume breathes, so it reads as alive rather than as a decal stuck to the roof
  const b = 1 + Math.sin(t * (fire ? 14 : 5)) * (fire ? .22 : .12)
  for (const m of plume.userData.smoke) m.scale.setScalar(b)
  for (const m of plume.userData.fire) m.scale.setScalar(1 + Math.sin(t * 19) * .3)
}
