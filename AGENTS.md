# Working on Neon Keys

**For whoever picks this up next, including a future me whose context has been
compacted.** Read this before changing anything. It is the decisions that are
not obvious from the code, and the traps that have already cost time here.

The game is a retro top-down crime driver matching the art direction of
Grenzo's *"I Remade GTA 6 as a Retro Game"*. `PLAN.md` says what each frame of
that video actually established. `README.md` says what is done and what is not.

---

## Where the project actually stands

The game is finished and plays end to end: drive, steal, two kinds of job
(chop-shop orders and street sprints), a wanted level that escalates in kind as
well as number - a different unit comes out from three stars - a garage with
three upgrade lines, a lock-up, a map, records, phone controls with thumb
steering, synthesised engine, siren and music, and a first minute that teaches
itself.

And the day-night cycle this is named after, which the list above left out
until somebody checked it line by line: eight minutes to the day, the lamps and
every car's headlights coming up on one shared number at dusk, lit windows, and
neon that only earns the name after dark.

- `npm run check` - the headless checks. Run it and READ the last line.
- `?watch` - the same invariants asserted ten times a second during real play
  (`window.__watchdog.report()`). The checks test the pieces; the watchdog
  tests the combination, and that is where most of the real bugs were.
- The one thing not done, and not mine to do: **it is not published.** Two
  commands in `README.md` put it on GitHub Pages. Creating a public repository
  under somebody's account needs their word, and asking repeatedly is not the
  same as getting it.

**What a player downloads**, measured rather than guessed: 204 KB of this
code and 589 KB of three.js from a CDN. Gzipped, this code is 72.5 KB - of
which **43.2 KB is comments**, because 52% of these files is prose. That is a
deliberate trade and now a measured one: the reasoning lives in the code
because this project has no other home for it, and stripping it would need a
build step the project deliberately does not have. 43 KB against three.js's
589 is 7% of the load. If that ever matters, minify on the way to the host and
leave the source alone.

**How long it takes to open**, on this Mac and on localhost: 52 ms to the
first paint, 688 ms to a ready title screen. The generation arithmetic is 19 ms
of that; the rest is allocating 30,831 real meshes and fetching 589 KB of
three.js. A phone over mobile data will be dominated by that download, not by
the town.

**Do not build a second island in a live page to time it** - the page already
holds one, and a second crashed the tab twice while I was measuring this. Time
it in node against the stub, and say that the number excludes the meshes.

**`tools/sweep.py` used to destroy uncommitted work in `src/`** - it restores
each file with `git checkout --`. A finished traffic fix was wiped by its first
mutation; every check after that failed for that reason rather than because a
mutation was caught, so the run reported a cheerful 23 of 23, and the commit
that followed contained no fix at all - verified, screenshotted, and empty. The
script refuses to start on a dirty `src/` now. **Commit before you sweep**, and
when a report and a diff disagree, believe the diff: `git show --stat HEAD -- src/`.

**A check that reads prose can be talked out of failing.** Every check that
scans source goes through `codeOf`, which strips comments, and a check enforces
that nothing goes round it. Not hypothetical: strip every real `surfaceAt` call
out of `life.js`, leave one comment saying "it calls surfaceAt(x, z) before
placing anything now", and the dry-land check passed. Another was waved through
by the names listed in its OWN comment. This codebase quotes code in its
comments on nearly every screen.

**Played again after the refactors**, since five behaviours moved out of
main.js to be checkable: the job loop pays ("ORDER MATCHED DELIVER IT" ->
"DELIVERED +$480 CLEAN", drop at a real junction), the sea rescue lands you on
sand, the lamps are 0 by day and 0.55 at night through `applyLights`, and
standing in a traffic car throws you 6.01 m clear. Watchdog clean over 375
frames, 3,540 solids, 167 MB.

**The whole loop was played end to end after the grid fix** and every part
fired: stealing a car raised the heat, driving clear paid "ESCAPED +$600 BEST
26S", a matching car gave "ORDER MATCHED DELIVER IT" with the pad at (-238, 0),
delivering paid "DELIVERED +$480 CLEAN", and a six gate sprint paid "SPRINT
DONE +$1,320" with every gate at a real junction. Watchdog clean over 888
frames.

**You can measure the reference instead of remembering it.** The brief was the
video's art style and for ten steps nobody compared the two - I matched the
game against my memory of a video I had watched once. YouTube's frames draw to
a 2D canvas untainted, so the reference's palette can be read as NUMBERS: seek,
pause, drawImage, getImageData, bucket by colour, average each bucket. Do the
same to this game by grabbing the WebGL canvas inside a requestAnimationFrame
(drawImage works there even without preserveDrawingBuffer) and the two palettes
sit side by side. Warmth, red minus blue, on the three surfaces that cover most
of the screen, found every mismatch in one pass. Separate his gameplay from the
real GTA 6 footage and the talking head by fingerprinting his own road and
grass colours - most frames of that video are not his game.

**The stub can only catch what it can tell apart.** It mapped every material
class to one object, so MeshBasicMaterial and MeshLambertMaterial were the same
thing headlessly and no check could ever ask "is this lit?" - which is how road
paint that glowed at midnight got past the whole suite. It also never set `isMesh`
or `parent`, so `scene.traverse(o => o.isMesh)` matched NOTHING (a check
written that way counted zero, found zero faults and passed), and world height
could not be worked out at all, because position.y inside a group is a local
offset. All three fixed. When a check cannot see something, suspect the stub
before you decide the game is fine.

**`npm run check | tail -2 | head -1` can print nothing and tell you nothing.**
Committed a red suite twice now, both times because the pipe that was supposed
to show me the result showed me a blank line and I read the blank line as fine.
Grep for `passed,` instead - it either prints the tally or prints nothing at
all, and nothing at all is obviously wrong in a way that an empty line is not.
The second time, the check that caught it was this file's own rule against live
counts in prose, firing on a sentence I had just written about how thorough the
suite is.

**Re-anchoring a mutation can quietly turn it into a no-op.** Twice in one day.
Renaming a constant orphans the mutations that grabbed it, the anchor check
says so, and the obvious move is to point them at the new text - but the
REPLACEMENT has to still break the thing. Once the new anchor kept the old
trailing characters and invented a hex that exists nowhere; once the shove that
used to push a label off a 240-tall frame now landed it at 239, where it fits.
Both still sat in the list looking like tests. After re-anchoring anything,
run it: a mutation that does not bite is not a test, and the anchor check
cannot tell you that - it only knows the text is present.

**A probe the game overwrites every frame is not a probe.** Measuring the
shadows meant turning them off, so I set `shadowMat.opacity = 0` and compared
frames. It read half a percent three times running. The sky loop writes that
value back from the day table EVERY FRAME, so both of my pictures were the
same picture. Hiding the MESHES gives 16.5%. Before trusting a before/after,
check that the "after" is something the game will leave alone.

**A POSITION IS NOT A HEIGHT WHEN THE THING HAS THICKNESS.** The pavement is
`box(w, .3, d)` at y .15, and that .15 is the box's CENTRE - its top surface is
at .30. Shadows defaulted to .03 and were buried under it; I raised them to .17
and they were still inside the kerb; the lamp pools went to .18 and were still
inside it. Each time the number moved and the thing stayed underground, and
each time an A/B said the gain was tiny and I believed the gain instead of
asking why. .34 and .36 clear the top: light hidden by the kerb went from 4.0%
of a night frame to 0.6%. I read .15 as "the height of the pavement" three
times in one day. Flat things on this island must clear .30, not .15.

**HIS TOWN IS LOWER AND WIDER THAN OURS, AND THAT IS NOT GETTING FIXED - here
is the arithmetic, so nobody has to find it a fourth time.** It has surfaced
three ways: warm roof covers 28% of our frame against 3.8% of his; his road is
28.6% of frame against our 11.7%; half his frame fits in 3 colour buckets where
ours needs 9. All three are one fact - his blocks are spread out and ours are
dense - and every time it looked like a palette problem it was not.

A cell here is 68 m: road 8.8 (13%), pavement 5.2 (8%), block 54 (63%). To put
road at his share it would have to be about TWENTY METRES wide. That is not a
constant to tune. Lane offsets come off TOWN.lane, the median and the lane
dashes exist only on roads wider than 11 m so every street would get both, and
parking, crossings and the feel of driving all move with it. It is his level
design, not his art direction, and the brief was the art.

What WAS done instead: match everything that is genuinely colour and material -
palette, lighting, shadows, markings, roofs, HUD - and say plainly that the
composition differs. A reader comparing screenshots will see it; better they
read why here than assume it was missed.

**His ground is flat and ours is speckled, and the speckle is not the
problem.** A patch of his road read at native resolution with smoothing off is
81% ONE exact colour; the same patch here is 48% its main shade. That looks
like a clear cause for our frame needing nine colour buckets to cover half of
it where his needs three - so I halved the road and grass grain, and the
dominant share moved from 48% to 49%. Nothing. The spread is shadows, roof
variety and above all COMPOSITION: his road fills 28.6% of frame because his
town is low and spread out, ours fills 11.7% because the blocks are dense.
Reverted. Also worth knowing: measuring that patch by upscaling to 1920 first
reported 896 distinct colours where there are 41 - canvas smoothing was
inventing every one of them. Read pixel art at its own resolution.

**A matching ratio is not a matching picture.** The shadows were measured at
0.67 against his 0.68 and reported as a match - and they covered six times as
much of the road as his did. One number about strength says nothing about how
much of the frame is at that strength. What showed it was comparing the whole
HISTOGRAMS: his road sits 28.6% of frame in one bucket, ours was split four
ways between lit and shadowed. When a single ratio agrees, check the shape of
the distribution before believing the picture agrees.

**The video shows his EARLY build too, and it did not poison the palette -
checked, not assumed.** Four seconds before the frame I measured hardest, the
same stretch of road is greybox: flat, untextured, no props. A progression
video mixes builds, and sampling across that is exactly how a palette gets
fitted to something he later threw away. Measured the greybox frame against the
finished ones and they return the SAME colours - #635b61 road, #bfad91
pavement, #739e44 grass - so his palette was settled before the detail was, and
nothing here rests on a frame from the wrong build. Worth re-checking if anyone
samples new timestamps.

**NEVER COMMIT WHILE A SWEEP IS RUNNING - and there is now a hook so you
cannot.** A sweep rewrites a source file, runs the suite, and puts it back.
During that window `git status` is CLEAN, because the sweep restored the file
to whatever was on disk when it started - so `git add -A` stages a live
mutation and nothing warns you. It happened twice: once caught in time, once
not, and a commit went in with every delivery drop pinned to the island's
centre, inside a commit whose message was about finding faults.

sweep.py now writes `.sweep-running` at the repo root and removes it on exit,
and `tools/hooks/pre-commit` refuses while that file exists. Install it in a
fresh clone with `cp tools/hooks/pre-commit .git/hooks/` - hooks are not
version-controlled, so a clone without that step has no guard.

**A DUPLICATED CONSTANT CANNOT BE CAUGHT BY ONE MUTATION.** Having read three
game constants out of their source instead of copying them into checks, I wrote
mutations to prove the point - a taller storey, a crossing moved off the
junction - and both SURVIVED, correctly. Once a check reads the value, the game
and the check move together and nothing fails. That is the check working, not a
gap. Catching a copy needs a PAIR of edits - change the source AND hold the
check still - and the sweep changes one place at a time. Withdraw such
mutations rather than leave them sitting in the list looking like coverage;
this kind of refactor rests on reasoning, and the honest thing is to say so.

**A COPY INSIDE A CHECK IS WORSE THAN A COPY IN THE GAME.** The pavement check
had `PAVE_Y = 0.15` written out - a copy of the slab's position in world.js.
Thicken the kerb and the check measures against the old height while reporting
that everything clears it: a guard that has quietly stopped guarding and still
says OK. Read the value out of the source instead.

That one line carried the SAME bug twice over, because .15 is the pavement's
centre and its surface is .30 - the centre-versus-top confusion that buried the
shadows, repeated inside the check written to catch it. The threshold was half
what it should have been, so a shadow sitting INSIDE the kerb passed.

**TWO NUMBERS IN TWO FILES THAT MUST AGREE IS WHAT A CHECK IS FOR.** Twice in
one pass. The sun: view.js places the directional light, props.js says which
way shadows run, and the z disagreed - every shadow in the game lay on the LIT
side, for as long as there have been shadows, and it looked fine. The ambient:
view.js built its lights from literals including 0xbfd4ff, the blue sky.js
stopped using the moment the island was matched to the reference, so one file
still carried a colour the game had abandoned.

Neither showed. The first because an isometric shadow on the wrong side of a
box is not obvious; the second because apply() overwrites it on frame one. When
the same quantity is written down in two places, do not check that each is
sensible - check that they AGREE, and better, delete one of them.

**THE GAPS ARE NEXT TO THE CHECKS, NOT AWAY FROM THEM.** Four found by
probing, and every one sat beside a check that tested the neighbouring
property. The witness rule: "the chase escalates with the star level" was
checked, whether a theft is SEEN was not. The camera: its pixel snap and its
follow, in a file whose three mutations tested other things. The upgrades: one
check says the shipped tuning is never mutated, another that upgrades do not
compound - both use the engine, neither asks whether an upgrade DOES anything,
and tyres doing nothing survived. Lane discipline: zeroing the offset was
caught (every car on the centre line), flipping one direction was not (two
streams in one lane, head on) - different faults, and only the first was known.

So do not read a green area as a covered one. Ask what the checks there
actually assert, and probe the thing next to it.

**MUTATE A RULE AND SEE IF ANYTHING NOTICES - it is the only way to find what
the suite does not cover.** A green suite tells you nothing about the rules it
never looks at. Picking core mechanics and deliberately breaking them found
three real gaps in one pass: the witness rule (delete the pedestrian half and
you can steal a car in front of a crowd), the camera's follow (pin it at the
origin and the view never moves), and the camera's PIXEL SNAP (drop it and
every edge in the world crawls between frames - the snap is the pixel art).
All three left the whole suite green.

The same pass found save, escape payout, records and the watchdog already well
guarded. Keep those mutations anyway: coverage that is implicit becomes
explicit, and the next person changing the save schema is told.

Best hunting ground is the files with fewest mutations - view.js had three and
gave up two gaps. And probe the WATCHDOG itself: "watchdog clean over N frames"
is worth nothing if note() can quietly swallow every fault.

**His camera MIGHT be closer than ours, and after five attempts I still cannot
measure it.** A blob of his yellow car is 8.1% of frame width against 2.6% for
ours, which looked like a 3x zoom difference and would explain a lot - his road
filling 28.6% of frame, half his frame in three colour buckets, his roofs being
a small share. All of it would be CAMERA, not the town layout I blamed.

It is not a valid comparison. Our cars now have a darker roof, so a yellow
filter catches the body side and not the car; widening the filter caught the
yellow ROAD MARKINGS, which connect across the frame into one long blob; a
tight spatial crop with a not-road filter caught the grass, the trees and the
median. Five instruments, five wrong answers.

The sanity check is worth more than another attempt: at the implied zoom our
frame would cover 28 x 16 m, which is SIX TENTHS OF A SECOND of road at 60 mph.
That is unplayable. A measurement whose conclusion breaks the game is more
likely wrong than the game is. Left alone, and the earlier 2.6% figure should
not be quoted - it measured part of a car.

**A PALETTE SHARE AND A PATCH ANSWER DIFFERENT QUESTIONS.** Most of today's
matching aimed at colours taken from a whole-frame palette - "his walls are
#e2d2b4, 3.5% of frame". That number is an AVERAGE over every wall in shot,
sunlit faces and shaded ones together. Aim a lit surface at it and the lit
faces come out too dark and too yellow, which is exactly what happened: a patch
of one sunlit facade reads #f6e6ca, twenty units bluer than the average that
had been used to set it. Use the frame palette to find WHAT to match and a
patch of one surface to decide WHAT VALUE. The ground colours survived this
because road and grass are mostly lit in both games; the walls did not.

**His lit windows: two samples, opposite answers, so nothing changed.** One
night scene gives #ffb759 on 22 pixels - more orange than our #ffd28a - and
four readings from it agree within three units, which looks like evidence until
you notice all four are the SAME scene sampled four times. Hunting a second,
independent night scene turned up #ffd794 on three pixels, which is essentially
our colour already. One says change it, one says it is right, neither is worth
a constant. Left alone.

Note also what the first measurement of "his windows" actually found: the
brightest warm pixels in a night frame, which were a SIGN. Looking at the frame
is what showed his windows are amber squares, nothing like the near-whites that
scan returned.

**His neon took four attempts, and the answer was in the first one.** Three
detectors found something else: bright-and-saturated found his lit WINDOWS, a
cyan filter on 144 pixels found a sign at #25b5a5, and widening it to 6,575
pixels across eight night frames found his night FOLIAGE - dark teal-greens
that pass any cyan test. I left the constant alone and wrote that a measurement
you cannot trust does not get to move one.

Then a DAYLIGHT frame turned up DOT'S DINER on a roadside pylon: 2,953 pixels
of one exact colour, #24b5a4, agreeing with that 144-pixel night reading to a
single unit - which also proves his neon is unlit, the same at midnight as at
noon. The thin sample had been right; it simply could not carry the weight
alone. Ours was #45f2e6, which is what a cyan looks like when nobody has
checked.

The lesson is not "trust small samples". It is that a reading you distrust is
worth KEEPING rather than discarding - when a better one arrives, agreement
between two independent samples is far stronger than either alone. Look for a
big flat instance of the thing before concluding it cannot be measured.

**Built a fence, measured it, deleted it.** His lots are fenced, so I fenced
the empty lots here: posts and two rails at the dimensions a real fence has,
16 cm and 12 cm. At five pixels to the metre that is eight tenths of a pixel -
1,616 meshes putting THIRTY pixels on screen while standing next to one.
Doubling the timber to 40 cm got it to sixty-four, still nothing you could
point at in a screenshot. Reverted. A thing that is correct and invisible costs
meshes and buys nothing, and the only way I found out was hiding every other
mesh and counting the difference - a pixel test that first told me the fence
filled the whole screen, because hiding meshes does not hide the sky.

**`nk.foot` is where you are on foot; `nk.me` is the car; `nk.you` is just the
district.** Three goes wasted writing `nk.you.x`, getting undefined, and
reading the silence as "the steal is broken" rather than "my probe is wrong".
And a traffic car DRIVES AWAY: teleport beside one, wait even 800 ms, and it is
twenty metres off, well outside the 3.6 m door reach. Tap the key in the same
tick as the teleport. The loop itself is fine - E at 1.2 m gets you in, the
star lands, a police car comes out, and twelve seconds of driving pays the
escape.

**Count the thing, not meshes that could be the thing.** The crossing check
asked "is there a bar left of this junction?" - and the north arm's bars span
either side of the centre line, so they answered for the west arm and dropping
the west arm entirely changed nothing. It also counted zero-width bars, because
3,552 meshes are still 3,552 meshes when they are invisible. Go through the
position the thing must actually occupy, worked out from the same arithmetic
the game uses, and check it has a size.

**A check written to kill a surviving mutation can pass without killing it.**
The markings-give-way logic survived its mutation, so I wrote a check for it,
watched it go green, and committed. It was asking "does this slab CONTAIN the
junction's centre point?" - and the yellow lines sit 0.26 either side of the
road centre and are 0.17 wide, so they contain that point never, under any
circumstances. The check could not have caught anything. Re-running the
mutation is what showed it: green plus SURVIVED means the check is decorative.
Always run the mutation again AFTER writing the check that is supposed to stop
it - writing it is not the same as it working.

**A one-shot string replace proves nothing if the string is not unique.** To
show the unlit-paint check worked I swapped `MeshLambertMaterial({ color: col
})` for the Basic one and watched it go red. It went red on line 156, not line
411: the same text appears twice in world.js and `.replace(x, y, 1)` takes the
first. The check fired, the count was wrong (296 at a height my paint does not
use), and only checking WHICH meshes it named showed the proof had tested a
different bug entirely. Assert the anchor is unique, then read the failure and
make sure it names the thing you broke.

**His colours survive YouTube; his resolution does not.** Colour averages are
robust to compression - a block's mean barely moves - so the palette measured
off the stream is real, and the 480p and 1080p readings agreed to a unit. The
pixel GRID does not survive: scoring where horizontal colour changes fall,
against every plausible upscale factor from 2 to 8, gave a dead flat result -
every candidate scored two thirds of what randomly placed edges would score,
with no peak anywhere. His native render resolution is not recoverable from the
video, and a number invented for it would be decoration. Matched his colours;
left the resolution alone and said so.

**If the number does not move when you change the thing you think it measures,
you are measuring something else.** I was sure the cold colour was the building
walls, warmed every district's stucco, watched the buildings visibly change -
and the measured bucket moved by zero. It was the pavement: 480 slabs, seventy
thousand square units, the biggest surface in the town after the road, and not
a thing I had thought about once. Ask the scene which material is nearest the
colour, weighted by area; do not reason about which it must be.

**`git reset --hard HEAD~1` takes your uncommitted work with it.** Obvious
written down, and I did it anyway: made a throwaway commit to prove a rule
fires, undid it with reset --hard, and lost the two edits to claims.py sitting
unstaged beside it. This is the same accident sweep.py used to cause and that
try.py exists to prevent - performed by hand with the fastest tool available.
Commit what you are keeping BEFORE you make a commit you intend to throw away,
or undo the throwaway with `git reset --soft HEAD~1`, which leaves the tree
alone.

**To test a tool that refuses a dirty tree, put the probe in `shots/`.** It is
already in .gitignore, so a one-entry copy of sweep.py and a try.py pointed at
it leave `git status` empty and the guard lets them run. Found while exercising
try.py's NO CHECK path - a path added this morning and never run, since only
sweep.py's twin had been tested. It works: a mutation that merely breaks the
parser reports "the suite did not run - broken syntax, not a regression"
instead of counting as a catch. A guard that stops you testing the guard is not
a reason to leave the path unrun.

**Never put `&` inside a command you are already running in the background.**
The harness backgrounds it for you and watches THAT process; an inner `&` makes
the wrapper exit 0 at once, so you are told the sweep "completed" seconds after
it started, with 110 mutations still to run and src/ being rewritten under you.
A `git status` in that window shows a random source file modified and a diff
that is already empty again. Commit then and you commit somebody's mutation.
Wait on `pgrep -f sweep.py` instead of trusting that notification.

**There is no way to hand somebody a playable link from this machine.** The
game runs on 127.0.0.1 only. The tailnet that serves the other project on this
Mac is down - `tailscale serve status` cannot reach its daemon - and the
project rules forbid changing those settings, so routing 5599 through it is not
an option even when it is up. The only route to a link somebody else can open
is GitHub Pages, which means creating a public repository under their account.
That is theirs to decide, which is why the two commands sit in the README
unrun. Checked that the Pages path itself works: served from a subfolder, every
asset resolved, the game played.

**Read a console in a tab you have just opened, and count what is there.** The
pane keeps one buffer per tab and drops the oldest when it fills; a long-lived
tab will answer "no errors" while having thrown away thirty thousand messages.
Both halves of that bit here in one day - a clean-looking read that was an
overflow, and then 500 real warnings nobody had seen because the buffer was
always full. A fresh tab makes the count meaningful: the game prints exactly
one line with `?watch` and nothing at all without it, so anything else is new.

**A silent engine is usually a muted save.** `muted` persists in localStorage,
so an M-key press in an earlier test leaves every audio reading at zero for
every run afterwards - master, engine gain, siren, all of it, which looks
precisely like an audio module that was never wired up. Check the save before
concluding anything, and use `audio.state()`, which exists because a screenshot
says nothing about sound.

**One check is listed as never tripped, on purpose.** `proven.py` reports
"every mutation still has something to grab" as unproved, because it stands
down whenever a mutation is applied and a sweep cannot reach a check that is
not running. It was proved by hand instead, with two anchor-text mutations.
Deleting its stand-down to close the gap re-breaks every other mutation in the
list - read the comment on the check before touching it.

**A check that reads the sweep's own anchors must stand down during a sweep.**
Applying a mutation makes that mutation's anchor absent, so the anchor check
went red for every mutation in the list - and a mutation that reddens something
counts as caught. No mutation could report SURVIVED any more, and the sweep
became a machine for printing "all caught". I reported that number as the
project's strongest evidence before noticing. `NK_MUTATING` is set by sweep.py
and try.py; the anchor check steps aside when it sees it. Anything else that
reads tools/ from inside a check needs the same treatment.

**To clear the save, do it from a page on the same origin that is NOT the game**
- `/style.css` serves and will run JavaScript. Clearing from the game's own tab
loses every time: that tab holds the loaded state and `pagehide` writes it back
as you navigate. Closing the other tabs is not enough either, which I proved
twice in one tick by doing exactly that and watching $813 come back. From a
page with no game running there is nothing to write over you.

**You cannot reset the save by clearing it and reloading.** Two mechanisms put
it straight back: `pagehide` calls `save()` as you navigate away, and a running
game autosaves every ten seconds. Clear it in one tab while another has the
game open and the other tab writes over you within ten seconds; clear it and
reload and the departing page writes over you immediately. To see a true first
run: close every tab running the game, clear the save from the one remaining
tab that has NOT been played, then reload it. Verified - money 1250, records
all null, no upgrades, `coached` and `tipped` false.

**There are three ways to the garage, which is three more than I credited.**
The title screen's controls line, the G key, and a GARAGE button in the pause
menu - the last of which also offers MAP. I wrote earlier that the shop was
"unfindable" on a keyboard having looked only at coach.js. Opening the pause
menu for the first time, two corrections later, turned up the third route.
Exercise every screen before writing that a player cannot reach one.

**The static text teaches CONTROLS, never RULES - so check which kind of claim
you are making.** The full inventory of player-facing text in index.html is
short: the title, PRESS TO DRIVE, the controls line, the three touch pads and
their brake hint, GARAGE / BACK TO THE STREET, PAUSED, MUSIC and SOUND, TURN
YOUR PHONE. Every one of them names a key or a button. None of them explains
how the chase cools, or that a wreck is survivable, or what makes a delivery
pay. That is why "the game never told a keyboard player about the garage" was
wrong - the garage is a CONTROL, and the controls line has always listed it -
while "the game never told you how to lose the police" and "WRECKED read as an
ending" are both right, now checked against that inventory rather than assumed.
Before claiming the game never says something, grep index.html; it takes ten
seconds and I skipped it once already.

**The title screen lists every control, and I claimed otherwise.** `<p id="keys">`
in index.html is static and always shown: "W A S D drive - SPACE slide - E in /
out - R sprint - TAB map - G garage - M sound - ESC menu". A note here used to
say the game never told a keyboard player the garage existed. It did, on the
first screen, all along. Adding it to the coach is still worth doing - most
players press PRESS TO DRIVE without reading - but that is a different and much
smaller claim, and I never checked the title screen before making the big one.

**The signature of a slack budget is an actual value of ZERO.** Audited every
numeric tolerance in the suite after finding one: four others, all sound. A
runaway-speed guard at 200 m/s against a real top speed of 45 is a detector,
not a budget. A worst overhang of 0.28 against 0.5 is a measurement near a
meaningful limit. Buying out the garage takes 33 minutes inside a deliberate
8-to-90 band, which is two-sided and so cannot go slack in either direction.
Three pads against a cap of four leaves room for a fourth control on purpose.
What made the push-apart one different is that its count had fallen to ZERO
while its budget stayed at two - the legitimate cases it was written for had
been refactored away. A budget of N with a current count of 0 is N free
violations; that is the thing to look for, not tolerances in general.

**A tolerance set once goes slack when the code moves.** "every push-apart
distance comes from the car" allowed two hard-coded literals, for the
pedestrian and player pushes that used a person's width. Those were refactored
away; the allowance was not. Measured today: ZERO literals against a budget of
two, so the check would have let two in silently. The only way a slack
threshold shows itself is to commit the violation it exists to catch and watch
nothing happen - so do that, not a reading of the source. If the legitimate
case comes back, name the constant rather than raising the number.

**Match wrapped prose by PARAGRAPH, never by line.** Subject and verb land on
different lines in any message wrapped at 80 columns: "A car / following a
slower one ... It / now starts lifting off". A rule requiring both words on one
line looks reasonable and silently stops catching the thing it was written for -
`tools/claims.py` lost its only true positive to exactly that for one commit.
Split on blank lines and search the paragraph.

**A substring is not a mention, a binding or a read.** Four checks here have
passed on one: `/onpointerdown/` matched `onpointerdownDISABLED`,
`/onpointercancel/` found the PADS' binding while the halves' was gone, `/MAP/`
and `/GARAGE/` were satisfied by "TAB MAPLEWOOD   G GARAGES". All four were
green, and all four were found by mutation rather than by reading them. When a
check scans source or text, give the pattern a boundary - `\b`, an `=`, or the
handle that distinguishes the thing from its neighbours - and then mutate it to
be sure.

**When testing whether a check catches something, read EVERY red line, not the
first.** The MAPLEWOOD mutation above came back "caught" - by the anchor check,
because the string it replaced is a sweep anchor. The check actually under test
had sailed straight past it. `npm run check` prints one FAIL line per check;
collect them all before concluding anything.

**The steering halves listen on `#steer .half`, not on `#touch`.** Seven
attempts to verify touch steering went to the wrong element: `#touch` is the
layer, the handlers are on the two halves inside it, and a pointerdown on the
layer reaches nothing. Dispatch to `document.querySelectorAll('#steer .half')`
and the flags move exactly as they should. Read the handler before synthesising
the event for it - the whole saga below was one wrong selector sitting
underneath five different-looking failures.

**Testing touch needs a viewport under 768 px wide, and a control that moves.**
At 812 by 375 the browser emulates no touch device at all - `maxTouchPoints` is
0, `body.touch` is absent and `#touch` is `display:none`, so synthetic
TouchEvents land on a hidden element and the car sits still. 740 by 360 is
landscape AND under the threshold, which gives five touch points and the real
touch layer. Even then the game state will not hold: across six attempts at
measuring touch steering I was on foot, then busted, then in the sea, then had
the menu open, then frozen. Put a CONTROL in the same run - hold W and D by
keyboard and measure it the same way - because when the control does not move
either, the thing you are measuring is the environment.

**A measurement you have never seen MOVE is not a measurement.** This is the
sweep's argument applied to instruments, and it caught three in two ticks, each
of which returned a clean, favourable number while measuring nothing at all:
frames per second pinned at 60 by vsync, `gl.readPixels` returning zeros from a
buffer that is not preserved, and cloned cars scattered outside the camera's
frustum so they were never drawn. Every one of them LOOKED like confirmation.
Before trusting a number, find the condition that changes it - turn the thing
off, break it on purpose, push it past where it should give way. If you cannot
make it move, you are reading your own instrument.

**To find the headroom, load the frame until it breaks - IN the frame.** The
camera covers about 85 by 48 metres, so clones scattered over a few hundred
metres are outside the frustum and cost nothing: the first load test here
reported no change at fifteen times the traffic, and was measuring culling.
Placed inside the visible frame, the town holds its budget to about 308 extra
cars (16.8 ms) and gives way between there and 660 (21.6 ms, about 46 fps). So
ordinary play runs at roughly a fourteenth of capacity. The two runs together
also show the frustum culling works, which nothing else here checks.

**Frames per second is a ceiling, not a measurement.** The game is vsynced, so
a reading of 60 says only "not below 60" - it cannot tell plenty of headroom
from only just coping, and both readings look identical. Sample frame TIMES
over a couple of hundred frames and report the median, the 95th and the worst:
the twenty-two headlights measured 16.6 / 18.5 / 19.8 ms against 16.6 / 18.8 /
19.6 without them, which is noise, so they are free. A median of exactly 16.6
is the vsync interval itself, so even that does not reveal headroom - it proves
only that nothing regressed.

**`gl.readPixels` after the frame returns zeros.** The drawing buffer is not
preserved, so measuring brightness that way says the screen is black however
bright it is. To compare two renders, take two full-resolution screenshots with
the player parked (`put` then leave `v` at 0) and look at them side by side -
that is how the traffic headlights were confirmed.

**A downscaled screenshot is not evidence about pixels.** `computer zoom` on a
scaled screenshot crops, it does not magnify, so a 426-wide frame shown at half
size loses exactly the detail you are trying to judge. I read a crop as the
place name overlapping the minimap disc and was about to move it; measured, it
is 4 px clear of the circle and 6 px clear of the bottom. Render the HUD
headlessly and read the marks - `stub.drawnFills()` gives every one with its
coordinates.

**Run the suite AFTER adding the sweep entry, not before.** A check and the
mutation that proves it usually land in one commit, and the obvious order -
write check, run suite, add mutation, commit - never runs the suite with the
mutation present. Mine inserted a passing total into the README, that text
lives in sweep.py, and the check scans sweep.py: red suite, committed. `npm run
check` is the last thing before `git commit`, every time.

**Read how MANY checks a mutation reddens, not just the first one.** The sweep
prints both now. One red is precise evidence that that check holds the rule;
fifteen mostly proves the game still starts. Measured across the list: 63 of
them redden exactly two, no single check is named by more than three, and the
one blunt case is `mix goes back to a signed shift` at thirty - which is honest,
since `mix()` seeds every texture and every building in the town. Do not read
the first-named check as "the check that caught it"; it is just the one that ran
first, and a tick went into suspecting good mutations on that misreading.

**A non-zero exit is not proof that a check caught anything.** Two mutations
here spent the whole project "caught" by node's module loader rather than by
the suite: one was a dangling `||`, the other a second `export` on an already
exported const. The checks never ran, npm exited 1, the sweep scored it a pass.
The only sign was an empty reason column, since the sweep prints the name of
the check that went red. It now prints `NO CHECK` and fails instead. When you
write a mutation, read the reason it is caught by - a mutation that proves
nothing looks exactly like one that proves something.

**Never mutate the thing the suite shells out to.** `npm run check` runs
`sweep.py --anchors`. I "proved" that check by disabling the `--anchors`
branch - so sweep.py fell through to a FULL sweep, started from inside the
suite, which rewrites src/ and runs `npm run check` 117 times, and each of
those called back into sweep.py and started another. It recursed until I killed
the process tree by hand and restored four mutated files. sweep.py now refuses
an unknown flag and refuses to run inside another sweep, but the habit is the
real guard: before mutating a line, ask what runs it.

**A sweep that says "116 of 117" may have no hole in it at all.** A mutation
whose anchor text has moved tests nothing, and used to print `?` and count
among the failures - indistinguishable from a SURVIVED at a glance. One cost a
tick: the anchor was `'IN THE DRINK'`, which I had renamed myself three commits
earlier. It now prints `STALE` with the file and the missing text, so repointing
it takes a minute instead of a four-minute re-run. Rename a string in `src/` and
grep `tools/sweep.py` for it before you commit.

**Size a width mutation with arithmetic, not by eye.** The pixel font is 4 px a
character (`textWidth` is `s.length * 4 * scale - scale`), so a limit of 328 px
is 82 characters. Twice now I have written a "far too long" string, watched the
mutation SURVIVE, and had to check whether the gap was in the check or in my
guess - both times it was my guess. Count the characters first.

**Do not try to find stale comments by regex. It has been tried.** Scanning
comments for identifiers the code no longer has finds nothing but English:
`PAVEMENTS. The` parses as a property read, `main.js` as `main` dot `js`, and
`walls (stepWanted says why)` as a call - 94 hits, then 16, then 5, and every
one of them a sentence. The real find of that kind this session - crime.js's
header promising line-of-sight cooling that stepWanted has never done - was
SEMANTIC. The words were all real and the code was all there; only the claim
was false. No scanner catches that. Read the comment beside the code you are
changing and ask whether it is still true.

**Start every browser experiment with this, not with `put`.** Twice in one day
I placed the player, held W for six seconds and concluded something about the
game, while the player was on foot and nothing was moving. The note telling me
so was already here. Paste this instead:

```js
const nk = window.__nk;
for (let i = 0; i < 25 && !nk.inCar(); i++) {
  const c = nk.traffic.find(x => x.live);
  if (c) { nk.foot.x = c.x; nk.foot.z = c.z; await new Promise(r=>setTimeout(r,200)); nk.act() }
  await new Promise(r=>setTimeout(r,200));
}
nk.G.wanted = 0;                       // or you will be arrested mid-measurement
const p0 = [nk.me.x, nk.me.z];         // and prove the world is MOVING before you measure it
```

Then hold a key and check `Math.hypot(nk.me.x - p0[0], nk.me.z - p0[1]) > 1`
before believing any reading. A frozen clock, an open menu and a player on foot
all look identical from the outside: every number is zero and nothing moves.

**...and do not bother running that grep anywhere else.** Tried it across the
rest of src/: 49 hits, essentially all noise - epsilon guards like `d > 1e-4`,
local algorithm constants, loop conditions. The signal is specific to main.js
because that is where a rule is BOTH unnamed and unreachable: everywhere else a
bare number sits beside its module's tuning object, where a reader finds it and
a check can import it.

**Grep main.js for conditions turning on a bare number.** It is where rules go
to hide, because nothing can import it: five have been found there now -
WANTED.heatPerHit, DAMAGE.wreck, the phone's steering, the shunt threshold and
the ROUGH delivery line. The scan is one line and finds them in seconds:
conditions containing `> .` or `>= ` followed by a digit, minus the loop
counters. Do it after any stretch of work in that file.

**A threshold spelled out again at the point of use is not a threshold.** Twice
now a constant named a rule and governed nothing: `WANTED.heatPerHit`, with the
frame loop testing `worst > .08` beside it, and `DAMAGE.wreck`, with the frame
loop asking `me.hp <= 0`. Both sat inline in main.js where no check could reach,
and both were found by hand a session apart. The check "no tuning constant is
decoration" now scans every `export const NAME = {...}` for keys nothing reads.
Mind its one false positive: an object handed to a function WHOLE is read
through the parameter's name (stepCar takes PLAYER_DRIVE as `tune`), so those
objects are listed in the check by name rather than deleted.

**Where you park decides whether the police can reach you, and that is the
design.** Sitting still at three stars in an open street, one closed to 1.6 m
and busted me. Sitting still at (-490, 0) - on a road, but with 10 of 16
directions blocked by buildings at 12 m - the closest any got in eighteen
seconds was 18.5 m. `crime.js` says it plainly: what you CAN do is put a
building between you and them, and that is the escape rather than the ignition
key. So a chase test that finds the police "never arrive" has probably parked
in a corner.

**Being arrested works, and takes about fifteen seconds to see.** Sit still at
three stars with `G.seenAt` refreshed and a police car closes to 1.6 m, twenty
frames inside `BUST.reach`, `g.pinned` reaches 1.47 s against a 1.5 s hold, and
"BUSTED -$40" fires. At two stars over twelve seconds the closest one got was
15.7 m and nothing happened - which reads exactly like "the police never reach
you" if that is where you stop looking.

**To stage a crash: place with `put`, drive with the KEYBOARD, and line up
along the target's own heading.** Dispatching `keydown {code:'KeyW'}` works -
the car goes 0 to 29.9 m/s in two seconds. Aiming at a moving car diagonally
does not: you leave the road, plough into buildings and cap at 8 m/s while it
drives away. Behind a traffic car on its own `DIRA[dir]`, first attempt:
CRUNCH, 100 hp to 75, at 10.2 m/s. Head-on with a police car works the same
way, using `cop.a`.

**`__nk.put()` alone cannot stage a crash - place with it, then DRIVE.** It zeroes the velocity by
design, and the frame loop reads the real input immediately afterwards, so a
car teleported into place coasts to a halt rather than hitting anything - I
spent a tick trying to ram a police car and the player's velocity was 0/0/0 the
whole time. `__nk.drive()` is no better for this: it steps the car model
directly and never reaches the frame loop where collisions are resolved. To
check a collision in the browser, call `car.bumpCars` or `car.worstImpact`
directly; to check one as a player would, use the keyboard.

**Check `__nk.inCar()` before anything that needs a car.** A browser session
carries state between tests: an earlier sea-rescue left the player on foot, and
twenty minutes of ramming attempts went into a code path that begins
`if (inCar)`.

**Driving the game from `window.__nk` can corrupt the save.** Teleporting
through six sprint gates finished one in no time and stored a best of 0s, which
no honest run can beat. Put back what you displaced, through `save.js`'s own
load and dump, and say that you did. Also: `put` moves the player's CAR, so it
takes your car with you and `act()` just puts you back in it - move `foot`
instead; and teleporting 300 m recycles the traffic car you were aiming at.

**A backgrounded command's captured output is truncated to its last few
lines.** `tools/sweep.py` prints a line per mutation and `tools/proven.py`
prints a line per unproven check; run either in the background and the file you
are handed holds the tail and nothing else. It cost a real misreport here - I
read one entry of a 33-entry list and said we were down to the last one, with
the summary line directly above it saying 55 of 88. Redirect to a file you
name yourself (`> /tmp/.../out.txt`) when the output matters, and when a summary
and a list disagree, believe the summary and go and find the rest.

**Fifteen comment-lessons tested, fourteen held by prose alone.** That is the
measured rate, not an impression. Every mutation in `tools/sweep.py` is caught -
run it for the count, and do not write the number down anywhere that has to be
kept in step. The ones that took three attempts are written up in the checks
they belong to, because the scenarios that caught nothing are the useful part.

**Nothing in the suite imports `main.js`,** so a broken import there is
invisible to every check - I shipped one and 81 checks passed. The check "every
import in the game resolves to something that exists" reads the import lists
instead. It is not a substitute for loading the page, which is still the only
way to know the game boots.

**A lesson written only in a comment is a lesson waiting to be undone.** There
are 47 comment blocks in `src/` recording a past bug. Five were turned into
sweep mutations and FOUR survived - the fix was held by prose and nothing else.
One of them was not being held at all: `rot` was computed for every building,
written about at length, and handed only to the sign, so 62% of the town's
shopfronts faced away from their street. If you fix something and write a
paragraph about it, add a mutation to `tools/sweep.py` in the same breath.

**If a thing cannot be checked where it lives, move it.** The sea rescue sat
inside `main.js`, which the suite cannot import, so nothing held it. It is
`world.js`'s `dryLandFrom(x, z)` now and the refactor was the fix.

**It plays on a phone, checked at 812x375 and later at 740x360.** Note that
812 is too wide for the browser to emulate a touch DEVICE, so that first check
exercised the layout and the pads - which are wired outside the `isTouch`
branch - and never the steering halves. Portrait shows TURN YOUR PHONE;
landscape gives the full screen as a steering pad split down the middle, with
IN/OUT, SLIDE and MENU taking 248x52 - about 4% of the frame - and tapping
IN/OUT really does put the player out of the car. To see that layout on a
desktop, add the `touch` class to `<body>` and unhide `#touch`; the pads are
wired outside the `isTouch` branch on purpose, so they work when you do.

**The audio works, and is checked headlessly now.** This paragraph used to end
"the stub has no WebAudio, so no check in the suite can hear anything", which
stopped being true the day a thin WebAudio stub went into stub-three.mjs and
"the engine note follows the throttle" started driving audio.js directly. What
the stub cannot do is time - it applies the target of setTargetAtTime at once -
so ramp shape is still browser work.

First checked in a browser, and still worth repeating there: one context
running at 48 kHz, 30 oscillators started, the engine note
rising 42 Hz idle -> 104 Hz under throttle with its filter opening 301 -> 1343,
and the siren arriving at 818 Hz only once the police are out. `audio.state()`
reports all of that, which is how to check it again. A new player gets sound
ON; if a test browser is silent, that browser's save has `muted` set.

**A threshold that passes on a deliberately broken town is not a threshold.**
The stuck-car check first asked whether a car moves 6 m in four seconds. Swell
every building by 2.2 until the streets close and the worst case is 6.6 m - it
passed. The real town's worst is 14.5 m, so the floor is 10 now; and the better
assertion was the ceiling, because the broken town's BEST was 619.9 m, a car
thrown across the island at three times its top speed. Pick a threshold from
what the broken case actually produces, not from what sounds small.

**The chase ladder, measured:** a stock hatch tops out at 33.0 m/s, a two star
car at 33.7, a five star interceptor at 38.3, a full engine at 39.9. So a
cruiser just beats you (corners and cover, not the throttle), an interceptor
beats you properly, and the garage can buy you out of it. Those four numbers
live in two files and no single one of them shows the shape.

**Measuring a tune means passing it.** `crime.CRUISER` is private, so
`stepCar(c, i, dt, crime.CRUISER)` passes `undefined` and quietly falls back to
the player's tuning - which reads as police topping out at exactly 33.00, the
same as a stock car, and looks like a serious bug. Two identical numbers mean
two things fell back to the same default. Read a police car's `p.tune` after
`stepPolice` has run.

**The economy, measured rather than guessed.** Everything in the garage costs
33,300. A clean delivery earns about 780 a minute, a three star delivery 2,050,
a full sprint 2,525, a wrecked delivery 97 - so the whole shop is about fifteen
minutes of good play, and the chop shop is only competitive when it is played
hot, which is the design. Comparing `ORDER.pay` with a sprint payout says the
chop shop earns a third as much and the game's signature mechanic is pointless;
that reads the floor of a mode and calls it the mode. `ORDER.heatBonus` is the
rest of it.

**`python3 tools/claims.py` reads commit messages against their diffs** - a
message that says the game changed with no `src/` in the diff, or that says it
wrote something down with no `.md`. Over 100 commits it found one real case and
two false alarms, which is about what a prose-matching tool is worth: run it,
read the three lines, do not automate on it.

**An edit that does not assert can do nothing and say nothing.** Two notes in
this file were lost that way - a `replace` whose anchor had changed, wrapped in
`if old in s else s`, committed with a message describing what it had not
written. Every scripted edit asserts its anchor matched.

**The grid lives in world.js and nowhere else.** `nearRoadX`, `nearRoadZ`,
`blockX`, `blockZ` - ask them. There were SIX copies of that arithmetic and
five were half a pitch out on the x axis - roadAtX, life.js's nearestX, the
walker placement, the walker's pavement ring, sprint.js's gates and jobs.js's
drops, with hud.js's full map drawing its streets the same wrong way. I counted
four the first time without grepping, and said so as a fact. `grep -n pitchX
src/*.js` takes a second. The reason the slabs are drawn at
`(c - cols / 2) * pitch` and `TOWN.cols` is ODD, so the north-south roads are
at -34, 34, 102 and never 0. Half the traffic drove through the houses for the
whole life of the project and it did not look broken, because the z axis agreed
by luck (`TOWN.rows` is even) so the other half of the cars were on the road.

**A check that asks a function about itself proves nothing.** "Traffic stays on
the road" passed for months while traffic drove through buildings, because the
placement and the check used the same wrong road test. The new one reads the
road slabs out of the scene and compares. When something must match what is
DRAWN, read the meshes.

**The sweep found a real bug, not just holes.** Writing the check for "traffic
tailgates" turned up 1,272 moments in fifteen seconds where two cars in the
same lane were inside each other, the worst 0.34 m apart - in the shipped game.
Three causes, found one at a time by measuring rather than guessing: a brake
that only reached full at zero distance, cars turning into an occupied lane,
and cars spawning on top of live ones. Zero now, closest approach 5.62 m, and
traffic still flows at 8.06 m/s.

**A check that passes its own mutation test looks proven, and is not.** The
mutation came from the same hand, in the same minute, carrying the same
assumptions. "The colour names are written out once" was tested by hand against
`'RED', 'ORANGE', 'YELLOW'` and shipped - then survived a sweep whose mutation
wrote `'RED','ORANGE','YELLOW'`, no spaces, which the needle could not see.
**A mutation written separately from the check is the only one that can
disagree with it**, and that is the real argument for `tools/sweep.py` over a
one-off test in a terminal, beyond its running every time.

**A SURVIVED line means one of three things, and only one is worth a new
check.** They look identical from the outside, so find out which before you
write anything:

1. *The suite is blind.* The usual case. Write the check, make it fail on the
   old code, keep it.
2. *The code is dead.* The flee branch's wall push, and one of the two water
   guards on a police spawn: remove either and nothing changes, because
   something added later already covers it. Delete the line, do not defend it.
   Measure with BOTH gone to be sure they matter at all - no wall push anywhere
   is 5,236 pedestrian-frames in a wall, and that is what proves the pair is
   load-bearing even though neither is alone.
3. *The mutation is not a mutation.* `grip / (c.v - c.v)` is Infinity, and the
   next line clamps it to 1; the police tunes are built at module load, so
   pointing them at the player's live tuning changes nothing. **When a mutation
   survives, check that it actually breaks the game before concluding anything
   about the check.**

**Count the sweep by file, and by lines of code, to find what it is not
watching.** `hud.js` had one mutation against thirteen for `crime.js` - the
thing the player looks at every frame, and four regressions walked through it.
`watch.js` had NONE, which mattered more: "watchdog clean over N frames" is the
evidence this project leans on hardest after a change, and nothing had ever
shown the watchdog could say anything else. It can - twelve faults, every one
noticed - but that was luck until it was measured.

**Run `python3 tools/sweep.py` before you trust a green suite.** It breaks the
game sixteen ways on purpose - no steering, no throttle, no police, free
upgrades, a sprint that never ends, a minimap that paints the sea green - and
every line must say "caught". A SURVIVED line is a hole in the suite, not a bug
in the game. It found nine holes the day it was written, including the fact
that forty-seven checks were green while the car could not steer: the suite was
thorough about the SHAPE of the world and silent about whether it could be
PLAYED. Add a mutation whenever you add a system, and write the check by
breaking the thing FIRST.

**Forty-seven checks and the car did not have to steer.** A mutation sweep put
five real regressions in - no steering, no throttle, chases that pay nothing,
upgrades that do nothing, every job dropping in one place - and only the last
was caught. The suite was thorough about the SHAPE of the world and nearly
silent about whether it could be PLAYED. Four checks now cover the core loop.
Before trusting this suite on a change to how the game feels, break that thing
on purpose and watch the suite notice: `/private/tmp/.../sweep.py` is the
pattern, and a green run proves nothing until you have seen it go red.

**The stub is an instrument, and an instrument can lie.** Its colours used to
print as `[object Object]`, every one alike, so a tally of what the town wears
came back saying all 26 pedestrians were identical - convincingly, and wrongly.
`Col` has a `toString` now. Before you believe a measurement taken through the
stub, check that the stub can tell the difference you are asking about.

**Counting pieces is not looking at the mix.** The town had 1,019 pieces of
street furniture and nine bins in it. Every piece worked, the total looked
healthy, and the streets were 78% lamp posts. `npm run check` now asserts the
proportions, not just the count.

**The mistake this project keeps making**, three times recorded and worth
reading before you fix anything: *the fix goes to two of the three places.*
Traffic and pedestrians learned not to spawn in the sea and the police did not.
The wall push went to walking pedestrians and not to fleeing ones. Two
collision radii became per-body and two stayed on the old constant. Each time
the check written alongside covered the same subset as the fix, so it was green
and meant nothing. **Write out the whole list first, then make the check fail
on the old code.**

---

## Finding a lesson in here

Seventy-odd of them, newest first, each one paid for. They are not sorted, so
this is where to look. Search the **bold phrase** - every lesson starts with one.

**Measuring, and instruments that lie**

- Read a console in a tab you have just opened, and count what is there.
- A silent engine is usually a muted save.
- A measurement you have never seen MOVE is not a measurement.
- To find the headroom, load the frame until it breaks - IN the frame.
- Frames per second is a ceiling, not a measurement.
- `gl.readPixels` after the frame returns zeros.

**The checks, and checking the checks**

- A tolerance set once goes slack when the code moves.
- One check is listed as never tripped, on purpose.
- A check that reads the sweep's own anchors must stand down during a sweep.
- The signature of a slack budget is an actual value of ZERO.
- A substring is not a mention, a binding or a read.
- Run the suite AFTER adding the sweep entry, not before.
- Read how MANY checks a mutation reddens, not just the first one.
- A non-zero exit is not proof that a check caught anything.
- A sweep that says "116 of 117" may have no hole in it at all.

**Driving the game from a browser**

- Testing touch needs a viewport under 768 px wide, and a control that moves.
- The steering halves listen on `#steer .half`, not on `#touch`.
- Start every browser experiment with this, not with `put`.
- Being arrested works, and takes about fifteen seconds to see.
- `__nk.put()` alone cannot stage a crash - place with it, then DRIVE.
- Check `__nk.inCar()` before anything that needs a car.

**Prose that stopped being true**

- The title screen lists every control, and I claimed otherwise.
- Do not try to find stale comments by regex. It has been tried.
- Counting pieces is not looking at the mix.

**Tools, and not destroying your own work**

- `tools/sweep.py` used to destroy uncommitted work in `src/`
- Never put `&` inside a command you are already running in the background.
- You cannot reset the save by clearing it and reloading.
- Never mutate the thing the suite shells out to.
- Run `python3 tools/sweep.py` before you trust a green suite.

The remaining 30 cover the game itself - the chase, the economy, the
phone, the sea, what the town is made of. Read them when you touch that part.

---

## The four decisions everything else rests on

**1. The frame is 426×240 and the browser blows it up.** Not a post-process.
Rendering full size and pixelating afterwards looks similar in a still and
wrong in motion, because the geometry underneath still moves on a fine grid and
every edge crawls. Drawing small means a car genuinely occupies 21 pixels and
moves in whole ones.

**2. The camera is orthographic, fixed, 52° of pitch and 32° of yaw.** Measured
off the reference, not chosen: its diner frame shows a building's front *and*
roof, which rules out top-down and isometric; its beach house shows two faces,
which rules out zero yaw. The camera never rotates, which is what lets every
model be built once.

**3. Five pixels per metre.** Set to 8 first, which looked right with one car
on an empty road and held four buildings once a town existed. The reference's
cars are about a twentieth of its frame width — that is 5.

**4. Everything in the world is a pure function of position.** No
`Math.random()` anywhere. Drive away and come back and it is the same town, and
two screenshots differ only by what changed between them, which is the only way
an art direction can be judged.

---
## Traps, every one of which has already happened here

They are grouped rather than listed, because there are enough of them now that a
flat list is a list nobody finishes. Every one cost real time here at least once.

### Verifying things — where a green result means nothing

#### A silent no-op looks exactly like a feature that does not work
A `str.replace` whose anchor no longer matches changes nothing, leaves the file
parsing perfectly, and produces a feature that simply is not there. **Assert
every anchor matches exactly once before writing.**

#### Measuring at the wrong moment reads as a bug
"Zero traffic within 50 m" was taken 2.5 s after a cold start; twelve seconds
later the nearest two cars were 8 and 9 m away. A pedestrian flee test reported
failure because it looked eleven seconds after a 2.2-second state had expired.
**A test for something with a lifetime has to look during it.**

#### The browser serves you a stale file and your verification is honest about
the wrong build
The HUD came back unstyled; the file on disk was correct and `fetch` returned
the right bytes. The browser had the old stylesheet cached. **`tools/serve.mjs`
sends `no-store` — use it, not `python -m http.server`.**

#### A screenshot from one vantage point can show only the correct half
The shopfronts faced the wrong way on two sides of every block for several
steps. Every street-level shot showed the correct half; the bug only appeared
from *inside* a block. **Look from more than one place before believing a
picture.**

#### Numbers catch what the eye cannot
Sprint gates came back with spacings `[0, 136, 0, 0, 68]` — three gates in one
spot, a route you could finish standing still, and completely normal-looking in
a screenshot. **Generated content needs its output measured, not admired.**

#### Better odds are not a guarantee
Fixing that took duplicates from 1 route in 3 to 1 in 30, which is not zero. A
filter that cannot fail replaced it. **If a rule matters, enforce it rather
than making it likely.**

#### A full console buffer makes "no errors" meaningless
`muted` was declared in the wrong scope and the frame loop threw
`muted is not defined` sixty times a second — and `read_console_messages` with
`onlyErrors` came back **clean**, because the buffer had already dropped them
("17,315 earlier messages dropped"). **If a check says no errors and the output
also says messages were dropped, the check proved nothing.** Reload, act, then
read immediately.

#### Calling the function is not pressing the button
Two bugs hid behind this for twenty commits: the one-shot keys could drop a tap
entirely, and you could not get back into the car you had just stepped out of.
Both were invisible because every test called `act()` directly instead of
tapping E twice. **Drive the real control, with a real press, at least once.**

#### Sound cannot be checked by looking
`audio.state()` exists because the only other available verification is "no
errors in the console", which is equally true of an engine that is silent.

---

#### Shapes have to be exaggerated, and you have to test yourself blind
Four car bodies were first built at realistic proportions. Shown four of them
side by side, ZOOMED IN, I misread four out of six - called the van a pickup
and the pickup a sports car. At 52 degrees and five pixels per metre you see a
roof and an outline, nothing else, so the roof has to carry the whole read.
The test that caught it: line them up, say what you think each one is BEFORE
asking the code, then compare. A test you grade after seeing the answer grades
nothing.

Collision radii come from the body now - `bumpRadius` from its length and
`wallRadius` from its width - tuned so the HATCH keeps the 1.60 and 1.50 the
handling was built on and the bigger bodies stop pretending to be it. Measured:
a van's closest approach to a parked hatch went 3.20 m to 3.58 m, and traffic
still flows at 9.71 m/s against an intended 7-13.

#### Run `npm run check` so you can SEE it fail
Piping it through `tail` inside an `&&` chain hides the exit code, and a commit
went out on a red suite because of exactly that. The last commit's message said
the checks passed. They did not.

#### A number sampled at a point cannot answer a question about shapes
Three times now a pixel measurement has pointed the wrong way. A colour
classifier called 81% of the frame road. An A/B of the street lamps compared
two frames that both had the lamps on. And roof-versus-ground luminance at dusk
came back at 0.4 - "buildings are invisible" - when a screenshot shows them
perfectly clearly, because you see a building by its WALLS, its silhouette and
its shadow, not by how bright its roof is. **Measure what the eye uses.** If
the question is "can you see it", a number is a hint and the picture is the
answer; if the question is "is this road brighter than that grass", the number
is the answer and the picture is the hint.

#### Measuring the screen needs exact points, not a pixel classifier
Two attempts to measure night readability both reported "no change" from a fix
that is plainly visible in a screenshot. The first classified pixels by colour
and labelled **81% of the frame** as road. The second A/B'd by setting
`LAMP.pool.opacity = 0` - which the frame loop rewrites every frame, so both
samples had the lamps on. What works: take world points `surfaceAt` says are
road, `project()` them through the camera, and read those exact pixels
(`readPixels` is bottom-up - flip y). To disable an additive material the loop
keeps writing, set its COLOUR to black instead of its opacity.

### The frame loop, the clock and timing

#### The frame loop overwrites anything you set by hand
Setting the clock, the audio, or the camera from a dev handle changes the value
and nothing on screen, because the loop recomputes it next frame. It looks
exactly like a feature that was never wired up. `__nk.setHour` *pins* for this
reason. **If a probe reads back "no effect", suspect the loop before the code.**

#### A key tap can happen entirely between two frames
The held-keys set answers "is this down right now", which is right for the
throttle and wrong for E, R and M: press and release inside one 16 ms frame and
the loop polls false, false, and the press is gone. Intermittent, worse on a
faster machine, and it reads to a player as a button that sometimes does not
work. One-shot actions read a `taps` set that the loop **drains** instead.

#### Pausing means stopping the CLOCK, not just the physics
The garage froze the simulation and left `now` running, so every deadline in
the game - the sprint timer, the order, the banner, the hour - kept expiring
behind the menu. Opening the garage mid-sprint quietly ran the sprint out while
you read the prices. Paused time is subtracted from the game clock
(`pauseOffset` in `main.js`). Anything added later that holds the world still
has to do the same.

#### Music is scheduled on the audio clock, never on the frame loop
Every note gets an exact `AudioContext` time a second ahead.
`requestAnimationFrame` is not a clock - it drifts, it stops in a background
tab, and a sixteenth placed by it lands wherever the frame happened to be. The
proof that it is working is the gaps between scheduled note times: 0.288 s and
0.577 s, exactly an eighth and a quarter at 104 BPM, with no drift. **I cannot
hear it** - that measurement says the music is structured and in time, not that
it sounds good. Somebody with speakers should say.

#### The game keeps its own clock
`gameTime` advances by `Math.min(.25, raw - lastRaw)` and not at all while
paused, so nothing scheduled "until this moment" - sprint timers, orders,
banners, the hour - can be jumped forward by a browser clock that does jump.
A backgrounded tab is throttled, not stopped: 40 s away advanced the game by
9.6 s rather than 40. `document.hidden` is also in the pause condition and is
the right answer in a real browser, but **it never becomes true in the Claude
browser pane** - zero `visibilitychange` events - so it cannot be tested here.
Re-checked since, by opening a second tab in the foreground so the game's tab
sat behind it, with a listener attached first: zero events, `document.hidden`
still false, the game still stepping. Backgrounding a tab in this pane is not
backgrounding it to the page. A claim of absence like this one is worth
re-testing rather than trusting - it is the shape that goes stale the moment a
tool gains a feature, which is what happened to the neighbouring claim that no
check in the suite could hear audio.

### The world, and two descriptions of one thing

#### One tuning object drove every car in the game
`stepCar` read the module-level `DRIVE` for every vehicle, so the police drove
on the PLAYER's numbers: buying an engine at the garage gave the same engine to
everyone chasing you, and stealing a van made every police car handle like a
van. The garage's whole promise was void and nothing showed on screen.
`BASE_DRIVE` is now a frozen copy of the shipped tuning; `DRIVE` is the
player's live one; `stepCar(c, input, dt, tune)` takes whichever applies.
**Anything new that drives must be given its own tune, or it silently inherits
the player's upgrades.**

#### The road grid does not know where the island ends
`roadAtX`/`roadAtZ`/`nearestX`/`nearestZ` are pure functions of position with no
bounds, so they answer just as confidently 200 m out over the water. Anything
that PLACES something has to ask `surfaceAt` itself - and has to ask it about
the FINAL position, not the sample point: a car's lane snap moves it up to 34 m
and a walker goes to its block's pavement ring, either of which can cross the
waterline. Checking only before the snap left 1.2% of placements in the sea.

#### `mix()` is unsigned; `>>` is not
`mix()` returns a full unsigned 32-bit value, so `n >> 3` makes it NEGATIVE half
the time and `% k` of a negative is negative. Live for the whole project across
38 sites: a third of buildings were generated with fewer than one floor and
half of every spawn angle was negative. **No symptom** - the town still built,
the cars still drove. Always `>>>`. A check scans the source for it, because
there is no runtime moment where it is observable.

#### There is one definition of dusk, in `sky.js`
`night` says how dark the WORLD is (0 until 19:00). `lit` says when the LIGHTS
come on (from 17:00) - street lamps, headlights, the police light bar. They are
different questions and both live in `skyAt`, next to each other, because a
threshold that lives with the thing using it becomes the second definition of
dusk within a commit. That is not hypothetical: it happened here, and sky.js
already carried a comment warning about it.

#### The ground query and the ground mesh read the same numbers
`TOWN.overX` / `TOWN.overZ` say how far the land is drawn past the block grid,
and BOTH `buildWorld`'s `ground()` calls and `surfaceAt` use them. They were
once separate literals that disagreed by 40 m down each side of the island: a
strip that was sea to look at and road to drive on, where the car floated on
the water and pedestrians spawned because the no-spawning-in-the-sea check asks
surfaceAt. **A query that disagrees with the picture is worse than either one
being wrong**, because every check built on it passes.

#### A check can ask the island what it draws
`tools/check.mjs` builds the world into the stub scene, reads every ground slab
with its real position and size (`userData.ground` + `PlaneGeometry.parameters`)
and compares "what is on top here" against `surfaceAt` over 16,000 points. It
exists because two hand-written sets of numbers disagreed twice in a row and
neither a screenshot nor a targeted check caught both. **When a query describes
something that is also drawn, check the query against the drawing, not against
another constant.**

### The code itself

#### `let` at module scope is a trap for patches
Four separate "cannot access X before initialization" crashes in `src/main.js`
— `me`, `$`, `gateMesh`, and one more — every time because a patch added a
*use* above the `let`. The file parses and dies on load with a blank screen.
**Forward declarations now live in one block at the top of `main.js`.** Put new
ones there.

#### Stealing a car gives you THAT car
`act()` used to change only where you were: you got out of a blue hatchback,
got into a red one, and drove off in the blue one. Every car in the game looked
like your car. Body parts are tagged `userData.paint` and `repaint()` resprays
them, which is also the only way bodywork damage is ever undone - a stolen car
is a fresh car, so a wreck is a setback rather than the end of the save.

#### There are checks now: `npm run check`
`tools/check.mjs`, with a deliberately dumb three.js/DOM stub in
`tools/stub-three.mjs` so the pure parts import without a browser. Written the
day a bug got through that playing could not have caught (one tuning object for
every car). **Run it before you commit, and add a check whenever you fix
something that had no symptom.** Keep the stub dumb - a stub that imitates
three.js is a second renderer to keep in step, and the checks it passes stop
meaning anything.

#### Three pads is the limit on a phone
Every feature wants a button and the phone row is where they land. Five pads -
in/out, slide, sound, map, garage - took HALF the width of an 844 px screen,
covered the right steering half, and hid the speedometer behind SLIDE. Only
what you press WHILE DRIVING belongs there (in/out, slide); everything you
press between drives goes behind MENU. **Check the phone layout whenever you
add a control**, at 844x390 with `body.touch` forced - it is the only way these
show up.

## The watchdog

`http://127.0.0.1:5599/?watch` turns on `src/watch.js`: the suite's invariants,
asserted ten times a second WHILE the game is played, with
`window.__watchdog.report()` for the tally. It exists because the headless
checks were green on a bug that a minute of real play showed at once - they
test the pieces, this tests the combination, and the last several faults have
all been two systems meeting rather than one misbehaving.

What belongs in it: anything that should be true at EVERY moment whatever the
player has just done. "Nobody is inside a wall" is the shape. "The payout is
right" is a check, not an invariant.

## How to check a change

1. `node tools/serve.mjs` then load `http://127.0.0.1:5599`.
2. `node --check` every file you touched — it catches the syntax half.
3. **Look at it**, from more than one place, and read the console for errors.
4. For anything generated, **measure it over many seeds** rather than looking
   at one.
5. `window.__nk` is the handle, and every one of these is exercised by hand
   whenever this list changes - a documented handle that no longer works is
   worse than none: `put(x,z,a)`, `drive(secs, input)` — note the SECOND
   argument is an input object, `{gas:1}`, not a number —
   `setHour(h)`/`unpin()`/`getHour()`, `audio.state()`, `pushOut`,
   `solidCount()`, `records`, `traffic`, `walkers`, `police`, `inCar()`,
   `act()`, `G`, `me`, `foot`, `scene`, `cam`, `view`.
6. `npm run check` before committing, and READ the last line rather than
   piping it somewhere.

## Never

- Never use `Math.random()` in anything that builds the world.
- Never put the HUD in HTML. It is a second canvas at the game's own
  resolution; a web font over a 426×240 frame makes the game look like a
  mock-up of itself.
- Never give a sprite an absolute path — this deploys to a subfolder.
- Never claim a check you did not run, or a number you did not measure.

#### A constant that names a consequence but is never read
`WANTED.heatPerHit` sat in crime.js from the day the police were written, with
the comment "ramming a police car" beside it, and nothing anywhere read it -
so shunting them off the road was free. To anyone reading the file it looked
like a thing that worked. A check now asserts every `WANTED` and `BUST` field
is read somewhere.

#### A fix applied to two of the three things that spawn
Traffic and pedestrians were taught not to spawn in the sea; the police were
not, because that fix went into `life.js` and the police live in `crime.js`.
The check written alongside it covered the same two, so it read as covering
all three and stayed green for two commits while one police car in six arrived
on open water. **When you fix a class of bug, list everything in the class
first** - and make the check fail on the old code before believing it.

#### The collision list, written out
Five pairs can touch in this town: car/car, car/building, car/pedestrian,
player-on-foot/car, player-on-foot/building, pedestrian/building. Three of them
were missing at various points and each was found by putting the two things in
the same spot and watching nothing happen. **Pedestrians had no building
collision at all** - one in five was standing inside a wall, some twelve metres
deep, where a person is simply invisible.

#### A comment that describes intent rather than what the code does
Three of these have turned up: `WANTED.heatPerHit` with "ramming a police car"
beside it and nothing reading it; sky.js naming "the lit windows" as a consumer
of its night value when none existed; and `pixels.js` asserting the town is
deterministic, which happened to be true and had never been tested. **A comment
is a claim. Check it or delete it.** `npm run check` now holds the determinism
one over 30,831 pieces, and asserts every `WANTED`/`BUST` constant is read.

#### A branch with its own `continue` does not get the fix you just made
The pedestrian wall push was added to the ordinary walking path. The FLEE
branch returns early, so it never got one - and a car shoving somebody SETS
them fleeing, which fed them straight into the state that ignored walls. The
headless check stayed green because it never passed any cars, so nothing ever
fled. **A live watchdog found it in twenty-five seconds.** When a function has
an early return, ask whether your fix is above or below it, and make the check
enter that branch on purpose.

#### The save is one list, in `src/save.js`
Money, mute, music, upgrades, the coach flag, the lock-up, the records and the
car in it. It used to be written in one place and read in eight others as
separate variables, with nothing holding the halves together - add a setting
and forget one half and you get a preference that silently stops persisting.
Nobody files that bug; they find the sound back on tomorrow. `FIELDS` also says
how to read each one back, because a save on disk is untrusted input.

---

## What the video session taught, 26 December 2026

Grenzo's transcript turned out to be a specification, and implementing it found
more bugs in what was already here than in what was added. These are the ones
that would cost the next person a session.

#### A check that passes is not a feature that works
Four finished things — the mission objective line, the weapon wheel, the
crosshair and the hit marker — were written, correct in the game state, and
**never drawn**. `drawHud` is called with an object built field by field, not
with the state itself, so a new field reaches the screen only if somebody also
lists it in that call. Every one of them "worked" when I read `G` back instead
of looking at the screen.

There is now a check that reads every `g.field` the HUD touches and every field
`main.js` passes, and fails on the difference. Writing it found two more
immediately, including `cool` — so the star blinking shipped that morning and
had never once blinked in the actual game.

**Reading the state back is not looking at the game.**

#### A broken mechanism hides the check for the rule built on top of it
The mutation that deletes the six-star no-cooling guard survived a full sweep.
The reason was not the guard: cooling itself was dead. Stars are read off
`g.heat` every frame, and cooling only decremented `g.wanted`, so the points put
the star straight back on. Nobody who had banked any points could cool down —
that is everybody who had done anything — and the game never said so.

Every check written for cooling started from `heat: 0`, where the bug cannot
appear. When a mutation survives, suspect the thing underneath it.

#### An import is not a use
`shakeOffset` was imported into `main.js` and never called, so every shot added
to a number nothing read and the screen never moved. The export scan passed it,
because the import line mentions the name twice. It now insists an imported name
turns up somewhere else in the file — which found four more dead imports.

Two refinements that cost a round each: insisting on a `name(` CALL wrongly
flags the ten files that pass functions as values, and `load as loadSave`
mentions `load` once and never again, so an alias has to be followed.

#### Measure, do not reason about the sign a second time
Following the plane put it 148 pixels above the top of a 240-pixel screen. The
first correction made it **twice as far off**, because the sign was backwards —
the correction and the error adding instead of cancelling. Projecting the
plane's own position and reading the pixel out settled it in one call. Now
(213, 120) on a 426x240 screen, dead centre.

The same lesson tuned the outline threshold: the first value drew 383 black
pixels on a 102,240-pixel frame, invisible. Looking at the screen I would have
called the pass broken and gone hunting through the shader. Sweeping the
threshold against the running game showed the count plateaus at 2% of the frame,
and **that plateau is the set of real edges**.

#### Check the middle of a curve, not just its ends
A car kept ending up on the grass at the western shore with both of its lane
positions perfectly correct. I adjusted the turn radius three times for nothing.
Asking the off-road car what it was doing — turning, on grass — made it obvious:
the turn's ENDS were tested and not its path. A curve can finish on tarmac while
its bulge crosses the verge.

#### A test that is masked proves nothing
Three mutations survived because the test could not see them:
- The drop test flew **due north**, where the plane's sideways velocity is
  already zero, so throwing that velocity away changed nothing.
- The bullet-range test stood a victim 300 m away — and a pistol's spread drifts
  twelve metres at that distance, so it missed regardless of range.
- The tunnelling test ran at 60 fps, where a pistol round moves 1.58 m a frame,
  inside twice the hit radius. It cannot tunnel at 60. It is the **dropped
  frame** that matters.

#### Parts by name, not by index; anchors on whole expressions
The crowd-variety check read `children[1]` for the shirt — true of the old
single-shape walker, and the SHOES the moment people gained legs. It reported
four shirt colours in a town of thirty-four outfits, failing for the opposite of
its reason.

And `roadAtZ` is a two-line expression. An insert anchored on its first line
landed between the halves and left `|| Math.abs(...)` orphaned at the top level,
so the whole module stopped parsing. **Anchor on a complete expression, not on
the line that starts one.**

#### A mutation can go stale without looking stale
One bound `KeyQ` to test "a key the README never mentions". Then the weapon
wheel took Q and the README gained a line for it — so the mutation began binding
a documented key and the check passed it, correctly. The anchor still matched
and the text still read sensibly. It had quietly stopped testing anything.

#### `lit: 1` means never
It is a one-in-N divisor and the test is `n % lit === 1`. `n % 1` is 0 for every
n, so it can never match. DOWNTOWN was written with `lit: 1` meaning bright and
came out pitch black. Clamped inline the clamp was unreachable — no district
declares 1 — so the mutation deleting it survived. The rule is a callable
function now, and the check passes it the value that broke it.

#### Never run anything against the tree while a sweep is going
`tools/sweep.py` mutates a source file, runs the checks, and restores it. Two
things follow, and both cost time to work out from the symptoms:

**A concurrent `npm run check` reads mutated files.** Mine reported 146 passed /
5 failed and then 148 / 3, with different checks failing each run. That looks
exactly like flakiness in the suite. It is not: it is the sweep moving the
ground underneath.

**An edit made during a sweep is lost.** The restore writes the file back from
the sweep's own snapshot, so an uncommitted change is simply gone. I added
sample points to a check, watched it pass, and found the edit missing
afterwards with a clean `git status`.

`.sweep-running` exists for this. Check it before running or editing anything,
not just before committing - the pre-commit hook only covers the commit.

#### A check that calls one function cannot see what another does to its state
Cars were driving on the grass in the live game - 82 sightings in 900 frames -
while every check reported the roads clean. The cause was not in `stepTraffic`,
which is all the checks ever called: the frame loop separates cars that touch
with `bumpCars`, and a car only moves ALONG its heading, so a sideways shove is
permanent and it drives on in the verge for ever.

If a rule can be broken by something outside the function under test, the check
has to do that something itself. This one shoves the car.

#### Shove it far enough that the test could fail
The fix's own mutation survived: the check pushed the car four metres, and a
road is 8.8 m wide, so `onRoad` said yes however badly the lane tracking
worked. Nine metres, and an assertion that the car really was in the grass
first, before checking that it came back.

#### A feature split across two files is usually only half wired
This has happened four times in one day, each time with the module side
finished, correct and checked, and the `main.js` side missing:

- `shakeOffset` was imported and never called, so the screen never shook.
- `G.missionHint`, `G.wheel`, `G.aimSx`, `G.hitMark` and `G.cool` were set every
  frame and never listed in the `drawHud(...)` call, so five finished things
  were never drawn.
- `G.planeAt` was read by the mission and never published by the game, so the
  step fell back to the pier.
- `stepPack` and `missionMark` were written, exported, and never called at all -
  the falling crate was invisible and the objective was absent from the map.

In every case the module's own check passed, because the module was right.

**Write the check from the PLAYER's side, not the module's.** "Does stepPack
draw a crate when given one" passes while nothing falls on screen. "Does
main.js hand stepPack the package" is the question that fails. Where a rule
spans a boundary, assert the call site too - `codeOf('main.js')` and a regex is
crude and it works.

The strongest version of this is the check that reads every `g.field` drawHud
touches and insists main.js passes it. One check, and it has caught seven
fields so far.

#### Two numbers in two files that have to agree
This turned up four times in one day, each time with both halves reading
perfectly well on their own:

- `lit: 1` meant "bright" and delivered a pitch-black district, because the
  test is `n % lit === 1` and `n % 1` is always 0.
- `DOOR_REACH` was a flat 3.6 m while the push that moves a person clear of a
  car scales with the car's LENGTH - so a 7.4 m box truck left 0.28 m of slack.
- The watchdog's star limit was 5 while the rules said 6, so it would have
  called correct play a fault at the top of a chase.
- `WANTED.perStar` asked for seven police cars and the pool held six, so the
  sixth star quietly delivered a five-star chase.

The shape is always the same: a constant promising something the code around it
cannot deliver. Neither half looks wrong. Nothing throws.

**Derive one from the other where you can** - the police pool is
`Math.max(...WANTED.perStar)` now, and the door reach is the car's own bump
radius plus a constant gap. Where you cannot, assert the pair: see "tables that
have to agree with each other do", which holds eight of them.

#### A later change can hide an earlier check
Two mutations survived a sweep that the same check had caught an hour before.
Nothing about either change was wrong:

The streets were planted, and a check compared every plant in the town against
every lamp. Then the back YARDS were planted - four hundred trees and hedges
that have nothing to do with the street frontage. After that the frontage could
go back to a lamp at both ends and a row of bins and the total still passed.

**A check that sums over the whole world can be satisfied by a part of the
world the change never touched.** Count the thing where it lives: the frontage
check now looks only at props near block edges, and the yard check only at
props near block centres.

This is the same shape as cooling that dropped the star and left the points -
a broken mechanism hiding the check for the rule above it - and the same shape
as the sixth-star mutation surviving because cooling was already dead. When a
mutation survives, ask what ELSE changed since it last passed.

- **A count cannot tell you where something is.** The fence check bounded how
  many fences the town held, which could not catch fencing every district - and
  worse, hid six fences that were already downtown in the build it passed. A
  block's props are placed metres either side of its centre, so a block
  straddling a district line does not belong wholly to one district. Ask each
  piece where it stands.
- **A lesson in a comment is not a check.** "A tree is an alphaTest quad that
  cannot batch; a hedge is an opaque box" cost five frames a second to learn,
  was written into props.js, AGENTS.md and the commit log, and was used to
  design the fences - and the sweep still found that refilling the yards with
  trees broke nothing. Budget the thing that costs, in the suite.
- **The video checklist has lied in both directions.** It said `HAVE` for parked
  cars when the town had none, and `TODO` for the outline pass, the highway
  frontage, the back-street houses and the curved turn paths months after all
  four landed. Check a claim against the code before trusting or repeating it.
- **Read the source, not your summary of it.** `FROM-THE-VIDEO.md` was built
  from the transcript months ago and has been wrong in both directions since.
  The transcript itself is `TRANSCRIPT.md`; when the two disagree it wins. A
  whole afternoon went into inferring the character system from one screenshot
  when 10:25 states it outright.
- **A check that reads the rule instead of the result is not a check.** Five
  mutations survived in one sweep, all written the same day, every one of them
  asking the source (`/LIT =/` matches `LIT = 1`), the lookup table rather than
  the drawing, or the very constant the mutation changes. Paint to data, then
  assert on the data.
- **When a number has to agree with a number in another file, import it.** The
  signs were drawn at a hard-coded 5 px/m for days after the camera moved to 7.
- **A performance win that looks free probably broke the thing.** Shaping the
  shadows properly cost 8 fps; after merging them into one mesh the cost read as
  ZERO, which I took for the batching working. It was the shadows being gone -
  every vertex NaN, nothing drawn, nothing thrown. Read the canvas: mean screen
  brightness with the material shown and hidden. A shadow that darkens nothing
  is not a shadow.
- **Widening a function's signature breaks its callers silently in JS.**
  `shadow(group, r, h)` became `shadow(group, w, d, h)` and six callers kept
  passing the height into the depth. No error, just NaN. Change the call sites
  in the same commit and make the function refuse a size that is not a size.
- **The upscale must be a whole number.** 426x240 stretched to fill the window
  gives a mixture of one- and two-pixel columns that crawls as the camera moves.
  480x270 is 1920x1080 exactly four times over.
- **Spawn rings are checked where the thing LANDS, not where the ring sampled.**
  A walker is placed on the pavement of the block its sample fell in, up to most
  of a block nearer; a car is snapped to the nearest lane. Both were re-checked
  for water and road and neither for distance, so people appeared 11 m in front
  of the car.
