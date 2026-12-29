// THE ISLAND AND THE TOWN.
//
// The reference's map chapter shows what it is: a long thin key running roughly east-west, with
// ONE highway down its spine that every side street hangs off - its own caption reads "I wanted
// the highway to be the town's Main Street". That is a good shape for a driving game and it is
// the shape here: you can always find your way home by finding the highway, and the island being
// narrow means the sea is almost always somewhere in frame, which is most of what makes a Keys
// town look like a Keys town rather than a grid.
//
// EVERYTHING IS A PURE FUNCTION OF POSITION. No Math.random() anywhere: a building's height, its
// colour, whether it has a roof terrace, which way a parked car faces - all hashed off the block
// and the slot. Drive away and come back and it is the same town. That also means a screenshot
// taken now and one taken after a change differ ONLY by the change, which is the only way an art
// direction can be judged.

import { mix, pick, PAL, groundTex, windowTex, solid, shingleTex, tarTex, brickTex, BRICK_COLS } from './pixels.js'
import { dressBlock, palm, neonFor, SUN,  shadowAt, beginShadows, finishShadows, mergeLooseShadows, powerPole } from './props.js'
import { buildCar, PAINT } from './car.js'

const T = window.THREE

// The town's measurements, in metres. These are the numbers that decide how it feels to drive.
export const TOWN = {
  lane: 4.4,          // one lane
  road: 8.8,          // a two-lane street
  highway: 13.2,      // three lanes, the spine
  pave: 2.6,          // pavement either side
  block: 54,          // kerb to kerb across a block
  // HOW BIG THE ISLAND IS. It was 9 by 4 - 612 by 272 metres, eight blocks by three of actual
  // grid, which you cross end to end in about 25 seconds at a town speed. The checks found it
  // sideways: a chop shop drop could only ever land on one of 27 junctions, and they piled up at
  // the two ends, because a strip that narrow has nowhere else to put them. A chase has nowhere
  // to go in a town you can leave in 25 seconds either.
  cols: 15, rows: 8,  // how many blocks, east-west and north-south
  shore: 16,          // sand between the southern street and the water
}
// THE PITCH HAS TO INCLUDE THE PAVEMENTS. The first version was block + road, which left no room
// for them - so each pavement was laid 2.6 m INSIDE the carriageway it was meant to border. It
// renders perfectly: a town with wide white verges and narrow streets, and nothing to say the
// road is not the width the road says it is. A block's footprint is its buildings, its two
// pavements and the street.
TOWN.pitchX = TOWN.block + TOWN.road + TOWN.pave * 2
TOWN.pitchZ = TOWN.block + TOWN.road + TOWN.pave * 2
// HOW FAR THE LAND IS DRAWN PAST THE BLOCK GRID. These were written twice - once as literals in
// the ground() calls that draw the island, once as different literals inside surfaceAt - and they
// disagreed. surfaceAt allowed 60 m either side on x, which is the width of the SAND, but sand
// only exists along the north and south shores; the grass stops at 20. So a strip 40 m wide down
// each side of the island was sea to look at and road to drive on: the car floated on the water,
// and pedestrians spawned there because the no-spawning-in-the-sea check asks surfaceAt.
//
// Both now read these. A query that disagrees with the picture is worse than either being wrong.
TOWN.overX = 20            // grass past the last street, east and west
TOWN.overZ = 9             // and north and south, before the sand starts
// AND THE BEACHES, as the exact z range each one occupies. Written once here, drawn from here,
// and queried from here. They used to be a slab position and height in one place and a different
// pair of literals inside surfaceAt, which left nine metres of beach at the southern shore that
// surfaceAt called sand and nothing drew - visible water you could park on, and the reverse at
// the corners. The check that compares the query to the slabs is what pinned the numbers down.
TOWN.width  = TOWN.cols * TOWN.pitchX
TOWN.depth  = TOWN.rows * TOWN.pitchZ
TOWN.sandS = [TOWN.depth / 2 - 11, TOWN.depth / 2 + 31]     // the southern beach, z from and to
TOWN.sandN = [-TOWN.depth / 2 - 27, -TOWN.depth / 2 - 1]    // and the northern one

// Walls a Florida town is actually painted in - stucco pastels, not grey.
// DISTRICTS, AS PALETTES. The HUD has named five of them since step 7 and they all looked
// identical, which makes the name a label rather than a place. A district is not a different set
// of models here - it is the same town built from a different handful of colours, which is how
// the reference's own areas read: the strip is bright and painted, the old town is bleached
// stucco, the marina is white and blue.
//
// Keyed off the COLUMN of blocks, the same number the HUD uses to name where you are, so the
// name and the look can never drift apart.
// `map` is a SIXTH colour that no building uses. Tinting the map with the architecture's own
// A SLATE ROOF IN EVERY DISTRICT. His towns are mixed - grey roofs sitting among the terracotta
// in every wide shot - and ours had warm roofs everywhere except the two coastal districts, which
// is why the island read as one long stretch of red. The warm-roof detector run over his footage
// returns 3.8% against our 29%, and a good part of that gap is simply that half his roofs are not
// warm at all and were never being counted on either side.
//
// palette sounds tidy and is unreadable: the walls are shades of pale stucco that wash toward
// one grey, and the roofs come in matching pairs, so North Key and The Strip looked identical and
// so did Old Town and South Shore. A map is a diagram, and a diagram's colours are chosen to be
// told apart, not to match the thing they stand for.
// AND EACH ONE IS A DIFFERENT KIND OF PLACE, not the same town in another colour. The video's
// island is built out of named neighbourhoods that look nothing like each other - "like Kento in
// the real game, I wanted the highway to be the town's main street, so it's lined with businesses
// almost the whole way down: gas stations, bars, diners. The houses went on the back streets
// behind everything. Here I added a little trailer park tucked away on its own street. And up at
// the top, a little downtown area, a small harbor with a row of shops and the fish house and
// marina across the water."
//
// `floors` is the range of storeys a building there may have, so DOWNTOWN is tall and the
// TRAILER PARK is one low row. Without it every district was 1 to 3 floors and the island read
// as one long suburb with the map colour changing underfoot.
// HOW OFTEN A DISTRICT'S WINDOWS ARE LIT, as a one-in-N divisor: 2 is half of them, 4 is a
// quarter. The trap this exists to close is that 1 READS AS "always" AND MEANS "never" - the
// test is `n % lit === 1`, and n % 1 is 0 for every n, so it can never match. DOWNTOWN was
// written with lit: 1 meaning bright and the entire district came out pitch black.
//
// It is a function rather than two characters inline so that a check can call it with the value
// that broke it. Clamped in the code, the clamp was unreachable: no district declares 1, so
// deleting it changed nothing and the mutation that deleted it survived.
export const litDivisor = d => Math.max(2, (d && d.lit) || 4)

const DISTRICTS = [
  { name: 'DOWNTOWN', map: '#b06ad0', floors: [3, 6],
    wall: ['#c6c7cb', '#c2c4ca', '#c8c9cc', '#bfc6c2', '#cac3c6', '#c0c2b9'],          roof: ['#7d8794', '#8d949c', '#6f7a88', '#5f7a95', '#c2bdae', '#5a6270', '#7a8a7e'] },
  { name: 'NORTH KEY', map: '#d98b4a',   wall: ['#cbc6bd', '#c9c4bb', '#c9c5be', '#c6c2c6', '#cbc0b4', '#bfc4bc'],           roof: ['#995847', '#965643', '#8d5c49', '#8d949c', '#c4b9a4', '#5f7a95', '#6e7a6a'] },
  { name: 'THE STRIP', lit: 2, map: '#d6568f',   wall: ['#ccc8c0', '#cbc6bc', '#cbc3bb', '#c9c5c5', '#cbbfc2', '#c3c7c1'], roof: ['#a15743', '#a46347', '#8f5f7a', '#979ea4', '#c7bca6', '#53728f', '#6b6f78'] },
  { name: 'OLD TOWN', map: '#8a7a52',    wall: ['#c9c6be', '#c8c4bc', '#c7c3bc', '#c4c6c0', '#cbc1b8', '#c1c3c7'],           roof: ['#925c49', '#8d5c49', '#885a47', '#878d91', '#bfb4a0', '#5c7690', '#707a6c'] },
  { name: 'SOUTH SHORE', map: '#4aa36a', wall: ['#cbc8c1', '#c9c8c5', '#cac5bf', '#c2c7c3', '#ccc3bc', '#c3c2c8'],           roof: ['#9b5e49', '#965643', '#9aa2a8', '#c6bba6', '#56748f', '#6f7a6b', '#8a6a52'] },
  { name: 'TRAILER PARK', map: '#6ad0c0', floors: [1, 1],
    wall: ['#cdc9be', '#c9c6bc', '#cbc7bd', '#c5c8c0', '#cdc2b6', '#c2c4c9'],          roof: ['#9aa2a8', '#8d949c', '#a3a9ad', '#c9beaa', '#8a6a52', '#5f7a95', '#737d70'] },
  { name: 'MARINA', map: '#4a86c4',      wall: ['#cbcac7', '#c9c8c6', '#c7c7c4', '#c1c7c9', '#cbc5c0', '#c4c8c3'],           roof: ['#51708f', '#9aa2a8', '#6f8aa8', '#c6bca8', '#8a6a52', '#6f7a6b', '#4e6678'] },
]
// EACH DISTRICT OWNS A CONTIGUOUS STRETCH OF THE ISLAND, which sounds obvious and was not what
// this did. It used to take the column number MODULO the number of districts, so every district
// was exactly one block wide and the whole set repeated across the island - three times over,
// once the island grew. A place that is 68 m across and happens three times is not a place, it is
// a stripe, and the name under the minimap flickered through all five of them on one drive down a
// street. Dividing the island into five bands instead gives each one about 200 m of frontage,
// which is long enough to be somewhere.
export const districtAt = x => {
  const span = TOWN.width / DISTRICTS.length
  const i = Math.floor((x + TOWN.width / 2) / span)
  return DISTRICTS[Math.max(0, Math.min(DISTRICTS.length - 1, i))]
}
export { DISTRICTS }
const TRIM = '#f4efe2'

// ONE MATERIAL FOR EVERY LIT WINDOW IN THE TOWN, the same arrangement the street lamps use: dusk
// is then two writes rather than seven hundred. Unlit by design - a window with a light on behind
// it does not care what the sun is doing - and its colour is lerped from glass to lamplight as
// the sun goes down, so by day it reads as ordinary dark glass.
export const WINDOW = { lit: new T.MeshBasicMaterial({ map: windowTex('#3c5878', '#c9c2b2') }) }
// THE SAME PANES UNLIT, for the buildings nobody is home in - and this glass is HIS. A patch of
// his facade in daylight reads #2d464e in the panes; ours rendered #496479, markedly bluer and
// lighter. Divided by this game's render factors his colour is #253d4d at source.
//
// The LIT material keeps its own, brighter glass: it is MeshBasicMaterial, so whatever colour it
// carries is exactly what it shows at midnight, and his daylight pane would be a window with the
// light off.
const WINDOW_DARK = solid(T, { map: windowTex('#253d4d', '#c9c2b2') })

// Where the roads are. A street exists at every multiple of the block pitch; the highway is the
// row through the middle, widened. Asking "is this a road" as a function rather than storing a
// grid means the town can be any size without a map in memory.
// WHERE THE ROADS ACTUALLY ARE, WORKED OUT THE WAY THEY ARE DRAWN. The slabs are laid at
// (c - cols / 2) * pitch for integer c, and TOWN.cols is 15 - an ODD number - so the north-south
// roads sit on a HALF pitch: -34, 34, 102, and never 0. The test used to be
// Math.abs(u - Math.round(u)), which answers for 0, 68, 136 instead: half a pitch out, straight
// down the middle of every block.
//
// Nothing complained, because the two axes disagree differently. TOWN.rows is 8, even, so the
// east-west roads really are at multiples of the pitch and that half of the test was right. Cars
// driving east-west were on the tarmac; cars driving north-south were inside the houses - 3,704
// of 19,762 car-frames in a building, and the minimap drew the streets in the wrong places
// because it asks this same function.
//
// So the line positions are computed ONCE, here, by the same arithmetic the drawing uses, and
// life.js takes its lane centres from these rather than rounding for itself.
export const nearRoadX = x => (Math.round(x / TOWN.pitchX + TOWN.cols / 2) - TOWN.cols / 2) * TOWN.pitchX
export const nearRoadZ = z => (Math.round(z / TOWN.pitchZ + TOWN.rows / 2) - TOWN.rows / 2) * TOWN.pitchZ
// AND THE MIDDLE OF A BLOCK, which is just as easy to get half a pitch wrong. The build loop
// puts a block at (c - cols / 2 + .5) * pitch; anything standing things on a pavement needs the
// same answer, and life.js used to work it out again with its own rounding - a third copy, and
// wrong on the same axis as the second.
export const blockX = x => nearRoadX(x + TOWN.pitchX / 2) - TOWN.pitchX / 2
export const blockZ = z => nearRoadZ(z + TOWN.pitchZ / 2) - TOWN.pitchZ / 2
export const roadAtX = x => Math.abs(x - nearRoadX(x)) < TOWN.road / 2
export const highwayZ = 0
export const roadAtZ = z => Math.abs(z - highwayZ) < TOWN.highway / 2
  || Math.abs(z - nearRoadZ(z)) < TOWN.road / 2

// WHAT SORT OF BUILDING STANDS WHERE, and it is decided by the street, not by a hash.
//
// "Like Kento in the real game, I wanted the highway to be the town's main street, so it's lined
// with businesses almost the whole way down. Gas stations, bars, diners. The houses went on the
// back streets behind everything."
//
// Ours took `(n >>> 17) % 5`, so a hardware shop with a striped awning could sit four streets
// back between two bungalows while the main road through town was half houses. A town where the
// businesses are scattered at random is a town with no main street, which is the one thing the
// video says this island should have.
//
// 0,1 shop   2 house   3 garage/depot   4 plain block
export const FRONTAGE = 26      // metres either side of the highway that count as its frontage

export function buildingKind(n, z) {
  const onMain = Math.abs(z - highwayZ) < FRONTAGE
  if (onMain) {
    // the main street is businesses "almost the whole way down" - almost, so the odd house and
    // depot survive and the row does not read as a single repeated shopfront
    const r = (n >>> 17) % 10
    return r < 7 ? (r & 1) : (r === 9 ? 3 : 4)
  }
  // the back streets are houses, with the depots and blocks that a town puts behind its shops
  const r = (n >>> 17) % 10
  return r < 6 ? 2 : (r < 8 ? 4 : 3)
}

export const onRoad = (x, z) => roadAtX(x) || roadAtZ(z)

// WHAT YOU ARE DRIVING ON. One function, asked by the car for grip and by the camera for nothing
// at all - but it has to exist because the island is surrounded by sea and until now you could
// drive out onto it as if it were a car park. A surface query that several systems each answer
// for themselves is several systems that disagree at the waterline.
export function surfaceAt(x, z) {
  const halfW = TOWN.width / 2, halfD = TOWN.depth / 2
  const shore = TOWN.shore
  // the grass is the widest thing drawn down the sides of the island - see TOWN.overX
  if (Math.abs(x) > halfW + TOWN.overX) return 'water'
  // the beaches, from the same two ranges the slabs are drawn from
  if (z > TOWN.sandS[1] || z < TOWN.sandN[0]) return 'water'
  if (z > TOWN.sandS[0] || z < TOWN.sandN[1]) return 'sand'
  if (onRoad(x, z)) return 'road'
  return 'grass'
}

// ------------------------------------------------------------------------------- building a mesh
function box(w, h, d, col) {
  return new T.Mesh(new T.BoxGeometry(w, h, d),
    solid(T, { color: col }))
}

// A BOX WHOSE FACES ARE DRAWN ON RATHER THAN PAINTED.
//
// A box face runs 0 to 1 in UV however many metres wide it is, so one shared texture stretched
// over a 16 m roof and an 11 m roof gives two different shingle sizes. These two put that right
// WITHOUT a texture per building: the texture's repeat stays at 1 and the geometry's own UVs are
// multiplied by size / 4, because a tile here is 4 m (32 texels at PPM = 8). The geometry is
// already unique per box - box() makes a new BoxGeometry each call - so this costs nothing but
// the twenty-four numbers it rewrites.
//
// Face order in a BoxGeometry is +x, -x, +y, -y, +z, -z, four vertices each, and which pair of
// the box's three dimensions a face spans follows from that. Getting this wrong is quiet: the
// shingles come out stretched one way, which looks like a texture that is simply a bit off.
const FACE_SPAN = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]]   // indices into [w, h, d]
const TILE_M = 4
function tileFaces(geo, dims, which) {
  const uv = geo.attributes.uv
  for (const f of which) {
    const [iu, iv] = FACE_SPAN[f]
    const su = dims[iu] / TILE_M, sv = dims[iv] / TILE_M
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
  }
  uv.needsUpdate = true
}
// THE COLOUR IS IN THE TEXTURE, so the material's own colour stays white: MeshToonMaterial
// multiplies map by color, and a mid-tone texture over a mid-tone colour comes out near black.
function drawnBox(w, h, d, map, which, tag) {
  const geo = new T.BoxGeometry(w, h, d)
  tileFaces(geo, [w, h, d], which)
  const m = new T.Mesh(geo, solid(T, { map }))
  // WHAT IT IS, so a check can ask the town what it drew instead of inferring it from a colour.
  if (tag) m.userData.drawn = tag
  m.userData.tileM = TILE_M
  return m
}
const TOP = [2], SIDES = [0, 1, 4, 5]
// `position` on an Object3D is a GETTER, not a plain field - Object.assign(mesh,{position:v})
// throws "cannot assign to read only property". It has to be set through the vector it returns.
const at = (m, x, y, z) => { m.position.set(x, y, z); return m }

// ONE BUILDING. Two or three stacked slabs rather than one, because a single box reads as a
// shipping container from this angle - the step where the upper floor is set back is what makes
// it read as a building, and it costs one extra box.
function building(n, w, d, dist, atZ = 0) {
  const g = new T.Group()
  // the district decides how tall it may be; everywhere that does not say gets the old 1 to 3
  const span = (dist && dist.floors) || [1, 3]
  const floors = span[0] + (n >>> 3) % (span[1] - span[0] + 1)
  const h = 2.9 + floors * 1.9
  // THE BUILDING CASTS TOO. Every prop on this island had a shadow and the buildings - the
  // tallest things on it - had none; the dark bands on the road beside them were their own unlit
  // sides, not anything they threw. Added here rather than at the call site because this is where
  // the height exists: the call site has the footprint and not the height, and reaching for `h`
  // there is how three checks went red at once.
  const wall = pick(dist.wall, n)
  const roof = pick(dist.roof, n >>> 5)
  const kind = buildingKind(n, atZ)    // the street decides, not the hash alone

  // BRICK ON ABOUT A QUARTER OF THEM. His lineup has a brick wall with the courses drawn in and
  // ours were all flat stucco; a town where every wall is brick is a different town, so it is a
  // minority and it is hashed, which means the same building is brick every time you drive past.
  const brick = (n >>> 27) % 8 === 0
  const brickCol = pick(BRICK_COLS, n >>> 15)
  const shell = brick ? drawnBox(w, h, d, brickTex(brickCol), SIDES, 'brick')
                      : box(w, h, d, wall)
  g.add(at(shell, 0, h / 2, 0))
  g.userData.h = h
  g.userData.roofKind = (n >>> 9) % 3 === 0 ? 'shingle' : 'tar'
  g.userData.wallKind = brick ? 'brick' : 'stucco'
  if (brick) g.userData.brickCol = brickCol

  // THE ROOF IS A THIRD OF WHAT YOU SEE from this camera, so it carries a third of the character.
  // Flat with a parapet, or pitched - and a town with only one of them reads as a housing estate.
  if ((n >>> 9) % 3 === 0) {
    // pitched: two slabs leaning at each other. Three boxes is the cheapest ridge that reads.
    const rh = 1.1 + (n >>> 13) % 2 * .5
    for (const sgn of [-1, 1]) {
      const sl = at(drawnBox(w + .5, .4, d * .56, shingleTex(roof), TOP, 'shingle'), 0, h + rh * .5, sgn * d * .26)
      sl.rotation.x = sgn * .5
      g.add(sl)
    }
    g.add(at(box(w + .6, .3, .4, roof), 0, h + rh, 0))
  } else {
    g.add(at(drawnBox(w + .5, .4, d + .5, tarTex(roof), TOP, 'tar'), 0, h + .2, 0))
    // a parapet, so a flat roof has an edge rather than being a lid
    for (const [ox, oz, bw, bd] of [[0, d / 2, w + .5, .3], [0, -d / 2, w + .5, .3],
                                    [w / 2, 0, .3, d + .5], [-w / 2, 0, .3, d + .5]])
      g.add(at(box(bw, .55, bd, wall), ox, h + .6, oz))
    // what lives on a flat roof: a tank, a vent, an aircon box - the things that stop every roof
    // in the town being the same rectangle of tile
    const stuff = (n >>> 21) % 4
    if (stuff === 0) g.add(at(box(1.3, 1.1, 1.3, '#8f98a6'), w * .22, h + 1.0, d * .18))
    else if (stuff === 1) { g.add(at(box(1.6, .8, 1.0, '#9aa3b0'), -w * .2, h + .85, 0)); g.add(at(box(.3, .7, .3, '#6d7684'), -w * .2, h + 1.5, 0)) }
    else if (stuff === 2) g.add(at(box(.5, 1.6, .5, '#b4593f'), w * .3, h + 1.2, -d * .2))
  }

  if ((n >>> 11) & 1) {
    // AND IT IS ROOFED THE SAME WAY AS THE REST OF THE BUILDING. This was always felt, so a
    // house with a shingled pitch had a flat felt box sitting on top of it in a different
    // material - two roofs on one building that disagreed about what the building was.
    const uh = 2.4
    const pitched = (n >>> 9) % 3 === 0
    const upper = (pitched ? shingleTex : tarTex)(roof)
    g.add(at(box(w * .6, uh, d * .6, wall), 0, h + uh / 2 + .4, 0))
    g.add(at(drawnBox(w * .6 + .4, .4, d * .6 + .4, upper, TOP, pitched ? 'shingle' : 'tar'), 0, h + uh + .55, 0))
  }

  g.add(at(box(w + .1, .25, d + .1, TRIM), 0, 2.55, 0))

  // THE WINDOWS, AND SOME OF THEM ARE ON AFTER DARK. sky.js has named "the lit windows" as a
  // consumer of its night value since the day it was written, and there were none: every window
  // in the town was a Lambert band that went black with the walls, so the only lit things at
  // night were the neon and the street lamps. A town where nobody is in is a town nobody lives in.
  //
  // About half the buildings, chosen from the same hash as everything else, so a street has lit
  // and dark windows rather than a uniform glow - and the SAME building is lit every night, which
  // is what makes it a place rather than a flicker.
  const litWindows = (n >>> 23) % 100 < 46
  for (let f = 0; f < floors; f++) {
    const y = 3.1 + f * 1.9
    // A PANE EVERY 2.2 m, so the band reads as windows rather than as a stripe. The texture
    // repeats along the wall; the mesh count is exactly what it was.
    const bw = w * .78
    const mat = litWindows ? WINDOW.lit : WINDOW_DARK
    const band = new T.Mesh(new T.BoxGeometry(bw, .9, d + .2), mat)
    g.add(at(band, 0, y, 0))
  }

  // THE GROUND FLOOR IS WHERE A BUILDING SAYS WHAT IT IS, and it is the part nearest the camera.
  // A shop gets a glass front and a striped awning; a house gets a door and a stoop; a block gets
  // neither. In the reference's street frames it is the awnings and the shopfronts that carry the
  // whole row - a town of plain stucco boxes is a model of a town.
  if (kind === 0 || kind === 1) {
    // SHOP: dark glass across the front, a door, and an awning over it
    g.add(at(box(w * .82, 1.5, .12, '#2b4a66'), 0, 1.6, d / 2 + .06))
    g.add(at(box(.7, 1.9, .14, pick(['#8a4a3a', '#3a5a8a', '#2f6b4a'], n >>> 7)), w * .3, 1.0, d / 2 + .07))
    const aw = pick(['#d8484a', '#e8973a', '#2f7fd8', '#4aa35c'], n >>> 19)
    const awn = at(box(w * .9, .16, 1.5, aw), 0, 2.9, d / 2 + .55)
    awn.rotation.x = -.26
    g.add(awn)
    // the stripes: three thin bars in off-white across the awning, which is what makes it an
    // awning rather than a coloured plank
    for (let i = -1; i <= 1; i++) {
      const st = at(box(w * .12, .18, 1.5, '#f2ece0'), i * w * .28, 2.9, d / 2 + .55)
      st.rotation.x = -.26
      g.add(st)
    }
  } else if (kind === 2) {
    // HOUSE: a door, two steps, and a porch light
    g.add(at(box(.85, 2.0, .14, '#6b4a33'), 0, 1.0, d / 2 + .07))
    g.add(at(box(1.6, .2, .7, '#c8c2b4'), 0, .1, d / 2 + .35))
    g.add(at(box(1.3, .2, .5, '#c8c2b4'), 0, .3, d / 2 + .25))
    g.add(at(box(.22, .3, .22, '#f3e2a8'), .8, 2.2, d / 2 + .1))
  } else if (kind === 3) {
    // GARAGE or depot: one big shutter door
    g.add(at(box(w * .55, 2.3, .14, '#8d949e'), 0, 1.15, d / 2 + .07))
    for (let i = 0; i < 4; i++)
      g.add(at(box(w * .55, .08, .16, '#6f767f'), 0, .5 + i * .55, d / 2 + .08))
  }
  return g
}

// -------------------------------------------------------------------------------------- the town
// WHAT IS SOLID, AND HOW A CAR FINDS IT.
//
// Every building's footprint goes into a grid of buckets as it is placed. A car asks only the
// bucket it is in and its eight neighbours, so the cost of a collision test does not depend on how
// big the town is - which matters, because the town is 600 by 300 metres and a per-frame scan of
// every building would be most of the frame.
//
// 24 m cells: comfortably wider than the widest building, so a footprint never spans more than the
// four cells its corners fall in.
const CELL = 24
const SOLID = new Map()
const key = (i, j) => i * 100000 + j
function addSolid(x, z, w, d) {
  const b = { x, z, w: w / 2, d: d / 2 }
  const i0 = Math.floor((x - w / 2) / CELL), i1 = Math.floor((x + w / 2) / CELL)
  const j0 = Math.floor((z - d / 2) / CELL), j1 = Math.floor((z + d / 2) / CELL)
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = key(i, j)
    if (!SOLID.has(k)) SOLID.set(k, [])
    SOLID.get(k).push(b)
  }
}

// PUSH A CIRCLE OUT OF WHATEVER IT IS INSIDE. Returns the shift that frees it, or null.
// A circle rather than the car's own rectangle, and that is a judgement rather than laziness: at 5
// pixels per metre the difference between a 4.2 by 1.9 box and a 1.5 m circle is under half a
// pixel on screen, and a circle cannot wedge itself on a corner the way a rotating box can.
// WHERE THE SEA PUTS YOU BACK. Drive into the water and the car sinks and the game walks you to
// dry land - and it used to step a flat 26 m towards the middle of the island and call that done,
// which is not the same thing as reaching land. Measured by driving off the north shore: the
// rescue left the player on foot at z -304, which surfaceAt calls water. You came out of the sea
// into the sea.
//
// This lived inside main.js, which no check can import, so the only thing holding it was the
// comment above it - and a sweep put the flat 26 m back and nothing failed. It lives here now,
// as a function of a position, because that is what made it testable.
//
// It walks in a step at a time until the ground answers something other than water, gives up at
// the middle of the island (dry by construction), and then goes one street further so you are not
// left standing on the waterline.
// THE WATERLINE IS A WALL WHEN YOU ARE WALKING. A car that drives into the sea sinks and puts you
// ashore; a person who walks in has nothing to stop them, and used to keep going until the land
// was a long way behind. Takes where you were and where the step would put you, and refuses the
// step if it would put you in the water. Lives here rather than in main.js because a check cannot
// import main.js - see dryLandFrom below for the same story.
export const stayAshore = (wasX, wasZ, x, z) =>
  surfaceAt(x, z) === 'water' && surfaceAt(wasX, wasZ) !== 'water'
    ? { x: wasX, z: wasZ, blocked: true }
    : { x, z, blocked: false }

export function dryLandFrom(x, z) {
  const stepX = Math.sign(x) || 1, stepZ = Math.sign(z) || 1
  for (let i = 0; i < 60 && surfaceAt(x, z) === 'water'; i++) {
    z -= stepZ * 8
    if (Math.abs(x) > TOWN.width / 2) x -= stepX * 8
  }
  return { x, z: z - stepZ * 6 }
}

export function pushOut(x, z, r) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL)
  let bx = 0, bz = 0, hit = false
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const list = SOLID.get(key(i + di, j + dj))
    if (!list) continue
    for (const b of list) {
      const dx = x - b.x, dz = z - b.z
      const ox = b.w + r - Math.abs(dx), oz = b.d + r - Math.abs(dz)
      if (ox <= 0 || oz <= 0) continue
      // out along the SHALLOWEST axis - the one that needs the least movement is the face the
      // circle actually came through
      if (ox < oz) bx += Math.sign(dx || 1) * ox
      else bz += Math.sign(dz || 1) * oz
      hit = true
    }
  }
  return hit ? [bx, bz] : null
}
export const solidCount = () => { let n = 0; for (const l of SOLID.values()) n += l.length; return n }

export function buildWorld(scene) {
  // START FROM AN EMPTY REGISTRY. SOLID is module state and nothing used to clear it, so a second
  // call left the first town's boxes in place: three builds gave 10,620 solids instead of 3,540
  // and a push out of a building of 16.2 m instead of 5.4. The game builds once and never noticed
  // - but the check suite builds a town per check, so every check after the first was measuring a
  // world with two or three collision boxes stacked in every wall. It cost one stray pedestrian
  // flung into a building, 1 frame in 30,854, which is exactly the kind of number you talk
  // yourself out of chasing.
  SOLID.clear()
  const parked = []
  const addParked = (x, z, rot, n) => {
    const g = buildCar(pick(PAINT, n >>> 3))
    g.position.set(x, 0, z); g.rotation.y = rot + ((n >>> 13) & 1 ? Math.PI : 0)
    scene.add(g); parked.push({ x, z, a: rot })
  }
  const halfW = TOWN.width / 2, halfD = TOWN.depth / 2
  const southEdge = halfD + TOWN.shore

  const ground = (kind, x, z, w, d, y) => {
    const t = groundTex(kind); t.repeat.set(w / 4, d / 4)
    const m = new T.Mesh(new T.PlaneGeometry(w, d), solid(T, { map: t }))
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z)
    // what this slab IS, so a check can ask the island what it draws and compare that with what
    // surfaceAt says is there. The two disagreed by 40 m once and nothing could see it.
    m.userData.ground = kind
    scene.add(m)
    return m
  }

  // sea all the way out, then the island on top of it
  ground('sea',   0, 0, 2400, 2400, -0.10)
  // THE SAME WIDTH AS EVERYTHING ELSE. These were width + 120, which put 40 m of beach at each
  // corner further out than surfaceAt calls land - visible sand you would sink on. The island is
  // one width now, and the check that compares the query to the slabs is what found it.
  ground('sand',  0, (TOWN.sandS[0] + TOWN.sandS[1]) / 2, TOWN.width + TOWN.overX * 2, TOWN.sandS[1] - TOWN.sandS[0], -0.04)
  ground('grass', 0, 0, TOWN.width + TOWN.overX * 2, TOWN.depth + TOWN.overZ * 2, 0.00)
  ground('sand',  0, (TOWN.sandN[0] + TOWN.sandN[1]) / 2, TOWN.width + TOWN.overX * 2, TOWN.sandN[1] - TOWN.sandN[0], -0.04)

  // the roads, one long slab each, laid over the grass
  for (let c = 0; c <= TOWN.cols; c++) {
    const x = (c - TOWN.cols / 2) * TOWN.pitchX
    ground('road', x, 0, TOWN.road, TOWN.depth + TOWN.overZ * 2, 0.02)
  }
  for (let r = 0; r <= TOWN.rows; r++) {
    const z = (r - TOWN.rows / 2) * TOWN.pitchZ
    const isHwy = Math.abs(z - highwayZ) < .01
    // the same reach as the grass, so a road never stops short of the land it is laid on
    ground('road', 0, z, TOWN.width + TOWN.overX * 2, isHwy ? TOWN.highway : TOWN.road, 0.03)
  }

  // ROAD MARKINGS. The reference's streets carry a double yellow line down the middle and white
  // lane dashes on the wide ones, and ours carried nothing at all - 8.8 m of bare grain, which
  // reads as a car park rather than a road. It is the most visible thing on his tarmac and it was
  // the one thing of his the tarmac did not have.
  //
  // MARKINGS STOP AT JUNCTIONS. Running a solid line through every crossing is what you get for
  // free and it looks wrong immediately - real paint gives way at an intersection. So each line
  // is drawn as the gaps BETWEEN the crossing roads, inset by half the crossing road's own width,
  // and the highway being wider than the rest falls out of that arithmetic instead of being
  // special-cased.
  //
  // Nothing here names a road. The lane dashes appear on anything wide enough to hold two lanes a
  // side, which today is the highway and tomorrow is whatever else gets built wide.
  // LAMBERT, NOT BASIC. Written first with MeshBasicMaterial, which ignores every light in the
  // scene - so the paint sat at full brightness at midnight while the grass beside it was black.
  // Glowing road markings, in the game whose whole identity is the day going round. Caught by
  // reading the material back off the scene rather than by the pixel test, which said "paint
  // darkens" because the downscale was blending it with now-black tarmac and dropping it under
  // my own threshold. An unlit material cannot darken; that answer was the instrument, not
  // the island.
  const paint = (x, z, w, d, col, y) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), solid(T, { color: col }))
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m)
  }
  const YELLOW = '#d7a93c', WHITE = '#d8d4c4'
  const crossZ = [], crossX = []
  for (let r = 0; r <= TOWN.rows; r++) {
    const z = (r - TOWN.rows / 2) * TOWN.pitchZ
    crossZ.push([z, Math.abs(z - highwayZ) < .01 ? TOWN.highway : TOWN.road])
  }
  for (let c = 0; c <= TOWN.cols; c++) crossX.push([(c - TOWN.cols / 2) * TOWN.pitchX, TOWN.road])
  // a run of paint from a to b along one axis, broken wherever a road crosses it
  const runs = (from, to, crossings) => {
    const out = []
    let at = from
    for (const [pos, wide] of crossings.slice().sort((p, q) => p[0] - q[0])) {
      const lo = pos - wide / 2 - 1.2, hi = pos + wide / 2 + 1.2
      if (hi < at || lo > to) continue
      if (lo > at) out.push([at, Math.min(lo, to)])
      at = Math.max(at, hi)
    }
    if (at < to) out.push([at, to])
    return out.filter(([a, b]) => b - a > 2)
  }
  const dashesAlong = (a, b, lay) => {
    for (let t = a; t < b; t += 6) lay(t, Math.min(3.4, b - t))
  }
  for (const [x] of crossX) {
    for (const [a, b] of runs(-TOWN.depth / 2 - TOWN.overZ, TOWN.depth / 2 + TOWN.overZ, crossZ)) {
      for (const off of [-.26, .26]) paint(x + off, (a + b) / 2, .17, b - a, YELLOW, 0.021)
      if (TOWN.road > 11) for (const off of [-TOWN.road / 4, TOWN.road / 4])
        dashesAlong(a, b, (t, len) => paint(x + off, t + len / 2, .15, len, WHITE, 0.021))
    }
  }
  // A GRASS MEDIAN ON THE WIDE ROADS. His highway is two carriageways with a planted strip down
  // the middle, a double yellow either side of IT rather than one down the centre of the tarmac,
  // and the lamps standing in the strip. Ours was one flat sheet of asphalt.
  //
  // MED is 2 m and that is not an aesthetic choice: traffic sits at TOWN.lane / 2 = 2.2 m off the
  // centre line and a car is 1.9 m wide, so its inner flank runs at 1.25 m. A strip wider than
  // 2.5 m would have cars driving through the planting. This one clears them with room to spare,
  // and if the lane width ever changes the arithmetic above is where to look.
  const MED = 2.0
  for (const [z, wide] of crossZ) {
    const med = wide > 11
    const edge = med ? MED / 2 + .3 : .26
    for (const [a, b] of runs(-TOWN.width / 2 - TOWN.overX, TOWN.width / 2 + TOWN.overX, crossX)) {
      for (const off of [-edge, edge]) paint((a + b) / 2, z + off, b - a, .17, YELLOW, 0.031)
      if (med) {
        // the planting itself, laid over the road and broken at every junction like the paint
        const g = groundTex('grass'); g.repeat.set((b - a) / 4, MED / 4)
        const m = new T.Mesh(new T.PlaneGeometry(b - a, MED), solid(T, { map: g }))
        m.rotation.x = -Math.PI / 2; m.position.set((a + b) / 2, 0.05, z)
        m.userData.ground = 'grass'
        scene.add(m)
        for (const off of [-wide / 4, wide / 4])
          dashesAlong(a, b, (t, len) => paint(t + len / 2, z + off, len, .15, WHITE, 0.031))
      }
    }
  }

  // ZEBRA CROSSINGS at every junction approach. His frames have them on all four arms of an
  // intersection and they are the most legible thing on his tarmac after the centre line - thick
  // cream bars, closely spaced, with cars driving over them.
  //
  // They sit in the gap the markings already leave: the paint gives way either side of a crossing
  // road, and this is what goes in that space. Bars run with the traffic, repeated across the
  // road, which is how a real crossing is painted - a pedestrian steps over bar after bar.
  //
  // The crossing spans the road it CROSSES, so an arm of the junction is as wide as the road the
  // pedestrian is walking over, and the highway's arms come out wider than the side streets'
  // without anything here naming either.
  const zebra = (cx2, cz2, acrossX, spanW, depth) => {
    const bar = .62, gap = .52, step = bar + gap
    const n = Math.max(2, Math.floor((spanW - bar) / step))
    const first = -((n - 1) * step) / 2
    for (let i = 0; i < n; i++) {
      const o = first + i * step
      if (acrossX) paint(cx2 + o, cz2, bar, depth, WHITE, 0.022)
      else paint(cx2, cz2 + o, depth, bar, WHITE, 0.032)
    }
  }
  for (const [jx] of crossX) for (const [jz, wide] of crossZ) {
    const halfNS = TOWN.road / 2, halfEW = wide / 2, depth = 3.2, clear = 1.0
    // north and south arms: walking across the north-south road
    for (const sgn of [-1, 1]) zebra(jx, jz + sgn * (halfEW + clear + depth / 2), true, TOWN.road - 1.2, depth)
    // east and west arms: walking across the east-west road
    for (const sgn of [-1, 1]) zebra(jx + sgn * (halfNS + clear + depth / 2), jz, false, wide - 1.2, depth)
  }

  // POWER LINES. Every wide shot of his highway has poles down one side with the wires sagging
  // between them, and they do more for the look than their size suggests: they cross the frame
  // above everything else and give the eye something at a height no building reaches.
  //
  // They go on the WIDE roads - the same width test the lane dashes use - so nothing here names
  // a road, and a town built with two highways gets two sets without anyone editing this.
  //
  // The sag is two segments meeting low in the middle rather than a real catenary. At five pixels
  // to the metre a span is a few pixels tall and the difference does not survive the render; what
  // does survive is that the wire is NOT a straight line between two points, which reads as
  // string rather than cable.
  const POLE = '#6b5847', WIRE = '#2e2b33'
  for (const [z, wide] of crossZ) {
    if (wide <= 11) continue
    const verge = z - wide / 2 - TOWN.pave * .7
    const step = 38, h = 7.4
    const from = -TOWN.width / 2 - TOWN.overX, to = TOWN.width / 2 + TOWN.overX
    let prev = null
    for (let x = from; x <= to; x += step) {
      if (crossX.some(([cx]) => Math.abs(cx - x) < TOWN.road / 2 + 2)) { prev = null; continue }
      const g = new T.Group()
      g.add(at(box(.3, h, .3, POLE), 0, h / 2, 0))
      g.add(at(box(.24, .22, 2.6, POLE), 0, h - .5, 0))
      g.position.set(x, 0, verge)
      scene.add(g)
      if (prev !== null) {
        const span = x - prev, mid = prev + span / 2
        for (const off of [-.9, .9]) {
          // two segments per wire, meeting a little lower in the middle
          for (const half of [-1, 1]) {
            const w = new T.Mesh(new T.BoxGeometry(span / 2, .09, .09),
                                 solid(T, { color: WIRE }))
            w.position.set(mid + half * span / 4, h - .62 - .18, verge + off)
            w.rotation.z = half * .009
            scene.add(w)
          }
        }
      }
      prev = x
    }
  }

  // KERBS AND PAVEMENTS. A pavement is what separates a street from a yard at a glance, and the
  // kerb's bright top edge is the line your eye follows when you are driving fast.
  // The pavement is the largest single surface after the road itself - 480 slabs, 70,000 square
  // units - so its colour sets the temperature of the whole town more than any wall does. It was
  // #9aa0ab, a blue-grey, and that one constant is most of why the island measured cold against
  // the reference. This value is not a taste: it is the reference's own pavement divided by the
  // render factors measured off this game, so it lands on his colour rather than near it.
  const pave = (x, z, w, d) => {
    const m = box(w, .3, d, '#9c9791'); m.position.set(x, .15, z); scene.add(m)
  }
  // every building shadow on the island goes into ONE mesh: fifteen hundred transparent quads
  // cannot batch and have to be sorted against each other every frame, which cost eight frames a
  // second once they were shaped properly. Buildings do not move, so they only need building once.
  beginShadows()
  for (let c = 0; c < TOWN.cols; c++) for (let r = 0; r < TOWN.rows; r++) {
    const bx = (c - TOWN.cols / 2 + .5) * TOWN.pitchX
    const bz = (r - TOWN.rows / 2 + .5) * TOWN.pitchZ
    const b = TOWN.block
    pave(bx, bz - b / 2 - TOWN.pave / 2, b + TOWN.pave * 2, TOWN.pave)
    pave(bx, bz + b / 2 + TOWN.pave / 2, b + TOWN.pave * 2, TOWN.pave)
    pave(bx - b / 2 - TOWN.pave / 2, bz, TOWN.pave, b)
    pave(bx + b / 2 + TOWN.pave / 2, bz, TOWN.pave, b)
    dressBlock(scene, c, r, bx, bz, b, TOWN.pave, addParked, districtAt(bx), x => districtAt(x).name)

    // the block's own buildings: a ring of them round the edge facing the street, with a yard in
    // the middle. A block of solid building reads as a wall; the gap is what makes it a town.
    const n0 = mix(c + 50, r + 50, 3)
    const per = 3 + (n0 % 2)
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < per; i++) {
        const n = mix(n0, side * 17 + i, 91)
        if (n % 9 === 0) continue                 // a gap: an alley, or a lot nobody built on
        const t = (i + .5) / per - .5
        const along = t * (b - 4)
        // A HOUSE IS NOT THE SIZE OF A SUPERMARKET. Every building in the town was within a
        // factor of two of every other - 1,512 of them across TWO distinct widths - because the
        // width came only from how many fit along a side and the depth from a five-value roll.
        // A street of identical boxes reads as a texture however well each box is coloured.
        //
        // The kind already knows what it is: houses sit on the back streets and shops line the
        // highway. So the footprint follows the kind. Houses shrink hard; depots and blocks grow
        // a little, within the margin the gap already allows, so nothing starts overlapping.
        // the block's own z is as good a guide to which street this is as the exact spot
        const kind0 = buildingKind(n, bz)
        // ONLY SHRINK. Growing the depots and blocks by six and ten per cent closed five routes
        // through the town - the driving check found a car that could manage 6.2 m in six
        // seconds. Every gap in this grid was already as tight as it is because something else
        // needed it. Shrinking houses is free; growing anything is not.
        const fit = kind0 === 2 ? { w: .58, d: .68 }        // house: small, on the back streets
                  : kind0 === 3 ? { w: .86, d: .94 }        // depot
                  : kind0 === 4 ? { w: .94, d: 1.0 }        // plain block
                  : { w: 1.0, d: 1.0 }                      // shop: the full frontage
        const w = ((b - 4) / per - 1.6) * fit.w, d = (9 + (n >>> 7) % 5) * fit.d
        const off = b / 2 - d / 2 - 1
        // A SHOPFRONT HAS TO FACE THE STREET. The building model puts its glass, door and awning
        // on its +z face, so the rotation is not "which axis is this side on" - it is which way
        // is OUT of the block. The first version used the same angle for both the east and west
        // rows, which turned half the shops to face the yard: awnings over an empty lawn, and a
        // blank stucco wall presented to everyone driving past. Invisible from inside the block,
        // which is exactly where I happened to be looking.
        let x = bx, z = bz, rot = 0
        if (side === 0) { x += along; z -= off; rot = Math.PI }        // north row faces -z
        else if (side === 1) { x += along; z += off; rot = 0 }         // south row faces +z
        else if (side === 2) { x -= off; z += along; rot = -Math.PI / 2 } // west row faces -x
        else { x += off; z += along; rot = Math.PI / 2 }               // east row faces +x
        // `rot` is now an angle rather than a flag, so "is this turned onto the other axis" has
        // to ask about a quarter turn rather than about truthiness - Math.PI is truthy and does
        // NOT swap width for depth.
        const turned = Math.abs(Math.abs(rot) - Math.PI / 2) < .01
        const bw = turned ? d : w, bd = turned ? w : d
        // AND THE BUILDING IS ACTUALLY TURNED. `rot` was worked out three lines up, written about
        // at length, and then handed only to the SIGN - the building group itself was never
        // rotated, so every shopfront in the town faced +z no matter which side of the block it
        // stood on. Measured: 585 shops, 221 of them facing the nearest street. The comment above
        // describes this exact bug as fixed; it was fixed for the sign and nothing else.
        //
        // The box is built unswapped and then turned, so the world footprint still comes out as
        // bw x bd and matches the solid registered below - swapping AND rotating would turn it
        // twice.
        const g = building(n, w, d, districtAt(x), z)
        g.rotation.y = rot
        g.position.set(x, 0, z)
        // what this building was told to be, so a check can compare it with what it actually
        // drew AND with the solid registered for it. The three are meant to be the same box.
        // TWO BOXES, AND THEY ARE NOT THE SAME BOX NOW THE GROUP TURNS. `building` is how it was
        // built, in its own axes, which is what its children's positions are measured against.
        // `footprint` is how it lands in the world after the quarter turn, which is what the
        // solid below has to match. They were one field while nothing rotated, and a check that
        // compared a child's LOCAL offset against the WORLD footprint was right by accident.
        g.userData.building = { w, d }
        g.userData.footprint = { w: bw, d: bd }
        scene.add(g)
        // THE SHADOW GOES IN THE WORLD, NOT ON THE BUILDING. A building is turned to face its
        // street, and a shadow parented to it turns too - a row of shops facing south threw
        // their shadows north, into the sun. It hangs on its own unrotated group at the same
        // spot instead, so every shadow on the island points the one way the sun does.
        const sh = new T.Group()
        sh.position.set(x, 0, z)
        // HALF THE HEIGHT, because a building is not a lamp post. SUN.long is 2.35, tuned for
        // thin props, and a 6.7 m shop throws sixteen metres of shadow at that rate - across the
        // road and halfway up the next block. Measured against his palette it showed: his road is
        // 28.6% of frame in ONE bucket, ours was split four ways between lit and shadowed, with
        // about 44% of road pixels in shadow against his 7%. The strength was right; there was
        // just far too much of it.
        // the building's own footprint, so a long shop and a square house throw different shapes -
        // and straight into the one batched mesh, because a building never moves
        shadowAt(x, z, bw, bd, g.userData.h * .5)
        scene.add(sh)
        addSolid(x, z, bw, bd)
        // A SIGN ON ABOUT ONE IN FOUR, hung on the face that looks at the street. A town where
        // every shop is lit is a strip; a town where none is, is a housing estate.
        //
        // AND THE DISTRICT CALLED THE STRIP SHOULD BE A STRIP. His night footage is one long
        // frontage of signs, close enough together that the light pools overlap - but it is a
        // commercial strip, not his whole island, and raising the rate everywhere would make the
        // quiet districts into the same thing. So the rate is a property of the district, read
        // from the same table that gives it its walls and its name, and one in four stays the
        // rule for everywhere that is not named after it.
        const lit = litDivisor(districtAt(x))
        if (n % lit === 1) {
          const sw = turned ? d : w
          const sg = neonFor(n >>> 2, sw)
          const outX = side === 2 ? -1 : side === 3 ? 1 : 0
          const outZ = side === 0 ? -1 : side === 1 ? 1 : 0
          const dep = (turned ? w : d) / 2 + .2
          sg.position.set(x + outX * dep, 4.1, z + outZ * dep)
          sg.rotation.y = rot
          scene.add(sg)
        }
      }
    }
  }
  // THE POWER LINE, run down one side of every street. Poles stand just outside the kerb so
  // nothing drives into them, one at every block pitch, each carrying its wires on to where the
  // next one stands. The last pole of a run carries none, because there is nothing to reach.
  //
  // It goes in here rather than in dressBlock because a wire has to know where the NEXT pole is,
  // and a block does not know its neighbours. Laid before the shadows are swept up, so the poles
  // are batched with everything else that never moves.
  //
  // MIDWAY ALONG A BLOCK, NOT AT ITS CORNERS. The first version put them at multiples of the
  // pitch, which is exactly where the cross streets are, and every one landed on tarmac. And it
  // asked surfaceAt for 'land' - a value that function has never returned; it answers grass,
  // road, sand or water. Between the two, not a single pole was built, and the town looked no
  // different. A placement rule has to be told what the ground actually says.
  const plantable = (x, z) => surfaceAt(x, z) === 'grass' && !onRoad(x, z)
  for (let c = 0; c <= TOWN.cols; c++) {
    // ON THE PAVEMENT, NOT PAST IT. A pole set a whole pavement's width out from the kerb plus
    // a little lands where the buildings start, and six of them came up inside one. The kerb
    // runs from road/2 to road/2 + pave; halfway along it is where the lamps and the trees
    // already stand.
    const x = (c - TOWN.cols / 2) * TOWN.pitchX - TOWN.road / 2 - TOWN.pave * .5
    for (let r = 0; r < TOWN.rows; r++) {
      const z = (r - TOWN.rows / 2) * TOWN.pitchZ + TOWN.pitchZ / 2
      if (!plantable(x, z)) continue
      const g = powerPole(mix(c, r, 311), 0, plantable(x, z + TOWN.pitchZ) ? TOWN.pitchZ : 0)
      g.position.set(x, 0, z)
      scene.add(g)
    }
  }
  for (let r = 0; r <= TOWN.rows; r++) {
    const rz = (r - TOWN.rows / 2) * TOWN.pitchZ
    const wide = Math.abs(rz - highwayZ) < .01 ? TOWN.highway : TOWN.road
    const z = rz + wide / 2 + TOWN.pave * .5
    for (let c = 0; c < TOWN.cols; c++) {
      const x = (c - TOWN.cols / 2) * TOWN.pitchX + TOWN.pitchX / 2
      if (!plantable(x, z)) continue
      const g = powerPole(mix(c, r, 707), plantable(x + TOWN.pitchX, z) ? TOWN.pitchX : 0, 0)
      g.position.set(x, 0, z)
      // +PI/2, not -PI/2: the wire is built running along the pole's local +z, and a yaw of
      // -PI/2 sends local +z to world -x - back down the street towards the pole before, where
      // there is already a wire. The next pole is at +x.
      g.rotation.y = Math.PI / 2
      scene.add(g)
    }
  }

  // and sweep up the shadows the props built inside themselves - 1,829 separate transparent
  // meshes that never move, which is seven frames a second of sorting for nothing
  mergeLooseShadows(scene)
  finishShadows(scene)

  // palms along the beach, which is where the reference puts most of its
  for (let i = -26; i <= 26; i++) {
    const n = mix(i + 500, 7, 3)
    if (n % 4 === 0) continue
    const g = palm(n)
    g.position.set(i * 16 + (n % 9) - 4, 0, southEdge + 3 + (n >>> 6) % 7)
    scene.add(g)
  }
  return { halfW, halfD, southEdge, parked }
}
