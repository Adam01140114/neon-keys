// THE CAR: what it is made of, and how it drives.
//
// BUILT FROM BOXES, NOT FROM A SPRITE, and that is the one structural decision in this file.
// The camera never rotates but a car does, constantly. A single pixel sprite would therefore need
// one drawing per heading - the old top-down games shipped 16 or 32 of them per vehicle - and
// every one would have to be redrawn by hand the moment a shape changed. A handful of boxes turns
// correctly at any angle for free, and because the whole frame is resolved at 426x240 the result
// arrives on screen already pixelated: the chunky silhouette, the hard colour steps and the two
// visible faces come out of the renderer, not out of an art file. The reference's description
// says the same thing in four words - "pixel art and 3D graphics".
//
// Flat materials, no specular, no smooth normals: a shaded gradient across a bonnet is what would
// break the limited-palette look, so the lighting in view.js is deliberately weak and ambient-heavy.

import { speedFactor } from './wreck.js'

import { solid, mix, pick, sideTex, FIRMS, SANITATION } from './pixels.js'

const T = window.THREE

// Bodywork a Florida hire fleet would actually carry, plus the ones you steal for fun.
// Capped so the brightest lit face lands just under 255. Five of these used to clip on red: a
// saturated car in full sun lost the top of its range, and while a car is small enough that the
// silhouette carries it - the shaded faces were nowhere near clipping - there is no reason to
// throw the detail away. The hue is untouched; only the brightness moves, by a few units.
// The yellow is his. A flat panel in his diner car park reads #fbbe0a across 5,898 pixels, and
// ours rendered (252,198,56) against his (251,190,10) - the red and the green already matched and
// the blue did not, which is the difference between a taxi yellow and a pale one. Blue dropped to
// 10 at source. The rest of that car park is specific VEHICLES - a garbage truck, pickups - not a
// palette, so nothing else here was fitted to it.
export const PAINT = [
  '#d04547', '#d08834', '#d0ae0a', '#4aa35c', '#2f7fd8',
  '#8a56c4', '#d0cdc5', '#2b2f3a', '#28b4a8', '#d0548f',
]

// A PALETTE PER MODEL, which is what he actually describes:
//
//   "The script also randomizes the color of each car out of A SET PALETTE FOR THAT MODEL."
//
// One palette for the whole town is why a purple van and a beige sports car turn up: the colours
// that make a hatchback look like a hatchback are not the ones that make a supercar look fast.
// An exotic is never beige; a box truck is never hot pink. The lists are drawn from PAINT so the
// town keeps one coherent set of hues, and a model simply gets the slice of it that suits it.
const P = Object.fromEntries(PAINT.map((c, i) => [
  ['red', 'orange', 'gold', 'green', 'blue', 'purple', 'white', 'black', 'teal', 'pink'][i], c]))
export const paintsFor = key => (BODIES.find(b => b.key === key) || {}).paint || PAINT

// FOUR BODY SHAPES - hatch, van, pickup, sports - each carrying its own size in BODIES. This
// said "one body shape for now, a hatchback" long after the other three arrived; it was the only
// unfinished-sounding line left in the game's source and it was describing a version that had
// stopped existing. Sizes are metres and they matter: at 8 pixels per metre a 4.2 m car is 34
// pixels long on screen, which is about where the reference's cars sit and is the smallest a car
// can be and still read as a particular car rather than a coloured rectangle.
export const CAR = { wide: 1.9 }   // only the door mesh reads this; each body carries its own size

function slab(group, x, y, z, w, h, d, col) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    solid(T, { color: col })
  )
  // the colour this part STARTED as. Damage is recomputed from it every time rather than applied
  // to whatever is there now, or ten small bumps darken a car to black.
  m.userData.base = m.material.color.clone()
  m.position.set(x, y, z)
  group.add(m)
  return m
}

// FOUR SHAPES, NOT ONE.
//
// Every car in this game was the same hatchback wearing a different colour, which is a strange
// thing for a game whose whole subject is cars. Shape reads at this resolution where detail does
// not: a van is a tall box, a pickup is a cab with a hole behind it, a sports car is low and long.
// You can tell them apart across a junction, which is the only test that matters here.
//
// AND THEY DRIVE DIFFERENTLY, which is what makes it more than a paint job. Stealing becomes a
// choice: the van you took because it was nearest will not win a sprint, and a sports car is
// worth crossing the road for. The numbers are multipliers on the car you already had, so the
// handling tuning is still in one place and a body cannot invent its own physics.
export const BODIES = [
  // THESE DIFFERENCES ARE EXAGGERATED ON PURPOSE. The first set were realistic proportions and
  // they failed the only test that counts: shown four of them side by side, zoomed in, I misread
  // four out of six - called the van a pickup and the pickup a sports car. From 52 degrees up at
  // five pixels per metre you see a ROOF and an OUTLINE, so the roof has to do all the work. A
  // van is now nearly a cube, a pickup is a tall cab with a visibly empty hole behind it, and a
  // sports car is a slab you could not sit upright in.
  { key: 'hatch',  name: 'HATCH',  want: 'A HATCHBACK',  common: 10,
    paint: [P.red, P.blue, P.white, P.teal, P.green, P.gold],
    len: 4.2, wide: 1.9, cabZ: -.06, cabLen: .46, cabH: .52, bed: false, low: .42,
    drive: { power: 1,    topSpeed: 1,    grip: 1    } },
  { key: 'van',    name: 'VAN',    want: 'A VAN',        common: 6,
    paint: [P.white, P.blue, P.green, P.black, P.teal],
    len: 5.2, wide: 2.2, cabZ: -.02, cabLen: .88, cabH: 1.5, bed: false, low: .46,
    drive: { power: .87,  topSpeed: .90, grip: 1.06 } },
  { key: 'pickup', name: 'PICKUP', want: 'A PICKUP',     common: 7,
    paint: [P.red, P.orange, P.white, P.black, P.green],
    len: 5.2, wide: 2.1, cabZ:  .22, cabLen: .30, cabH: .95, bed: true,  low: .44,
    drive: { power: .95,  topSpeed: .96, grip: .90  } },
  { key: 'sports', name: 'SPORTS', want: 'A SPORTS CAR', common: 2,
    paint: [P.red, P.gold, P.black, P.blue, P.pink],
    len: 4.8, wide: 2.1, cabZ: -.08, cabLen: .30, cabH: .22, bed: false, low: .26,
    drive: { power: 1.18, topSpeed: 1.14, grip: 1.12 } },
  // THE TOP AND THE BOTTOM OF THE LINEUP. "They range from normal traffic all the way to a
  // Bugatti." Four bodies is a range from a hatchback to a slightly quicker hatchback; what was
  // missing was something at each end - a box truck that fills a lane, and one car that is worth
  // crossing the island for.
  //
  // The exotic is `common: 1`, the rarest thing on the island by a factor of ten, which is the
  // whole point of it. Finding one should be an event.
  { key: 'truck',  name: 'BOX TRUCK', want: 'A BOX TRUCK', common: 3,
    paint: [P.white, P.blue, P.green, P.black],
    len: 7.4, wide: 2.5, cabZ: .34, cabLen: .26, cabH: 1.9, bed: false, low: .54, sideBoard: true,
    drive: { power: .70, topSpeed: .76, grip: 1.14 } },
  // A TAXI AND A BUS, both of which his lineup has and ours did not. They are the two vehicles
  // that say "town" rather than "traffic": his street shots have two taxis parked outside the
  // diner and a bus in the lineup, and neither reads as any of the six shapes above.
  //
  // A taxi is a saloon that is ALWAYS YELLOW - the palette below is one colour, which is the
  // per-model palette doing exactly the job it was added for - and it carries a sign on the roof.
  { key: 'taxi',   name: 'TAXI',   want: 'A TAXI',        common: 4,
    paint: [P.gold],
    len: 4.6, wide: 2.0, cabZ: -.04, cabLen: .48, cabH: .60, bed: false, low: .42, roofSign: true,
    uniform: true,   // a taxi is always yellow: see `uniform` below
    drive: { power: .96,  topSpeed: .98, grip: 1.02 } },
  // a bus is long, slow and turns like a barge: the one vehicle that changes a street when it is on it
  { key: 'bus',    name: 'BUS',    want: 'A BUS',         common: 2,
    paint: [P.white, P.green, P.blue],
    len: 9.6, wide: 2.6, cabZ: -.02, cabLen: .92, cabH: 2.0, bed: false, low: .56, sideBoard: true,
    drive: { power: .62,  topSpeed: .70, grip: 1.18 } },
  // THE GARBAGE TRUCK, which his lineup has and this island did not - REFERENCE-FRAMES.md has it
  // twice, once in the vehicle row at t=476 and once in the street at t=700 with LETTERING ON ITS
  // SIDE. It is not a repainted box truck: the read from above is a tall open HOPPER behind a
  // short cab, which is a silhouette nothing else here has, and it is the slowest thing that
  // moves. Always the same municipal green, the way the taxi is always yellow.
  { key: 'garbage', name: 'GARBAGE TRUCK', want: 'A GARBAGE TRUCK', common: 2,
    // MUNICIPAL GREEN, and taken from PAINT rather than typed. A colour of its own is the one
    // thing the town's palette rule forbids - every model's coats come out of the same ten, so
    // that an island seen at once has one set of hues. The hopper is what tells it from a green
    // van, not the paint.
    paint: [P.green],
    len: 7.0, wide: 2.5, cabZ: .36, cabLen: .24, cabH: 1.25, bed: false, low: .56,
    hopper: true, sideBoard: true, uniform: true,
    drive: { power: .62, topSpeed: .68, grip: 1.16 } },
  { key: 'exotic', name: 'EXOTIC', want: 'SOMETHING EXOTIC', common: 1,
    paint: [P.pink, P.gold, P.purple, P.teal, P.red],
    len: 4.9, wide: 2.2, cabZ: -.02, cabLen: .24, cabH: .16, bed: false, low: .20,
    drive: { power: 1.42, topSpeed: 1.34, grip: 1.22 } },
]

// A MODEL THAT IS MEANT TO COME IN ONE COLOUR SAYS SO. Two of them do - a taxi is yellow and a
// bin lorry is municipal green, and that is the per-model palette doing exactly the job it was
// added for. It is marked in the table rather than counted in a check, because "how many models
// are allowed to be uniform" is a number that goes up by one every time one is added and tells
// you nothing; "is this model one of the ones that means it" is the question worth asking.
export const uniformBodies = () => BODIES.filter(b => b.uniform).map(b => b.key)

export const bodyOf = key => BODIES.find(b => b.key === key) || BODIES[0]

// HOW OFTEN EACH SHAPE TURNS UP. "The nicer a car is, the less chance it has of spawning." The
// traffic used to walk the list with a stride, so a sports car was exactly as common on this
// island as a hatchback and the thing you wanted was never worth looking for.
//
// `common` is a weight, not a probability, so adding a body does not mean rebalancing the
// others. A sports car is one in twelve-and-a-half; a hatchback is two in five.
// the rarest body in the lineup, whatever it happens to be - so adding a rarer one later does
// not need this looked at again
export const rarestBody = () =>
  BODIES.slice().sort((a, b) => (a.common ?? 1) - (b.common ?? 1))[0]

export function bodyByWeight(n) {
  const total = BODIES.reduce((sum, b) => sum + (b.common ?? 1), 0)
  let at = n % total
  for (const b of BODIES) {
    at -= (b.common ?? 1)
    if (at < 0) return b
  }
  return BODIES[0]
}

// darken a colour by a factor, for the roof panel and anything else that wants to sit a shade
// below the bodywork it belongs to
const shade = (col, k) => '#' + [0, 2, 4].map(i => {
  const v = Math.round(parseInt(String(col).replace('#', '').slice(i, i + 2), 16) * k)
  return Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')
}).join('')

export function buildCar(paint, body = BODIES[0]) {
  const g = new T.Group()
  const { len, wide } = body
  const dark = '#1b2033'
  const low = body.low                                // how high the body sits off the road

  // the body: a lower slab the full length, and a cabin set in. That is the whole silhouette of a
  // car at this size - anything finer is lost before it reaches the screen.
  // tagged as bodywork, so a car can be resprayed when you steal a different one - without the
  // tag the only way to change colour is to rebuild the mesh.
  slab(g, 0, low, 0, wide, .58, len, paint).userData.paint = true
  // A DARKER ROOF THAN THE BODY. Every car in the reference is two-tone this way - the roof panel
  // sits a few shades down from the sides - and it is not decoration: at five pixels to the metre
  // the roof is most of what you see of a car from above, so a roof the same colour as the body
  // makes the whole thing one flat lozenge. Shading it is what turns it back into a shape.
  //
  // The shade travels with the mesh rather than being baked in, because a respray has to keep it:
  // repaint() multiplies by this when it recolours, so a stolen car that gets a new coat still
  // has a roof. Bake the colour in instead and the first respray flattens the car again.
  const ROOF_SHADE = .78
  const cab = slab(g, 0, low + .5, body.cabZ * len, wide - .34, body.cabH, len * body.cabLen,
                   shade(paint, ROOF_SHADE))
  cab.userData.paint = true
  cab.userData.shade = ROOF_SHADE
  // glass, as a single darker box slightly proud of the cabin so it catches the light differently
  slab(g, 0, low + .53, body.cabZ * len - .05, wide - .26, body.cabH * .74, len * body.cabLen * .84, '#2d4668')

  // LAMPS. A car was a painted slab, a roof and a windscreen - and from this camera that reads
  // as a coloured brick. Two white lamps at the front and two red at the back are four pixels
  // each at five pixels per metre, and they are what tells you which way a car is pointing
  // before you are close enough to see its shape. The reference's traffic reads at a glance for
  // exactly this reason: every car on his street has its lights picked out.
  //
  // Opaque boxes, deliberately. The yards had just been cut back because alphaTest quads cannot
  // batch; this is 800 more meshes across the town and they must be the cheap kind.
  // ONE BAR EACH END, not two lamps. Four lamps a car was 2,032 extra meshes across the town and
  // cost five frames a second - the same trade the back yards had just been cut back for. At
  // five pixels per metre a pair of lamps and a bar across the nose are the same picture, and
  // the bar is half the meshes. Measured both ways: 55 fps with four, 60 with two.
  slab(g, 0, low + .30, len * .49, wide * .74, .20, .10, '#f6efd8')
  slab(g, 0, low + .30, -len * .49, wide * .74, .20, .10, '#c4342f')
  // A PICKUP IS A CAB WITH A HOLE BEHIND IT, and the hole is the whole read. Two low side walls
  // and a tailgate, so the bed is an absence rather than a flat deck - at one texel per pixel a
  // deck and a roof are the same thing.
  if (body.bed) {
    for (const sx of [-1, 1])
      slab(g, sx * (wide / 2 - .1), low + .3, -len * .2, .22, .36, len * .46, paint).userData.paint = true
    slab(g, 0, low + .3, -len * .45, wide - .16, .36, .2, paint).userData.paint = true
  }
  // bumpers, picked out dark so the ends of the car are legible against the road
  slab(g, 0, low - .08, len * .48, wide - .1, .26, .22, dark)
  slab(g, 0, low - .08, -len * .48, wide - .1, .26, .22, dark)
  // THE FOUR LAMPS THIS WAS MEANT TO REPLACE WERE STILL HERE. The bar above was measured
  // against them - 60 frames a second against 55 - and then added WITHOUT deleting them, so
  // every car in the town carried six light meshes and paid the five frames the bar was supposed
  // to save. The check could not see it: it counts meshes coloured '#f6efd8' and '#c4342f', and
  // these were '#fff3c4' and '#c9333a' - the same lamps, four shades over, invisible to a check
  // that asks about colour when it means role.
  // wheels: dark blocks at the corners, just proud of the body
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    slab(g, sx * (wide / 2 - .06), .26, sz * (len * .31), .22, .5, .78, '#191d28')
  }
  // THE ROOF SIGN, which is the whole reason a taxi reads as a taxi from above. At this camera
  // the roof is most of what you see of a car, so a small bright box on it is worth more than
  // any amount of detail down the sides.
  if (body.roofSign) {
    slab(g, 0, low + .5 + body.cabH + .12, body.cabZ * len, wide * .34, .18, .5, '#1b1f2a')
    slab(g, 0, low + .5 + body.cabH + .20, body.cabZ * len, wide * .28, .14, .42, '#f4e9c0')
  }
  // THE HOPPER. A short cab with a tall open box behind it, a lip round the top so the box reads
  // as open rather than as a second roof, and the loading plate across the back. Four meshes, and
  // they are what make this read as a bin lorry from 52 degrees up rather than as a green van.
  if (body.hopper) {
    const hw = wide - .18, hh = 2.0, hz = -len * .13, hl = len * .56
    slab(g, 0, low + .5 + hh / 2 - .25, hz, hw, hh, hl, shade(paint, .9)).userData.paint = true
    slab(g, 0, low + .5 + hh - .22, hz, hw + .12, .16, hl + .12, '#2b3a30')
    slab(g, 0, low + .5 + hh / 2 - .35, hz - hl / 2 - .25, hw - .2, hh * .8, .34, '#39473b')
  }
  // AND WHAT IT SAYS DOWN THE SIDE. A box truck here was a white box, and in his frames a white
  // box is the one thing that always carries a word. The panel is a thin slab just proud of the
  // body on each side, lettered at eight texels to the metre - the size it is actually seen at.
  if (body.sideBoard) {
    // THE FIRM IS HASHED OFF THE PAINT AND THE SHAPE, so the same lorry says the same thing every
    // time it comes past, and two lorries in one street do not have to agree.
    const word = body.key === 'garbage' ? SANITATION
               : pick(FIRMS, mix(paint.charCodeAt(1), paint.charCodeAt(3), body.len * 10))
    // THE BOARD IS WIDE ENOUGH FOR THE WORD. This was len * .52, and the check written the same
    // afternoon found what nobody could see: a 29-texel board on the bin lorry and a 31 on the box
    // truck, against 31 and 47 texels of word - so the two vehicles his frames letter were the two
    // driving round with blank signs. sideTex refuses a word that does not fit rather than
    // clipping it, which is right, and which is exactly why it goes quiet instead of going wrong.
    const bw = len * .72, bh = 1.0
    const map = sideTex(word, '#1d2433', paint, Math.round(bw * 8), Math.round(bh * 8))
    for (const sx of [-1, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(bw, bh), solid(T, { map }))
      m.position.set(sx * (wide / 2 + .02), low + .5 + body.cabH * .42, body.hopper ? -len * .13 : 0)
      m.rotation.y = sx * Math.PI / 2
      m.userData.lettered = word
      g.add(m)
    }
  }
  g.userData.body = body.key
  return g
}

// ---------------------------------------------------------------------------------- how it drives
//
// Arcade, not a simulator. The reference is a game you throw a car around in, so this is tuned for
// a car that turns in when you ask and slides when you ask too much, and never for realism.
//
// The model is deliberately the simplest one that produces a slide: a heading, a speed along that
// heading, and a SEPARATE velocity vector that the heading drags toward itself at a rate called
// GRIP. When grip is high the two stay locked and the car is on rails; when it drops - handbrake,
// or simply too much speed through too much steering - the velocity keeps pointing where the car
// used to be going, which IS the slide. One number, and the whole feel hangs off it.

export const PLAYER_DRIVE = {
  power: 15.5,      // m/s^2 at full throttle
  brake: 26,        // m/s^2 on the brake
  drag: .42,        // how quickly it coasts down
  topSpeed: 33,     // about 74 mph
  turn: 2.5,        // radians a second at the speed it turns best
  grip: 7.4,        // how fast the velocity swings round to the heading
  slideGrip: 1.9,   // and the same with the handbrake down
  // A CAR THAT TURNS AS WELL AT 2 M/S AS AT 30 IS A CURSOR. Steering is scaled by a curve that
  // peaks in the middle of the speed range: nothing at a standstill, most at a town speed, less
  // flat out - which is what stops the car spinning on the spot at the top end.
  turnAt: v => Math.min(1, v / 6) * (1 - .45 * Math.min(1, Math.max(0, (v - 12) / 24))),
}

// THE TUNING THE GAME SHIPPED WITH, frozen at load and never written to. DRIVE is the PLAYER'S
// live tuning and the garage edits it; anything else that drives - the police above all - is
// tuned from this, so a car the player has never touched cannot inherit the player's upgrades.
export const BASE_DRIVE = Object.freeze({ ...PLAYER_DRIVE })
// the player's live tuning keeps its old name everywhere else
export { PLAYER_DRIVE as DRIVE }

export function newCar(x, z, heading = 0, paint = PAINT[0], body = 'hatch') {
  return { x, z, a: heading, v: 0, vx: 0, vz: 0, paint, body, mesh: null, hp: 100 }
}

// DAMAGE IS A CONSEQUENCE, NOT A HEALTH BAR. A crash already costs speed; what it did not cost
// was anything you keep. A car that can be wrecked turns every shunt into a decision about
// whether the gap is worth it, and that is the whole reason to have collisions at all.
//
// THE NUMBER IS THE CLOSING SPEED, not the contact. Scraping a wall for ten seconds should cost
// almost nothing and hitting it once at 30 should cost a lot, so damage goes as the SQUARE of how
// hard you arrived - which also means the difference between 10 and 20 m/s is four times, not
// twice, and is felt as such.
// `shunt` is the closing speed below which a touch is nothing at all - no crunch, no paintwork,
// no crime. It was written out by hand TWICE in main.js's frame loop, three lines apart, directly
// beneath a comment about constants that describe a consequence and are never read. Two copies of
// a threshold are two thresholds, and they drift.
export const DAMAGE = {
  from: 7, scale: .055, wreck: 0,
  shunt: .08,       // the softest hit the game will call a crunch
  shed: .24,        // and the hit that tears a panel off - three times a crunch, not a new number
}

// THE SEA, as three numbers that were three separate literals in two files and are related to
// each other. `after` is how long you have to get out; `rate` is how fast the car goes under; and
// the depth it reaches is the two multiplied - the car touches bottom exactly as the sea takes
// it. Written out by hand that coupling is invisible, so changing `after` from 2 to 4 left a car
// sitting at full depth for two seconds looking like it had stopped sinking. Derived now.
export const SINK = { after: 2, rate: .7, get depth() { return this.after * this.rate } }

export function hurt(c, closing) {
  if (closing < DAMAGE.from) return 0
  const d = (closing - DAMAGE.from) * (closing - DAMAGE.from) * DAMAGE.scale
  c.hp = Math.max(0, (c.hp ?? 100) - d)
  return d
}

// IS THIS CAR FINISHED? DAMAGE.wreck sat in the object below for the whole project and no line of
// code ever read it - the frame loop asked `me.hp <= 0` directly, so the constant that names the
// threshold governed nothing and moving it to 25 changed nothing. Same shape as WANTED.heatPerHit.
// It is read here now, where a check can ask about it.
export const wrecked = c => (c.hp ?? 100) <= DAMAGE.wreck

// THE PHONE SCHEME, out where it can be asked questions. It lived inline in main.js's readInput,
// which reads the live keyboard and the live touch state and so cannot be called from a check at
// all - the third rule in this project to hide there, after WANTED.heatPerHit and DAMAGE.wreck.
// Six attempts to verify it through a browser were beaten by game state: on foot, busted, in the
// sea, menu open, frozen. The logic is four lines; it does not need a browser, it needs a door.
//
// A thumb on one half steers that way. Both halves together brake. The throttle holds itself,
// because a phone in one hand has no room for a pedal.
export function thumbDrive(input, { l, r }) {
  if (l && r) return { ...input, brake: 1, gas: 0 }
  return { ...input, steer: input.steer + (r ? 1 : 0) - (l ? 1 : 0), gas: 1 }
}

// What a damaged car looks like. The paint goes down toward soot rather than to a different hue -
// a car that turns a NEW colour as it is damaged reads as a different car, which is the thing to
// avoid. Applied to the body only, so the glass and the lights stay themselves.
export function paintDamage(mesh, hp) {
  const k = Math.max(0, Math.min(1, hp / 100))
  mesh.traverse(o => {
    if (!o.material || !o.material.color || !o.userData.base) return
    const b = o.userData.base
    o.material.color.setRGB(b.r * (.35 + .65 * k), b.g * (.32 + .68 * k), b.b * (.3 + .7 * k))
  })
}

// `hitWall` is injected rather than imported so city/car.js stays a pure handling model that a
// check can drive with no world at all - which is how the slide numbers were measured.
let hitWall = null
export const setWalls = fn => { hitWall = fn }
let surfaceFn = null
export const setSurface = fn => { surfaceFn = fn }

// WHAT EACH SURFACE DOES. Drag first, then grip - sand is slow and still bites, grass is slow and
// slides, and water is not a surface you drive on at all.
const SURF = {
  road:  { drag: 1,    grip: 1 },
  grass: { drag: 1.9,  grip: .72 },
  sand:  { drag: 2.6,  grip: .62 },
  water: { drag: 9,    grip: .25 },
}

// EVERY CAR GETS ITS OWN TUNING, and for a long time none of them did. stepCar read the single
// module-level DRIVE for every vehicle in the game, which meant the police drove on the PLAYER'S
// numbers: buy an engine at the garage and the police got the same engine, steal a van and every
// police car in the chase started handling like a van. The garage's whole promise - spend money,
// outrun them - was void, and nothing about it was visible on screen.
export function stepCar(c, input, dt, tune) {
  const DRIVE = tune || c.tune || PLAYER_DRIVE
  const { gas, brake, steer, hand } = input

  // along-heading speed first
  if (gas) c.v += DRIVE.power * gas * dt
  if (brake) c.v -= DRIVE.brake * brake * dt
  c.v -= c.v * DRIVE.drag * dt
  // A SMOKING CAR DOES NOT GO AS FAST. His words exactly: "once the car loses enough health, it
  // starts smoking and doesn't go as fast". The limp is on the top speed rather than the power,
  // so a wounded car still pulls away from a stop and simply cannot run - which is what makes
  // being chased in one frightening rather than merely slow.
  const top = DRIVE.topSpeed * speedFactor(c)
  c.v = Math.max(-top * .35, Math.min(top, c.v))
  if (!gas && !brake && Math.abs(c.v) < .35) c.v = 0      // or it creeps for ever

  // steering, which only exists while the car is actually moving
  const dir = Math.sign(c.v) || 1
  c.a += steer * DRIVE.turn * DRIVE.turnAt(Math.abs(c.v)) * dir * dt

  // the heading's own velocity, and the real one being dragged toward it
  // the ground under the wheels, asked once
  const surf = surfaceFn ? surfaceFn(c.x, c.z) : 'road'
  const S = SURF[surf] || SURF.road
  c.surface = surf
  if (S.drag > 1) c.v -= c.v * (S.drag - 1) * .9 * dt

  const hx = Math.sin(c.a) * c.v, hz = Math.cos(c.a) * c.v
  const grip = (hand ? DRIVE.slideGrip : DRIVE.grip) * S.grip
  const k = 1 - Math.exp(-grip * dt)                       // frame-rate independent approach
  c.vx += (hx - c.vx) * k
  c.vz += (hz - c.vz) * k
  if (hand) c.v -= c.v * 1.1 * dt                          // the handbrake also scrubs speed off

  c.x += c.vx * dt
  c.z += c.vz * dt

  // IN THE WATER. Not a wall and not a wreck - the sea takes the car. It sinks over a couple of
  // seconds, which is time enough to read what is happening, and then you are standing on the
  // shore instead. Stopping dead at the waterline would be cheaper and would read as an invisible
  // fence, which is the thing this is here to avoid.
  if (surf === 'water') {
    c.sinking = (c.sinking || 0) + dt
    c.v *= 1 - 2.4 * dt
  } else c.sinking = 0

  // HITTING SOMETHING. The push-out frees the car, and then the velocity INTO the wall is
  // removed while the velocity ALONG it is kept - which is what makes a glancing blow scrape past
  // a shopfront instead of stopping dead, and a head-on one actually stop. Killing the whole
  // velocity vector on any contact is the thing that makes a driving game feel like it is made of
  // glue.
  if (hitWall) {
    const push = hitWall(c.x, c.z, wallRadius(c.body))
    if (push) {
      const [bx, bz] = push
      c.x += bx; c.z += bz
      const n = Math.hypot(bx, bz) || 1
      const nx = bx / n, nz = bz / n
      const into = c.vx * nx + c.vz * nz
      if (into < 0) {
        c.vx -= into * nx * 1.35          // a little bounce, not a stop
        c.vz -= into * nz * 1.35
      }
      // speed along the heading has to come down too, or the engine simply pushes it back in
      const lost = Math.min(1, Math.abs(into) / 14)
      c.v *= 1 - .55 * lost
      c.bump = Math.min(1, Math.abs(into) / 12)
    } else if (c.bump) c.bump *= Math.max(0, 1 - dt * 4)
  }

  // how far sideways the car is actually travelling - the number the tyre smoke and the sound
  // will both want later, and the honest definition of "sliding"
  c.slip = Math.abs(Math.sin(c.a) * c.vz - Math.cos(c.a) * c.vx)
  return c
}

// ------------------------------------------------------------------------------- car meets car
//
// Circles again, and for the same reason the walls use them: at five pixels per metre the
// difference between a rotating 4.2 by 1.9 rectangle and a 1.6 m circle is under half a pixel, and
// two rectangles can lock corners in a way two circles never can. A car wedged inside another car
// is the single worst outcome here - it is unrecoverable without a reset - so the shape that
// cannot wedge wins.
//
// MASS IS EQUAL AND THE SPLIT IS NOT. The player takes a third of the push and the other car two
// thirds. That is not physics, it is the game being on the player's side: shunting a hatchback out
// of your way at speed should feel like shunting it, not like hitting a bollard. A traffic car
// being nudged off its lane is also what makes a queue look like cars rather than a train.
// A VAN IS NOT A HATCHBACK TO HIT, EITHER. Both of these were one number for every car in the
// game, which was fine when there was one car in the game and has been a recorded limitation
// since there were four: a 5.2 m van overlapped another car by about a metre before anything
// pushed them apart, and squeezed past a wall it should have clipped.
//
// Derived from the body and tuned so the HATCH keeps exactly the numbers it has always had -
// 1.60 against cars, 1.50 against walls - because that is the car the handling was tuned on and
// the one most contacts involve. The bigger bodies simply stop pretending to be it.
export const bumpRadius = key => bodyOf(key).len * 0.381     // hatch 4.2 m -> 1.60
// ONE PUSH-APART, USED BY EVERYTHING THAT CAN OVERLAP. This lived in exactly one place - the
// shove that keeps a person out of a car - while two more cases went without: people walked
// through each other, and police cars stacked on the same point while all converging on the
// player. Measured over fifteen seconds: 236 moments with two people inside each other and 1,183
// with two police cars, both touching 0.00 m. That is this project's oldest mistake, which is why
// there is now one function and no second copy to go stale.
//
// `a` is moved out of `b` far enough to clear `gap`. Dead centre is the case that most needs
// resolving, so a pair on the same point is pushed along a fixed axis rather than skipped.
export function separate(a, b, gap) {
  const dx = a.x - b.x, dz = a.z - b.z
  const d = Math.hypot(dx, dz)
  if (d >= gap) return 0
  const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0
  const push = gap - d
  a.x += ux * push
  a.z += uz * push
  return push
}

export const wallRadius = key => bodyOf(key).wide * 0.79     // hatch 1.9 m -> 1.50

// THE WORST THING YOU HIT THIS FRAME, and whether it was a police car. Ramming the police is a
// crime and the cost is WANTED.heatPerHit - a constant that sat in crime.js unread for the whole
// project with the comment "ramming a police car" beside it, because the one place that should
// have read it was buried in main.js's frame loop where no check could reach.
//
// Resolving once a frame rather than inside the fixed step is deliberate: a shunt is a one-off
// event, and running it 120 times a second multiplies every contact by the substep count, which
// reads on screen as the two cars exploding apart.
export function worstImpact(me, lists) {
  let worst = 0, wasPolice = false
  for (const { cars, police } of lists) {
    for (const c of cars) {
      if (!c.live) continue
      const hit = bumpCars(me, c, true)
      if (hit > worst) { worst = hit; wasPolice = !!police }
    }
  }
  return { worst, wasPolice }
}

export function bumpCars(a, b, mineIsA) {
  const dx = b.x - a.x, dz = b.z - a.z
  const d2 = dx * dx + dz * dz
  const min = bumpRadius(a.body) + bumpRadius(b.body)
  if (d2 > min * min || d2 < 1e-6) return 0
  const d = Math.sqrt(d2)
  const nx = dx / d, nz = dz / d
  const over = min - d

  const mine = mineIsA ? .34 : .66
  a.x -= nx * over * mine;        a.z -= nz * over * mine
  b.x += nx * over * (1 - mine);  b.z += nz * over * (1 - mine)

  // closing speed along the line between them, removed from both and partly given back as a push
  const rvx = (b.vx || 0) - (a.vx || 0), rvz = (b.vz || 0) - (a.vz || 0)
  const closing = rvx * nx + rvz * nz
  if (closing < 0) {
    const j = -closing * .62
    a.vx -= nx * j; a.vz -= nz * j
    b.vx += nx * j; b.vz += nz * j
    // and the engine speed comes off too, or the car simply drives through on the next frame
    const hit = Math.min(1, -closing / 16)
    a.v *= 1 - .4 * hit
    if (b.v !== undefined) b.v *= 1 - .4 * hit
    return hit
  }
  return 0
}


// RESPRAY. Stealing a car used to change WHERE you were and nothing else: you got out of a blue
// hatchback, got into a red one, and drove away in the blue one. Every car in the game looked
// like your car, which quietly undid the whole point of there being different cars in it.
export function repaint(mesh, col, hp = 100) {
  const c = new T.Color(col)
  mesh.traverse(o => {
    if (o.userData && o.userData.paint && o.material) {
      // the roof keeps its shade through a respray - see ROOF_SHADE in buildCar
      const cc = c.clone().multiplyScalar(o.userData.shade ?? 1)
      o.userData.base = cc.clone()
      o.material.color.copy(cc)
    }
  })
  paintDamage(mesh, hp)
}
