// MAKING PIXEL ART WITHOUT ANY ART FILES.
//
// Every texture in this game is drawn here, into a small 2D canvas, and handed to three.js with
// NearestFilter. No PNGs, no atlas, no asset pipeline. That is not laziness - it is the same
// decision the world generator makes: a thing's look is a pure function of what it is, so a car
// can be recoloured, a sign can carry any word, and nothing has to be redrawn by hand when a
// shape changes.
//
// THE RULE EVERYTHING HERE OBEYS: one source pixel must land on one screen pixel block. The
// renderer draws at 426x240 (see view.js), so a texture whose pixels are finer than that will be
// filtered down into mush and the whole look collapses. Sprites are therefore authored at the
// size they are actually seen - tens of pixels, not hundreds.

const T = window.THREE

// The palette. Florida at the end of an afternoon: bleached sand, turquoise water, saturated
// paintwork, and shadows that are blue rather than grey - which is most of why the reference
// frames feel warm rather than flat.
export const PAL = {
  // Each list is BASE first, then shades that sit CLOSE to it. The first version spread these
  // wide for contrast and the ground came out as television static - at one texel per screen
  // pixel, a palette that reads as "nice variety" in a swatch reads as noise on a field. Texture
  // is meant to be noticed when you look for it, not before.
  sea:      ['#289099', '#2c9aa3', '#24868c', '#3bacb0'],
  sand:     ['#cab98e', '#d0bf98', '#bfad81', '#d0c3a4'],
  grass:    ['#5f8a45', '#68964b', '#587d40', '#72a252'],
  road:     ['#515061', '#585768', '#4b4a5a', '#616173'],
  // MEASURED OFF HIS SIGN, finally. Earlier attempts found his lit windows and then his night
  // foliage, and I left the neon alone rather than move a constant on a reading I could not
  // trust. A daylight frame has DOT'S DINER on a roadside pylon: 2,953 pixels of one exact
  // colour, #24b5a4. His night strip gave #25b5a5 from 144 pixels months of frames apart - the
  // same colour, so his neon is unlit like ours and the thin sample had been right all along.
  // Ours was #45f2e6, far brighter and far more saturated.
  neonCyan: '#24b5a4',
  neonPink: '#ff4d8d',
  // UNVERIFIED, and left alone on purpose. His cyan was pinned to #24b5a4 off a big flat sign
  // and his pink matches ours already, but no frame gives a clean amber or green SIGN: scanning
  // for a saturated amber returns his yellow cars, and for a saturated green his HUD money text
  // at #a6ee69 - the same colour this game's money was matched to. Guessing from those would be
  // fitting the neon to a taxi.
  neonAmber:'#ffb23f',
}

// a canvas of exactly w x h device pixels, with smoothing OFF at every step
export function sheet(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const x = c.getContext('2d')
  x.imageSmoothingEnabled = false
  return { c, x, w, h }
}

// THE HASH. Same position, same look, every time - so a palm is the same palm when you drive back
// past it, and a before/after screenshot is honest. Never Math.random() in anything that draws.
export function mix(a, b = 0, c = 0) {
  let n = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647
  n = (n ^ (n >>> 13)) * 1274126177
  return (n ^ (n >>> 16)) >>> 0      // unsigned: >>> not >>, or half the values come back negative
}
export const pick = (list, n) => list[mix(n) % list.length]

// Turn a finished canvas into a texture that keeps its edges.
export function tex(sh, repeat) {
  const t = new T.Texture(sh.c)
  t.magFilter = T.NearestFilter      // the one that matters: no blending between texels
  t.minFilter = T.NearestFilter      // and no mipmaps, which would blur the far ground into soup
  t.generateMipmaps = false
  // WRAPPING IS ALWAYS ON, and the first version got this wrong in a way worth recording: it set
  // RepeatWrapping only when a repeat count was passed in. The ground slabs set their own repeat
  // afterwards (a tile is 4 m, so a 220 m road repeats 55 times), and on a CLAMPED texture that
  // does not tile - it stretches the single edge texel across the whole plane. The result renders
  // perfectly happily as a flat grey road, which is exactly what it looked like: not an error,
  // just the speckle silently gone. Default to repeating; clamping is the special case.
  t.wrapS = t.wrapT = T.RepeatWrapping
  if (repeat) t.repeat.set(repeat, repeat)
  t.needsUpdate = true
  return t
}

// Speckle a rectangle with its own palette - the cheapest way to stop a big flat area reading as
// a solid colour. `n` is the hash seed so the same patch of ground always speckles the same way.
export function grain(sh, x0, y0, w, h, cols, n, density = 0.5) {
  const { x } = sh
  x.fillStyle = cols[0]
  x.fillRect(x0, y0, w, h)
  for (let i = 0; i < w * h * density; i++) {
    const m = mix(n, i, 7)
    x.fillStyle = cols[1 + (m % (cols.length - 1))]
    x.fillRect(x0 + (m >>> 8) % w, y0 + (m >>> 17) % h, 1, 1)
  }
}

// WINDOW PANES, because his are windows and ours were a stripe. Every floor of every building
// here was ONE unbroken band of glass the width of the wall - at five pixels to the metre that
// reads as a painted line, not as a row of windows. His have a frame round each pane and a gap
// between them, which is most of what makes his buildings look built.
//
// A TEXTURE, NOT MORE MESHES. Splitting each band into four panes would have added some nine
// thousand boxes to the town for detail that is four pixels wide; one small tile repeated along
// the band costs nothing and says the same thing. 8 x 4 at one pane per tile: glass, with a
// frame down the right edge and along the top and bottom.
export function windowTex(glass, frame, panes = 5) {
  const sh = sheet(8, 4)
  sh.x.fillStyle = frame
  sh.x.fillRect(0, 0, 8, 4)
  sh.x.fillStyle = glass
  sh.x.fillRect(0, 1, 6, 2)
  // AND THE REPEAT, which the first version left out: wrapping was switched on and the count
  // never set, so one pane was stretched the whole width of the wall and the band looked exactly
  // as striped as before. A box face spans 0-1 in UV however wide it is, so the count here is
  // panes per wall rather than panes per metre - close enough across 11 to 16 m frontages.
  const t = tex(sh, panes)
  t.repeat.set(panes, 1)
  return t
}

// GROUND TILES. One texture per surface, tiled across the world. 32x32 at one metre per 8 pixels,
// so a tile is 4 m - small enough that the speckle reads, big enough that the repeat does not.
export function groundTex(kind) {
  const sh = sheet(32, 32)
  // Densities measured by eye against the reference frames rather than chosen: a tenth of the
  // texels carrying a nearby shade is the point where a surface stops being flat and has not yet
  // started being noisy. Grass gets the most because real grass is the least uniform thing here;
  // the sea gets the least because large calm water is most of what the reference's coast shots are.
  if (kind === 'road')       grain(sh, 0, 0, 32, 32, PAL.road,  11, .07)
  else if (kind === 'sand')  grain(sh, 0, 0, 32, 32, PAL.sand,  23, .06)
  else if (kind === 'grass') grain(sh, 0, 0, 32, 32, PAL.grass, 31, .12)
  // PAL.sea is the WATER - the plane you can drive into and sink in. The sky table's `sea` is a
  // different thing with the same name: the renderer's clear colour, the void past the island's
  // edge. Matching his water and editing only the sky moved the horizon and left the sea exactly
  // as it was, and the measurement said so - the colour had not shifted by a single unit. They
  // are kept in step on purpose, so the water meets the horizon without a seam.
  else                       grain(sh, 0, 0, 32, 32, PAL.sea,   43, .04)
  return tex(sh)
}

// THREE COLOURS PER OBJECT, which is the video's whole account of how it lights things:
//
//   "Real pixel art doesn't have smooth shading. Instead, an artist would usually pick around
//    three colors for an object: lit, kind of lit, and shadow, so I made the lighting do the
//    same thing."
//
// Ours had smooth Lambert shading, which is the one thing he says pixel art does not do - a
// curve of a hundred tones where the style wants three. On a 426-pixel frame that difference is
// the difference between a drawing and a render.
//
// three.js has exactly this in MeshToonMaterial: a gradient map, sampled with NEAREST, turns the
// continuous light term into as many steps as the texture has pixels. Three pixels, three tones.
let BANDS = null
export function toonBands(T) {
  if (BANDS) return BANDS
  // shadow, kind of lit, lit - the three he names, as one row of pixels
  // THREE TONES, AND THE THRESHOLDS ARE MEASURED. The values and where they switch are two
  // separate questions, and a three-pixel texture only answers the first - it forces the
  // switches to exact thirds, which is why the first attempt moved every colour in the town.
  //
  // The ground faces the sun and sat in the top band, coming out brighter than the reference.
  // The walls are VERTICAL, so the sun strikes them at an angle, and they dropped into the
  // middle: grass read #7ba84a against a target of #749e45, and a lit wall #cbb89b against
  // #f6e6ca - fifty units of darkness on the biggest surface in the game.
  //
  // So the texture is eight pixels wide holding three distinct values. Still three tones, which
  // is what the video asks for; the extra width only decides WHERE they change, and the top band
  // starts at half light rather than two thirds so that a wall is lit.
  const S = [84, 214, 241]
  const steps = [0, 0, 1, 1, 2, 2, 2, 2]
  const data = new Uint8Array(steps.flatMap(i => [S[i], S[i], S[i]]))
  const t = new T.DataTexture(data, steps.length, 1, T.RGBFormat)
  t.magFilter = T.NearestFilter      // the point of the whole thing: no blending between steps
  t.minFilter = T.NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  BANDS = t
  return BANDS
}

// every solid thing in the town is made with this, so the banding is one decision in one place
export function solid(T, opts) {
  return new T.MeshToonMaterial({ ...opts, gradientMap: toonBands(T) })
}


export const GLYPH = {
  '0': [0b111, 0b101, 0b101, 0b101, 0b111], '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b111, 0b001, 0b111, 0b100, 0b111], '3': [0b111, 0b001, 0b111, 0b001, 0b111],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001], '5': [0b111, 0b100, 0b111, 0b001, 0b111],
  '6': [0b111, 0b100, 0b111, 0b101, 0b111], '7': [0b111, 0b001, 0b010, 0b010, 0b010],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111], '9': [0b111, 0b101, 0b111, 0b001, 0b111],
  '$': [0b011, 0b110, 0b011, 0b110, 0b010], ',': [0b000, 0b000, 0b000, 0b010, 0b100],
  ' ': [0, 0, 0, 0, 0],
  'M': [0b101, 0b111, 0b111, 0b101, 0b101], 'P': [0b111, 0b101, 0b111, 0b100, 0b100],
  'H': [0b101, 0b101, 0b111, 0b101, 0b101], 'K': [0b101, 0b110, 0b100, 0b110, 0b101],
  'E': [0b111, 0b100, 0b110, 0b100, 0b111], 'Y': [0b101, 0b101, 0b010, 0b010, 0b010],
  'S': [0b111, 0b100, 0b111, 0b001, 0b111], 'N': [0b101, 0b111, 0b111, 0b111, 0b101],
  'O': [0b111, 0b101, 0b101, 0b101, 0b111], 'W': [0b101, 0b101, 0b111, 0b111, 0b101],
  'A': [0b111, 0b101, 0b111, 0b101, 0b101], 'T': [0b111, 0b010, 0b010, 0b010, 0b010],
  'D': [0b110, 0b101, 0b101, 0b101, 0b110], 'R': [0b111, 0b101, 0b110, 0b101, 0b101],
  'I': [0b111, 0b010, 0b010, 0b010, 0b111], 'V': [0b101, 0b101, 0b101, 0b101, 0b010],
  // THE REST OF THE ALPHABET, added because "OLD TOWN" drew as "O D TOWN". The table had only the
  // letters the HUD happened to need when it was written, and a missing glyph here renders as a
  // BLANK rather than throwing - so the first district name containing an L silently lost it.
  // A partial alphabet is a bug waiting for its first word.
  'B': [0b110, 0b101, 0b110, 0b101, 0b110], 'C': [0b111, 0b100, 0b100, 0b100, 0b111],
  'F': [0b111, 0b100, 0b110, 0b100, 0b100], 'G': [0b111, 0b100, 0b101, 0b101, 0b111],
  'J': [0b001, 0b001, 0b001, 0b101, 0b111], 'L': [0b100, 0b100, 0b100, 0b100, 0b111],
  'Q': [0b111, 0b101, 0b101, 0b111, 0b011], 'U': [0b101, 0b101, 0b101, 0b101, 0b111],
  'X': [0b101, 0b101, 0b010, 0b101, 0b101], 'Z': [0b111, 0b001, 0b010, 0b100, 0b111],
  '.': [0, 0, 0, 0, 0b010], '-': [0, 0, 0b111, 0, 0], '/': [0b001, 0b001, 0b010, 0b100, 0b100],
  '+': [0, 0b010, 0b111, 0b010, 0], '!': [0b010, 0b010, 0b010, 0, 0b010],
}

// EVERY LETTER THE GAME CAN ACTUALLY SHOW, checked against the table rather than assumed. Any
// word the HUD draws has to be made of these, and this is the list to look at when one comes out
// with a hole in it.
export const missingGlyphs = text =>
  [...text.toUpperCase()].filter(c => !(c in GLYPH))

// THE FONT, LENT TO THE WORLD. The neon signs in props.js have been picking a word since step 5
// and drawing a blank bar, because there was nowhere to get letters from. Now that the alphabet
// is complete they can have it - and they take the HUD's exact glyphs rather than a second set,
// so a word on a shopfront and a word on the HUD are made of the same pixels. Two fonts in a game
// this size is one font too many.
export function drawTextTo(ctx, s, px, py, col, scale = 1) {
  ctx.fillStyle = col
  let cx = px
  for (const ch of s.toUpperCase()) {
    const g = GLYPH[ch]
    if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++)
      if (g[r] & (1 << (2 - b))) ctx.fillRect(cx + b * scale, py + r * scale, scale, scale)
    cx += 4 * scale
  }
  return cx - px - scale
}

// ------------------------------------------------------------------------ DRAWN SURFACES
//
// WHY THIS EXISTS, measured rather than guessed. Robert kept saying his looked more detailed
// while every global number sat within 1.5x of his. So the frame was cut into 8x8 tiles, the
// FLAT ones found (three colours or fewer after a 4-bit quantise - 55.7% of every frame), and a
// ray fired through the middle of a sample of them to ask what surface owned them:
//
//   building roof 35.2%   ground 24.9%   shadow 14.3%   building wall 10.3%
//
// A ROOF IS NOT A LID. The camera looks down at 52 degrees, so roofs are the single largest
// thing in shot, and every one of them was one solid colour - a fifth of the whole frame with
// nothing drawn on it. His diner has a SHINGLED roof in the frame at t=700; his flat roofs have
// seams and gravel. That is the gap, and it is a surface gap, not a palette one: as
// REFERENCE-FRAMES.md puts it, his geometry is 3D like ours and his SURFACES are drawn.
//
// EVERY TEXTURE HERE IS 32x32 AT 8 TEXELS TO THE METRE, which is PPM - one texel per screen
// pixel, the rule at the top of this file - so a tile is 4 m. The caller scales the UV of the
// face it puts this on by size/4, which keeps a shingle the same size on a wide building and a
// narrow one. The colour is BAKED IN rather than multiplied by the material's `color`, because
// a MeshToonMaterial multiplies the two and a mid-grey texture over a mid-grey colour comes out
// black.

// A nearby shade of a hex colour. Deliberately small steps, for the reason PAL gives: at one
// texel per screen pixel a palette that looks like variety in a swatch reads as static.
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >>> 16) & 255, (n >>> 8) & 255, n & 255]
    .map(v => Math.max(0, Math.min(255, Math.round(v * f))))
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
}

const SURFACES = new Map()
const once = (key, make) => { let t = SURFACES.get(key); if (!t) { t = make(); SURFACES.set(key, t) } return t }

// SHINGLES. Courses 4 texels (half a metre) tall, tabs 8 wide, every other course offset by half
// a tab - which is how a real roof is laid and, more to the point, the only thing that stops the
// gaps lining up into one long vertical line down the roof. Each tab takes one of three shades
// from the hash so a course is not a stripe.
export function shingleTex(base) {
  return once('shingle:' + base, () => {
    const sh = sheet(32, 32), { x } = sh
    // THE TONES GO DOWN FROM THE BASE, NEVER UP. They used to straddle it - 1.06, 1.00, 0.93 -
    // and on a PALE roof the light tone has nowhere to go: a cream roof came out as the base
    // colour with a few faint lines scratched into it, which reads as a sketch rather than as
    // tiles. Shingles are in their own shadow anyway, so down is also what they look like.
    const tone = [base, shade(base, .94), shade(base, .88)]
    const gap = shade(base, .78)
    // COURSES OF 8 AND TABS OF 16, not 4 and 8. The first version drew twice as fine, and on a
    // PITCHED slab - which is tilted away from the camera on top of the camera's own 52 degrees -
    // the courses landed under one screen pixel each and the whole roof turned into directional
    // noise. There are no mipmaps here on purpose (see tex), so a texture finer than the screen
    // does not soften, it sparkles. A course is a metre, which is coarse for a real roof and
    // right for a roof you see at eight pixels to the metre.
    for (let row = 0; row * 8 < 32; row++) {
      const y = row * 8, off = (row & 1) ? 8 : 0
      for (let tab = -1; tab * 16 + off < 32; tab++) {
        const x0 = tab * 16 + off
        x.fillStyle = tone[mix(row, tab, 3) % 3]
        x.fillRect(x0, y, 16, 8)
        x.fillStyle = gap
        x.fillRect(x0 + 15, y, 1, 8)       // the cut between two tabs
      }
      x.fillStyle = gap
      x.fillRect(0, y + 7, 32, 1)          // the shadow line under the course above
    }
    return tex(sh)
  })
}

// A FLAT ROOF: felt or gravel, with the seams between the sheets showing. Speckle at the same
// density the ground uses, a seam round the 4 m panel, and one patch in a different shade -
// because the thing that makes a real flat roof read is that it has been mended.
export function tarTex(base) {
  return once('tar:' + base, () => {
    const sh = sheet(32, 32), { x } = sh
    grain(sh, 0, 0, 32, 32, [base, shade(base, 1.08), shade(base, .92), shade(base, 1.03)], 17, .025)
    // SEAMS RUN ONE WAY, because roofing felt comes off a roll. Drawing one at each tile edge in
    // BOTH directions put a noughts-and-crosses grid on every roof in the town - two lines each
    // way is not a texture, it is a drawn grid, and that is exactly what it looked like.
    x.fillStyle = shade(base, .88)
    x.fillRect(0, 0, 1, 32); x.fillRect(16, 0, 1, 32)
    // AND THE MEND, which is what makes a flat roof read as a real one - but faint. At full
    // contrast it was a bright rectangle sitting in the middle of every roof of the same colour,
    // which reads as a mistake rather than as a repair.
    x.fillStyle = shade(base, 1.04)
    x.fillRect(20, 8, 8, 6)
    return tex(sh)
  })
}

// BRICK, which the reference lineup has and this town did not: "a BRICK WALL with individual
// bricks drawn in it; our walls are flat stucco with a window band" (REFERENCE-FRAMES.md, t=476).
// A course is 4 texels and a brick 8, offset by half each course, with mortar a lighter line.
// The bricks vary by a sixth of the hash so a wall is not a weave.
// AND BRICK IS BRICK COLOURED. The first version laid the courses in the district's own stucco
// colour, which on a cream wall is not a brick wall - it is cream blocks, and it measured as
// stipple rather than as anything you would notice. His brick wall is RED. These are the five
// the reference's brick reads as, warm and not bright: a brick wall is a dark mass in the row,
// which is also why only a minority of buildings get one.
export const BRICK_COLS = ['#8c4a3a', '#7a4133', '#9c5a46', '#a06b52', '#6d443c']

export function brickTex(base) {
  return once('brick:' + base, () => {
    const sh = sheet(32, 32), { x } = sh
    const mortar = shade(base, 1.28)
    const tone = [shade(base, 1.05), base, shade(base, .9), shade(base, .97)]
    x.fillStyle = mortar
    x.fillRect(0, 0, 32, 32)
    for (let row = 0; row * 4 < 32; row++) {
      const y = row * 4, off = (row & 1) ? 4 : 0
      for (let b = -1; b * 8 + off < 32; b++) {
        x.fillStyle = tone[mix(row, b, 5) % 4]
        x.fillRect(b * 8 + off, y, 7, 3)   // 1 texel of mortar right and below each brick
      }
    }
    return tex(sh)
  })
}

// ------------------------------------------------------------------ LETTERING ON THE SIDE
//
// From REFERENCE-FRAMES.md, t=700: "A garbage truck with LETTERING ON ITS SIDE." A box truck
// here was a white box, and a white box is the one thing in his frames that always says
// something. This is also, measured, where the remaining colour gap lives: his vivid area is
// 1.48x ours, and the comment in PAL has it right - "the vibrancy is in the SIGNAGE AND THE
// PROPS, not in the building paint".
//
// AT THE SIZE IT IS SEEN. A box truck is 7.4 m long and its side band about 1.6 m, which at 8
// texels to the metre is 59 x 13 - so the texture is drawn at exactly that and the letters are
// the HUD's own 3x5 glyphs at one texel each. Anything finer is gone before it reaches the
// screen; anything coarser and the word will not fit.
const BOARD = '#efe7d2'

export const sideFits = (word, px) => word.length * 4 - 1 <= px - 4

export function sideTex(word, ink, panel, px = 59, py = 13) {
  return once(`side:${word}:${ink}:${panel}:${px}x${py}`, () => {
    const sh = sheet(px, py), { x } = sh
    // THE VEHICLE'S OWN COLOUR BEHIND, AND A LIGHT BOARD ON IT. The first version filled the
    // whole panel cream and put the word on a slightly darker band, which on a cream box truck
    // is invisible except for the band - so every lorry in the town wore a dark stripe down its
    // side and none of them said anything. A sign is a board fixed TO a vehicle, so it has to be
    // drawn as one: the paint, then the board inset from it, then the letters.
    x.fillStyle = panel
    x.fillRect(0, 0, px, py)
    x.fillStyle = BOARD
    x.fillRect(2, 2, px - 4, py - 4)
    x.fillStyle = shade(BOARD, .86)
    x.fillRect(2, py - 3, px - 4, 1)          // a shadow line under the board, so it stands off
    const wide = word.length * 4 - 1
    // A WORD THAT DOES NOT FIT IS NOT DRAWN, the same rule the shopfront signs follow: half a
    // word on the side of a lorry looks like a bug, and there is no room here to shrink into.
    // The rule is a function so a check can ask it the same question the drawing asks - a silent
    // blank board is otherwise indistinguishable from a lorry that simply has nothing to say.
    if (sideFits(word, px)) drawTextTo(x, word, Math.round((px - wide) / 2), Math.round((py - 5) / 2), ink, 1)
    return tex(sh)
  })
}

// WHAT THE LORRIES SAY. Short on purpose, and the limit is not a guess: the narrowest lettered
// board on the island is the bin lorry's at forty texels, which by sideFits holds nine
// characters. 'PALM FREIGHT' was twelve and drew nothing at all.
export const FIRMS = ['KEYS HAUL', 'SUNSHINE', 'GULF CO', 'DELMAR', 'PALM CO', 'BAYSIDE']
export const SANITATION = 'CITY SAN'
