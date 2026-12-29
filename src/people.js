// THE TOWNSPEOPLE, built the way the video builds them.
//
//   "I took Jason's sprite and turned it into a blank body. Instead of its real colors, every
//    part is drawn in its own placeholder color. One for his shirt, one for his arms, one for
//    his shorts, his shoes, and so on. [...] Then the game goes through the body pixel by pixel
//    and paints each part with whatever he's wearing. So a tank top is just his arms painted
//    skin color, and his shorts the same thing. Hair, hats, and sunglasses are separate pieces
//    that get attached to the head. I added three of these blank bodies: a regular guy, a woman,
//    and a bigger person. [...] So now, a new outfit is pretty much just one line of text. And
//    every person in the town is just one of these three bodies with a different configuration,
//    which is how I ended up with 34 different towns people."
//
// Ours are boxes rather than sprites, so there is no pixel-by-pixel repaint. The DESIGN is the
// part worth copying and it survives the change of medium intact: a small number of blank bodies,
// a table of outfits where each person is one line, and hats and hair as separate pieces that go
// on the head. Adding a thirty-fifth person is a line in OUTFITS and nothing else.
//
// A TANK TOP IS ARMS PAINTED SKIN COLOUR. That is his example and it is worth keeping literally:
// there is no `tankTop` flag anywhere here. An outfit that leaves `arms` out gets skin, which is
// the same trick, and it is why this table can describe clothing it was never designed for.

import { pick, sheet, tex } from './pixels.js'
import { PITCH, YAW, PPM } from './view.js'

const T = window.THREE

// THE THREE BLANK BODIES. Proportions only - no colours, because colour is the outfit's job.
export const SHAPES = [
  { key: 'guy',   blank: [
    '....oooo....',
    '...okkkko...',
    '..okkkkkko..',
    '..okhhhhko..',
    '..okheehko..',
    '..oohhhhoo..',
    '...oshhso...',
    '..osssssso..',
    '.oasssssao..',
    '.oasssssao..',
    '.oasssssao..',
    '..ossssso...',
    '..ollllllo..',
    '..olllllo...',
    '..offooffo..',
    '..offooffo..',
  ] },
  { key: 'woman', blank: [
    '....oooo....',
    '...okkkko...',
    '...okkkko...',
    '...ohhhho...',
    '...oheeho...',
    '...ohhhho...',
    '....ohho....',
    '...osssso...',
    '..oassssao..',
    '..oassssao..',
    '...osssso...',
    '...ollllo...',
    '...ollllo...',
    '...olllo....',
    '...offoffo..',
    '...offoffo..',
  ] },
  { key: 'big',   blank: [
    '...oooooo...',
    '..okkkkkko..',
    '.okkkkkkkko.',
    '.okhhhhhhko.',
    '.okhheehhko.',
    '..oohhhhoo..',
    '..osshhsso..',
    '.ossssssso..',
    'oasssssssao.',
    'oasssssssao.',
    'oasssssssao.',
    '.ossssssso..',
    '.ollllllllo.',
    '.olllllllo..',
    '.offoooffo..',
    '.offoooffo..',
  ] },
]
// the blanks, by name, for anything that wants one without walking SHAPES
export const BLANKS = Object.fromEntries(SHAPES.map(s2 => [s2.key, s2.blank]))


export const SKIN = ['#e8b48c', '#c98a5e', '#8c5a3c', '#f0cba6']

// ONE LINE EACH, which is the whole point of the arrangement. shape, then what they are wearing:
//   shirt  - the top. Leave it out and they are in their skin, which is how a vest is made.
//   legs   - trousers or shorts
//   shoes  - and the colour of them
//   hair   - a block on the head; leave it out for a bare head
//   hat    - sits above the hair and hides it
//   specs  - sunglasses, a dark band across the eyes
const OUTFITS = [
  { shape: 'guy',   shirt: '#e85a5a', legs: '#36405c', shoes: '#2a2a30', hair: '#2e2419' },
  { shape: 'guy',   shirt: '#3f8fd8', legs: '#4a4e58', shoes: '#e7e3da', hair: '#4a3522', specs: 1 },
  { shape: 'guy',   shirt: '#f0c93f', legs: '#2f3a52', shoes: '#2a2a30', hat: '#d8452f' },
  { shape: 'guy',   shirt: '#5ac46f', legs: '#6a5c44', shoes: '#4a3522', hair: '#141414' },
  { shape: 'guy',   shirt: '#e7e3da', legs: '#36405c', shoes: '#b9b4a6', hair: '#8a6a3a' },
  { shape: 'guy',   shirt: '#a86fd0', legs: '#2a2f3e', shoes: '#2a2a30', hat: '#2f6fa8' },
  { shape: 'guy',   legs: '#4a7fc0', shoes: '#e7e3da', hair: '#2e2419' },          // vest: no shirt
  { shape: 'guy',   shirt: '#2f6fa8', legs: '#8a8f98', shoes: '#2a2a30', specs: 1, hat: '#e7e3da' },
  { shape: 'guy',   shirt: '#d8452f', legs: '#36405c', shoes: '#4a3522', hair: '#5a4a32' },
  { shape: 'guy',   shirt: '#3aa88a', legs: '#2f3a52', shoes: '#2a2a30', hair: '#141414', specs: 1 },
  { shape: 'guy',   shirt: '#e8a23f', legs: '#5a5f6a', shoes: '#e7e3da', hat: '#3a4252' },
  { shape: 'guy',   shirt: '#6a7fd0', legs: '#6a5c44', shoes: '#4a3522', hair: '#4a3522' },

  { shape: 'woman', shirt: '#e86a9a', legs: '#36405c', shoes: '#e7e3da', hair: '#2e2419' },
  { shape: 'woman', shirt: '#f0c93f', legs: '#c45a7a', shoes: '#2a2a30', hair: '#8a6a3a' },
  { shape: 'woman', shirt: '#5ac4b0', legs: '#2f3a52', shoes: '#e7e3da', hair: '#141414', specs: 1 },
  { shape: 'woman', shirt: '#e7e3da', legs: '#4a7fc0', shoes: '#d8452f', hair: '#a8622f' },
  { shape: 'woman', shirt: '#a86fd0', legs: '#36405c', shoes: '#2a2a30', hair: '#4a3522' },
  { shape: 'woman', legs: '#e8a23f', shoes: '#e7e3da', hair: '#2e2419' },          // vest again
  { shape: 'woman', shirt: '#3f8fd8', legs: '#8a8f98', shoes: '#2a2a30', hat: '#f0c93f' },
  { shape: 'woman', shirt: '#d8452f', legs: '#2a2f3e', shoes: '#b9b4a6', hair: '#141414' },
  { shape: 'woman', shirt: '#6ad0a8', legs: '#6a5c44', shoes: '#4a3522', hair: '#8a6a3a', specs: 1 },
  { shape: 'woman', shirt: '#e8b4d0', legs: '#36405c', shoes: '#e7e3da', hair: '#2e2419', hat: '#e85a5a' },
  { shape: 'woman', shirt: '#4a4e58', legs: '#c45a7a', shoes: '#2a2a30', hair: '#a8622f' },

  { shape: 'big',   shirt: '#4a7fc0', legs: '#36405c', shoes: '#2a2a30', hair: '#141414' },
  { shape: 'big',   shirt: '#e85a5a', legs: '#4a4e58', shoes: '#4a3522', hat: '#2f6fa8' },
  { shape: 'big',   shirt: '#f0c93f', legs: '#2f3a52', shoes: '#e7e3da', hair: '#5a4a32', specs: 1 },
  { shape: 'big',   shirt: '#8a8f98', legs: '#6a5c44', shoes: '#2a2a30', hair: '#2e2419' },
  { shape: 'big',   legs: '#36405c', shoes: '#b9b4a6', hair: '#4a3522' },          // and once more
  { shape: 'big',   shirt: '#3aa88a', legs: '#2a2f3e', shoes: '#4a3522', hat: '#d8452f' },
  { shape: 'big',   shirt: '#e7e3da', legs: '#4a7fc0', shoes: '#2a2a30', hair: '#141414' },
  { shape: 'big',   shirt: '#a86fd0', legs: '#5a5f6a', shoes: '#e7e3da', specs: 1 },
  { shape: 'big',   shirt: '#d8452f', legs: '#36405c', shoes: '#4a3522', hair: '#8a6a3a' },
  { shape: 'big',   shirt: '#2f6fa8', legs: '#6a5c44', shoes: '#2a2a30', hat: '#e7e3da' },
  { shape: 'big',   shirt: '#6a7fd0', legs: '#2f3a52', shoes: '#b9b4a6', hair: '#a8622f', specs: 1 },
]

export const PEOPLE = OUTFITS.length

// the nth townsperson, picked off a hash so the same walker is the same person every run
export const outfitFor = n => OUTFITS[n % OUTFITS.length]

// THE PART-TO-COLOUR TABLE, and the source of truth about what a person is wearing.
//
// This used to be answered by reading the built mesh's children - partOf(g, 'shirt').material.
// That only ever worked because a person WAS a stack of boxes, so the moment they became drawn
// sprites every check that asked about clothing was asking the wrong object. Worse, it would
// have gone on passing against box people that nothing in the game built any more.
//
// A person's clothing is DATA. Ask the data.
export function paintOf(n) {
  return lookOf(outfitFor(n), pick(SKIN, n >>> 17))
}

// the part-to-colour table for one outfit, which is the only thing the painter needs
function lookOf(fit, skin) {
  return {
    shape: fit.shape,
    outline: '#15131a',
    head: skin,
    skin,
    // hat covers hair covers head, which is the order he attaches them in
    crown: fit.hat || fit.hair || skin,
    hat: fit.hat || null,
    hair: fit.hair || null,
    specs: !!fit.specs,
    eyes: fit.specs ? '#1b1b22' : '#2a2018',
    shirt: fit.shirt || skin,     // no shirt means skin: that is his tank top
    arms: fit.arms || skin,
    legs: fit.legs || '#3a4252',
    shoes: fit.shoes || '#2a2a30',
  }
}

// ===================================================================== THE DRAWN BODY
//
// ROBERT: "the character and NPCs look like they have no detail at all compared to the ones in
// the video". He was right, and the comment at the top of this file quietly admitted why: the
// outfit TABLE copied his design, but the MEDIUM did not. His people are drawn pixel art with
// shading and an outline; ours were stacks of flat-coloured boxes, which at this camera read as
// a smudge with a head on it.
//
// This draws the body instead, exactly the way the transcript describes it:
//
//   "Instead of its real colors, every part is drawn in its own placeholder color. One for his
//    shirt, one for his arms, one for his shorts, his shoes, and so on. EACH WITH A FEW SHADES
//    FOR THE LIGHTING. Then the game goes through the body pixel by pixel and paints each part
//    with whatever he's wearing."
//
// So there is ONE blank body per shape, written as a grid of part letters, and painting a person
// is a lookup from letter to colour. A tank top really is arms painted skin colour: the outfit
// leaves `shirt` out and the 's' cells resolve to skin. Nothing here knows what a tank top is.
//
// WHY 12 x 16. At PPM 7 a 2.3 m quad is 16 screen pixels tall, so ONE TEXEL IS ONE PIXEL and the
// art lands on the game's own pixel grid instead of being resampled across it. Drawing at 32 or
// 48 and scaling down would undo the whole retro look - that is the "slap a pixel filter on it"
// mistake he opens the video by rejecting.
// the metre figure is the game's own scale, imported rather than typed: a sprite drawn at a
// different number of pixels per metre than the screen uses is the blurry-sign bug again
const PX = { w: 12, h: 16, metre: PPM }

// the blank bodies. one character per cell:
//   . nothing   o outline   k hair   h head/skin   e eyes   s shirt   a arms
//   l legs      f feet/shoes
// THREE SHADES, which is the lighting rule the video states for every object: "an artist would
// usually pick around three colors for an object: lit, kind of lit, and shadow". The left of the
// body catches the light and the right falls away, so a person reads as round rather than flat.
const LIT = 1.22, DIM = .72
function shade(hex, f) {
  const v = parseInt(hex.slice(1), 16)
  const r = Math.min(255, Math.round(((v >> 16) & 255) * f))
  const g = Math.min(255, Math.round(((v >> 8) & 255) * f))
  const b = Math.min(255, Math.round((v & 255) * f))
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)
}

const BODY_TEX = new Map()

// THE PAINTED BODY AS DATA, before it is a canvas.
//
// Five mutations survived the sweep the day this was written, every one of them mine, and they
// all failed the same way: the checks asked the SOURCE (a regex for `LIT =`), or the OUTFIT
// TABLE, or compared a measurement against the very constant being mutated. None of them asked
// what was actually painted, so flattening the shading or forcing every body to one shape broke
// nothing.
//
// So the painting is a pure function now. It returns the pixels, the canvas is a blit of them,
// and a check can hold the drawn body in its hand.
export function bodyPixels(fit, skin) {
  const look = lookOf(fit, skin)
  const grid = (SHAPES.find(s2 => s2.key === look.shape) || SHAPES[0]).blank
  const paint = {
    o: look.outline, k: look.crown, h: look.head, e: look.eyes,
    s: look.shirt, a: look.arms, l: look.legs, f: look.shoes,
  }
  const out = []
  for (let row = 0; row < PX.h && row < grid.length; row++) {
    const line = grid[row]
    for (let col = 0; col < PX.w && col < line.length; col++) {
      const ch = line[col]
      if (ch === '.') continue
      const base = paint[ch]
      if (!base) continue
      // lit on the left, shadow on the right - three values across the body, never a gradient
      let c = base
      if (ch !== 'o' && ch !== 'e') {
        const half = PX.w / 2
        c = col < half - 1 ? shade(base, LIT) : col > half + 1 ? shade(base, DIM) : base
      }
      out.push({ x: col, y: row, part: ch, c })
    }
  }
  return out
}

function textureFor(fit, skin) {
  const key = JSON.stringify(lookOf(fit, skin))
  if (BODY_TEX.has(key)) return BODY_TEX.get(key)
  const sh = sheet(PX.w, PX.h)
  sh.x.clearRect(0, 0, PX.w, PX.h)
  for (const px of bodyPixels(fit, skin)) {
    sh.x.fillStyle = px.c
    sh.x.fillRect(px.x, px.y, 1, 1)
  }
  const t = tex(sh)
  BODY_TEX.set(key, t)
  return t
}

// JASON, the one the whole system was built from: "I took Jason's sprite and turned it into a
// blank body." So the player is not a special case with its own art - he is a blank body and one
// line of outfit, exactly like the other thirty-four, and he gets every improvement they get.
//
// He was three boxes until now, which is why the player on foot read as a coloured blob while
// the crowd around him had faces.
export function buildHero() {
  // written here rather than as a constant of its own: he is one line of outfit like everybody
  // else, and a separate JASON table would be a second place for his look to drift
  return buildFrom({ shape: 'guy', shirt: '#f0e9d8', legs: '#2d3550', shoes: '#2a2a30', hair: '#3a2b1e' },
                   SKIN[0])
}

// A PERSON AS A CAMERA-FACING QUAD, set up the way the video sets up its trees and characters:
// "2D sprites that face the camera". Same fixed rotation the trees use.
export function buildPerson(n) {
  return buildFrom(outfitFor(n), pick(SKIN, n >>> 17), n)
}

function buildFrom(fit, skin, n) {
  const w = PX.w / PX.metre, h = PX.h / PX.metre
  // cut out rather than blended - see the note on the tree sprite in props.js for what the
  // difference costs: a blended sprite is drawn after the see-through silhouette and so cannot
  // be seen through
  const m = new T.Mesh(new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: textureFor(fit, skin), transparent: false,
                              alphaTest: .5, side: T.DoubleSide }))
  m.rotation.y = YAW
  m.rotation.x = -(Math.PI / 2 - PITCH)
  const g = new T.Group()
  m.position.y = h / 2
  g.add(m)
  g.userData.person = fit.shape
  // WHO THIS IS. A sprite has no parts to interrogate, so it carries its own identity and
  // anything that wants to know what it is wearing asks paintOf(who).
  if (n !== undefined) g.userData.who = n
  return g
}
