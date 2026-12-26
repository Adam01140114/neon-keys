# NEON KEYS — a retro top-down crime driver

A new project, built to match the look and feel of Grenzo's *"I Remade GTA 6 as a
Retro Game"* (youtube.com/watch?v=J1UWxP6eYUk, Dec 2026, 1.3M views).

---

## What the reference actually is, established from the video, not the thumbnail

Seven frames were captured by seeking the video and screenshotting the paused
player. What they show:

| | |
|---|---|
| **Projection** | Fixed-angle **3/4 top-down**. You see road, pavement, building *fronts* AND roofs at once. Not pure top-down (GTA 1), not isometric — a tilted orthographic view, roughly 50° of pitch, one fixed yaw. |
| **Pixels** | The author's own words at 2:30: *"a low resolution, and blows that up so that every pixel is [big]"*. **The whole frame is rendered small and scaled up with nearest-neighbour.** That single decision is most of the look and it is step 1. |
| **Art** | Pixel-art sprites living in a **real 3D world** — the description says "combining pixel art and 3D graphics". Chunky cars with hard dark outlines, 4–6 saturated colours each. |
| **Place** | Florida Keys / Miami. Turquoise sea, pale sand, **palms casting long diagonal shadows**, red-tile roofs, neon signage ("DOT'S DINER" in cyan and red pixel lettering). |
| **HUD** | Money top-right in a yellow pixel font, **minimap bottom-left**, wanted stars across the top. |
| **Systems named** | Driving physics, flight, traffic, pedestrians, a day–night cycle, police and a wanted level, car theft, combat, missions. |

### On names

The *style* is being matched deliberately and that is fair game — a look is not
owned. The trademarked furniture is not: no Grand Theft Auto branding, no
Rockstar logos, no Jason and Lucia, no "Vice City". This is **Neon Keys**, its
own town, its own characters. Same genre, same art direction, different name on
the box.

---

## Why the browser and not Unity

The reference was built in Unity. This is not, and the reason is practical: on
this machine a browser build can be screenshotted headlessly to check every
change, served to a phone over the tailnet, and deployed to GitHub Pages so
Robert can play it from the sofa in one tap. A Unity project can do none of
those things here. three.js gives exactly the same ingredients — a 3D world,
orthographic camera, sprite textures with nearest-neighbour filtering.

---

## The steps, smallest first, each one playable and each one pushed

Every step ends the same way: a screenshot taken from the real game, a check
that would fail if the step broke, and a commit. Nothing is "done" until it is
pushed, because until then Robert cannot see it.

### 1. The look — a low-res frame, blown up  ← FIRST
Render target ~426×240, nearest-neighbour upscale to the window, orthographic
camera at the fixed 3/4 angle, a ground plane, and one box on it. Nothing moves.
**Done when:** a screenshot shows hard chunky pixels and the camera angle
matches the reference frames.

### 2. The car, and driving
One pixel-art car sprite, generated procedurally (no asset files). Arcade
handling with grip, slide and a handbrake. Camera follows, snapped to the pixel
grid so the world does not shimmer.
**Done when:** you can drive it and it feels like a car, not a cursor.

### 3. The ground the town stands on
Sea, sand, a coastline, grass. The Keys silhouette: a long thin island with one
highway down its spine, which is how the reference lays its map out.

### 4. The town
Roads, junctions, pavements and kerbs, blocks of buildings with fronts you can
see. Red-tile roofs, stucco walls, shop fronts.

### 5. Life
Palms with long cast shadows, hedges, bins, benches, street lights, parked cars,
neon signs. This is the step that makes it read as a place rather than a plan.

### 6. Traffic and pedestrians
Cars that drive the roads and stop for each other. People on the pavements who
get out of the way, mostly.

### 7. The HUD
Money top-right, minimap bottom-left, wanted stars. Pixel font, drawn at the
low resolution so it has the same chunk as everything else.

### 8. Crime and police
Steal a car, get seen, get stars, get chased. The wanted level that cools down
when you break line of sight.

### 9. On foot
Get out, walk, get into another car.

### 10. Day and night
The reference has a cycle. Neon only earns its name after dark.

---

## The budget, stated honestly

Started at **87%** of the week's usage with a **95%** ceiling — about eight
points, and the week resets 2026-12-29. That is enough to get through the early
steps properly and leave a playable slice in the right art style, not enough to
reach step 10. The plan is ordered so that stopping at any point leaves
something that runs and looks right, rather than half of everything.

---

## What actually happened

**All ten steps are done**, which this section said would not happen. The
estimate was beaten, not met: every step above exists, is checked, and has been
played — the look, driving, the island, the town, the props and neon, traffic
and pedestrians, the HUD, the police and the wanted level, going about on foot,
and the day–night cycle with headlights. There is also a chop-shop job loop,
street sprints, a garage that upgrades the car, a map, a phone layout with
thumb steering, and synthesised engine, siren and music.

**Nothing has been pushed.** The line above — "nothing is done until it is
pushed, because until then Robert cannot see it" — is the standard this
project set itself and has not met. There is no git remote. The game exists
only on this Mac, on 127.0.0.1, and the tailnet that would otherwise carry it
is down and not mine to change. Publishing means `gh repo create NeonKeys
--public --source=. --push`, which creates a public repository under somebody
else's account, so it waits for them to say so. By this file's own standard the
project is therefore NOT done, and the one thing left is not code.
