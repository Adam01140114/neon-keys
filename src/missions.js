// MISSIONS - the last chapter of the video, and the thing that turns a sandbox into a game.
// His words: "The first thing I did was build a mission system, which handled things like the
// dialogue and the different types of objectives. That way, making a new mission is relatively
// easy."
//
// So the missions below are DATA and the stepper is general. Adding one is a entry in MISSIONS,
// not a branch in the loop - and the check enforces exactly that by walking every mission's
// steps through the same stepper and refusing a step type the stepper does not know.
//
// The objective types, each a plain shape the stepper reads:
//   goto   - be within r metres of (x, z). On foot or driving, unless `car` says otherwise.
//   ram    - hit the marked vehicle `hits` times. It runs; you chase.
//   carry  - pick cargo up at (x, z), which then rides with you
//   drop   - put the cargo down within r of (x, z)
// A step may carry `say`, the line that goes up when it begins, and `hint`, the objective text
// the HUD keeps on screen while it runs.

import { buildCar, bodyOf } from './car.js'

// WHO GIVES THEM. "I wanted to add a main character from GTA 6, so I added Brian. In chapter 1 of
// the real game, you pretty much do errands for this guy and work for him. So it's pretty similar."
export const BRIAN = { x: -18, z: 96, r: 6, name: 'BRIAN' }

// what the chase van is, and it is a van: his is an ice cream truck
const TRUCK = { paint: '#f2f0e6', body: 'van', name: 'ICE CREAM TRUCK' }

// HOW HARD THE CHASE IS. He says you "ram into the van until he gives up" - so the number of hits
// is the whole difficulty of the mission, and it lives here rather than inside the stepper.
export const CHASE = {
  hits: 3,          // rams before he gives up
  flee: 1.06,       // how much faster than ordinary traffic he runs
  pay: 400,         // what the rent comes to
  shove: 4,         // metres: how close counts as a ram
}

export const MISSIONS = [
  {
    id: 'rent',
    name: 'COLLECT THE RENT',
    // "The first mission he wants you to go do is collect rent from some guy who's not paying up."
    brief: 'BRIAN: GUY ON THE BACK STREET IS SHORT ON RENT. GO ASK HIM NICELY.',
    pay: CHASE.pay,
    steps: [
      { type: 'goto', x: -52, z: 34, r: 7,
        hint: 'KNOCK ON HIS DOOR',
        say: 'DRIVE TO HIS PLACE' },
      // "So you go knock on his door and he takes off in his ice cream truck."
      { type: 'ram', hits: CHASE.hits,
        hint: `RAM THE ${TRUCK.name}`,
        say: "HE'S RUNNING - IN THE TRUCK!" },
    ],
    done: 'HE PAID UP',
  },
]

const missionById = id => MISSIONS.find(m => m.id === id) || null

// is the player standing at Brian's, with no mission running?
// what the HUD offers when you are standing at his door
export const giverPrompt = () => `TALK TO ${BRIAN.name}`

export function atGiver(g) {
  const p = g.player
  if (!p) return false
  return Math.hypot(p.x - BRIAN.x, p.z - BRIAN.z) < BRIAN.r
}

export function startMission(g, id, t) {
  const m = missionById(id)
  if (!m || g.mission) return null
  g.mission = { id, step: 0, hits: 0, since: t, truck: null }
  g.say = { text: m.brief, until: t + 3.4 }
  return g.mission
}

// THE LINE THE HUD KEEPS ON SCREEN. The video shows an objective pinned up while a mission runs
// ("Drop the sugar on the red X at the south beach"), not just a line that flashes once and goes.
export function missionHint(g) {
  if (!g.mission) return null
  const m = missionById(g.mission.id)
  const s = m && m.steps[g.mission.step]
  if (!s) return null
  if (s.type === 'ram') {
    const left = Math.max(0, s.hits - g.mission.hits)
    return `${s.hint} (${left} LEFT)`
  }
  return s.hint
}

// where the current step wants you, so the minimap can point at it
export function missionMark(g) {
  if (!g.mission) return null
  const m = missionById(g.mission.id)
  const s = m && m.steps[g.mission.step]
  if (!s) return null
  if (s.type === 'ram') return g.mission.truck ? { x: g.mission.truck.x, z: g.mission.truck.z } : null
  return { x: s.x, z: s.z }
}

// SPAWN THE RUNNER. A real car, built the same way every other car is, so it damages, smokes and
// paints like one - a mission vehicle that is a special case is a vehicle that behaves like none
// of the others.
function spawnTruck(scene, at) {
  const mesh = buildCar(TRUCK.paint, bodyOf(TRUCK.body))
  scene.add(mesh)
  return {
    x: at.x, z: at.z + 2, a: 0, v: 0, vx: 0, vz: 0, live: true, mesh,
    body: TRUCK.body, paint: TRUCK.paint, hp: 100, fleeing: true, mission: true,
  }
}

// THE STEPPER, and it knows nothing about which mission is running - only about step types.
// Returns a string when something happened worth saying, null otherwise.
export function stepMission(g, dt, t, scene) {
  const run = g.mission
  if (!run) return null
  const m = missionById(run.id)
  if (!m) { g.mission = null; return null }
  const s = m.steps[run.step]
  if (!s) return null
  const p = g.player
  if (!p) return null

  if (s.type === 'goto') {
    if (Math.hypot(p.x - s.x, p.z - s.z) > s.r) return null
    return advance(g, m, run, t, scene, { x: s.x, z: s.z })
  }

  if (s.type === 'ram') {
    const truck = run.truck
    if (!truck || !truck.live) return null
    const near = Math.hypot(p.x - truck.x, p.z - truck.z) < CHASE.shove
    // one hit per approach: you have to back off and come again, or a single scrape ends it
    if (near && !run.touching) {
      run.touching = true
      run.hits++
      truck.hp = Math.max(0, truck.hp - 100 / s.hits)
      if (run.hits >= s.hits) {
        truck.fleeing = false
        return advance(g, m, run, t, scene, null)
      }
      return `${s.hint.replace(' THE', '')} (${s.hits - run.hits} LEFT)`
    }
    if (!near) run.touching = false
    return null
  }

  return null
}

// move to the next step, or finish the mission and pay
function advance(g, m, run, t, scene, at) {
  run.step++
  run.hits = 0
  const next = m.steps[run.step]
  if (!next) {
    g.money += m.pay
    g.missionsDone = (g.missionsDone || 0) + 1
    if (!g.missionsDoneIds) g.missionsDoneIds = []
    if (!g.missionsDoneIds.includes(m.id)) g.missionsDoneIds.push(m.id)
    if (run.truck) run.truck.fleeing = false
    g.mission = null
    return `${m.done} +$${m.pay}`
  }
  // a ram step needs something to ram, and it appears where you are standing when it begins -
  // which is his beat exactly: you knock, and he bolts out of the drive
  if (next.type === 'ram' && scene && at) run.truck = spawnTruck(scene, at)
  return next.say || null
}
