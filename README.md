# Neon Keys

A retro top-down crime driver, built to match the art direction of Grenzo's
*"I Remade GTA 6 as a Retro Game"* (`youtube.com/watch?v=J1UWxP6eYUk`).

The style is matched deliberately — a look is not owned. The trademarked
furniture is not: no Grand Theft Auto branding, no Rockstar marks, no Jason and
Lucia, no Vice City. This is its own town.

## Play it

    node tools/serve.mjs          # then open http://127.0.0.1:5599
    node tools/serve.mjs 5610     # or any other port

Both checked from cold rather than assumed: the server prints its address,
serves `index.html`, `src/main.js` and `style.css`, and hands the modules back
as `text/javascript` - the wrong type there would break the game and nothing
else would say why. Loaded through a freshly started one: 3,540 solid objects,
22 cars, $1,250, watchdog clean. A different port is a different origin and so
a different save, which is why that run starts fresh.

| | |
|---|---|
| drive | `W A S D` or the arrow keys |
| start a street sprint | `R` |
| handbrake / slide | `Space` |
| in and out of a car, and take a mission from Brian | `E` |
| aim, and fire | the mouse |
| the weapon wheel | hold `Q` |
| the map | `Tab` |
| the garage | `G` |
| sound on and off | `M` |
| menu, or back out of the map or garage | `Esc` |

Get out, walk to any car — traffic, parked, or a police car — and press `E`.
If somebody sees you take it you get a star, and the stars only cool down
while nothing can see you.

## Putting it online

Every path in the game is relative, so it drops onto GitHub Pages (or any
static host) in a subfolder with nothing to change. GitHub Pages serves a
project site from `/<repo>/`, never the root, so an absolute path would be
invisible locally and fatal there.

Checked by serving the whole game from `/NeonKeys/` and playing it, not by
reading the HTML and concluding the paths look relative. A different origin is
also a fresh save, so that run is what a stranger following a link actually
gets: $1,250, the first-minute lesson, 3,540 solid objects, 22 cars, the street
lamps lit at nine in the evening and the coastline on the minimap.

That run also claimed a clean console, which it was not. Re-checked from a
subfolder in a brand new tab, so the buffer was genuinely empty, and the load
turned out to be printing hundreds of warnings: `flatShading` was being set on
every MeshLambertMaterial, which three.js r128 ignores. Removed - the faceted
look comes from the box geometry, and the frame is pixel for pixel what it was.

So the claim is true now, in the strong form and checked the way it should have
been the first time - a brand new tab, so the buffer provably holds only this
load. With `?watch` the console carries exactly one line, the watchdog saying
it is on. Without it, a plain load the way a player opens the game, the console
is empty. Not "no errors seen": nothing printed at all.

    gh repo create NeonKeys --public --source=. --push
    # then Settings -> Pages -> Deploy from branch -> main / root

Creating a public repository under somebody's account is theirs to decide, so
these are written down rather than run.

## How it is put together

| file | |
|---|---|
| `src/view.js` | the 426x240 frame, the fixed 3/4 orthographic camera, and the pixel snap |
| `src/pixels.js` | every texture, drawn into a canvas from a position hash — there are no art files |
| `src/world.js` | the island, the street grid, the blocks and the buildings |
| `src/props.js` | palms, lamps, hedges, neon, and the cast shadows |
| `src/car.js` | the car's boxes, and the handling model |
| `src/life.js` | traffic and pedestrians, as fixed pools |
| `src/crime.js` | on foot, car theft, the wanted level, the police |
| `src/sky.js` | the day–night cycle and the headlights |
| `src/hud.js` | the HUD, on its own canvas, in a hand-built 3x5 font |
| `tools/serve.mjs` | a dev server that cannot serve you a stale file |

Everything in the world is a pure function of position. There is no
`Math.random()` anywhere: drive away and come back and it is the same town, and
two screenshots differ only by whatever changed between them — which is the
only way an art direction can be judged.

`PLAN.md` has the ten steps, what each frame of the reference established, and
the reasoning behind the decisions that are not obvious.

## What is done, and what is not

Done: the look, driving, the island, the town, props and shadows, traffic and
pedestrians, the HUD, on-foot, car theft, the wanted level, police pursuit, and
the day–night cycle.

Money is earned by GETTING AWAY, not by the crime. Taking a car pays nothing;
losing the police who came for it pays 150 x stars squared, so four stars is
four times two stars rather than twice. The police search the place you were
last seen, so doubling back behind them works and outrunning them works; sitting
still does not.

The beach is slow and the sea takes your car. Crashes damage it and the paint darkens with it. Three real impacts wreck
it and put you on the street - not a game over, because the town is full of
other cars and finding one is the point.

Get boxed in at a standstill with stars up and you are arrested: half your
money, and you are put back on the street. Being clipped at speed is a crash,
not an arrest.

Also done, after a pass through the video's transcript end to end: crimes
priced in POINTS with a sixth star that never cools, pedestrians you can run
down, a MISSION system whose missions are data (Brian, the rent and the ice
cream truck chase, and the sugar run), a SEAPLANE whose dropped load keeps the
plane's speed so you have to let go about seventy metres early, WEAPONS aimed
in sixteen quantised directions with a weapon wheel, police who draw at three
stars, cars that smoke and burn and explode and set each other off, a DOWNTOWN
and a TRAILER PARK that build differently from the rest, thirty-four
townspeople from three blank bodies, cars that curve round corners rather than
snapping, and a black OUTLINE round everything from one depth pass.

Not done, and not pretended otherwise: boats, anything to buy, heists, and
saving. Buildings and other cars are solid; kerbs and palms are not.

WHERE THIS DIFFERS FROM THE VIDEO, and it does: his people are sprites
repainted pixel by pixel from a blank body, and ours are boxes - what was taken
is the arrangement, not the technique. His outlines are per-object; ours come
from one depth pass over the frame, which is the same look by a cheaper route.
His cops arrive on foot at one star; ours arrive by car and then arrest you on
foot. The missions follow his two beat for beat and the dialogue is ours.
`FROM-THE-VIDEO.md` has the full list, line by line.


## Where it got to

Everything the brief asked for is in: a town you drive around at any hour, four
kinds of car that handle differently, stealing, a wanted level that escalates in
kind as well as number, two jobs, a garage that changes how the car drives, a
lock-up that remembers the car you found, a map, phone controls, music, and a
first minute that explains itself.

Verified end to end at night on one run: order matched, delivered with two stars
up for +$1,000, three interceptors at 38.3 m/s, escaped clean. The garage, by
spending in it: $5,000 to $3,100 for a set of tyres, the next set re-priced from
$1,900 to $4,200, plating greyed out as no longer affordable, and the new level
in the save before the overlay closed. The night, by parking at a junction at
ten and looking: lamps and neon lit, windows amber, and a queue of traffic down
the road each with its own headlights on the tarmac - which they ramp into from
nothing at five in the afternoon through a fifth of full beam at seven. Run `npm run check` for the current
count; it has only ever gone up.

Thirteen systems were probed for rules nothing was guarding: break the rule
deliberately, run the suite, see whether anything goes red. Seven came back
clean - the save, the escape payout, the records, the watchdog itself, the
delivery payout, the sprint, the lane spawn. Six did not, and every gap sat
immediately beside a check testing the neighbouring property:

- whether a theft is SEEN, next to a check on how the chase escalates
- the camera's follow, and its pixel snap, in a file whose checks tested neither
- two of the three upgrades doing nothing, next to two checks that both use the engine
- opposing traffic sharing one lane, next to a check that only caught every car on the centre line
- the sun's direction, next to checks on whether shadows exist and how high they sit

A green area is not a covered one. Ask what its checks actually assert, then
probe the thing beside it.

Every check in the suite has been watched failing, bar one. `tools/proven.py`
runs each deliberate regression in `tools/sweep.py` and records which checks it
trips, and it names exactly one that no mutation has ever reached: the check
that the mutations all still have something to grab. That one cannot be reached
by a sweep, because it stands down while a mutation is in the tree - without
that it reddens for every mutation and the whole sweep becomes vacuous. It was
proved by hand instead, and it has since caught a real staleness.

This file used to say that list was empty. It was not, and had not been since
that check learned to stand down; the claim was stronger than the tooling
behind it. A green check that has never been seen to fail is not evidence, and
several in this file turned out to assert nothing when they were finally
pushed.

What matching actually settled on, surface by surface:

| | his | here |
|---|---|---|
| road | `#635b61` | `#625b62` |
| grass | `#749e45` | `#749d45` |
| pavement | `#bfad91` | `#baaa92` |
| sand | `#f4d38f` | `#f6d38f` |
| sea | `#31a49b` | `#31a49a` |
| lit wall | `#f6e6ca` | `#f4e1bf` |
| lit roof | `#ad6546` | `#b66243` |
| window glass | `#2d464e` | `#253d4d` at source |
| neon cyan | `#24b5a4` | `#24b5a4` |
| trim | `#f6eedc` | `#f4efe2`, already right |

Left deliberately unmatched: his neon amber and green, which no frame isolates
(every scan finds his yellow cars or his HUD money instead); his lit windows,
where two night scenes give opposite answers; and his render resolution, which
the video does not carry. Each is argued in AGENTS.md rather than guessed at.

The one difference that is not colour: his blocks are spread out and ours are
dense. It shows three ways - his road fills 28.6% of frame against our 11.2%,
his roofs a far smaller share, and half his frame fits in three colour buckets
where ours needs seven. Matching it would mean a road twenty metres wide and a
different game underneath. It is his level design, not his art direction.

The island was matched to the reference by measurement, not memory. Its frames
draw to a canvas untainted, so the palette comes out as numbers; the same
reading taken off this game puts road, grass, pavement, sand and sea within a
unit or two a channel of his. Two things could NOT be measured - his neon is a
few pixels in a compressed stream and every detector found his windows or his
foliage instead, and his render resolution is gone entirely, with the pixel
grid scoring exactly as randomly placed edges would. Both were left alone and
said so rather than fitted to a number that could not bear it.

The town runs with room to spare. Measured by cloning cars into the visible
frame until the frame budget gives way: it holds 60 Hz with about 308 extra
cars on screen and breaks somewhere before 660, so ordinary play - twenty-two
cars, twenty-six people, a chase and the night lighting - uses roughly a
fourteenth of what the frame can take.

On a phone it asks you to turn it: portrait shows TURN YOUR PHONE over the
dimmed town, landscape plays. Checked at 812 by 375 with the touch pads
measured rather than eyeballed - IN/OUT, SLIDE and MENU are 76 by 52 each and
all three sit inside the viewport, the place name under the minimap is whole,
and the watchdog ran clean.

The phone's controls are proven end to end: a pointer on the left half sets the
left flag and nothing else, the right half the right, both together both, and
every release clears them - checked in the browser on a touch viewport. What
those flags then do is `thumbDrive` in `car.js`, checked headlessly: left -1,
right +1, both brake, and the throttle holds itself.

Every screen has been opened and used, not just looked at: the title, the
street, the map, the garage (by spending in it), and the phone's portrait and
landscape layouts. Every control has been used: each key, each touch pad, and
all five pause-menu buttons - MAP and GARAGE open their screens, MUSIC and
SOUND toggle and the save follows each one, BACK TO THE STREET closes the menu
and the clock starts again. The menu reaches the map and the garage without
knowing a key at all.

Where it stands, measured rather than remembered: every regression in
`tools/sweep.py` is caught, and every check but one has been watched failing.
The exception is the check that reads the sweep's own anchors, which stands
down while a mutation is applied and so cannot be reached by one - it was
proved by hand instead, and `tools/check.mjs` says so beside it.

WHAT THE WATCHDOG IS FOR, and it earned its keep on 26 December: it found three
faults that the whole headless suite and every mutation in it missed. Police cars drove
into the sea while chasing - 332 frames of 753 in one pursuit - because they
were born on dry land and nothing kept them there afterwards. Cars shoved off
their lane by a collision never came back, because a car only moves along its
heading, so 82 of them ended up driving in the grass. And a car that burned to
nothing left the player steering an invisible wreck.

None of those is one system misbehaving. Each is two systems meeting, which is
the one thing a unit check cannot see.

The first ten minutes, played start to finish on a save cleared to nothing:
$1,250 and a title screen with no records on it; the shop asks for a red car
and the town has one; taking it sets the job, puts the drop 230 m away and
earns a star, which brings up DRIVE AWAY FROM WHERE THEY LAST SAW YOU; losing
the police pays $150; the drop pays DELIVERED +$413 CLEAN BEST. $1,813, with
the first records written. Watchdog clean throughout.

Soaked for twelve minutes of continuous driving. Traffic stayed at 22,
pedestrians at 26 and solids at 3,540 in every one of twelve samples - the
pools are fixed and nothing accumulates. The watchdog was clean across 13,387
frames, and the frame rate held to within 7 frames a minute over the whole run.

The heap started at 166 MB and ended at 166 MB, wandering between 160 and 193
on the way. Averaged, the first six minutes sit at 174.3 and the last six at
177.0 - a drift of 2.7 MB, which is 8% of the swing the garbage collector makes
anyway. That is as close to "no leak" as a twelve-minute sample can say.

## Checking it

```
npm run check
```

Forty checks over the parts that have no symptom when they break - the car
tuning, the sprint routes, the chop shop drops, the payouts, the font. They run
headless against a small stub of three.js, so they are fast and need no browser.

There is also a live watchdog: load the game at `?watch` and the same
invariants are asserted ten times a second while you play, with
`window.__watchdog.report()` for the tally. The checks test the pieces; the
watchdog tests the combination, which is where most of the real bugs were.
