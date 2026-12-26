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
  sea:      ['#179aa6', '#1ba4b0', '#139099', '#2ab6bd'],
  sand:     ['#e3d6a9', '#ecdfb5', '#d8ca9c', '#f2e8c6'],
  grass:    ['#3a7a38', '#43863e', '#336d33', '#4d9245'],
  road:     ['#4a4d56', '#51545d', '#44474f', '#5a5e68'],
  kerb:     ['#9aa0ab', '#aeb4bf'],   // concrete, not snow
  line:     '#e8d64a',
  shadow:   'rgba(28,38,66,.38)',
  night:    '#121a2e',
  neonCyan: '#45f2e6',
  neonPink: '#ff4d8d',
  neonAmber:'#ffb23f',
  ink:      '#1b2033',      // the outline every sprite gets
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
  else                       grain(sh, 0, 0, 32, 32, PAL.sea,   43, .04)
  return tex(sh)
}
