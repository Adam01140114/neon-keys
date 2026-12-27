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
import { PACK, release, stepPackage } from './plane.js'
import { buildPerson } from './people.js'
import { surfaceAt } from './world.js'

// three comes off the window, as it does in every other module here: the game loads it from a
// CDN with no build step, so there is no bare 'three' specifier for node to resolve
const T = window.THREE

// WHO GIVES THEM. "I wanted to add a main character from GTA 6, so I added Brian. In chapter 1 of
// the real game, you pretty much do errands for this guy and work for him. So it's pretty similar."
// WHERE HE STANDS, and it is not a guess. The first coordinates I picked for him were inside a
// building: the game shoved the player 10 m clear every time, so you could never be at his door
// and the mission could never be taken. These were found by asking the running game to place the
// player on a grid and keeping the spots it did not move you out of - roadside, on the strip.
export const BRIAN = { x: 42, z: 0, r: 6, name: 'BRIAN', who: 25 }   // `who` picks his outfit

// what the chase van is, and it is a van: his is an ice cream truck
const TRUCK = { paint: '#f2f0e6', body: 'van', name: 'ICE CREAM TRUCK' }

// HOW HARD THE CHASE IS. He says you "ram into the van until he gives up" - so the number of hits
// is the whole difficulty of the mission, and it lives here rather than inside the stepper.
export const CHASE = {
  hits: 3,          // rams before he gives up
  speed: 13.5,      // m/s he runs at - a shade over the fastest ordinary traffic, so he is
                    // catchable in anything but gets away from you if you stop to look at him
  turn: 2,          // rad/s he can swing the van around while running
  pay: 400,         // what the rent comes to
  shove: 4,         // metres: how close counts as a ram
  slackAt: 70,      // metres behind at which he eases off, so he stays catchable
  slack: .55,       // and the fraction of his speed he drops to
}

// MISSION TWO'S THREE PLACES. The trailer park where the load is, the end of the pier where the
// seaplane sits, and the spot on the beach it has to come down on. Like Brian's door, these are
// spots the running game agreed a car could occupy, not numbers read off a map.
// IN THE TRAILER PARK, which is where the objective says it is. It was at x -70, which is OLD
// TOWN - the game named a district and sent you to a different one, and the only reason nobody
// noticed is that the words and the coordinates were written at different times and never read
// side by side. The trailer park runs from x 220 to 360; this is a back street inside it.
const SUGAR = { x: 292, z: 34 }
export const PIER  = { x: 110, z: 100 }     // off the end, where a seaplane would moor
// THE DROP, and it is on sand, and it is SOUTH.
//
// The first coordinates were a guess and landed in the middle of OLD TOWN, on grass between two
// buildings, while the objective said "the south beach" and the big red X drew itself over a
// rooftop. Nothing failed: the mission worked perfectly, aimed at a lawn.
//
// Moving it to sand fixed half of it. The other half is that the sand I picked was at z -285,
// and NORTH on this map is -z - the minimap draws its N at the top and maps +z down the screen.
// So "FLY IT SOUTH" sent you north, and that was true of the very first version too. Nobody
// reads a compass word as a claim about coordinates until something checks it.
//
// Sand on all eight sides, 405 m from the pier, and genuinely south of it.
const BEACH = { x: -250, z: 285 }

export const MISSIONS = [
  {
    id: 'rent',
    name: 'COLLECT THE RENT',
    // "The first mission he wants you to go do is collect rent from some guy who's not paying up."
    brief: 'BRIAN: GUY ON THE BACK STREET IS SHORT ON RENT. GO ASK HIM NICELY.',
    pay: CHASE.pay,
    steps: [
      // HIS DOOR, and it was picked for a CAR, not a walker. The first spot was clear on foot
      // and the car was shoved 9 m clear of it every time, so the knock never landed and the
      // mission stopped dead on its first step. A car is wider than a person: a destination you
      // drive to has to be tested by driving to it.
      { type: 'goto', x: -70, z: 58, r: 8,
        hint: 'KNOCK ON HIS DOOR',
        say: 'DRIVE TO HIS PLACE' },
      // "So you go knock on his door and he takes off in his ice cream truck."
      { type: 'ram', hits: CHASE.hits,
        hint: `RAM THE ${TRUCK.name}`,
        say: "HE'S RUNNING - IN THE TRUCK!" },
    ],
    done: 'HE PAID UP',
  },
  {
    id: 'sugar',
    name: 'THE SUGAR RUN',
    // "Brian wants you to go pick up a load of powdered sugar, wink wink, at the trailer park and
    // bring it to the sea plane off the end of the pier. Then he wants you to fly it across the
    // island to drop it off on a drop spot on the beach."
    brief: 'BRIAN: GRAB A LOAD OF POWDERED SUGAR AT THE TRAILER PARK. WINK.',
    pay: 900,
    needs: 'rent',           // he does not hand you the big one first
    steps: [
      { type: 'carry', x: SUGAR.x, z: SUGAR.z, r: 8,
        hint: 'COLLECT THE SUGAR AT THE TRAILER PARK',
        say: 'HEAD FOR THE TRAILER PARK' },
      { type: 'goto', x: PIER.x, z: PIER.z, r: 9, atPlane: true,
        hint: 'TAKE IT TO THE SEAPLANE',
        say: 'GOT IT - NOW THE PIER' },
      { type: 'drop', x: BEACH.x, z: BEACH.z, r: 14,
        hint: 'FLY IT SOUTH AND DROP IT ON THE X',
        say: 'IN THE AIR - DROP IT ON THE X' },
    ],
    done: 'DELIVERED',
  },
]

// BRIAN'S DOOR, drawn. A mission giver you cannot see is a mission you cannot start: the drop
// pads learned this already - a flat marker on the ground does not separate from ground seen from
// above - so this is a post you can pick out from across the street. Amber, because green is the
// delivery pads and cyan is the garage, and a third colour saying "something happens here" is
// cheaper to learn than a third shape.
export function makeGiverMark(scene) {
  // AND BRIAN HIMSELF, standing under it. The prompt says TALK TO BRIAN and there was nobody
  // there - just a post, which is a strange thing to talk to. He is built out of the same
  // townspeople parts as everybody else, from a fixed hash so he is the same man every run.
  const brian = buildPerson(BRIAN.who)
  brian.position.set(BRIAN.x + 1.6, 0, BRIAN.z + .6)
  brian.rotation.y = Math.PI * .25
  scene.add(brian)

  const g = new T.Group()
  const lit = new T.MeshBasicMaterial({ color: 0xffc94a })
  const post = new T.Mesh(new T.BoxGeometry(.7, 6.2, .7), lit)
  post.position.y = 3.1
  g.add(post)
  const ring = new T.Mesh(new T.PlaneGeometry(BRIAN.r * 2, BRIAN.r * 2),
    new T.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: .20 }))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = .36
  g.add(ring)
  g.position.set(BRIAN.x, 0, BRIAN.z)
  scene.add(g)
  return g
}

// WHERE A STEP ACTUALLY WANTS YOU. Most steps name a place; the one that sends you to the
// seaplane names the PLANE, which moves. It sent you to the pier's fixed coordinates, so fly
// the aircraft anywhere, climb out, and take the job: you walk to an empty pier, the step ticks
// off, and the next one wants you flying - with the plane miles away and nothing pointing at it.
// Nothing is broken on screen and there is nothing you can do, which is the shape every one of
// these has.
export function targetOf(step, g) {
  if (step && step.atPlane && g && g.planeAt) return { x: g.planeAt.x, z: g.planeAt.z }
  return step ? { x: step.x, z: step.z } : null
}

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
  // he does not hand you the flying job before you have collected his rent
  if (m.needs && !(g.missionsDoneIds || []).includes(m.needs)) return null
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
  return targetOf(s, g)
}

// SPAWN THE RUNNER. A real car, built the same way every other car is, so it damages, smokes and
// paints like one - a mission vehicle that is a special case is a vehicle that behaves like none
// of the others.
// AND IT LOOKS LIKE AN ICE CREAM TRUCK. The objective says RAM THE ICE CREAM TRUCK and what it
// spawned was a plain white van - in a town whose traffic includes white vans. The player is
// told to find a specific thing and handed nothing to tell it apart from the scenery, which is
// the same failure as the missing map marker in a different place.
//
// Three boxes: a pink serving window down the side, a stripe under it, and a cone on the roof.
// At five pixels per metre that is all it takes, and the cone is the part that reads first.
function dressAsIceCreamTruck(mesh, body) {
  const add = (w, h, d, x, y, z, c) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: c }))
    m.position.set(x, y, z)
    mesh.add(m)
  }
  const wide = body.wide ?? 2.2, len = body.len ?? 5.2
  add(wide + .06, .9, len * .42, 0, 1.55, len * .06, '#f0a6c8')      // the serving window
  add(wide + .08, .22, len * .72, 0, 1.0, 0, '#e8545a')              // a stripe down the side
  add(.5, .95, .5, 0, 2.5, -len * .12, '#f6f2e8')                    // the cone, white
  add(.62, .34, .62, 0, 3.0, -len * .12, '#e87ab0')                  // and its scoop, pink
  return mesh
}

function spawnTruck(scene, at) {
  const body = bodyOf(TRUCK.body)
  const mesh = dressAsIceCreamTruck(buildCar(TRUCK.paint, body), body)
  scene.add(mesh)
  return {
    x: at.x, z: at.z + 2, a: 0, v: 0, vx: 0, vz: 0, live: true, mesh,
    body: TRUCK.body, paint: TRUCK.paint, hp: 100, fleeing: true, mission: true,
  }
}

// DRIVING THE RUNNER, and it lives in this module for a reason. It was eight lines in the frame
// loop, and it multiplied by TRAFFIC.speed - which is a RANGE, [7, 13], not a number. Every
// position the truck ever had was NaN, it never moved, and nothing caught it: a check cannot
// reach code typed into the middle of a frame. Playing the mission caught it in one go. Anything
// with a rule in it belongs in a module where a check can call it.
export function driveTruck(truck, player, dt) {
  if (!truck || !truck.live || !truck.fleeing) return truck
  const away = Math.atan2(truck.x - player.x, truck.z - player.z)
  let d = ((away - truck.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  d = Math.max(-CHASE.turn * dt, Math.min(CHASE.turn * dt, d))
  truck.a += d

  // HE DOES NOT DRIVE INTO THE SEA. Running straight away from the player took him off the end
  // of the island and 868 metres out over open water inside a minute, still going - and the
  // mission can only end by ramming him, so once he is out there it cannot be finished at all.
  // A mission that becomes impossible without saying so is the worst thing on this list.
  //
  // He looks ahead, and if the next stretch is water he sweeps for a heading that is not. The
  // shore turns him; it does not stop him.
  const LOOK = CHASE.speed * .8
  if (surfaceAt(truck.x + Math.sin(truck.a) * LOOK, truck.z + Math.cos(truck.a) * LOOK) === 'water') {
    for (let i = 1; i <= 12; i++) {
      for (const way of [1, -1]) {
        const try_ = truck.a + way * i * (Math.PI / 12)
        if (surfaceAt(truck.x + Math.sin(try_) * LOOK, truck.z + Math.cos(try_) * LOOK) !== 'water') {
          truck.a = try_
          i = 99
          break
        }
      }
    }
  }

  // AND HE STAYS CATCHABLE. Get far enough behind and he eases off - not out of mercy, but
  // because a runner who is gone is a mission you cannot finish and were never told about.
  const gap = Math.hypot(truck.x - player.x, truck.z - player.z)
  const speed = gap > CHASE.slackAt ? CHASE.speed * CHASE.slack : CHASE.speed
  truck.x += Math.sin(truck.a) * speed * dt
  truck.z += Math.cos(truck.a) * speed * dt
  return truck
}

// THE LOAD, DRAWN. It existed only as numbers: you pressed the drop and nothing whatsoever
// happened on screen until the mission either advanced or told you how far you had missed by.
// The entire skill of this mission is leading the target - "you have to let go a little early" -
// and the one thing that teaches it, watching the crate fall short or long, was not there.
export function makePack(scene) {
  const m = new T.Mesh(new T.BoxGeometry(1.4, 1.1, 1.4),
    new T.MeshLambertMaterial({ color: '#d8cfb4' }))
  // a strap round it, so at five pixels per metre it reads as a crate and not as a lump
  const strap = new T.Mesh(new T.BoxGeometry(1.5, .22, 1.5),
    new T.MeshLambertMaterial({ color: '#8a7a5a' }))
  strap.position.y = .1
  m.add(strap)
  m.visible = false
  scene.add(m)
  return m
}

export function stepPack(mesh, pkg) {
  if (!mesh) return
  mesh.visible = !!(pkg && pkg.live)
  if (!pkg || !pkg.live) return
  mesh.position.set(pkg.x, Math.max(.6, pkg.y), pkg.z)
  mesh.rotation.y += .12          // tumbling, so it reads as falling rather than sliding
  mesh.rotation.x += .07
}

const BEACH_X = { arm: 18, thick: 2.4 }

// AND THE X IT HAS TO LAND ON. The video shows a marked spot on the beach and the objective text
// says "on the X"; ours said that with nothing on the sand to aim at.
export function makeDropMark(scene) {
  const g = new T.Group()
  const red = new T.MeshBasicMaterial({ color: 0xe8454a, transparent: true, opacity: .85 })
  for (const turn of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new T.Mesh(new T.PlaneGeometry(BEACH_X.arm, BEACH_X.thick), red)
    bar.rotation.x = -Math.PI / 2
    bar.rotation.z = turn
    g.add(bar)
  }
  g.position.set(BEACH.x, .38, BEACH.z)
  g.visible = false
  scene.add(g)
  return g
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
    const at = targetOf(s, g)
    if (Math.hypot(p.x - at.x, p.z - at.z) > s.r) return null
    return advance(g, m, run, t, scene, at)
  }

  // CARRY: reach the place and the load comes with you.
  if (s.type === 'carry') {
    if (Math.hypot(p.x - s.x, p.z - s.z) > s.r) return null
    run.cargo = true
    return advance(g, m, run, t, scene, { x: s.x, z: s.z })
  }

  // DROP: you are flying, and you let go. The package is a projectile that keeps the plane's own
  // speed, so it lands a long way ahead of where you released - "you have to let go a little
  // early". The step is judged on where the SUGAR lands, never on where the plane was.
  if (s.type === 'drop') {
    if (run.pkg) {
      stepPackage(run.pkg, dt)
      if (!run.pkg.landed) return null
      // the crate has a size, so its edge touching the X counts as on it
      const miss = Math.max(0, Math.hypot(run.pkg.x - s.x, run.pkg.z - s.z) - PACK.r)
      run.pkg = null
      if (miss <= s.r) return advance(g, m, run, t, scene, null)
      run.cargo = true          // still yours: go round and try again
      return `MISSED BY ${Math.round(miss)}M - GO ROUND AGAIN`
    }
    if (run.wantDrop && g.plane) {
      run.wantDrop = false
      run.cargo = false
      run.pkg = release(g.plane)
      return 'LET GO'
    }
    run.wantDrop = false
    return null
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
