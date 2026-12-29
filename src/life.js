// TRAFFIC AND PEOPLE.
//
// A town with nothing moving in it is a model of a town. This is the step that fixes that, and the
// whole design is shaped by one constraint: the camera sees about 85 by 48 metres, and everything
// outside that is invisible. So nothing is simulated that cannot be seen. Cars and pedestrians are
// born just outside the frame, live while they are near, and are quietly recycled once they fall
// behind - a POOL of a fixed size, never a growing list. That keeps the cost flat however long you
// drive, and it is the difference between a town that is alive and a town that slowly fills up.
//
// They drive the grid rather than a path network, because the grid IS the network: world.js can
// answer "is this a road" for any point as a pure function, so a car only ever needs to know which
// way it is going and where the next junction is.

import { TOWN, highwayZ, surfaceAt, onRoad, nearRoadX, nearRoadZ, blockX, blockZ } from './world.js'
import { buildCar, PAINT, CAR, bumpRadius, BODIES, bodyByWeight, rarestBody, separate, paintsFor } from './car.js'
import { mix, pick, solid } from './pixels.js'
import { buildPerson } from './people.js'
import { shadowMat, walkerShadow } from './props.js'
import { WIDTH, HEIGHT, PPM, PITCH } from './view.js'

const T = window.THREE

// HOW FAR AWAY A THING HAS TO BE BORN TO BE BORN UNSEEN.
//
// Robert: "things spawn in and out of nowhere". Measured over 600 frames of driving: pedestrians
// appearing ELEVEN AND SIXTEEN METRES from the car, a quarter of the way up the screen.
//
// The ring radii below were never the problem - a walker is sampled at 70 m and a car at 120.
// What neither checked is where the thing ENDS UP. A walker is placed on the pavement of the
// BLOCK its sample point fell in, which is up to most of a block away; a car is snapped to the
// nearest lane, which the comment in spawnCar already notes can be 34 m. Both files re-checked
// the final position for water and for road, and neither re-checked it for DISTANCE.
//
// The radius is worked out from the frame rather than typed: the camera looks at a point up to
// LEAD metres ahead of the player, and the frame reaches half its diagonal from there. Anything
// born inside that is born in shot.
const LEAD = 33 * .45
const FRAME_REACH = Math.hypot(WIDTH / PPM / 2, (HEIGHT / PPM / 2) / Math.sin(PITCH))
export const BORN_CLEAR = Math.ceil(LEAD + FRAME_REACH + 4)

export const TRAFFIC = {
  count: 22,          // cars alive at once
  near: 120,          // born within this of the player
  far: 165,           // recycled past it - comfortably outside the 85 m frame either way
  speed: [7, 13],     // m/s: a town speed, not a chase speed
  gap: 12,            // how close a car will get to the one ahead before lifting off
  stop: 6,            // and where it stops rather than creeping the last few metres in
}
// `rarest` is the traffic slot always given the rarest body; see makeTraffic
// how a pedestrian crosses: `span` is how far over the far pavement is, `chance` how often
// they take it rather than turning the corner, `give` how far they may stray before the
// crossing is abandoned and they go back to walking a ring
export const CROSS = { span: 13, chance: 11, give: 26 }

export const WALKERS = { count: 26, rarest: 0, near: 70, far: 95, speed: [1.1, 1.9], apart: .9 }

// The grid lines a car can drive along. Asking for the nearest one is how a car finds its lane and
// how it knows where the next junction is.
// THE SAME LINES THE ROADS ARE DRAWN ON, asked of world.js rather than worked out again here.
// These used to round to multiples of the pitch, which on the x axis is half a pitch away from
// where the tarmac is, so every north-south car drove down the middle of a block.
const nearestX = nearRoadX
const nearestZ = nearRoadZ
const LANE = TOWN.lane / 2
// how far a person ends up from the middle of a car that has run into them
// how far a person ends up from the middle of a car that has run into them - from that car's own
// radius, because a van should not shove you the same distance a hatchback does. Two radii were
// made per-body last commit and these two were left on the old single constant, which is the same
// "fixed two of the three places" mistake this file has already recorded twice.
const shoveFor = c => bumpRadius(c.body) + .4
// THE SAME WALLS THE PLAYER AND THE CARS GET. Pedestrians were the only moving thing in the game
// with no building collision at all: measured live, one in five of them was standing INSIDE a
// building, some of them twelve metres deep, where they are simply invisible.
//
// They are meant to walk the block's pavement ring and the ring does not overlap the buildings -
// a building's outer face is a metre inside the block edge and the ring is 1.3 m outside it. The
// ones that end up in a wall have got onto the ring of the WRONG block, which the rounding can do
// at a corner. Rather than chase that, they get pushed out of whatever they are in, which is what
// everything else in the town already does and is robust to however they got there.
let wallFn = null
export const setWalkerWalls = fn => { wallFn = fn }

// WHICH SIDE OF THE ROAD. Right-hand traffic: travelling in +x you keep to the +z side of the
// centre line, travelling -x to the -z side, and the same rotated for the north-south streets.
// Without this every car drives down the middle and two going opposite ways occupy one lane.
// EXPORTED so a check can ask. Flipping one direction's side - eastbound cars put on the
// northern half of the road with the westbound ones - survived the whole suite: opposing traffic
// sharing a lane and driving into each other head on, and nothing could see it. The existing
// check caught LANE being zeroed, which puts EVERY car on the centre line, and that is a
// different fault from two directions agreeing on the same side.
export function laneOffset(dir) {
  if (dir === 0) return [0,  LANE]       // east
  if (dir === 2) return [0, -LANE]       // west
  if (dir === 1) return [-LANE, 0]       // south
  return [LANE, 0]                       // north
}
const DIRV = [[1, 0], [0, 1], [-1, 0], [0, -1]]
const DIRA = [Math.PI / 2, Math.PI, -Math.PI / 2, 0]

export function makeTraffic(scene) {
  const cars = []
  for (let i = 0; i < TRAFFIC.count; i++) {
    // the shape is spread by a different stride from the colour, so the pool does not pair one
    // colour to one shape for ever - a red van and a red hatch both exist
    // weighted, so the nice ones are rare - the stride this replaced made a sports car exactly
    // as common as a hatchback, which is the one thing the video says it should not be.
    //
    // THE LAST SLOT IS THE RAREST BODY, ALWAYS. The pool is built once at startup and a car's
    // shape never changes after that, so a weight of one in twenty-nine over twenty-two slots
    // means about half of all sessions contain no exotic at all - not rare, absent. Rare has to
    // mean hard to find, or the thing is not in the game. One guaranteed slot leaves it the
    // rarest car on the island by a wide margin, and leaves it findable.
    const body = i === WALKERS.rarest ? rarestBody() : bodyByWeight(mix(i, 17, 5))
    // SPRAYED FROM ITS OWN MODEL'S PALETTE - "the script also randomizes the color of each car
    // out of a set palette for that model". Walking one global list by index meant a purple van
    // and a beige sports car turned up as readily as a red hatchback.
    const coats = paintsFor(body.key)
    const coat = coats[mix(i, 29, 11) % coats.length]
    const g = buildCar(coat, body)
    g.visible = false
    scene.add(g)
    // the colour is kept on the car, not just on its mesh, so a job can ask for one
    cars.push({ g, x: 0, z: 0, dir: 0, v: 0, want: 0, live: false, id: i, paint: coat, body: body.key })
  }
  return cars
}

export function makeWalkers(scene) {
  // EVERY PERSON IS A BLANK BODY PLUS ONE LINE OF CONFIGURATION, which is the video's whole
  // arrangement for its townspeople. This used to build one shape in one of six shirt colours,
  // so the island was twenty-six copies of the same man in different tops - no women, nobody
  // bigger than anybody else, no hats, no hair, no sunglasses. See people.js.
  const out = []
  for (let i = 0; i < WALKERS.count; i++) {
    const n = mix(i, 3, 9)
    const g = buildPerson(n)
    // the same flat cast shadow every prop gets, so a person is lit like the palm beside them,
    // and it fades with the palm's at dusk rather than hanging about on an unlit pavement
    g.add(walkerShadow())   // see props.js: the sun used to be written out here
    g.visible = false
    scene.add(g)
    out.push({ g, x: 0, z: 0, a: 0, v: 0, live: false, bob: n % 100, id: i,
               who: g.userData.person })
  }
  return out
}

// Put a car on a road near the player but out of shot, pointing somewhere sensible.
function placeCar(c, px, pz, seed, others) {
  const n = mix(seed, c.id, 41)
  // THE RING HAS TO START JUST OUTSIDE THE FRAME, NOT MILES OUTSIDE IT. The first version was
  // 0.72 to 0.99 of `near` - 86 to 119 m - and the frame is 85 by 48, so a car was always born
  // four frame-widths away and usually recycled before it ever drove into shot. Measured: ZERO
  // traffic within 50 m of the player after two and a half seconds of a full pool. The frame's
  // half-diagonal is about 48 m, so 0.46 is the closest a car can appear without popping into
  // view, and that is where the ring now starts.
  // THE RING STARTS WHERE THE FRAME ENDS, worked out rather than tuned. It used to be a
  // fraction of `near` chosen against a frame that was 85 m across; the frame is 60 now, and the
  // camera leads the car, so the honest figure is BORN_CLEAR and the fraction was a guess at it.
  const ring = BORN_CLEAR + (n % 100) / 100 * (TRAFFIC.near - BORN_CLEAR)
  // NOT INTO THE SEA. The road grid is a pure function with no idea where the island ends, so
  // nearestX/nearestZ answer just as confidently 200 m out over the water - and near a shore the
  // spawn ring puts a good fraction of the pool there. It is not subtle once you look north from
  // the top of the island: cars and pedestrians standing on the sea, with their shadows under
  // them. surfaceAt already knows where the water is; the spawner simply never asked it.
  //
  // Several angles are tried and the car is left dead if they all land wet - it costs one frame
  // and it cannot loop, which a while-until-dry could.
  let ang = ((n >>> 7) % 628) / 100
  let x = px + Math.sin(ang) * ring, z = pz + Math.cos(ang) * ring
  for (let tries = 0; tries < 6 && surfaceAt(x, z) === 'water'; tries++) {
    ang = (ang + 1.05) % 6.283
    x = px + Math.sin(ang) * ring; z = pz + Math.cos(ang) * ring
  }
  if (surfaceAt(x, z) === 'water') return
  // snap onto the nearer of the two grid lines through that point
  const gx = nearestX(x), gz = nearestZ(z)
  const alongX = Math.abs(z - gz) > Math.abs(x - gx)
  c.dir = alongX ? ((n >>> 3) & 1 ? 0 : 2) : ((n >>> 3) & 1 ? 1 : 3)
  const [ox, oz] = laneOffset(c.dir)
  if (alongX) { c.z = gz + oz; c.x = x }
  else { c.x = gx + ox; c.z = z }
  // AND CHECK THE LANE, NOT JUST THE SAMPLE POINT. The snap moves the car onto the nearest grid
  // line, which is up to half a block - 34 m - from where the ring sampled, and near a shore that
  // is the difference between the last street and the water. Checking before the snap and not
  // after left 173 of 14,516 placements standing in the sea; this is the other 1.2%.
  if (surfaceAt(c.x, c.z) === 'water') return
  // AND NOT IN SHOT, for the same reason the walkers are checked: the snap above moves the car
  // up to half a block from where the ring sampled, and half a block is inside the frame.
  if (Math.hypot(c.x - px, c.z - pz) < BORN_CLEAR) return
  // AND NOT ON TOP OF SOMEBODY ELSE. The ring and the lane snap can land a new car exactly where
  // a live one is, and the following logic only ever looks AHEAD, so the pair sit inside each
  // other until one is recycled. Leaving the car dead costs one frame, like the water case above.
  if (others && others.some(o => o !== c && o.live
      && Math.hypot(o.x - c.x, o.z - c.z) < TRAFFIC.stop)) return
  c.v = c.want = TRAFFIC.speed[0] + ((n >>> 11) % 100) / 100 * (TRAFFIC.speed[1] - TRAFFIC.speed[0])
  c.live = true
  c.g.visible = true
}

// A TURN IS AN ARC, NOT A SNAP. The video: "the intersections had curved lines for every possible
// turn the drivers could make. So, a car pretty much just follows its line until it makes a
// random turn."
//
// Ours changed `dir` from north to east in one frame and teleported the car into the new lane.
// At five pixels per metre you see it: a car is pointing one way and the next frame it is
// pointing another, a lane over. A quarter-circle costs a few lines and is the difference
// between traffic that drives and traffic that jumps.
// A RIGHT TURN IS TIGHT AND A LEFT TURN IS WIDE, which is not a flourish - it is forced by the
// lanes. Turning right you cross from the near lane straight into the near lane, a quarter circle
// of one lane's width. Turning left you have to reach the far lane on the far side, which is
// three times as far. One radius for both put cars in the grass on every left turn.
const TURN = { right: LANE, left: LANE * 2, speed: 7.5 }
// how hard a car pulls back to the middle of its lane, per second
const LANE_PULL = 1.4
export const turnRadius = sign => sign > 0 ? TURN.right : TURN.left

// set a car onto the arc that takes it from where it is, heading `from`, to the lane heading
// `to`. The centre of the circle is off the car's side, at the corner it is going round.
// WHERE THE ARC ACTUALLY GOES, as points, without committing the car to it. A turn's endpoint
// can be perfectly good road while the curve between bulges out over the grass - which is what
// happened: a car at the island's western edge sat mid-arc on grass while both of its lane
// positions were fine. Checking only the ends of a curve says nothing about its middle.
export function turnPath(c, to, steps = 5) {
  const saved = c.turn
  const tn = planTurn(c, to)
  c.turn = saved
  const out = []
  for (let i = 0; i <= steps; i++) {
    const a = tn.a0 + tn.sign * (Math.PI / 2) * (i / steps)
    out.push({ x: tn.cx + Math.sin(a) * tn.r, z: tn.cz + Math.cos(a) * tn.r })
  }
  return out
}

// the arc a car WOULD take, worked out but not taken
function planTurn(c, to) {
  const [fx, fz] = DIRV[c.dir]
  const [tx, tz] = DIRV[to]
  // WHICH WAY IT BENDS, from the cross product of the two headings: +1 bends right, -1 left.
  const sign = fx * tz - fz * tx > 0 ? -1 : 1
  // AND THE CENTRE GOES ON THAT SIDE. It was on the other one - (-fz, fx) rather than (fz, -fx) -
  // so a car turning right swung round a point to its LEFT: it left the road, came back on the
  // wrong side, and the "stays on the road" check found four cars in the grass. The heading
  // along the arc was right all along, which is what made it look almost plausible.
  const r = turnRadius(sign)
  const cx = c.x + (fz * sign) * r
  const cz = c.z + (-fx * sign) * r
  // LOCK THE LANE IT IS AIMING FOR, NOW, while the car is still standing in the junction it is
  // turning out of. The snap at the end of the arc used nearestX of wherever the car had got to,
  // and a wide left turn carries it most of the way to the NEXT street - so it would snap to
  // that one and arrive in the grass beside it. Two or three cars a run ended up off the road,
  // at every radius I tried, because the radius was never the problem.
  const [ox2, oz2] = laneOffset(to)
  return { to, cx, cz, sign, r, swept: 0, a0: Math.atan2(c.x - cx, c.z - cz),
           lockX: nearestX(c.x) + ox2, lockZ: nearestZ(c.z) + oz2 }
}

export function beginTurn(c, to) {
  c.turn = planTurn(c, to)
  return c.turn
}

// walk the arc. Returns true while still turning, false when it has arrived and `dir` is set.
export function stepTurn(c, dt) {
  const tn = c.turn
  if (!tn) return false
  const step = (TURN.speed * dt) / tn.r           // radians of arc covered this frame
  tn.swept = Math.min(Math.PI / 2, tn.swept + step)
  const a = tn.a0 + tn.sign * tn.swept
  c.x = tn.cx + Math.sin(a) * tn.r
  c.z = tn.cz + Math.cos(a) * tn.r
  // the car points along the arc, which is the heading a quarter-turn round from the radius
  c.a = a + tn.sign * Math.PI / 2
  if (tn.swept < Math.PI / 2) return true
  c.dir = tn.to
  c.lockX = tn.lockX; c.lockZ = tn.lockZ
  c.turn = null
  return false
}

export function stepTraffic(cars, player, dt, t) {
  const px = player.x, pz = player.z
  for (const c of cars) {
    if (!c.live) { placeCar(c, px, pz, Math.floor(t * 7) + c.id, cars); continue }

    // AT A JUNCTION, DECIDE. A car reaches a junction when it crosses the perpendicular grid line;
    // most carry straight on, because a town where every car turns at every corner reads as chaos.
    const [dx, dz] = DIRV[c.dir]
    const ahead = dx ? nearestX(c.x + dx * 6) : nearestZ(c.z + dz * 6)
    const here = dx ? c.x : c.z
    // AND NOT WHILE ALREADY GOING ROUND ONE. A car mid-arc is between lanes and its x and z are
    // being driven by the curve, so letting it decide again restarts the arc from halfway round
    // the last one - it spirals, or cuts the junction diagonally. Nothing caught this because
    // the guard was simply absent, and the turning code it guards was written an hour ago.
    if (!c.turn && Math.abs(ahead - here) < 2.2) {
      const n = mix(Math.round(c.x), Math.round(c.z), c.id)
      if (n % 100 < 34) {
        const want = (c.dir + (n & 1 ? 1 : 3)) % 4
        // AND DO NOT TURN INTO SOMEBODY. The car in front is watched every frame, but a car
        // coming round into a new lane arrives BESIDE whatever is already there, which no amount
        // of looking ahead will catch. Work out where the arc ENDS and look there before setting
        // off round it - once it is committed to the curve there is no backing out.
        const [ox, oz] = laneOffset(want)
        const [wx2, wz2] = DIRV[want]
        const endX = wx2 ? c.x + wx2 * TURN.left : nearestX(c.x) + ox
        const endZ = wz2 ? c.z + wz2 * TURN.left : nearestZ(c.z) + oz
        // `gap`, not `stop`. Once a car commits to an arc it cannot back out or brake - it is
        // on rails for a quarter circle - so the clearance it needs at the far end is the
        // following distance, not the stopping distance. At `stop` three cars a run ended up
        // inside one another, the closest 3.08 m apart.
        //
        // And anything already ON an arc nearby counts too, whatever lane it thinks it is in:
        // a turning car is between lanes, so a lane test cannot see it.
        const taken = cars.some(o => o !== c && o.live
          && ((o.dir === want && Math.hypot(o.x - endX, o.z - endZ) < TRAFFIC.gap)
              || (o.turn && Math.hypot(o.x - c.x, o.z - c.z) < TRAFFIC.gap)))
        // AND ONLY IF THERE IS A STREET THERE. The road grid runs to the edge of the island, so
        // a junction near the shore can offer a turn onto a street that does not exist - the car
        // commits to the arc and comes round onto the grass. Found by asking the one off-road car
        // what it was doing: turning, on grass, at the western edge.
        // the WHOLE curve has to be on tarmac, not just where it ends
        const clear = !taken && turnPath(c, want).every(p => onRoad(p.x, p.z))
        if (clear) beginTurn(c, want)
      }
    }

    // keep off the car in front, and off the player - the cheapest possible traffic, and enough
    // that a queue forms behind a stopped car instead of everyone driving through each other
    let block = 0
    const [fx, fz] = DIRV[c.dir]
    for (const o of cars) {
      if (o === c || !o.live) continue
      const rx = o.x - c.x, rz = o.z - c.z
      const along = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx)
      // A BRAKE THAT ONLY REACHES FULL AT ZERO DISTANCE IS NOT A BRAKE. This was
      // 1 - along / TRAFFIC.gap, which is still 0.89 at one metre - so a car following a slower
      // one crept forward for ever and ended up inside it. Measured over fifteen seconds:
      // 1,272 moments with two cars in the same lane overlapping, the worst 0.34 m apart.
      // Lift-off now starts at `gap` and is fully on at `stop`, far enough back that the car has
      // actually come to rest before it arrives.
      if (along > 0 && along < TRAFFIC.gap && side < 2.4)
        block = Math.max(block, Math.min(1, (TRAFFIC.gap - along) / (TRAFFIC.gap - TRAFFIC.stop)))
    }
    const rx = px - c.x, rz = pz - c.z
    const along = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx)
    if (along > 0 && along < TRAFFIC.gap + 2 && side < 2.6) block = 1

    const target = c.want * (1 - block)
    c.v += (target - c.v) * Math.min(1, dt * 3.2)
    if (c.turn) {
      // the arc owns where the car is and which way it points while it is going round
      stepTurn(c, dt)
      // and when it arrives, drop it exactly into the lane, or it drifts a little further off
      // centre at every corner it takes
      if (!c.turn) {
        // onto the lane that was locked in when the turn began, not whatever is nearest now
        if (DIRV[c.dir][0]) c.z = c.lockZ
        else c.x = c.lockX
      }
    } else {
      c.x += fx * c.v * dt
      c.z += fz * c.v * dt
      c.a = DIRA[c.dir]
      // AND IT TRACKS ITS LANE. A car only ever moves along its heading, so any sideways shove
      // is permanent: the frame loop separates cars that touch (bumpCars), and a car pushed a
      // metre wide of its lane drives on in the grass beside the road for ever. Measured in the
      // live game: 82 off-road sightings in 900 frames, none of them turning, all of them
      // driving dead straight.
      //
      // The checks could not see it because the shove happens in main.js and they only ever
      // called stepTraffic. A real driver drifts back to the middle of the lane, so this one
      // does too - gently, over about a second, which also tidies up after every bump.
      const [ox, oz] = laneOffset(c.dir)
      const pull = Math.min(1, dt * LANE_PULL)
      if (fx) c.z += ((nearestZ(c.z) + oz) - c.z) * pull
      else c.x += ((nearestX(c.x) + ox) - c.x) * pull
    }

    c.g.position.set(c.x, 0, c.z)
    c.g.rotation.y = c.a ?? DIRA[c.dir]

    // AND RECYCLE ANYTHING THAT HAS DRIVEN INTO THE SEA. Not being born in the water was only
    // half of it: the road grid runs off the end of the island, so a car on the last street
    // simply keeps going and drives out onto the water. Found by leaving the game running for
    // two minutes - two of 48 cars and pedestrians were afloat by the end.
    //
    // Recycled rather than turned around, because a car that does a U-turn in the middle of a
    // street is a stranger thing to watch than a car you never saw leave.
    if (surfaceAt(c.x, c.z) === 'water') { c.live = false; c.g.visible = false; continue }
    if (Math.hypot(c.x - px, c.z - pz) > TRAFFIC.far) { c.live = false; c.g.visible = false }
  }
}

// `cars` is every car that can shove somebody: the player's and the traffic. Optional, so the
// checks can call this without building a town.
// A PERSON AND A CAR CANNOT STAND IN THE SAME SQUARE METRE, and this is the player-on-foot half
// of it. main.js used to hand-write the push - its own copy of the arithmetic separate() already
// does, which is exactly the duplication this project keeps paying for. One call now, and a
// function a check can reach, because main.js is not importable.
export function shoveClearOfCars(p, lists) {
  let moved = 0
  for (const list of lists) for (const c of list) {
    if (!c || c.live === false) continue
    moved += separate(p, c, bumpRadius(c.body) + .5)
  }
  return moved
}

export function stepWalkers(ws, player, dt, t, cars) {
  const px = player.x, pz = player.z
  for (const w of ws) {
    if (!w.live) {
      const n = mix(Math.floor(t * 11), w.id, 63)
      const ang = ((n >>> 3) % 628) / 100
      const ring = WALKERS.near * (.7 + (n % 100) / 330)
      // stand them on the pavement ring of whichever block they land nearest
      let a2 = ang
      let x = px + Math.sin(a2) * ring, z = pz + Math.cos(a2) * ring
      // the same sea test the cars get - a pedestrian standing on the water is the more obvious
      // of the two, because they stand still
      for (let tries = 0; tries < 6 && surfaceAt(x, z) === 'water'; tries++) {
        a2 = (a2 + 1.05) % 6.283
        x = px + Math.sin(a2) * ring; z = pz + Math.cos(a2) * ring
      }
      if (surfaceAt(x, z) === 'water') continue
      // the block this point falls in, asked of world.js. Worked out here it was half a pitch off
      // on the x axis, which stood one pedestrian in eight in the middle of the carriageway.
      const bx = blockX(x), bz = blockZ(z)
      const edge = TOWN.block / 2 + TOWN.pave * .5
      const side = (n >>> 9) & 3
      w.x = bx + (side === 2 ? -edge : side === 3 ? edge : ((n >>> 13) % 100 / 100 - .5) * TOWN.block)
      w.z = bz + (side === 0 ? -edge : side === 1 ? edge : ((n >>> 13) % 100 / 100 - .5) * TOWN.block)
      // AND CHECK WHERE THEY ACTUALLY END UP, not where the ring sampled. The sample point only
      // picks which block; the walker is then placed on that block's pavement, which can be half
      // a block away and over the water when the block itself is the last one before the shore.
      if (surfaceAt(w.x, w.z) === 'water') continue
      // AND NOT IN SHOT. The ring sampled 70 m out; the pavement it landed on can be most of a
      // block nearer, which is how a pedestrian appeared eleven metres in front of the car.
      if (Math.hypot(w.x - px, w.z - pz) < BORN_CLEAR) continue
      // AND NOT IN THE CARRIAGEWAY. A block's pavement is worked out from TOWN.block and
      // TOWN.pave, which assumes every road beside it is TOWN.road wide - and the highway is
      // not. The two blocks either side of it have their pavements drawn at z = +-5.7, inside a
      // highway that reaches +-7, so a pedestrian placed there is standing on the tarmac: 49 of
      // 130 of them. Asking onRoad is cheaper than special-casing the highway, and it keeps the
      // one road test as the only road test.
      if (onRoad(w.x, w.z)) continue
      // AND NOT INSIDE A WALL, on the very first frame. Pushing them out once they are walking
      // leaves the frame they appear in, which is 63 pedestrian-frames in 31,000 - invisible to
      // look at and still a lie if a check asks. Born clear instead.
      if (wallFn) { const p0 = wallFn(w.x, w.z, .4); if (p0) { w.x += p0[0]; w.z += p0[1] } }
      if (wallFn && wallFn(w.x, w.z, .4)) continue      // wedged between two: try again next frame
      w.a = (side < 2 ? 0 : Math.PI / 2) + ((n >>> 17) & 1 ? Math.PI : 0)
      w.v = WALKERS.speed[0] + ((n >>> 19) % 100) / 100 * (WALKERS.speed[1] - WALKERS.speed[0])
      w.live = true; w.g.visible = true
      continue
    }
    // GETTING OUT OF THE WAY. A pedestrian who strolls placidly through a police chase is the
    // single thing that most makes a town read as scenery. They break away from a car that is
    // close AND moving, run for a couple of seconds, then go back to the pavement ring - fleeing
    // is a state with an end, or the whole street ends up cowering in a corner permanently.
    const toYou = Math.hypot(player.x - w.x, player.z - w.z)
    if (toYou < 11 && Math.abs(player.v || 0) > 5) {
      w.flee = 2.2
      w.fa = Math.atan2(w.x - player.x, w.z - player.z)
    }
    if (w.flee > 0) {
      w.flee -= dt
      w.x += Math.sin(w.fa) * 5.6 * dt
      w.z += Math.cos(w.fa) * 5.6 * dt
      // THE WALLS USED TO BE APPLIED HERE TOO, and the reason is worth keeping: this branch has
      // its own early `continue`, so the push written for ordinary walking never reached it, and
      // a fleeing pedestrian covers 5.6 m/s in a straight line for two seconds - through a
      // building rather than round it. A car shoving somebody SETS them fleeing, so the shove fed
      // them into the one state that ignored walls. A live watchdog found it: 72 frames with
      // somebody in a wall out of 313.
      //
      // The push is gone from here because the relaxation pass at the end of this function runs
      // after every walker has moved, in whatever branch, and applies the walls there. Measured
      // with this line removed: 0 of 30,853 pedestrian-frames inside a wall, against 5,236 with
      // no wall push anywhere. Two places doing one job is how they drift apart.
      w.g.position.set(w.x, Math.abs(Math.sin(t * 15)) * .14, w.z)
      w.g.rotation.y = w.fa
      // the same for anyone who has walked off the end of the pavement into the sea
      if (surfaceAt(w.x, w.z) === 'water') { w.live = false; w.g.visible = false; continue }
      if (Math.hypot(w.x - px, w.z - pz) > WALKERS.far) { w.live = false; w.g.visible = false }
      continue
    }
    // TURN AT THE CORNER. Without this a walker goes in a straight line for its whole life -
    // up to 34 m at this speed - which walks it off the end of the pavement, across the yard and
    // out into the road. They now follow the block's own pavement ring, which is what a pavement
    // is for. Measured off the block they were born on, so a walker stays on one block.
    // the FOURTH copy of this arithmetic in the project, and the fourth to be half a pitch out
    // on the x axis. The ring they were walking round was not the block's.
    const bx = blockX(w.x), bz = blockZ(w.z)
    const edge = TOWN.block / 2 + TOWN.pave * .5
    const nx = w.x + Math.sin(w.a) * w.v * dt
    const nz = w.z + Math.cos(w.a) * w.v * dt
    // AND THE RING IS NOT THE WHOLE STORY. A block's pavement is sized from TOWN.block and
    // TOWN.pave, which assumes the road beside it is TOWN.road wide - the highway is wider and
    // overlaps the block it runs past, so a walker can be inside its own ring and standing on
    // the carriageway. Asking onRoad for the step it is about to take covers that, and any other
    // road that is ever made a different width, without the walk knowing what a highway is.
    // CROSSING THE ROAD. "Just like the lanes for the cars, there's an invisible map of every
    // sidewalk, crosswalk, and doorway in town."
    //
    // Ours had the sidewalk half and nothing else: a walker turned at every corner and walked its
    // own block's ring for its entire life. Measured over 900 frames, pedestrians stood in the
    // road ZERO times - which sounds like a clean result and means nobody in this town has ever
    // crossed the street. A pavement nobody steps off is a decoration.
    //
    // At a corner, some of them cross instead of turning. They go straight over to the next
    // block's pavement, which is where the zebra is drawn, and while they are on the tarmac they
    // are in the road - correctly, and briefly.
    if (w.cross) {
      w.x = nx; w.z = nz
      w.cross.went += w.v * dt
      // reached the far pavement: done
      if (!onRoad(w.x, w.z) && w.cross.went > CROSS.span * .5) w.cross = null
      // OR WALKED FAR ENOUGH THAT THIS IS NOT A CROSSING ANY MORE. A walker that sets off along
      // a road rather than across it never leaves the tarmac, so the first test never fires and
      // they walk the carriageway until they die. A budget in metres ends it whatever the
      // geometry does.
      //
      // This was written as a second distance test from the starting point, which did nothing
      // at all: `w.x - w.cross?.x ?? 0` parses as `(w.x - undefined) ?? 0`, which is NaN, and
      // NaN is never greater than anything. The mutation that deleted the line survived a sweep
      // because the line had never run.
      else if (w.cross.went > CROSS.give) w.cross = null
    } else if (Math.abs(nx - bx) > edge + .3 || Math.abs(nz - bz) > edge + .3 || onRoad(nx, nz)) {
      const n2 = mix(Math.round(w.x), Math.round(w.z), w.id)
      // the far pavement, straight ahead across the road
      const overX = w.x + Math.sin(w.a) * CROSS.span
      const overZ = w.z + Math.cos(w.a) * CROSS.span
      if (n2 % 100 < CROSS.chance && !onRoad(overX, overZ) && surfaceAt(overX, overZ) !== 'water'
          && !(wallFn && wallFn(overX, overZ, .4))) {
        w.cross = { x: w.x, z: w.z, went: 0 }   // and how far they have come, so it can end
      } else {
        w.a += (n2 & 1 ? 1 : -1) * Math.PI / 2
      }
    } else { w.x = nx; w.z = nz }
    // A CAR AND A PERSON CANNOT STAND IN THE SAME PLACE. The car bumped traffic and it bumped
    // police, and pedestrians were in neither list - so you drove through them, and they through
    // you. Measured by holding a walker inside the player's car: 0.22 m apart, for ever, with no
    // crunch and no damage.
    //
    // A SHOVE, NOT AN INJURY, the same as the player gets on foot. This game does not model being
    // run over and should not start; what it owes you is that a person is not inside your bonnet.
    // Being shoved by something moving also sets them running, which is what the flee state is
    // already for.
    if (cars) for (const c of cars) {
      if (c.live === false) continue
      const dx = w.x - c.x, dz = w.z - c.z
      const d = Math.hypot(dx, dz)
      const shove = shoveFor(c)
      if (d > shove) continue
      // DEAD CENTRE IS THE CASE THAT MOST NEEDS RESOLVING, and the guard against dividing by zero
      // used to abandon it: a person standing exactly on a car's centre has no direction to be
      // pushed in, so the code skipped them and they stayed there. Any direction will do - what
      // matters is that they end up outside the car.
      separate(w, c, shove)
      if (Math.abs(c.v || 0) > 3 && w.flee <= 0) { w.flee = 1.6; w.fa = Math.atan2(dx, dz) }
    }
    w.g.position.set(w.x, 0, w.z)
    w.g.rotation.y = w.a
    // the walk: a small vertical bob. At this scale legs cannot swing readably, but a body that
    // rises and falls half a pixel is unmistakably walking rather than sliding.
    w.g.position.y = Math.abs(Math.sin((t + w.bob) * w.v * 3.4)) * .09
    // THE ORDINARY WALKING PATH NEEDED THIS TOO. I patched the traffic and the fleeing branch and
    // thought that was the lot; the check came back with 473 wet frames and this was the one left
    // out. Three separate places recycle a walker and each needed the same line - which is the
    // argument for having the check rather than for being careful.
    if (surfaceAt(w.x, w.z) === 'water') { w.live = false; w.g.visible = false; continue }
    if (Math.hypot(w.x - px, w.z - pz) > WALKERS.far) { w.live = false; w.g.visible = false }
  }

  // AND OUT OF EACH OTHER, AFTER EVERYBODY HAS MOVED. People used to walk straight through one
  // another - 236 moments in fifteen seconds with two of them inside each other, the worst pair
  // exactly 0.00 m apart. Doing it inside the loop above is not enough, because parting from one
  // person can push you into a third, so it is two passes here, the same as the police.
  //
  // The wall push runs again afterwards, so nobody is shoved into a building by a neighbour.
  for (let pass = 0; pass < 2; pass++)
    for (const w of ws) {
      if (!w.live) continue
      for (const o of ws) {
        if (o === w || !o.live) continue
        separate(w, o, WALKERS.apart)
      }
      if (wallFn) { const push = wallFn(w.x, w.z, .4); if (push) { w.x += push[0]; w.z += push[1] } }
    }
  for (const w of ws) if (w.live) w.g.position.set(w.x, 0, w.z)
}

// PARKED CARS. "So, I made a script to randomly park a couple hundred of them in driveways and
// parking lots all over town. The nicer a car is, the less chance it has of spawning. The script
// also randomizes the color of each car out of a set palette for that model."
//
// This was marked done in the video checklist and was not done at all - I had read the traffic
// pool as covering it. Twenty-two moving cars is not two hundred parked ones, and the difference
// is most of why his streets look full and ours looked like a model of a town.
//
// They never move and never think. They exist to be looked at and to be stolen, which is the
// whole of GTA's relationship with a parked car.
// WHERE A PARKED CAR STANDS: the block's own pavement edge, the same ring the pedestrians walk
// and the same expression they use. Working the kerb out from TOWN.road here was a second road
// test in a project that keeps exactly one, and it was wrong on the first try anyway - an offset
// of 4.05 m from a centre line is INSIDE a road 8.8 m wide, so every candidate was rejected as
// standing in the carriageway and nothing was placed at all.
const PARKED = { count: 170, apart: 7.5 }
// the slab a parked car stands on: a shade wider than a car and a little longer
const DRIVE_PAD = { w: 3.1, d: 6.4 }

export function makeParked(scene) {
  const out = []
  // walk the road grid rather than sprinkling at random: every car ends up alongside a street,
  // pointing along it, which is what a parked car looks like and what a sprinkle never does
  for (let tries = 0; out.length < PARKED.count && tries < PARKED.count * 60; tries++) {
    const n = mix(tries, 991, 17)
    // a road running north-south sits at an X that nearRoadX gives; one running east-west sits
    // at a Z from nearRoadZ. Park beside one or the other.
    // a block, then a side of it, then a point along that side - the pavement ring, exactly as
    // the walkers are placed, so there is one answer in this file for where the kerb is
    const bx = blockX(((n >>> 3) % 4000) / 4000 * TOWN.width - TOWN.width / 2)
    const bz = blockZ(((n >>> 15) % 4000) / 4000 * TOWN.depth - TOWN.depth / 2)
    const edge = TOWN.block / 2 + TOWN.pave * .5
    const northSouth = (n & 1) === 0
    const side = (n >>> 9) & 1 ? 1 : -1
    const along = (((n >>> 21) % 1000) / 1000 - .5) * TOWN.block * .82
    const x = northSouth ? bx + side * edge : bx + along
    const z = northSouth ? bz + along : bz + side * edge
    if (surfaceAt(x, z) === 'water') continue
    if (onRoad(x, z)) continue                       // the kerb, not the carriageway
    // the car is chosen BEFORE the wall test, so the clearance asked for is its own size rather
    // than a number picked to suit a hatchback and inherited by a seven-metre box truck
    const body = bodyByWeight(n >>> 5)
    if (wallFn && wallFn(x, z, bumpRadius(body.key))) continue
    if (out.some(o => Math.hypot(o.x - x, o.z - z) < PARKED.apart)) continue
    // A DRIVEWAY UNDER IT. Without one a parked car stands on the grass verge looking like it
    // was dropped there; the reference's cars sit on paving that runs back from the kerb, and
    // that strip is what makes a row of them read as "parked at houses" rather than "placed".
    //
    // It is drawn HERE, by the same loop that places the car, because a driveway worked out
    // anywhere else is a second answer to where a car parks - and this project has spent a day
    // finding out what two answers to one question cost.
    const drive = new T.Mesh(new T.BoxGeometry(DRIVE_PAD.w, .06, DRIVE_PAD.d),
      solid(T, { color: '#9c9791' }))
    drive.position.set(x, .33, z)
    drive.rotation.y = northSouth ? 0 : Math.PI / 2
    scene.add(drive)

    // sprayed from its own model's palette, like the traffic: "a set palette for that model"
    const paint = pick(paintsFor(body.key), n >>> 13)
    const g = buildCar(paint, body)
    g.position.set(x, 0, z)
    // pointing ALONG the street it is parked on, not across it
    g.rotation.y = northSouth ? 0 : Math.PI / 2
    scene.add(g)
    out.push({ g, x, z, a: g.rotation.y, v: 0, live: true, parked: true,
               body: body.key, paint, hp: 100, id: 10000 + out.length })
  }
  return out
}
