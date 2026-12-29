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

**A correction to the column this table used to carry.** The "ours" figures
below were first taken through `gl.render(scene, cam)`, which is NOT how the
game draws - it skips the outline pass entirely, so every number came off a
picture no player ever sees. Outlines are black, so dropping them flattered our
saturation and our colour counts and understated our edge density. The harness
is now a file, `tools/boot.js`, which renders through the real two-pass path for
exactly that reason, and the "before" column here was re-taken by stashing the
work and measuring the previous commit through it. Nothing below is carried over
from the old reading.

| What | His | Ours, before | Ours, now | Ratio now |
|---|---|---|---|---|
| Mean value (brightness) | .550 | .556 | **.549** | **1.00** |
| Edge density | .1436 | .1202 | **.1420** | **1.01** |
| Saturation | .294 | .263 | **.266** | 1.10 |
| Colour bins over 0.1% of frame | 94.6 | 72.6 | **83.9** | 1.13 |
| 8x8 tiles holding 8+ colours | .447 | .310 | **.355** | 1.26 |
| Vivid area (S>.45, V>.35) | .263 | .168 | **.176** | 1.49 |
| Colours per 8x8 tile | 10.16 | 6.04 | **6.72** | 1.51 |
| Distinct colours | 829 | 483 | **503** | 1.65 |
| Colours carrying 99% of frame | 417 | 189 | **215** | 1.94 |

Foliage share is not in this table any more: it was matched at 1.00 and nothing
since has touched planting.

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

## Finding out WHERE the flat area was

The ranking above says our frames hold less local detail than his, and says
nothing about where. So the frame was cut into 8x8 tiles, the FLAT ones found -
three colours or fewer after a 4-bit quantise, **55.7% of every frame** - and a
ray fired from the camera through the middle of a sample of them to ask the
scene what surface owned each one:

| What owns a flat tile | Share |
|---|---|
| **Building roof** | **35.2%** |
| Ground | 24.9% |
| Shadow | 14.3% |
| Building wall | 10.3% |

The camera looks down at 52 degrees. Roofs are the single largest thing in shot
and every one of them was one solid colour: a fifth of the whole frame with
nothing drawn on it. That is the answer REFERENCE-FRAMES.md already had in one
sentence - "the GEOMETRY is 3D like ours, but the SURFACES are hand-drawn pixel
art, and ours are flat colours" - with a number on it.

**One false lead on the way, worth recording.** A first pass attributed 13.2% of
flat tiles to a warm circle and I nearly went looking for it. There are 643 of
them, one under every street lamp - and their opacity is zero in daylight. A
raycaster does not know about opacity, so it had been reporting the lamp pools
instead of the ground underneath. Skipping anything drawn at opacity 0 moved
those 13.2% into "ground", where they belonged.

So: shingles on the pitched roofs, felt with seams and a mend on the flat ones,
brick on an eighth of the walls, lettering down the side of every lorry, a
garbage truck and a biplane. Four faults were found by looking rather than by
measuring and each is written into the code where it happened - shingles too
fine to survive a tilted roof, tones that straddled the base colour and left a
pale roof looking scratched, seams drawn in both directions making a grid, and
two lorries whose words were too long for their boards, so the two vehicles his
frames letter were the two saying nothing.

---

## What is left

1. **Vivid area, 1.49x** - saturated accents. His come from signage, awnings and
   paintwork, not from the building colour: "the vibrancy is in the SIGNAGE AND
   THE PROPS, not in the building paint" (REFERENCE-FRAMES.md). This is now the
   largest honest gap.
2. **Colours per tile, 1.51x**, and the two raw colour counts behind it (1.65x
   and 1.94x). These moved the least and they are the ones to trust least on
   their own: they disagree with the robust version of the same question - tiles
   holding 8+ colours, now 1.26x - by more than the gap itself.
3. **We are now LESS flat than he is**: .474 against his .555, having started at
   .537. His picture alternates big flat areas with dense detail and ours is
   more evenly covered. Adding more texture will make this worse, not better;
   what is left is a composition difference, which is about where detail is put
   rather than how much there is.

Nothing from the "missing entirely" list remains: the garbage truck, the
biplane, the truck lettering and the brick are all in.
