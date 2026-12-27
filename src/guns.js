// GUNS, and the awkward problem the video spends most of its gun section on:
//
//   "A gun has to point at whatever it's aiming at. But you can't just rotate a pixel art sprite
//    with this camera angle, at least. So for each of the body types, I had to make 16 directions
//    where the gun could be pointing. And the game just shows whichever one is closest to your
//    cursor."
//
// So aiming is QUANTISED. There is no continuous barrel angle anywhere in this file: you aim at
// a direction, the game picks the nearest of sixteen, and the bullet goes down THAT one - not
// down the angle you asked for. Shooting where the gun is pointing rather than where the mouse
// is pointing is the whole character of it. A bullet that ignores the sixteen and flies at the
// cursor would feel better and look wrong, and looking right is the project.

import { mix } from './pixels.js'

// three off the window, as every module here does: the game loads it from a CDN, no build step
const T = window.THREE

export const AIMS = 16                       // his number
const AIM_STEP = Math.PI * 2 / AIMS

// the nearest of the sixteen to any angle, 0..15, counting from +z and going round
const aimIndex = a => ((Math.round(a / AIM_STEP) % AIMS) + AIMS) % AIMS
// and the angle that index actually points down - what the bullet uses
const aimAngle = i => i * AIM_STEP
// quantise in one step
export const snapAim = a => aimAngle(aimIndex(a))

// WHAT YOU CAN CARRY. "I also added some other weapons besides the pistol. And of course, I had
// to make a weapon wheel to switch between his guns, since it's a pretty big staple of GTA
// games." Data, so the wheel is a list and adding one is a line.
export const WEAPONS = [
  { key: 'fist',    name: 'FISTS',   dmg: 14, rate: 2.6, range: 2.4, speed: 0,  spread: 0,   auto: false },
  { key: 'pistol',  name: 'PISTOL',  dmg: 26, rate: 2.8, range: 46,  speed: 95, spread: .04, auto: false },
  { key: 'smg',     name: 'SMG',     dmg: 15, rate: 9.5, range: 38,  speed: 92, spread: .10, auto: true  },
  { key: 'shotgun', name: 'SHOTGUN', dmg: 17, rate: 1.1, range: 17,  speed: 78, spread: .20, auto: false, pellets: 5 },
]
export const weaponOf = key =>
  WEAPONS.find(w => w.key === key) || WEAPONS.find(w => w.key === DEFAULT_WEAPON) || WEAPONS[0]

// WHAT YOU START WITH, in ONE place. It was written twice - main.js fired `G.weapon || 'pistol'`
// while the HUD fell back to WEAPONS[0], which is fists - so the wheel sat there labelled FISTS
// while the gun going off was a pistol. Two defaults that disagree is worse than either.
export const DEFAULT_WEAPON = 'pistol'

// WHEN THE POLICE START SHOOTING. "If you just stand there and take it, he'll arrest you. But the
// more stars you get, the less grace they'll have. So pretty soon, they'll start shooting at you."
// Below this they only chase and arrest; at it and above, they draw.
const POLICE_DRAW_AT = 3
export const POLICE_GUN = 'pistol'
export const canShoot = (wanted, at = POLICE_DRAW_AT) => (wanted || 0) >= at

// AND HOW FAR THEY WILL SHOOT FROM. This was a bare 34 in the frame loop, where nothing could
// call it: the probe that deleted the range test entirely survived a sweep, so the police could
// have been shooting at you from the far end of the island and no check would have minded.
export const POLICE_REACH = 34
export const inPoliceRange = d => d <= POLICE_REACH

// A SHOT. Returns the bullets it made - a list, because a shotgun makes several and nothing else
// about the system needs to know that a shotgun exists.
export function shoot(from, aim, weapon, t, seed = 0) {
  const w = typeof weapon === 'string' ? weaponOf(weapon) : weapon
  if (!w || w.speed <= 0) return []           // fists are not a gun; punch() handles those
  const snapped = snapAim(aim)
  const out = []
  const n = w.pellets || 1
  for (let i = 0; i < n; i++) {
    // spread comes off the hash, not Math.random, so a replayed shot goes the same way twice
    const h = mix(Math.round(from.x * 4), Math.round(from.z * 4), (seed | 0) + i)
    const jitter = ((h % 2000) / 1000 - 1) * w.spread
    const a = snapped + jitter
    out.push({
      x: from.x, z: from.z, a,
      vx: Math.sin(a) * w.speed, vz: Math.cos(a) * w.speed,
      left: w.range / w.speed,                 // seconds of life: range divided by speed
      dmg: w.dmg, from: from.owner ?? from, live: true,
    })
  }
  return out
}

// can this shooter fire again yet?
export const ready = (shooter, weapon, t) => {
  const w = typeof weapon === 'string' ? weaponOf(weapon) : weapon
  return t - (shooter.lastShot ?? -99) >= 1 / w.rate
}

// MOVE THE BULLETS AND SEE WHAT THEY HIT. Targets are anything with x, z and hp. Returns the
// hits, so the caller can draw a marker and the check can count them.
export function stepBullets(bullets, targets, dt, hitR = 1.1) {
  const hits = []
  for (const b of bullets) {
    if (!b.live) continue
    b.left -= dt
    if (b.left <= 0) { b.live = false; continue }
    // step in a few slices, or a fast bullet jumps clean through a person between two frames -
    // 95 m/s at 60 fps is 1.6 m a frame, which is wider than the target
    const slices = 4
    for (let s = 0; s < slices && b.live; s++) {
      b.x += b.vx * dt / slices
      b.z += b.vz * dt / slices
      for (const o of targets) {
        if (o === b.from || o.live === false || o.down) continue
        if (Math.hypot(o.x - b.x, o.z - b.z) > hitR) continue
        o.hp = Math.max(0, (o.hp ?? 100) - b.dmg)
        b.live = false
        hits.push({ target: o, x: b.x, z: b.z, dmg: b.dmg })
        break
      }
    }
  }
  return bullets.filter(b => b.live)
}

// A PUNCH, which is not a bullet: it reaches two metres and lands at once. The video prices it at
// twelve points of heat, and it is the crime it names when it explains the points - "punching a
// random civilian in front of someone is worth 12 points, which is just enough for one star".
export function punch(from, aim, targets, t) {
  const w = weaponOf('fist')
  const a = snapAim(aim)
  const tipX = from.x + Math.sin(a) * w.range
  const tipZ = from.z + Math.cos(a) * w.range
  for (const o of targets) {
    if (o === from || o.live === false || o.down) continue
    if (Math.hypot(o.x - tipX, o.z - tipZ) > w.range) continue
    o.hp = Math.max(0, (o.hp ?? 100) - w.dmg)
    return { target: o, x: tipX, z: tipZ, dmg: w.dmg }
  }
  return null
}

// WHERE THE CURSOR IS POINTING, IN THE WORLD. The camera looks down from PITCH and round by YAW,
// so a point on the screen is not a point on the ground: moving the mouse straight up the screen
// walks away from you along a line that is rotated by the yaw AND foreshortened by the pitch.
// Undo both and you get the direction the player would say they are aiming at.
export function aimFromScreen(dx, dy, pitch, yaw) {
  // dy is screen-down; up the screen is away from the camera, and the pitch squashes that axis
  const away = -dy / Math.max(.0001, Math.sin(pitch))
  const right = dx
  // then turn it into world space by the camera's yaw
  return Math.atan2(right * Math.cos(yaw) + away * Math.sin(yaw),
                    away * Math.cos(yaw) - right * Math.sin(yaw))
}

// DOWN, not dead. A person whose health reaches zero stops being a person who walks about;
// this is the one place that decides it, because it was two lines typed into the frame loop
// where no check could call it.
export function knockDown(target) {
  if (!target || (target.hp ?? 100) > 0 || target.down) return false
  target.down = true
  if (target.g) target.g.visible = false
  return true
}

// ------------------------------------------------------------------ what the player feels

// "I also added some polishing stuff just to make the shooting feel better. Things like muzzle
// flash, hit markers, screen shake, and more."
export const SHAKE = { perShot: .5, perHit: 1.1, decay: 7, max: 3 }

export function addShake(g, amount) {
  g.shake = Math.min(SHAKE.max, (g.shake || 0) + amount)
}
export function stepShake(g, dt) {
  if (!g.shake) return 0
  g.shake = Math.max(0, g.shake - SHAKE.decay * dt * (g.shake / SHAKE.max + .35))
  return g.shake
}
// where the camera should sit this frame, given the shake - deterministic, off the clock
export function shakeOffset(g, t) {
  const s = g.shake || 0
  if (s <= 0) return { x: 0, z: 0 }
  return { x: Math.sin(t * 61) * s * .09, z: Math.cos(t * 83) * s * .09 }
}

// THE WEAPON WHEEL. "Of course, I had to make a weapon wheel to switch between his guns, since
// it's a pretty big staple of GTA games." Holding the key opens it and the mouse picks a wedge;
// letting go takes whatever is under the cursor. The rules live here so the HUD only has to draw
// what this decides, and so the picking can be checked without a screen.
//
// It is NOT a menu that pauses the game: in GTA the wheel slows time but the world keeps moving,
// and a wheel you can be shot during is a decision you have to make quickly, which is the point.
export const WHEEL = { slow: .22 }     // how fast the world runs while it is open

// which wedge a cursor at (dx, dy) from the middle is over, or null if it is in the dead centre
export function wheelPick(dx, dy, count = WEAPONS.length, dead = 8) {
  if (Math.hypot(dx, dy) < dead) return null
  // screen angle, clockwise from straight up, so the first weapon sits at the top
  const a = Math.atan2(dx, -dy)
  const step = Math.PI * 2 / count
  return ((Math.round(a / step) % count) + count) % count
}

// where the HUD should draw wedge i, as a unit offset from the middle
export function wheelAt(i, count = WEAPONS.length) {
  const a = i * (Math.PI * 2 / count)
  return { x: Math.sin(a), y: -Math.cos(a) }
}

// ------------------------------------------------------------------ what it looks like

// TRACERS, from a fixed pool. A bullet lives half a second and there may be a dozen in the air
// from an SMG, so building a mesh per shot would churn geometry every frame of a firefight -
// the garage already taught this project what building meshes mid-frame costs. The pool is
// made once and the spares are parked out of sight.
const TRACERS = 24

export function makeTracers(scene) {
  const mat = new T.MeshBasicMaterial({ color: 0xffe9a8 })
  const pool = []
  for (let i = 0; i < TRACERS; i++) {
    const m = new T.Mesh(new T.BoxGeometry(.18, .18, 1.5), mat)
    m.visible = false
    scene.add(m)
    pool.push(m)
  }
  return pool
}

// point each tracer down its bullet's own line, which is one of the sixteen plus its spread
export function stepTracers(pool, bullets) {
  for (let i = 0; i < pool.length; i++) {
    const b = bullets[i]
    const m = pool[i]
    if (!b) { m.visible = false; continue }
    m.visible = true
    m.position.set(b.x, 1.05, b.z)
    m.rotation.y = b.a
  }
  return pool
}

// THE MUZZLE FLASH, one quad that appears for a frame or two at the end of the barrel. It is the
// only part of the shooting the player sees if their shot misses, so it matters more than it
// looks: without it, a missed shot is indistinguishable from a gun that did not go off.
export function makeFlash(scene) {
  const m = new T.Mesh(new T.PlaneGeometry(1.6, 1.6),
    new T.MeshBasicMaterial({ color: 0xffd04a, transparent: true, opacity: .92, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.visible = false
  scene.add(m)
  return m
}

export function stepFlash(mesh, muzzle, t) {
  if (!mesh) return
  if (!muzzle || t > muzzle.until) { mesh.visible = false; return }
  mesh.visible = true
  mesh.position.set(muzzle.x + Math.sin(muzzle.a) * 1.1, 1.15, muzzle.z + Math.cos(muzzle.a) * 1.1)
}
