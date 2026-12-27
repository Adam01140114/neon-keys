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
