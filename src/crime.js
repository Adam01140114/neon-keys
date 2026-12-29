// ON FOOT, STEALING A CAR, AND BEING CHASED FOR IT.
//
// These are one system, not three, which is why they are one file. The whole loop of a game like
// this is: get out, take something that is not yours, be seen taking it, and deal with what comes.
// Splitting "on foot" from "theft" from "police" would mean three modules each holding a third of
// one idea and each needing the other two to make sense.
//
// THE WANTED LEVEL IS THE WHOLE GAME'S PACING, so it gets the care. Two rules do the work:
//
//   1. You are only wanted for what is SEEN. Stealing a car in an empty street costs nothing;
//      doing it in front of a patrol costs two stars. That is what makes the town's emptiness a
//      resource rather than a mood.
//   2. It cools down only while NO POLICE CAR IS NEAR - within WANTED.seen metres, with nothing
//      claimed about walls (stepWanted says why). Not on a timer: a timer rewards driving in a
//      straight line until a number runs out, which is the least interesting thing a player can
//      do. Get clear of them and it falls; stay close and it does not. This paragraph used to say
//      "break the line of sight", which the code has never done and the comment inside stepWanted
//      has always admitted - prose drifting from the code it sits beside.

import { buildCar, newCar, stepCar, PAINT, CAR, BASE_DRIVE, bumpRadius, separate } from './car.js'
import { mix, pick, solid } from './pixels.js'
import { shadowMat, walkerShadow } from './props.js'
import { TOWN, surfaceAt } from './world.js'

import { buildHero } from './people.js'

const T = window.THREE

// POINTS, NOT STARS. The video is explicit about this: "every crime is worth a certain amount of
// points, and the more points you rack up, the more stars you get" - punching a civilian in front
// of someone is twelve points, "which is just enough for one star". So heat is a running score
// and the star count is read off it, rather than each crime nudging the stars directly. It makes
// a small crime in front of a crowd add up to the same star as one big one, which is the point.
//
// AND A SIXTH STAR, as he says: "just like GTA 6, I added a sixth star. And once you hit six, the
// cops never stop looking for you." Six does not cool down - see stepWanted.
const CRIME = {
  // HIS OWN EXAMPLE, and the number the whole points system is explained with: "punching a random
  // civilian in front of someone is worth 12 points, which is just enough for one star". It
  // waited for there to be fists to throw, and guns.js brought them.
  punch: 12,
  steal: 12,         // taking a car somebody saw you take: one star exactly, by his example
  ram: 10,           // hitting a police car
  kill: 48,          // running a pedestrian down - four stars' worth on its own
}

export const WANTED = {
  max: 6,
  seen: 42,          // how far a police car can see you, in metres
  cool: 7.5,         // seconds out of sight before a star drops
  perStar: [0, 1, 2, 3, 4, 5, 7],   // police cars that come for each level
  // the points at which each star lands. Twelve is one star, by his example.
  stars: [0, 12, 36, 72, 120, 180, 260],
  never: 6,          // at this many stars the heat never cools: they never stop looking
  runDown: 6,        // m/s under which a car nudging a pedestrian is a nudge, not a hit-and-run
}

// how many stars a pile of points is worth
const starsFor = points => {
  let n = 0
  for (let i = 1; i < WANTED.stars.length; i++) if (points >= WANTED.stars[i]) n = i
  return n
}


const POLICE_PAINT = '#20264a'

// WHAT THE POLICE DRIVE, and it is theirs - built from the tuning the game shipped with, never
// from the player's. They used to share the player's numbers outright, so buying an engine at the
// garage handed the same engine to everyone chasing you and the upgrade bought nothing.
//
// AND IT ESCALATES IN KIND, NOT ONLY IN NUMBER. More of the same car is a crowd, not a threat:
// five cruisers you can already outrun are five cars you outrun. From three stars up they send
// INTERCEPTORS, which are genuinely quicker than a stock car and stick better - so the moment the
// chase turns from "annoying" into "get off this street" is a thing you can feel rather than a
// number at the top of the screen.
const CRUISER = { ...BASE_DRIVE, power: BASE_DRIVE.power * 1.02, topSpeed: BASE_DRIVE.topSpeed * 1.02 }
const INTERCEPTOR = {
  ...BASE_DRIVE,
  power: BASE_DRIVE.power * 1.22,
  topSpeed: BASE_DRIVE.topSpeed * 1.16,
  grip: BASE_DRIVE.grip * 1.14,
  turn: BASE_DRIVE.turn * 1.08,
}
// which rank turns up at each star level: cruisers until it is serious
export const UNIT_AT = [0, 0, 0, 1, 1, 1, 1]   // and the sixth star, which never cools

function buildPolice() {
  const g = buildCar(POLICE_PAINT)
  // the white door panel and the light bar - two boxes, and they are the entire difference between
  // "a dark car" and "the police" at this resolution
  const door = new T.Mesh(new T.BoxGeometry(CAR.wide + .04, .5, 1.9),
    solid(T, { color: '#e9ecf2' }))
  door.position.set(0, .5, -.1)
  const bar = new T.Mesh(new T.BoxGeometry(1.25, .22, .42),
    new T.MeshBasicMaterial({ color: '#ff3b4e' }))
  bar.position.set(0, 1.28, -.2)
  g.add(door, bar)
  g.userData.bar = bar
  return g
}

// AS MANY CARS AS THE RULES EVER ASK FOR. The default was a flat 6 and WANTED.perStar asks for
// 7 at the sixth star - so the worst the game has could never actually arrive, and the sixth
// star quietly delivered the same five-star chase. A pool that cannot meet the table above it is
// a table that lies.
export const POLICE_POOL = Math.max(...WANTED.perStar)

export function makePolice(scene, n = POLICE_POOL) {
  const out = []
  for (let i = 0; i < n; i++) {
    const g = buildPolice()
    g.visible = false
    scene.add(g)
    out.push({ ...newCar(0, 0, 0, POLICE_PAINT), g, live: false, id: i })
  }
  return out
}

// A WALKER YOU CONTROL. Deliberately the same shape as the pedestrians in life.js - the player on
// foot should not be a different kind of thing from everyone else on the pavement.
export function buildPlayerWalker() {
  // JASON IS A BLANK BODY TOO. He was three boxes - a blob with a head - while every NPC around
  // him had a drawn face, shaded clothes and an outline. The video builds every character from
  // his sprite, so the player uses the same painter as the crowd and improves with it.
  const g = buildHero()
  const sh = walkerShadow()   // see props.js: the sun used to be written out here
  g.add(sh)
  return g
}

const FOOT = { speed: 4.2, turn: 7 }
let wallFn = null
export const setFootWalls = fn => { wallFn = fn }

export function stepFoot(p, input, dt) {
  const want = Math.hypot(input.steer, input.gas - input.brake)
  if (want > .01) {
    // walk the way you press, turning toward it rather than snapping, so a change of direction
    // reads as a person rather than as a cursor jumping
    const a = Math.atan2(input.steer, input.gas - input.brake)
    let d = a - p.a
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    p.a += d * Math.min(1, FOOT.turn * dt)
    p.v += (FOOT.speed - p.v) * Math.min(1, dt * 8)
  } else p.v *= Math.max(0, 1 - dt * 12)
  p.x += Math.sin(p.a) * p.v * dt
  p.z += Math.cos(p.a) * p.v * dt
  // a person is pushed out of a wall too, with a smaller radius and no bounce - walking into a
  // building should stop you, not throw you across the pavement
  if (wallFn) {
    const push = wallFn(p.x, p.z, .45)
    if (push) { p.x += push[0]; p.z += push[1]; p.v *= .3 }
  }
  return p
}

// WHAT IS NEAREST, AND CLOSE ENOUGH TO GET INTO. Takes everything in one list so the player cannot
// be standing between a parked car and a police car and have the game pick the one behind them.
// HOW FAR A DOOR OPENS. Named because two things depend on it and they have to stay in order:
// this, and the distance a car pushes you when you are standing in it. Push further than you can
// reach and every car in the town becomes unenterable. The check that holds that pair had the
// 3.6 written into it as well - a third copy, in the one place that exists to catch copies.
// HOW FAR FROM A CAR ITS DOOR STILL OPENS. This was a flat 3.6 for everything, while the shove
// that pushes a person clear of a car scales with the car's LENGTH - so the longer the vehicle,
// the less room there was between where you are put and where you can reach. A hatchback left
// two metres of slack; adding a 7.4 m box truck left 0.28 m, and a person shoved out of one
// could not get back in.
//
// The gap is what is constant, not the reach. A hatchback's bump radius is 1.60, so DOOR_GAP of
// 2.0 reproduces the old 3.6 exactly and every longer body gets the same two metres of slack.
export const DOOR_GAP = 2.0
export const doorReach = key => bumpRadius(key) + DOOR_GAP

// WHO SAW YOU TAKE IT. The cost of a theft is in the witnesses, not the car, and this rule lived
// inside main.js's act() where nothing could reach it - a mutation that deleted the pedestrian
// half entirely left the whole suite green. You could lift a car in front of a crowd and walk.
//
// A police car sees you from WANTED.seen; a pedestrian from half that, because a person on a
// pavement noticing a theft across four lanes is not the same as a patrol car watching it.
export function witnessed(x, z, police, walkers, seen = WANTED.seen) {
  if (police.some(p => p.live && Math.hypot(p.x - x, p.z - z) < seen)) return true
  return walkers.some(w => w.live && Math.hypot(w.x - x, w.z - z) < seen * .5)
}

export function carNear(x, z, lists, reach = null) {
  let best = null, bd = Infinity
  for (const list of lists) for (const c of list) {
    if (c.taken || c.live === false) continue
    // each car's own reach, so a box truck's door opens as far from it as a hatchback's does
    const r = reach ?? doorReach(c.body)
    const d = Math.hypot(c.x - x, c.z - z)
    if (d < r && d < bd) { bd = d; best = c }
  }
  return best
}

// ------------------------------------------------------------------------------- the wanted level
// COMMIT A CRIME, BY NAME. Points go on the running score and the stars follow from it, which is
// the video's rule: twelve points is one star, and punching a civilian in front of someone is
// worth exactly twelve. Crimes nobody sees cost nothing, the same as taking a car nobody saw.
export function commitCrime(g, kind, seen = true) {
  const worth = CRIME[kind]
  if (!worth || !seen) return 0
  g.heat = (g.heat || 0) + worth
  const now = starsFor(g.heat)
  if (now > (g.wanted || 0)) g.wanted = now
  return worth
}

export function stepWanted(g, dt) {
  // can anything see you? a police car within sight, with nothing claimed about walls - at this
  // scale a line-of-sight test through the buildings would be invisible to the player and would
  // cost a ray per car per frame
  let watched = false
  for (const p of g.police) {
    if (!p.live) continue
    if (Math.hypot(p.x - g.player.x, p.z - g.player.z) < WANTED.seen) { watched = true; break }
  }
  g.watched = watched
  // THE STARS ARE READ OFF THE POINTS. g.heat is the running score every crime adds to; the star
  // count is whatever that score is worth. Keeping both means an old call that nudges g.wanted
  // directly still works, so this did not have to land in one piece.
  if (g.heat === undefined) g.heat = 0
  const fromPoints = starsFor(g.heat)
  if (fromPoints > g.wanted) g.wanted = fromPoints
  // WHERE THEY ARE LOOKING. The first version spawned replacements 95 m from the PLAYER, which
  // means they re-find you the instant they arrive and the level can never cool - measured: three
  // stars, twenty-six seconds with nothing alive to see me, and still three stars. Escaping was
  // impossible, not hard.
  //
  // They search the place you were LAST SEEN instead. Stay near it and they swarm; drive away from
  // it and they are hunting an empty street. That is the difference between a chase you can lose
  // and a chase you can only outlive.
  if (watched || (g.wanted > 0 && !g.seenAt)) g.seenAt = { x: g.player.x, z: g.player.z }
  if (g.wanted === 0) g.seenAt = null

  // THE PAYOUT IS FOR GETTING AWAY, not for the crime. Taking a car pays nothing; losing the
  // police who came for it pays, and pays by the SQUARE of how hot it got - so four stars is not
  // four times two stars, it is four times, and the decision to keep pushing instead of ducking
  // into a side street is the whole game. Money you are given for an action you already wanted to
  // take is not a reward, it is a receipt.
  g.peak = Math.max(g.peak || 0, g.wanted)
  if (g.wanted > 0 && g.heatSince == null) g.heatSince = g.t
  if (g.wanted <= 0 && g.peak === 0) g.heatSince = null

  // AT SIX, THEY NEVER STOP. His words: "once you hit six, the cops never stop looking for you.
  // Dead or alive, they're going to get you. It's only a matter of time." So the cooling clock
  // does not run at all up there - there is no waiting it out, only being taken.
  if (g.wanted >= WANTED.never) g.cool = 0
  else if (g.wanted > 0 && !watched) {
    g.cool += dt
    if (g.cool >= WANTED.cool) {
      // COOLING TAKES THE POINTS DOWN, NOT JUST THE STARS, and that was a real bug for most of
      // a day. The stars are READ OFF the heat every frame - `if (fromPoints > g.wanted)` - so
      // dropping g.wanted while g.heat stayed at 400 put the star straight back on the next
      // frame. Cooling did nothing at all for anybody who had banked any points, which is
      // everybody who had done anything. Escaping was impossible and the game never said so.
      //
      // The mutation that deletes the six-star guard SURVIVED a full sweep because of this: with
      // cooling already dead, removing the thing that stops cooling changed nothing. A broken
      // mechanism hides the check for the rule built on top of it.
      g.cool = 0
      const dropTo = Math.max(0, starsFor(g.heat) - 1)
      g.heat = WANTED.stars[dropTo]
      g.wanted = dropTo
      if (g.wanted === 0) {
        const paid = 150 * g.peak * g.peak
        g.money += paid
        // HOW LONG YOU LASTED, handed back so main.js can keep the record. Measured from the
        // moment the first star landed, not from the first police car - the clock a player feels
        // starts when the game says they are wanted.
        const lasted = g.heatSince != null ? g.t - g.heatSince : 0
        g.escaped = { paid, lasted }
        g.say = { text: 'ESCAPED  +$' + paid.toLocaleString('en-US'), until: g.t + 3.2 }
        g.peak = 0; g.heatSince = null
      }
    }
  } else g.cool = 0

  // bring out as many cars as the level calls for, retire the rest
  const want = WANTED.perStar[g.wanted] || 0
  let live = g.police.filter(p => p.live).length
  for (const p of g.police) {
    if (live < want && !p.live) {
      // born on a road behind you, far enough that they arrive rather than appear
      //
      // AND NOT IN THE SEA. The traffic and the pedestrians were taught this two commits ago and
      // the police were not, because the fix went into life.js and the police live here. Spawned
      // ninety-five metres out in a random direction from anywhere near a shore, a good share of
      // them arrived on open water - I found it by stealing one and discovering I was afloat.
      // Several directions are tried and the car waits a frame if they are all wet, which costs
      // nothing and cannot loop.
      const n = mix(Math.floor(g.t * 3), p.id, 55)
      let ang = ((n % 628) / 100)
      const c = g.seenAt || g.player
      let px = c.x + Math.sin(ang) * 95, pz = c.z + Math.cos(ang) * 95
      let tries = 0
      while (surfaceAt(px, pz) === 'water' && tries++ < 7) {
        ang = (ang + 0.9) % 6.283
        px = c.x + Math.sin(ang) * 95; pz = c.z + Math.cos(ang) * 95
      }
      if (surfaceAt(px, pz) === 'water') continue      // all dry ground is out of reach this frame
      p.x = px; p.z = pz
      p.a = ang + Math.PI; p.v = 10; p.vx = p.vz = 0
      p.live = true; p.g.visible = true; live++
    } else if (live > want && p.live) {
      p.live = false; p.g.visible = false; live--
    } else if (p.live && Math.hypot(p.x - g.player.x, p.z - g.player.z) > 240) {
      // one that has lost you completely gives up rather than trailing across the island for ever
      p.live = false; p.g.visible = false; live--
    }
  }
}

// POLICE DRIVING. They use the same handling model the player does - the same stepCar, the same
// grip and the same slide - so a pursuit is a fair fight and a corner they take badly is a corner
// they genuinely took badly. Giving the police their own physics is how chases stop being fun.
export function stepPolice(g, dt, t) {
  // the rank follows the CURRENT star level, so a chase that escalates while it is happening
  // escalates the cars already on the road rather than only the next ones to arrive
  const tune = UNIT_AT[Math.max(0, Math.min(WANTED.max, Math.round(g.wanted || 0)))] ? INTERCEPTOR : CRUISER
  for (const p of g.police) {
    if (!p.live) continue
    p.tune = tune
    // they drive at YOU while they can see you, and at the place you were last seen when they
    // cannot - which is what makes doubling back behind them work
    const near = Math.hypot(g.player.x - p.x, g.player.z - p.z) < WANTED.seen
    const aim = near ? g.player : (g.seenAt || g.player)
    const dx = aim.x - p.x, dz = aim.z - p.z
    const dist = Math.hypot(dx, dz)
    const want = Math.atan2(dx, dz)
    let turn = want - p.a
    while (turn > Math.PI) turn -= Math.PI * 2
    while (turn < -Math.PI) turn += Math.PI * 2

    // steer toward you, hard; throttle off when very close so they do not simply drive through
    const steer = Math.max(-1, Math.min(1, turn * 1.8))
    const gas = dist > 9 ? 1 : 0
    const brake = dist < 6 ? .6 : 0
    const wasX = p.x, wasZ = p.z
    stepCar(p, { gas, brake, steer, hand: Math.abs(turn) > 1.4 && p.v > 14 }, dt, p.tune || CRUISER)
    // AND THEY DO NOT DRIVE INTO THE SEA. They are BORN on dry land - there is a loop above that
    // works hard at it - and nothing stopped them driving off the island once they were chasing.
    // A police car that follows you along the shore ends up afloat and stays there, still
    // chasing, for the rest of the pursuit. The live watchdog caught it: 332 frames of 753 with
    // a police car in the water, in a chase that went out to the island's edge.
    //
    // Traffic has had sea recycling since the day a car was first seen afloat; the police were
    // written separately and never got it. They are held at the waterline instead of recycled,
    // because a pursuer that vanishes mid-chase is a stranger thing than one that stops at the
    // beach - and the player can still lose them by crossing water they cannot follow over.
    if (surfaceAt(p.x, p.z) === 'water') {
      p.x = wasX; p.z = wasZ
      p.v *= .35
    }

    p.g.position.set(p.x, 0, p.z)
    p.g.rotation.y = p.a
    // the light bar, flashing - the one animated thing on the car, and the thing that tells you
    // they have seen you from the corner of a frame
    const bar = p.g.userData.bar
    if (bar) bar.material.color.setHex((t * 6 | 0) % 2 ? 0xff3b4e : 0x3b6bff)
  }

  // AND OUT OF EACH OTHER, AFTER THEY HAVE ALL MOVED. Every unit steers at the same point - the
  // player - so without this they converge and stack: measured over fifteen seconds of a four
  // star chase, 1,183 moments with two cruisers inside each other, the worst pair exactly 0.00 m
  // apart, which on screen is one car where there should be a roadblock.
  //
  // Two passes, because parting from one car can push you into a third - doing it inside the
  // movement loop above left 45 of those. Two is enough at six cars and costs 30 distance tests.
  for (let pass = 0; pass < 2; pass++)
    for (const a of g.police) {
      if (!a.live) continue
      for (const b of g.police) {
        if (b === a || !b.live) continue
        // the FULL touching distance, not half of it - separate() moves `a` out to the gap it is
        // given, so asking for half the gap parks them half inside each other, which is exactly
        // what the first draft of this did: 463 overlaps and a closest pair of 1.60 m.
        separate(a, b, bumpRadius(a.body) + bumpRadius(b.body))
      }
    }
  for (const p of g.police) if (p.live) p.g.position.set(p.x, 0, p.z)
}

// ------------------------------------------------------------------------------- getting caught
//
// A GAME WITH NO FAIL STATE IS A TOY. Until now the worst outcome of a five-star chase was that it
// eventually stopped being interesting, which makes every risk free and therefore meaningless -
// the payout for escaping only means something if not escaping costs.
//
// BUSTED IS A GRIP, NOT A TOUCH. A police car has to be close AND you have to be slow, for long
// enough to count - so being clipped at 70 mph is a crash and being boxed in at a standstill is an
// arrest. Those are different events and a radius check alone cannot tell them apart.
export const BUST = { reach: 7.5, slow: 5.5, hold: 1.5 }

// ON FOOT COUNTS, and leaving it out was a hole you could drive a chase through. The check used
// to begin `if (!g.inCar) return null`, so stepping out of the car at five stars made you
// untouchable: measured by parking four police cars three metres away and standing still among
// them for ten seconds, which cost nothing at all. Every chase in the game had a free exit.
//
// A person on foot is always under the slow threshold, so near a police car is caught - which is
// right, because you cannot outrun a car on open ground. What you CAN do is put a building
// between you and them, and that is now the escape rather than the ignition key.
export function stepBust(g, dt) {
  if (g.wanted <= 0) { g.pinned = 0; return null }
  let grabbed = false
  for (const p of g.police) {
    if (!p.live) continue
    if (Math.hypot(p.x - g.player.x, p.z - g.player.z) < BUST.reach
        && Math.abs(g.player.v || 0) < BUST.slow) { grabbed = true; break }
  }
  g.pinned = grabbed ? (g.pinned || 0) + dt : 0
  if (g.pinned < BUST.hold) return null
  g.pinned = 0
  // HALF, NOT ALL. Losing everything to one mistake is the kind of punishment that makes a player
  // stop taking the risks the game is made of; losing half of it stings and leaves a reason to
  // drive out again.
  const fine = Math.floor(g.money / 2)
  g.money -= fine
  g.wanted = 0; g.peak = 0; g.seenAt = null
  for (const p of g.police) { p.live = false; p.g.visible = false }
  return fine
}
