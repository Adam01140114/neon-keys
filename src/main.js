// NEON KEYS - steps 1 to 4: the look, a car, the island and the town.
//
// Step 1 settled the frame (426x240, blown up) and the camera (orthographic, fixed 3/4). This step
// puts a car on the road and makes driving it feel like driving. Everything else is still a
// stand-in: the island is four coloured bands and the town is three boxes. That is on purpose -
// handling is the thing a game of this kind lives or dies on, so it gets settled before anything
// is built on top of it.

import { makeView, aimAt, resize, PPM, PITCH, YAW, WIDTH, HEIGHT, groundAimFor, makeOutline, makeGhost, drawInPass, PASS } from './view.js'
import { PAL } from './pixels.js'
import { buildWorld, TOWN, onRoad, pushOut, solidCount, surfaceAt, districtAt, DISTRICTS, WINDOW, dryLandFrom, stayAshore } from './world.js'
import { makeTraffic, makeWalkers, stepTraffic, stepWalkers, setWalkerWalls, shoveClearOfCars, makeParked } from './life.js'
import { AIMS, WEAPONS, weaponOf, snapAim, aimFromScreen, shoot, punch, stepBullets, ready, canShoot, addShake, stepShake, shakeOffset, knockDown, makeTracers, stepTracers, makeFlash, stepFlash, wheelPick, inPoliceRange, WHEEL, SHAKE, POLICE_GUN, DEFAULT_WEAPON } from './guns.js'
import { BURN, gradeDamage, stepBurn, shedPart, makePlume, stepPlume, isBurning, isSmoking, isGone } from './wreck.js'
import { PLANE, stepPlane, buildPlane, buildBiplane, BIPLANE_AT, canExit } from './plane.js'
import { startMission, stepMission, missionHint, missionMark, atGiver, giverPrompt, makeGiverMark, driveTruck, makePack, stepPack, makeDropMark, MISSIONS, BRIAN, CHASE, PIER } from './missions.js'
import { makeHud, drawHud, drawMap } from './hud.js'
import { makePolice, buildPlayerWalker, stepFoot, setFootWalls, carNear, stepWanted, stepPolice, stepBust, witnessed, commitCrime, WANTED } from './crime.js'
import { makeSky, makeBeam, skyAt, DAY_SECONDS, startHour } from './sky.js'
import { makeAudio } from './audio.js'
import { makeGate, startSprint, stepSprint, sprintLeft, SPRINT } from './sprint.js'
import { shadowMat, LAMP, applyLights, buildHarbour } from './props.js'
import { buildCar, newCar, repaint, stepCar, setWalls, setSurface, bumpCars, worstImpact, wrecked, thumbDrive, hurt, paintDamage, bumpRadius, DAMAGE, SINK, PAINT, CAR, BODIES, bodyOf, DRIVE, BASE_DRIVE } from './car.js'
import { makeDrop, offerCar, stepOrder, orderName, orderWanted, ORDER, PAINT_NAME } from './jobs.js'
import { UPGRADES, MAX_LEVEL, LOCKUP, priceOf, applyUpgrades } from './garage.js'
import { makeCoach, stepCoach, CHASE_TIP, needsChaseTip } from './coach.js'
import { makeRecords, offer, addEarned, format, RECORDS } from './records.js'
// what carries over, as one list rather than eight scattered variables
import { SAVE_KEY, load as loadSave, dump as dumpSave } from './save.js'

const T = window.THREE
const view = makeView(document.getElementById('screen'))
const { scene, cam, gl } = view

// FORWARD DECLARATIONS, ALL IN ONE PLACE, AT THE TOP.
//
// This file has now thrown "cannot access X before initialization" three separate times - on `me`,
// on `$`, and on `gateMesh` - every time because a patch added a USE above the `let` that declares
// it. A module-scope `let` is in the temporal dead zone until its line runs, so the file parses
// perfectly and dies on load with a blank screen.
//
// Anything assigned from inside the build-up below is declared here instead. Order of ASSIGNMENT
// can then be whatever the dependencies need; order of DECLARATION stops being a trap.
let gateMesh = null
let dropMesh = null
// Muted is remembered: somebody who turned the sound off once did not mean "until this page
// reloads", and a game that comes back loud is a game you close. Declared HERE with the other
// forward declarations rather than beside the save that reads it - the first attempt put it
// inside a block, where `let` is invisible to the frame loop, and the loop then threw
// "muted is not defined" sixty times a second into a console I was reading as clean.
let muted = false
// the garage is read by the frame loop, which runs above where it is set up
let inGarage = false
let mapOpen = false
let menuOpen = false
let menuEl = null          // looked up below; declared here because the frame loop calls openMenu
let coachSaved = false
let tipped = false
let musicOff = false       // music off is remembered separately from sound off
let watchdog = null
let gameTime = 0, lastRaw = performance.now() / 1000

// --------------------------------------------------------------------------------- the island
// Everything about the town is in world.js and is a pure function of position - no Math.random()
// anywhere, so driving away and coming back gives the same town, and two screenshots differ only
// by whatever was changed between them.
buildWorld(scene)
setWalls(pushOut)      // the car can hit things now; world.js owns what is solid
setFootWalls(pushOut)
setWalkerWalls(pushOut)      // pedestrians get the same walls as everything else
setSurface(surfaceAt)
gateMesh = makeGate(scene)
dropMesh = makeDrop(scene)

// ----------------------------------------------------------------------------------- the living
// Pools, not lists: a fixed number of cars and people, born just outside the frame and recycled
// once they fall behind, so the cost is flat however long you drive.
const traffic = makeTraffic(scene)
// and the cars that are simply there, to look at and to steal
const parked = makeParked(scene)
makeGiverMark(scene)   // Brian's door, or there is no way to find the missions
// THE SEAPLANE, moored off the end of the pier where the sugar run collects it. It is always
// there, like the garage: a vehicle that only exists during one mission is a vehicle nobody ever
// learns to fly.
const planeMesh = buildPlane()
planeMesh.position.set(PIER.x, 0, PIER.z)
scene.add(planeMesh)
const plane = { x: PIER.x, z: PIER.z, y: 0, a: Math.PI, v: 0, flying: false, mesh: planeMesh, kind: 'seaplane' }

// AND THE BIPLANE, on the south beach. TWO aircraft rather than one is why `inPlane` became
// `flown`: a boolean can only say whether you are flying, and the question the rest of this
// file asks is WHICH ONE - the sugar run follows the SEAPLANE wherever it has been left, and a
// boolean would have had it follow whichever aircraft you were last sitting in.
const biMesh = buildBiplane()
biMesh.position.set(BIPLANE_AT.x, 0, BIPLANE_AT.z)
biMesh.rotation.y = BIPLANE_AT.a
scene.add(biMesh)
const biplane = { x: BIPLANE_AT.x, z: BIPLANE_AT.z, y: 0, a: BIPLANE_AT.a, v: 0, flying: false,
                  mesh: biMesh, kind: 'biplane' }
const aircraft = [plane, biplane]
let flown = null

// outlines, if the machine will give us a depth texture - and the game is playable without them,
// so a device that cannot do it gets the old single-pass render rather than a black screen
let outline = null
try { outline = makeOutline(T, WIDTH, HEIGHT) } catch (e) { outline = null }

buildHarbour(scene)   // the quay, its row of shops and the fish house
const packMesh = makePack(scene)
const dropMark = makeDropMark(scene)
const tracers = makeTracers(scene)
const flash = makeFlash(scene)
for (const c of traffic) { c.beam = makeBeam(); c.g.add(c.beam) }
const walkers = makeWalkers(scene)
const hud = makeHud()
const audio = makeAudio()
// a browser makes no sound until the player has touched it, so the context is created on the
// first input of any kind and resumed on every one after
for (const ev of ['keydown', 'pointerdown', 'touchstart']) addEventListener(ev, () => audio.start(), { passive: true })

// WHERE THE PLAYER IS AIMING. Kept in screen pixels of the game's own 426x240 buffer, not of the
// window, so it means the same thing whatever size the page is. The player is always at the
// middle of that buffer because the camera follows them, which is what makes the sum below a
// subtraction rather than a projection.
let bullets = []
// and the player starts holding it, so the wheel and the gun agree from the first frame
// how hard the screen kicks, named because the frame loop may not type numbers the player feels
const SHAKE_SHOT = SHAKE.perShot
const SHAKE_HIT  = SHAKE.perHit

const AIM = { sx: WIDTH / 2, sy: HEIGHT / 2 - 20, firing: false }
const cvs = document.querySelector('canvas')
if (cvs) {
  addEventListener('pointermove', e => {
    const r = cvs.getBoundingClientRect()
    if (!r.width || !r.height) return
    AIM.sx = (e.clientX - r.left) / r.width * WIDTH
    AIM.sy = (e.clientY - r.top) / r.height * HEIGHT
  }, { passive: true })
  addEventListener('pointerdown', e => { if (e.button === 0) AIM.firing = true }, { passive: true })
  addEventListener('pointerup',   e => { if (e.button === 0) AIM.firing = false }, { passive: true })
}
// the direction the player is aiming, snapped to one of the sixteen the art has
const aimNow = () => snapAim(aimFromScreen(AIM.sx - WIDTH / 2, AIM.sy - HEIGHT / 2, PITCH, YAW))

// --------------------------------------------------------------------------------- the daylight
const applySky = makeSky(view, shadowMat)
let hour = startHour
// PINNED, for checks and screenshots. Without this a dev handle that sets the hour is overwritten
// by the loop's own clock on the very next frame - the value changes, nothing on screen does, and
// it looks exactly like a day-night cycle that is not wired up.
let pinned = null
// headlights on the player and on every police car: flat lit quads parented to the car, so they
// turn with it for free and cost one transparent plane each
const beam = makeBeam()
// the beam is a child of the car, so the see-through silhouette has to be told to leave it out
beam.userData.noGhost = true

// The player's state that the HUD reads. Money and wanted are stubs until step 8 puts police in -
// the readouts are built now so the layout is settled before anything depends on it.
const you = { place: 'NEON KEYS' }

// PUTTING THE PLAYER IN A PARTICULAR CAR. A different shape needs a different mesh, so this
// rebuilds rather than recolours - and the headlight beam is a CHILD of the car, so it has to be
// carried across. Forgetting that is a car that drives at night with no lights and no error
// anywhere. Shared by stealing a car and by a lock-up handing back the one you parked.
function wearCar(body, paint, hp = 100) {
  const old = me.mesh
  me.mesh = buildCar(paint, bodyOf(body))
  if (old) {
    me.mesh.position.copy(old.position)
    me.mesh.rotation.y = old.rotation.y
    scene.remove(old)
    old.traverse(o => { if (o.geometry) o.geometry.dispose() })
  }
  me.mesh.add(beam)
  scene.add(me.mesh)
  paintDamage(me.mesh, hp)
  applyUpgrades(up, body)
  // THE SILHOUETTE IS REBUILT WITH THE CAR, not kept and reused. A different body is a different
  // shape, and a ghost of the old one would be the wrong outline following the right car - the
  // kind of fault that looks like a rendering glitch and is really a stale clone.
  fitGhost(me.mesh, me.paint)
}

// ------------------------------------------------------------------------------------- the car
// start on the highway, pointing east along the island's spine
const me = newCar(-TOWN.width / 2 + 20, 0, Math.PI / 2, PAINT[0])
me.mesh = buildCar(me.paint, bodyOf(me.body))
scene.add(me.mesh)
me.mesh.add(beam)

// What the player's own body silhouettes as. A car ghosts in its own paint so you can tell your
// car from a parked one through a wall; a person has no one paint, so this is the pale the rest
// of the town's stucco is not - light enough to read on a dark shopfront and on grass.
const ON_FOOT_GHOST = '#e8d9c4'

// THE SEE-THROUGH SILHOUETTE. One flat-coloured clone of whatever the player is currently
// wearing - car or body - drawn only where something covers it. See view.js for why it is one
// colour and not the real materials.
let ghost = null, ghostOf = null
function fitGhost(mesh, hex) {
  if (ghost) { scene.remove(ghost); ghost.traverse(o => { if (o.geometry) o.geometry.dispose() }) }
  // the thing itself is drawn AFTER its silhouette, which is what keeps the silhouette off it
  drawInPass(ghostOf, 0)
  ghostOf = mesh
  drawInPass(mesh, PASS.worn)
  ghost = mesh ? makeGhost(T, mesh, hex) : null
  if (ghost) scene.add(ghost)
}
fitGhost(me.mesh, me.paint)

// ------------------------------------------------------------------------- on foot, and the law
const police = makePolice(scene)
for (const p of police) { p.beam = makeBeam(); p.g.add(p.beam) }
// AND ON THE TRAFFIC. For most of this project only you and the police had headlights, so the
// town at ten at night was twenty-two cars driving in the dark while two lit the road - which
// reads as a bug the moment you look at a street rather than at a check. The reference look is
// streams of light along the roads, and that is what a city at night IS.
const foot = { x: me.x, z: me.z, a: me.a, v: 0, g: buildPlayerWalker() }
foot.g.visible = false
scene.add(foot.g)
let inCar = true                      // you start behind the wheel
// WHAT CARRIES OVER. Only money and the clock - not where you were standing, not the car you had
// stolen. A save that restores a half-finished chase is a save that can drop you into a police
// cordon you have no memory of, and the town rebuilds itself identically from its seed anyway.
let saved = {}
try { saved = loadSave(localStorage.getItem(SAVE_KEY)) } catch (_) { saved = loadSave(null) }
muted = saved.muted
musicOff = saved.musicOff
const G = { police, player: me, wanted: 0, cool: 0, t: 0, watched: false, peak: 0,
  money: saved.money, say: null,
  // and the progress that was not being written down until now: which of Brian's jobs are done,
  // and what you were holding when you closed the tab
  missionsDoneIds: saved.missions, weapon: saved.weapon || DEFAULT_WEAPON }
// what has been bought. Applied before the first frame, so a returning player's car drives the
// way they left it rather than the way it came out of the box.
const up = saved.up
// the lock-up, and the car standing in it
let lockup = saved.lockup
if (lockup && saved.car && saved.car.body) {
  me.body = saved.car.body
  me.paint = saved.car.paint || me.paint
  me.hp = Number.isFinite(saved.car.hp) ? saved.car.hp : 100
  wearCar(me.body, me.paint, me.hp)
}
// the lesson happens once; after that the game is the game
const coach = makeCoach(saved.coached)
tipped = !!saved.tipped
// what you have done, kept between visits
const records = makeRecords(saved.records)
applyUpgrades(up, me.body)
let saveAt = 0
function save() {
  try {
    localStorage.setItem(SAVE_KEY, dumpSave({
      money: G.money, muted, musicOff, up, coached: coach.done, tipped, lockup, records,
      // only a bought lock-up keeps a car; without one you always start in the stock hatch
      car: lockup ? { body: me.body, paint: me.paint, hp: me.hp } : null,
      missions: G.missionsDoneIds || [], weapon: G.weapon || null,
    }))
  } catch (_) {}
}
addEventListener('pagehide', save)
addEventListener('visibilitychange', () => { if (document.hidden) save() })

// GETTING IN AND OUT. One key, and what it does depends on where you are - which is the only way
// it can work, because a player pressing E at a car door has exactly one intention.

function act() {
  // BRIAN FIRST, AND FROM THE CAR. The action key takes the job when you are at his place with
  // no mission running - the same key that gets you in and out of a car, because a second verb
  // for one building is a key the player has to be told about.
  //
  // It does NOT require being on foot. It did, and playing it showed why that is wrong: you
  // drive up, press the key, and the car door opens instead - you are standing in the street
  // with nothing said, and nothing tells you to press it again. The game is half driving and
  // his missions begin by driving to a marker. Once a mission is running this is false again,
  // so the key goes back to being the car door.
  // GETTING IN AND OUT OF THE PLANE, on the same key as a car. It only lets go on the water,
  // because stepping out at cruise height would drop you onto the island from 24 metres.
  if (flown) {
    const wet = surfaceAt(flown.x, flown.z) === 'water'
    if (!canExit(flown, wet)) {
      G.say = { text: wet ? 'NOT OUT HERE  TAXI TO LAND' : 'NOT UP HERE', until: G.t + 1.6 }
      return
    }
    foot.x = flown.x + 3; foot.z = flown.z
    flown = null
    return
  }
  // THE NEAREST ONE, not the first in the list. With two aircraft on the island a loop that
  // takes the first within range is a loop that takes whichever happens to be written first,
  // and they are never both in range anyway - until the day somebody parks one next to the other.
  if (!inCar) {
    let near = null, best = PLANE.aboard
    for (const a of aircraft) {
      const d = Math.hypot(foot.x - a.x, foot.z - a.z)
      if (d < best) { best = d; near = a }
    }
    if (near) { flown = near; return }
  }

  if (!G.mission && atGiver(G)) {
    const next = MISSIONS.find(m => !(G.missionsDoneIds || []).includes(m.id))
    if (next) { startMission(G, next.id, G.t); return }
  }
  if (inCar) {
    inCar = false
    // OUT ON THE DRY SIDE. Stepping out puts you 1.9 m off the car's flank, and a car parked at
    // the waterline facing the sea would put that 1.9 m in the water. The walking block added
    // alongside this only reverts a MOVE; a placement goes wherever it is told. Try the other
    // flank, then the back, then give up and leave you on the car itself - which is dry by
    // definition, because the car is standing on it.
    const sides = [[Math.cos(me.a), -Math.sin(me.a)], [-Math.cos(me.a), Math.sin(me.a)],
                   [-Math.sin(me.a), -Math.cos(me.a)], [Math.sin(me.a), Math.cos(me.a)]]
    foot.x = me.x; foot.z = me.z
    let found = false
    for (const [dx, dz] of sides) {
      const fx = me.x + dx * 1.9, fz = me.z + dz * 1.9
      if (surfaceAt(fx, fz) !== 'water') { foot.x = fx; foot.z = fz; found = true; break }
    }
    // ALL FOUR SIDES WET means the car itself is in the sea - you drove in and pressed the key
    // before it sank. Falling back to the car's own position then stands you on open water, which
    // a live watchdog caught 31 times in forty seconds of knockabout play. Walk ashore instead,
    // the same way the drowning does it.
    if (!found) {
      const sx = Math.sign(foot.x) || 1, sz = Math.sign(foot.z) || 1
      for (let i = 0; i < 80 && surfaceAt(foot.x, foot.z) === 'water'; i++) {
        foot.z -= sz * 8
        if (Math.abs(foot.x) > TOWN.width / 2) foot.x -= sx * 8
      }
    }
    foot.a = me.a; foot.v = 0
    me.v = me.vx = me.vz = 0
    me.mesh.visible = true
    foot.g.visible = true
    // remember where it stands, so it can be got back into
    me.parked = { x: me.x, z: me.z, a: me.a, car: true }
    return
  }
  // STEALING ONE. Anything on wheels will do: a parked car, something in traffic, even a police
  // car. The cost is in who saw you, not in what you took.
  //
  // AND THE CAR YOU JUST GOT OUT OF COUNTS. It was not in either list - traffic is the pool of
  // moving cars and the police are the police - so stepping out of your own car left it
  // unenterable for ever, standing in the road, two metres away and no longer a thing the game
  // believed in. Getting out and back in is the most ordinary act there is here and it did not
  // work; I never caught it because every earlier test called act() directly rather than tapping
  // the key twice.
  const left = me.parked ? [me.parked] : []
  const got = carNear(foot.x, foot.z, [traffic, police, parked, left])
  if (!got) return
  me.x = got.x; me.z = got.z; me.a = got.a ?? got.g.rotation.y
  if (got === me.parked) me.parked = null          // back in your own car
  me.v = me.vx = me.vz = 0
  if (got.live !== undefined) { got.live = false; got.g.visible = false }
  // YOU ARE NOW DRIVING THAT CAR, not your old one wearing its position. This also hands you a
  // clean body: a stolen car is a fresh car, which is the only way bodywork damage can ever be
  // undone and the reason a wrecked car is a setback rather than the end of the save.
  if (got.paint) {
    me.paint = got.paint
    me.hp = got.hp ?? 100
    // A DIFFERENT SHAPE NEEDS A DIFFERENT MESH, so this one is rebuilt rather than recoloured -
    // but only when the shape actually changed, because most steals are hatch-to-hatch and
    // rebuilding on every one of those would be work for nothing. The headlight beam is a CHILD
    // of the car, so it has to be carried across; forgetting that is a car that drives at night
    // with no lights and no error anywhere.
    const want = got.body || 'hatch'
    if (want !== me.body) {
      me.body = want
      wearCar(want, me.paint, me.hp)
      G.say = { text: bodyOf(want).name, until: G.t + 1.4 }
    } else {
      repaint(me.mesh, got.paint, me.hp)
    }
  }
  inCar = true
  foot.g.visible = false
  // seen? the rule lives in crime.js so a check can reach it - see witnessed()
  commitCrime(G, 'steal', witnessed(me.x, me.z, police, walkers))
  const filled = offerCar(G, got, me, G.t)
  if (filled) G.say = { text: 'ORDER MATCHED  DELIVER IT', until: G.t + 2.6 }
}


// ------------------------------------------------------------------------------------ the input
const keys = new Set()
// A TAP CAN HAPPEN ENTIRELY BETWEEN TWO FRAMES. The held set answers "is this key down right
// now", which is exactly right for the throttle and exactly wrong for E, R and M: press and
// release inside one 16 ms frame and the loop polls `false`, `false`, and the press is simply
// gone. It is intermittent, it is worse on a faster machine, and it reads to a player as a button
// that sometimes does not work.
//
// So a keydown also goes into `taps`, which the loop DRAINS rather than samples - a press is
// remembered until somebody has acted on it.
const taps = new Set()
addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab'].includes(e.code)) e.preventDefault()
  if (!e.repeat) taps.add(e.code)
  keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
const held = (...c) => c.some(k => keys.has(k))

const $ = id => document.getElementById(id)

// A TOUCH-FIRST DEVICE is one whose PRIMARY pointer is coarse AND where nothing can hover. A
// finger cannot hover; a trackpad can. A laptop with a touchscreen reports fine+hover for its
// primary pointer even though it has a digitiser, so `maxTouchPoints > 0` on its own is not the
// test - as an OR it is enough to convince a game that a laptop is a phone and hold the throttle
// down on a keyboard.
const isTouch = matchMedia('(pointer:coarse) and (hover:none)').matches && navigator.maxTouchPoints > 0
const TC = { l: false, r: false, pads: new Set(), taps: new Set() }
if (isTouch) {
  document.body.classList.add('touch')
  $('touch').hidden = false
  for (const t of ['gesturestart', 'gesturechange', 'gestureend'])
    document.addEventListener(t, e => e.preventDefault(), { passive: false })
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
  const zones = new Map()
  const sync = () => { const v = [...zones.values()]; TC.l = v.includes('l'); TC.r = v.includes('r') }
  let steered = 0
  for (const h of document.querySelectorAll('#steer .half')) {
    h.onpointerdown = e => {
      e.preventDefault(); try { h.setPointerCapture(e.pointerId) } catch (_) {}
      zones.set(e.pointerId, h.dataset.side); h.classList.add('on'); sync()
      if (++steered >= 4) $('brakeHint').classList.add('gone')
    }
    const off = e => {
      zones.delete(e.pointerId)
      if (![...zones.values()].includes(h.dataset.side)) h.classList.remove('on')
      sync()
    }
    h.onpointerup = h.onpointercancel = h.onlostpointercapture = off
  }
}

// THE PADS ARE WIRED WHETHER OR NOT THIS IS A PHONE, and that is deliberate. They used to be set
// up inside the isTouch branch above, which tied "does this device look like a phone" to "do the
// buttons on screen do anything" - two questions that should never share an answer. Get the
// detection wrong, or show the touch layout any other way, and you have buttons that are visible
// and dead, which is worse than no buttons at all.
//
// It is also what made them impossible to test: forcing the touch layout by hand attached no
// handlers, so a tap on a pad did nothing and the honest status was "never exercised".
for (const b of document.querySelectorAll('.pad')) {
    b.onpointerdown = e => {
      e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch (_) {}
      TC.pads.add(b.dataset.key); TC.taps.add(b.dataset.key); b.classList.add('on')
    }
    // a button that vanishes or loses capture mid-press must RELEASE, or the handbrake stays on
    // for the rest of the drive with nothing on screen to say why
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => {
      TC.pads.delete(b.dataset.key); b.classList.remove('on')
    }
}
function readInput() {
  const i = {
    gas:   held('KeyW', 'ArrowUp') ? 1 : 0,
    brake: held('KeyS', 'ArrowDown') ? 1 : 0,
    steer: (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0),
    hand:  held('Space') || TC.pads.has('Space'),
    act:   held('KeyE') || TC.pads.has('KeyE'),
    go:    held('KeyR') || TC.pads.has('KeyR'),
    mute:  held('KeyM') || TC.pads.has('KeyM'),
  }
  if (!isTouch) return i
  // THE PHONE SCHEME: a thumb on one half steers that way, both halves together brake and then
  // reverse, and the throttle holds itself - so two thumbs are the whole vehicle and there is no
  // pedal to find. On foot the same two halves turn you, and the throttle still carries you
  // forward, because a twin stick needs more screen than a phone in one hand has.
  return thumbDrive(i, TC)
}

// ------------------------------------------------------------------------------------- the loop
// A FIXED TIMESTEP. The handling model approaches its targets exponentially and would otherwise
// behave differently on a 120 Hz screen than on a 60 Hz one - the car would corner better on a
// better monitor, which is the kind of bug that is almost impossible to notice and impossible to
// tune around. The accumulator is clamped so a backgrounded tab does not come back and simulate
// four seconds of driving in one frame.
const STEP = 1 / 120
let acc = 0, last = performance.now() / 1000

function frame(raw) {
  requestAnimationFrame(frame)
  raw /= 1000

  // THE GAME HAS ITS OWN CLOCK, and it only ever moves forward in small steps.
  //
  // Two faults, one cause. The simulation was already clamped so a backgrounded tab could not
  // come back and drive four seconds in one frame - but the clock everything is scheduled
  // AGAINST was still the browser's, which does jump. Everything with a deadline here is written
  // as "until this moment": the sprint timer, the order, the banners, the hour of the day. So
  // leaving the tab for five minutes mid-sprint came back to a sprint that had expired while
  // nothing moved, and pausing had to be papered over with an offset subtracted afterwards.
  //
  // A clock that advances by the same clamped step the physics uses fixes both at once, and
  // pausing stops being a correction - it is simply a step not taken.
  // A HIDDEN TAB IS PAUSED - and the clamp is what actually saves you.
  //
  // A browser does not stop requestAnimationFrame when you switch away, it THROTTLES it: the
  // frames keep arriving, just rarely, and each one is clamped to a quarter second here. Measured
  // in the pane this was built in: 40 seconds in another tab advanced the game by 9.6, not 40.
  // Without the clamp a sprint with 10.9 seconds on it would have been dead on return; with it,
  // it came back alive.
  //
  // `document.hidden` is the proper answer and it is in the condition - but BE HONEST ABOUT IT:
  // in this pane it never becomes true. Backgrounding a tab there fired zero visibilitychange
  // events and left visibilityState 'visible', so that half is standard-correct and UNVERIFIED,
  // and the clamp is the half with a measurement behind it.
  const frozen = inGarage || mapOpen || menuOpen || document.hidden
  const step = Math.min(.25, raw - lastRaw)
  lastRaw = raw
  if (!frozen) gameTime += step
  const now = gameTime
  acc += frozen ? 0 : step

  // A GARAGE THAT DOES NOT PAUSE IS A TRAP. The overlay sits over a live town: without this the
  // car keeps the throttle it had, drives on while you read, and you come back to a wreck or a
  // chase you never saw start. Freezing the input AND the clock is what makes it a menu rather
  // than a sticker on the windscreen. `frozen` is worked out at the top of the frame, with the
  // clock, because the clock is the half that was missed the first time.
  // the "hold both sides to brake" hint is advice for driving, so it goes away whenever the game
  // is not being driven - over a paused map it is just text on top of text
  const hint = $('brakeHint')
  if (hint) hint.style.visibility = frozen ? 'hidden' : ''
  const input = (playing && !frozen) ? readInput() : { gas: 0, brake: 0, steer: 0, hand: false, act: false }
  // the three one-shot actions, drained so a tap between frames is never lost
  // THE WEAPON WHEEL, on hold-Q. It does not pause: the world runs at WHEEL.slow while it is
  // open, so choosing is a decision you have to make with the police still coming. Releasing
  // takes whatever the cursor is over; releasing over the middle changes nothing.
  const wheelHeld = !frozen && (held('KeyQ') || TC.pads.has('KeyQ'))
  if (wheelHeld && !G.wheel) G.wheel = { open: true }
  if (!wheelHeld && G.wheel) {
    const pick = wheelPick(AIM.sx - WIDTH / 2, AIM.sy - HEIGHT / 2)
    if (pick != null && WEAPONS[pick]) G.weapon = WEAPONS[pick].key
    G.wheel = null
  }
  if (G.wheel) G.wheelPick = wheelPick(AIM.sx - WIDTH / 2, AIM.sy - HEIGHT / 2)

  if (!frozen && (taps.has('KeyE') || TC.taps.has('KeyE'))) { taps.delete('KeyE'); TC.taps.delete('KeyE'); act() }
  if (taps.has('Escape') || TC.taps.has('Escape')) {
    taps.delete('Escape'); TC.taps.delete('Escape')
    // from the map or the garage, the menu button takes you back to the menu rather than to the
    // street - it is the way back out of where you are, which is what a player presses it for
    if (mapOpen) { mapOpen = false; openMenu(true) }
    else if (inGarage) { openGarage(false); openMenu(true) }
    else if (playing) openMenu(!menuOpen)
  }
  if (taps.has('Tab') || TC.taps.has('Tab')) {
    taps.delete('Tab'); TC.taps.delete('Tab')
    if (playing && !inGarage) { mapOpen = !mapOpen; if (mapOpen) openMenu(false) }
  }
  if (taps.has('KeyG') || TC.taps.has('KeyG')) {
    taps.delete('KeyG'); TC.taps.delete('KeyG')
    if (playing) openGarage(!inGarage)
  }
  if (taps.has('KeyM') || TC.taps.has('KeyM')) {
    taps.delete('KeyM'); TC.taps.delete('KeyM')
    muted = !muted
    audio.mute(muted)
    const pad = $('mutePad'); if (pad) pad.textContent = muted ? 'MUTED' : 'SOUND'
    G.say = { text: muted ? 'SOUND OFF' : 'SOUND ON', until: now + 1.6 }
    save()
  }
  if (taps.has('KeyR') || TC.taps.has('KeyR')) {
    taps.delete('KeyR'); TC.taps.delete('KeyR')
    if (inCar && startSprint(G, me, now)) { G.sprintStarted = now; G.say = { text: 'SPRINT  ' + SPRINT.gates + ' GATES', until: now + 2.4 } }
  }
  // anything nobody claimed this frame is dropped, so a key held down does not fire for ever
  taps.clear(); TC.taps.clear()
  while (acc >= STEP) {
    if (inCar) stepCar(me, input, STEP)
    else {
      // THE WATERLINE IS A WALL WHEN YOU ARE WALKING. A car that drives into the sea sinks and
      // puts you back on land; a person just kept going, and stood on open water for as long as
      // they liked - measured at three seconds a hundred and fifty metres out, which is as long
      // as I could be bothered to wait. The drowning check only ever ran `if (inCar)`.
      //
      // Blocked rather than drowned: there is no health on foot, and a person who can see the sea
      // in front of them does not need to be taught what it is. It is the same wall the buildings
      // already are.
      const wasX = foot.x, wasZ = foot.z
      stepFoot(foot, input, STEP)
      const ashore = stayAshore(wasX, wasZ, foot.x, foot.z)
      foot.x = ashore.x; foot.z = ashore.z
      if (ashore.blocked) foot.v = 0
    }
    acc -= STEP
  }
  // on foot the camera follows you, and the car you left stays where you left it
  if (!inCar) { me.x = me.x; foot.g.position.set(foot.x, 0, foot.z); foot.g.rotation.y = foot.a }

  // Traffic and people run on the real frame time rather than the fixed step: they have no
  // exponential terms that would care, and stepping 22 cars at 120 Hz is work nobody can see.
  // THE WHEEL SLOWS THE WORLD, it does not stop it. In GTA the wheel is not a pause: the police
  // keep coming while you decide, which is what makes choosing a weapon a decision rather than a
  // menu. Everything downstream reads dt, so one multiply here slows the whole town at once.
  const dt = Math.min(.05, now - (frame.last || now)) * (G.wheel ? WHEEL.slow : 1); frame.last = now
  // AND CARS MEET PEOPLE. A car drove straight through you while you were on foot - measured by
  // standing a pedestrian exactly inside a moving one, where nothing separated them except the
  // car continuing on its way. You could stand in the middle of the carriageway all day.
  //
  // A SHOVE, NOT AN INJURY. There is no health on foot and this game does not model being run
  // over; what it needs is for a person and a car to stop occupying the same square metre, which
  // is the same thing the buildings already do to you. You get pushed aside, which at a junction
  // in traffic is quite enough to make standing in the road a bad idea.
  if (!inCar) {
    shoveClearOfCars(foot, [traffic, police])
  }

  // CARS MEET CARS. Resolved once a frame rather than inside the fixed step: a shunt is a one-off
  // event and running it 120 times a second would multiply every contact by the number of
  // substeps, which reads as the two cars exploding apart.
  if (inCar) {
    const { worst, wasPolice: worstWasPolice } =
      worstImpact(me, [{ cars: traffic }, { cars: police, police: true }])
    // RAMMING A POLICE CAR IS A CRIME, and until now it was free. WANTED.heatPerHit has been
    // sitting in crime.js since the police were written, with the comment "ramming a police car"
    // next to it, and nothing anywhere ever read it - so you could shunt them off the road all
    // day and the only cost was your own paintwork. A constant that describes a consequence and
    // is never used is worse than no constant: it reads, to anyone looking, as a thing that works.
    if (worstWasPolice && worst > DAMAGE.shunt) {
      commitCrime(G, 'ram')   // the police saw it by definition: it was them
      G.seenAt = { x: me.x, z: me.z }
    }
    if (worst > DAMAGE.shunt) {
      G.say = { text: 'CRUNCH', until: now + .8 }
      audio.crunch(worst)
      hurt(me, worst * 24)
      paintDamage(me.mesh, me.hp)
      // SMOKE, FIRE, AND PANELS ON THE ROAD. A heavy hit sheds a part; enough damage and the car
      // smokes and will not run; at zero it is alight with a fuse on it.
      if (worst > DAMAGE.shed) shedPart(me, scene, me.paint)
      gradeDamage(me, now)
      // WRECKED: you are out, on foot, and the car stays where it died. Not a game over - the
      // town is full of other cars and the point of a wreck is that you have to go and find one.
      // THE MESSAGE HAS TO SAY SO. For most of this project it read just "WRECKED", which to
      // somebody standing in the road with no car is indistinguishable from losing. The design
      // was written down here and never shown to the player; same for IN THE DRINK below.
      if (wrecked(me) && inCar) {
        G.say = { text: 'WRECKED  TAKE ANOTHER CAR', until: now + 3 }
        act()
      }
    }
  }
  // and traffic against traffic, so a queue is cars rather than a train
  for (let i = 0; i < traffic.length; i++) {
    const a = traffic[i]; if (!a.live) continue
    for (let j = i + 1; j < traffic.length; j++) {
      const b = traffic[j]; if (!b.live) continue
      bumpCars(a, b, false)
    }
  }

  // FLY IT, with the same two inputs that drive a car - which is the video's whole design for
  // this: "I made the flying mechanics pretty easy and basic, so the plane pretty much just
  // steers like a car."
  if (flown) {
    stepPlane(flown, input, dt)
    flown.mesh.position.set(flown.x, flown.y, flown.z)
    flown.mesh.rotation.y = flown.a
    G.plane = flown
    // the fire button lets the load go
    if (AIM.firing && !G.heldFire && G.mission) G.mission.wantDrop = true
    G.heldFire = AIM.firing
    // NO LEAD INDICATOR, DELIBERATELY. These two lines worked out where a drop would land and
    // handed it to nobody - I wrote them meaning to draw a marker on the ground. Then the video
    // settles it: "since the package keeps some of the plane speed when you drop it, you have to
    // let go a little early, so there's a tiny bit of skill involved". A marker showing exactly
    // where it will land is the one change that removes that skill entirely. Judging it is the
    // mission. They are gone rather than drawn.
  } else G.plane = null

  const who = flown || (inCar ? me : foot)
  stepTraffic(traffic, who, dt, now)
  // everything that can shove somebody out of the way: the car you are driving, when you are in
  // one, and all the traffic. Built fresh each frame rather than kept, because `inCar` changes.
  stepWalkers(walkers, who, dt, now, inCar ? [me, ...traffic] : traffic)
  // RUNNING SOMEBODY DOWN. The video's whole reason for pedestrians existing - "you need some
  // helpless victims to terrorize" - and until now they were scenery you could drive through
  // without consequence. A walker under the wheels at speed goes down and costs you four stars'
  // worth of points, if anyone was there to see it.
  if (inCar && Math.abs(me.v) > WANTED.runDown) {
    for (const w of walkers) {
      if (!w.live || w.down) continue
      if (Math.hypot(w.x - me.x, w.z - me.z) > CAR.wide) continue
      w.down = true
      w.g.visible = false
      commitCrime(G, 'kill', witnessed(me.x, me.z, police, walkers))
      G.say = { text: 'HIT AND RUN', until: now + 1.4 }
      G.seenAt = { x: me.x, z: me.z }
      break
    }
  }
  G.t = now; G.player = who
  G.foot = foot; G.inCar = inCar; G.traffic = traffic; G.walkers = walkers
  if (watchdog) watchdog.tick(step)
  stepWanted(G, dt)
  G.inCar = inCar
  stepPolice(G, dt, now)
  // the sea takes a car that drives into it, and puts you back on dry land
  if (inCar && me.sinking > SINK.after) {
    me.mesh.position.y = 0
    G.say = { text: 'IN THE DRINK  TAKE ANOTHER CAR', until: now + 3 }
    audio.crunch(.4)
    me.sinking = 0
    // WALK OUT UNTIL THE GROUND IS ACTUALLY DRY. This used to step a flat 26 metres towards the
    // middle of the island and call it done, which is not the same thing as reaching land -
    // measured by driving off the north shore, the rescue left me standing on foot at z -304,
    // which surfaceAt calls water. You came out of the sea into the sea.
    //
    // It walks in, a step at a time, until the ground answers something other than water, and
    // gives up at the middle of the island, which is dry by construction.
    me.v = me.vx = me.vz = 0
    const ashore = dryLandFrom(me.x, me.z)
    me.x = ashore.x; me.z = ashore.z
    act()
  } else if (inCar) {
    me.mesh.position.y = -Math.min(SINK.depth, (me.sinking || 0) * SINK.rate)
  }

  const ev = stepSprint(G, who, gateMesh, now)
  if (ev) {
    if (ev.done) {
      G.money += ev.paid
      addEarned(records, ev.paid)
      // the time it took, not the time left - a record has to mean the same thing every run
      const took = now - (G.sprintStarted ?? now)
      const best = offer(records, 'sprint', took)
      G.say = { text: 'SPRINT DONE  +$' + ev.paid.toLocaleString('en-US') + (best ? '  BEST  ' + Math.round(took) + 'S' : ''), until: now + 3.4 }
      audio.paid(1); save()
    }
    else if (ev.failed) G.say = { text: 'OUT OF TIME', until: now + 2.4 }
    else G.say = { text: 'GATE ' + ev.gate + ' / ' + SPRINT.gates, until: now + 1.1 }
  }
  // THE MISSION, and the truck that runs from you. The truck is an ordinary car in every way
  // except that it steers away from the player while it is fleeing, which is the whole of its AI:
  // he says "you got to go chase him down and ram into the van until he gives up".
  const mRun = G.mission
  if (mRun && mRun.truck && mRun.truck.live) {
    const tk = mRun.truck
    driveTruck(tk, me, dt)
    tk.mesh.position.set(tk.x, 0, tk.z); tk.mesh.rotation.y = tk.a
  }
  // THE BURN CLOCK, and the chain reaction. Every car that is alight is on a fuse; when one goes
  // up it damages and throws everything near it, and anything left weak enough catches fire too -
  // which lights the next fuse, which is how "you can set off a whole chain reaction" happens
  // without anything here knowing what a chain is.
  const burnable = [me, ...traffic, ...police.map(p => p)]
  for (const c of burnable) {
    if (!c || !c.live && c !== me) continue
    const caught = stepBurn(c, burnable, now)
    if (caught) {
      audio.crunch(1)
      // AND IF IT WAS YOURS, GET OUT OF IT. Hiding the mesh and clearing `live` left the player
      // sitting in an invisible, destroyed car, still steering it: there is no prompt, nothing
      // to look at, and the only clue is a line of text that has already faded. The crash path
      // next door has said "WRECKED, TAKE ANOTHER CAR" and put you on the pavement since long
      // before fires existed - a car that burns to nothing should do no less.
      if (c === me) {
        G.say = { text: 'YOUR CAR BLEW UP  TAKE ANOTHER', until: now + 3 }
        if (inCar) act()
      }
      if (c.mesh) c.mesh.visible = false
      c.live = false
    }
  }
  for (const c of burnable) {
    if (!c) continue
    if (!c.plume && (isSmoking(c) || isBurning(c))) c.plume = makePlume(scene)
    if (c.plume) stepPlume(c.plume, c, now)
    if (isGone(c) && c.plume) c.plume.visible = false
  }

  // ------------------------------------------------------------------- guns
  // ON FOOT ONLY. You cannot shoot out of a car here: the sixteen-direction art is drawn for a
  // person standing up, and a gun poking out of a windscreen would need its own sixteen.
  if (!inCar && foot) {
    const aim = aimNow()
    foot.aim = aim                              // the walker art reads this to face the right way
    const w = weaponOf(G.weapon)
    const wantFire = AIM.firing && (w.auto || !G.heldFire)
    if (wantFire && ready(foot, w, now)) {
      foot.lastShot = now
      if (w.key === 'fist') {
        const hit = punch(foot, aim, walkers, now)
        if (hit) {
          addShake(G, SHAKE_HIT)
          G.hitMark = { until: now + .25 }
          // THE CRIME THE VIDEO PRICES AT TWELVE POINTS, and the reason CRIME.punch waited: there
          // were no fists to throw until now.
          commitCrime(G, 'punch', witnessed(foot.x, foot.z, police, walkers))
          knockDown(hit.target)
        }
      } else {
        bullets.push(...shoot({ x: foot.x, z: foot.z, owner: foot }, aim, w, now, G.shots = (G.shots || 0) + 1))
        addShake(G, SHAKE_SHOT)
        audio.crunch(.25)
        G.muzzle = { x: foot.x, z: foot.z, a: aim, until: now + .06 }
      }
    }
    G.heldFire = AIM.firing
  }

  // THE POLICE DRAW AT THREE STARS. "The more stars you get, the less grace they'll have. So
  // pretty soon, they'll start shooting at you." Below that they only chase and arrest.
  if (canShoot(G.wanted)) {
    for (const p of police) {
      if (!p.live) continue
      const d = Math.hypot(p.x - who.x, p.z - who.z)
      if (!inPoliceRange(d) || !ready(p, POLICE_GUN, now)) continue
      p.lastShot = now
      const a = Math.atan2(who.x - p.x, who.z - p.z)
      bullets.push(...shoot({ x: p.x, z: p.z, owner: p }, a, POLICE_GUN, now, G.copShots = (G.copShots || 0) + 1))
    }
  }

  // the bullets themselves, and everyone they can hit
  const shootable = [...walkers, ...traffic, ...police, inCar ? me : foot]
  const before = bullets.length
  bullets = stepBullets(bullets, shootable, dt)
  if (bullets.length < before) addShake(G, SHAKE_HIT * .4)
  stepShake(G, dt)
  stepTracers(tracers, bullets)
  stepFlash(flash, G.muzzle, now)

  const said = stepMission(G, dt, now, scene)
  // the falling crate, and the X it is aimed at - both only while the drop step is running
  stepPack(packMesh, G.mission && G.mission.pkg)
  dropMark.visible = !!(G.mission && missionHint(G) && G.mission.step === 2 && G.mission.id === 'sugar')
  if (said) G.say = { text: said, until: now + 2.2 }
  G.aimSx = AIM.sx; G.aimSy = AIM.sy; G.onFoot = !inCar
  // where the seaplane is, always - the sugar run's second step follows it rather than the pier
  G.planeAt = { x: plane.x, z: plane.z }   // the SEAPLANE, always: the sugar run is its mission
  G.missionHint = missionHint(G)
  G.atGiver = !G.mission && atGiver(G)
  G.giverPrompt = giverPrompt()
  G.missionMark = missionMark(G)

  const del = stepOrder(G, me, dropMesh, inCar, now)
  if (del) {
    G.money += del.paid
    addEarned(records, del.paid)
    const bestJob = offer(records, 'delivery', del.paid)
    // say WHY it paid what it paid. A number on its own teaches nothing; "+$740  HOT" is the
    // game telling you that the chase you just survived was worth money, which is the only way
    // anybody learns that taking heat to the drop is a choice rather than a mistake.
    const why = del.heat ? '  HOT x' + del.heat : (del.dmg > ORDER.rough ? '  ROUGH' : '  CLEAN')
    G.say = { text: 'DELIVERED  +$' + del.paid.toLocaleString('en-US') + why + (bestJob ? '  BEST' : ''), until: now + 3.4 }
    audio.paid(del.heat > 0)
    save()
  }

  // a chase that ended in getting away, rather than in getting caught
  if (G.escaped) {
    addEarned(records, G.escaped.paid)
    if (offer(records, 'chase', G.escaped.lasted))
      G.say = { text: G.say.text + '  BEST  ' + Math.round(G.escaped.lasted) + 'S', until: now + 3.4 }
    G.escaped = null
    save()
  }

  const fine = stepBust(G, dt)
  if (fine !== null) {
    G.say = { text: 'BUSTED  -$' + fine.toLocaleString('en-US'), until: now + 3.4 }
    audio.crunch(.5)
    // put you back on the street, out of the car they pulled you from
    if (inCar) { act(); }
    save()
  }

  // the clock, and everything that hangs off it
  hour = pinned ?? (startHour + now * (24 / DAY_SECONDS)) % 24
  const sky = applySky(hour)

  // the engine note is taken from THROTTLE AND SPEED TOGETHER, not from speed: a car at a
  // standstill with the throttle down is screaming, and one coasting at 30 is quiet
  const rev = Math.min(1, Math.abs(me.v) / 33 * .72 + (inCar && input.gas ? .34 : 0))
  audio.drive(rev, Math.abs(me.v) > .4, inCar, dt)
  // the music, with the chase as its intensity - one more voice when the heat is on, not a
  // different track, so the change arrives on the beat it is already playing
  audio.music(dt, Math.min(1, (G.wanted || 0) / 3))
  let nearest = null
  for (const p of police) if (p.live) {
    const d = Math.hypot(p.x - who.x, p.z - who.z)
    if (nearest == null || d < nearest) nearest = d
  }
  audio.police(nearest, dt)

  // written on a timer as well as on the way out, because a phone browser is killed rather than
  // closed and pagehide is not guaranteed to run
  if (now - saveAt > 10) { saveAt = now; save() }
  // THE TOWN'S LIGHTS, in two writes. Every lamp in the world shares these materials, so dusk
  // costs the same as one object however many lamps are standing. The pool is the half that
  // matters: the measurement that prompted all this was road 22.9 against grass 19.6 at one in
  // the morning, which is not a road you can see.
  // THE LAMPS FOLLOW THE SUN, NOT THE CLOCK. Driving them off `night` left a ninety-minute hole:
  // night sits at 0 until 19:00 and only reaches full at 22:00, while the sun has been dropping
  // since four in the afternoon - so from six to half past seven the town dimmed with every lamp
  // still off. Measured at 19:30: the street was visibly dark and the pools were at 0.06.
  //
  // A street light comes on because it is getting dark, which is what sunPow says and what `night`
  // only gets round to saying later.
  const dusk = sky.lit          // one definition of dusk, in sky.js, shared with the headlights
  // the lit windows, from glass to lamplight on the same signal as the lamps
  applyLights(dusk, {
    windowLit: WINDOW.lit,
    beams: [inCar ? beam.material : null,
            ...police.map(p => p.live && p.beam ? p.beam.material : null),
            ...traffic.map(c => c.live && c.beam ? c.beam.material : null)],
  })
  // HEADLIGHTS ON THE SAME SIGNAL AS THE STREET LAMPS. These were one line below the lamps and
  // had exactly the same fault: driven off `night`, which is 0 at seven in the evening, so a car
  // drove through the whole of dusk with its lights off while the town went dark around it. A
  // driver puts the lights on when it gets dark, and so does a street - one signal for both.
  if (!inCar) beam.material.opacity = 0
  for (const p of police) if (p.beam && !p.live) p.beam.material.opacity = 0

  me.mesh.position.set(me.x, 0, me.z)
  me.mesh.rotation.y = me.a

  // THE SEE-THROUGH SILHOUETTE FOLLOWS WHATEVER THE PLAYER IS. It rides the car when you are
  // driving and the body when you are on foot, because behind a shopfront on foot is every bit
  // as lost as behind one in a car. It is only drawn where something covers it - see makeGhost.
  const worn = inCar ? me.mesh : (foot && foot.g)
  // AND IT IS A SILHOUETTE OF WHAT YOU ARE, not of the car you left. fitGhost was only ever
  // called with the car, so stepping out and walking behind a shopfront showed a car-shaped
  // patch of pink standing where the person was. Rebuilt whenever the worn thing changes, which
  // is getting in and getting out and nothing else.
  if (worn !== ghostOf) fitGhost(worn, inCar ? me.paint : ON_FOOT_GHOST)
  if (ghost && worn) {
    ghost.visible = true
    ghost.position.copy(worn.position)
    ghost.rotation.copy(worn.rotation)
    ghost.scale.copy(worn.scale)
  } else if (ghost) ghost.visible = false

  // The camera sits ahead of the car by a little of its own velocity, so you see where you are
  // going rather than where you are. Snapped to the pixel grid by aimAt - without that the whole
  // world shimmers as you drive, which is the single most common way pixel art in 3D goes wrong.
  // AND THE SHAKE ACTUALLY MOVES THE CAMERA. It did not: shakeOffset was imported and never
  // called, so every shot added to a number that nothing read. "Muzzle flash, hit markers,
  // screen shake" is a list of things the player FEELS - a shake that only exists in a variable
  // is the one kind of polish that is worse than none, because it looks done.
  const sh = shakeOffset(G, now)
  // aimed for whatever height `who` is at, so a plane at cruise is in shot rather than a screen
  // above the top edge
  const look = groundAimFor(who.x + (who.vx || 0) * .45 + sh.x,
                            who.z + (who.vz || 0) * .45 + sh.z, who.y || 0)
  aimAt(cam, look.x, look.z)

  // THE OUTLINE PASS. The scene goes to a texture with its depth kept, then one full-screen quad
  // compares each pixel's depth with its neighbours' and paints the disagreements black. One
  // extra draw call for an outline round every object in a town of 3,500 solids.
  if (outline) {
    gl.setRenderTarget(outline.target)
    gl.render(scene, cam)
    gl.setRenderTarget(null)
    gl.render(outline.scene, outline.cam)
  } else gl.render(scene, cam)

  // THE NAME COMES FROM THE SAME TABLE AS THE COLOURS. It used to be its own list of five
  // strings next to world.js's own list of five palettes - two lists that agree only as long as
  // nobody edits one, which is the definition of a thing that will drift.
  you.place = districtAt(who.x).name

  if (mapOpen) {
    drawMap(hud, {
      x: me.x, z: me.z, heading: me.a, districts: DISTRICTS,
      drop: G.order && G.order.taken ? G.order.drop : null,
      gate: G.sprint ? G.sprint.gates[G.sprint.at] : null,
      cops: police.filter(p => p.live),
      touch: document.body.classList.contains('touch'),
    })
    return
  }
  // the first star is the moment the rule matters, and the only moment a player will read it
  if (playing && needsChaseTip(G.wanted, tipped)) {
    tipped = true
    G.say = { text: CHASE_TIP, until: now + 4 }
    save()
  }
  const coachLine = playing ? stepCoach(coach, {
    speed: Math.abs(inCar ? me.v : foot.v),
    orderTaken: !!(G.order && G.order.taken),
    wantName: G.order && !G.order.taken ? orderName(G.order) : null,
    touch: document.body.classList.contains('touch'),
  }, now) : null
  if (coach.done && !coachSaved) { coachSaved = true; save() }
  drawHud(hud, { money: G.money, wanted: G.wanted, place: you.place, hour,
    clock: G.sprint ? sprintLeft(G, now) : null,
    order: G.order ? (G.order.taken
      ? 'DELIVER  ' + Math.round(Math.hypot(me.x - G.order.drop.x, me.z - G.order.drop.z)) + 'M'
      : 'WANTED  ' + orderWanted(G.order)) : null,
    orderHot: !!(G.order && G.order.taken),
    drop: G.order && G.order.taken ? G.order.drop : null,
    gate: G.sprint ? G.sprint.gates[G.sprint.at] : null,
    say: G.say && G.say.until > now ? G.say.text : null,
    cops: police.filter(p => p.live), t: now,
    sayLeft: G.say ? G.say.until - now : 0,
    coach: coachLine,
    speed: inCar ? me.v : foot.v, x: who.x, z: who.z, heading: who.a,
    // asked of the BODY, not of the device check - the phone layout is what puts buttons in the
    // corner, and that class is what turns it on
    touch: document.body.classList.contains('touch'),
    // EVERYTHING THE MISSIONS AND THE GUNS DREW, which was missing. The HUD is handed an object
    // built field by field rather than G itself, so a new field on G reaches the screen only if
    // it is listed HERE. The mission objective, the weapon wheel, the crosshair and the hit
    // marker were all written, all set on G every frame, and none of them were ever drawn - and
    // every one of them "worked" when I checked the state instead of the screen.
    missionHint: G.missionHint, atGiver: G.atGiver, giverPrompt: G.giverPrompt,
    wheel: G.wheel, wheelPick: G.wheelPick, weapon: G.weapon || DEFAULT_WEAPON,
    onFoot: G.onFoot, aimSx: G.aimSx, aimSy: G.aimSy,
    hitMark: G.hitMark, missionMark: G.missionMark,
    // `cool` is how long you have been out of sight, and the stars blink off it. It was never
    // passed, so the blinking shipped two hours ago and has never once been seen by anybody.
    cool: G.cool, districts: DISTRICTS })
}
// THE WATCHDOG IS A DEV TOOL AND PLAYERS SHOULD NOT DOWNLOAD IT. A static import is fetched and
// parsed whether or not anybody asked for it, so this one is dynamic: the file is only requested
// when the page is loaded with ?watch, and an ordinary visitor never sees it at all.
if (location.search.includes('watch')) import('./watch.js').then(({ makeWatchdog }) => {
  watchdog = makeWatchdog(G, {
    surfaceAt, pushOut, maxWanted: WANTED.max,
    // worked out the long way round from the parts, so it cannot agree with DRIVE by sharing code
    tuning: () => {
      const b = bodyOf(me.body).drive
      const eng = UPGRADES[0]
      const lvl = Math.max(0, Math.min(MAX_LEVEL, up.engine || 0))
      return { actual: DRIVE.topSpeed, expected: BASE_DRIVE.topSpeed * eng.topSpeed[lvl] * b.topSpeed }
    },
  })
  // the report is on the dev handle rather than the screen: it is for somebody driving the game
  // deliberately, not for a player
  window.__watchdog = watchdog
  console.log('watchdog on - window.__watchdog.report() for the tally')
})
requestAnimationFrame(frame)
addEventListener('resize', () => resize(view))
// and once at startup, or the canvas keeps the stretched size the stylesheet used to give it
resize(view)
document.getElementById('boot').classList.add('gone')

// ------------------------------------------------------------------------------------ the title
// The world is built and the loop is already running behind it - the title is a layer over a live
// game, not a screen the game loads after. That way "PRESS TO DRIVE" is instant, and whatever the
// player sees behind the panel is the real town at the real hour rather than a picture of one.
let playing = false
const titleEl = $('title')
titleEl.hidden = false
titleEl.classList.add('on')
function begin() {
  if (playing) return
  playing = true
  audio.start()
  // apply the remembered setting the moment there is an audio graph to apply it to
  audio.mute(muted)
  audio.setMusic(!musicOff)
  const pad = $('mutePad'); if (pad) pad.textContent = muted ? 'MUTED' : 'SOUND'
  titleEl.classList.remove('on')
}
// THE RECORDS, under the title. Shown only once there is something to show - four dashes on a
// first visit is a promise the game has not kept yet, and it reads as broken rather than as new.
{
  const box = $('records')
  const got = RECORDS.filter(spec => records[spec.key] !== null)
  if (box && got.length) {
    box.classList.add('on')
    for (const spec of got) {
      const n = document.createElement('span'); n.textContent = spec.name
      const v = document.createElement('b'); v.textContent = format(spec, records[spec.key])
      box.append(n, v)
    }
  }
}

$('play').addEventListener('click', begin)

// ----------------------------------------------------------------------------------- the garage
// The rows are BUILT FROM THE UPGRADE LIST, never written out by hand, so adding a fourth upgrade
// is a change in one file and nothing here needs to know about it.
const garageEl = $('garage')
function drawGarage() {
  const box = $('upgrades')
  box.textContent = ''
  for (const u of UPGRADES) {
    const lvl = up[u.key] || 0
    const price = priceOf(u, lvl)
    const row = document.createElement('div'); row.className = 'up'
    const left = document.createElement('div')
    const n = document.createElement('div'); n.className = 'n'
    // pips rather than "level 2 of 3" - you can read how far along you are without reading a number
    n.textContent = u.name + '  ' + '\u25a0'.repeat(lvl) + '\u25a1'.repeat(MAX_LEVEL - lvl)
    const b = document.createElement('div'); b.className = 'b'; b.textContent = u.blurb
    left.append(n, b)
    const buy = document.createElement('button')
    if (price === null) { buy.textContent = 'MAXED'; buy.disabled = true }
    else {
      buy.textContent = '$' + price.toLocaleString('en-US')
      // AFFORDABILITY IS SHOWN, NOT ENFORCED ON CLICK ALONE. A button you can press that then
      // refuses you teaches nothing; one that is visibly out of reach tells you what to go and do.
      buy.disabled = G.money < price
      buy.onclick = () => {
        if (G.money < price) return
        G.money -= price
        up[u.key] = lvl + 1
        applyUpgrades(up, me.body)   // keep the shape you are driving, not a default hatch
        audio.paid(1)
        save()
        drawGarage()
      }
    }
    row.append(left, buy)
    box.append(row)
  }
  // THE LOCK-UP, last, because it is a different kind of purchase - not a level on a bar but a
  // one-off that changes what the save remembers. Shown even once bought, with the car standing
  // in it, so the money had something to show for it.
  {
    const row = document.createElement('div'); row.className = 'up'
    const left = document.createElement('div')
    const n = document.createElement('div'); n.className = 'n'
    const b = document.createElement('div'); b.className = 'b'
    if (lockup) {
      n.textContent = 'LOCK-UP  \u25a0'
      b.textContent = 'keeping your ' + (bodyOf(me.body).name || 'CAR').toLowerCase()
    } else {
      n.textContent = 'LOCK-UP  \u25a1'
      b.textContent = 'keep the car you are driving'
    }
    left.append(n, b)
    const buy = document.createElement('button')
    if (lockup) { buy.textContent = 'OWNED'; buy.disabled = true }
    else {
      buy.textContent = '$' + LOCKUP.cost.toLocaleString('en-US')
      buy.disabled = G.money < LOCKUP.cost
      buy.onclick = () => {
        if (G.money < LOCKUP.cost) return
        G.money -= LOCKUP.cost
        lockup = true
        audio.paid(1)
        save()
        drawGarage()
      }
    }
    row.append(left, buy)
    box.append(row)
  }
  $('wallet').textContent = '$' + G.money.toLocaleString('en-US')
}
function openGarage(on) {
  inGarage = on
  if (on) { mapOpen = false; openMenu(false) }
  garageEl.hidden = !on
  garageEl.classList.toggle('on', on)
  if (on) drawGarage()
}
$('shut').addEventListener('click', () => openGarage(false))

// ------------------------------------------------------------------------------- the pause menu
menuEl = $('menu')
function openMenu(on) {
  if (!menuEl) return                 // before the page is wired up there is nothing to open
  menuOpen = on
  menuEl.hidden = !on
  menuEl.classList.toggle('on', on)
  if (on) {
    $('mSound').textContent = muted ? 'SOUND  OFF' : 'SOUND  ON'
    $('mMusic').textContent = musicOff ? 'MUSIC  OFF' : 'MUSIC  ON'
  }
}
$('mResume').addEventListener('click', () => openMenu(false))
$('mMap').addEventListener('click', () => { openMenu(false); mapOpen = true })
$('mGarage').addEventListener('click', () => { openMenu(false); openGarage(true) })
$('mMusic').addEventListener('click', () => {
  musicOff = !musicOff
  audio.setMusic(!musicOff)
  $('mMusic').textContent = musicOff ? 'MUSIC  OFF' : 'MUSIC  ON'
  save()
})
$('mSound').addEventListener('click', () => {
  muted = !muted
  audio.mute(muted)
  $('mSound').textContent = muted ? 'SOUND  OFF' : 'SOUND  ON'
  const pad = $('mutePad'); if (pad) pad.textContent = muted ? 'MUTED' : 'SOUND'
  save()
})
$('play').addEventListener('pointerdown', e => { e.preventDefault(); begin() })
addEventListener('keydown', e => { if (!playing && ['Space','Enter','KeyW'].includes(e.code)) begin() })

window.__nk = { taps, TC, records, view, scene, cam, T, me, PPM, CAR, traffic, walkers, hud, you, police, foot, G, pushOut, solidCount, audio,
  setHour: h => { pinned = h; hour = h; applySky(h) }, unpin: () => { pinned = null }, getHour: () => hour, skyAt,
  act, inCar: () => inCar, outline: () => outline,
  put: (x, z, a) => { me.x = x; me.z = z; me.a = a ?? me.a; me.v = me.vx = me.vz = 0 },
  drive: (secs, input) => {            // for checks: run the model without a browser frame
    const n = Math.round(secs / STEP)
    for (let i = 0; i < n; i++) stepCar(me, { gas: 0, brake: 0, steer: 0, hand: false, ...input }, STEP)
    return { x: me.x, z: me.z, a: me.a, v: me.v, slip: me.slip }
  } }
