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
- `PART` lighting picks about three colours per object - lit, kind of lit, shadow.
  Ours is a Lambert gradient; his is banded.
- `HAVE` shadows are PURPLE, not grey, because outside shadows are lit by the blue sky
- `TODO` every object has its own BLACK OUTLINE - "a big part of the pixel art style"

## 3. Driving

- `HAVE` physics-based car with suspension, tuned between realism and fun

## 4-5. The map and its detail

- `HAVE` a narrow strip of land with a HIGHWAY RUNNING DOWN THE MIDDLE (his Kento,
  from GTA 6's chapter 1), "lived-in, working-class"
- `TODO` the highway is the town's MAIN STREET, lined with businesses almost the
  whole way: GAS STATIONS, BARS, DINERS
- `TODO` houses on the BACK STREETS behind the highway
- `TODO` a TRAILER PARK tucked away on its own street
- `TODO` a small DOWNTOWN at the top
- `PART` a HARBOUR with a row of shops, a FISH HOUSE, and a MARINA across the water
  (we have a MARINA district, no harbour or fish house)
- `TODO` trees as 2D SPRITES THAT FACE THE CAMERA, not 3D models

## 6. Vehicles

- `PART` a vehicle lineup from normal traffic up to a Bugatti (we have four bodies)
- `HAVE` every vehicle has health, and the harder you hit, the more it loses
- `TODO` a damaged car SMOKES and goes slower
- `TODO` at zero health it CATCHES FIRE and eventually BLOWS UP
- `TODO` PARTS FALL OFF when enough damage is dealt
- `TODO` an explosion can set off OTHER CARS - a chain reaction
- `TODO` a PLANE in the lineup (he added it before it flew)
- `HAVE` a couple of hundred cars parked in driveways and lots
- `TODO` the nicer a car is, the LESS chance it has of spawning
- `HAVE` each car's colour randomised from a palette for that model

## 7. Traffic and NPCs

- `HAVE` invisible lines down each lane that cars follow
- `TODO` intersections have CURVED lines for every possible turn
- `HAVE` no traffic lights - he decided against them too
- `TODO` THREE blank bodies (a regular guy, a woman, a bigger person); every part
  drawn in a placeholder colour and repainted per outfit, so a new person is one
  line of text. He ended with 34 townspeople.
- `TODO` hair, hats and sunglasses as separate pieces attached to the head
- `PART` an invisible map of every sidewalk, crosswalk and doorway

## 8-9. Crime, police and weapons

- `HAVE` every crime is worth POINTS; points make stars. Punching a civilian in
  front of someone is 12 points, "just enough for one star".
- `HAVE` a cop who reaches you ARRESTS you if you stand still (BUST.slow / BUST.hold). He
  arrives by car rather than on foot.
- `TODO` more stars, less grace - they start SHOOTING
- `TODO` guns drawn in 16 DIRECTIONS per body type; the game shows whichever is
  closest to the cursor
- `HAVE` stars BLINK and then go away if you stay out of sight
- `HAVE` a SIXTH STAR, as in GTA 6: once you hit six the cops never stop looking,
  dead or alive
- `TODO` player weapons beyond fists - a pistol and others
- `TODO` a WEAPON WHEEL to switch between them
- `TODO` muzzle flash, hit markers, screen shake

## 10. Day and night

- `PART` a full day and night cycle with a clock running at all times.
  His full day is ABOUT 20 MINUTES; ours is 8.
- `HAVE` street lamps scattered around for the night to look good

## 11. Missions

- `HAVE` a MISSION SYSTEM handling dialogue and objective types, so a new mission
  is relatively easy
- `HAVE` BRIAN, a mission giver you do errands for (GTA 6 chapter 1)
- `HAVE` MISSION ONE - collect rent: knock on a man's door, he takes off in an
  ICE CREAM TRUCK, chase and RAM the van until he gives up and pays
- `TODO` MISSION TWO - pick up a load of "powdered sugar" at the TRAILER PARK,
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
