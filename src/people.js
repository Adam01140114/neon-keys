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

import { pick } from './pixels.js'

const T = window.THREE

// THE THREE BLANK BODIES. Proportions only - no colours, because colour is the outfit's job.
export const SHAPES = [
  { key: 'guy',   w: .55, h: .95, legs: .50, head: .45, y: .95, shoulder: 1 },
  { key: 'woman', w: .48, h: .92, legs: .54, head: .43, y: .93, shoulder: .92 },
  { key: 'big',   w: .70, h: 1.0, legs: .52, head: .49, y: .97, shoulder: 1.18 },
]
const shapeOf = key => SHAPES.find(s => s.key === key) || SHAPES[0]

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

// ask a built person for one of its parts by name, so nothing has to count children
export const partOf = (g, name) => g.children.find(c => c.userData && c.userData.part === name) || null

// BUILD ONE. Every part comes from the outfit, and anything the outfit does not mention falls
// back to skin - which is how "a tank top is just his arms painted skin colour" works here too.
export function buildPerson(n) {
  const fit = outfitFor(n)
  const s = shapeOf(fit.shape)
  const skin = pick(SKIN, n >>> 4)
  const g = new T.Group()
  // EVERY PART IS NAMED, not numbered. The crowd check read children[1] for the shirt, which
  // was true of the old one-shape walker and became the SHOES the moment the build order
  // changed - it reported four shirt colours in a town of thirty-four outfits. Anything that
  // wants a person's shirt should ask for the shirt.
  const part = (name, w, h, d, y, col) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: col }))
    m.position.y = y
    m.userData.part = name
    g.add(m)
    return m
  }
  part('legs',  s.w * .92, s.legs, .36, s.legs * .5 + .06, fit.legs || skin)
  part('shoes', s.w * .94, .12, .38, .06, fit.shoes || '#2a2a30')
  part('shirt', s.w * s.shoulder, s.h, .4, s.y, fit.shirt || skin)   // bare skin with no shirt
  const headY = s.y + s.h * .5 + s.head * .5 + .04
  part('head',  s.head, s.head, s.head * .94, headY, skin)
  // THE PIECES THAT GO ON THE HEAD, exactly as he describes them: separate, attached, optional.
  if (fit.hair) part('hair', s.head * 1.04, s.head * .34, s.head * .98, headY + s.head * .40, fit.hair)
  if (fit.hat)  part('hat', s.head * 1.22, s.head * .26, s.head * 1.16, headY + s.head * .56, fit.hat)
  if (fit.specs) {
    const sp = part('specs', s.head * 1.02, s.head * .16, .06, headY + s.head * .08, '#20242e')
    sp.position.z = s.head * .5
  }
  g.userData.person = fit.shape
  return g
}
