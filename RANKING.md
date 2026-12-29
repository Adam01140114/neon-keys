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

**The codec is subtracted.** His pixels have been through H.264 and ours have
not, which is not a small effect: one of OUR frames, upscaled 4x, encoded at
CRF 23 and decoded back down the same way, goes from 85 colours to 456. The
measured inflation is **colours x5.36, colours-carrying-99% x3.42, colours per
8x8 tile x1.91, edge x0.92, flat x0.86, saturation x1.00**. Every figure of his
below is divided by it before being compared. Without this step his palette
looks three times richer than it is and the whole ranking is wrong.

**Ours.** The same fourteen places every time - a highway spot and a side-street
spot in each of the seven districts - at 13:00, read through the game's real
render path, outline pass included.

---

## The scoreboard

Reach is how much of the frame the fault touches. Cost is 1 for a constant and
5 for a new system.

| # | What | His | Ours, before | Ours, now | Reach | Cost | State |
|---|---|---|---|---|---|---|---|
| 1 | Pixels with a channel pinned at 255 | 0.8% | **9.5%** | 1.1% | .15 | 1 | **done** |
| 2 | Frame darker than value .34 | 7.1% | **23.8%** | 13.4% | .30 | 1 | **done** |
| 3 | Silhouette painted over the player's own car | - | **31% of it** | 0% | focal | 2 | **done** |
| 4 | Colours carrying 99% of the frame | 122 | 56 | **52** | 1.0 | 4 | open |
| 5 | Vivid area (S>.45, V>.35) | .315 | .153 | **.165** | 1.0 | 3 | open |
| 6 | Colours per 8x8 tile | 5.32 | 3.40 | **3.38** | 1.0 | 4 | open |
| 7 | Green (foliage) share | .256 | - | **.174** | .25 | 2 | open |
| 8 | Edge density | .156 | .101 | **.118** | 1.0 | 3 | open |
| 9 | Distinct colours | 155 | 105 | **94** | 1.0 | 4 | open |
| 10 | Mean value | .550 | .601 | **.562** | 1.0 | 1 | **done** |
| 11 | Saturation | .294 | .262 | **.248** | 1.0 | 3 | open |
| 12 | Warm accent share | .057 | - | **.060** | .06 | - | already his |
| 13 | Scene-to-scene variety (spread of colour count) | x1.85 | x1.45 | x1.45 | all | 5 | open |

### What the first three were

**1. A sixth of the picture was clipped white.** A lit wall takes the ambient
plus the sun through the toon ramp's lit band - 1.295 on red - and a wall is
`#cbc6bd`, so red came out at 263 and the screen returned 255. Forty surfaces
were over. A clipped pixel carries neither colour nor shading, so the brightest
sixth of every frame was flat cream with the detail cut off it. The day sun is
.45 now, which is where a lit wall lands on his `#eeddbb`, the same wall shaded
lands on his `#bbaa99` and the grass on his `#779944` - three surfaces at once,
not a taste.

**2. A third of the picture was in shadow.** Shadows were laid 2.35 x height, a
sun 23 degrees up, while view.js hangs the light at (-.5, 1, .35), which is 58
degrees up and says .61. The strength was never wrong - his shadows drop a
surface by 44.7 levels and ours by 44.4 - there was four times too much of it,
and on tarmac a shadow is the darkest thing in the picture.

**3. The see-through effect was painting the car it reveals.** The silhouette
drew last, so the thing "in front of" it was the player's own car: its body slab
lies behind its own cabin, passed the inverted depth test, and painted the roof
out. 31% of the car, in open daylight, with nothing covering it. On foot it was
worse - the ghost was still the CAR's shape, because it was only ever fitted to
the car.

### What is left, and why it is one problem

Items 4, 5, 6, 8, 9 and 11 are the same fault counted six ways: **his picture is
made of more things.** Two streets of his differ from each other by x1.85 in
colour count; two of ours by x1.45. His frames are 25.6% foliage and ours 17.4%.
His kerbs carry power poles, strung wires, street-name signs, benches, bins,
hydrants and fences; a 26x40 window on one of his cars holds a lit body, a
shaded body, dark glass, a glass highlight and a black outline, where ours holds
a lit body, a shaded body and 1% of glass.

The tone work above is finished and the numbers for it are his. Nothing further
can be squeezed out of the palette: the next move is **more distinct objects per
square metre**, which is content, not constants.

### Ranked, as work

1. **Vegetation** - item 7, the largest single block of missing colour, and the
   cheapest. His streets are lined with trees in several greens plus flowering
   reds; ours carry a palm every few plots.
2. **Street furniture** - poles and wires first, because they cross the whole
   frame and cost four meshes; then street-name signs, hydrants, more benches
   and bins.
3. **Per-object colour** - the glass that is 12% of his car and 1% of ours, and
   the same question asked of buildings and props.
4. **Surface variety** - his ground is asphalt AND tan concrete AND dirt; ours
   is asphalt and grass.
5. **Scene-to-scene variety** - item 13, the dearest, and the one that needs the
   districts to differ in what they are made of rather than in paint.
