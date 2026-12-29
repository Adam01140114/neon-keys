# What is actually different, in order

Robert: *"It still doesn't look as cool as the video. Compare multiple
screenshots of the game with our own and have an in depth ranking system to
decide what to improve."*

"Looks worse" cannot be fixed. This file turns it into numbers, ranks them, and
says which are done.

---

## How the two pictures are compared

**His frames.** Eleven stretches of real gameplay from
`youtube.com/watch?v=J1UWxP6eYUk`, found by building contact sheets of twelve
seeks at a time and throwing out his desktop, his pixel editor, his model
line-ups and his map plans: **t = 300, 420, 440, 520, 545, 578, 700, 720, 1010,
1042**, plus t = 762 kept separately because it is night and would drag every
daylight average down. Each is drawn to a canvas and read as pixels, not looked
at.

**The same size.** His video is 1080p; this game draws at 480x270. His frames
are box-averaged 4:1 down to 480x270 first, which undoes the upscale exactly, so
both sides are measured at one texel per pixel.

**The same ruler.** `tools/look.js` is pasted into his tab and loaded into ours.
A difference in the numbers is then a difference in the pictures, not in the
measuring.

**The codec is put on OUR side instead of subtracted from his.** His pixels have
been through H.264 and ours have not, and that is not a small effect: one of our
frames, upscaled 4x, encoded at CRF 23 and decoded back down the same way, goes
from 85 colours to 456 and from 2.2% of its 8x8 tiles holding eight or more
colours to 33.3%. Dividing his numbers by a measured inflation works for one
metric at a time and drifts badly across them - it put his significant-colour
count 2.4x over ours while the robust version of the same question said 1.2x.
So the final table does the honest thing: every frame of ours is encoded and
decoded the same way before being measured, and the two sides are compared as
they are. The correction factors are kept only where a figure is quoted raw.

This matters more than it sounds. Measured raw against his, our frames looked
seventeen times short of his local detail. Encoded the same way, the gap is 1.2x.
Almost the whole difference was the compression, and a day's work could have
gone into chasing it.

**Ours.** The same fourteen places every time - a highway spot and a side-street
spot in each of the seven districts - at 13:00, read through the game's real
render path, outline pass included.

---

## The scoreboard, measured like for like

Both sides at 480x270, both through the same H.264 encode. Ratio is his over
ours; 1.00 is a match.

| What | His | Ours, start | Ours, now | Ratio now |
|---|---|---|---|---|
| Mean value (brightness) | .550 | .601 | **.558** | **1.00** |
| Foliage share | .256 | .174 | **.262** | **1.00** |
| Saturation | .294 | .262 | **.274** | 1.07 |
| Colour bins over 0.1% of frame | 94.6 | - | **78.7** | 1.20 |
| 8x8 tiles holding 8+ colours | .447 | - | **.361** | 1.24 |
| Vivid area (S>.45, V>.35) | .263 | .153 | **.201** | 1.31 |
| Edge density | .1436 | .101 | **.104** | 1.38 |
| Colours per 8x8 tile | 10.16 | - | **6.79** | 1.50 |
| Distinct colours | 829 | - | **537** | 1.54 |
| Colours carrying 99% of frame | 417 | - | **213** | 1.96 |

Measured raw (no encode, so these are ours against a corrected figure of his):

| What | His | Ours, start | Ours, now |
|---|---|---|---|
| Pixels with a channel pinned at 255 | 0.8% | **9.5%** | **1.1%** |
| Frame darker than value .34 | 7.1% | **23.8%** | **12.6%** |
| Near-black (the outline pass) | 0.30% | **1.25%** | **0.40%** |
| Shadow area | ~7% | **29.8%** | **~12%** |

---

## What was wrong, in the order it mattered

**1. A sixth of the picture was clipped white.** A lit wall took the ambient
plus the sun through the toon ramp's lit band - 1.295 on red - and a wall is
`#cbc6bd`, so red came out at 263 and the screen returned 255. Forty surfaces
were over. A clipped pixel carries neither colour nor shading, so the brightest
sixth of every frame was flat cream with the detail cut off it. The day sun is
.45 now, which is where a lit wall lands on his `#eeddbb`, the same wall shaded
lands on his `#bbaa99` and the grass on his `#779944` - three surfaces at once.

**2. A third of the picture was in shadow.** Shadows were laid 2.35 x height, a
sun 23 degrees up, while view.js hangs the light at (-.5, 1, .35), which is 58
degrees up and says .61. The strength was never wrong - his shadows drop a
surface by 44.7 levels and ours by 44.4 - there was four times too much of it.

**3. The see-through effect was painting the car it reveals.** The silhouette
drew last, so the thing "in front of" it was the player's own car: its body slab
lies behind its own cabin, passed the inverted depth test, and painted the roof
out. 31% of the car, in open daylight, nothing covering it. On foot it was worse
- the ghost was still the CAR's shape. And it never worked behind a TREE at all,
the half of Robert's sentence nobody had tested: trees were marked
`transparent`, which holds a mesh back into the blended queue to be drawn after
everything opaque, so at silhouette time they had not been drawn and could not
be in front of anything.

**4. The outline pass was drawing speckle, not outlines.** Its threshold sat on
the steep part of the curve rather than the plateau, so window bands and sloped
trim each fired a loose black dot and every wall in the town had dotted lines
crawling over it. 1.25% of the frame against his 0.30%.

**5. The streets were bare.** Planting the yards first moved nothing, because a
block's interior is behind its own buildings from this camera. What a street
shows is its kerb. Trees 464 -> 1,277, flowering ones added, canopies widened,
kerb slots 3 -> 5, and 248 power poles with wires strung between them - the one
diagonal in a town built on a grid, and in every street frame he shot.

**6. The shadows were cyan, not purple.** `0x1b2742` has green over red, which
is the opposite side of blue from purple, and the check asked only whether blue
beat red.

---

## What is left

Nothing is more than 1.6x out except the two colour-count metrics, and those two
disagree with the robust version of the same question by enough that they should
not be chased on their own. The remaining honest gaps, in order:

1. **Colours per tile, 1.50x** - his art alternates big flat areas with dense
   detail; ours is more evenly middling everywhere. His frames are MORE flat
   than ours overall (.555 against .519) while holding more rich tiles. That is
   a composition difference, not a palette one.
2. **Edge density, 1.38x** - more distinct objects per square metre, which is
   the same answer as 1.
3. **Vivid area, 1.31x** - more saturated accents: signage, awnings, more of
   his red roofs and flowering trees.
4. **Still missing from his frames entirely**: a garbage truck, a biplane,
   lettering on the sides of trucks, and brick as a wall texture.
