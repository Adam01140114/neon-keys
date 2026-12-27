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

import { TOWN, nearRoadX, nearRoadZ } from './world.js'
import { mix } from './pixels.js'
import { PAINT, BODIES } from './car.js'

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
  rough: .25,        // bodywork past this and the drop is called ROUGH rather than CLEAN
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
  pad.position.y = .38          // clear of the road AND of the pavement at .15, which would otherwise draw over a pad laid on a frontage - see the shadows
  g.add(pad)
  g.visible = false
  scene.add(g)
  return g
}

// A junction far enough away to be a drive and near enough to be reachable before the heat cools.
//
// AND PART OF WHY IT WAS SHORT WAS THE SAME UNSIGNED-SHIFT BUG: `far` is MIN_DRIVE + 40 plus a
// hash, and a signed shift made that hash negative half the time, so the distance aimed for could
// land well under the minimum this file was trying to enforce. With `>>>` the shortest drop in
// 200 orders went from 62 m to 117 m without touching this function.
//
// THE FIRST VERSION REFLECTED OFF THE SHORE AND SOMETIMES LANDED BACK WHERE IT STARTED. Reflecting
// a single angle is fine until BOTH axes reflect, which folds the point back through the player -
// the checks caught a drop 19 metres away, which is not a delivery, it is a nudge, and it is the
// dead-waypoint failure this job was designed to avoid.
//
// So it tries several directions and keeps the first that is both on the island and a real drive,
// falling back to the best of them. A loop that cannot fail beats a formula that usually works.
const MIN_DRIVE = 95
function dropPoint(x, z, seed) {
  const halfW = TOWN.width / 2 - TOWN.pitchX, halfD = TOWN.depth / 2 - TOWN.pitchZ
  // EACH AXIS SNAPS TO ITS OWN PITCH. Using the X pitch for both put drops off the road grid on
  // Z - they still looked fine, because a drop pad draws wherever you put it.
  // THE SIXTH COPY, and the same old rounding: multiples of the pitch are 0, 68, 136, which on
  // the x axis is the middle of a block - the north-south roads are at -34, 34, 102. Drops landed
  // on an east-west road (those run the full width, so they looked fine) and never at a junction.
  // world.js knows where the lines are; clamp to the island first, then snap to one.
  const snapX = v => nearRoadX(Math.max(-halfW, Math.min(halfW, v)))
  const snapZ = v => nearRoadZ(Math.max(-halfD, Math.min(halfD, v)))
  let best = null, bestD = -1
  for (let i = 0; i < 8; i++) {
    const m = mix(seed, 7 + i, 101)
    const ang = (m % 628) / 100
    const far = MIN_DRIVE + 40 + (m >>> 9) % 130
    const px = x + Math.sin(ang) * far, pz = z + Math.cos(ang) * far
    if (Math.abs(px) > halfW || Math.abs(pz) > halfD) continue      // off the island, try another
    const p = { x: snapX(px), z: snapZ(pz) }
    const d = Math.hypot(p.x - x, p.z - z)
    if (d > bestD) { bestD = d; best = p }
    if (d >= MIN_DRIVE) return p
  }
  // every direction ran into water - take the longest that stayed dry, and if even that is short
  // (a corner of the island), walk it back toward the middle, which is always a real drive away
  if (best && bestD >= MIN_DRIVE * .6) return best
  // Every direction hit water, which only happens in a corner. Head back across the island, with
  // the seed still choosing where - a fixed fallback would give every cornered order the same
  // destination, which is the clamping mistake this file already made once.
  const m = mix(seed, 31, 7)
  return {
    x: snapX(-x * (.4 + (m % 40) / 100)),
    z: snapZ(-z * (.4 + ((m >>> 6) % 40) / 100)),
  }
}

// SOMETIMES IT WANTS A SHAPE INSTEAD OF A COLOUR. The order asked for a colour and only a colour,
// which left the four car bodies doing nothing for either job in the game - you could play for an
// hour without the difference between a van and a sports car ever being asked of you.
//
// A SHAPE ORDER PAYS LESS, and the reason is arithmetic rather than taste: there are ten colours
// and four shapes, so roughly one car in ten matches a colour and one in four matches a shape.
// Paying the same for both would make "wants a colour" the order you groan at.
const BODY_ODDS = 38          // percent of orders that ask for a shape
export const BODY_PAY = .78          // and what one pays, against a colour

export function newOrder(g, t) {
  const m = mix(Math.floor(t * 17), 3, 61)
  const wantsBody = (m >>> 11) % 100 < BODY_ODDS
  g.order = wantsBody
    ? { body: BODIES[(m >>> 3) % BODIES.length].key, drop: null, taken: false, since: t }
    : { paint: m % PAINT.length, drop: null, taken: false, since: t }
}

// What the HUD and the first-minute coach both print, so they can never disagree with each other
// or with what the shop will actually accept.
export function orderName(order) {
  if (!order) return null
  if (order.body) {
    const b = BODIES.find(x => x.key === order.body)
    return b ? b.name : 'CAR'
  }
  return PAINT_NAME[order.paint]
}

// THE WHOLE PHRASE, not a word for somebody else to glue a noun onto. The HUD built its line as
// orderName(order) + ' CAR', which reads properly for a colour - "WANTED RED CAR" - and badly
// for a shape: "WANTED PICKUP CAR", and once a box truck joined the lineup, "WANTED BOX TRUCK
// CAR". Each body carries the words it wants to be asked for by.
export function orderWanted(order) {
  if (!order) return null
  if (order.body) {
    const b = BODIES.find(x => x.key === order.body)
    return b ? (b.want || b.name) : 'A CAR'
  }
  return `A ${PAINT_NAME[order.paint]} CAR`
}

// Called when a car is stolen. Returns the order if this car fills it.
export function offerCar(g, car, who, t) {
  const o = g.order
  if (!o || o.taken) return null
  const matches = o.body ? car.body === o.body : car.paint === PAINT[o.paint]
  if (!matches) return null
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
  const rate = o.body ? BODY_PAY : 1
  const paid = Math.max(60, Math.round(
    (ORDER.pay - ORDER.dmgPenalty * dmg + ORDER.heatBonus * heat) * rate))
  g.order = null
  g.orderNext = t + ORDER.gap
  dropMesh.visible = false
  return { paid, dmg, heat }
}
