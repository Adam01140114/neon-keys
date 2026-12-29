# Everything the video describes, and whether this game has it

Taken from the transcript of Grenzo's "I Remade GTA 6 as a Retro Game"
(youtube.com/watch?v=J1UWxP6eYUk), chapter by chapter, on 2026-12-26.
Robert asked for all of it: "I want the same missions and cops and everything".

`HAVE` = already in the game. `PART` = partly. `TODO` = missing.

## 1-2. Concept and the retro look

- `HAVE` angled orthographic camera, not straight down - he says looking
  straight down shows only rooftops and the tops of heads
- `HAVE` pixel art done as "fake 2D": real 3D, fixed orthographic camera
- `HAVE` renders at a small resolution and blows it up, every pixel a crisp square
- `HAVE` the camera moves ONE PIXEL AT A TIME so nothing shimmers
- `HAVE` lighting picks three colours per object - lit, kind of lit, shadow
- `HAVE` shadows are PURPLE, not grey, because outside shadows are lit by the blue sky
- `HAVE` every object has its own BLACK OUTLINE - "a big part of the pixel art style"
  (`makeOutline` in `src/view.js`, a depth-based edge pass wired in `src/main.js`)

## 3. Driving

- `HAVE` physics-based car with suspension, tuned between realism and fun

## 4-5. The map and its detail

- `HAVE` a narrow strip of land with a HIGHWAY RUNNING DOWN THE MIDDLE (his Kento,
  from GTA 6's chapter 1), "lived-in, working-class"
- `HAVE` the highway is the town's MAIN STREET, lined with businesses almost the
  whole way: GAS STATIONS, BARS, DINERS
- `HAVE` houses on the BACK STREETS behind the highway (both from `buildingKind`
  in `src/world.js`: 70% shops within `FRONTAGE` of the highway, 60% houses beyond it)
- `HAVE` a TRAILER PARK, one storey
- `HAVE` a DOWNTOWN, 3 to 6 storeys
- `HAVE` a HARBOUR with a row of shops and a FISH HOUSE, on the marina's shore
- `HAVE` trees as 2D SPRITES THAT FACE THE CAMERA, not 3D models

## 6. Vehicles

- `HAVE` a vehicle lineup from normal traffic up to an exotic - six bodies
- `HAVE` every vehicle has health, and the harder you hit, the more it loses
- `HAVE` a damaged car SMOKES and goes slower
- `HAVE` at zero health it CATCHES FIRE and eventually BLOWS UP
- `HAVE` PARTS FALL OFF when enough damage is dealt
- `HAVE` an explosion can set off OTHER CARS - a chain reaction
- `HAVE` a PLANE, and it flies - see mission two
- `HAVE` a couple of hundred cars parked along the kerbs and in the lots
- `HAVE` the nicer a car is, the LESS chance it has of spawning
- `HAVE` each car's colour randomised from a palette for that model

## 7. Traffic and NPCs

- `HAVE` invisible lines down each lane that cars follow
- `HAVE` intersections have CURVED lines for every possible turn (`turnPath` in
  `src/life.js`; cars arc through a corner over 55 frames, never more than 1.6 deg a frame)
- `HAVE` no traffic lights - he decided against them too
- `HAVE` THREE blank bodies (a regular guy, a woman, a bigger person); every part
  drawn in a placeholder colour and repainted per outfit, so a new person is one
  line of text. He ended with 34 townspeople.
- `HAVE` hair, hats and sunglasses as separate pieces attached to the head
- `HAVE` pavements and crossings - a walker follows its block's pavement and crosses
  the road at corners. Doorways are not modelled: people are born on pavements,
  not out of buildings.

## 8-9. Crime, police and weapons

- `HAVE` every crime is worth POINTS; points make stars. Punching a civilian in
  front of someone is 12 points, "just enough for one star".
- `HAVE` a cop who reaches you ARRESTS you if you stand still (BUST.slow / BUST.hold). He
  arrives by car rather than on foot.
- `HAVE` more stars, less grace - they start SHOOTING at three
- `HAVE` aiming quantised to 16 DIRECTIONS; the game shows whichever is
  closest to the cursor
- `HAVE` stars BLINK and then go away if you stay out of sight
- `HAVE` a SIXTH STAR, as in GTA 6: once you hit six the cops never stop looking,
  dead or alive
- `HAVE` player weapons beyond fists - pistol, SMG, shotgun
- `HAVE` a WEAPON WHEEL to switch between them
- `HAVE` muzzle flash, hit markers, screen shake

## 10. Day and night

- `HAVE` a full day and night cycle with a clock running at all times, and a
  full day of ABOUT 20 MINUTES, which is his figure
- `HAVE` street lamps scattered around for the night to look good

## 11. Missions

- `HAVE` a MISSION SYSTEM handling dialogue and objective types, so a new mission
  is relatively easy
- `HAVE` BRIAN, a mission giver you do errands for (GTA 6 chapter 1)
- `HAVE` MISSION ONE - collect rent: knock on a man's door, he takes off in an
  ICE CREAM TRUCK, chase and RAM the van until he gives up and pays
- `HAVE` MISSION TWO - pick up a load of "powdered sugar" at the TRAILER PARK,
  bring it to the SEAPLANE at the end of the pier, FLY across the island and
  drop it on a spot on the beach. The plane steers like a car. The package keeps
  the plane's speed, so you have to release early - "a tiny bit of skill".

## What he says he has NOT done

Expand the map, things to buy, heists and robberies. Not required here.


---

## Progress, 26 December 2026

Done since the transcript was pulled: the points-based wanted system with the
sixth star that never cools, running pedestrians down, stars that blink while
they cool and a HUD that can show all six, the mission system with Brian and
the ice cream truck chase, and a speech banner that fits what it is given.

Next, in order: the vehicle crash system (smoke, fire, explosion, parts, chain
reactions), then weapons and cops that shoot, then the seaplane and mission
two, then the map's districts, then tree sprites and black outlines.

---

## The visual audit, 27 December 2026

Robert said his game looked "more detailed and vibrant" than ours. He was
right, and the first measurement said something false.

**Forty frames of the video were measured** for saturation, distinct colours and
edge density. His came out at ~3,900 distinct colours against our ~140, which
looks like the whole answer. It is not: the frames were measured by downscaling
1920x1080 YouTube video, which blends pixels, and compression adds more. Only
31.7% of adjacent pixels in his frames are identical, and a sample row reads
120,157,74 -> 119,157,74 -> 119,157,75 - one green wobbling by a few units.
Crisp upscaled pixel art would repeat each pixel about 75% of the time.

**Most of that colour count is the encoder.** Matching it would mean adding
noise to imitate YouTube. Saturation, which survives compression, already
matched at 0.31.

What was really different was DENSITY, and all of it is now closed:

| | before | after |
|---|---|---|
| distinct colours on screen | 136 | 180 |
| twelve commonest cover | 73.7% | 69.3% |
| trees in the town | 121 | 439 |
| parked cars | 0 | 170, on driveways |
| roof colours a district | 3-4 | 7 |
| wall colours a district | 3 | 6 |
| building footprint spread | 2.0x | 4.8x |
| back yards | bare lawn | planted |
| car lights | none | one bar each end |
| frame rate | 60 | 60 |

**Each addition was measured, and two had to be paid for.** Three to six things
per yard cost five frames a second, because a tree is an alphaTest quad that
cannot batch; the yards hold fewer things and lean to hedges now. Four lamps a
car cost another five; it is one bar each end now. A colour costs nothing,
which is why the wall and roof palettes were widened last.

### What the street-level comparison found last, and what is left

Every comparison until late on 27 December used an overhead frame from his
lane-editor chapter, where scale is almost impossible to judge. A street-level
frame showed the biggest difference of the whole audit: **his view holds about
60 metres across and ours held 85**, so everything in his game is drawn half
again as large. At 5 px/m a car is twenty pixels and its lights are one; at 7
it is thirty. The scale is 7 now, it costs no frames, and it costs about a
fifth of the forward warning - 1.11 seconds at top speed against 1.38.

Also added from that frame: mailboxes on the kerb, which took a slot in the
frontage mix and so cost nothing.

**Fences are in.** 277 of them, four opaque boxes a block, housing districts
only - a picket at seven pixels per metre is one pixel wide, so pickets as
geometry would be several hundred meshes drawing something nobody can see. One
low rail a side reads as a fence and batches. Measured at 60 frames a second.

Nothing else in his street-level frames is missing. The colours were matched by
measurement, the density gaps are closed, and the framing now matches.

### 28 December: what reading the real transcript changed

Robert said the game "looks nothing like the one from the video" and named two
things: no see-through effect when the car is behind a building, and NPCs with
"no detail at all". He also asked whether I had read the transcript, because
the video explains that he did NOT draw every NPC by hand.

He was right on all three. The full transcript is now `TRANSCRIPT.md`.

- **The see-through effect was not in this file at all.** My transcript pass
  never recorded it, so no check could have missed it. The player is drawn a
  second time in one flat colour with the depth test inverted.
- **The people were boxes.** The outfit table had copied his design and the
  MEDIUM had not: his are drawn pixel art, ours were stacks of flat boxes. They
  are 12x16 sprites now - one texel per screen pixel at 7 px/m - painted from a
  blank body whose parts carry placeholder colours "each with a few shades",
  exactly as 10:25 describes. Jason was three boxes too.
- **The shops are named.** His map plan labels every business; ours read
  DINER / BAR / MOTEL. Fifteen named shops on two-line boards now.
- **The signs were blurry** and nothing caught it: drawn at a hard-coded 5 px/m
  after the camera moved to 7.
- **Every car carried six light meshes.** The bar that replaced four lamps was
  added without deleting them - 2,036 meshes, and the check counted the two
  exact hex values so the leftovers were invisible.
- **Per-model paint palettes**, a taxi (always yellow, roof sign) and a bus.

Still missing from his frames: a garbage truck and a biplane, lettering on the
sides of trucks, and brick as a wall texture.

### 28 December, second pass: resolution, shadows, pop-in

Robert: "its like this one is a werid resolution or smthn... our sahdows are
also weird and things spawn in and out of nowhere." All three were real.

- **The upscale was fractional.** The canvas was CSS-stretched to the window, so
  426 px landed on 820 at 1.925x - one- and two-pixel columns in a pattern that
  crawls. The game draws at 480x270 now (1920x1080 exactly four times over) and
  the upscale is always a whole number, letterboxed. PPM 8 keeps the 60 m frame.
- **Shadows were the wrong shape** - a fixed width whatever the footprint, so a
  long shop and a square house threw the same streak. They are the silhouette of
  the box under the light now. That cost 8 fps, so all 3,271 static ones are one
  mesh; measured back at 59.8.
- **People spawned 11 metres in front of the car.** The ring sampled at 70 m but
  nothing re-checked where they ENDED UP. 0 in-shot spawns over 600 frames now.

### 29 December: the comparison done with numbers

Robert: *"It still doesn't look as cool as the video. Compare multiple
screenshots of the game with our own and have an in depth ranking system to
decide what to improve."* The method and the scoreboard are in
[`RANKING.md`](RANKING.md). What it found, and what it cost to find:

- **A sixth of every frame was clipped white.** Forty surfaces went over 255 in
  full sun. The check that should have caught it scaled the gain by a constant
  read off the ROAD - and the road is flat, so it takes the toon ramp's middle
  band and never the top one. The check was calibrated on the wrong band.
- **A third of every frame was in cast shadow**, because shadows were drawn
  2.35 x height for a sun 23 degrees up while the light that shades the walls is
  58 degrees up. Two files, one sun, never compared. The shadow check tested the
  DIRECTION and never the HEIGHT.
- **The see-through silhouette painted over the car it reveals** - 31% of it -
  because it was drawn last, so the thing in front of it was the car's own body.
  It wore the car's shape on foot, and it never worked behind a tree, because
  trees were `transparent` and so drawn after it.
- **The outline pass was drawing speckle.** Its threshold had been set from one
  reading and a direction rather than from the shape of the curve, and sat on
  the climb instead of the plateau.

**And the lesson that nearly cost a day: put the codec on YOUR side.** His
frames are H.264 and ours are not. Measured raw against his, our local detail
looked SEVENTEEN TIMES short. Encode one of our own frames the way YouTube would
and the same measurement moves from 0.022 to 0.333 against his 0.447 - a gap of
1.2x. Dividing his numbers by a measured inflation factor works for one metric
and drifts across others; it put his significant-colour count 2.4x over ours
where the robust form of the same question said 1.2x. Encode our frames and
compare the two as they are.

---

## 29 December, later: drawing the surfaces

Robert, after the first comparison: *"It still doesn't look as cool as the
video. why is it so hard to just create the same exact looking game?"*

The honest answer, and it is in REFERENCE-FRAMES.md in his own words - he
describes the technique as "combining pixel art and 3D graphics". The geometry
is 3D like ours. The SURFACES are drawn by hand. Ours were flat colours, and no
amount of lighting work fixes a flat colour.

What that cost, measured: cut a frame into 8x8 tiles, find the flat ones (three
colours or fewer - 55.7% of every frame) and raycast through them, and building
ROOFS own 35.2% of them. The camera looks down at 52 degrees, so roofs are the
biggest thing in shot, and every one was a painted lid.

Done since: shingles, felt with seams, brick, lorry lettering, a garbage truck,
a biplane. Edge density went from 1.19x under his to 1.01x, rich tiles from
1.44x to 1.26x. 178 checks and 412 mutations.

The gap that is left is not a surface gap any more. His picture is MORE flat
than ours overall while holding MORE dense tiles - he alternates big quiet areas
with concentrated detail, and we are now evenly covered. That is composition,
and composition is the part a generator does not give you for free: everything
it makes is a little bit different and nothing is special. It is the real answer
to "why is it so hard to make the same exact game" - his world was placed by a
person, one decision at a time, and ours is a hash.
