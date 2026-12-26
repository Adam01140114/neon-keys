// THE CHOP SHOP ORDER.
//
// The second job in the game, and deliberately NOT a second sprint. A sprint asks one question -
// can you carry speed through a town - and asks it well, so a second job that also answered it
// would just be the same job with different furniture.
//
// An order asks a different one: can you get a SPECIFIC car across town INTACT while the people
// who watched you take it are still looking for you. That pulls on three systems the sprint never
// touches - stealing, bodywork, and heat - and it turns three things that were previously just
// consequences into things you can choose to accept.
//
// WHY A COLOUR AND NOT A CAR. The order could have marked one particular car on the map, and that
// is what the first sketch did. It is worse: it sends you to a dot, and the drive to the dot is
// dead time. A COLOUR is everywhere and nowhere - you take the next red one you see, which means
// you are hunting while you drive rather than travelling to a waypoint, and no two runs start the
// same way. It also costs nothing to generate and cannot fail to find a target.
//
// WHY DAMAGE AND HEAT BOTH PAY. Taking the clean route and arriving unmarked pays the base. Being
// chased on the way pays MORE, because a car delivered hot was harder to deliver. Those two pull
// against each other on purpose: the fastest line through town is the one that collects police,
// and the car that arrives perfect is usually the one that took the long way round.

import { TOWN } from './world.js'
import { mix } from './pixels.js'
import { PAINT } from './car.js'

const T = window.THREE

// Names the HUD can print. Every one of these is drawn with the 3x5 font, so every letter in them
// has to exist as a glyph - "OLD TOWN" once came out as "O D TOWN" because the font had no L and
// a missing glyph renders as a blank rather than throwing.
export const PAINT_NAME = [
  'RED', 'ORANGE', 'YELLOW', 'GREEN', 'BLUE',
  'PURPLE', 'WHITE', 'BLACK', 'TEAL', 'PINK',
]

export const ORDER = {
  pay: 480,          // for a clean car delivered cold
  dmgPenalty: 420,   // the most bodywork can cost you
  heatBonus: 260,    // per star still on you when you arrive
  reach: 8,          // how close to the drop counts as delivered
  gap: 12,           // seconds after one is filled before the next is wanted
}

// The drop is a lit pad rather than a gate: you are arriving somewhere, not passing through it,
// and a gate you are meant to STOP at reads as a gate you have failed to drive through.
export function makeDrop(scene) {
  const g = new T.Group()
  const lit = new T.MeshBasicMaterial({ color: 0x56e0a0 })
  // four corner posts - a flat pad alone is invisible at this camera angle, because the ground is
  // already a flat thing seen from above and a second one does not separate from it
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new T.Mesh(new T.BoxGeometry(.6, 4.4, .6), lit)
    p.position.set(sx * 4.2, 2.2, sz * 4.2)
    g.add(p)
  }
  const pad = new T.Mesh(new T.PlaneGeometry(8.4, 8.4), new T.MeshBasicMaterial({
    color: 0x56e0a0, transparent: true, opacity: .22,
  }))
  pad.rotation.x = -Math.PI / 2
  pad.position.y = .06          // clear of the road, which z-fights anything laid exactly on it
  g.add(pad)
  g.visible = false
  scene.add(g)
  return g
}

// A junction far enough away to be a drive and near enough to be reachable before the heat cools.
function dropPoint(x, z, seed) {
  const m = mix(seed, 7, 101)
  const ang = (m % 628) / 100
  const far = 150 + (m >> 9) % 110
  const halfW = TOWN.width / 2 - TOWN.pitchX, halfD = TOWN.depth / 2 - TOWN.pitchZ
  let dx = x + Math.sin(ang) * far, dz = z + Math.cos(ang) * far
  // REFLECT AT THE SHORE RATHER THAN CLAMP. The sprint learned this the expensive way: clamping
  // puts every out-of-bounds drop on the same edge point, so orders generated near a coast all
  // share one destination and the job stops being different each time.
  if (dx > halfW || dx < -halfW) dx = x - Math.sin(ang) * far
  if (dz > halfD || dz < -halfD) dz = z - Math.cos(ang) * far
  return {
    x: Math.max(-halfW, Math.min(halfW, Math.round(dx / TOWN.pitchX) * TOWN.pitchX)),
    z: Math.max(-halfD, Math.min(halfD, Math.round(dz / TOWN.pitchZ) * TOWN.pitchZ)),
  }
}

export function newOrder(g, t) {
  const m = mix(Math.floor(t * 17), 3, 61)
  g.order = { paint: m % PAINT.length, drop: null, taken: false, since: t }
}

// Called when a car is stolen. Returns the order if this car fills it.
export function offerCar(g, car, who, t) {
  const o = g.order
  if (!o || o.taken) return null
  if (car.paint !== PAINT[o.paint]) return null
  o.taken = true
  o.drop = dropPoint(who.x, who.z, Math.floor(t * 11) + o.paint)
  return o
}

export function stepOrder(g, who, dropMesh, inCar, t) {
  const o = g.order
  if (!o) { dropMesh.visible = false; if (t > (g.orderNext || 0)) newOrder(g, t); return null }
  if (!o.taken) { dropMesh.visible = false; return null }

  dropMesh.visible = true
  dropMesh.position.set(o.drop.x, 0, o.drop.z)

  // ONLY WHILE YOU ARE STILL IN IT. Walking the last few metres and leaving the car in the road
  // would deliver nothing, and a job you can finish by abandoning the thing being delivered is a
  // job with no middle.
  if (!inCar) return null
  if (Math.hypot(who.x - o.drop.x, who.z - o.drop.z) > ORDER.reach) return null

  const dmg = Math.max(0, Math.min(1, 1 - (who.hp ?? 100) / 100))
  const heat = Math.max(0, Math.round(g.wanted || 0))
  const paid = Math.max(60, Math.round(
    ORDER.pay - ORDER.dmgPenalty * dmg + ORDER.heatBonus * heat))
  g.order = null
  g.orderNext = t + ORDER.gap
  dropMesh.visible = false
  return { paid, dmg, heat }
}
