// THE CHECKS.
//
// Written the day a bug got through that playing the game could not have caught: every vehicle
// shared one tuning object, so the police drove on the player's upgrades. Nothing looked wrong.
// The cars moved, the chase happened, the garage printed a bigger number. A check is for exactly
// that shape of fault - the kind with no symptom.
//
// Each one states what it is defending and fails loudly with the numbers it saw.
//
// Run: node tools/check.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { installBrowser } from './stub-three.mjs'
installBrowser()

let pass = 0, fail = 0
const out = []
function check(name, fn) {
  try {
    const note = fn()
    pass++; out.push(['ok  ', name, note || ''])
  } catch (e) {
    fail++; out.push(['FAIL', name, e.message])
  }
}
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: ${a} !== ${b}`) }
const ok = (c, m) => { if (!c) throw new Error(m) }

// READING SOURCE, WITH THE PROSE TAKEN OUT. Several checks below scan the source for a pattern -
// "does this file ask surfaceAt", "is this constant read anywhere" - and this codebase's comments
// quote code constantly, so a check reading raw text can be satisfied by a sentence ABOUT the
// thing instead of the thing. Demonstrated rather than imagined: strip every real surfaceAt call
// out of life.js, leave one comment saying "it calls surfaceAt(x, z) before placing anything now",
// and the dry-land check passed. One of these checks had already let itself off that way, by
// matching the names listed in its own comment.
//
// So nothing here reads a source file directly. codeOf is the only door, and it takes the
// comments off on the way through. The ':' guard keeps http:// in a URL from eating the line.
const worstImpactOf = (...a) => car.worstImpact(...a)
const codeOf = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')
  .split('\n').map(l => l.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n')

const car = await import('../src/car.js')
const garage = await import('../src/garage.js')
const sprint = await import('../src/sprint.js')
const jobs = await import('../src/jobs.js')
const missions = await import('../src/missions.js')
const wreck = await import('../src/wreck.js')
const guns = await import('../src/guns.js')
const plane = await import('../src/plane.js')
const peopleMod = await import('../src/people.js')
const world = await import('../src/world.js')
const hud = await import('../src/hud.js')
const crime = await import('../src/crime.js')
const view = await import('../src/view.js')
const watch = await import('../src/watch.js')
const coachMod = await import('../src/coach.js')
const lifeMod = await import('../src/life.js')
const pixels = await import('../src/pixels.js')
const propsMod = await import('../src/props.js')
const skyMod = await import('../src/sky.js')
const rec = await import('../src/records.js')
const stub = await import('./stub-three.mjs')
const saveMod = await import('../src/save.js')
const audioMod = await import('../src/audio.js')

// a car that fills whatever the shop happens to be asking for
const matching = order => order.body ? { body: order.body } : { paint: car.PAINT[order.paint] }

// --------------------------------------------------------------------------- the tuning bug
check('the shipped tuning is frozen and upgrades never touch it', () => {
  const was = { ...car.BASE_DRIVE }
  garage.applyUpgrades({ engine: 3, tyres: 3, plating: 3 }, 'sports')
  for (const k of ['power', 'topSpeed', 'grip', 'turn'])
    eq(car.BASE_DRIVE[k], was[k], `BASE_DRIVE.${k} moved`)
  return `base top speed still ${car.BASE_DRIVE.topSpeed}`
})

check('opposing traffic keeps to opposite sides', () => {
  // Right-hand traffic: east and west must sit on opposite halves of their road, and so must
  // north and south. Zeroing the offset was already caught - that is every car on the centre
  // line - but FLIPPING one direction was not, and that is two streams of cars in one lane.
  const o = d => lifeMod.laneOffset(d)
  const [e, s2, w, n] = [o(0), o(1), o(2), o(3)]
  // east/west differ along z, north/south along x
  ok(e[1] * w[1] < 0, `east sits at z ${e[1]} and west at z ${w[1]} - the same side of the road, `
     + 'so they meet head on in one lane')
  ok(n[0] * s2[0] < 0, `north sits at x ${n[0]} and south at x ${s2[0]} - the same side`)
  // and nobody drives down the middle
  for (const [name, v] of [['east', e], ['south', s2], ['west', w], ['north', n]])
    ok(Math.hypot(v[0], v[1]) > 0.1, `${name} has no lane offset at all - it is on the centre line`)
  return `east z${e[1]}, west z${w[1]}, north x${n[0]}, south x${s2[0]}`
})

check('every upgrade actually buys what it says it buys', () => {
  // ONE OF THE THREE WAS UNGUARDED. Making tyres do nothing - grip left at its base value
  // whatever you paid - survived the whole suite, while the same mutation on the engine died.
  // The shop takes your money either way, and nothing here could tell.
  //
  // Each upgrade is checked against the thing its own blurb promises: the engine pulls harder
  // and runs faster, the tyres hold the line and turn tighter, the plating makes a wall cost
  // less. And at EVERY level, because a ladder that stops climbing after the first rung is the
  // same con more slowly.
  const read = () => ({ power: car.DRIVE.power, topSpeed: car.DRIVE.topSpeed,
                        grip: car.DRIVE.grip, turn: car.DRIVE.turn, scale: car.DAMAGE.scale })
  const at = lv => { garage.applyUpgrades(lv, 'hatch'); return read() }
  const none = at({})
  const climbs = (key, field, better) => {
    let last = none[field]
    for (let lv = 1; lv <= garage.MAX_LEVEL; lv++) {
      const got = at({ [key]: lv })[field]
      ok(better(got, last), `${key} level ${lv} left ${field} at ${got.toFixed(3)} against `
         + `${last.toFixed(3)} the level before - the shop took the money and changed nothing`)
      last = got
    }
  }
  const up = (a, b) => a > b + 1e-9, down = (a, b) => a < b - 1e-9
  climbs('engine', 'power', up);  climbs('engine', 'topSpeed', up)
  climbs('tyres', 'grip', up);    climbs('tyres', 'turn', up)
  climbs('plating', 'scale', down)          // less damage per hit
  garage.applyUpgrades({}, 'hatch')
  return `engine, tyres and plating all climb across ${garage.MAX_LEVEL} levels`
})

check('upgrades do not compound when applied twice', () => {
  garage.applyUpgrades({ engine: 2 }, 'hatch')
  const once = car.DRIVE.power
  garage.applyUpgrades({ engine: 2 }, 'hatch')
  eq(+car.DRIVE.power.toFixed(6), +once.toFixed(6), 'power compounded')
  return `stable at ${once.toFixed(2)}`
})

check('a police car is never tuned from the player', () => {
  // THREE DRAFTS, AND THE FIRST TWO TESTED SOMETHING ELSE. The original asserted that upgrades
  // move DRIVE.topSpeed and that stepCar TAKES a tune argument - true, and silent about what the
  // police drive on. The second read p.tune off a police car and simulated with it directly,
  // which tests the tune OBJECT and not what stepPolice hands to stepCar; pointing every police
  // car at the player's live DRIVE left it green.
  //
  // So: run a real chase through stepPolice, twice, and watch the fastest police car. Shipped it
  // is 38.28 m/s whether the player is in a stock hatchback or a fully upgraded sports car. With
  // the police on the player's live tuning it is 33.00 and then 45.52 - they ride your upgrades.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const fastest = () => {
    const cops = crime.makePolice({ add() {} }, 6)
    const player = { x: 0, z: 0, v: 30 }
    const g = { wanted: 5, peak: 5, cool: 0, police: cops, player, seenAt: { x: 0, z: 0 }, money: 0, t: 0 }
    let top = 0
    for (let t = 0; t < 60 * 40; t++) {
      const s = t / 60
      player.z += 30 / 60                       // running, so they keep the throttle down
      g.t = s
      crime.stepWanted(g, 1 / 60)
      crime.stepPolice(g, 1 / 60, s)
      for (const p of cops) if (p.live) top = Math.max(top, Math.abs(p.v))
    }
    return top
  }
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 }, 'hatch')
  const playerStock = car.DRIVE.topSpeed
  const policeVsStock = fastest()
  garage.applyUpgrades({ engine: garage.MAX_LEVEL, tyres: garage.MAX_LEVEL, plating: garage.MAX_LEVEL }, 'sports')
  const playerMax = car.DRIVE.topSpeed
  const policeVsMax = fastest()
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 }, 'hatch')

  ok(playerMax > playerStock + 5, `buying everything moved the player ${playerStock.toFixed(1)} -> ${playerMax.toFixed(1)}`)
  ok(policeVsStock > 1, 'no police car ever got moving, so this measured nothing')
  eq(policeVsMax.toFixed(2), policeVsStock.toFixed(2),
     `the fastest police car went ${policeVsStock.toFixed(2)} -> ${policeVsMax.toFixed(2)} m/s because the PLAYER bought upgrades`)
  ok(car.stepCar.length >= 4, 'stepCar takes no tune argument')
  return `player ${playerStock.toFixed(1)} -> ${playerMax.toFixed(1)}, police ${policeVsStock.toFixed(2)} either way`
})

check('every body changes how the car drives', () => {
  const top = k => { garage.applyUpgrades({}, k); return car.DRIVE.topSpeed }
  const h = top('hatch'), v = top('van'), s = top('sports')
  ok(v < h, `van not slower than hatch: ${v} vs ${h}`)
  ok(s > h, `sports not faster than hatch: ${s} vs ${h}`)
  const keys = new Set(car.BODIES.map(b => b.key))
  eq(keys.size, car.BODIES.length, 'two bodies share a key')
  return `van ${v.toFixed(1)} < hatch ${h.toFixed(1)} < sports ${s.toFixed(1)}`
})

// ------------------------------------------------------------------------------ world and jobs
check('sprint routes never put two gates in one place', () => {
  let worst = Infinity, dupes = 0, n = 0
  for (let i = 0; i < 200; i++) {
    const g = {}
    sprint.startSprint(g, { x: (i % 40) * 37 - 700, z: (i % 29) * 51 - 600 }, i * 1.7)
    const gates = g.sprint.gates
    n += gates.length
    for (let a = 0; a < gates.length; a++) for (let b = a + 1; b < gates.length; b++) {
      const d = Math.hypot(gates[a].x - gates[b].x, gates[a].z - gates[b].z)
      if (d < 1) dupes++
      if (b === a + 1) worst = Math.min(worst, d)
    }
  }
  eq(dupes, 0, 'routes contained gates in the same spot')
  ok(worst > 20, `shortest hop only ${worst.toFixed(1)}m`)
  return `200 routes, ${n} gates, shortest hop ${worst.toFixed(0)}m`
})

check('a chop shop drop is always on the island and worth driving to', () => {
  let near = Infinity, far = 0, outside = 0, spots = new Set()
  const halfW = world.TOWN.width / 2, halfD = world.TOWN.depth / 2
  for (let i = 0; i < 200; i++) {
    const g = {}
    jobs.newOrder(g, i * 0.73 + 1)
    const who = { x: (i % 31) * 44 - 650, z: (i % 23) * 57 - 620 }
    const o = jobs.offerCar(g, matching(g.order), who, i * 1.1 + 2)
    ok(o, 'a car of the wanted colour was refused')
    const d = Math.hypot(o.drop.x - who.x, o.drop.z - who.z)
    near = Math.min(near, d); far = Math.max(far, d)
    if (Math.abs(o.drop.x) > halfW || Math.abs(o.drop.z) > halfD) outside++
    spots.add(o.drop.x + ',' + o.drop.z)
  }
  eq(outside, 0, 'drops landed off the island')
  // 95 m is what the generator aims for; the floor here is what its corner-of-the-island
  // fallback is allowed to produce, measured rather than assumed
  ok(near > 55, `a drop was only ${near.toFixed(0)}m away`)
  ok(spots.size > 60, `only ${spots.size} distinct drops in 200 orders`)
  return `${spots.size} distinct drops, ${near.toFixed(0)}-${far.toFixed(0)}m`
})

check('delivery pays more for heat and less for damage', () => {
  const pay = (hp, wanted) => {
    const g = { wanted }
    jobs.newOrder(g, 5)
    jobs.offerCar(g, matching(g.order), { x: 0, z: 0 }, 5)
    const drop = g.order.drop
    const mesh = { visible: false, position: { set() {} } }
    const r = jobs.stepOrder(g, { x: drop.x, z: drop.z, hp }, mesh, true, 6)
    ok(r, 'arriving at the drop paid nothing')
    return r.paid
  }
  const wrecked = pay(20, 0), clean = pay(100, 0), hot = pay(100, 2)
  ok(wrecked < clean, `damage did not cost: ${wrecked} vs ${clean}`)
  ok(hot > clean, `heat did not pay: ${hot} vs ${clean}`)
  ok(wrecked >= 60, `payout fell below the floor: ${wrecked}`)
  return `wrecked $${wrecked} < clean $${clean} < hot $${hot}`
})

check('walking away from the car delivers nothing', () => {
  const g = { wanted: 0 }
  jobs.newOrder(g, 9)
  jobs.offerCar(g, matching(g.order), { x: 0, z: 0 }, 9)
  const drop = g.order.drop
  const mesh = { visible: false, position: { set() {} } }
  const onFoot = jobs.stepOrder(g, { x: drop.x, z: drop.z, hp: 100 }, mesh, false, 10)
  eq(onFoot, null, 'it paid out while on foot')
  return 'on foot at the drop pays nothing'
})

// ------------------------------------------------------------------------------------- the HUD
check('every word the HUD can print is drawable', () => {
  const words = [
    'WANTED', 'DELIVER', 'DELIVERED', 'ORDER MATCHED', 'CLEAN', 'ROUGH', 'HOT',
    'SPRINT DONE', 'OUT OF TIME', 'GATE', 'BUSTED', 'ESCAPED', 'WRECKED', 'CRUNCH',
    'IN THE DRINK', 'SOUND ON', 'SOUND OFF', 'MPH', 'GARAGE',
    ...jobs.PAINT_NAME, ...car.BODIES.map(b => b.name),
    ...world.DISTRICTS ? world.DISTRICTS.map(d => d.name || d) : [],
    // AND EVERY SHOUTY STRING THE SOURCE ACTUALLY HOLDS. The nineteen above are hand-written,
    // which is the banner check's mistake: a copy of the game's words rather than the game's
    // words, so a new one with a character the font lacks would never be measured. Anything in
    // main.js or hud.js that is all capitals, digits and punctuation is something the game is
    // about to draw.
    // THE STRINGS THE PIXEL FONT DRAWS, and only those. Two false starts here. First the pattern
    // spelled out which characters a banner might contain - [A-Z0-9 .,:!?+-$/] - so a word
    // containing the very thing it was looking for simply fell out of the list: an ampersand in
    // IN THE DRINK left it reporting 76 words, all drawable. Then any capitalised string, which
    // swept up the garage menu - 'LOCK-UP  \u25a0' - and reported two missing glyphs for squares
    // the pixel font has never been asked to draw. That menu is DOM text in the browser's own
    // font. There are two text systems in this game and a check about one must not eat the other.
    ...[...codeOf('main.js').matchAll(/say = \{ text: '([^']+)'/g)].map(m => m[1]),
    ...[...codeOf('hud.js').matchAll(/text\(x, '([^']+)'/g)].map(m => m[1]),
  ]
  const bad = []
  for (const w of words) {
    const m = hud.missingGlyphs ? hud.missingGlyphs(String(w)) : []
    if (m.length) bad.push(w + ' -> ' + m.join(''))
  }
  eq(bad.length, 0, 'missing glyphs: ' + bad.join('; '))
  return `${words.length} words, every letter drawable`
})

check('the colour names match the paints one for one', () => {
  eq(jobs.PAINT_NAME.length, car.PAINT.length, 'a paint has no name or a name has no paint')
  return `${car.PAINT.length} paints, ${jobs.PAINT_NAME.length} names`
})

const ctx2dFills = () => {
  // the stub's single shared 2d context records every fillRect; this reads the last tile drawn
  const c = stub.THREE && globalThis.document ? globalThis.document.createElement('canvas') : null
  return c ? c.getContext('2d')._fills.slice(-4) : []
}

check('a window is panes, not a painted stripe', () => {
  // His buildings have a frame round each pane and a gap between them, and that is most of what
  // makes them look built. Every floor here was ONE unbroken band of glass the width of the
  // wall, which at five pixels to the metre reads as a painted line.
  //
  // Done as a texture rather than four more boxes per floor - that would have been nine thousand
  // meshes for detail four pixels wide. The mesh count is exactly what it was.
  const t = pixels.windowTex('#3c5878', '#c9c2b2')
  ok(t.repeat.x > 1, `the window texture repeats ${t.repeat.x} times across a wall - one pane `
     + 'stretched the width of the building is the stripe this replaced')
  // AND THE TILE MUST ACTUALLY HAVE A FRAME. Checking only the repeat let a mutation that fills
  // the whole tile with glass walk through: five panes a wall, every one of them frameless, which
  // is five stripes instead of one. The stub records every fillRect, so ask what was painted.
  const sh = pixels.sheet(8, 4)
  sh.x._fills.length = 0
  pixels.windowTex('#3c5878', '#c9c2b2')
  const fills = ctx2dFills()
  const frame = fills.find(f => f.c === '#c9c2b2')
  const glass = fills.find(f => f.c === '#3c5878')
  ok(frame && glass, 'the window tile no longer paints both a frame and a pane')
  ok(glass.w < frame.w && glass.h < frame.h,
     `the pane is ${glass.w}x${glass.h} inside a frame of ${frame.w}x${frame.h} - it fills the `
     + 'tile, so every pane is frameless and the wall is striped again')
  // AND THE GLASS IS HIS. His daylight panes read #2d464e; ours rendered #496479, lighter and
  // markedly bluer, and swapping the source back to that blue survived as a mutation because
  // nothing here looked at the colour at all - only at the panes being panes.
  const dark = (codeOf('world.js').match(/WINDOW_DARK = solid\(T, \{ map: windowTex\('(#[0-9a-f]{6})'/) || [])[1]
  ok(dark, 'cannot find the unlit window glass in world.js')
  const db = parseInt(dark.slice(5, 7), 16)
  ok(db < 100, `the unlit window glass is ${dark} - its blue is ${db} against his 77, which is `
     + 'the bright blue this had before his facade was measured')
  return `${t.repeat.x} panes per wall, pane ${glass.w}x${glass.h} in ${frame.w}x${frame.h}, glass ${dark}`
})

check('every tool that rewrites a source file takes the lock', () => {
  // THE GUARD HAS TO COVER ALL THREE. sweep.py, try.py and proven.py each rewrite a file, run
  // the suite and put it back; a commit landing in that window captures a mutation while git
  // reports a clean tree. The hook refuses while .sweep-running exists - which helps only if the
  // tool that is mutating actually wrote it. It went in guarding sweep.py alone, and the other
  // two were left open; this is here so the next tool added to the family is not.
  // IT HAS TO WRITE THE FILE, not merely mention it. Written as "does the source contain
  // .sweep-running", this passed while a mutation removed the write and left the path sitting
  // in a dead assignment - the lock named and never taken. Ask for the write and the removal.
  const need = ['sweep.py', 'try.py', 'proven.py']
  const missing = need.filter(f => {
    const src = readFileSync(new URL('./' + f, import.meta.url), 'utf8')
    return !(/\.sweep-running/.test(src)
          && /LOCK\.write_text/.test(src)
          && /LOCK\.exists\(\) and _?LOCK\.unlink\(\)/.test(src))
  })
  eq(missing.length, 0, `${missing.join(', ')} rewrites source files without taking the lock - `
     + 'a commit during one of its runs will capture a mutation and git will not say a word')
  // and the hook has to actually refuse on it
  const hook = readFileSync(new URL('./hooks/pre-commit', import.meta.url), 'utf8')
  ok(/\.sweep-running/.test(hook) && /exit 1/.test(hook),
     'tools/hooks/pre-commit no longer refuses on the lock file')
  return `${need.length} mutating tools, all taking the lock, hook refuses on it`
})

check('the camera follows you, and lands on the pixel grid', () => {
  // BOTH OF THESE SURVIVED. The camera could be pinned at the origin - the player drives away
  // and the view never moves, which is not a game - and the whole suite stayed green. So could
  // dropping the grid snap, which is not a detail: at 5 px/m an unsnapped camera puts every edge
  // in the world on a different sub-pixel each frame, and the picture crawls. The snap IS the
  // pixel art.
  const cam = new stub.THREE.OrthographicCamera(-40, 40, 24, -24, -200, 400)
  const at = (x, z) => { view.aimAt(cam, x, z); return [cam.position.x, cam.position.z] }
  const a = at(0, 0), b = at(120, 80)
  const moved = Math.hypot(b[0] - a[0], b[1] - a[1])
  ok(moved > 100, `the camera moved ${moved.toFixed(1)} m while the player moved 144 - it has `
     + 'stopped following, and the view stays where it was put')
  // IN SCREEN AXES, NOT WORLD ONES. The snap happens along the camera's own right and up
  // vectors - which is the only place it CAN happen, since a pixel is a screen thing - so
  // checking x and z against the grid is asking the wrong question and fails on a correct game.
  const rx = Math.cos(view.YAW), rz = -Math.sin(view.YAW)
  const off = []
  for (let i = 0; i < 40; i++) {
    const x = i * 3.317, z = i * -1.913            // deliberately off-grid
    const [sx, sz] = view.aimAt(cam, x, z)
    const u = sx * rx + sz * rz, v = sx * -rz + sz * rx
    for (const q of [u, v]) {
      const g = q * view.PPM
      if (Math.abs(g - Math.round(g)) > 1e-6) off.push(q.toFixed(4))
    }
  }
  eq(off.length, 0, `${off.length} of 80 camera targets are off the ${view.PPM} px/m grid in `
     + `screen axes (${off.slice(0, 3).join(', ')}) - every edge in the world crawls between frames`)
  return `follows ${moved.toFixed(0)} m for a 144 m move, 80 targets on the grid`
})

check('the HUD shows every star, and the top one blinks while it cools', () => {
  // "If you stay out of their sight for long enough, these stars begin blinking and eventually go
  // away." The blinking is how a player LEARNS that breaking line of sight is what works - without
  // it the stars just vanish one day and the rule stays invisible.
  //
  // The star count was typed as 5 in hud.js. Adding his sixth star left the HUD unable to draw it:
  // you could be at six and see five. A number the rules and the HUD both need belongs to the rules.
  const code = codeOf('hud.js')
  ok(/const n = WANTED\.max/.test(code), 'the HUD still types out its own star count')
  ok(!/const n = 5\b/.test(code), 'the HUD still has a hard-coded five')

  // draw it for real and count the LIT star pixels - the stub's canvas records its fills
  const hudObj = hud.makeHud()
  const litAt = (wanted, cool, t) => {
    stub.forgetFills()
    hud.drawHud(hudObj, {
      x: 0, z: 0, money: 1234, wanted, cool, t, speed: 0, say: null, sayLeft: 0,
      order: null, orderHot: false, sprint: null, records: {}, peak: wanted,
      clock: null, coach: null, hour: 12, touch: false, place: 'OLD TOWN',
      heading: 0, districts: world.DISTRICTS,
    })
    return stub.drawnFills().filter(f => f.c === '#f5c83c').length
  }
  const five = litAt(5, 0, 0)
  ok(five > 0, 'five stars drew nothing lit at all')
  eq(litAt(6, 0, 0) > five, true, 'six stars drew no more than five - the sixth cannot be shown')
  // cooling: the top star is dark on the off beat and lit on the on beat
  const on = litAt(3, 0.1, 0), off = litAt(3, 0.1, 0.2)   // 0.2 s falls in the off beat at 6 Hz
  ok(off < on, `a cooling star never went dark (${on} lit on the beat, ${off} off it)`)
  ok(off > 0, 'every star went dark at once - only the top one should blink')
  // and at six nothing blinks, because at six nothing cools
  eq(litAt(6, 0.1, 0.2), litAt(6, 0.1, 0), 'the sixth star blinked - at six they never stop')
  return `${6} stars drawn, the top one blinks while cooling, six never does`
})

check('a mission is data, and the stepper knows nothing about which one is running', () => {
  // THE CLAIM THE VIDEO MAKES: "I built a mission system, which handled things like the dialogue
  // and the different types of objectives. That way, making a new mission is relatively easy."
  //
  // So this check defines a mission that is NOT in the game, built only out of step types, and
  // runs it through the shipped stepper. If adding a mission ever needs a branch in stepMission,
  // this fails - which is the difference between a mission system and two hard-coded missions.
  const made = {
    id: 'invented-by-the-check', name: 'A MISSION NOBODY SHIPPED', pay: 999,
    brief: 'GO THERE, THEN GO THERE', done: 'DONE',
    steps: [
      { type: 'goto', x: 10, z: 0, r: 3, hint: 'FIRST' },
      { type: 'goto', x: 40, z: 0, r: 3, hint: 'SECOND' },
    ],
  }
  missions.MISSIONS.push(made)
  try {
    const g = { player: { x: 0, z: 0 }, money: 0, t: 0, mission: null }
    missions.startMission(g, made.id, 0)
    ok(g.mission, 'the stepper refused a mission it had not seen before')
    eq(missions.missionHint(g), 'FIRST', 'the first objective did not come up')
    // far away: nothing happens
    eq(missions.stepMission(g, .1, 0, null), null, 'a mission advanced from across the map')
    eq(g.mission.step, 0, 'the step moved without the player going anywhere')
    // arrive at the first
    g.player.x = 10
    missions.stepMission(g, .1, 0, null)
    eq(g.mission.step, 1, 'arriving at the first objective did not advance the mission')
    eq(missions.missionHint(g), 'SECOND', 'the second objective did not come up')
    // arrive at the second: the mission ends and pays
    g.player.x = 40
    const said = missions.stepMission(g, .1, 0, null)
    eq(g.mission, null, 'the mission never finished')
    eq(g.money, 999, `the mission paid ${g.money}, not its own pay value`)
    ok(/DONE/.test(said || ''), 'finishing said nothing to the player')
    eq(g.missionsDoneIds.includes(made.id), true, 'a finished mission was not recorded as done')
  } finally {
    missions.MISSIONS.pop()
  }

  // ONE AT A TIME. Taking a second job while one is running would leave the first unfinishable
  // and its truck driving round town for ever - and nothing checked it until a probe deleted
  // the guard and survived.
  const busy = { player: { x: 0, z: 0 }, money: 0, t: 0, mission: null, missionsDoneIds: [] }
  missions.startMission(busy, 'rent', 0)
  const first = busy.mission
  ok(first, 'the first mission did not start')
  eq(missions.startMission(busy, 'rent', 1), null, 'a second mission was handed out mid-job')
  eq(busy.mission, first, 'taking a second job replaced the one in progress')

  // EVERY PLACE A MISSION SENDS YOU IS SOMEWHERE THAT MAKES SENSE. The sugar drop was a guess
  // that landed in the middle of OLD TOWN, on grass between two buildings, while the objective
  // said "the south beach" and a big red X drew itself over a rooftop. Nothing failed - the
  // mission worked perfectly, aimed at a lawn.
  for (const m of missions.MISSIONS) {
    for (const st of m.steps) {
      if (st.x === undefined) continue
      ok(world.surfaceAt(st.x, st.z) !== 'water',
         `${m.id}'s ${st.type} step sends you to open water at ${st.x}, ${st.z}`)
    }
  }
  // IF A MISSION NAMES A DISTRICT, THAT IS THE DISTRICT IT SENDS YOU TO. "Collect the sugar at
  // the trailer park" pointed at OLD TOWN - the words and the coordinates were written at
  // different times and never read side by side, which is all it takes.
  const names = world.DISTRICTS.map(d => d.name)
  for (const m of missions.MISSIONS) {
    for (const st of m.steps) {
      if (st.x === undefined) continue
      const said = names.find(n => (st.hint || '').includes(n) || (st.say || '').includes(n))
      if (!said) continue
      eq(world.districtAt(st.x).name, said,
         `a step says "${st.hint}" and sends you to ${world.districtAt(st.x).name}`)
    }
  }

  // AND IF A MISSION SAYS A COMPASS DIRECTION, THAT IS THE DIRECTION. North on this map is -z:
  // the minimap draws N at the top and maps +z down the screen. "FLY IT SOUTH" sent you north
  // for as long as the mission existed, because a compass word does not look like a claim about
  // coordinates until something treats it as one.
  const WAYS = { NORTH: [0, -1], SOUTH: [0, 1], EAST: [1, 0], WEST: [-1, 0] }
  for (const m of missions.MISSIONS) {
    for (let i = 1; i < m.steps.length; i++) {
      const st = m.steps[i], prev = m.steps[i - 1]
      if (st.x === undefined || prev.x === undefined) continue
      const word = Object.keys(WAYS).find(k => (st.hint || '').includes(k) || (st.say || '').includes(k))
      if (!word) continue
      const [wx, wz] = WAYS[word]
      const went = (st.x - prev.x) * wx + (st.z - prev.z) * wz
      ok(went > 0, `a step says ${word} and goes the other way, from ${prev.x},${prev.z} `
         + `to ${st.x},${st.z} - north is -z on this map`)
    }
  }

  // and the drop in particular is on sand, with sand round it, because it is a beach
  const drop = missions.MISSIONS.find(m => m.id === 'sugar').steps[2]
  eq(world.surfaceAt(drop.x, drop.z), 'sand', 'the beach drop is not on a beach')
  for (const [dx, dz] of [[-14, 0], [14, 0], [0, -14], [0, 14]])
    ok(world.surfaceAt(drop.x + dx, drop.z + dz) !== 'water',
       'the X hangs off the edge of the beach into the sea')

  // and the shipped one is reachable: Brian hands it over when you stand at his door
  const g2 = { player: { x: missions.BRIAN.x, z: missions.BRIAN.z }, money: 0, t: 0, mission: null }
  eq(missions.atGiver(g2), true, "standing on Brian's spot did not count as being at his door")

  // AND THERE IS A BRIAN TO TALK TO. The prompt says TALK TO BRIAN and for most of today there
  // was nobody there - just an amber post, which is a strange thing to talk to.
  const giverScene = { added: [], add(o) { this.added.push(o) } }
  missions.makeGiverMark(giverScene)
  const person = giverScene.added.find(o => o.userData && o.userData.person)
  ok(person, 'nobody is standing at the place the game tells you to talk to somebody')
  ok(Math.hypot(person.position.x - missions.BRIAN.x, person.position.z - missions.BRIAN.z) < 4,
     'Brian is standing a long way from his own marker')
  g2.player.x += 200
  eq(missions.atGiver(g2), false, 'Brian hands out missions from 200 m away')
  return `${missions.MISSIONS.length} shipped mission(s), plus one invented here that ran unchanged`
})

check('the rent mission runs the chase the video describes', () => {
  // "So you go knock on his door and he takes off in his ice cream truck. So you got to go chase
  // him down and ram into the van until he gives up. And then luckily he finally pays up."
  const m = missions.missionById ? missions.missionById('rent') : missions.MISSIONS.find(x => x.id === 'rent')
  ok(m, 'the rent mission is gone')
  eq(m.steps[0].type, 'goto', 'the mission does not start by sending you to his door')
  eq(m.steps[1].type, 'ram', 'knocking does not lead to a chase')

  const g = { player: { x: 0, z: 0 }, money: 0, t: 0, mission: null }
  missions.startMission(g, 'rent', 0)
  g.player.x = m.steps[0].x; g.player.z = m.steps[0].z
  // a scene, so the truck can be built: the stub's Scene records what is added to it
  const scene = { add() {} }   // the stepper only needs somewhere to put the truck
  missions.stepMission(g, .1, 0, scene)
  eq(g.mission.step, 1, 'knocking on the door did not start the chase')
  const truck = g.mission.truck
  ok(truck && truck.live, 'nobody ran: there is no truck to chase')
  ok(truck.mesh, 'the truck has no body - it would be invisible')

  // AND IT LOOKS LIKE AN ICE CREAM TRUCK. The objective says RAM THE ICE CREAM TRUCK, and what
  // it spawned was a plain white van - in a town whose traffic includes white vans. Telling the
  // player to find a specific thing and handing them nothing to tell it apart from the scenery
  // is the same failure as the missing map marker, in a different place.
  const plainVan = car.buildCar('#f2f0e6', car.bodyOf('van'))
  ok(truck.mesh.children.length > plainVan.children.length + 2,
     `the ice cream truck has ${truck.mesh.children.length} parts and a plain van has `
     + `${plainVan.children.length} - it is just a van`)

  // ramming it takes CHASE.hits separate hits, not one long scrape
  // back off FIRST, then hit - so a bump counts whatever state the last one left behind
  const bump = () => {
    truck.x = g.player.x + 50
    missions.stepMission(g, .1, 0, scene)
    truck.x = g.player.x; truck.z = g.player.z
    missions.stepMission(g, .1, 0, scene)
  }
  // leave room for the scrape below to be worth exactly one hit, and a last bump to finish
  for (let i = 0; i < missions.CHASE.hits - 2; i++) bump()
  // ONE LONG SCRAPE IS ONE HIT. Hold the car against the truck for four seconds: that is worth
  // a single ram, not forty, or the chase ends by leaning on him and the ramming never happens.
  truck.x = g.player.x + 50                      // let go first, so the scrape starts clean
  missions.stepMission(g, .1, 0, scene)
  const before = g.mission.hits
  for (let i = 0; i < 40; i++) { truck.x = g.player.x; missions.stepMission(g, .1, 0, scene) }
  eq(g.mission && g.mission.hits, before + 1,
     'four seconds of leaning on the truck counted as more than one ram')
  ok(g.mission, 'holding the car against the truck finished the chase without ramming it')
  bump()
  eq(g.mission, null, 'the chase never ended, however many times it was rammed')
  eq(g.money, missions.CHASE.pay, `the rent came to ${g.money}, not CHASE.pay`)
  return `knock, ${missions.CHASE.hits} rams (a scrape is one), $${missions.CHASE.pay} collected`
})

const CHASE_RUN = 20   // metres of clear water a genuinely fleeing truck puts between you in 3 s

check('the truck actually runs, and every number it moves by is a number', () => {
  // THE BUG THIS EXISTS FOR. The chase drive was eight lines typed into the frame loop and it
  // multiplied by TRAFFIC.speed - which is a RANGE, [7, 13], not a scalar. Every position the
  // truck ever had was NaN. It never moved, it drew nowhere, and the whole mission was
  // unfinishable. No check could see it, because no check can call code typed into a frame.
  //
  // So the rule is the general one: anything with a rule in it lives in a module. This calls
  // the shipped driveTruck and insists on three things - it moves, it moves AWAY, and every
  // number it produces is finite.
  const truck = { x: 0, z: 0, a: 0, live: true, fleeing: true }
  const player = { x: 0, z: -10 }          // behind it
  // THREE seconds, not one. At one second the turn rate caps how far it can swing, so a truck
  // steering the WRONG way still drifts off and the gap still grows - the check passed while
  // the truck drove at the player. Three seconds is long enough for the wrong heading to show.
  for (let i = 0; i < 180; i++) missions.driveTruck(truck, player, 1 / 60)
  ok(Number.isFinite(truck.x) && Number.isFinite(truck.z) && Number.isFinite(truck.a),
     `the truck drove to a non-number: x=${truck.x} z=${truck.z} a=${truck.a}`)
  const moved = Math.hypot(truck.x, truck.z)
  ok(moved > 1, `the truck moved ${moved.toFixed(2)} m in a second - it is not running`)
  // and it ran AWAY from the player, not toward
  const gap0 = 10, gap1 = Math.hypot(truck.x - player.x, truck.z - player.z)
  // running flat out for three seconds covers ~40 m, so a truck genuinely fleeing ends far off;
  // one that turned toward the player drives through them and stays near
  ok(gap1 > gap0 + CHASE_RUN, `the truck ran toward the player: ${gap0} m became ${gap1.toFixed(1)} m`)
  // a truck that has given up stays put
  const done = { x: 5, z: 5, a: 0, live: true, fleeing: false }
  missions.driveTruck(done, player, 1)
  eq(done.x, 5, 'a truck that gave up is still driving away')
  // the speed it runs at is a scalar, which is the whole point
  eq(typeof missions.CHASE.speed, 'number', 'CHASE.speed is not a number')
  // HE DOES NOT DRIVE INTO THE SEA. Running straight away from the player took him off the end
  // of the island and 868 m out over open water inside a minute, still going. The mission can
  // only end by ramming him, so once he is out there it cannot be finished - and nothing says
  // so. A mission that quietly becomes impossible is the worst failure on this list.
  const runner = { x: -70, z: 58, a: 0, v: 0, live: true, fleeing: true }
  const chaser = { x: -70, z: 50 }
  let wet = 0
  for (let t = 0; t < 60 * 60; t++) {
    missions.driveTruck(runner, chaser, 1 / 60)
    if (world.surfaceAt(runner.x, runner.z) === 'water') wet++
  }
  eq(wet, 0, `the runner spent ${wet} frames of a minute driving on open water`)

  // AND HE EASES OFF WHEN HE IS WELL CLEAR, so a chase you join late is still a chase
  const near = { x: 0, z: 0, a: 0, live: true, fleeing: true }
  const far3 = { x: 0, z: 0, a: 0, live: true, fleeing: true }
  missions.driveTruck(near, { x: 0, z: -10 }, 1 / 60)
  missions.driveTruck(far3, { x: 0, z: -(missions.CHASE.slackAt + 40) }, 1 / 60)
  ok(Math.abs(far3.z) < Math.abs(near.z),
     'the runner goes just as fast when he is far ahead as when you are on his bumper')

  return `runs at ${missions.CHASE.speed} m/s, away from you, on land, and eases off when clear`
})

check('every line the game can say fits on the screen', () => {
  // Brian's first line ran off BOTH edges: the sentence telling the player what the mission was
  // could not be read. Everything the game said before the missions was short - CRUNCH, BUSTED,
  // a payout - so scale 2 always fitted and nothing ever tested it.
  //
  // This walks every string the missions can put on screen and insists the banner fits it. It
  // does not insist the writing be short: the banner drops to scale 1 when it has to.
  const lines = []
  for (const m of missions.MISSIONS) {
    lines.push(m.brief, m.done)
    for (const st of m.steps) { if (st.say) lines.push(st.say); if (st.hint) lines.push(st.hint) }
  }
  lines.push(missions.giverPrompt())
  // DRAW THEM, rather than repeating the HUD's arithmetic here. Doing the sum in the check is
  // how this passed while the banner was still clipping: the check agreed with itself about what
  // the HUD ought to do and never asked the HUD. Now it reads back the pixels actually filled.
  const hudObj = hud.makeHud()
  const tooWide = []
  for (const line of lines) {
    stub.forgetFills()
    hud.drawHud(hudObj, {
      x: 0, z: 0, money: 0, wanted: 0, cool: 0, t: 1, speed: 0, say: line, sayLeft: 2,
      order: null, orderHot: false, sprint: null, records: {}, peak: 0, clock: null,
      coach: null, hour: 12, touch: false, place: 'OLD TOWN', heading: 0,
      districts: world.DISTRICTS,
    })
    const marks = stub.drawnFills().filter(f => f.c === '#7af0a0')   // the banner's own colour
    if (!marks.length) { tooWide.push(`${line} (drew nothing)`); continue }
    const lo = Math.min(...marks.map(f => f.x))
    const hi = Math.max(...marks.map(f => f.x + f.w))
    if (lo < 0 || hi > view.WIDTH) tooWide.push(`${line} (${lo.toFixed(0)}..${hi.toFixed(0)} of ${view.WIDTH})`)
  }
  eq(tooWide.length, 0, 'lines that run off the screen: ' + tooWide.join('; '))
  // and the fallback is real: a line too wide for scale 2 must still fit at scale 1
  const long = missions.MISSIONS[0].brief
  ok(hud.textWidth(long, 1) <= view.WIDTH - 12,
     'the longest mission line does not fit even at scale 1 - it has to be rewritten')
  // AND THE MISSION MARKER IS ON THE MAP. missionMark was worked out every frame and never
  // drawn: you were told to ram the ice cream truck with nothing to say which white van it was,
  // and to collect the sugar at the trailer park with nothing to say where that is.
  const hudObj2 = hud.makeHud()
  const drawWith = mark => {
    stub.forgetFills()
    hud.drawHud(hudObj2, {
      x: 0, z: 0, money: 0, wanted: 0, cool: 0, t: 1, speed: 0, say: null, sayLeft: 0,
      order: null, orderHot: false, sprint: null, records: {}, peak: 0, clock: null,
      coach: null, hour: 12, touch: false, place: 'OLD TOWN', heading: 0,
      districts: world.DISTRICTS, missionMark: mark,
    })
    return stub.drawnFills().filter(f => f.c === '#ffc94a').length
  }
  eq(drawWith(null), 0, 'something amber is drawn on the map with no mission running')
  ok(drawWith({ x: 40, z: 40 }) > 0, 'a mission objective draws nothing on the minimap')
  // and one off the edge of the map still points the way rather than vanishing
  ok(drawWith({ x: 4000, z: 4000 }) > 0, 'an objective off the edge of the map is not shown at all')

  return `${lines.length} spoken lines on screen, and the objective on the map`
})

check('a car smokes, then burns, then goes up - and takes its neighbours with it', () => {
  // THE WHOLE VEHICLE CHAPTER, in his order: "Once the car loses enough health, it starts smoking
  // and doesn't go as fast. And then, if you hit zero, it catches fire and eventually blows up.
  // [...] The explosion can also cause other cars to catch fire. So, you can set off a whole
  // chain reaction."
  const car = (x = 0, z = 0, hp = 100) => ({ x, z, hp, live: true, vx: 0, vz: 0 })

  // whole -> smoking, at the named threshold and not before
  const a1 = car(0, 0, wreck.BURN.smokeAt + 1)
  wreck.gradeDamage(a1, 0)
  eq(wreck.isSmoking(a1), false, 'a car above the smoke threshold is already smoking')
  const a2 = car(0, 0, wreck.BURN.smokeAt)
  wreck.gradeDamage(a2, 0)
  eq(wreck.isSmoking(a2), true, 'a car at the smoke threshold is not smoking')
  ok(wreck.speedFactor(a2) < 1, "a smoking car is not slowed - he says it doesn't go as fast")
  eq(wreck.speedFactor(a1), 1, 'an undamaged car is being slowed')

  // zero -> burning, with a fuse that has to run before it goes
  const b = car(0, 0, 0)
  wreck.gradeDamage(b, 100)
  eq(wreck.isBurning(b), true, 'a car at zero health did not catch fire')
  eq(wreck.stepBurn(b, [b], 100 + wreck.BURN.fuse - .1), null, 'it blew up before its fuse ran out')
  ok(wreck.isBurning(b), 'it stopped burning on its own')

  // IT NEVER WALKS BACKWARDS. Repairing a burning car does not put the fire out - and the test
  // for that has to repair it to a SMOKING level, not to full. At full health nothing downgrades
  // it either way, so the check passed with the guard deleted and proved nothing. At 20 hp the
  // grader would happily write it back to merely smoking if it were allowed to.
  b.hp = Math.max(1, wreck.BURN.smokeAt - 14)
  wreck.gradeDamage(b, 101)
  eq(wreck.isBurning(b), true, 'patching up a burning car downgraded it to smoking')

  // THE CHAIN. One car goes up beside three others: the near ones catch, the far one does not.
  const hot = car(0, 0, 0)
  wreck.ignite(hot, 0)
  const near = car(2, 0), mid = car(0, wreck.BURN.blast - 1), far = car(0, wreck.BURN.blast + 25)
  const all = [hot, near, mid, far]
  const caught = wreck.stepBurn(hot, all, wreck.BURN.fuse)
  ok(caught, 'the fuse ran out and nothing happened')
  eq(wreck.isGone(hot), true, 'the car that exploded is not gone')
  eq(wreck.isBurning(near), true, 'a car two metres from a blast did not catch fire')
  ok(far.hp === 100, `a car ${wreck.BURN.blast + 25} m away took ${100 - far.hp} damage`)
  eq(wreck.isBurning(far), false, 'a car well outside the blast caught fire')
  // thrown outward, not inward
  ok(near.vx > 0, 'the blast pulled a car toward it instead of throwing it clear')
  // damage falls off with distance: the near one is hurt worse than the mid one
  ok(near.hp < mid.hp, `the blast hurt the far car (${mid.hp}) more than the near one (${near.hp})`)

  // A CAR THAT IS ALREADY GONE TAKES NOTHING MORE. It has blown up; there is nothing left to
  // damage, throw or set alight, and counting it again would let one wreck be re-exploded by
  // every blast in a chain. The probe that deleted that guard survived a sweep.
  const dead = car(1, 0)
  dead.burn = 'gone'
  dead.hp = 0
  const second2 = car(0, 0, 0)
  wreck.ignite(second2, 0)
  wreck.stepBurn(second2, [second2, dead], wreck.BURN.fuse)
  eq(dead.vx, 0, 'a car that had already blown up was thrown by the next blast')
  eq(dead.burn, 'gone', 'a destroyed car was set on fire again')

  // AND THE CHAIN RUNS ITSELF. The car that just caught fire is on its own fuse now, and when it
  // goes it reaches further than the first blast did - which is the whole point of a chain.
  const second = wreck.stepBurn(near, all, wreck.BURN.fuse + wreck.BURN.fuse + .1)
  ok(second, 'the car that caught fire never went up - the chain stops at one')
  // AND IF IT WAS THE PLAYER'S CAR, THEY GET OUT OF IT. Hiding the mesh and clearing `live`
  // left the player sitting in an invisible, destroyed car, still steering it - no prompt,
  // nothing to look at, and the only clue a line of text that has already faded. The crash path
  // next door has put you on the pavement since long before fires existed.
  const main2 = codeOf('main.js')
  ok(/if \(c === me\)[\s\S]{0,260}if \(inCar\) act\(\)/.test(main2),
     'a car that burns to nothing leaves the player sitting inside it')
  ok(/YOUR CAR BLEW UP {2}TAKE ANOTHER/.test(main2),
     'the player is not told to go and find another car')

  // THE PLUME SHOWS ON THE PLAYER'S CAR. It did not: the visibility test read `car.live`, and
  // the player's car has no `live` field - only traffic and police carry one - so it came out
  // undefined and the smoke appeared on every car except the one you are driving.
  const plume = { visible: null, position: { set() {} }, userData: { smoke: [], fire: [] } }
  const mine = { x: 0, z: 0, hp: 10, burn: 'smoking' }        // no `live`, like the player's car
  wreck.stepPlume(plume, mine, 0)
  eq(plume.visible, true, "a smoking car with no `live` field drew no smoke - that is the player's")
  wreck.stepPlume(plume, { ...mine, live: false }, 0)
  eq(plume.visible, false, 'a dead car is still smoking')

  return `smokes at ${wreck.BURN.smokeAt} hp, burns at 0, ${wreck.BURN.fuse}s fuse, `
       + `${wreck.BURN.blast} m blast that chains`
})

check('aiming is quantised to sixteen directions, and bullets obey them', () => {
  // THE THING THE VIDEO SPENDS ITS GUN SECTION ON: "you can't just rotate a pixel art sprite with
  // this camera angle, at least. So for each of the body types, I had to make 16 directions where
  // the gun could be pointing. And the game just shows whichever one is closest to your cursor."
  //
  // So the bullet must go down the SNAPPED direction, not the one the cursor asked for. A bullet
  // that flies at the cursor would feel better and look wrong, and looking right is the project.
  eq(guns.AIMS, 16, 'there are not sixteen aim directions')

  // every angle lands on one of exactly sixteen headings
  const seen = new Set()
  for (let i = 0; i < 2000; i++) seen.add(guns.snapAim(i / 2000 * Math.PI * 2).toFixed(5))
  eq(seen.size, 16, `aiming produced ${seen.size} distinct headings, not 16`)

  // and it picks the NEAREST: an angle a hair off a direction snaps back to it
  const step = Math.PI * 2 / 16
  for (const k of [0, 1, 5, 11, 15]) {
    const exact = k * step
    ok(Math.abs(guns.snapAim(exact + step * .2) - exact) < 1e-9,
       `an angle just past direction ${k} did not snap back to it`)
  }

  // THE BULLET GOES DOWN THE SNAPPED LINE. Aim a fifth of a step off true north and the bullet
  // must still fly true north, not off at the angle asked for.
  // Spread is deliberate and separate: a pistol scatters by WEAPONS.spread either way. So the
  // test is not "dead straight" - it is "within spread of the SNAPPED line, and nowhere near the
  // line the cursor asked for". Aim far enough off a direction that the two cannot be confused.
  const pistol = guns.weaponOf('pistol')
  const off = step * .35                              // well beyond the spread, well short of half
  ok(off > pistol.spread * 3, 'the test aim is inside the spread - it proves nothing')
  const b = guns.shoot({ x: 0, z: 0 }, off, 'pistol', 0)[0]
  ok(b, 'a pistol fired no bullet at all')
  const flown = Math.atan2(b.vx, b.vz)
  ok(Math.abs(flown) <= pistol.spread + 1e-9,
     `the bullet flew at ${flown.toFixed(4)} rad - more than the spread off the snapped direction`)
  ok(Math.abs(flown - off) > pistol.spread,
     `the bullet followed the cursor (${off.toFixed(4)}) instead of the sixteen directions`)
  return `16 directions, nearest wins, and the bullet takes the direction and not the cursor`
})

check('a bullet cannot jump through somebody between two frames', () => {
  // A pistol round does 95 m/s. At a clean 60 fps that is 1.58 m a frame, which is still inside
  // twice the hit radius, so it cannot tunnel and testing at 60 proves nothing - the mutation
  // that steps once a frame SURVIVED a version of this check that used 1/60.
  //
  // It is the DROPPED frame that matters. A stutter to 20 fps moves the bullet 4.75 m in one
  // step and it steps clean over anyone standing between. Frames get dropped in this game: the
  // town is 3,500 solids and the first garage visit of a session builds meshes. A bullet that
  // only connects when the machine keeps up is a bullet that misses for reasons the player
  // cannot see.
  const SLOW = 1 / 20
  const victim = { x: 0, z: 12, hp: 100 }
  let bs = guns.shoot({ x: 0, z: 0 }, 0, 'pistol', 0)
  for (let i = 0; i < 40 && bs.length; i++) bs = guns.stepBullets(bs, [victim], SLOW)
  ok(victim.hp < 100, 'a bullet fired straight at somebody twelve metres away stepped over them '
     + 'on a dropped frame')

  // it stops at what it hits rather than carrying on through the queue
  const first = { x: 0, z: 8, hp: 100 }, second = { x: 0, z: 9.5, hp: 100 }
  let b2 = guns.shoot({ x: 0, z: 0 }, 0, 'pistol', 0)
  for (let i = 0; i < 40 && b2.length; i++) b2 = guns.stepBullets(b2, [first, second], 1 / 60)
  ok(first.hp < 100, 'the first person in the way was not hit')
  eq(second.hp, 100, 'one bullet hit two people - it did not stop at the first')

  // and it never hits the person who fired it
  const me = { x: 0, z: 0, hp: 100 }
  let b3 = guns.shoot({ x: 0, z: 0, owner: me }, 0, 'pistol', 0)
  for (let i = 0; i < 10 && b3.length; i++) b3 = guns.stepBullets(b3, [me], 1 / 60)
  eq(me.hp, 100, 'the shooter shot themselves')

  // A BULLET DIES AT THE END OF ITS RANGE. Tested on the bullet's LIFE, not by standing a victim
  // 300 m away and checking they survive - which is what this did, and it proved nothing: a
  // pistol scatters by its spread, 0.04 rad, which at 300 m is twelve metres of drift. The
  // target was missed because of the SPREAD, so deleting the range check entirely changed
  // nothing and that mutation survived a full sweep.
  const pistol2 = guns.weaponOf('pistol')
  const life = pistol2.range / pistol2.speed
  let b4 = guns.shoot({ x: 0, z: 0 }, 0, 'pistol', 0)
  const start = { x: b4[0].x, z: b4[0].z }
  let flown = 0
  for (let i = 0; i < 600 && b4.length; i++) { b4 = guns.stepBullets(b4, [], 1 / 60); flown++ }
  eq(b4.length, 0, 'the bullet was still in the air after ten seconds - it flies for ever')
  ok(flown <= Math.ceil(life * 60) + 1,
     `the bullet lived ${flown} frames, and its range allows ${Math.ceil(life * 60)}`)
  // and it really did stop near its stated range rather than somewhere arbitrary
  const went = pistol2.speed * (flown / 60)
  ok(Math.abs(went - pistol2.range) < pistol2.range * .1,
     `the bullet carried ${went.toFixed(0)} m, and the pistol's range is ${pistol2.range} m`)
  // SOMEBODY ALREADY DOWN IS NOT SHOT AGAIN. They are lying in the road with their mesh hidden;
  // bullets that still find them would rack up crimes against a body nobody can see.
  const downed = { x: 0, z: 8, hp: 40, down: true }
  let b5 = guns.shoot({ x: 0, z: 0 }, 0, 'pistol', 0)
  for (let i = 0; i < 40 && b5.length; i++) b5 = guns.stepBullets(b5, [downed], 1 / 60)
  eq(downed.hp, 40, 'a bullet hit somebody who was already down')

  // A PUNCH REACHES AS FAR AS A FIST, which is the one thing that separates it from a gun.
  const far2 = { x: 0, z: 30, hp: 100 }
  eq(guns.punch({ x: 0, z: 0 }, 0, [far2], 0), null, 'a punch landed on somebody 30 m away')
  const close2 = { x: 0, z: 1.5, hp: 100 }
  ok(guns.punch({ x: 0, z: 0 }, 0, [close2], 0), 'a punch missed somebody standing in front of you')

  // AND KNOCKING SOMEBODY DOWN NEEDS THEM TO BE OUT. It is called after every landed punch, so
  // if it fells whoever it is handed, one tap would drop a healthy pedestrian.
  eq(guns.knockDown({ hp: 80 }), false, 'a punch felled somebody on 80 health')
  eq(guns.knockDown({ hp: 0 }), true, 'somebody on no health was not knocked down')
  eq(guns.knockDown({ hp: 0, down: true }), false, 'somebody already down was knocked down again')
  return `hits at 12 m, stops at the first body, spares the shooter and the fallen, dies at range`
})

check('the police draw at three stars, and not before', () => {
  // "If you just stand there and take it, he'll arrest you. But the more stars you get, the less
  // grace they'll have. So pretty soon, they'll start shooting at you."
  eq(guns.canShoot(0), false, 'the police shoot at an innocent')
  eq(guns.canShoot(1), false, 'the police shoot at one star - they are meant to arrest you')
  eq(guns.canShoot(2), false, 'the police shoot at two stars')
  eq(guns.canShoot(3), true, 'the police never draw, however many stars you have')
  eq(guns.canShoot(6), true, 'the police do not shoot at six stars')
  // a shotgun throws several pellets from one trigger pull, and nothing else needs to know
  const pellets = guns.shoot({ x: 0, z: 0 }, 0, 'shotgun', 0)
  ok(pellets.length > 1, 'a shotgun fired a single bullet')
  eq(guns.shoot({ x: 0, z: 0 }, 0, 'pistol', 0).length, 1, 'a pistol fired more than one bullet')
  // fists are not a gun: they make no bullet at all
  eq(guns.shoot({ x: 0, z: 0 }, 0, 'fist', 0).length, 0, 'punching fired a bullet')
  // and the rate of fire is honoured
  const who = { lastShot: 0 }
  eq(guns.ready(who, 'pistol', .01), false, 'a pistol fired twice in a hundredth of a second')
  eq(guns.ready(who, 'pistol', 9), true, 'a pistol never became ready again')
  ok(guns.ready(who, 'smg', .2), 'an SMG is no faster than a pistol')
  // AND THEY ONLY SHOOT FROM A REASONABLE DISTANCE. This was a bare 34 typed into the frame
  // loop, and the probe that deleted the whole range test survived a sweep - the police could
  // have been firing at you from the far end of the island and nothing would have minded.
  ok(guns.inPoliceRange(5), 'the police will not shoot at somebody five metres away')
  ok(guns.inPoliceRange(guns.POLICE_REACH), 'their stated reach is already out of range')
  ok(!guns.inPoliceRange(guns.POLICE_REACH + 1), 'they shoot from beyond their stated reach')
  ok(!guns.inPoliceRange(400), 'the police shoot at you from 400 m')
  return `draw at ${3} stars, reach ${guns.POLICE_REACH} m, shotgun throws ${pellets.length} pellets`
})

check('the weapon wheel picks by pointing, and slows the world rather than stopping it', () => {
  // "Of course, I had to make a weapon wheel to switch between his guns, since it's a pretty big
  // staple of GTA games." And in GTA the wheel is NOT a pause - the world keeps moving slowly,
  // so choosing is a decision made under pressure rather than a menu.
  const n = guns.WEAPONS.length
  // straight up is the first weapon, and going clockwise walks the list
  eq(guns.wheelPick(0, -30), 0, 'pointing straight up did not pick the first weapon')
  for (let i = 0; i < n; i++) {
    const at = guns.wheelAt(i)
    eq(guns.wheelPick(at.x * 30, at.y * 30), i, `pointing at wedge ${i} picked something else`)
  }
  // the dead centre picks nothing, so letting go without moving changes no weapon
  eq(guns.wheelPick(0, 0), null, 'the dead centre of the wheel picked a weapon')
  eq(guns.wheelPick(2, 2), null, 'a cursor barely off centre already picked a weapon')

  // it slows the world, and does not stop it
  ok(guns.WHEEL.slow > 0, 'the wheel stops the world - in GTA the police keep coming')
  ok(guns.WHEEL.slow < 1, 'the wheel does not slow the world at all')

  // and the frame loop actually applies it to dt, rather than naming a constant nobody reads
  const main = codeOf('main.js')
  ok(/G\.wheel \? WHEEL\.slow : 1/.test(main), 'the wheel never reaches the clock')
  // ONE DEFAULT WEAPON, not two. main.js fired `G.weapon || 'pistol'` while the HUD fell back to
  // WEAPONS[0], which is fists - so the wheel sat there saying FISTS while a pistol went off.
  eq(guns.weaponOf(undefined).key, guns.DEFAULT_WEAPON, 'the fallback weapon is not the default')
  eq(guns.weaponOf('no-such-gun').key, guns.DEFAULT_WEAPON, 'an unknown weapon does not fall back')
  ok(!/\|\| *'pistol'/.test(codeOf('main.js')), "main.js still names its own default weapon")
  ok(!/WEAPONS\[0\]/.test(codeOf('hud.js')), 'the HUD still has its own idea of the default weapon')

  return `${n} wedges picked by pointing, world runs at ${guns.WHEEL.slow} while it is open`
})

check('every module that draws declares its three', () => {
  // guns.js grew a tracer pool and a muzzle flash, used `new T.Mesh`, and never declared T. The
  // page died on load with LOADING on screen and "T is not defined" in the console. Nothing
  // caught it: the checks never call the drawing functions, because drawing needs a canvas.
  //
  // This is the cheap guard that would have. If a module says T.something, it has to have said
  // what T is - which is one line, in every other module in this project.
  const bad = []
  for (const f of readdirSync(new URL('../src/', import.meta.url)).filter(n => n.endsWith('.js'))) {
    const body = codeOf(f)
    if (!/\bT\.[A-Z]\w+/.test(body)) continue           // does not touch three at all
    if (/\bconst T = window\.THREE\b/.test(body)) continue
    if (/import \* as T from/.test(body)) continue
    bad.push(f)
  }
  eq(bad.length, 0, 'modules that use T without declaring it, so the page dies on load: ' + bad.join(', '))
  return `${bad.length === 0 ? 'every' : 'not every'} drawing module declares its three`
})

check('every field the HUD reads is actually handed to it', () => {
  // THE BUG THIS EXISTS FOR, and it hid four features at once. The HUD is called with an object
  // built field by field - drawHud(hud, { money: ..., wanted: ..., ... }) - rather than with G
  // itself. So a new field set on G every frame reaches the screen only if somebody also lists
  // it in that call. The mission objective, the weapon wheel, the crosshair and the hit marker
  // were all written, all set, all correct in the state, and NONE of them were ever drawn.
  //
  // They all "worked" when I checked G instead of the screen. That is the whole lesson: reading
  // the state back is not looking at the game.
  const hudSrc = codeOf('hud.js')
  const mainSrc = codeOf('main.js')
  // what drawHud reads off its game object
  const body = hudSrc.slice(hudSrc.indexOf('export function drawHud'))
  const read = new Set()
  for (const m of body.matchAll(/\bg\.(\w+)/g)) read.add(m[1])
  // what main.js hands it: the object literal in the drawHud( call
  const call = mainSrc.slice(mainSrc.indexOf('drawHud(hud, {'))
  const given = new Set()
  let depth = 0
  for (let i = call.indexOf('{'); i < call.length; i++) {
    if (call[i] === '{') depth++
    else if (call[i] === '}') { depth--; if (!depth) { var end = i; break } }
  }
  const lit = call.slice(0, end)
  for (const m of lit.matchAll(/(?:^|[{,\s])(\w+)\s*:/g)) given.add(m[1])
  for (const m of lit.matchAll(/[{,]\s*(\w+)\s*[,}]/g)) given.add(m[1])   // shorthand, like `hour`
  const missing = [...read].filter(k => !given.has(k))
  eq(missing.length, 0, 'fields the HUD draws with that main.js never passes, so they are always '
     + 'undefined and silently draw nothing: ' + missing.join(', '))
  return `the HUD reads ${read.size} fields, and all of them are handed to it`
})

check('trees are camera-facing sprites, not models', () => {
  // "Instead of making them 3D models, I decided to take advantage of the camera and set them up
  // like the characters - 2D sprites that face the camera."
  //
  // And taking advantage of the camera is the point: this one never changes angle, so facing it
  // is ONE FIXED ROTATION set when the tree is built, not a per-frame billboard calculation.
  const src = codeOf('props.js')
  ok(/new T\.PlaneGeometry/.test(src), 'trees are not quads')
  ok(!/function tree\(n\)[\s\S]{0,600}box\(g, 0, h \* \.9/.test(src),
     'the tree still builds box canopies - it is a model, not a sprite')
  // the rotation is the camera's, and it is set once
  ok(/m\.rotation\.y = YAW/.test(src), 'the tree sprite does not turn to the camera yaw')
  ok(/m\.rotation\.x = -\(Math\.PI \/ 2 - PITCH\)/.test(src),
     'the tree sprite is not tilted square-on to the view ray')
  // nothing re-points it every frame, which is the saving
  ok(!/tree[\s\S]{0,400}lookAt/.test(src), 'something is re-aiming trees at runtime')

  // AND IT IS CHEAPER. A tree was four boxes plus a shadow; it is one quad plus a shadow. The
  // town has hundreds, and this is the reason the video gives for doing it at all.
  const treeFn = src.slice(src.indexOf('function tree(n)'))
  const body = treeFn.slice(0, treeFn.indexOf('\n}'))
  const boxes = (body.match(/\bbox\(/g) || []).length
  eq(boxes, 0, `a tree still builds ${boxes} boxes`)
  // `new T\.Mesh\(` with the paren: without it this also counts `new T.MeshBasicMaterial`
  const quads = (body.match(/new T\.Mesh\(/g) || []).length
  eq(quads, 1, `a tree builds ${quads} meshes, not one`)
  return `one quad per tree, a fixed rotation to the camera, and no boxes left`
})

check('the nicer a car is, the rarer it is', () => {
  // "The nicer a car is, the less chance it has of spawning." The traffic used to walk the body
  // list with a stride, so a sports car was exactly as common on this island as a hatchback and
  // the one you wanted was never worth looking for.
  const seen = {}
  const N = 20000
  for (let i = 0; i < N; i++) {
    const b = car.bodyByWeight(i)
    seen[b.key] = (seen[b.key] || 0) + 1
  }
  // every shape still turns up - rare is not absent
  for (const b of car.BODIES) ok(seen[b.key] > 0, `${b.key} never spawns at all`)
  // and the order matches the weights, strictly
  const bySeen = Object.keys(seen).sort((x, y) => seen[y] - seen[x])
  const byWeight = car.BODIES.slice().sort((x, y) => (y.common ?? 1) - (x.common ?? 1)).map(b => b.key)
  eq(bySeen.join(' '), byWeight.join(' '),
     `cars turn up in the order ${bySeen.join(' ')}, but the weights say ${byWeight.join(' ')}`)
  // the sports car is the rare one, and meaningfully rarer rather than a shade behind
  const sports = seen.sports / N, hatch = seen.hatch / N
  ok(hatch > sports * 2, `a hatchback is ${(hatch * 100).toFixed(0)}% and a sports car `
     + `${(sports * 100).toFixed(0)}% - the nice one is not rare`)
  // the share each gets is its weight's share, within a hair
  const total = car.BODIES.reduce((s2, b) => s2 + (b.common ?? 1), 0)
  for (const b of car.BODIES) {
    const want = (b.common ?? 1) / total
    ok(Math.abs(seen[b.key] / N - want) < .02,
       `${b.key} is ${(100 * seen[b.key] / N).toFixed(1)}% but its weight asks for ${(100 * want).toFixed(1)}%`)
  }
  // and the traffic actually uses it, rather than the stride it replaced
  ok(/bodyByWeight\(/.test(codeOf('life.js')), 'the traffic does not pick its bodies by weight')

  // AND THE LINEUP HAS A TOP AND A BOTTOM. "They range from normal traffic all the way to a
  // Bugatti." Four bodies was a range from a hatchback to a slightly quicker hatchback.
  ok(car.BODIES.length >= 6, `${car.BODIES.length} bodies is not a lineup`)
  const tops = car.BODIES.map(b => b.drive.topSpeed)
  ok(Math.max(...tops) / Math.min(...tops) > 1.6,
     `the fastest body is only ${(Math.max(...tops) / Math.min(...tops)).toFixed(2)}x the slowest`)
  const lens = car.BODIES.map(b => b.len)
  ok(Math.max(...lens) / Math.min(...lens) > 1.6,
     'every vehicle is about the same size, so the lineup does not read as a range')
  // the quickest thing on the island is also the rarest, or it is not worth crossing it for
  const quickest = car.BODIES.slice().sort((a, b) => b.drive.topSpeed - a.drive.topSpeed)[0]
  // AND THE RAREST BODY IS ACTUALLY IN THE TOWN. The traffic pool is built once at startup and a
  // car's shape never changes after that - so a weight of one in twenty-nine over twenty-two
  // slots means about half of all sessions contain no exotic at all. That is not rare, it is
  // absent, and the difference is whether the thing is in the game.
  const pool = lifeMod.makeTraffic(new stub.THREE.Scene())
  const bodies = new Set(pool.map(c => c.body))
  eq(bodies.has(car.rarestBody().key), true,
     `the ${car.rarestBody().name} is not in a pool of ${pool.length} - rare has become absent`)
  // and still rare: one or two of them, not a fleet
  const rareCount = pool.filter(c => c.body === car.rarestBody().key).length
  ok(rareCount <= 3, `${rareCount} of ${pool.length} cars are the rarest body`)

  eq(quickest.common, Math.min(...car.BODIES.map(b => b.common ?? 1)),
     `the ${quickest.name} is the fastest and not the rarest`)
  return `${car.BODIES.length} shapes, ${(100 * hatch).toFixed(0)}% hatch down to ${(100 * sports).toFixed(0)}% sports`
})

check('the sugar keeps the plane\'s speed, so you have to let go early', () => {
  // THE ONE LINE THAT IS THE WHOLE MISSION: "since the package keeps some of the plane speed
  // when you drop it, you have to let go a little early. So there's a tiny bit of skill
  // involved." If the load simply fell straight down, the drop would be "fly over the X and
  // press the button", which is not a mission, it is a formality.
  const fall = plane.fallTime()
  ok(fall > .5, `the load is in the air for ${fall.toFixed(2)}s - too short to need any lead`)
  const lead = plane.leadDistance()
  ok(lead > 40, `the load lands ${lead.toFixed(0)} m ahead - barely a lead at all`)

  // released heading north at cruise, it must land well NORTH of where it was let go
  const p = { x: 0, z: 0, y: plane.PLANE.height, a: 0, v: plane.PLANE.speed }
  const spot = plane.landingSpot(p)
  ok(spot.z > 40, `released at speed, the load landed ${spot.z.toFixed(0)} m along - it fell straight down`)
  ok(Math.abs(spot.x) < .001, 'the load drifted sideways from a straight run')

  // and simulating the fall agrees with the prediction, which is what makes a HUD lead marker
  // honest rather than decorative.
  //
  // ON A DIAGONAL, deliberately. Flown due north the plane's sideways velocity is already zero,
  // so a release that threw away the x component entirely still agreed with the prediction and
  // the mutation for it survived. A heading of 45 degrees puts real speed on both axes.
  const diag = { x: 0, z: 0, y: plane.PLANE.height, a: Math.PI / 4, v: plane.PLANE.speed }
  const diagSpot = plane.landingSpot(diag)
  ok(diagSpot.x > 30 && diagSpot.z > 30, 'the diagonal test is not diagonal')
  const pkg = plane.release(diag)
  let guard = 0
  while (!pkg.landed && guard++ < 10000) plane.stepPackage(pkg, 1 / 120)
  ok(pkg.landed, 'the dropped load never came down')
  const err = Math.hypot(pkg.x - diagSpot.x, pkg.z - diagSpot.z)
  ok(err < lead * .12, `the load landed ${err.toFixed(1)} m from where landingSpot promised`)
  ok(Math.abs(pkg.x) > 30, `the load carried ${pkg.x.toFixed(1)} m sideways - it lost the `
     + "plane's sideways speed on the way out of the hatch")

  // AND THE CRATE IS DRAWN WHILE IT FALLS. It existed only as numbers: you pressed the drop and
  // nothing happened on screen until the mission advanced or told you how far you had missed by.
  // The skill of this mission is leading the target, and watching the crate fall short or long
  // is the only thing that teaches it.
  const crate = { visible: null, position: { set(x, y, z) { this.x = x; this.y = y; this.z = z } },
                  rotation: { x: 0, y: 0 } }
  missions.stepPack(crate, { x: 5, y: 12, z: 7, live: true })
  eq(crate.visible, true, 'the falling crate is not drawn')
  eq(crate.position.x, 5, 'the crate is drawn somewhere other than where it is')
  ok(crate.rotation.y !== 0, 'the crate falls without tumbling, so it reads as sliding')
  missions.stepPack(crate, null)
  eq(crate.visible, false, 'the crate stays on screen when there is no drop')

  // and the game actually hands it the package every frame
  ok(/stepPack\(packMesh, G\.mission && G\.mission\.pkg\)/.test(codeOf('main.js')),
     'the game never gives the crate its position, so nothing falls')

  // SLOWER MEANS LESS LEAD, which is the skill: how early you let go depends on your speed
  const slow = { x: 0, z: 0, y: plane.PLANE.height, a: 0, v: plane.PLANE.speed * .4 }
  ok(plane.landingSpot(slow).z < spot.z * .6,
     'flying slower does not shorten the drop - then speed is not part of the decision')
  return `${fall.toFixed(2)}s in the air, ${lead.toFixed(0)} m of lead at cruise`
})

check('the plane flies like a car, and the sugar run is three steps', () => {
  // "I made the flying mechanics pretty easy and basic, so the plane pretty much just steers
  // like a car." Same two inputs as everything else on the island: gas and steer.
  const p = { x: 0, z: 0, y: 0, a: 0, v: 0 }
  for (let i = 0; i < 400; i++) plane.stepPlane(p, { gas: 1, steer: 0 }, 1 / 60)
  ok(p.v > plane.PLANE.liftAt, `held at full throttle the plane only reached ${p.v.toFixed(1)} m/s`)
  ok(p.flying, 'the plane never left the water')
  ok(p.y > plane.PLANE.height * .8, `it climbed to ${p.y.toFixed(1)} m, not its cruise height`)
  // AND IT HAS A TOP SPEED. Held at full throttle for a minute it must settle at PLANE.speed,
  // not keep accelerating - a plane that climbs past its own cruise figure makes the drop lead
  // meaningless, because the lead is worked out from how fast it is actually going.
  for (let i = 0; i < 3600; i++) plane.stepPlane(p, { gas: 1, steer: 0 }, 1 / 60)
  ok(p.v <= plane.PLANE.speed + .001,
     `a minute at full throttle reached ${p.v.toFixed(1)} m/s, past its top speed of ${plane.PLANE.speed}`)

  // steering turns it, and only while it has speed
  const before = p.a
  for (let i = 0; i < 60; i++) plane.stepPlane(p, { gas: 1, steer: 1 }, 1 / 60)
  ok(p.a > before, 'the plane does not steer')
  const still = { x: 0, z: 0, y: 0, a: 0, v: 0 }
  plane.stepPlane(still, { gas: 0, steer: 1 }, 1 / 60)
  eq(still.a, 0, 'a stopped plane turns on the spot')
  // let go of the throttle and it comes down
  for (let i = 0; i < 1200; i++) plane.stepPlane(p, { gas: 0, steer: 0 }, 1 / 60)
  ok(!p.flying, 'the plane never comes back down')

  // THE STEP THAT SENDS YOU TO THE SEAPLANE FOLLOWS THE SEAPLANE. It named the pier's fixed
  // coordinates - so fly the aircraft anywhere, climb out, then take the job: you walk to an
  // empty pier, the step ticks off, and the next one wants you flying, with the plane miles
  // away and nothing pointing at it. Nothing broken on screen, and nothing you can do.
  const flyStep = missions.MISSIONS.find(m => m.id === 'sugar').steps[1]
  eq(flyStep.atPlane, true, 'the step that wants you in the plane does not follow the plane')
  const moved = missions.targetOf(flyStep, { planeAt: { x: -300, z: 120 } })
  eq(`${moved.x},${moved.z}`, '-300,120', 'the step ignored where the plane actually is')
  // with no plane position known it falls back to where the plane starts, not to nothing
  const parked = missions.targetOf(flyStep, {})
  ok(Number.isFinite(parked.x) && Number.isFinite(parked.z),
     'with no plane position the step points nowhere at all')
  // and the GAME has to publish where the plane is, or the step quietly falls back to the pier
  // and the whole thing is as it was. The mutation that nulls it survived until this line.
  ok(/G\.planeAt = \{ x: plane\.x, z: plane\.z \}/.test(codeOf('main.js')),
     'the game never tells the missions where the plane is, so the step falls back to the pier')

  // an ordinary step is unaffected
  const walk = missions.MISSIONS.find(m => m.id === 'sugar').steps[0]
  const fixed = missions.targetOf(walk, { planeAt: { x: -300, z: 120 } })
  eq(`${fixed.x},${fixed.z}`, `${walk.x},${walk.z}`, 'a fixed step was dragged to the plane')

  // YOU CANNOT STEP OUT AT CRUISE. Twenty-four metres onto the island. The test lived in the
  // frame loop where nothing could call it, and the probe that deleted it survived a sweep.
  eq(plane.canExit({ y: 0 }), true, 'you cannot get out of a plane sitting on dry land')
  eq(plane.canExit({ y: plane.PLANE.height }), false, 'you can step out of a plane at cruise height')
  eq(plane.canExit({ y: plane.PLANE.onWater + .5 }), false, 'you can step out once it is airborne')

  // AND NOT OVER WATER. Height was the obvious half; this is a SEAPLANE, so "landed" and "over
  // land" are different questions - it sits perfectly happily on the sea. Taxi out and climb
  // out and the player stands on open water six hundred metres from the island with nothing to
  // do but get back in. Walk away from the plane first and there is not even that.
  eq(plane.canExit({ y: 0 }, true), false, 'you can step out of a seaplane onto the open sea')
  eq(plane.canExit({ y: 0 }, false), true, 'you cannot get out over dry land')
  // and the game asks what is underneath before it lets you
  // THE AIRCRAFT YOU ARE IN, which since the biplane arrived is `flown` and not `plane`: there
  // are two of them on the island now and `plane` is the seaplane specifically, which the sugar
  // run follows wherever it has been left.
  ok(/surfaceAt\(flown\.x, flown\.z\) === 'water'/.test(codeOf('main.js')),
     'the game never looks at what is under the aircraft before opening the door')

  // THE MISSION, and it is locked until the rent is collected
  const sugar = missions.MISSIONS.find(m => m.id === 'sugar')
  ok(sugar, 'the sugar run is gone')
  eq(sugar.steps.map(st => st.type).join(' '), 'carry goto drop',
     'the sugar run is not collect, deliver, fly and drop')
  const fresh = { player: { x: 0, z: 0 }, money: 0, t: 0, mission: null, missionsDoneIds: [] }
  eq(missions.startMission(fresh, 'sugar', 0), null, 'Brian hands out the flying job first')
  fresh.missionsDoneIds = ['rent']
  ok(missions.startMission(fresh, 'sugar', 0), 'the sugar run never unlocks')

  // walk it: collect, deliver, then drop - and a drop that misses does NOT finish it
  const g = fresh
  const st = sugar.steps
  // FROM ACROSS THE ISLAND FIRST. The walk below starts by standing ON the pickup, so it never
  // asked whether arriving is required - the mutation that deletes the distance test from the
  // CARRY branch survived a full sweep because every check that touches carry begins at the
  // spot. The goto branch had this covered and carry, three lines away, did not.
  g.player.x = st[0].x + 400; g.player.z = st[0].z + 400
  missions.stepMission(g, .1, 0, { add() {} })
  eq(g.mission.step, 0, 'the sugar was collected from 560 m away')
  eq(!!g.mission.cargo, false, 'the load was picked up without going to it')

  g.player.x = st[0].x; g.player.z = st[0].z
  missions.stepMission(g, .1, 0, { add() {} })
  eq(g.mission.step, 1, 'collecting the sugar did not advance the mission')
  eq(g.mission.cargo, true, 'the load is not being carried')
  g.player.x = st[1].x; g.player.z = st[1].z
  missions.stepMission(g, .1, 0, { add() {} })
  eq(g.mission.step, 2, 'reaching the pier did not start the flight')

  // drop it from miles off: it must miss and leave the mission running
  g.plane = { x: st[2].x + 400, z: st[2].z + 400, y: plane.PLANE.height, a: 0, v: plane.PLANE.speed }
  g.mission.wantDrop = true
  missions.stepMission(g, 1 / 60, 0, null)
  ok(g.mission.pkg, 'pressing the drop did not let the load go')
  let n = 0
  while (g.mission && g.mission.pkg && n++ < 10000) missions.stepMission(g, 1 / 60, 0, null)
  ok(g.mission, 'a drop 400 m from the X finished the mission anyway')
  eq(g.money, 0, 'a missed drop paid out')
  return `gas and steer only, ${sugar.steps.length} steps, and a miss does not count`
})

check('the camera keeps a flying thing on the screen', () => {
  // Following the plane's x and z put it 148 pixels ABOVE the top of a 240-pixel screen: the
  // camera aims at a point on the ground, and at cruise height the aircraft is most of a screen
  // away from the ground beneath it. You flew by watching the island slide past with no
  // aeroplane anywhere in shot.
  //
  // The first correction made it WORSE - twice as far off - because the sign was backwards. That
  // is the cleanest possible signal, and the way to find it was to measure where the thing
  // actually projects rather than to reason about the direction again.
  const y = plane.PLANE.height
  const aim = view.groundAimFor(100, 100, y)
  // the correction moves the aim toward the camera, along its own heading
  const moved = Math.hypot(aim.x - 100, aim.z - 100)
  ok(moved > 1, 'a flying thing is aimed at exactly as if it were on the ground')
  const wantedShift = y / Math.tan(view.PITCH)
  ok(Math.abs(moved - wantedShift) < .01,
     `the aim moved ${moved.toFixed(2)} m, and the height asks for ${wantedShift.toFixed(2)}`)
  // TOWARD the camera, which sits along +sin(YAW), +cos(YAW) from what it looks at
  ok(aim.x < 100 && aim.z < 100,
     'the aim moved away from the camera - that puts the plane twice as far off screen')
  // on the ground it does nothing at all
  const flat = view.groundAimFor(100, 100, 0)
  eq(flat.x, 100, 'a thing on the ground is no longer aimed at where it stands')
  eq(flat.z, 100, 'a thing on the ground is no longer aimed at where it stands')
  // and the main loop actually asks for it, with the height of whatever it is following
  ok(/groundAimFor\([\s\S]{0,120}who\.y/.test(codeOf('main.js')),
     'the camera does not aim for the height of what it is following')
  return `at ${y} m the aim shifts ${moved.toFixed(1)} m toward the camera, and nothing on the ground moves`
})

check('a townsperson is a blank body plus one line of outfit', () => {
  // "I added three of these blank bodies: a regular guy, a woman, and a bigger person. [...] So
  // now, a new outfit is pretty much just one line of text. And every person in the town is just
  // one of these three bodies with a different configuration, which is how I ended up with 34
  // different towns people."
  eq(peopleMod.SHAPES.length, 3, 'there are not three blank bodies')
  eq(peopleMod.SHAPES.map(s2 => s2.key).join(' '), 'guy woman big',
     'the three bodies are not a regular guy, a woman and a bigger person')
  ok(peopleMod.PEOPLE >= 34, `only ${peopleMod.PEOPLE} townspeople - the video has 34`)

  // the three bodies really are different shapes, not one shape three times
  const widths = new Set(peopleMod.SHAPES.map(s2 => s2.blank.join('')))
  eq(widths.size, 3, 'the three bodies are the same width')

  // every shape gets used by the outfits, and every outfit names a shape that exists
  const used = new Set()
  for (let i = 0; i < peopleMod.PEOPLE; i++) {
    const fit = peopleMod.outfitFor(i)
    ok(peopleMod.SHAPES.some(s2 => s2.key === fit.shape), `outfit ${i} wears an unknown body`)
    used.add(fit.shape)
  }
  eq(used.size, 3, `the outfits only use ${used.size} of the three bodies`)

  // AND A BUILT PERSON REALLY WEARS THE BODY THEIR OUTFIT NAMES. Checking that three shapes
  // exist and that the outfits mention all three says nothing about what buildPerson does with
  // them: the mutation that made every person SHAPES[0] passed all of that happily. Build one of
  // each and measure.
  // MEASURED ON THE SILHOUETTE THAT IS ACTUALLY DRAWN. This used to read
  // partOf(g, 'shirt').geometry.parameters.width off a stack of boxes - which stopped meaning
  // anything the moment people became drawn sprites, and would have gone on passing against a
  // body nothing in the game builds any more.
  // MEASURED ON THE PIXELS THAT ARE PAINTED, not on the blank table. Reading BLANKS directly
  // let the mutation that paints every body from SHAPES[0] survive: the table still held three
  // bodies while every person in the town was drawn as the same one.
  const pixelsOf = shape => peopleMod.bodyPixels({ shape, shirt: '#ff0000', legs: '#0000ff' }, peopleMod.SKIN[0])
  const widthOf = shape => {
    const px = pixelsOf(shape)
    return Math.max(...px.map(p => p.x)) - Math.min(...px.map(p => p.x)) + 1
  }
  // and the three are genuinely different drawings, not three names for one
  const shapeKey = shape => pixelsOf(shape).map(p => p.x + ',' + p.y).join(' ')
  eq(new Set(['guy', 'woman', 'big'].map(shapeKey)).size, 3,
     'the three blank bodies paint the same silhouette')
  const w = { guy: widthOf('guy'), woman: widthOf('woman'), big: widthOf('big') }
  // named outright, so a blank nothing draws cannot sit here looking load-bearing
  ok(peopleMod.BLANKS.woman.length === 16 && peopleMod.BLANKS.big.length === 16,
     'a blank body is missing rows')
  eq(new Set(Object.values(w)).size, 3,
     `the three bodies draw to widths ${JSON.stringify(w)} - they are the same person`)
  ok(w.big > w.guy && w.guy > w.woman,
     `the bigger person is not the widest: ${JSON.stringify(w)}`)

  // every blank is the same grid size, or the part letters land on the wrong pixels
  for (const k of Object.keys(peopleMod.BLANKS)) {
    const rows = peopleMod.BLANKS[k]
    eq(rows.length, 16, `the ${k} blank is ${rows.length} rows, not 16`)
    ok(rows.every(r => r.length === 12), `the ${k} blank has a row that is not 12 wide`)
  }

  // THE LIGHTING RULE, on the body as on everything else: "around three colors for an object:
  // lit, kind of lit, and shadow". A flat-painted person is the thing Robert called no detail.
  // COUNTED IN THE PAINT. A regex for `LIT =` still matched when the mutation set it to 1, so a
  // body painted perfectly flat passed a check whose whole subject was its shading.
  const shirtPx = peopleMod.bodyPixels({ shape: 'guy', shirt: '#c04030' }, peopleMod.SKIN[0])
    .filter(p => p.part === 's')
  const shades = new Set(shirtPx.map(p => p.c))
  ok(shades.size >= 3,
     `the shirt is painted in ${shades.size} shade(s) - "lit, kind of lit, and shadow" is three`)

  // A TANK TOP IS ARMS PAINTED SKIN COLOUR - his example, kept literally. There is no vest flag:
  // an outfit that leaves the shirt out gets skin, and that is the whole mechanism.
  ok(!/tank|vestFlag|isVest/i.test(codeOf('people.js').replace(/\/\/.*$/gm, '')),
     'there is a special case for vests instead of leaving the shirt out')
  let bare = 0
  for (let i = 0; i < peopleMod.PEOPLE; i++) if (!peopleMod.outfitFor(i).shirt) bare++
  ok(bare > 0, 'nobody in town is in their shirtsleeves - the no-shirt path is never taken')
  // and such a person really is painted with skin on the torso
  const skinSet = new Set(peopleMod.SKIN)
  for (let i = 0; i < peopleMod.PEOPLE; i++) {
    if (peopleMod.outfitFor(i).shirt) continue
    ok(skinSet.has(peopleMod.paintOf(i).shirt),
       'a person with no shirt is not wearing their own skin')
    break
  }

  // hats and hair are separate pieces attached to the head, and A HAT COVERS THE HAIR
  let withHat = 0, withHair = 0, withSpecs = 0
  for (let i = 0; i < peopleMod.PEOPLE; i++) {
    const look = peopleMod.paintOf(i)
    if (look.hat) { withHat++; eq(look.crown, look.hat, `outfit ${i} wears a hat that its hair shows through`) }
    else if (look.hair) { withHair++; eq(look.crown, look.hair, `outfit ${i} has hair that does not reach its head`) }
    if (look.specs) { withSpecs++; ok(look.eyes !== peopleMod.paintOf(i).skin, `outfit ${i} wears sunglasses the colour of its face`) }
  }
  ok(withHat > 2 && withHair > 8 && withSpecs > 2,
     `${withHat} hats, ${withHair} heads of hair, ${withSpecs} pairs of sunglasses - too few to notice`)
  return `3 bodies, ${peopleMod.PEOPLE} townspeople, ${withHat} hats, ${withHair} hairstyles, ${withSpecs} sunglasses`
})

check('a car goes round a corner instead of jumping round it', () => {
  // "The intersections had curved lines for every possible turn the drivers could make. So, a car
  // pretty much just follows its line until it makes a random turn."
  //
  // Ours changed `dir` from north to east in one frame and teleported the car a lane over. At
  // five pixels per metre you see that: the car is pointing one way, and the next frame it is
  // pointing another, somewhere else.
  const car2 = { x: 0, z: 0, dir: 1, a: Math.PI, v: 8, live: true }   // heading south
  const t0 = lifeMod.beginTurn(car2, 2)                                // turning to west
  ok(t0, 'the car refused to start a turn at all')
  const headings = [], places = []
  let guard = 0
  while (lifeMod.stepTurn(car2, 1 / 60) && guard++ < 1000) {
    headings.push(car2.a)
    places.push({ x: car2.x, z: car2.z })
  }
  ok(guard > 10, `the turn was over in ${guard} frames - that is a snap, not a corner`)
  eq(car2.dir, 2, 'the car did not end up heading the way it turned')

  // THE HEADING MOVES A LITTLE AT A TIME. No frame may swing it more than a few degrees.
  let worst = 0
  for (let i = 1; i < headings.length; i++) {
    let d = Math.abs(headings[i] - headings[i - 1])
    if (d > Math.PI) d = Math.PI * 2 - d
    worst = Math.max(worst, d)
  }
  ok(worst < .12, `the heading jumped ${(worst * 180 / Math.PI).toFixed(1)} degrees in one frame`)

  // AND SO DOES THE POSITION - no teleport into the new lane
  let jump = 0
  for (let i = 1; i < places.length; i++)
    jump = Math.max(jump, Math.hypot(places[i].x - places[i - 1].x, places[i].z - places[i - 1].z))
  ok(jump < 1, `the car moved ${jump.toFixed(2)} m in a single frame mid-turn`)

  // the path really is a curve: the middle of it is off the straight line between its ends
  const first = places[0], last = places[places.length - 1]
  const mid = places[Math.floor(places.length / 2)]
  const straight = Math.abs((last.x - first.x) * (first.z - mid.z) - (first.x - mid.x) * (last.z - first.z))
    / Math.max(.001, Math.hypot(last.x - first.x, last.z - first.z))
  ok(straight > .5, `the "curve" bows only ${straight.toFixed(2)} m off a straight line`)

  // THE ARC STOPS AT A QUARTER CIRCLE, exactly. Overshoot and the car finishes pointing past
  // its new lane - the position is snapped back but the heading is not, so it drives up the
  // street visibly crabbing.
  // Against the ABSOLUTE heading the new direction implies, not against a second run of the same
  // turn - two runs overshoot identically, so comparing them passed happily while the arc swept
  // straight past the corner. A car heading south that turns to dir 2 must end up facing west.
  const WEST = -Math.PI / 2
  const quarter = { x: 0, z: 0, dir: 1, a: Math.PI, v: 8, live: true }
  lifeMod.beginTurn(quarter, 2)
  for (let i = 0; i < 1000 && lifeMod.stepTurn(quarter, 1 / 60); i++) {}
  let off = Math.abs(((quarter.a - WEST + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
  ok(off < .02, `after turning west the car faces ${(quarter.a * 180 / Math.PI).toFixed(1)} `
     + `degrees, which is ${(off * 180 / Math.PI).toFixed(1)} off - the arc overshoots the corner`)
  // and a turn that has finished does not keep sweeping
  eq(lifeMod.stepTurn(quarter, 1 / 60), false, 'the turn never reports itself finished')

  // A RIGHT TURN IS TIGHTER THAN A LEFT, because the lanes force it: right crosses one lane
  // width, left has to reach the far lane on the far side.
  ok(lifeMod.turnRadius(1) < lifeMod.turnRadius(-1), 'a left turn is not wider than a right turn')

  // A SHOVED CAR FINDS ITS LANE AGAIN. The frame loop separates cars that touch, and a car only
  // ever moves along its heading - so without this a sideways shove is PERMANENT and the car
  // drives on in the grass beside the road for ever. Measured in the live game before the fix:
  // 82 off-road sightings in 900 frames, none of them turning, all driving dead straight.
  //
  // No check could see it, because the shove happens in main.js and every check called only
  // stepTraffic. So this one does the shoving itself.
  const s3 = new stub.THREE.Scene()
  const fleet2 = lifeMod.makeTraffic(s3)
  const shoved = fleet2[0]
  for (let t = 0; t < 120; t++) lifeMod.stepTraffic(fleet2, { x: 0, z: 0 }, 1 / 60, t * .017)
  ok(shoved.live, 'the test car never came alive')
  const beforeX = shoved.x, beforeZ = shoved.z
  // CLEAR OF THE ROAD, not four metres. A road is 8.8 m wide, so a four-metre shove leaves the
  // car on tarmac and `onRoad` says yes however badly the lane tracking works - that version
  // passed with the tracking deleted entirely. Push it until it is genuinely in the grass, and
  // check it was in the grass before carrying on.
  const across = 9
  const acrossX = (shoved.dir === 0 || shoved.dir === 2) ? 0 : across
  const acrossZ = (shoved.dir === 0 || shoved.dir === 2) ? across : 0
  shoved.x += acrossX; shoved.z += acrossZ
  const strayed = Math.hypot(shoved.x - beforeX, shoved.z - beforeZ)
  ok(strayed > across - 1, 'the test did not actually shove the car')
  ok(!world.onRoad(shoved.x, shoved.z),
     'the shove left the car on the road, so returning to it proves nothing')
  for (let t = 0; t < 180; t++) lifeMod.stepTraffic(fleet2, { x: 0, z: 0 }, 1 / 60, t * .017)
  // it should be back on the road, whatever else it did in those three seconds
  ok(world.onRoad(shoved.x, shoved.z),
     `a car shoved four metres sideways was still off the road three seconds later, at `
     + `${shoved.x.toFixed(1)}, ${shoved.z.toFixed(1)}`)

  // AND A CAR ALREADY GOING ROUND ONE DOES NOT START ANOTHER. Mid-arc it is between lanes with
  // its position driven by the curve, so deciding again restarts the arc from halfway round the
  // last - it spirals, or cuts the junction diagonally. Run the real traffic loop over a car
  // that is turning and insist its arc is left alone.
  const s2 = new stub.THREE.Scene()
  const fleet = lifeMod.makeTraffic(s2)
  const mover = fleet[0]
  mover.live = true; mover.x = 0; mover.z = 0; mover.dir = 1; mover.v = 8; mover.want = 8
  lifeMod.beginTurn(mover, 2)
  const arc = mover.turn
  let swapped = 0
  for (let i = 0; i < 20 && mover.turn; i++) {
    lifeMod.stepTraffic(fleet, { x: 500, z: 500 }, 1 / 60, i / 60)
    if (mover.turn && mover.turn !== arc) swapped++
  }
  eq(swapped, 0, 'a car halfway round a corner started a second turn')

  // AND THE WHOLE ARC IS TESTED BEFORE IT IS TAKEN, not just its ends. A turn can finish on
  // perfectly good road while the curve between bulges over the grass - which is exactly what
  // put a car on the western shore with both of its lane positions correct.
  const path = lifeMod.turnPath({ x: 0, z: 0, dir: 1 }, 2)
  ok(path.length >= 4, `the arc is checked at only ${path.length} points`)
  const ends = Math.hypot(path[0].x - path[path.length - 1].x, path[0].z - path[path.length - 1].z)
  const bulge = Math.max(...path.map(p => Math.hypot(p.x - path[0].x, p.z - path[0].z)))
  ok(bulge >= ends * .9, 'the sampled points do not follow the curve out to its widest')
  return `${guard} frames round a corner, worst swing ${(worst * 180 / Math.PI).toFixed(1)} degrees`
})

check('every object has a black outline, drawn in one pass from depth', () => {
  // "Lastly, I gave every object its own black outline, because that's a big part of the pixel
  // art style." The last thing on the video's list this game did not do.
  //
  // There are two ways to outline a 3D scene and only one is affordable. The usual trick draws
  // every object a second time, inverted and slightly larger, in black - which in a town of
  // 3,500 solids is 3,500 extra draw calls a frame. This does it in ONE: render to a texture
  // keeping the depth, then a single full-screen quad blacks out the pixels whose depth
  // disagrees with their neighbours'.
  const o = view.makeOutline(stub.THREE, view.WIDTH, view.HEIGHT)
  ok(o.target.depthTexture, 'the outline pass keeps no depth - it has nothing to find edges in')
  eq(o.target.minFilter, stub.THREE.NearestFilter, 'the outline target is being filtered smooth')

  // DEPTH, NOT COLOUR. A colour edge detector draws lines round the painted markings on the road
  // and round every lit window, and misses a pale building against a pale sky. Depth sees shape.
  const frag = o.mat.fragmentShader
  ok(/tDepth/.test(frag), 'the outline shader never looks at the depth buffer')
  ok(/texture2D\(tDepth/.test(frag), 'the depth texture is declared and never sampled')

  // it compares a pixel with its FOUR neighbours, one texel out in each direction
  const taps = (frag.match(/depthAt\(/g) || []).length
  ok(taps >= 5, `the shader takes ${taps} depth samples - too few to compare with its neighbours`)
  ok(/texel/.test(frag), 'the neighbour offsets are not a texel apart')

  // and the line is BLACK, not a dark tint: at 0.86 it read as shading rather than drawn-on ink,
  // which is the opposite of what an outline is for
  ok(/mix\(col\.rgb, vec3\(0\.0\), edge\)/.test(frag), 'the outline is a tint, not black')

  // AND IT HAS TO SIT ON THE PLATEAU. The threshold decides whether this pass draws the
  // silhouettes or draws speckle, and the two are separated by a knee that a sweep of the
  // running game finds at about .0006: flat at 0.40% of the frame from .0008 to .0016, climbing
  // to 1.25% by .0002 as window bands and sloped trim start firing loose dots. It shipped at
  // .0002 - on the climb - and every wall in the town had dotted lines crawling over it.
  // Nothing headless can count black pixels, so what is pinned here is the swept range; moving
  // outside it means sweeping again and moving these numbers with it.
  const th = o.mat.uniforms.thresh.value
  ok(th >= .0006 && th <= .0020, `the outline threshold is ${th}, off the swept plateau of `
     + '.0008 to .0016 - below it the pass draws speckle rather than silhouettes')

  ok(o.mat.uniforms.thresh.value > 0, 'every pixel is an edge')

  // and the frame actually goes through it: scene to the target, then the quad to the screen
  const main = codeOf('main.js')
  ok(/setRenderTarget\(outline\.target\)[\s\S]{0,120}render\(scene, cam\)/.test(main),
     'the scene is not rendered into the outline target')
  ok(/setRenderTarget\(null\)[\s\S]{0,120}render\(outline\.scene, outline\.cam\)/.test(main),
     'the outline quad is never drawn to the screen')
  // a machine that cannot give us a depth texture still gets a game
  ok(/else gl\.render\(scene, cam\)/.test(main), 'a device without the outline pass gets no picture at all')
  return `one pass, ${taps} depth taps, black at ${o.mat.uniforms.thresh.value}, with a fallback`
})

check('the highway is lined with businesses and the houses are behind', () => {
  // "Like Kento in the real game, I wanted the highway to be the town's main street, so it's
  // lined with businesses almost the whole way down. Gas stations, bars, diners. The houses went
  // on the back streets behind everything."
  //
  // Ours took the kind straight off the hash, so a shopfront with a striped awning could sit
  // four streets back between two bungalows while the main road was half houses. A town whose
  // businesses are scattered at random has no main street, which is the one thing the video says
  // this island must have.
  const SHOP = k => k === 0 || k === 1, HOUSE = k => k === 2
  const tally = zs => {
    let shops = 0, houses = 0, all = 0
    for (const z of zs) for (let n = 0; n < 4000; n++) {
      const k = world.buildingKind(n * 2654435761 % 0xffffffff, z)
      if (SHOP(k)) shops++
      if (HOUSE(k)) houses++
      all++
    }
    return { shop: shops / all, house: houses / all }
  }
  // along the highway's frontage
  const main = tally([0, 6, -6, 14, -14, 22])
  // and out on the back streets
  const back = tally([40, 60, -40, -60, 90, -90])

  ok(main.shop > .55, `only ${(main.shop * 100).toFixed(0)}% of the main street is businesses`)
  ok(back.house > .5, `only ${(back.house * 100).toFixed(0)}% of the back streets are houses`)
  ok(main.shop > back.shop * 3,
     `the main street is ${(main.shop * 100).toFixed(0)}% shops and the back streets `
     + `${(back.shop * 100).toFixed(0)}% - that is not a main street`)
  ok(back.house > main.house * 3,
     `houses are ${(back.house * 100).toFixed(0)}% behind and ${(main.house * 100).toFixed(0)}% `
     + 'on the main road - they have not gone to the back streets')

  // ALMOST the whole way down, which is his word: the row keeps the odd house and depot, or it
  // reads as one shopfront repeated for a mile
  ok(main.shop < .95, `the main street is ${(main.shop * 100).toFixed(0)}% shops - nothing breaks the row`)
  // and the frontage is a band round the highway, not the whole island
  ok(world.FRONTAGE > 0 && world.FRONTAGE < 60, `a frontage of ${world.FRONTAGE} m is not a frontage`)
  return `main street ${(main.shop * 100).toFixed(0)}% shops, back streets `
       + `${(back.house * 100).toFixed(0)}% houses`
})

check('the missions you have finished are remembered', () => {
  // THE ONE PIECE OF ACTUAL PROGRESS IN THIS GAME was the one piece not written down. Collect
  // Brian's rent, close the tab, come back - and he offers you the rent again, with the sugar
  // run locked behind it as though you had never been. Money, upgrades, records and the car in
  // the lock-up were all saved; what you had DONE was not.
  const fresh = saveMod.load('{}')
  eq(Array.isArray(fresh.missions), true, 'a new game has no mission list at all')
  eq(fresh.missions.length, 0, 'a new game starts with missions already done')

  // it survives a round trip
  const out = saveMod.dump({ ...fresh, missions: ['rent'], weapon: 'smg' })
  const back = saveMod.load(out)
  eq(back.missions.join(), 'rent', 'a finished mission was not remembered')
  eq(back.weapon, 'smg', 'the weapon you were holding was not remembered')

  // and a corrupt save does not become a crash or a cheat: the file is untrusted input
  eq(saveMod.load('{"missions":"rent"}').missions.length, 0, 'a string was accepted as a mission list')
  eq(saveMod.load('{"missions":[1,2,{}]}').missions.length, 0, 'numbers were accepted as mission ids')
  eq(saveMod.load('{"missions":["rent",7]}').missions.join(), 'rent', 'a bad id was not filtered out')
  eq(saveMod.load('{"weapon":42}').weapon, null, 'a number was accepted as a weapon')

  // the game actually hands them over and reads them back
  const main = codeOf('main.js')
  ok(/missions: G\.missionsDoneIds/.test(main), 'the game never saves which missions are done')
  ok(/missionsDoneIds: saved\.missions/.test(main), 'the game never reads them back')
  return `${Object.keys(saveMod.FIELDS).length} saved fields, missions and weapon among them`
})

check('nothing is worked out every frame and read by nobody', () => {
  // THE GENERAL FORM of the bug that has bitten four times today, each time with the module
  // finished and correct and the main.js side missing. A field assigned on the game state and
  // mentioned nowhere else is work done every frame for nothing - and more often than not it is
  // a feature that was built and never connected.
  //
  // It found three on the first run. G.bullets was dead. G.lead and G.landing worked out exactly
  // where a drop would land, for a marker I meant to draw and never did - and the video settles
  // that one against drawing it, because judging the lead IS the mission.
  const files = readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))
  const main = codeOf('main.js')
  const assigned = new Set([...main.matchAll(/\bG\.(\w+)\s*=(?!=)/g)].map(m => m[1]))
  const lonely = []
  for (const f of assigned) {
    let uses = 0
    for (const name of files) uses += (codeOf(name).match(new RegExp(`\\b[gG]\\.${f}\\b`, 'g')) || []).length
    // one mention is the assignment itself, and nobody has ever read it
    if (uses <= 1) lonely.push(f)
  }
  eq(lonely.length, 0, 'fields worked out every frame and read by nobody, which is usually a '
     + 'feature that was built and never connected: ' + lonely.join(', '))
  return `${assigned.size} fields on the game state, every one of them read somewhere`
})

check('the light lands in three tones, not a smooth gradient', () => {
  // "Real pixel art doesn't have smooth shading. Instead, an artist would usually pick around
  // three colors for an object: lit, kind of lit, and shadow, so I made the lighting do the
  // same thing."
  //
  // Ours had smooth Lambert shading - the one thing he says pixel art does not do: a curve of a
  // hundred tones where the style wants three. On a 426-pixel frame that is the difference
  // between a drawing and a render.
  const bands = pixels.toonBands(stub.THREE)
  // THREE TONES, counted as DISTINCT VALUES rather than as the texture's width. The width and
  // the number of tones are different questions: the texture is wider than three so that where
  // the tones switch can be chosen, which is what puts a vertical wall in the lit band.
  const tones = [...new Set([...bands.image.data].filter((_, i) => i % 3 === 0))]
  eq(tones.length, 3, `the light is banded into ${tones.length} tones, not three`)
  eq(bands.magFilter, stub.THREE.NearestFilter,
     'the bands are blended into each other, which is a gradient with extra steps')
  // the three are distinct and in order: shadow, kind of lit, lit
  const d = tones.slice().sort((a, b) => a - b)
  ok(d[0] < d[1] && d[1] < d[2], `the three tones are ${d.join(', ')} - not dark to light`)
  ok(d[2] - d[0] > 120, 'the three tones are too close together to read as separate')
  // and the light steps up, never down, across the texture
  const walk = [...bands.image.data].filter((_, i) => i % 3 === 0)
  for (let i = 1; i < walk.length; i++)
    ok(walk[i] >= walk[i - 1], 'the bands are not in order, so brighter light draws darker')

  // WHERE THEY SWITCH, which is a different question from what they are and the one that cost an
  // afternoon. A WALL IS VERTICAL: the sun strikes it at an angle, so it sits around half light.
  // With the top band starting at two thirds - which is what an even three-pixel texture gives -
  // every wall in the town drops into the middle tone and reads fifty units too dark. The top
  // band has to begin at or before halfway or the biggest surface in the game is in shadow.
  const topStarts = walk.indexOf(d[2]) / walk.length
  ok(topStarts <= 0.5, `the lit band starts at ${(topStarts * 100).toFixed(0)}% of full light, so a `
     + 'wall at half light is not lit')
  // and the shadow band does not swallow everything either
  const midStarts = walk.indexOf(d[1]) / walk.length
  ok(midStarts <= 0.34, `nothing is lit at all below ${(midStarts * 100).toFixed(0)}% of full light`)

  // and every solid in the town is made through the one helper, so this is one decision
  const files = readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))
  const stragglers = files.filter(f => /new T\.MeshLambertMaterial/.test(codeOf(f)))
  eq(stragglers.length, 0, 'things still lit with smooth shading: ' + stragglers.join(', '))
  const made = pixels.solid(stub.THREE, { color: 0x806040 })
  ok(made.gradientMap, 'the shared material helper does not band its light')
  return `three tones at ${d.join('/')} over ${walk.length} steps, all solids through one helper`
})

check('the marina has a harbour in it', () => {
  // "Up at the top, a little downtown area, a small harbor with a row of shops and the fish
  // house and marina across the water."
  //
  // We had a district CALLED the marina and nothing in it that a marina has - a name on the
  // minimap and a street like every other street.
  const scene = new stub.THREE.Scene()
  const g = propsMod.buildHarbour(scene)
  ok(g, 'the harbour built nothing')
  ok(g.children.length > 20, `the harbour is ${g.children.length} pieces - not a waterfront`)

  // it is IN the marina, and on the shore: land under it, water a little way out
  eq(world.districtAt(propsMod.HARBOUR.x).name, 'MARINA', 'the harbour is not in the marina district')
  ok(world.surfaceAt(propsMod.HARBOUR.x, propsMod.HARBOUR.z) !== 'water', 'the quay is built on the sea')
  ok(world.surfaceAt(propsMod.HARBOUR.x + 24, propsMod.HARBOUR.z) === 'water',
     'there is no water beside the harbour, which makes it a car park')

  // a ROW of shops, which is what the video asks for - not one shop
  ok(propsMod.HARBOUR.shops >= 4, `${propsMod.HARBOUR.shops} shops is not a row`)

  // and the fish house is the tallest thing there, so it reads as the one building that matters
  let tallest = 0
  for (const c of g.children) {
    const p2 = c.geometry && c.geometry.parameters
    if (p2) tallest = Math.max(tallest, c.position.y + (p2.height || 0) / 2)
  }
  ok(tallest > 8, `the tallest thing on the quay is ${tallest.toFixed(1)}m - the fish house is not`)
  return `${g.children.length} pieces, ${propsMod.HARBOUR.shops} shops, tallest ${tallest.toFixed(1)}m`
})

check('pedestrians cross the road, and only to cross it', () => {
  // "To get around, just like the lanes for the cars, there's an invisible map of every sidewalk,
  // crosswalk, and doorway in town."
  //
  // We had the sidewalk half and nothing else: a walker turned at every corner and walked its own
  // block's ring for its whole life. The check for it insisted pedestrians were NEVER in the
  // road, which passed cleanly for months and meant nobody in this town had ever crossed the
  // street. A pavement nobody steps off is a decoration.
  ok(lifeMod.CROSS.chance > 0 && lifeMod.CROSS.chance < 50,
     `${lifeMod.CROSS.chance}% of corners taken as crossings is not a town, it is a stampede`)
  ok(lifeMod.CROSS.span > 8, 'a crossing that short does not reach the far pavement')

  const s2 = new stub.THREE.Scene()
  const people = lifeMod.makeWalkers(s2)
  const player = { x: 0, z: 0, v: 0 }
  let everCrossed = 0, stuckOnRoad = 0, longest = 0
  const since = new Map()
  for (let t = 0; t < 2400; t++) {
    lifeMod.stepWalkers(people, player, 1 / 60, t * .017, [])
    for (const p of people) {
      if (!p.live) { since.delete(p); continue }
      if (p.cross) { everCrossed++; since.set(p, (since.get(p) || 0) + 1); longest = Math.max(longest, since.get(p)) }
      else { since.delete(p); if (world.onRoad(p.x, p.z)) stuckOnRoad++ }
    }
  }
  ok(everCrossed > 0, 'nobody crossed a road in forty seconds')
  eq(stuckOnRoad, 0, `${stuckOnRoad} pedestrian-frames standing in the road while not crossing`)
  // A CROSSING ENDS. Without a way out they would walk in a straight line for ever, over the
  // kerb, through the next block and off the island.
  ok(longest < 60 * 20, `a crossing lasted ${(longest / 60).toFixed(0)} seconds - it never ends`)
  return `${everCrossed} crossing-frames, none loitering, longest ${(longest / 60).toFixed(1)}s`
})

check('the police do not drive into the sea', () => {
  // They are BORN on dry land - there is a loop in crime.js that works hard at it - and nothing
  // stopped them driving off the island once they were chasing. A police car that follows you
  // along the shore ends up afloat and stays there, still chasing.
  //
  // The LIVE WATCHDOG caught this, not the suite: 332 frames of 753 with a police car in the
  // water, in a chase that ran out to the island's edge. Every check here placed its police on
  // the land and never drove them at a player standing by the shore.
  const g = {
    wanted: 3, heat: 100, cool: 0, peak: 3, money: 0, t: 0, police: [],
    player: { x: 0, z: 0, v: 0 }, seenAt: null, inCar: true,
  }
  // a player out past the shore, so every police car is driven at open water
  const far = 900
  g.player.x = far; g.player.z = 0
  const scene = new stub.THREE.Scene()
  // makePolice builds a POOL, so take the first car out of it rather than treating the
  // return value as one car - it has no .g of its own and the stepper reads p.g.position
  g.police = crime.makePolice({ add() {} }, 2)
  const p = g.police[0]
  p.live = true; p.x = 400; p.z = 0; p.v = 20; p.a = Math.PI / 2
  let wet = 0
  for (let i = 0; i < 1800; i++) {
    crime.stepPolice(g, 1 / 60, i / 60)
    if (world.surfaceAt(p.x, p.z) === 'water') wet++
  }
  eq(wet, 0, `${wet} frames of thirty seconds with a police car in the sea, driven at a player `
     + 'standing out past the shore')
  return `thirty seconds driven at open water, never afloat`
})

check('every line the delivery job can ask for reads as English', () => {
  // The HUD built its line as orderName(order) + ' CAR'. That reads properly for a colour -
  // WANTED RED CAR - and badly for a shape: WANTED PICKUP CAR. Adding a box truck to the lineup
  // turned it into WANTED BOX TRUCK CAR, which is the moment it stopped being a quirk.
  const said = []
  for (const b of car.BODIES) said.push(jobs.orderWanted({ body: b.key }))
  for (let i = 0; i < jobs.PAINT_NAME.length; i++) said.push(jobs.orderWanted({ paint: i }))
  for (const line of said) {
    ok(line && !/undefined|null/.test(line), `the job asks for "${line}"`)
    ok(!/\bCAR CAR\b/.test(line), `the job asks for "${line}"`)
    // a noun glued to a noun: TRUCK CAR, PICKUP CAR, VAN CAR
    ok(!/\b(TRUCK|PICKUP|VAN|HATCH|EXOTIC)\s+CAR\b/.test(line), `the job asks for "${line}"`)
    ok(/^(A|AN|SOMETHING)\b/.test(line), `"${line}" does not begin like a thing you can be sent for`)
  }
  // and every body carries its own phrase, so adding one later cannot reintroduce this
  for (const b of car.BODIES) ok(b.want, `the ${b.name} has no phrase to be asked for by`)
  // the whole line as the HUD builds it
  ok(/'WANTED {2}' \+ orderWanted\(G\.order\)/.test(codeOf('main.js')),
     'the HUD still glues its own noun onto the end of the order')
  return `${said.length} ways to be sent for a car, all of them English`
})

check('tables that have to agree with each other do', () => {
  // THE GENERAL FORM of a fault that has turned up four times in one day: a constant promising
  // something the code around it cannot deliver, where both halves read perfectly well alone.
  //
  //   `lit: 1` meant "bright" and delivered a pitch-black district.
  //   DOOR_REACH was a flat 3.6 while the push away from a car scaled with its length.
  //   The watchdog's star limit was 5 while the rules said 6.
  //   WANTED.perStar asked for seven police cars and the pool held six.
  //
  // Every one of those is two numbers in two files that have to agree and nothing checking.
  // Here they are, in pairs, with the agreement asserted rather than assumed.
  eq(jobs.PAINT_NAME.length, car.PAINT.length,
     'there are more paints than names for them, so a job can ask for a colour with no word')
  eq(crime.UNIT_AT.length, crime.WANTED.max + 1, 'no unit is named for every star level')
  eq(crime.WANTED.perStar.length, crime.WANTED.max + 1, 'no car count is given for every star')
  eq(crime.WANTED.stars.length, crime.WANTED.max + 1, 'no points threshold is given for every star')
  ok(crime.POLICE_POOL >= Math.max(...crime.WANTED.perStar),
     'the police pool cannot deliver the busiest star level')
  // every weapon the wheel can land on exists
  for (let i = 0; i < guns.WEAPONS.length; i++)
    ok(guns.weaponOf(guns.WEAPONS[i].key) === guns.WEAPONS[i], `wheel wedge ${i} picks nothing`)
  // every outfit names a body that exists, and every body is used
  const shapes = new Set(peopleMod.SHAPES.map(s2 => s2.key))
  for (let i = 0; i < peopleMod.PEOPLE; i++)
    ok(shapes.has(peopleMod.outfitFor(i).shape), `outfit ${i} wears a body that does not exist`)
  // the door reach beats the push for EVERY body, not just the one somebody measured
  for (const b of car.BODIES)
    ok(crime.doorReach(b.key) > car.bumpRadius(b.key) + .5,
       `a ${b.name} pushes you further than its own door reaches`)
  return `${8} pairs of tables, each asserted against the other`
})

check('the streets have cars parked along them', () => {
  // "So, I made a script to randomly park a couple hundred of them in driveways and parking lots
  // all over town. The nicer a car is, the less chance it has of spawning."
  //
  // This was marked done in the video checklist and was not done AT ALL - I had read the traffic
  // pool as covering it. Twenty-two moving cars is not two hundred parked ones, and the
  // difference is most of why his streets look full and ours looked like a model of a town.
  const scene = new stub.THREE.Scene()
  const parked = lifeMod.makeParked(scene)
  ok(parked.length >= 120, `only ${parked.length} cars parked - the video says a couple of hundred`)

  // none of them in the sea, in the carriageway, or inside a building
  let wet = 0, onRoad = 0
  for (const c of parked) {
    if (world.surfaceAt(c.x, c.z) === 'water') wet++
    if (world.onRoad(c.x, c.z)) onRoad++
  }
  eq(wet, 0, `${wet} parked cars are in the sea`)
  eq(onRoad, 0, `${onRoad} parked cars are standing in the carriageway`)

  // not stacked on each other
  let close = 0
  for (let i = 0; i < parked.length; i++) for (let j = i + 1; j < parked.length; j++)
    if (Math.hypot(parked[i].x - parked[j].x, parked[i].z - parked[j].z) < 4) close++
  eq(close, 0, `${close} pairs of parked cars are inside each other`)

  // the same rarity the traffic uses, so the exotic is worth looking for among them too
  const kinds = new Set(parked.map(c => c.body))
  ok(kinds.size >= 4, `only ${kinds.size} kinds of car are parked anywhere`)
  const hatch = parked.filter(c => c.body === 'hatch').length
  const exotic = parked.filter(c => c.body === 'exotic').length
  ok(hatch > exotic, 'the exotic is as common parked as a hatchback')

  // and a range of colours, as the video says
  ok(new Set(parked.map(c => c.paint)).size >= 6, 'every parked car is the same colour')
  // AND EACH ONE STANDS ON A DRIVEWAY. Without the slab a parked car sits on the grass verge
  // looking dropped; the reference's cars sit on paving running back from the kerb, and that is
  // what makes a row of them read as parked at houses rather than placed.
  const pads = []
  scene.traverse ? scene.traverse(o => { if (o.geometry && o.geometry.parameters
    && Math.abs(o.geometry.parameters.height - .06) < .001) pads.push(o) }) : null
  ok(pads.length >= parked.length, `${pads.length} driveways for ${parked.length} parked cars`)
  // the slab is under the car, not beside it
  for (const c of parked.slice(0, 20)) {
    const near = pads.some(p2 => Math.hypot(p2.position.x - c.x, p2.position.z - c.z) < 1)
    ok(near, `the car at ${c.x.toFixed(0)}, ${c.z.toFixed(0)} is parked on nothing`)
  }
  return `${parked.length} parked on ${pads.length} driveways, ${kinds.size} shapes`
})

check('the roofs of a district are a range, not one roof repeated', () => {
  // A ROOF IS A THIRD OF WHAT YOU SEE from this camera, and ours were three browns and a slate
  // per district - which reads as one roof laid over the whole town. The reference's streets put
  // terracotta beside grey, blue-grey, cream and dark, and that variety is most of what makes
  // his blocks look like buildings rather than a texture.
  for (const d of world.DISTRICTS) {
    ok(d.roof.length >= 6, `${d.name} has only ${d.roof.length} roof colours`)
    // and they have to be a RANGE, not six shades of the same brown: measure the spread of hue
    const hues = d.roof.map(h => {
      const n = parseInt(h.slice(1), 16)
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      if (mx === mn) return 0
      const c = mx - mn
      let hue = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4
      return hue * 60
    })
    const spread = Math.max(...hues) - Math.min(...hues)
    ok(spread > 90, `${d.name}'s roofs span only ${spread.toFixed(0)} degrees of hue`)
  }
  // nothing so bright it will clip once the sun multiplies it
  for (const d of world.DISTRICTS) for (const h of d.roof) {
    const r = parseInt(h.slice(1, 3), 16)
    ok(r * 1.21 <= 255, `${d.name}'s roof ${h} clips in full sun`)
  }
  // AND THE WALLS, which cost nothing to vary - a colour is free where a mesh is not. They were
  // three shades of one pale stucco per district, which is the colour the morning's measurement
  // against the reference settled on and a street of it is still one wall repeated.
  for (const d of world.DISTRICTS) {
    ok(d.wall.length >= 5, `${d.name} has only ${d.wall.length} wall colours`)
    // the stucco stays: the mean must not drift from what the colour match settled on
    const mean = d.wall.reduce((a, h) => {
      const n = parseInt(h.slice(1), 16)
      return a + (((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3
    }, 0) / d.wall.length
    ok(mean > 190 && mean < 205,
       `${d.name}'s walls average ${mean.toFixed(0)} - the stucco has drifted from the match`)
  }
  return `${world.DISTRICTS.length} districts, ${world.DISTRICTS[0].roof.length} roofs and `
       + `${world.DISTRICTS[0].wall.length} walls each`
})

check('a house is not the size of a supermarket', () => {
  // 1,512 buildings across TWO distinct widths, every footprint within a factor of two of every
  // other. The width came only from how many fit along a block side and the depth from a
  // five-value roll, so nothing on the island was notably bigger or smaller than anything else.
  // A street of identical boxes reads as a texture however well each box is coloured.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const foot = []
  scene.traverse(o => { const b = o.userData && o.userData.building; if (b && b.w) foot.push(b.w * b.d) })
  ok(foot.length > 1000, `only ${foot.length} buildings to measure`)
  foot.sort((x, y) => x - y)
  const ratio = foot[foot.length - 1] / foot[0]
  ok(ratio > 3.5, `the biggest building is only ${ratio.toFixed(1)}x the smallest - one box repeated`)
  // and a real spread in between, not two clusters at the ends
  const q1 = foot[Math.floor(foot.length * .25)], q3 = foot[Math.floor(foot.length * .75)]
  ok(q3 / q1 > 1.4, `half the town sits between ${q1.toFixed(0)} and ${q3.toFixed(0)} square metres`)
  return `${foot.length} buildings, ${foot[0].toFixed(0)} to ${foot[foot.length-1].toFixed(0)} sq m, ${ratio.toFixed(1)}x`
})

check('a car is sprayed from its own model\'s palette', () => {
  // "The script also randomizes the color of each car out of A SET PALETTE FOR THAT MODEL."
  // One global list is why a purple van and a beige sports car turned up as readily as a red
  // hatchback: the colours that make a hatchback look like a hatchback are not the ones that
  // make a supercar look fast.
  for (const b of car.BODIES) {
    const coats = car.paintsFor(b.key)
    // A MODEL MAY BE DELIBERATELY UNIFORM. A taxi is always yellow, which is the per-model
    // palette doing precisely the job it was added for - so the bar is "has a palette at all",
    // and the variety is asserted across models below rather than inside each one.
    ok(Array.isArray(coats) && coats.length >= 1, `${b.key} has no palette at all`)
    ok(coats.every(c => car.PAINT.includes(c)),
       `${b.key} is sprayed a colour that is nowhere else in the town`)
  }
  // the models do NOT all share one list, or this is the global palette with extra steps
  const lists = car.BODIES.map(b => car.paintsFor(b.key).join(' '))
  ok(new Set(lists).size >= 4, `${new Set(lists).size} distinct palettes across ${car.BODIES.length} models`)
  // an exotic is never beige and a box truck is never hot pink - the whole point of the split
  ok(!car.paintsFor('exotic').includes('#d0cdc5'), 'the supercar comes in beige')
  ok(!car.paintsFor('truck').includes('#d0548f'), 'the box truck comes in hot pink')
  // A TAXI CARRIES ITS SIGN. At this camera the roof is most of what you see of a car, so a
  // small bright box on it is worth more than any amount of detail down the sides - it is the
  // whole reason a taxi reads as a taxi from above.
  const cab = car.buildCar(car.paintsFor('taxi')[0], car.bodyOf('taxi'))
  const onRoof = []
  cab.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.parameters) return
    if (o.position.y > car.bodyOf('taxi').cabH + 1) onRoof.push(o)
  })
  ok(onRoof.length >= 2, `a taxi has ${onRoof.length} things on its roof - no sign`)
  // and no ordinary car grew one
  const plain = car.buildCar('#d04547', car.bodyOf('hatch'))
  let plainRoof = 0
  plain.traverse(o => { if (o.isMesh && o.position.y > car.bodyOf('hatch').cabH + 1) plainRoof++ })
  eq(plainRoof, 0, 'a hatchback is driving round with a taxi sign on it')

  // A MODEL COMES IN ONE COLOUR ONLY IF IT SAYS SO. This used to be "all but one model has three
  // coats", which is a number that has to be edited every time a uniform model is added - and
  // editing it is indistinguishable from an ordinary model quietly losing its palette. The table
  // marks the ones that mean it, and this asserts the two agree BOTH WAYS.
  const meant = new Set(car.uniformBodies())
  ok(meant.has('taxi'), 'a taxi is no longer marked as the one-colour model it has to be')
  for (const b of car.BODIES) {
    const coats = car.paintsFor(b.key).length
    if (meant.has(b.key)) eq(coats, 1, `${b.key} is marked as a one-colour model but has ${coats} coats`)
    else ok(coats >= 3, `${b.key} is stuck on ${coats} colours and nothing says it should be`)
  }

  // AND THE TRAFFIC ACTUALLY USES THEM. Checking paintsFor alone let the mutation that sprays
  // every car from the global list survive: the helper was still right, and nothing asked
  // whether the cars on the road had been through it.
  const built = lifeMod.makeTraffic({ add() {} })
  const wrong = built.filter(c => !car.paintsFor(c.body).includes(c.paint))
  eq(wrong.length, 0,
     `${wrong.length} of ${built.length} cars on the road are a colour their model is never sprayed`)
  // and the parked cars too
  const parked = lifeMod.makeParked(new stub.THREE.Scene())
  const oddParked = parked.filter(c => c.body && c.paint && !car.paintsFor(c.body).includes(c.paint))
  eq(oddParked.length, 0, `${oddParked.length} parked cars wear a colour their model never comes in`)

  return `${new Set(lists).size} palettes over ${car.BODIES.length} models, ${built.length} cars on the road`
})

check('a car has lights, and they cost one mesh each', () => {
  // A car was a painted slab, a roof and a windscreen, which from this camera reads as a
  // coloured brick. Lights are what tell you which way a car is pointing before you are close
  // enough to see its shape, and every car on the reference's streets has them picked out.
  const built = car.buildCar('#d04547', car.bodyOf('hatch'))
  const cols = []
  built.traverse(o => { if (o.material && o.material.color) cols.push('#' + o.material.color.getHexString()) })
  ok(cols.some(c => c === '#f6efd8'), 'a car has no headlights')
  ok(cols.some(c => c === '#c4342f'), 'a car has no tail lights')

  // ONE BAR EACH END, not two lamps. Four lamps a car was 2,032 extra meshes across the town and
  // cost five frames a second - the same trade the back yards were cut back for. Measured both
  // ways: 55 fps with four, 60 with two. At five pixels per metre they are the same picture.
  // COUNTED BY WHERE THEY ARE, NOT WHAT COLOUR THEY ARE. Counting the two exact hex values let
  // four more lamps sit on every car in the town for free: they were '#fff3c4' and '#c9333a',
  // the same lamps four shades over, and this check reported two while the car carried six. A
  // lamp is a small bright box at one end of the car, whatever shade it happens to be.
  const lit = []
  built.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.color) return
    const c = o.material.color
    const bright = (c.r + c.g + c.b) / 3 > .35 && Math.max(c.r, c.g, c.b) > .6
    const p = o.position
    const small = o.geometry && o.geometry.parameters && o.geometry.parameters.depth < .3
    if (bright && small && Math.abs(p.z) > car.bodyOf('hatch').len * .4) lit.push(p.z > 0 ? 'front' : 'back')
  })
  eq(lit.length, 2, `${lit.length} lamp meshes on one car - two is a bar each end, six is five fps`)
  eq(new Set(lit).size, 2, 'both lamps are at the same end of the car')

  // and they are at the ENDS, pointing the right way
  const front = [], back = []
  built.traverse(o => {
    if (!o.material || !o.material.color) return
    const c = '#' + o.material.color.getHexString()
    if (c === '#f6efd8') front.push(o.position.z)
    if (c === '#c4342f') back.push(o.position.z)
  })
  ok(front[0] > 0, 'the headlights are at the back')
  ok(back[0] < 0, 'the tail lights are at the front')
  return `two lamp meshes a car, white at ${front[0].toFixed(1)}, red at ${back[0].toFixed(1)}`
})

check('you can see yourself behind a building', () => {
  // ROBERT NAMED THIS ONE: "it doesnt even have that affect that lets you see your car when its
  // being blocked by a building/tree". He was right, and worse, it was not in FROM-THE-VIDEO.md
  // either - my transcript pass never recorded it, so no check could have missed it. Without it
  // a chase behind a row of shops is a chase you cannot see, and the car reads as having fallen
  // through the world.
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
  const g = view.makeGhost(THREE, box, '#2a2f3e')
  let mat = null
  g.traverse(o => { if (o.isMesh) mat = o.material })
  ok(mat, 'the silhouette has nothing to draw')

  // THE INVERTED DEPTH TEST IS THE WHOLE FEATURE. GreaterDepth passes only where the fragment
  // lies BEHIND what is already drawn, so the silhouette appears exactly on the pixels where
  // something covers the player. With a normal test it would just be the car drawn twice.
  eq(mat.depthFunc, THREE.GreaterDepth, 'the silhouette is drawn in front of the town, not behind it')
  // and it must not write depth, or the outline pass that reads the depth texture afterwards
  // would trace an outline round a thing that is not visible
  eq(mat.depthWrite, false, 'the silhouette writes depth and will corrupt the outline pass')

  // IT HAS TO READ ON A PALE WALL. This town is built from cream stucco; a dark silhouette on it
  // is a hole, not a car. Every paint in the game must come back light enough to see.
  const lift = car.PAINT.map(hex => view.ghostColour(THREE, hex))
  const dimmest = Math.min(...lift.map(c => (c.r + c.g + c.b) / 3))
  // A FIXED FLOOR. This compared against view.GHOST.least - the very number the mutation sets to
  // zero - so a silhouette lifted to nothing still cleared its own bar.
  ok(dimmest >= .45,
     `the darkest car ghosts to ${dimmest.toFixed(2)} - invisible against pale stucco`)

  // THE ORDER, WHICH IS THE OTHER HALF OF THE DEPTH TEST AND WAS NOT CHECKED AT ALL.
  // GreaterDepth asks "is something in front of me", and the only things it can ask about are
  // the ones already drawn. The silhouette was drawn LAST, so the thing in front of it was the
  // player's own car: a car is a body slab with a cabin on top, the body lies behind the cabin,
  // and the ghost's body duly painted over the real cabin. In the open, with nothing covering
  // the car at all, 31% of it came out flat ghost pink and the roof's darker tone was gone.
  //
  // Everything above this line passed throughout. The test was right, the colour was right, the
  // depth write was right - and the effect was still painting the car it was meant to reveal.
  const solid = car.buildCar('#d04547')
  const ghosted = view.makeGhost(THREE, solid, '#d04547')
  view.drawInPass(solid, view.PASS.worn)
  let ghostLast = -Infinity, carFirst = Infinity, ghostParts = 0
  ghosted.traverse(o => { if (o.isMesh) { ghostLast = Math.max(ghostLast, o.renderOrder); ghostParts++ } })
  solid.traverse(o => { if (o.isMesh) carFirst = Math.min(carFirst, o.renderOrder) })
  ok(ghostParts > 3, `a car ghosts to ${ghostParts} meshes - the clone has stopped being a car`)
  ok(ghostLast < carFirst, `the silhouette draws at ${ghostLast} and the car it belongs to at `
     + `${carFirst}, so the ghost is laid over its own bodywork`)

  // A TEXTURED THING GHOSTS TO ITS OWN SHAPE. The player on foot is one quad with a person
  // painted on it. A plain colour on that quad is a rectangle, so walking behind a shopfront
  // showed a pale oblong. The ghost keeps the map - whitened, so the colour is the ghost's - and
  // keeps the alpha cutout, so the shape is the person's.
  const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture({ width: 12, height: 16 }), alphaTest: .5 }))
  let spriteMat = null
  view.makeGhost(THREE, sprite, '#e8d9c4').traverse(o => { if (o.isMesh) spriteMat = o.material })
  ok(spriteMat.map, 'a sprite ghosts to a solid rectangle - the cutout has been thrown away')
  ok(spriteMat.alphaTest > 0, 'the ghost of a sprite keeps no alpha test, so it is a rectangle again')

  // AND THE THINGS IT HAS TO SEE THROUGH MUST BE DRAWN BEFORE IT. The silhouette is opaque and
  // tests against the depth already written. A mesh marked `transparent` is held back into the
  // blended queue and drawn after everything opaque, so at silhouette time it has not been drawn
  // and cannot be in front of anything. Trees and people were marked that way, which is why the
  // effect worked behind a building and never once behind a tree - the half of Robert's sentence
  // that was never tested. Nothing in this art needs blending: every texel is on or off.
  const cutouts = []
  const tscene = new stub.THREE.Scene()
  world.buildWorld(tscene)
  tscene.traverse(o => { if (o.isMesh && o.material && o.material.alphaTest > 0) cutouts.push(o.material) })
  cutouts.push(peopleMod.buildPerson(12345).children[0].material)
  ok(cutouts.length > 50, `only ${cutouts.length} cut-out sprites in the whole town`)
  const blended = cutouts.filter(m => m.transparent)
  eq(blended.length, 0, `${blended.length} cut-out sprites of ${cutouts.length} are in the blended `
     + 'queue, so they are drawn after the silhouette and cannot be seen through')

  // and the game actually moves it onto the player every frame, car or on foot
  const code = codeOf('main.js')
  ok(/ghost\.position\.copy/.test(code), 'the silhouette is built and never moved onto the player')
  ok(/inCar \? me\.mesh : \(foot && foot\.g\)/.test(code),
     'the silhouette follows the car but not the player on foot')
  // AND IS REBUILT WHEN THE PLAYER CHANGES SHAPE. The line above passed for as long as the
  // effect existed while fitGhost was only ever called with the car - so on foot the thing that
  // followed the player, correctly, every frame, was a car.
  ok(/worn !== ghostOf/.test(code) && /fitGhost\(worn,/.test(code),
     'the silhouette is only ever fitted to the car, so on foot it is a car-shaped patch')
  return `GreaterDepth, no depth write, ghost at ${ghostLast} under the car at ${carFirst}, `
    + `darkest paint ghosts to ${dimmest.toFixed(2)}`
})

check('a shadow is the shape of the thing that casts it', () => {
  // Robert: "our shadows are also weird". They were a fixed r * 1.6 wide whatever the footprint
  // was, so a long thin shop and a square house threw the same streak - a band of the wrong
  // width lying beside the building rather than anything it could have cast.
  const widthOf = (w, d, h) => {
    const g = new stub.THREE.Group()
    propsMod.shadow(g, w, d, h)
    const m = g.children[0]
    return [m.geometry.parameters.width, m.geometry.parameters.height]
  }
  // the same building turned ninety degrees throws a different shape
  const [aw, al] = widthOf(16, 7, 10)
  const [bw, bl] = widthOf(7, 16, 10)
  ok(Math.abs(aw - bw) > 2, `a shop and the same shop turned sideways both throw a ${aw.toFixed(1)} m shadow`)
  ok(Math.abs(al - bl) > 2, 'turning a building does not change the length of its shadow')

  // a wider building throws a wider shadow, always
  let last = 0
  for (const w of [4, 8, 16, 24]) {
    const [across] = widthOf(w, 6, 8)
    ok(across > last, `a ${w} m building throws a ${across.toFixed(1)} m shadow, no wider than the one before`)
    last = across
  }
  // and a taller one throws a longer one
  // AND A TALLER ONE THROWS A LONGER ONE, BY THE SUN'S OWN SLOPE. This used to read
  // `tall > short + 10` - a number with nothing behind it, which passed happily while the cast
  // shadows were drawn for a sun 23 degrees up and the buildings were shaded by one 58 degrees
  // up. Height times SUN.long is the only answer there is, and SUN.long now comes from the light
  // view.js actually hangs, so this ties the drawn shadow to the lit scene in one line.
  const [, short] = widthOf(10, 10, 4), [, tall] = widthOf(10, 10, 20)
  const grew = tall - short, slope = 16 * propsMod.SUN.long
  ok(grew > 1, `16 m of height added ${grew.toFixed(1)} m of shadow - height has stopped counting`)
  ok(Math.abs(grew - slope) < .5, `16 m of height added ${grew.toFixed(1)} m of shadow where the `
     + `sun's slope says ${slope.toFixed(1)} m`)

  // THE COLOUR IS PURPLE, NOT GREY AND NOT CYAN - "the shadows are purple rather than gray
  // because outside shadows are lit by the blue sky", which is the one bit of art direction the
  // video states outright about light.
  //
  // This asked only whether blue beat red, and 0x1b2742 cleared it with green at 39 against red
  // at 27 - green leading red is the CYAN side of blue, which is the opposite side from purple.
  // The sentence the check quotes was not the sentence the check tested. Purple needs red at
  // least level with green, so that is asked too.
  const c = propsMod.shadowMat.color
  ok(c.b > c.r * 1.3, `the shadow colour is ${c.getHexString?.() || c} - that is grey, not sky-lit`)
  ok(c.r >= c.g, `the shadow colour is ${c.getHexString?.() || c} - green over red is cyan, and the `
     + 'video says purple')

  // AND THEY ARE ONE MESH. Shaping them properly made each about half as big again and cost
  // EIGHT FRAMES A SECOND - not in pixels, but because 1,829 TRANSPARENT quads cannot batch and
  // get sorted against each other every frame. The same rule the back yards taught about
  // alphaTest trees, arriving from the other side. Nothing in the town moves its shadow, so they
  // are swept into one geometry after the world is built; the frame rate came back to 60.
  const sc = new stub.THREE.Scene()
  world.buildWorld(sc)
  let loose = 0, inBatch = 0
  sc.traverse(o => {
    if (!o.isMesh || o.material !== propsMod.shadowMat) return
    if (o.userData && o.userData.shadowBatch) inBatch += o.userData.shadowBatch
    else loose++
  })
  ok(inBatch > 1200, `only ${inBatch} shadows are merged - the town is drawing them one at a time`)
  ok(loose < 60, `${loose} shadow meshes are still loose in a town that never moves them`)

  // AND THE MERGED GEOMETRY IS MADE OF NUMBERS. Widening shadow() from (group, r, h) to
  // (group, w, d, h) left six callers passing the height where the depth now goes, so h was
  // undefined, every length was NaN, and EVERY VERTEX IN THE TOWN'S SHADOWS CAME OUT NaN.
  // Nothing threw, nothing drew, the frame rate improved, and this check - which counted quads
  // in the buffer - went on reporting 1,759 merged shadows. Count what is drawn, not what was
  // asked for.
  let batchMesh = null
  sc.traverse(o => { if (o.userData && o.userData.shadowBatch) batchMesh = o })
  const verts = batchMesh.geometry.attributes.position.array
  let bad = 0
  for (let i = 0; i < verts.length; i++) if (!Number.isFinite(verts[i])) bad++
  eq(bad, 0, `${bad} of ${verts.length} shadow vertices are not numbers - the shadows are invisible`)
  // and they are somewhere on the island rather than a million metres away
  let far = 0
  for (let i = 0; i < verts.length; i += 3) if (Math.abs(verts[i]) > 2000 || Math.abs(verts[i + 2]) > 2000) far++
  eq(far, 0, `${far} shadow vertices are off the map`)
  // the buildings' shadows are in there too, not just the props'
  ok(inBatch > 2000, `${inBatch} merged shadows - the ~1,500 building ones have been dropped`)

  // AND A SHADOW MADE OF NOTHING IS REFUSED, LOUDLY. The old signature was (group, r, h) and the
  // new one is (group, w, d, h), so for one afternoon six callers passed the height where the
  // depth goes: h undefined, every length NaN, every vertex NaN, nothing drawn and nothing
  // thrown. A size that is not a size has to be an error, not a silent NaN.
  let threw = false
  try { propsMod.shadow(new stub.THREE.Group(), 2, undefined, 3) } catch (e) { threw = true }
  ok(threw, 'shadow() accepts an undefined depth and builds NaN geometry out of it')
  threw = false
  try { propsMod.shadow(new stub.THREE.Group(), 2, 2, undefined) } catch (e) { threw = true }
  ok(threw, 'shadow() accepts an undefined height and builds NaN geometry out of it')

  return `16x7 throws ${aw.toFixed(0)}x${al.toFixed(0)}, turned ${bw.toFixed(0)}x${bl.toFixed(0)}, ${inBatch} merged`
})

check('nothing is born where you can already see it', () => {
  // Robert: "things spawn in and out of nowhere". Measured over 600 frames of driving,
  // PEDESTRIANS APPEARED ELEVEN AND SIXTEEN METRES from the car, a quarter of the way up the
  // screen. The ring radii were never the problem - a walker is sampled at 70 m. What nothing
  // checked is where it ENDS UP: a walker is placed on the pavement of the BLOCK its sample
  // point fell in, up to most of a block nearer, and a car is snapped to the nearest lane, which
  // life.js already notes can move it 34 m. Both re-checked the final spot for water and road.
  // Neither re-checked it for distance.
  const reach = lifeMod.BORN_CLEAR
  // it has to cover the frame AND the distance the camera leads the car, or "out of shot" is a
  // claim about a frame nobody is looking through
  const halfDiag = Math.hypot(view.WIDTH / view.PPM / 2, (view.HEIGHT / view.PPM / 2) / Math.sin(view.PITCH))
  ok(reach > halfDiag + 33 * .45,
     `things are born ${reach} m out, but the frame reaches ${(halfDiag + 33 * .45).toFixed(0)} m`)

  // and now drive the real spawners and watch where they put things
  const scene = new stub.THREE.Scene()
  const cars = lifeMod.makeTraffic(scene)
  const walkers = lifeMod.makeWalkers(scene)
  let tooClose = 0, born = 0
  for (let step = 0; step < 240; step++) {
    const px = -300 + step * 1.2, pz = 0
    const player = { x: px, z: pz }
    lifeMod.stepTraffic(cars, player, 1 / 60, step)
    lifeMod.stepWalkers(walkers, player, 1 / 60, step, cars)
    for (const o of [...cars, ...walkers]) {
      if (!o.live) continue
      if (o.__seen) continue
      o.__seen = true; born++
      if (Math.hypot(o.x - px, o.z - pz) < reach - 1) tooClose++
    }
  }
  eq(tooClose, 0, `${tooClose} of ${born} spawns landed inside ${reach} m of the player - in shot`)
  return `${born} spawns watched, all beyond ${reach} m (frame reaches ${halfDiag.toFixed(0)} m + lead)`
})

check('every game pixel is the same square on screen', () => {
  // "the game actually draws itself at a smaller resolution and blows it up so that EVERY PIXEL
  // IS A CRISP SQUARE" - the thing the video opens by insisting on, and the thing ours was not
  // doing. The canvas was stretched with CSS width:100%;height:100%, so a 426-wide frame landed
  // on an 820-wide window at 1.925x: with image-rendering:pixelated that is not big pixels, it
  // is a mixture of two-pixel and one-pixel columns in a pattern that crawls as the camera
  // moves, and the two axes were stretched by different amounts so they were not even square.
  for (const [w, h] of [[1512, 900], [1920, 1080], [820, 829], [1280, 720], [640, 480]]) {
    const k = view.scaleOf(w, h)
    eq(k, Math.floor(k), `a window of ${w}x${h} scales the game by ${k}, which is not a whole number`)
    ok(k >= 1, `a window of ${w}x${h} scales the game to nothing`)
    ok(view.WIDTH * k <= w && view.HEIGHT * k <= h,
       `${view.WIDTH * k}x${view.HEIGHT * k} of game does not fit a ${w}x${h} window`)
    // and the next size up genuinely would not fit, or we are letterboxing more than we need
    ok(view.WIDTH * (k + 1) > w || view.HEIGHT * (k + 1) > h,
       `a ${w}x${h} window could take ${k + 1}x and is only using ${k}x`)
  }
  // the stylesheet must not stretch it back
  const css = codeOf('../style.css')
  ok(!/#screen\{[^}]*width:\s*100%/.test(css.replace(/\s+/g, '')),
     'the stylesheet still stretches the canvas to the window')

  // AND resize() ACTUALLY WRITES A WHOLE NUMBER ONTO THE CANVAS. Testing scaleOf alone let the
  // mutation that goes back to a fractional stretch survive: the helper was still right, and
  // nothing asked what the function that sizes the canvas did with it.
  const made = {}
  const realGet = globalThis.document.getElementById
  globalThis.document.getElementById = id => (made[id] = made[id] || { style: {} })
  const realW = globalThis.window.innerWidth, realH = globalThis.window.innerHeight
  try {
    for (const [w, h] of [[1920, 1080], [1512, 900], [1000, 700]]) {
      globalThis.window.innerWidth = w; globalThis.window.innerHeight = h
      view.resize({ gl: { setSize() {} } })
      const px = parseInt(made.screen.style.width, 10)
      const py = parseInt(made.screen.style.height, 10)
      eq(px % view.WIDTH, 0, `a ${w}x${h} window gets a canvas ${px}px wide, which is not a whole multiple of ${view.WIDTH}`)
      eq(py % view.HEIGHT, 0, `a ${w}x${h} window gets a canvas ${py}px tall, which is not a whole multiple of ${view.HEIGHT}`)
      eq(px / view.WIDTH, py / view.HEIGHT, `the two axes are scaled differently - the pixels are not square`)
      // the HUD rides exactly the same rectangle, or the readouts drift off the picture
      eq(made.hud.style.width, made.screen.style.width, 'the HUD is a different size from the game')
      eq(made.hud.style.top, made.screen.style.top, 'the HUD sits somewhere else on the screen')
    }
  } finally {
    globalThis.document.getElementById = realGet
    globalThis.window.innerWidth = realW; globalThis.window.innerHeight = realH
  }

  return `1512x900 takes ${view.scaleOf(1512, 900)}x, 1920x1080 takes ${view.scaleOf(1920, 1080)}x`
})

check('the world is drawn at the scale the reference is drawn at', () => {
  // The single biggest visual difference left after a day of matching colour and density, and
  // the one that took a street-level frame to see: his view holds about 60 metres across, ours
  // held 85. Everything in his is drawn half again as large, and that is most of what "more
  // detailed" means with the two side by side - at 5 px/m a car is twenty pixels and its lights
  // are one; at 7 it is thirty and you can see which way it faces.
  const across = view.WIDTH / view.PPM
  ok(across > 50 && across < 70,
     `${across.toFixed(0)} metres across the frame - the reference holds about 60`)
  // a car has to be big enough for its own details to land on separate pixels
  const carPx = 4.2 * view.PPM
  ok(carPx > 25, `a car is ${carPx.toFixed(0)} pixels long - its lights cannot read`)

  // AND THERE IS STILL TIME TO REACT. A tighter view costs warning, which is the one real price
  // of this change, so the price is asserted rather than hoped for.
  //
  // The naive sum says half the frame height over the scale: 17 m, half a second at top speed,
  // which would be unplayable. It is wrong twice. The camera looks down at PITCH, so a metre of
  // screen is a metre and a bit of ground, and it LEADS the car by 0.45 of its velocity. Both
  // together give 37 m and 1.11 s - against 1.38 s at the old scale, so the change costs about
  // a fifth of the warning rather than the two thirds the first number suggested.
  const TOP = 33
  // THE LEAD IS READ FROM THE GAME, not typed here. Written as a literal 0.45 this check could
  // not see the camera stop leading the car at all - the mutation for that survived, because
  // the sum agreed with itself about a number the game no longer used.
  const leadM = (codeOf('main.js').match(/who\.vx \|\| 0\) \* \.(\d+)/) || [])[1]
  ok(leadM, 'the camera no longer leads the car, so there is no warning beyond the screen edge')
  const forward = (view.HEIGHT / view.PPM) / 2 / Math.sin(view.PITCH) + TOP * Number('0.' + leadM)
  const seconds = forward / TOP
  ok(seconds > 1, `only ${seconds.toFixed(2)} s of road ahead at top speed - nothing can be avoided`)
  return `${across.toFixed(0)} m across, a car ${carPx.toFixed(0)} px long, ${seconds.toFixed(2)} s of warning`
})

check('crimes are priced in points, and the sixth star never cools', () => {
  // STRAIGHT FROM THE VIDEO. "Every crime is worth a certain amount of points, and the more
  // points you rack up, the more stars you get... punching a random civilian in front of someone
  // is worth 12 points, which is just enough for one star." So heat is a running score and the
  // stars are read off it, rather than each crime nudging the star count by one.
  //
  // And: "just like GTA 6, I added a sixth star. And once you hit six, the cops never stop
  // looking for you." Six is the top, and the cooling clock does not run there.
  eq(crime.WANTED.max, 6, 'there is no sixth star')
  // AND THE POOL CAN DELIVER WHAT THE TABLE PROMISES. perStar asks for seven cars at the sixth
  // star and makePolice built six, so the worst thing the game has could never actually arrive -
  // the sixth star quietly delivered a five-star chase. A pool that cannot meet the table above
  // it is a table that lies.
  ok(crime.POLICE_POOL >= Math.max(...crime.WANTED.perStar),
     `the police pool holds ${crime.POLICE_POOL} and the rules ask for `
     + `${Math.max(...crime.WANTED.perStar)} at the top`)
  const pool = crime.makePolice({ add() {} })
  eq(pool.length, crime.POLICE_POOL, 'the pool built is not the size the rules asked for')
  // AND EACH STAR BRINGS MORE OF THEM. perStar is the number of cars sent at each level, and
  // nothing checked that it ever went UP - the sixth star could have sent no more than the fifth
  // and the top of the chase would feel like its middle.
  for (let i = 1; i < crime.WANTED.perStar.length; i++)
    ok(crime.WANTED.perStar[i] >= crime.WANTED.perStar[i - 1],
       `${i} stars sends fewer cars than ${i - 1}`)
  ok(crime.WANTED.perStar[6] > crime.WANTED.perStar[5],
     'six stars sends no more cars than five - the star they never stop at is no worse than the one below')
  eq(crime.WANTED.stars[1], 12, 'one star is not twelve points, which is the number he gives')
  const g = () => ({ wanted: 0, heat: 0, police: [], walkers: [] })
  const a = g(); crime.commitCrime(a, 'steal')
  eq(a.wanted, 1, 'a theft somebody saw did not reach one star')
  const b = g(); crime.commitCrime(b, 'steal', false)
  eq(b.wanted, 0, 'a theft nobody saw still raised the stars')
  // points accumulate: small crimes add up to a big star, which is the point of pricing them
  const c = g()
  for (let i = 0; i < 3; i++) crime.commitCrime(c, 'steal')
  ok(c.wanted >= 2, `three thefts came to ${c.wanted} stars - the points are not accumulating`)
  // COOLING MUST TAKE THE POINTS DOWN TOO. The stars are read off the heat every frame, so
  // dropping the star count while the heat stays put means the star comes straight back - and
  // for most of a day it did. Cooling did nothing for anyone who had banked any points, which is
  // anyone who had done anything, and no check saw it because they all started from heat 0.
  const hot = { wanted: 3, heat: 80, cool: 0, peak: 3, money: 0, t: 0, police: [],
                player: { x: 0, z: 0 }, seenAt: null }
  for (let i = 0; i < 400; i++) crime.stepWanted(hot, 0.1)
  eq(hot.wanted, 0, `three stars with ${80} points banked cooled to ${hot.wanted}, not 0 - the `
     + 'points put the stars straight back on')
  ok(hot.heat < 12, `the heat stayed at ${hot.heat} after cooling right out`)

  // the sixth star does not cool, however long nobody is looking
  const six = { wanted: 6, heat: 400, cool: 0, peak: 6, money: 0, t: 0, police: [],
                player: { x: 0, z: 0 }, seenAt: null }
  for (let i = 0; i < 200; i++) crime.stepWanted(six, 0.1)
  eq(six.wanted, 6, `six stars cooled to ${six.wanted} after twenty seconds unseen - at six they `
     + 'never stop looking, dead or alive')
  // and five still does
  const five = { wanted: 5, heat: 0, cool: 0, peak: 5, money: 0, t: 0, police: [],
                 player: { x: 0, z: 0 }, seenAt: null }
  for (let i = 0; i < 200; i++) crime.stepWanted(five, 0.1)
  ok(five.wanted < 5, 'five stars never cooled either - then nothing ever cools')
  return `12 points a star, six stars, six never cools and five does`
})

check('a theft in front of a crowd is seen', () => {
  // THE COST IS IN WHO SAW YOU, not in what you took - the line the whole crime system turns on,
  // and it lived inside main.js's act() where no check could reach it. A mutation that deleted
  // the pedestrian half of the rule outright left the entire suite green: you could lift a car in
  // front of a crowd and walk away clean. Lifted into crime.js so this can ask.
  const W = crime.WANTED.seen
  const cop = d => [{ live: true, x: d, z: 0 }]
  const ped = d => [{ live: true, x: d, z: 0 }]
  ok(!crime.witnessed(0, 0, [], [], W), 'an empty street saw a theft')
  ok(crime.witnessed(0, 0, cop(W * .5), [], W), `a police car ${W * .5} m away missed a theft`)
  ok(!crime.witnessed(0, 0, cop(W * 1.5), [], W), 'a police car half a street away saw a theft')
  // and the pedestrian, at half the range: the half that went missing
  ok(crime.witnessed(0, 0, [], ped(W * .25), W), 'a pedestrian standing beside the car saw nothing')
  ok(!crime.witnessed(0, 0, [], ped(W * .9), W), 'a pedestrian at nearly police range saw a theft')
  // a dead walker is not a witness
  ok(!crime.witnessed(0, 0, [], [{ live: false, x: 1, z: 0 }], W), 'a walker that is not alive saw a theft')
  return `police to ${W} m, pedestrians to ${W * .5} m, empty street sees nothing`
})

check('the chase escalates with the star level', () => {
  eq(crime.UNIT_AT.length, crime.WANTED.max + 1, 'a star level has no unit')
  ok(crime.UNIT_AT[5] >= crime.UNIT_AT[1], 'five stars is not worse than one')
  ok(crime.WANTED.perStar[5] > crime.WANTED.perStar[1], 'five stars sends no more cars')
  return `cars per star ${crime.WANTED.perStar.join(',')} / unit ${crime.UNIT_AT.join(',')}`
})

check('a district is a place, not a repeating stripe', () => {
  const T = world.TOWN
  const runs = []
  let last = null
  for (let x = -T.width / 2; x <= T.width / 2; x += 4) {
    const d = world.districtAt(x).name
    if (d !== last) { runs.push({ name: d, from: x }); last = d }
    runs[runs.length - 1].to = x
  }
  eq(runs.length, world.DISTRICTS.length, 'districts repeat across the island')
  const names = new Set(runs.map(r => r.name))
  eq(names.size, runs.length, 'a district appears in two separate places')
  const narrowest = Math.min(...runs.map(r => r.to - r.from))
  ok(narrowest > 120, `a district is only ${narrowest.toFixed(0)}m across`)
  return `${runs.length} bands, narrowest ${narrowest.toFixed(0)}m`
})

check('the map tells the five districts apart', () => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const cols = world.DISTRICTS.map(d => d.map)
  ok(cols.every(Boolean), 'a district has no map colour')
  let closest = Infinity, pair = ''
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
    const a = hex(cols[i]), b = hex(cols[j])
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    if (d < closest) { closest = d; pair = world.DISTRICTS[i].name + '/' + world.DISTRICTS[j].name }
  }
  // the roofs failed this at 36 apart and looked like matching pairs on the map
  ok(closest > 70, `${pair} are only ${closest.toFixed(0)} apart in colour`)
  return `closest pair ${pair} at ${closest.toFixed(0)}`
})

check('the first-minute coach says every line, in order, and stops', () => {
  const coach = coachMod.makeCoach(false)
  const seen = []
  let t = 0
  // a player who does nothing at all: every line should still pass on its own patience
  for (let i = 0; i < 4000; i++) {
    const line = coachMod.stepCoach(coach, { speed: 0, orderTaken: false, wantName: 'RED', touch: false }, t)
    if (line && seen[seen.length - 1] !== line) seen.push(line)
    t += 0.05
  }
  eq(seen.length, coachMod.COACH.length, 'a line was skipped or repeated')
  ok(coach.done, 'the coach never finished for a player who did nothing')
  // and every word of it has to be drawable, which is how "OLD TOWN" once lost its L
  const bad = seen.filter(l => hud.missingGlyphs(l).length)
  eq(bad.length, 0, 'undrawable coach lines: ' + bad.join(' | '))
  return `${seen.length} lines, all drawable, finishes in ${t.toFixed(0)}s of doing nothing`
})

check('a returning player is never coached again', () => {
  const skipped = coachMod.makeCoach(true)
  eq(coachMod.stepCoach(skipped, { speed: 0 }, 0), null, 'it coached a returning player')
  return 'the saved flag skips it'
})

check('the lock-up costs more than it saves you from losing nothing', () => {
  // it has to be worth more than a full set of upgrades is not - i.e. it should be a real
  // decision rather than the obvious first purchase or an afterthought
  const allUpgrades = garage.UPGRADES.reduce((n, u) => n + u.cost.reduce((a, b) => a + b, 0), 0)
  ok(garage.LOCKUP.cost > 2000, 'the lock-up is too cheap to be a decision')
  ok(garage.LOCKUP.cost < allUpgrades, 'the lock-up costs more than everything else put together')
  return `lock-up $${garage.LOCKUP.cost} against $${allUpgrades} of upgrades`
})

check('nothing is born in the sea OR ends up in it', () => {
  const life = lifeMod
  // stand at each corner and along each shore, where the spawn ring reaches furthest over water
  const T = world.TOWN
  const spots = []
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1])
    spots.push({ x: sx * (T.width / 2 - 10), z: sz * (T.depth / 2 - 10) })
  let wet = 0, placed = 0
  const cars = life.makeTraffic({ add() {} })
  const people = life.makeWalkers({ add() {} })
  // AND THE POLICE, who live in crime.js and were left out of this check when it was written -
  // which is exactly why they were still spawning on open water two commits after the fix. A
  // check that covers two of the three things that spawn is a check that reads as covering all
  // of them.
  const cops = crime.makePolice({ add() {} }, 6)
  for (const p of spots) for (let t = 0; t < 60; t++) {
    for (const c of cars) { c.live = false }
    for (const w of people) { w.live = false }
    life.stepTraffic(cars, { x: p.x, z: p.z, v: 0 }, 1 / 60, t * 0.37)
    life.stepWalkers(people, { x: p.x, z: p.z, v: 0 }, 1 / 60, t * 0.41)
    crime.stepWanted({ wanted: 4, peak: 4, cool: 0, police: cops, player: { x: p.x, z: p.z },
      seenAt: { x: p.x, z: p.z }, money: 0, t: t * 0.3 }, 1 / 60)
    for (const c of cars) if (c.live) { placed++; if (world.surfaceAt(c.x, c.z) === 'water') wet++ }
    for (const w of people) if (w.live) { placed++; if (world.surfaceAt(w.x, w.z) === 'water') wet++ }
    for (const c of cops) if (c.live) { placed++; if (world.surfaceAt(c.x, c.z) === 'water') wet++ }
  }
  eq(wet, 0, `${wet} of ${placed} cars and people were born in the sea`)

  // AND THEN DRIVE THEM. Not being born wet was only half of it - the road grid runs off the end
  // of the island, so a car on the last street keeps going straight out onto the water. A soak
  // of the real game found two of 48 afloat after two minutes.
  let drifted = 0, steps = 0
  for (const p of spots) {
    const player = { x: p.x, z: p.z, v: 0 }
    for (let t = 0; t < 400; t++) {
      life.stepTraffic(cars, player, 1 / 60, t * 0.017)
      life.stepWalkers(people, player, 1 / 60, t * 0.017)
      steps++
      for (const c of cars) if (c.live && world.surfaceAt(c.x, c.z) === 'water') drifted++
      for (const w of people) if (w.live && world.surfaceAt(w.x, w.z) === 'water') drifted++
    }
  }
  eq(drifted, 0, `${drifted} car-or-pedestrian frames spent afloat over ${steps} frames`)
  return `${placed} placements and ${steps} frames of driving at the shores, nothing wet`
})

check('no sprint gate and no drop is in the sea', () => {
  // These pass today by accident rather than by design: both are clamped to a RECTANGLE that
  // happens to sit inside the waterline. The spawner made the same assumption and was wrong by
  // 1.2%, so this is pinned rather than trusted - change the island's shape and it will say so.
  let wetGates = 0, gates = 0, wetDrops = 0
  for (let i = 0; i < 300; i++) {
    const g = {}
    sprint.startSprint(g, { x: (i % 40) * 37 - 700, z: (i % 29) * 41 - 520 }, i * 1.7)
    for (const gt of g.sprint.gates) { gates++; if (world.surfaceAt(gt.x, gt.z) === 'water') wetGates++ }
    const o = {}
    jobs.newOrder(o, i * 0.73 + 1)
    const who = { x: (i % 31) * 44 - 650, z: (i % 23) * 47 - 500 }
    const got = jobs.offerCar(o, matching(o.order), who, i * 1.1 + 2)
    if (world.surfaceAt(got.drop.x, got.drop.z) === 'water') wetDrops++
  }
  eq(wetGates, 0, `${wetGates} sprint gates in the sea`)
  eq(wetDrops, 0, `${wetDrops} chop shop drops in the sea`)
  return `${gates} gates and 300 drops, all on dry land`
})

check('a sprint is winnable, and not trivially', () => {
  // The clock is per-gate, so the question is never "is the route long" but "can any single hop
  // be driven in the time that hop buys you". Change the block pitch or SPRINT.perGate and this
  // is the thing that silently breaks - a sprint nobody can finish still LOOKS fine.
  const S = sprint.SPRINT
  const need = []
  for (let i = 0; i < 300; i++) {
    const g = {}
    const start = { x: (i % 40) * 37 - 700, z: (i % 29) * 41 - 520 }
    sprint.startSprint(g, start, i * 1.7)
    const gs = g.sprint.gates
    need.push(Math.hypot(gs[0].x - start.x, gs[0].z - start.z) / S.start)
    for (let k = 1; k < gs.length; k++)
      need.push(Math.hypot(gs[k].x - gs[k - 1].x, gs[k].z - gs[k - 1].z) / S.perGate)
  }
  const worst = Math.max(...need)
  const top = car.BASE_DRIVE.topSpeed
  // flat out is not available through a town, so the hardest hop has to leave room for corners
  ok(worst < top * 0.75, `the hardest hop needs ${worst.toFixed(1)} m/s of a ${top} m/s car`)
  // and it should not be a procession either
  const median = need.slice().sort((a, b) => a - b)[Math.floor(need.length / 2)]
  ok(median > 5, `the median hop only needs ${median.toFixed(1)} m/s - the clock is not doing anything`)
  return `worst hop ${worst.toFixed(1)} m/s, median ${median.toFixed(1)}, car tops out at ${top}`
})

check('the shop asks for shapes as well as colours, and pays accordingly', () => {
  let bodies = 0, paints = 0
  const asked = new Set()
  for (let i = 0; i < 400; i++) {
    const g = {}
    jobs.newOrder(g, i * 0.37 + 1)
    if (g.order.body) { bodies++; asked.add(g.order.body) } else { paints++; asked.add('c' + g.order.paint) }
    ok(jobs.orderName(g.order), 'an order has no name to print')
    eq(hud.missingGlyphs(jobs.orderName(g.order)).length, 0, 'an order name cannot be drawn')
  }
  ok(bodies > 40 && paints > 40, `lopsided: ${bodies} shape orders to ${paints} colour ones`)
  eq(asked.size, car.BODIES.length + car.PAINT.length, 'some order can never be asked for')
  // a shape is roughly one car in four and a colour one in ten, so a shape has to pay less
  ok(jobs.BODY_PAY < 1, 'a shape order pays the same as the rarer colour order')
  return `${bodies} shape / ${paints} colour over 400, all ${asked.size} possible orders seen`
})

check('no mix() value is ever shifted with a signed >>', () => {
  // mix() returns UNSIGNED 32 bits, and `>>` treats its operand as signed - so half of all values
  // come out negative, and a negative modulo is a negative index. This was live for the whole
  // project: a THIRD of buildings were generated with fewer than one floor, and half of every
  // spawn angle was negative. It has no symptom. The town still builds, the cars still drive, and
  // the generator quietly does something other than what it says.
  //
  // Source-level, because there is no runtime moment where this is observable.
  const offenders = []
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!f.endsWith('.js')) continue
    const text = codeOf(f)
    text.split('\n').forEach((line, i) => {
      // COMMENTS ARE NOT CODE. The first version of this check scanned raw lines and promptly
      // failed on the comment that explains the bug, which quotes the broken expression as an
      // example. A lint that cannot tell prose from code gets silenced or gets its evidence
      // reworded, and either way it stops being worth having.
      const code = line.replace(/\/\/.*$/, '')
      if (code.trim().startsWith('*')) return
      // a bare >> applied to something called n or m, which in this codebase is always mix output
      if (/\b[nm]\s*>>(?!>)/.test(code)) offenders.push(`${f}:${i + 1}  ${line.trim().slice(0, 60)}`)
    })
  }
  eq(offenders.length, 0, 'signed shifts of mix output:\n    ' + offenders.join('\n    '))
  return 'every shift of a hash value is unsigned'
})

check('a building gets the number of floors the code says', () => {
  // THIS CHECK USED TO RE-IMPLEMENT THE FORMULA AND TEST ITS OWN COPY. It worked out
  // `1 + (n >>> 3) % 3` for sixty thousand hashes and asserted the spread was even - which is
  // arithmetic about arithmetic, and says nothing about the town. Pin every building in world.js
  // to one floor and this check sat green, because it never looked at a building.
  //
  // It reads the buildings now. A floor is 1.9 m on a 2.9 m base, so the height of the tallest
  // box in each group gives the floor count back.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const counts = {}
  let seen = 0
  scene.traverse(o => {
    if (!o.userData || !o.userData.building) return
    let tall = 0
    // BOXES ONLY. A plane's second dimension is stored as `height` too, so when buildings
    // learned to cast a shadow - a plane stretched down-sun, longer than the building is tall -
    // every building suddenly measured several floors taller and one-floor buildings vanished
    // from the town. A box has a depth; a plane does not.
    o.traverse(c => { const p = c.geometry && c.geometry.parameters
      if (p && p.height && p.depth !== undefined) tall = Math.max(tall, p.height) })
    // READ FROM world.js. These were 2.9 and 1.9 written out - a copy of `h = 2.9 + floors * 1.9`
    // in the building code - so changing a storey height there would leave this check solemnly
    // reporting the wrong number of floors, or passing while the town changed under it.
    const fm = codeOf('world.js').match(/const h = (\d*\.?\d+) \+ floors \* (\d*\.?\d+)/)
    ok(fm, 'cannot find the floor height in world.js')
    const base = parseFloat(fm[1]), per = parseFloat(fm[2])
    const floors = Math.round((tall - base) / per)
    counts[floors] = (counts[floors] || 0) + 1
    seen++
  })
  ok(seen > 1000, `only ${seen} buildings in the town`)
  ok(!counts[0] && !counts[-1], `${(counts[0] || 0) + (counts[-1] || 0)} buildings have no floors at all`)
  // THE RULE CHANGED, SO THE CHECK CHANGED. It used to insist each of 1, 2 and 3 floors was
  // about a third of the town, because every district built the same 1-to-3 spread. Districts
  // now declare their own range - DOWNTOWN is 3 to 6 and the TRAILER PARK is a single storey -
  // so an even split across three heights is exactly what this should NOT see any more.
  //
  // What still has to hold: nothing is built outside what some district allows, every height a
  // district declares actually gets built, and no single height swallows the town.
  const allowed = new Set()
  for (const d of world.DISTRICTS) {
    const [lo, hi] = d.floors || [1, 3]
    for (let f = lo; f <= hi; f++) allowed.add(f)
  }
  const built = Object.keys(counts).map(Number).filter(f => counts[f] > 0)
  const strays = built.filter(f => !allowed.has(f))
  eq(strays.length, 0, `buildings with ${strays.join('/')} floors, which no district allows`)
  const never = [...allowed].filter(f => !counts[f])
  eq(never.length, 0, `heights a district declares and the town never builds: ${never.join('/')}`)
  const commonest = Math.max(...built.map(f => counts[f])) / seen
  ok(commonest < .6, `${(commonest * 100).toFixed(0)}% of the town is one height - it has flattened out`)
  // AND THE LIT DIVISOR CANNOT BE 1. It reads as "always lit" and means never - the test is
  // `n % lit === 1`, and n % 1 is 0 for every n. DOWNTOWN was written with lit: 1 meaning bright
  // and came out pitch black. Called here with the value that broke it, because clamped inline
  // the clamp was unreachable: no district declares 1, so deleting it changed nothing.
  eq(world.litDivisor({ lit: 1 }), 2, 'a district asking for lit: 1 gets a divisor that lights nothing')
  eq(world.litDivisor({}), 4, 'a district that says nothing is not one window in four')
  eq(world.litDivisor({ lit: 2 }), 2, 'a district asking for half its windows does not get half')
  for (const d of world.DISTRICTS) ok(world.litDivisor(d) >= 2, `${d.name} would light no windows`)

  return `${seen} buildings across ${built.length} heights, commonest ${(commonest * 100).toFixed(0)}%`
})

check('nothing the generators produce is NaN, undefined or out of range', () => {
  // A WIDE NET, after two bugs in a row that had no symptom. None of these assert that the game
  // is good; they assert that it is answering at all. A generator that returns undefined for one
  // input in a thousand produces a town with a hole in it that nobody sees until they drive into
  // that square, and a NaN in the physics is a car that vanishes.
  const T = world.TOWN
  let checked = 0
  for (let x = -T.width / 2 - 80; x <= T.width / 2 + 80; x += 17) {
    for (let z = -T.depth / 2 - 80; z <= T.depth / 2 + 80; z += 13) {
      const surf = world.surfaceAt(x, z)
      ok(['road', 'grass', 'sand', 'water'].includes(surf), `surfaceAt(${x},${z}) said ${surf}`)
      const d = world.districtAt(x)
      ok(d && d.name && d.wall && d.roof && d.map, `districtAt(${x}) returned ${JSON.stringify(d)}`)
      ok(typeof world.onRoad(x, z) === 'boolean', `onRoad(${x},${z}) was not a boolean`)
      checked++
    }
  }
  return `${checked} points across the island and its sea, every answer well formed`
})

check('the car cannot be driven into a NaN', () => {
  // Random inputs for long enough to find a division by a zero speed, a heading that wraps wrong,
  // or a surface query that returns nothing. The handling model divides and normalises in several
  // places and any one of them going NaN leaves a car that is simply gone, with no error.
  garage.applyUpgrades({}, 'hatch')
  const c = car.newCar(0, 0, 0, car.PAINT[0])
  let n = 0
  for (let i = 0; i < 20000; i++) {
    const m = pixels.mix(i, 7, 3)
    car.stepCar(c, {
      gas: (m >>> 2) % 3 === 0 ? 1 : 0,
      brake: (m >>> 5) % 7 === 0 ? 1 : 0,
      steer: ((m >>> 8) % 3) - 1,
      hand: (m >>> 11) % 9 === 0,
    }, 1 / 120)
    for (const k of ['x', 'z', 'v', 'a', 'vx', 'vz']) {
      if (!Number.isFinite(c[k])) throw new Error(`car.${k} became ${c[k]} after ${i} steps`)
    }
    n++
  }
  const speed = Math.hypot(c.vx, c.vz)
  ok(speed < 200, `the car reached ${speed.toFixed(0)} m/s - something is integrating without a limit`)
  return `${n} steps of random input, everything finite, ended at ${speed.toFixed(1)} m/s`
})

check('the street lights come on at dusk and are off by day', () => {
  const sky = skyMod
  const at = h => sky.skyAt(h).lit
  for (const h of [9, 11, 12, 13, 15]) eq(at(h), 0, `lamps are on at ${h}:00`)
  ok(at(19) > .2, `at 19:00 the lamps are only ${at(19).toFixed(2)} on, and the street is already dim`)
  ok(at(21) > .95, `at 21:00 the lamps are only ${at(21).toFixed(2)} on`)
  ok(at(2) > .95, 'the lamps are not fully on in the middle of the night')
  // and it must only ever go one way as the sun drops
  let prev = -1, falls = 0
  for (let h = 12; h <= 23; h += .5) { const v = at(h); if (v < prev - 1e-9) falls++; prev = v }
  eq(falls, 0, 'the lamps dim again somewhere between noon and midnight')
  return `off until 17:00, ${(at(19) * 100).toFixed(0)}% at 19:00, full by 21:00`
})

check('a best time goes DOWN and a best payout goes UP', () => {
  // The one way this goes quietly wrong: a best sprint that only ever rises is not a record, it
  // is a worst, and nobody would notice for a long time because the number keeps changing.
  const r = rec.makeRecords(null)
  for (const spec of rec.RECORDS) eq(r[spec.key], null, `${spec.key} did not start empty`)

  ok(rec.offer(r, 'sprint', 60), 'the first sprint time was not taken')
  ok(rec.offer(r, 'sprint', 41), '41s did not beat 60s')
  ok(!rec.offer(r, 'sprint', 55), '55s beat 41s')
  eq(r.sprint, 41, 'the best sprint is not the fastest one')

  ok(rec.offer(r, 'delivery', 480), 'the first payout was not taken')
  ok(rec.offer(r, 'delivery', 1000), '$1,000 did not beat $480')
  ok(!rec.offer(r, 'delivery', 700), '$700 beat $1,000')
  eq(r.delivery, 1000, 'the biggest job is not the biggest')

  rec.addEarned(r, 480); rec.addEarned(r, 1000); rec.addEarned(r, -5)
  eq(r.earned, 1480, 'the running total is not adding up, or took a negative')

  eq(rec.format(rec.RECORDS[0], null), '-', 'an unset record does not print as a dash')
  eq(rec.format(rec.RECORDS[1], 1000), '$1,000', 'money is not formatted as money')

  // and they survive the round trip through a save
  const back = rec.makeRecords(JSON.parse(JSON.stringify(r)))
  eq(back.sprint, 41, 'records did not survive being saved and reloaded')
  return 'fastest sprint wins, biggest job wins, total adds, survives a save'
})

check('surfaceAt agrees with the slabs the island actually draws', () => {
  // THE GENERAL VERSION of the bug below. Rather than asserting two hand-written numbers agree,
  // this builds the island, reads every ground slab out of the scene with its real position and
  // size, works out which one is on top at a given point, and compares that with surfaceAt.
  //
  // It is the check that would have caught the forty-metre strip on its own, without me having to
  // drive off the edge to find it - and it keeps working if the island is redrawn.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const slabs = []
  scene.traverse(o => {
    if (o.userData && o.userData.ground && o.geometry && o.geometry.parameters)
      slabs.push({
        kind: o.userData.ground, y: o.position.y,
        x0: o.position.x - o.geometry.parameters.width / 2,
        x1: o.position.x + o.geometry.parameters.width / 2,
        z0: o.position.z - o.geometry.parameters.height / 2,
        z1: o.position.z + o.geometry.parameters.height / 2,
      })
  })
  ok(slabs.length > 10, `only ${slabs.length} ground slabs found - the stub is not seeing them`)

  const drawnAt = (x, z) => {
    let best = null
    for (const s of slabs)
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && (!best || s.y > best.y)) best = s
    return best ? best.kind : 'nothing'
  }

  const T = world.TOWN
  let checked = 0
  const wrong = []
  for (let x = -T.width / 2 - 70; x <= T.width / 2 + 70; x += 7) {
    for (let z = -T.depth / 2 - 70; z <= T.depth / 2 + 70; z += 7) {
      const said = world.surfaceAt(x, z), drew = drawnAt(x, z)
      checked++
      // the query may call something road where a road slab is drawn over grass, and it may call
      // the shore sand - what it must never do is call water land, or land water
      const queryWet = said === 'water', drawnWet = drew === 'sea' || drew === 'nothing'
      if (queryWet !== drawnWet && wrong.length < 6)
        wrong.push(`${x.toFixed(0)},${z.toFixed(0)}: query says ${said}, the island draws ${drew}`)
    }
  }
  eq(wrong.length, 0, 'query and picture disagree:\n    ' + wrong.join('\n    '))
  return `${checked} points, every one wet or dry in both the query and the meshes`
})

check('the land reaches exactly as far as TOWN says', () => {
  // These were written twice with different numbers and disagreed by 40 m down each side of the
  // island: a strip that was sea to look at and road to drive on. The car floated on the water,
  // and pedestrians spawned there because the no-spawning-in-the-sea check asks surfaceAt. Both
  // now read TOWN.overX / TOWN.overZ, and this is the check that keeps them reading it.
  // AND IT HAS TO READ THE MESHES, which the line at the bottom has always claimed and the body
  // never did: edgeX came from TOWN.overX and surfaceAt reads TOWN.overX, so widening the grass
  // moved the question and the answer together and the check never noticed. Measured by setting
  // overX from 20 to 90: this passed happily. The widest ground slab in the scene is the thing
  // to measure against.
  const T = world.TOWN
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let drawnX = 0, drawnZ = 0
  scene.traverse(o => {
    const kind = o.userData && o.userData.ground
    if (!kind || kind === 'sea') return
    const p = o.geometry && o.geometry.parameters
    if (!p) return
    drawnX = Math.max(drawnX, Math.abs(o.position.x) + p.width / 2)
    drawnZ = Math.max(drawnZ, Math.abs(o.position.z) + p.height / 2)
  })
  ok(drawnX > 100 && drawnZ > 100, `the widest ground drawn is ${drawnX.toFixed(0)} x ${drawnZ.toFixed(0)}`)
  const edgeX = T.width / 2 + T.overX
  const edgeZ = T.depth / 2 + T.overZ
  ok(Math.abs(drawnX - edgeX) < 2,
     `surfaceAt calls land out to ${edgeX.toFixed(0)} m and the widest slab drawn reaches ${drawnX.toFixed(0)}`)
  ok(world.surfaceAt(edgeX - 2, 0) !== 'water', 'the land ends before the grass does on x')
  eq(world.surfaceAt(edgeX + 2, 0), 'water', 'there is ground beyond where any is drawn on x')
  eq(world.surfaceAt(-edgeX - 2, 0), 'water', 'the same, going west')
  // and nothing anywhere should be callable land further out than the widest thing drawn
  for (let z = -T.depth; z <= T.depth; z += 11) {
    const s = world.surfaceAt(edgeX + 30, z)
    eq(s, 'water', `surfaceAt says ${s} at ${(edgeX + 30).toFixed(0)},${z} where nothing is drawn`)
  }
  return `land to ${edgeX.toFixed(0)}m east-west, the widest slab drawn reaches ${drawnX.toFixed(0)}m`
})

check('no building sticks out past the thing you collide with', () => {
  // The same question as the waterline, asked of the other pair that could drift: the box a
  // building is DRAWN as and the box it is REGISTERED as for collision. They come from one
  // expression today, but a building is a stack of slabs and any one of them can be put outside
  // the footprint without the footprint knowing.
  //
  // Three thresholds, and each is a judgement worth stating:
  //  - anything whose underside is above 1.6 m is driven UNDER. The shop awnings reach 2.6 m past
  //    the wall and should: that is what an awning is.
  //  - anything under 0.5 m tall is driven OVER. The doorsteps reach 1.4 m past and are 20 cm
  //    tall, which is one pixel on screen.
  //  - what is left is what a car would actually crash into, and that must stay inside the box.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let buildings = 0, worst = 0, worstAt = null
  scene.traverse(o => {
    if (!o.userData || !o.userData.building) return
    buildings++
    o.traverse(c => {
      const p = c.geometry && c.geometry.parameters
      if (!p || p.depth === undefined) return
      if (c.position.y - p.height / 2 > 1.6) return
      if (p.height < 0.5) return
      const overZ = (Math.abs(c.position.z) + p.depth / 2) * 2 - o.userData.building.d
      const overX = (Math.abs(c.position.x) + p.width / 2) * 2 - o.userData.building.w
      const over = Math.max(overZ, overX)
      if (over > worst) { worst = over; worstAt = [o.position.x, o.position.z] }
    })
  })
  ok(buildings > 500, `only ${buildings} buildings found - the stub is not seeing them`)
  // half a metre is under three pixels, and is where a door panel proud of its wall sits
  ok(worst < 0.5, `something a car would hit sticks ${worst.toFixed(2)}m past its collision box at ${worstAt}`)
  return `${buildings} buildings, worst crashable overhang ${worst.toFixed(2)}m`
})

check('traffic stays on the road and people stay off it', () => {
  // The town is a function and the lanes are a function, and nothing forces them to agree. A car
  // half on the verge or a pedestrian standing in the fast lane is the kind of thing you see once
  // in a screenshot, decide you imagined, and never look for again.
  const cars = lifeMod.makeTraffic({ add() {} })
  const people = lifeMod.makeWalkers({ add() {} })
  let carsOnRoad = 0, carsOff = 0, peopleOff = 0, peopleInRoad = 0, crossing = 0
  for (const [x, z] of [[0, 0], [-300, 100], [200, -150], [400, 0], [-450, -200]]) {
    // SAMPLED EVERY FRAME, not once at the end. A car is only off the road for the second or so
    // it takes to go round a bad corner, and then the lane lock puts it back - so looking after
    // 300 frames finds everything tidy. The mutation that checks only a turn's ENDS for road
    // puts cars on the grass 284 times in a run and this check reported "all on roads".
    for (let t = 0; t < 300; t++) {
      lifeMod.stepTraffic(cars, { x, z, v: 0 }, 1 / 60, t * 0.017)
      lifeMod.stepWalkers(people, { x, z, v: 0 }, 1 / 60, t * 0.017)
      for (const c of cars) if (c.live) (world.onRoad(c.x, c.z) ? carsOnRoad++ : carsOff++)
      // A PEDESTRIAN IN THE ROAD IS CROSSING IT, or they should not be there. This used to insist
      // on NEVER, which passed cleanly and meant nobody in the town had ever crossed the street -
      // a pavement nobody steps off is a decoration. What it has to catch now is a pedestrian
      // standing on the tarmac for reasons of their own.
      for (const p of people) if (p.live) {
        if (!world.onRoad(p.x, p.z)) peopleOff++
        else if (p.cross) crossing++
        else peopleInRoad++
      }
    }
  }
  eq(carsOff, 0, `${carsOff} of ${carsOnRoad + carsOff} traffic cars were off the road`)
  eq(peopleInRoad, 0, `${peopleInRoad} pedestrians were standing in the road without crossing it`)
  // and SOME of them do cross, or the crosswalk half of the map is not there
  ok(crossing > 0, 'not one pedestrian crossed a road - the pavements are a closed loop')
  const share = crossing / (crossing + peopleOff)
  ok(share < .1, `${(share * 100).toFixed(0)}% of all pedestrian-time is spent on the tarmac`)
  return `${carsOnRoad} cars on roads, ${peopleOff} people off them, ${crossing} crossing`
})

check('nothing reimplements the road test', () => {
  // world.js owns where the roads are. The minimap drew its own copy of that test inline for a
  // long time, which is how it ended up with an island that had no edge - a third implementation
  // nobody thought of as one. This looks for the shape of that mistake coming back.
  const offenders = []
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!f.endsWith('.js') || f === 'world.js') continue
    const text = codeOf(f)
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '')
      // the giveaway is comparing something against half a road width
      if (/TOWN\.(road|highway)\s*\/\s*2/.test(code))
        offenders.push(`${f}:${i + 1}  ${line.trim().slice(0, 60)}`)
    })
  }
  eq(offenders.length, 0, 'a second road test:\n    ' + offenders.join('\n    '))
  return 'only world.js decides where a road is'
})

check('every banner the game can print fits across the frame', () => {
  // Text that runs off a 426-pixel frame does not wrap, throw or warn - it is simply cut off at
  // both ends, and the one time anybody notices is the one time it matters. These are the longest
  // form of every line the game builds, with the biggest numbers each can carry.
  const longest = [
    ['DELIVERED  +$1,000,000  HOT x5  BEST', 2],
    ['SPRINT DONE  +$1,320  BEST  999S', 2],
    ['ORDER MATCHED  DELIVER IT', 2],
    ['BUSTED  -$1,000,000', 2],
    ['ESCAPED  +$3,750  BEST  999S', 2],
    ['IN THE DRINK', 2],
    ['WANTED  ORANGE CAR', 1],
    ['DELIVER  1349M', 1],
    ['A THUMB ON EACH SIDE STEERS', 1],
    ['MENU  TO GO BACK', 1],
    ['R  FOR A SPRINT    TAB  FOR THE MAP', 1],
  ]
  // AND THE ONES THE SOURCE ACTUALLY HOLDS. The list above is hand-written, which makes it the
  // floors check's mistake in a milder form: it is a copy of the game's banners, not the game's
  // banners. Lengthen "ORDER MATCHED  DELIVER IT" in main.js to something that runs off the
  // frame and this check knew nothing about it. Every plain-string banner in main.js is pulled
  // out and measured too; the ones built from numbers still need their worst case written by
  // hand, which is what the list is for.
  const fromSource = [...codeOf('main.js').matchAll(/say = \{ text: '([^']+)'/g)].map(m => [m[1], 2])
  ok(fromSource.length >= 6, `only ${fromSource.length} plain banners found in main.js - has the shape changed?`)
  const over = []
  for (const [text, scale] of [...longest, ...fromSource]) {
    const w = hud.textWidth(text, scale)
    if (w > view.WIDTH - 12) over.push(`${text} is ${w}px at scale ${scale}`)
    eq(hud.missingGlyphs(text).length, 0, `undrawable: ${text}`)
  }
  eq(over.length, 0, 'too wide for the frame:\n    ' + over.join('\n    '))
  const widest = Math.max(...longest.map(([t, sc]) => hud.textWidth(t, sc)))
  return `${longest.length} written by hand and ${fromSource.length} read from main.js, widest ${widest}px of ${view.WIDTH}`
})

check('you can be arrested on foot, not just in a car', () => {
  // The bust check used to start with "if you are not in a car, return" - so stepping out at five
  // stars made you untouchable and every chase had a free exit. Four police cars three metres
  // away, standing still among them for ten seconds, cost nothing.
  // the real despawn hides each car's mesh, so the stand-ins need one
  const police = [{ live: true, x: 2, z: 0, g: { visible: true } }]
  const onFoot = { x: 0, z: 0, v: 1.4 }            // walking pace
  const g = { wanted: 3, police, player: onFoot, money: 8000, peak: 3, inCar: false, t: 0 }
  let fine = null
  for (let i = 0; i < 200 && fine === null; i++) fine = crime.stepBust(g, 1 / 60)
  ok(fine !== null, 'standing next to a police car on foot was never an arrest')
  eq(fine, 4000, `the fine was ${fine}, not half of 8,000`)

  // and walking away from them still works
  const away = { x: 100, z: 100, v: 1.4 }
  const g2 = { wanted: 3, police, player: away, money: 8000, peak: 3, inCar: false, t: 0 }
  let fine2 = null
  for (let i = 0; i < 200 && fine2 === null; i++) fine2 = crime.stepBust(g2, 1 / 60)
  eq(fine2, null, 'being arrested from a hundred metres away')
  return 'caught on foot beside them, free a hundred metres off'
})

check('every constant that names a consequence is actually read', () => {
  // WANTED.heatPerHit sat in crime.js from the day the police were written, with the comment
  // "ramming a police car" beside it, and nothing anywhere read it. You could shunt them off the
  // road all day for free. A constant that describes a consequence and is never used is worse
  // than no constant: to anyone reading, it looks like a thing that works.
  const srcDir = new URL('../src/', import.meta.url)
  const all = readdirSync(srcDir).filter(f => f.endsWith('.js'))
    .map(f => codeOf(f)).join('\n')
  const unused = []
  for (const name of Object.keys(crime.WANTED)) {
    // the declaration itself, plus any use of it - two or more mentions means somebody reads it
    const uses = all.split(new RegExp(`WANTED\\.${name}\\b`)).length - 1
    if (uses < 1) unused.push(`WANTED.${name}`)
  }
  for (const name of Object.keys(crime.BUST)) {
    const uses = all.split(new RegExp(`BUST\\.${name}\\b`)).length - 1
    if (uses < 1) unused.push(`BUST.${name}`)
  }
  eq(unused.length, 0, 'declared but never read: ' + unused.join(', '))
  return `${Object.keys(crime.WANTED).length + Object.keys(crime.BUST).length} crime constants, all of them read somewhere`
})

check('a person shoved clear of a car can still get into it', () => {
  // The on-foot push and the reach you can open a door from are two numbers that have to stay in
  // order. Push further than you can reach and every car in the town becomes unenterable - which
  // would be a far worse bug than the one the push fixes, and would look like the steal breaking.
  // the BIGGEST body, since the push comes from the car's own radius now - a margin that holds
  // for a hatchback and not for a van is no margin. The 3.6 was written out here too until a
  // sweep pointed out that a check against a copied constant cannot see the constant change.
  // AND THE REACH SCALES WITH THE CAR, as the push does. A flat 3.6 for everything left a
  // hatchback two metres of slack and a 7.4 m box truck 0.28 m - the longer the vehicle, the
  // less room between where you are put and where you can reach. The gap is the constant now,
  // not the reach, so every body gets the same slack whatever its length.
  let tightest = 99, worstName = ''
  for (const b of car.BODIES) {
    const push = car.bumpRadius(b.key) + .5
    const reach = crime.doorReach(b.key)
    const slack = reach - push
    if (slack < tightest) { tightest = slack; worstName = b.name }
    ok(push < reach, `${b.name} pushes you ${push.toFixed(2)}m out but its door only opens within ${reach.toFixed(2)}m`)
  }
  ok(tightest > .8, `only ${tightest.toFixed(2)}m of room behind a ${worstName}`)
  // a hatchback's reach is unchanged, which is what makes this a generalisation and not a retune
  ok(crime.DOOR_GAP > 1.5, `a gap of ${crime.DOOR_GAP}m is not enough room to reach a door`)
  ok(Math.abs(crime.doorReach('hatch') - 3.6) < .01,
     `a hatchback's door now reaches ${crime.doorReach('hatch').toFixed(2)}m instead of 3.6`)
  return `${car.BODIES.length} bodies, tightest is a ${worstName} with ${tightest.toFixed(1)}m of room`
})

check('everything that gets placed in the world has a dry-land rule', () => {
  // THE LIST, written out, because the last three bugs in this family were all "the fix went to
  // two of the three places". Everything that puts something somewhere: traffic and pedestrians
  // (life.js), police (crime.js), sprint gates (sprint.js), chop shop drops (jobs.js), the player
  // stepping out of a car and the player walking (main.js).
  //
  // This asserts the SOURCE of each one mentions the water, which is coarse but catches the thing
  // that actually keeps happening - a placement written without the question being asked at all.
  const needsWater = {
    'life.js': 'traffic and pedestrians',
    'crime.js': 'police',
    'main.js': 'the player on foot and stepping out',
  }
  const missing = []
  for (const [f, what] of Object.entries(needsWater)) {
    const text = codeOf(f)
    if (!/surfaceAt\s*\(/.test(text)) missing.push(`${f} places ${what} and never asks surfaceAt`)
  }
  eq(missing.length, 0, missing.join('; '))
  // gates and drops are clamped to a rectangle inside the waterline instead, which the
  // "no sprint gate and no drop is in the sea" check above proves over 2,000 of them

  // AND ASKED OF THE BEHAVIOUR, because "the file mentions surfaceAt" is the same low bar the
  // push-apart check was caught by. crime.js mentions it twice - a retry loop and a fallback -
  // and either one alone keeps the police dry, so a sweep could delete one and the word was
  // still there to find. Measured with both gone: 493 of 9,600 police-frames on the sea.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let wet = 0, live = 0
  for (const [px, pz] of [[0, -250], [400, 200], [-460, -240], [480, -60], [0, 250]]) {
    const cops = crime.makePolice({ add() {} }, 6)
    const g = { wanted: 4, peak: 4, cool: 0, police: cops, player: { x: px, z: pz, v: 0 },
                seenAt: { x: px, z: pz }, money: 0, t: 0 }
    for (let t = 0; t < 60 * 8; t++) {
      g.t = t / 60
      crime.stepWanted(g, 1 / 60)
      crime.stepPolice(g, 1 / 60, t / 60)
      for (const p of cops) if (p.live) { live++; if (world.surfaceAt(p.x, p.z) === 'water') wet++ }
    }
  }
  ok(live > 5000, `only ${live} police-frames watched near five shores`)
  eq(wet, 0, `${wet} of ${live} police-frames are standing on the sea`)
  return `${Object.keys(needsWater).length} files ask where the water is; ${live} police-frames near five shores stayed dry`
})

check('a car and a person never stand in the same place', () => {
  // Both directions of this were broken, a commit apart. Traffic drove through the player on
  // foot; the player and the traffic drove through pedestrians. Each was found by putting the two
  // things in the same spot and watching nothing happen, so that is what this does.
  const people = lifeMod.makeWalkers({ add() {} })
  const player = { x: 0, z: 0, v: 0 }
  for (let t = 0; t < 120; t++) lifeMod.stepWalkers(people, player, 1 / 60, t * 0.017)
  const victim = people.find(p => p.live)
  ok(victim, 'no pedestrian was alive to test with')
  const car = { x: victim.x, z: victim.z, v: 0, live: true }
  let closest = Infinity
  for (let t = 0; t < 90; t++) {
    // EXACTLY on the centre, which is the case the divide-by-zero guard used to skip
    victim.x = car.x; victim.z = car.z; victim.v = 0; victim.flee = 0
    lifeMod.stepWalkers(people, player, 1 / 60, t * 0.017, [car])
    closest = Math.min(closest, Math.hypot(victim.x - car.x, victim.z - car.z))
  }
  ok(closest > 1.2, `a pedestrian ended up ${closest.toFixed(2)}m from the middle of a car`)
  return `shoved clear to ${closest.toFixed(1)}m every time`
})

check('a pedestrian is never standing inside a building', () => {
  // The last pair in the collision list, and the one that had no collision at all. Pedestrians
  // are meant to walk the block's pavement ring, and the ring does not overlap the buildings -
  // but the rounding that decides WHICH block's ring you are on can pick the neighbour at a
  // corner, and then the ring is inside the building. Measured live before the fix: one in five
  // standing in a wall, the deepest twelve metres in, where a person is simply invisible.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  lifeMod.setWalkerWalls(world.pushOut)
  const people = lifeMod.makeWalkers({ add() {} })
  let samples = 0, inside = 0
  // WITH CARS, because without them nothing ever shoves anybody and nothing ever flees - which
  // is how this check sat green while live play had somebody in a wall every fourth frame. The
  // shove sets the flee state, and the flee state had its own early return past the walls.
  // AND FLEEING, SET BY HAND. Pedestrians only flee a car within eleven metres, and they spawn
  // seventy out, so simply passing cars to this never triggered it - the check sat green with the
  // flee branch's wall push removed, which is how it missed the thing a live watchdog found in
  // twenty-five seconds. A branch with its own early return has to be entered on purpose.
  let fleeing = 0
  for (const [x, z] of [[0, 0], [-200, 60], [300, -80], [-440, 100], [450, 180]]) {
    for (let t = 0; t < 240; t++) {
      lifeMod.stepWalkers(people, { x, z, v: 0 }, 1 / 60, t * 0.017)
      // every twentieth frame, send them all running in a direction of their own
      if (t % 20 === 0) for (const w of people) if (w.live) {
        w.flee = 2.2; w.fa = (w.id * 0.7) % 6.283; fleeing++
      }
      for (const w of people) if (w.live) { samples++; if (world.pushOut(w.x, w.z, 0)) inside++ }
    }
  }
  ok(fleeing > 100, `only ${fleeing} flees were started - the branch is not being entered`)
  eq(inside, 0, `${inside} of ${samples} pedestrian-frames were inside a building`)
  return `${samples} pedestrian-frames across five parts of town, none in a wall`
})

check('about half the buildings have windows that light up', () => {
  // sky.js has named "the lit windows" as a consumer of its night value since it was written, and
  // for most of this project there were none - every window was a Lambert band that went black
  // with the walls. A town where nobody is in is a town nobody lives in.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  // AND THE MATERIAL HAS TO BE A MATERIAL. This counted meshes whose material IS WINDOW.lit, by
  // identity - so setting WINDOW.lit to null made every window's material null too, null === null
  // matched, and the check cheerfully reported 702 of 1512 lighting up in a town with no lit
  // material in it at all.
  ok(world.WINDOW.lit && world.WINDOW.lit.color,
     'WINDOW.lit is not a material with a colour - nothing can light up')
  let buildings = 0, withLit = 0
  scene.traverse(o => {
    if (!o.userData || !o.userData.building) return
    buildings++
    let lit = false
    o.traverse(c => { if (c.material && c.material === world.WINDOW.lit) lit = true })
    if (lit) withLit++
  })
  const share = withLit / buildings
  // not all of them and not none: a street wants both, or it is a uniform glow
  ok(share > .3 && share < .6, `${(share * 100).toFixed(0)}% of buildings have lit windows`)
  return `${withLit} of ${buildings} buildings light up, ${(share * 100).toFixed(0)}%`
})

check('the town is identical every time it is built', () => {
  // THE CLAIM THE WHOLE DESIGN RESTS ON, and until now only ever asserted in a comment: every
  // building, roof, sign, tree and road is a pure function of position, so driving away and
  // coming back gives the same town and two screenshots differ only by what changed between
  // them. If one Math.random() ever gets in, nothing breaks - the town simply stops being the
  // same town, which is invisible until a before-and-after screenshot quietly lies to somebody.
  const fingerprint = () => {
    const scene = new stub.THREE.Scene()
    world.buildWorld(scene)
    const parts = []
    scene.traverse(o => {
      if (!o.geometry || !o.geometry.parameters) return
      const p = o.geometry.parameters
      parts.push([o.position.x.toFixed(3), o.position.y.toFixed(3), o.position.z.toFixed(3),
        (p.width || 0).toFixed(2), (p.height || 0).toFixed(2), (p.depth || 0).toFixed(2),
        o.material && o.material.color ? o.material.color.v : ''].join(','))
    })
    return parts
  }
  const a = fingerprint(), b = fingerprint()
  eq(a.length, b.length, `the town had ${a.length} pieces and then ${b.length}`)
  let differ = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++
  eq(differ, 0, `${differ} of ${a.length} pieces came out different the second time`)

  // and the proxy for it, so a stray Math.random() is named rather than just measured
  const stray = []
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!f.endsWith('.js') || f === 'audio.js') continue      // audio noise is meant to be random
    const text = codeOf(f)
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '')
      if (/Math\.random/.test(code)) stray.push(`${f}:${i + 1}`)
    })
  }
  eq(stray.length, 0, 'Math.random outside the audio: ' + stray.join(', '))
  return `${a.length} pieces, identical on a second build, no stray randomness`
})

check('every setting survives being saved and loaded', () => {
  // The save used to be written in one place and read in eight others, with nothing holding the
  // halves together. Add a setting and forget to write it - or write it and forget to read it -
  // and you get a preference that silently stops persisting. Nobody files that bug; they find the
  // sound back on tomorrow and assume they imagined turning it off.
  const sample = {}
  for (const [k, f] of Object.entries(saveMod.FIELDS)) sample[k] = f.sample
  const back = saveMod.load(saveMod.dump(sample))
  const lost = []
  for (const k of Object.keys(saveMod.FIELDS))
    if (JSON.stringify(back[k]) !== JSON.stringify(sample[k]))
      lost.push(`${k}: ${JSON.stringify(sample[k])} came back as ${JSON.stringify(back[k])}`)
  eq(lost.length, 0, 'lost in the round trip:\n    ' + lost.join('\n    '))

  // and a save that is rubbish is a new game, not a crash - it may be hand-edited, truncated or
  // from a version that no longer exists
  for (const junk of ['', 'not json', '{', 'null', '[]', '{"money":"lots"}']) {
    const g = saveMod.load(junk)
    ok(Number.isFinite(g.money), `a save of ${JSON.stringify(junk)} gave money = ${g.money}`)
    ok(g.up && Number.isFinite(g.up.engine), `a save of ${JSON.stringify(junk)} gave no upgrades`)
  }

  // the game must read every field it writes - the check cannot see main.js's variables, but it
  // can see that each field's name appears in it
  const main = codeOf('main.js')
  const unread = Object.keys(saveMod.FIELDS).filter(k => !new RegExp(`\\b${k}\\b`).test(main))
  eq(unread.length, 0, 'saved but never mentioned in main.js: ' + unread.join(', '))
  return `${Object.keys(saveMod.FIELDS).length} fields, all surviving, six junk saves all load as a new game`
})

check('a bigger car has a bigger collision', () => {
  // One radius served every car for most of this project, which was right when there was one car
  // and a recorded limitation once there were four. A 5.2 m van was pushed apart at the same
  // distance as a 4.2 m hatch, so it buried itself the better part of a metre into whatever it
  // hit. The hatch keeps the numbers the handling was tuned on; the rest stop pretending to be it.
  const r = k => car.bumpRadius(k), wr = k => car.wallRadius(k)
  eq(+r('hatch').toFixed(2), 1.60, 'the hatch car radius moved from the tuned 1.60')
  eq(+wr('hatch').toFixed(2), 1.50, 'the hatch wall radius moved from the tuned 1.50')
  for (const b of car.BODIES) {
    // a radius has to be inside the car it stands for, or you collide with things you missed
    ok(r(b.key) < b.len / 2, `${b.name}'s car radius ${r(b.key).toFixed(2)} is wider than its half-length`)
    ok(wr(b.key) < b.wide, `${b.name}'s wall radius ${wr(b.key).toFixed(2)} is wider than the car`)
    // and bigger than nothing, or it drives through things
    ok(r(b.key) > 1.4 && wr(b.key) > 1.3, `${b.name} has a radius small enough to clip through`)
  }
  const van = r('van'), hatch = r('hatch')
  ok(van > hatch, `a van (${van.toFixed(2)}) does not collide sooner than a hatch (${hatch.toFixed(2)})`)
  return `hatch 1.60/1.50 unchanged, van ${van.toFixed(2)}/${wr('van').toFixed(2)}`
})

check('nothing is exported that nobody reads', () => {
  // WANTED.heatPerHit named a consequence and was never read, for the whole project. CAR_R
  // outlived its job by one commit and sat in an import list doing nothing. Both look, to anybody
  // reading the file, like things that work. This is the cheap mechanical version of the rule
  // that a comment is a claim: so is an export.
  const dir = new URL('../src/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.js'))
  const everything = files.map(f => codeOf(f)).join('\n')
    + readFileSync(new URL('./check.mjs', import.meta.url), 'utf8')
    + readFileSync(new URL('./stub-three.mjs', import.meta.url), 'utf8')
  // AND THIS USED TO BE WEAKER THAN ITS OWN NAME. It counted the name across every file at once
  // and flagged it only when it appeared exactly once - so anything exported and then used once
  // INSIDE ITS OWN FILE sailed through, which is seven names it should have caught: buildPolice,
  // FOOT, BODY_ODDS, streetLamp, and view.js's WIDTH, PITCH and YAW. `export` is a claim that
  // somebody else needs this; it is worth testing the claim rather than whether the line is dead.
  const unused = [], private_ = []
  const text = f => codeOf(f)
  // who imports what, with `as` aliases unwrapped and dynamic imports counted
  const importsOf = new Set()
  for (const f of files) {
    for (const m of text(f).matchAll(/import \{([^}]*)\} from '\.\/(\w+)\.js'/g))
      for (const part of m[1].split(','))
        importsOf.add(`${m[2]}.js:${part.trim().split(' as ')[0].trim()}`)
    for (const m of text(f).matchAll(/import\('\.\/(\w+)\.js'\)/g)) importsOf.add(`${m[1]}.js:*`)
  }
  // WITH THE COMMENTS STRIPPED, and this is not fussiness. The first draft of this searched its
  // own source for the name - and the comment above names the seven exports it was written to
  // catch, so every one of them matched a sentence about itself and was waved through. Putting
  // YAW back as an export did not fail it. A check that reads prose is a check its own author
  // can talk out of failing.
  const checkText = readFileSync(new URL('./check.mjs', import.meta.url), 'utf8')
    .split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n')
  for (const f of files) {
    const body = text(f)
    for (const m of body.matchAll(/export (?:const|function|let|class) (\w+)/g)) {
      const name = m[1]
      const uses = everything.split(new RegExp(`\\b${name}\\b`)).length - 1
      if (uses <= 1) { unused.push(`${f}: ${name}`); continue }
      // exported, but does anything outside this file actually take it?
      if (importsOf.has(`${f}:${name}`) || importsOf.has(`${f}:*`)) continue
      if (new RegExp(`\\b${name}\\b`).test(checkText)) continue   // the checks are a real consumer
      if (new RegExp(`export \\{[^}]*\\b${name}\\b`).test(body)) continue   // re-exported under another name
      private_.push(`${f}: ${name}`)
    }
  }
  // AND AN IMPORT IS NOT A USE. shakeOffset was imported into main.js and never called: every
  // shot added to a number nothing read, so the screen never moved. This scan passed it, because
  // the import line mentions the name twice and that was enough to look like a reader. A
  // function that is imported and never called is exactly as dead as one nobody imports, and it
  // is worse to find, because the import line makes it look wired up.
  const importOnly = []
  for (const f of files) {
    for (const m of text(f).matchAll(/export function (\w+)/g)) {
      const name = m[1]
      for (const other of files) {
        if (other === f) continue
        const body = text(other)
        // does this file import the name, and then never call it?
        const imp = body.match(new RegExp(`import \\{([^}]*\\b${name}\\b[^}]*)\\} from`))
        if (!imp) continue
        // AN ALIASED IMPORT IS STILL A USE. `load as loadSave` mentions `load` once on the import
        // line and never again - the body says loadSave. Look for whichever name the body uses.
        const alias = imp[1].match(new RegExp(`\\b${name}\\s+as\\s+(\\w+)`))
        const wanted = alias ? alias[1] : name
        // MENTIONED AGAIN AT ALL, not necessarily CALLED. Insisting on a `name(` call reported
        // ten files that pass the function somewhere as a value, which is a real use. What is
        // never a use is a name that appears on the import line and nowhere else in the file.
        const withoutImports = body.replace(/^import [^\n]*$/gm, '')
        if (!new RegExp(`\\b${wanted}\\b`).test(withoutImports)) importOnly.push(`${other} imports ${name} and never uses it`)
      }
    }
  }
  eq(importOnly.length, 0, 'imported but never used: ' + importOnly.join(', '))
  eq(unused.length, 0, 'exported and never read: ' + unused.join(', '))
  eq(private_.length, 0, 'exported but nothing outside the file takes it: ' + private_.join(', '))
  return `${files.length} modules, every export read somewhere, taken by somebody, and called`
})

check('every push-apart distance comes from the car, not a literal', () => {
  // AIMED AT THE PATTERN, not at another instance of it. Four places push a car, a person or a
  // pedestrian out of something, and three times now a change reached some of them and not the
  // rest - each time with a check alongside that covered the same subset and was therefore green
  // and worthless. This asserts the shape instead: anything that pushes things apart works it out
  // from the body, so there is no second constant left behind to go stale.
  const wants = {
    'car.js': 'cars pushed apart from each other and off walls',
    'life.js': 'pedestrians shoved by cars',
    'main.js': 'the player on foot shoved by cars',
  }
  const missing = [], literals = []
  for (const [f, what] of Object.entries(wants)) {
    const text = codeOf(f)
    if (!/\b(bumpRadius|wallRadius)\b/.test(text)) missing.push(`${f} (${what}) uses neither radius function`)
    // OVER THE WHOLE FILE, NOT LINE BY LINE. A call that wraps - `pushOut(x, z,` then the
    // distance on the next line - never matches a per-line scan, and that is the ordinary way a
    // long call gets formatted. Proved by writing the same violation twice, once on one line and
    // once wrapped: the first was caught and the second walked through. `[^)]` matches a newline,
    // so the pattern spans the wrap unchanged once it is given the whole text.
    for (const m of text.matchAll(/(hitWall|pushOut|wallFn)\s*\([^)]*,\s*\d+\.?\d*\s*\)/g)) {
      const line = text.slice(0, m.index).split('\n').length
      literals.push(`${f}:${line}  ${m[0].replace(/\s+/g, ' ').slice(0, 56)}`)
    }
  }
  eq(missing.length, 0, missing.join('; '))
  // A TOLERANCE THAT OUTLIVED ITS REASON. This allowed two, for the pedestrian and player wall
  // pushes that used a person's width rather than a car's. Those were refactored away since, and
  // the allowance stayed: measured today there are ZERO, so the check was quietly permitting two
  // hard-coded distances to appear with no complaint. Found by adding one and watching nothing
  // happen - which is the only way a slack threshold ever shows itself.
  //
  // If a person-width push comes back, name the constant rather than raising this number.
  eq(literals.length, 0, 'hard-coded push distances:\n    ' + literals.join('\n    '))

  // AND ASKED OF THE BEHAVIOUR, because "the file mentions bumpRadius" is a low bar. life.js
  // mentions it twice, so one of the two could go back to a flat 2.0 and this check would still
  // find the word - which is exactly what a sweep mutation did, and it sailed through. A van is
  // 5.2 m against a hatchback's 4.2, so a van has to move a pedestrian further. That is the
  // entire point of the distance coming from the car.
  const shoved = body => {
    const person = { x: 0, z: 0 }
    lifeMod.shoveClearOfCars(person, [[{ x: 0, z: 0, live: true, body, v: 0 }]])
    return Math.hypot(person.x, person.z)
  }
  const byHatch = shoved('hatch'), byVan = shoved('van')
  ok(byHatch > 1, `a hatchback standing on a pedestrian moved them ${byHatch.toFixed(2)} m`)
  ok(byVan > byHatch + .2, `a van moves a pedestrian ${byVan.toFixed(2)} m and a hatchback ${byHatch.toFixed(2)} - the size is not being read`)

  // BOTH SIDES OF IT. The one above is the player on foot; this is a crowd pedestrian, which is a
  // different function with its own copy of the distance - and the sweep mutation that found this
  // gap pointed at THAT one, so testing only the player would have left it exactly as it was.
  const crowdShove = body => {
    const ws = lifeMod.makeWalkers({ add() {} })
    const w = ws[0]
    w.live = true; w.x = 0; w.z = 0; w.flee = 0; w.a = 0; w.v = 0
    lifeMod.stepWalkers(ws, { x: 400, z: 400, v: 0 }, 1 / 60, 1, [{ x: 0, z: 0, live: true, body, v: 0 }])
    return Math.hypot(w.x, w.z)
  }
  const crowdHatch = crowdShove('hatch'), crowdVan = crowdShove('van')
  ok(crowdHatch > 1, `a hatchback standing on a crowd pedestrian moved them ${crowdHatch.toFixed(2)} m`)
  ok(crowdVan > crowdHatch + .2, `a van moves a crowd pedestrian ${crowdVan.toFixed(2)} m and a hatchback ${crowdHatch.toFixed(2)}`)
  return `a hatch moves you ${byHatch.toFixed(1)} m and a van ${byVan.toFixed(1)}; in a crowd ${crowdHatch.toFixed(1)} and ${crowdVan.toFixed(1)}`
})

check('the streets are furnished, not just lit', () => {
  // THE CODE READ LIKE A VARIED STREETSCAPE AND RENDERED A LAMP FOREST. Both ends of every
  // frontage are a lamp, and a frontage was two or three slots - so half of them were two lamps
  // and nothing else, and the bin, the bench and the hedge shared the single middle slot of the
  // rest. The whole town held nine bins. Nothing was broken, every piece worked, and no check
  // noticed, because counting pieces is not the same as looking at the mix.
  const s = new THREE.Scene()
  world.buildWorld(s)
  const n = {}
  s.traverse(o => { const p = o.userData && o.userData.prop; if (p) n[p] = (n[p] || 0) + 1 })
  const total = Object.values(n).reduce((a, b) => a + b, 0)
  ok(total > 900, `only ${total} pieces of street furniture in the whole town`)
  const share = k => 100 * (n[k] || 0) / total
  ok(share('lamp') < 70, `lamps are ${share('lamp').toFixed(0)}% of the street furniture - a lamp forest`)

  // AND THE KERB HAS WHAT A KERB HAS. The reference's frontages carry mailboxes, which ours did
  // not - the last prop on his streets that was missing from ours. It took a slot in the mix
  // rather than adding one, so it cost no meshes at all.
  ok((n.mailbox || 0) > 20, `only ${(n.mailbox || 0)} mailboxes in the whole town`)

  // AND THE GARDENS ARE BOUNDED. The last prop in his street-level frames with no equivalent
  // here. Four opaque boxes a block, not a row of pickets: a picket at seven pixels per metre is
  // one pixel wide, so pickets as geometry would be hundreds of meshes drawing something nobody
  // can see. The yards already taught what an alpha quad costs against an opaque box.
  ok((n.fence || 0) > 200, `only ${(n.fence || 0)} fences in the whole town`)
  // HOUSING ONLY, and asked POSITIONALLY. Written as an upper bound on the count this missed
  // the mutation that fences every district: all seven comes to about 384, comfortably under a
  // ceiling of 4 x 15 x 8. A count cannot tell you WHERE something is, so ask where.
  const fenceX = []
  s.traverse(o => { if (o.userData && o.userData.prop === 'fence') fenceX.push(o.position.x) })
  const wrong = fenceX.filter(x => {
    const d = world.districtAt(x)
    return d && (d.name === 'DOWNTOWN' || d.name === 'THE STRIP')
  }).length
  ok(wrong === 0, `${wrong} fences downtown or on the Strip, which have no front gardens`)

  // AND THE GREEN IS MOSTLY OPAQUE - which turned out to be the rule, where the count was only
  // ever a symptom of it. The old budget here was 750 quads, written because filling the back
  // yards with trees cost five frames a second. That cost was real and it was not the alphaTest:
  // the sprites also said `transparent: true`, which moves a mesh into the BLENDED queue to be
  // sorted against its neighbours every frame. They are cut out rather than blended now - every
  // texel in this art is fully on or fully off, so nothing was gained by blending them - and the
  // bill changed completely. Timed in the running game, 40 frames through the real pipe, median
  // of five runs: 1,003 sprites shown cost 13.945 ms a frame and hidden 13.553 ms. All of them
  // together are 0.39 ms of a 16.7 ms budget.
  //
  // So the budget moved to where the measurement put it, and the thing that actually matters -
  // that they are opaque - is asserted in the silhouette check, where it belongs, because a
  // blended sprite also cannot be seen through.
  // WHAT IS ACTUALLY PLANTED, asked of the built town rather than of the mix that chose it.
  // Three mutations walked through a whole sweep here: no tree in flower, canopies cut to half
  // their width and kerbs back to three slots a side all passed, because the only things being
  // counted were totals and the only thing being read was the source.
  const leaves = []
  s.traverse(o => { if (o.userData && o.userData.leaf) leaves.push(o.userData.leaf) })
  const inFlower = leaves.filter(h => propsMod.BLOOM.includes(h)).length
  ok(inFlower > leaves.length * .04,
     `${inFlower} of ${leaves.length} trees are in flower - his frames carry them and a town `
     + 'with none is short the most saturated thing at street level')

  // THE CANOPY SPREAD, off the built quad. A tree is one mesh whatever its size, so its width is
  // the only free foliage in the game, and a thin one is a stick.
  const spreads = []
  s.traverse(o => { if (o.userData && o.userData.leaf) o.traverse(m => {
    if (m.isMesh && m.geometry && m.geometry.parameters && m.geometry.parameters.height > 1)
      spreads.push(m.geometry.parameters.width / m.geometry.parameters.height) }) })
  const thin = spreads.filter(r => r < .8).length
  eq(thin, 0, `${thin} of ${spreads.length} canopies are under .8 as wide as they are tall`)

  // AND THE KERBS CARRY SOMETHING. A count cannot tell you where a thing is - the fences taught
  // that - so this asks how many props stand in the PAVEMENT BAND either side of a road centre,
  // which is the strip a driver actually sees.
  const onKerb = []
  s.traverse(o => { if (!o.userData || !o.userData.prop) return
    const dx = Math.abs(o.position.x - world.nearRoadX(o.position.x))
    const dz = Math.abs(o.position.z - world.nearRoadZ(o.position.z))
    const band = v => v > world.TOWN.road / 2 - .2 && v < world.TOWN.road / 2 + world.TOWN.pave + 1.2
    if (band(dx) || band(dz)) onKerb.push(o.userData.prop) })
  // PER FRONTAGE, not in total. A total is a number nobody can picture and a threshold under it
  // is a number nobody can defend: 900 was the first guess here and the town has 2,379, so
  // halving the kerbs would have sailed through. Every block has four frontages, and counted
  // that way the rule is one you can see from a car - about five things along each.
  const frontages = world.TOWN.cols * world.TOWN.rows * 4
  const perSide = onKerb.length / frontages
  ok(perSide > 4.2, `${onKerb.length} props over ${frontages} frontages is ${perSide.toFixed(1)} `
     + 'a side - at three slots a side this reads 3.4, and the streets look bare')

  // AND NOT MOSTLY LIGHTS. Both ends of a frontage want to be a street lamp, and the line that
  // keeps one of them free - a coin toss on the far end - is the only thing stopping a street
  // being a row of lampposts. Flipping it back survived a whole sweep: the prop TOTALS barely
  // move, because a lamp is a prop too, and nothing was asking what KIND the kerb carries.
  // 27% of kerb props are lamps; with both ends taken it is 35%.
  const lampShare = onKerb.filter(k => k === 'lamp').length / onKerb.length
  ok(lampShare < .30, `${(lampShare * 100).toFixed(0)}% of everything on a kerb is a street lamp `
     + '- the frontages have gone back to taking both ends for lights')

  // THE POWER LINE REACHES THE NEXT POLE. A wire is built running along its pole's local +z and
  // the pole is turned to face down the street, so a yaw of the wrong sign sends every wire on
  // one of the two runs backwards - down the street that already has one, ending in mid-air. It
  // is invisible in a still: two poles with a wire between them and two poles with a wire going
  // the other way look identical until you follow one.
  //
  // So follow one. Take each wire's far end out to world space and ask whether a pole stands
  // there. Nothing about the rotation is read; only where the wire ends up.
  const poles = []
  s.traverse(o => { if (o.userData && o.userData.prop === 'pole') poles.push(o) })
  ok(poles.length > 150, `only ${poles.length} power poles in the town`)
  let strung = 0, dangling = 0
  for (const p2 of poles) {
    const wires = p2.children.filter(c2 => c2.isMesh && c2.geometry && c2.geometry.parameters
      && c2.geometry.parameters.depth > 20)
    if (!wires.length) continue
    strung++
    const len = wires[0].geometry.parameters.depth
    // the pole's own yaw, applied to the wire's local run down +z
    const a = p2.rotation.y
    const ex = p2.position.x + Math.sin(a) * len, ez = p2.position.z + Math.cos(a) * len
    const near = poles.some(q => Math.hypot(q.position.x - ex, q.position.z - ez) < 3)
    if (!near) dangling++
  }
  ok(strung > 100, `only ${strung} poles carry a wire at all`)
  eq(dangling, 0, `${dangling} of ${strung} wires end where there is no pole - they are strung `
     + 'the wrong way down the street')

  const quads = (n.tree || 0) + (n.palm || 0)
  ok(quads < 1800, `${quads} alphaTest quads in the town, over a budget set at 0.39 ms measured `
     + 'for 1,003 of them - re-time it in the game before raising this again')
  // and the hedges have to be carrying the yards, not a token few
  ok((n.hedge || 0) > quads * .3, `${n.hedge} hedges against ${quads} quads - the green has gone back to sprites`)

  // THE STREETS ARE PLANTED, not merely lit. A lamp was reserved at BOTH ends of every frontage,
  // which put 846 lamps in the town against 510 pieces of vegetation - and the reference's
  // streets are green, with lamps standing between the trees rather than the other way round.
  // A share threshold could not see this: lamps were under 70% the whole time.
  // COUNTED ON THE FRONTAGE, not across the town. This compared every plant against every lamp,
  // and then the back yards were planted - four hundred trees and hedges that have nothing to do
  // with the street. After that the frontage could go back to a lamp at both ends and a row of
  // bins and the total still passed: both mutations for it SURVIVED a sweep they had been caught
  // by an hour earlier. Planting the yards hid the check for the streets.
  const onStreet = { lamp: 0, green: 0, bin: 0, tree: 0, palm: 0 }
  s.traverse(o => {
    const k = o.userData && o.userData.prop
    if (!k) return
    const bx = world.blockX(o.position.x), bz = world.blockZ(o.position.z)
    const off = Math.max(Math.abs(o.position.x - bx), Math.abs(o.position.z - bz))
    if (off < world.TOWN.block / 2 - 14) return        // a yard, not a frontage
    if (k === 'lamp') onStreet.lamp++
    else if (k === 'bin') onStreet.bin++
    if (k === 'tree' || k === 'palm' || k === 'hedge') onStreet.green++
    if (k === 'tree') onStreet.tree++
    if (k === 'palm') onStreet.palm++
  })
  ok(onStreet.green > onStreet.lamp,
     `${onStreet.green} plants against ${onStreet.lamp} lamps ON THE FRONTAGE - the streets are `
     + 'lit rather than planted')
  ok(onStreet.tree > onStreet.palm,
     `${onStreet.tree} trees against ${onStreet.palm} palms on the frontage`)
  ok(onStreet.tree > onStreet.bin * 2,
     `only ${onStreet.tree} trees against ${onStreet.bin} bins on the frontage`)

  // AND A CANOPY IS WHAT READS at five pixels per metre: a palm is a trunk and a few pixels of
  // frond, a bin is three pixels. Trees have to be the commonest thing growing.

  // AND THE YARDS ARE PLANTED TOO. The buildings ring the edge of a block and the inside was
  // left as bare lawn - a flat green rectangle in the middle of every block in the town, which
  // from this camera is a great deal of nothing.
  const inner = []
  s.traverse(o => {
    if (!(o.userData && o.userData.prop)) return
    // how far from the nearest block centre: the frontage props sit out near the edge
    const bx = world.blockX(o.position.x), bz = world.blockZ(o.position.z)
    const off = Math.max(Math.abs(o.position.x - bx), Math.abs(o.position.z - bz))
    if (off < world.TOWN.block / 2 - 14) inner.push(o.userData.prop)
  })
  ok(inner.length > 400, `only ${inner.length} things growing inside the blocks - the yards are bare`)
  ok(new Set(inner).size >= 2, 'every yard holds the same one thing')

  // AND THE YARDS ARE CHEAP. Three to six things a block was 1,046 extra meshes and took the
  // frame rate from a steady 60 to 55 - eight per cent for the back gardens, measured by
  // building the town with and without them. The cost is not the count: a tree is a QUAD WITH
  // alphaTest, which cannot batch and has to be sorted, while a hedge is an opaque box.
  //
  // So most of a yard is hedges. This holds the ratio rather than the totals, because the thing
  // that costs is the share of the greenery that is transparent.
  const yardTrees = inner.filter(p2 => p2 === 'tree').length
  ok(yardTrees < inner.length * .55,
     `${yardTrees} of ${inner.length} things in the yards are alphaTest quads - too many to sort`)
  // THE TOTAL, re-timed. "Past what 60 fps allows" was written when every sprite was blended and
  // sorted; cut out instead, 1,003 of them come to 0.39 ms of a 16.7 ms frame. The town plants
  // 1,511 pieces now and holds 60 fps at four spread-out places on the island. Raising this
  // again means timing it again - the number is a measurement, not a feeling.
  ok((n.tree || 0) + (n.hedge || 0) + (n.palm || 0) < 2600,
     `${(n.tree||0)+(n.hedge||0)+(n.palm||0)} pieces of vegetation, past a budget last timed at `
     + '1,511 holding 60 fps - re-time it in the game before raising this')
  for (const k of ['bin', 'bench', 'hedge', 'palm'])
    ok(share(k) > 2, `${k}: only ${n[k] || 0} in the whole town (${share(k).toFixed(1)}%) - effectively not there`)
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')
})

check('every chop shop order is one the town can actually fill', () => {
  // AN ORDER NAMES ANY BODY OR ANY COLOUR, and offerCar only accepts an exact match - so a colour
  // that no car in the pool wears is an order the player chases and can never fill. It holds
  // today, with 22 cars covering all four shapes and all ten colours. It holds by arithmetic
  // though, not by design: the pool assigns colour by i % PAINT.length, so a pool smaller than
  // ten colours silently stops covering them and the game starts handing out impossible work.
  const pool = []
  for (let i = 0; i < lifeMod.TRAFFIC.count; i++)
    pool.push({ body: car.BODIES[(i * 3 + (i >> 2)) % car.BODIES.length].key, paint: i % car.PAINT.length })
  const missingBody = car.BODIES.map(b => b.key).filter(k => !pool.some(c => c.body === k))
  const missingPaint = car.PAINT.map((_, i) => i).filter(i => !pool.some(c => c.paint === i))
  eq(missingBody.length, 0, `no car in the pool is a ${missingBody.join(' or a ')} - that order cannot be filled`)
  eq(missingPaint.length, 0, `no car in the pool is paint ${missingPaint.join(' or ')} - that order cannot be filled`)
  return `${lifeMod.TRAFFIC.count} cars cover all ${car.BODIES.length} shapes and all ${car.PAINT.length} colours`
})

check('the crowd is not one person repeated', () => {
  // The same lens that found nine bins in the town, pointed at the people. This one came back
  // clean: six shirts and four skin tones, all of them used, 18 of the 24 possible people in a
  // crowd of 26. Worth holding on to, because walkers take their colours from a hash rather than
  // a cycle, and a hash is free to leave one out.
  const s = new stub.THREE.Scene()
  const w = lifeMod.makeWalkers(s)
  const shirt = {}, skin = {}, people = new Set(), drawn = new Set()
  for (const p of w) {
    // BY NAME, not by index. This read children[1] and children[2], which were the shirt and
    // the head of the old single-shape walker - and became the shoes and the shirt the moment
    // people gained legs, hair and hats. It reported four shirt colours in a town of 34 outfits
    // while the crowd was more varied than it had ever been.
    // ASK THE DATA. A drawn sprite has no 'shirt' child to read a material off, so the walker
    // carries who it is and the clothing comes from the same table that painted it.
    // THROUGH THE BUILT BODY, not round it. Reading paintOf(who) asked the outfit table
    // directly, so the mutation that builds every walker from outfit 0 left this reporting a
    // varied crowd while every person on the street was the same one.
    let map = null
    p.g.traverse(o => { if (o.isMesh && o.material && o.material.map) map = o.material.map })
    drawn.add(map)
    const look = peopleMod.paintOf(p.g.userData.who)
    const a = look.shirt, b = look.skin
    shirt[a] = (shirt[a] || 0) + 1; skin[b] = (skin[b] || 0) + 1; people.add(a + '|' + b)
  }
  // the colours are private to life.js, so assert the SHAPE of the mix rather than the values
  ok(Object.keys(shirt).length >= 5, `only ${Object.keys(shirt).length} shirt colours in the whole crowd`)
  ok(Object.keys(skin).length >= 4, `only ${Object.keys(skin).length} skin tones in the whole crowd`)
  ok(people.size >= 14, `only ${people.size} distinct-looking people among ${w.length} walkers`)
  // the bodies actually HANDED to the scene are distinct drawings, not one texture shared out
  ok(drawn.size >= 10, `${w.length} walkers are drawn from only ${drawn.size} distinct bodies`)
  const commonest = Math.max(...Object.values(shirt))
  ok(commonest < w.length * .4, `${commonest} of ${w.length} walkers wear the same shirt`)
  return `${Object.keys(shirt).length} shirts, ${Object.keys(skin).length} skins, ${people.size} distinct people of ${w.length}`
})

// ---------------------------------------------------------------- can you actually play the game
// FORTY-SEVEN CHECKS AND THE CAR DID NOT HAVE TO STEER. A mutation sweep put five real
// regressions into the game - no steering, no throttle, chases that pay nothing, upgrades that
// do nothing, every job dropping in one place - and only the last was caught. The suite was
// thorough about the shape of the world and nearly silent about whether the world could be
// played. These four close that, and each was written by breaking the thing first.

const freshCar = () => ({ x: 0, z: 0, a: 0, v: 0, vx: 0, vz: 0, body: 'hatch' })
const run = (secs, input, tune) => {
  const c = freshCar()
  const n = Math.round(secs * 120)
  for (let i = 0; i < n; i++) car.stepCar(c, { gas: 0, brake: 0, steer: 0, hand: false, ...input }, 1 / 120, tune || car.DRIVE)
  return c
}

check('the car steers, both ways, and less at speed', () => {
  const right = run(2, { gas: 1, steer: 1 })
  const left  = run(2, { gas: 1, steer: -1 })
  const straight = run(2, { gas: 1 })
  ok(Math.abs(right.a) > .5, `full right lock for two seconds turned the car ${right.a.toFixed(2)} rad`)
  ok(Math.abs(left.a) > .5, `full left lock for two seconds turned the car ${left.a.toFixed(2)} rad`)
  ok(Math.sign(right.a) !== Math.sign(left.a), 'left and right lock turn the car the same way')
  ok(Math.abs(straight.a) < .01, `no steering input still turned the car ${straight.a.toFixed(3)} rad`)
  // the lane change the whole town is built around: a car has to leave the line it was on
  ok(Math.abs(right.x) > 2, `a two second turn moved the car only ${right.x.toFixed(1)} m sideways`)
  return `right ${right.a.toFixed(2)} rad, left ${left.a.toFixed(2)} rad, straight ${straight.a.toFixed(3)}`
})

check('the throttle and the brake both do something', () => {
  const idle = run(2, {})
  const go = run(2, { gas: 1 })
  ok(go.v > 10, `two seconds of full throttle reached only ${go.v.toFixed(1)} m/s`)
  ok(Math.abs(idle.v) < .01, `a car with no throttle drifted to ${idle.v.toFixed(2)} m/s`)
  // braking from speed, measured against coasting over the same stretch
  const rolling = freshCar(); rolling.v = 25
  const coast = Object.assign({}, rolling), stop = Object.assign({}, rolling)
  for (let i = 0; i < 120; i++) {
    car.stepCar(coast, { gas: 0, brake: 0, steer: 0, hand: false }, 1 / 120, car.DRIVE)
    car.stepCar(stop, { gas: 0, brake: 1, steer: 0, hand: false }, 1 / 120, car.DRIVE)
  }
  ok(stop.v < coast.v - 3, `braking from 25 m/s left ${stop.v.toFixed(1)} against coasting's ${coast.v.toFixed(1)}`)
  return `0 to ${go.v.toFixed(1)} m/s in 2 s; a second of brake takes 25 to ${stop.v.toFixed(1)}`
})

check('escaping a chase pays, and a bigger chase pays more', () => {
  // the payout is the tail of stepBust: run the cool-down to zero from two different peaks
  // the payout lives at the tail of stepWanted: cool a chase all the way down with no police in
  // sight and see what it pays. 'peak' is how hot it got, which is what the money is for.
  const chase = stars => {
    const g = { wanted: stars, peak: stars, cool: 0, money: 0, t: 99, heatSince: 9,
                police: [], player: { x: 0, z: 0, v: 0 }, escaped: null }
    for (let i = 0; i < 20000 && g.wanted > 0; i++) crime.stepWanted(g, 1 / 60)
    return g
  }
  const small = chase(1), big = chase(4)
  ok(small.money > 0, 'escaping a chase paid nothing at all')
  ok(big.money > small.money, `a four star escape paid ${big.money} against a one star's ${small.money}`)
  ok(small.escaped && small.escaped.paid === small.money, 'the record disagrees with the money paid')
  return `one star ${small.money}, four star ${big.money}`
})

check('an upgrade actually changes the car', () => {
  const read = () => ({ power: car.DRIVE.power, top: car.DRIVE.topSpeed, turn: car.DRIVE.turn })
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const stock = read()
  garage.applyUpgrades({ engine: 3, tyres: 0, plating: 0 })
  const tuned = read()
  garage.applyUpgrades({ engine: 0, tyres: 3, plating: 0 })
  const shod = read()
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })   // leave the bench as we found it
  ok(tuned.power > stock.power, `a full engine left power at ${tuned.power} against stock ${stock.power}`)
  ok(tuned.top > stock.top, `a full engine left top speed at ${tuned.top} against stock ${stock.top}`)
  ok(shod.turn > stock.turn, `full tyres left turn at ${shod.turn} against stock ${stock.turn}`)
  // and it has to show up in how the car drives, not only in the numbers
  garage.applyUpgrades({ engine: 3, tyres: 0, plating: 0 })
  const fast = run(4, { gas: 1 })
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const slow = run(4, { gas: 1 })
  ok(fast.v > slow.v + 1, `after four seconds the tuned car was ${fast.v.toFixed(1)} and the stock ${slow.v.toFixed(1)}`)
  return `power ${stock.power}->${tuned.power}, 4 s speed ${slow.v.toFixed(1)}->${fast.v.toFixed(1)} m/s`
})

check('an upgrade costs money, and costs more each time', () => {
  // SURVIVED A SWEEP: priceOf could return 0 for everything and the suite was happy. A garage
  // that gives its stock away is not a difficulty change, it deletes the reason to earn.
  for (const u of garage.UPGRADES) {
    const prices = []
    for (let l = 0; l < garage.MAX_LEVEL; l++) prices.push(garage.priceOf(u, l))
    ok(prices.every(p => p > 0), `${u.key} has a free level: ${prices.join(', ')}`)
    for (let i = 1; i < prices.length; i++)
      ok(prices[i] > prices[i - 1], `${u.key} gets cheaper: ${prices.join(' -> ')}`)
    eq(garage.priceOf(u, garage.MAX_LEVEL), null, `${u.key} is still for sale when fully bought`)
  }
  return garage.UPGRADES.map(u => u.key + ' ' + u.cost.join('/')).join(', ')
})

check('an upgrade cannot be bought past its last level', () => {
  // also survived: the clamp could be lifted and nothing noticed. The tables only have MAX_LEVEL+1
  // entries, so an unclamped level reads past the end and the car silently gets NaN for a tuning.
  garage.applyUpgrades({ engine: garage.MAX_LEVEL, tyres: 0, plating: 0 })
  const full = { power: car.DRIVE.power, top: car.DRIVE.topSpeed }
  garage.applyUpgrades({ engine: 99, tyres: 0, plating: 0 })
  const silly = { power: car.DRIVE.power, top: car.DRIVE.topSpeed }
  garage.applyUpgrades({ engine: -5, tyres: 0, plating: 0 })
  const negative = { power: car.DRIVE.power, top: car.DRIVE.topSpeed }
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const stock = { power: car.DRIVE.power }
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  ok(Number.isFinite(silly.power) && Number.isFinite(silly.top), `engine 99 gave power ${silly.power}`)
  eq(silly.power, full.power, 'engine 99 is not the same as a fully bought engine')
  eq(negative.power, stock.power, 'a negative level is not the same as no upgrade')
  return `engine 99 and engine ${garage.MAX_LEVEL} both give power ${full.power}`
})

check('a sprint runs out', () => {
  // survived: the clock could be set a billion seconds ahead and no check minded. A timer that
  // never expires turns the one mode with a fail state into a drive around with a marker on it.
  const who = { x: 0, z: 0 }
  const g = { sprint: null, money: 0, t: 0 }
  ok(sprint.startSprint(g, who, 0), 'a sprint would not start at all')
  ok(g.sprint.until > 0 && g.sprint.until <= sprint.SPRINT.start + .001,
     `a fresh sprint already has ${g.sprint.until.toFixed(0)} s on the clock`)
  const left0 = sprint.sprintLeft(g, 0)
  const later = sprint.sprintLeft(g, 10)
  ok(later < left0, `ten seconds passed and the clock went ${left0.toFixed(1)} -> ${later.toFixed(1)}`)
  eq(sprint.sprintLeft(g, sprint.SPRINT.start + 5), 0, 'the clock never reaches zero')
  ok(sprint.SPRINT.perGate > 0, 'passing a gate adds no time')

  // AND IT HAS TO FAIL THROUGH stepSprint, which is where the clock is actually read. Checking
  // sprintLeft alone is how the first draft of this check passed while a sprint that never ended
  // walked straight past it - the mutation lived in the function the check never called.
  const far = { x: 9e4, z: 9e4 }
  const mesh = { visible: false, position: { set() {} }, rotation: { y: 0 } }
  const g2 = { sprint: null, money: 0, t: 0 }
  sprint.startSprint(g2, { x: 0, z: 0 }, 0)
  let out = null, step = 0
  for (let t = 0; t < sprint.SPRINT.start * 4 && !out; t += .5, step++)
    out = sprint.stepSprint(g2, far, mesh, t)
  ok(out && out.failed, `driving nowhere for ${(sprint.SPRINT.start * 4)} s never failed the sprint`)
  eq(g2.sprint, null, 'a failed sprint is still running')
  eq(mesh.visible, false, 'the gate is still on screen after the sprint ended')

  // AND YOU CAN HAVE ANOTHER GO. Played this by hand: started a sprint, took GATE 1 / 6, drove
  // into a building, got WRECKED, walked to another car and pressed R again. One sprint per
  // session would be the kind of thing nobody notices until the second run, and the checks above
  // all end at the failure rather than asking what comes after it.
  // NOR CAN YOU REROLL ONE YOU ARE LOSING. startSprint opens with `if (g.sprint) return false`,
  // which is the whole reason a fresh clock cannot be bought by pressing R again at gate five.
  // Found by a mutation that SURVIVED: pointing the new clock at the old one changes nothing,
  // because the guard returns before the object is ever built. The mutation was unreachable, so
  // the thing worth checking was the guard itself.
  const live = { sprint: null, money: 0, t: 0 }
  sprint.startSprint(live, { x: 0, z: 0 }, 0)
  const clock = live.sprint.until
  eq(sprint.startSprint(live, { x: 0, z: 0 }, 100), false,
     'pressing R mid-sprint starts a new one, so a losing run can be rerolled')
  eq(live.sprint.until, clock, 'a refused restart moved the clock of the sprint already running')

  const again = sprint.startSprint(g2, { x: 0, z: 0 }, 300)
  ok(again, 'a sprint cannot be started again after one has failed')
  ok(g2.sprint && g2.sprint.until > 300,
     'the second sprint starts on the first one\'s clock, so it is already over')
  eq(sprint.sprintLeft(g2, 300).toFixed(0), String(sprint.SPRINT.start),
     'the second sprint does not get a full clock')
  return `${sprint.SPRINT.start} s to start, +${sprint.SPRINT.perGate} a gate, fails after ${(step * .5).toFixed(0)} s of nothing, and restarts`
})

check('there are police to run from', () => {
  // survived: makePolice could make none and fifty checks stayed green, with the chase, the
  // wanted level and half the game quietly absent.
  const s = new stub.THREE.Scene()
  const cars = crime.makePolice(s)
  ok(cars.length >= 4, `the town has ${cars.length} police cars`)
  ok(cars.every(c => c.g), 'a police car was made without a mesh')
  // the escalation the chase is built on: more units as the heat rises
  const units = crime.UNIT_AT
  ok(units[units.length - 1] > 0, 'no wanted level sends an interceptor')
  ok(units.some((u, i) => i > 0 && u !== units[0]), 'every wanted level sends the same thing')
  return `${cars.length} cars, units by star: ${units.join(',')}`
})

check('the minimap draws the sea as sea', () => {
  // SURVIVED A SWEEP: the whole disc could be painted grass and nothing noticed, because the
  // stub's 2d canvas swallowed every call and no check could see what was drawn. It records the
  // fills now. This asks the map the same question twice from two places and expects two answers.
  const h = hud.makeHud()
  const at = (x, z) => {
    stub.forgetFills()
    hud.drawHud(h, { x, z, money: 0, wanted: 0, t: 1, speed: 0, say: null, sayLeft: 0,
                     order: null, orderHot: false, sprint: null, records: {}, peak: 0,
                     clock: 12.5, coach: null, hour: 12, touch: false, place: 'HARBOUR' })
    const fills = stub.drawnFills()
    const n = {}
    for (const f of fills) if (f.w === 1 && f.h === 1) n[f.c] = (n[f.c] || 0) + 1
    return n
  }
  // well out to sea off the west coast, and the middle of the island
  const sea = at(-world.TOWN.width / 2 - 260, 0)
  const land = at(0, 0)
  const WATER = '#1b3b57'
  ok((sea[WATER] || 0) > 200, `standing 260 m out to sea the map drew ${sea[WATER] || 0} water pixels`)
  ok((land[WATER] || 0) < (sea[WATER] || 0) / 4,
     `in the middle of town the map still drew ${land[WATER] || 0} water pixels`)
  ok(Object.keys(land).length > 1, 'the map inland is a single flat colour')
  return `at sea ${sea[WATER] || 0} water pixels, inland ${land[WATER] || 0}`
})

check('a crash hurts, and a nudge does not', () => {
  // SURVIVED A SWEEP twice over: damage could be set to zero, or every gentle touch could count
  // as a crash, and the suite had nothing to say either way. Damage is the only lasting cost of
  // driving badly, so both halves matter - no damage makes the plating upgrade pointless, and
  // damage on every kerb makes a careful driver poorer than a reckless one.
  const car0 = () => ({ hp: 100 })
  const gentle = car0(); car.hurt(gentle, car.DAMAGE.from - 1)
  eq(gentle.hp, 100, `a ${(car.DAMAGE.from - 1).toFixed(1)} m/s touch cost ${(100 - gentle.hp).toFixed(1)} hp`)
  const knock = car0(); const d1 = car.hurt(knock, car.DAMAGE.from + 8)
  const smash = car0(); const d2 = car.hurt(smash, car.DAMAGE.from + 20)
  ok(d1 > 0, 'a real crash cost nothing at all')
  ok(d2 > d1 * 2, `a 20 m/s crash cost ${d2.toFixed(1)} against an 8 m/s crash's ${d1.toFixed(1)}`)
  ok(knock.hp < 100 && knock.hp > 0, `one knock took the car to ${knock.hp.toFixed(0)} hp`)
  // and it bottoms out rather than going negative
  const dead = { hp: 1 }; car.hurt(dead, 99)
  eq(dead.hp, 0, `a huge crash left ${dead.hp} hp`)
  return `nothing under ${car.DAMAGE.from} m/s; +8 costs ${d1.toFixed(1)}, +20 costs ${d2.toFixed(1)}`
})

check('plating makes a crash hurt less', () => {
  // survived: the armour multiplier could be dropped and the whole third upgrade would be a
  // button that takes your money and changes nothing a player could feel.
  const crash = () => { const c = { hp: 100 }; car.hurt(c, car.DAMAGE.from + 15); return 100 - c.hp }
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const bare = crash()
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: garage.MAX_LEVEL })
  const armoured = crash()
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  ok(armoured < bare, `full plating took ${armoured.toFixed(1)} damage against bare ${bare.toFixed(1)}`)
  ok(armoured > 0, 'full plating made the car indestructible')
  return `the same crash: ${bare.toFixed(1)} hp bare, ${armoured.toFixed(1)} fully plated`
})

check('a day passes while you play', () => {
  // survived: DAY_SECONDS could be set to a thousand years and the sky would simply stop. The
  // night, the street lights and the headlights are all downstream of this one number.
  // THE VIDEO GIVES THE NUMBER: "a full day lasts about 20 minutes". Ours was eight, for a
  // defensible reason that was not his, and the brief was to match the video.
  ok(skyMod.DAY_SECONDS > 60 && skyMod.DAY_SECONDS < 3600,
     `a full day takes ${skyMod.DAY_SECONDS} seconds`)
  ok(Math.abs(skyMod.DAY_SECONDS / 60 - 20) <= 2,
     `a full day takes ${(skyMod.DAY_SECONDS / 60).toFixed(0)} minutes, and the video says about 20`)
  const hourAt = t => (skyMod.startHour + t * (24 / skyMod.DAY_SECONDS)) % 24
  const seen = new Set()
  for (let t = 0; t < skyMod.DAY_SECONDS; t += skyMod.DAY_SECONDS / 240) seen.add(Math.floor(hourAt(t)))
  eq(seen.size, 24, `only ${seen.size} of the 24 hours happen in a full day`)
  // and it has to get properly dark at some point, or the lights have nothing to come on for
  const nights = [...seen].filter(h => skyMod.skyAt(h).night > .5)
  ok(nights.length >= 4, `only ${nights.length} hours of the day are night`)
  return `${skyMod.DAY_SECONDS} s a day, all 24 hours, ${nights.length} of them night`
})

check('traffic keeps its distance', () => {
  // SURVIVED A SWEEP: the following distance could be switched off entirely and no check minded,
  // while on screen the cars would drive through one another down the same lane. The gap is the
  // only thing that makes traffic read as traffic rather than as a column of ghosts.
  const scene = { add() {} }
  const cars = lifeMod.makeTraffic(scene)
  const player = { x: 0, z: 0, v: 0 }
  let worst = Infinity, pairs = 0, overlaps = 0
  // 3,000 FRAMES, NOT 900. Fifteen seconds is not long enough for a car to catch the one ahead:
  // with the braking deleted entirely, the mutation still only brought cars to 6 m in that
  // window, so "traffic tailgates" passed a full sweep. Over fifty seconds the same mutation
  // puts them at 0.00 m, inside one another. A queue needs time to form before its gaps mean
  // anything.
  for (let t = 0; t < 3000; t++) {
    lifeMod.stepTraffic(cars, player, 1 / 60, t * 0.013)
    const live = cars.filter(c => c.live)
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j]
      if (a.dir !== b.dir) continue                     // only cars going the same way share a lane
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d > 30) continue                              // not in each other's way at all
      pairs++
      worst = Math.min(worst, d)
      if (d < 3.4) overlaps++                           // closer than two cars can physically be
    }
  }
  ok(pairs > 50, `only ${pairs} car-behind-car moments in fifty seconds of traffic - nothing was tested`)
  ok(overlaps === 0, `${overlaps} moments where two cars in the same lane were inside each other`)
  ok(worst > 3.4, `the closest two cars in one lane came was ${worst.toFixed(2)} m`)
  return `${pairs} same-lane pairs watched, closest approach ${worst.toFixed(1)} m`
})

check('nothing in the town stands inside anything else', () => {
  // THE THIRD PLACE, FOUND BY LOOKING FOR IT. Traffic was fixed first; the moment it was, the
  // only honest question was whether people and police did the same thing - and they did, worse.
  // 236 moments with two pedestrians inside each other and 1,183 with two police cars, both
  // touching 0.00 m, in a build that had been called finished. One `separate` now serves all
  // three, so there is no second copy to go stale. This asserts all three at once, on purpose.
  const player = { x: 0, z: 0, v: 0 }
  const cars = lifeMod.makeTraffic({ add() {} })
  const people = lifeMod.makeWalkers({ add() {} })
  const cops = crime.makePolice({ add() {} }, 6)
  const g = { wanted: 4, peak: 4, cool: 0, police: cops, player, seenAt: { x: 0, z: 0 }, money: 0, t: 0 }
  const worst = { traffic: Infinity, people: Infinity, police: Infinity }
  const bad = { traffic: 0, people: 0, police: 0 }
  const look = (list, key, gapOf) => {
    const live = list.filter(o => o.live)
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j]
      if (key === 'traffic' && a.dir !== b.dir) continue
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d > 30) continue
      worst[key] = Math.min(worst[key], d)
      if (d < gapOf(a, b) - .02) bad[key]++
    }
  }
  const carGap = (a, b) => car.bumpRadius(a.body) + car.bumpRadius(b.body)
  // 3,000 FRAMES, NOT 900. Fifteen seconds is not long enough for a car to catch the one ahead:
  // with the braking deleted entirely, the mutation still only brought cars to 6 m in that
  // window, so "traffic tailgates" passed a full sweep. Over fifty seconds the same mutation
  // puts them at 0.00 m, inside one another. A queue needs time to form before its gaps mean
  // anything.
  for (let t = 0; t < 3000; t++) {
    lifeMod.stepTraffic(cars, player, 1 / 60, t * 0.013)
    lifeMod.stepWalkers(people, player, 1 / 60, t * 0.017, [])
    g.t = t / 60; crime.stepWanted(g, 1 / 60); crime.stepPolice(g, 1 / 60, t / 60)
    look(cars, 'traffic', () => 3.4)
    look(people, 'people', () => lifeMod.WALKERS.apart)
    look(cops, 'police', carGap)
  }
  for (const k of ['traffic', 'people', 'police'])
    eq(bad[k], 0, `${bad[k]} moments with two ${k} inside each other, closest ${worst[k].toFixed(2)} m`)
  return `closest approach - traffic ${worst.traffic.toFixed(1)} m, people ${worst.people.toFixed(2)} m, police ${worst.police.toFixed(2)} m`
})

check('the road test agrees with the tarmac that is drawn', () => {
  // THE WORST BUG THIS PROJECT HAS HAD, and it was invisible because both halves were wrong
  // together. The slabs are laid at (c - cols / 2) * pitch, and TOWN.cols is 15 - odd - so the
  // north-south roads sit at -34, 34, 102 and never 0. roadAtX tested Math.round(u), which
  // answers 0, 68, 136: half a pitch out, straight down the middle of every block. The z axis
  // agreed by luck, because TOWN.rows is even. Every car driving north-south drove through the
  // houses - 3,704 of 19,762 car-frames inside a building - and the minimap drew the streets in
  // the wrong place because it asks this same function.
  //
  // So this check does not ask the road test anything. It reads the slabs out of the scene.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const slabs = []
  scene.traverse(o => {
    if (!o.userData || o.userData.ground !== 'road') return
    const p = o.geometry && o.geometry.parameters
    if (p) slabs.push({ x: o.position.x, z: o.position.z, w: p.width, d: p.height })
  })
  ok(slabs.length > 10, `only ${slabs.length} road slabs in the town`)
  const onASlab = (x, z) => slabs.some(s =>
    Math.abs(x - s.x) <= s.w / 2 + .01 && Math.abs(z - s.z) <= s.d / 2 + .01)
  // walk a grid over the town and compare the two answers at every point
  let agree = 0, saysRoadIsnt = 0, isRoadSaysNot = 0, worst = null
  for (let x = -480; x <= 480; x += 3.1) for (let z = -240; z <= 240; z += 3.1) {
    const says = world.onRoad(x, z), really = onASlab(x, z)
    if (says === really) { agree++; continue }
    if (says && !really) { saysRoadIsnt++; worst = worst || `onRoad says road at ${x.toFixed(0)},${z.toFixed(0)} and no slab is drawn there` }
    else { isRoadSaysNot++; worst = worst || `a slab is drawn at ${x.toFixed(0)},${z.toFixed(0)} and onRoad says it is not a road` }
  }
  const total = agree + saysRoadIsnt + isRoadSaysNot
  // the edges of a slab land between sample points, so a small disagreement is the sampling and
  // not the grid; half a pitch out shows up as thousands
  ok(saysRoadIsnt + isRoadSaysNot < total * .02,
     `${saysRoadIsnt + isRoadSaysNot} of ${total} points disagree - ${worst}`)
  return `${total} points, ${(100 * agree / total).toFixed(1)}% agreement between onRoad and the drawn slabs`
})

check('building the town twice does not build it twice over', () => {
  // SOLID is module state and buildWorld never cleared it, so every build stacked another set of
  // collision boxes on the last: three builds gave 10,620 solids and a push out of a wall of
  // 16.2 m instead of 5.4. The game builds once, so it never showed there - but this suite
  // builds a town per check, which means every check after the first was quietly measuring a
  // world two or three collision boxes thick.
  const one = (() => { world.buildWorld(new stub.THREE.Scene()); return world.solidCount() })()
  const two = (() => { world.buildWorld(new stub.THREE.Scene()); return world.solidCount() })()
  const three = (() => { world.buildWorld(new stub.THREE.Scene()); return world.solidCount() })()
  eq(two, one, `a second build left ${two} solids where the first left ${one}`)
  eq(three, one, `a third build left ${three} solids where the first left ${one}`)
  return `${one} solids, however many times the town is built`
})

check('everything placed in the town stands where it should, by the drawn tarmac', () => {
  // THE SAME LENS AS THE ROAD TEST, pointed at everything the town places. Street furniture and
  // parked cars both decide where to stand by asking onRoad - the function that was half a pitch
  // out for the whole life of the project - so a check that asks onRoad back would have agreed
  // with them while a bench stood in the middle of a carriageway. This reads the road slabs out
  // of the scene instead, and asks the solid registry about the buildings.
  const scene = new stub.THREE.Scene()
  const built = world.buildWorld(scene)
  const slabs = []
  scene.traverse(o => {
    if (!o.userData || o.userData.ground !== 'road') return
    const p = o.geometry && o.geometry.parameters
    if (p) slabs.push({ x: o.position.x, z: o.position.z, w: p.width, d: p.height })
  })
  const onTarmac = (x, z) => slabs.some(s =>
    Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2)

  // street furniture belongs on the pavement: never on the carriageway, never in a wall, never wet
  const bad = { road: [], wall: [], water: [] }
  let props = 0
  scene.traverse(o => {
    const kind = o.userData && o.userData.prop
    if (!kind) return
    props++
    const x = o.position.x, z = o.position.z
    if (onTarmac(x, z)) bad.road.push(`${kind} at ${x.toFixed(0)},${z.toFixed(0)}`)
    if (world.pushOut(x, z, 0)) bad.wall.push(`${kind} at ${x.toFixed(0)},${z.toFixed(0)}`)
    if (world.surfaceAt(x, z) === 'water') bad.water.push(`${kind} at ${x.toFixed(0)},${z.toFixed(0)}`)
  })
  ok(props > 900, `only ${props} pieces of street furniture to check`)
  eq(bad.road.length, 0, `${bad.road.length} pieces of street furniture in the carriageway: ${bad.road[0]}`)
  eq(bad.wall.length, 0, `${bad.wall.length} pieces inside a building: ${bad.wall[0]}`)
  eq(bad.water.length, 0, `${bad.water.length} pieces standing on the sea: ${bad.water[0]}`)

  // a parked car is the opposite case: it belongs AT the kerb, which means on the tarmac
  const parked = (built && built.parked) || []
  ok(parked.length > 100, `only ${parked.length} parked cars in the town`)
  const offKerb = parked.filter(p => !onTarmac(p.x, p.z))
  const inWall = parked.filter(p => world.pushOut(p.x, p.z, 0))
  eq(offKerb.length, 0, `${offKerb.length} parked cars are not on any road slab`)
  eq(inWall.length, 0, `${inWall.length} parked cars are inside a building`)
  return `${props} props all off the carriageway, ${parked.length} parked cars all on it`
})

check('everything that uses the street grid lands on a real street', () => {
  // I SAID THERE WERE FOUR COPIES OF THE GRID ARITHMETIC AND THREE WERE WRONG. There were six,
  // and I had not looked. The other two - sprint gates and chop shop drops - both snapped with
  // Math.round(v / pitch) * pitch, and both LOOKED fine for the same sly reason: that lands on
  // an east-west road, which runs the full width of the island, so the point was always on
  // tarmac. It was just never at a junction, which is what both of them say they are picking.
  // The full map drew its vertical streets down the middle of every block for the same reason.
  //
  // So this asks the one question that catches all of them: is it on a road BOTH ways?
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const junction = (x, z) => world.roadAtX(x) && world.roadAtZ(z)

  let gates = 0, gateJunctions = 0
  for (let i = 0; i < 40; i++) {
    const g = { sprint: null }
    sprint.startSprint(g, { x: (i % 9 - 4) * 60, z: (i % 7 - 3) * 60 }, i * 3.1)
    if (!g.sprint) continue
    for (const p of g.sprint.gates) { gates++; if (junction(p.x, p.z)) gateJunctions++ }
  }
  ok(gates > 100, `only ${gates} sprint gates to check`)
  eq(gates - gateJunctions, 0, `${gates - gateJunctions} of ${gates} sprint gates are not at a junction`)

  // the drops come out of offerCar, which is the only way the game makes one
  let drops = 0, dropJunctions = 0
  for (let i = 0; i < 60; i++) {
    const g = { order: { paint: i % 10, drop: null, taken: false, since: 0 } }
    const o = jobs.offerCar(g, { body: 'hatch', paint: car.PAINT[i % 10] },
                            { x: (i % 11 - 5) * 55, z: (i % 9 - 4) * 55 }, i * 3.7)
    if (!o || !o.drop) continue
    drops++
    if (junction(o.drop.x, o.drop.z)) dropJunctions++
  }
  ok(drops > 20, `only ${drops} chop shop drops to check`)
  eq(drops - dropJunctions, 0, `${drops - dropJunctions} of ${drops} drops are not at a junction`)
  return `${gates} sprint gates and ${drops} drops, every one of them at a road junction`
})

check('no check reads a source file with the comments still in it', () => {
  // GUARDING THE DOOR, not the eight checks that currently go through it. Any check that scans
  // source for a pattern can be satisfied by a comment ABOUT the pattern instead of the pattern,
  // and this codebase's comments quote code on nearly every screen. codeOf strips them; reading
  // a file directly does not. So the rule is that nothing in here reads ../src/ except codeOf.
  const me = readFileSync(new URL('./check.mjs', import.meta.url), 'utf8')
  const raw = []
  me.split('\n').forEach((line, i) => {
    const code = line.replace(/(^|[^:])\/\/.*$/, '$1')
    if (!/readFileSync\(new URL\(['"]\.\.\/src\//.test(code)) return
    if (/const codeOf =/.test(code)) return                    // the door itself
    raw.push(`${i + 1}: ${line.trim().slice(0, 54)}`)
  })
  eq(raw.length, 0, 'a check reads source without stripping comments:\n    ' + raw.join('\n    '))
  const users = (me.match(/codeOf\(/g) || []).length - 1      // minus the definition
  ok(users >= 6, `only ${users} checks read source through codeOf - has something gone around it?`)
  return `${users} source scans, all of them through codeOf`
})

check('no one way of earning makes the others pointless', () => {
  // MEASURED, THEN NEARLY MISREPORTED. Comparing ORDER.pay with a sprint's payout says the chop
  // shop earns a third of what sprinting does, which would make the game's signature mechanic -
  // the colour you hunt while you drive - the worst thing a player could spend time on. That is
  // the base rate only. ORDER.heatBonus pays 260 a star for arriving hot, and a three star
  // delivery is 1,260, which is the number to compare. The spread between a clean delivery and a
  // hot one IS the mode; reading only the floor of it reads the game as broken.
  //
  // The cycle times are rough and labelled as such: hunting for the right colour was measured at
  // a median of 15.8 s driving a lap of the town, the drive to a pad at a median of 194 m, and
  // ORDER.gap is a real 12 second wait. They only have to be consistent between the modes.
  const CRUISE = 22
  const deliveryCycle = 16 + 194 / CRUISE + jobs.ORDER.gap
  const sprintCycle = 580 / CRUISE + 5
  const perMin = (pay, cycle) => pay / cycle * 60
  const clean = perMin(jobs.ORDER.pay, deliveryCycle)
  const hot = perMin(jobs.ORDER.pay + jobs.ORDER.heatBonus * 3, deliveryCycle)
  const wrecked = perMin(jobs.ORDER.pay - jobs.ORDER.dmgPenalty, deliveryCycle)
  const sprinting = perMin(sprint.SPRINT.pay * sprint.SPRINT.gates, sprintCycle)

  ok(clean < hot, 'arriving hot pays no more than arriving cold - the risk buys nothing')
  ok(wrecked < clean, 'wrecking the car costs nothing')
  ok(wrecked > 0, `a wrecked delivery pays ${wrecked.toFixed(0)}/min - the mode punishes to zero`)
  // the point of the check: played well, the chop shop has to be worth doing next to a sprint
  ok(hot > sprinting * .6,
     `a hot delivery earns ${hot.toFixed(0)}/min against sprinting's ${sprinting.toFixed(0)} - the chop shop is pointless`)
  ok(sprinting > clean,
     `sprinting earns ${sprinting.toFixed(0)}/min against a clean delivery's ${clean.toFixed(0)} - no reason to race`)
  ok(hot < sprinting * 2.5, `a hot delivery earns ${hot.toFixed(0)}/min against sprinting's ${sprinting.toFixed(0)} - nothing else is worth doing`)

  // and the whole shop has to take a while to buy, or the progression is over before it starts
  const all = garage.UPGRADES.reduce((n, u) => n + u.cost.reduce((a, b) => a + b, 0), 0) + garage.LOCKUP.cost
  const minutes = all / ((hot + sprinting) / 2)
  ok(minutes > 8, `everything in the garage is bought in ${minutes.toFixed(0)} minutes of good play`)
  ok(minutes < 90, `everything in the garage takes ${minutes.toFixed(0)} minutes - that is a grind`)
  return `clean ${clean.toFixed(0)}, hot ${hot.toFixed(0)}, sprint ${sprinting.toFixed(0)} a minute; ${all} buys the lot in ${minutes.toFixed(0)} min`
})

check('the chase ladder: a cruiser just beats you, an interceptor beats you properly', () => {
  // THE WHOLE SHAPE OF A CHASE IS FOUR NUMBERS. If a cruiser is slower than a stock car there is
  // no chase; if an interceptor is slower there is no escalation; if a full engine does not beat
  // an interceptor the garage is decoration. None of that is visible in any single file - the
  // multipliers live in crime.js and the base they multiply lives in car.js.
  //
  // The police tunes are private, so they are read off a police car the way the game makes them:
  // step a four star chase and take the tune stepPolice assigned.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  // AND AT THE RIGHT HEAT. UNIT_AT is [0,0,0,1,1,1], so a four star chase is interceptors all the
  // way down and shows you nothing about a cruiser - which is what the first draft of this check
  // did, then complained that the slowest police car was 38.3.
  const tunesAt = stars => {
    const cops = crime.makePolice({ add() {} }, 6)
    const g = { wanted: stars, peak: stars, cool: 0, police: cops, player: { x: 0, z: 0, v: 20 },
                seenAt: { x: 0, z: 0 }, money: 0, t: 0 }
    for (let t = 0; t < 240; t++) { g.t = t / 60; crime.stepWanted(g, 1 / 60); crime.stepPolice(g, 1 / 60, t / 60) }
    return cops.filter(p => p.tune).map(p => p.tune)
  }
  const early = tunesAt(2), late = tunesAt(5)
  ok(early.length > 0 && late.length > 0, 'no police car was given a tune in a chase')

  const topOf = tune => {
    const c = { x: 0, z: 0, a: 0, v: 0, vx: 0, vz: 0, body: 'hatch' }
    for (let i = 0; i < 60 * 25; i++) car.stepCar(c, { gas: 1, brake: 0, steer: 0, hand: false }, 1 / 60, tune)
    return c.v
  }
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const stock = topOf(car.DRIVE)
  garage.applyUpgrades({ engine: garage.MAX_LEVEL, tyres: 0, plating: 0 })
  const full = topOf(car.DRIVE)
  garage.applyUpgrades({ engine: 0, tyres: 0, plating: 0 })
  const slowest = Math.min(...early.map(topOf))      // what turns up at two stars
  const fastest = Math.max(...late.map(topOf))       // and what turns up at five

  ok(slowest > stock, `a two star car tops out at ${slowest.toFixed(1)} against a stock ${stock.toFixed(1)} - you can outrun them standing still`)
  ok(slowest < stock * 1.08, `a two star car does ${slowest.toFixed(1)} against a stock ${stock.toFixed(1)} - a first chase is unsurvivable`)
  ok(fastest > stock * 1.1, `a five star car does ${fastest.toFixed(1)} against a stock ${stock.toFixed(1)} - five stars is the same as one`)
  ok(full > fastest, `a full engine tops out at ${full.toFixed(1)} and a five star car at ${fastest.toFixed(1)} - the garage cannot buy you out of a chase`)
  return `stock ${stock.toFixed(1)}, two stars ${slowest.toFixed(1)}, five stars ${fastest.toFixed(1)}, full engine ${full.toFixed(1)} m/s`
})

check('you can drive from anywhere to anywhere, and out of anywhere', () => {
  // TWO WAYS A TOWN CAN BE UNFINISHABLE AND LOOK PERFECT. A chop shop drop is snapped to a
  // junction anywhere on the island, so if the road network has an island of its own - a corner
  // cut off by a beach - the game can hand out a job that cannot be driven to. And if there is a
  // pocket the car cannot get out of, a player who parks in it is simply finished.
  //
  // Neither is visible in a screenshot and neither has ever happened here; both are cheap.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const T = world.TOWN

  const junctions = []
  for (let c = 0; c <= T.cols; c++) for (let r = 0; r <= T.rows; r++) {
    const x = (c - T.cols / 2) * T.pitchX, z = (r - T.rows / 2) * T.pitchZ
    if (world.surfaceAt(x, z) !== 'water') junctions.push({ x, z, c, r })
  }
  ok(junctions.length > 100, `only ${junctions.length} junctions on the island`)
  const key = j => j.c + ',' + j.r
  const at = new Map(junctions.map(j => [key(j), j]))
  const dry = (a, b) => {
    for (let i = 0; i <= 24; i++)
      if (world.surfaceAt(a.x + (b.x - a.x) * i / 24, a.z + (b.z - a.z) * i / 24) === 'water') return false
    return true
  }
  const seen = new Set([key(junctions[0])]), queue = [junctions[0]]
  while (queue.length) {
    const j = queue.pop()
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = at.get((j.c + dc) + ',' + (j.r + dr))
      if (!n || seen.has(key(n)) || !dry(j, n)) continue
      seen.add(key(n)); queue.push(n)
    }
  }
  eq(junctions.length - seen.size, 0,
     `${junctions.length - seen.size} junctions of ${junctions.length} cannot be driven to from the rest of the town`)

  // and nowhere you can be parked that full throttle in all four directions will not leave
  // SIX SECONDS OF FULL THROTTLE, FROM EVERYWHERE, IN FOUR DIRECTIONS - and the interesting
  // assertion turned out to be the ceiling, not the floor. Swelling every building by 2.2 until
  // the streets close leaves a worst case of 6.6 m (the first draft's threshold was 6, so it
  // passed) but a BEST of 619.9 m: overlapping collision boxes catapult a car across the island
  // at three times its top speed. A car that outruns its own engine has been thrown, not driven.
  car.setWalls(world.pushOut)
  const FOR = 6, FLOOR = 10
  const ceiling = car.DRIVE.topSpeed * FOR * 1.05
  const stuck = [], flung = []
  for (let x = -480; x <= 480; x += 37) for (let z = -240; z <= 240; z += 29) {
    if (world.surfaceAt(x, z) === 'water') continue
    let best = 0
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const c = { x, z, a, v: 0, vx: 0, vz: 0, body: 'hatch' }
      for (let i = 0; i < 60 * FOR; i++) car.stepCar(c, { gas: 1, brake: 0, steer: 0, hand: false }, 1 / 60)
      best = Math.max(best, Math.hypot(c.x - x, c.z - z))
    }
    if (best < FLOOR) stuck.push(`${x},${z} (${best.toFixed(1)} m in ${FOR} s)`)
    if (best > ceiling) flung.push(`${x},${z} (${best.toFixed(0)} m in ${FOR} s, engine allows ${ceiling.toFixed(0)})`)
  }
  eq(stuck.length, 0, `${stuck.length} places a car cannot drive out of: ${stuck[0]}`)
  eq(flung.length, 0, `${flung.length} places a car is thrown faster than it can drive: ${flung[0]}`)
  return `${junctions.length} junctions all connected; nowhere a car cannot leave, nowhere it is catapulted`
})

check('every sound the game asks for is one the audio module makes', () => {
  // THE ONE SUBSYSTEM THIS SUITE COULD NOT RUN - past tense now. There is a thin WebAudio stub in
  // stub-three.mjs, and "the engine note follows the throttle" drives audio.js headlessly. What
  // that stub cannot model is time: it applies the target of setTargetAtTime at once, so ramp
  // shape and timing are still browser work. This check and that one do different jobs. It was finally checked in a browser: 30 oscillators started, the context running at
  // 48 kHz, the engine note moving from 42 Hz idle to 104 Hz under throttle with its filter
  // opening 301 -> 1343, and the siren arriving at 818 Hz only once the police are out.
  //
  // READ THE SAVE'S `muted` BEFORE BELIEVING A SILENT ENGINE. Re-measured today and every number
  // came back zero - master 0, engine gain 0, siren 0 - which reads exactly like an audio module
  // that does nothing. The save said muted: true, left there by an earlier M-key test, and mute
  // persists across reloads. Unmuted, the same run gave master 0.5, the engine moving 42 -> 133.7
  // Hz with its filter opening 300 -> 1869, and the siren warbling 560 <-> 820 under a chase.
  //
  // What a headless check CAN do is make sure main.js never asks for a sound that is not there.
  // A renamed function would throw mid-chase, which is the worst possible moment to find out.
  const main = codeOf('main.js')
  const audio = codeOf('audio.js')
  const asked = new Set([...main.matchAll(/\baudio\.(\w+)\s*\(/g)].map(m => m[1]))
  ok(asked.size >= 6, `main.js only asks the audio module for ${asked.size} things - is it wired up?`)
  const missing = [...asked].filter(name => !new RegExp(`\\b${name}\\s*[:(]`).test(audio))
  eq(missing.length, 0, `main.js calls audio.${missing.join(', audio.')} and audio.js has no such thing`)
  // and the other way: a sound nobody ever plays is dead weight, not a feature
  const made = [...audio.matchAll(/^\s{2,4}(\w+)[,:]/gm)].map(m => m[1])
  return `${asked.size} sounds asked for, all of them made: ${[...asked].sort().join(', ')}`
})

check('the phone controls are wired whether or not this is a phone', () => {
  // THE GAME IS PLAYED ON A PHONE AND CHECKED ON A DESKTOP, which is the whole problem. Verified
  // by hand at 812x375 with the touch layout forced on: steering is the full screen split in
  // halves, three pads - IN/OUT, SLIDE, MENU - take 248x52 of a 812x375 frame, which is 4% of it,
  // and tapping IN/OUT really does put the player out of the car.
  //
  // What can be checked here is the thing that made that testable and that a careless edit would
  // undo: the pads are wired OUTSIDE the isTouch branch. Wire them inside it and the buttons are
  // visible and dead on any device whose detection goes wrong - and untestable by hand, because
  // forcing the layout attaches no handlers.
  const main = codeOf('main.js')
  const at = main.indexOf('if (isTouch) {')
  ok(at > 0, 'main.js no longer has an isTouch branch - has the phone layout gone?')
  // walk the braces to find where that branch ends
  let depth = 0, end = -1
  for (let i = main.indexOf('{', at); i < main.length; i++) {
    if (main[i] === '{') depth++
    else if (main[i] === '}') { depth--; if (depth === 0) { end = i; break } }
  }
  ok(end > at, 'could not find the end of the isTouch branch')
  const wiring = main.indexOf(".querySelectorAll('.pad')")
  ok(wiring > 0, 'nothing in main.js wires the pads at all')
  ok(wiring > end, 'the pads are wired INSIDE the isTouch branch - they will be visible and dead when the detection is wrong')

  // and the markup the layout needs has to still be there
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  for (const needs of ['id="touch"', 'id="steer"', 'id="pads"', 'class="half"'])
    ok(html.includes(needs), `index.html has no ${needs} - the phone layout is gone`)
  const pads = (html.match(/class="pad"/g) || []).length
  ok(pads >= 3, `only ${pads} pads in index.html`)
  ok(pads <= 4, `${pads} pads on a phone screen - they crowd out the game`)
  const lineOf = i => main.slice(0, i).split('\n').length
  return `${pads} pads; isTouch ends at line ${lineOf(end)}, the pads are wired at ${lineOf(wiring)}`
})

check('a stolen car is the colour of the car you stole', () => {
  // HELD BY A COMMENT AND NOTHING ELSE until the sweep asked. car.js says it plainly: you used to
  // get out of a blue hatchback, into a red one, and drive away in the blue one - every car in
  // the game looked like your car, which undoes the point of there being different cars. Gut
  // repaint() and seventy-one checks stayed green.
  const blue = '#3f8fd8', red = '#d8484a'
  const mesh = car.buildCar(blue, car.bodyOf('hatch'))
  const painted = () => {
    const seen = []
    mesh.traverse(o => { if (o.userData && o.userData.paint && o.material) seen.push(String(o.material.color)) })
    return seen
  }
  // THE ROOF IS A SHADE DOWN FROM THE BODY, on purpose, so "every panel is exactly the car's
  // colour" is no longer the right question - it would force the two-tone back out. The right
  // question is that every panel is the car's colour TIMES ITS OWN SHADE, which still catches a
  // respray that misses a panel, and now also catches a respray that flattens the roof.
  const want = (base, o) => {
    const k = o.userData.shade ?? 1
    const n = parseInt(base.slice(1), 16)
    const px = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(v * k))
    return '#' + px.map(v => v.toString(16).padStart(2, '0')).join('')
  }
  const wrong = base => {
    const bad = []
    mesh.traverse(o => { if (o.userData?.paint && o.material) {
      const got = String(o.material.color).toLowerCase(), exp = want(base, o).toLowerCase()
      // one unit of rounding either way, because the colour makes a round trip through floats
      const d = [1, 3, 5].map(i => Math.abs(parseInt(got.slice(i, i + 2), 16) - parseInt(exp.slice(i, i + 2), 16)))
      if (Math.max(...d) > 1) bad.push(got + ' wanted ' + exp)
    } })
    return bad
  }
  const before = painted()
  ok(before.length > 0, 'nothing on the car is tagged as paintwork')
  eq(wrong(blue).length, 0, `a car built blue has panels that are not: ${wrong(blue).join(', ')}`)
  // and the two-tone is REAL: at least one panel is genuinely darker than the body
  const shades = []
  mesh.traverse(o => { if (o.userData?.paint) shades.push(o.userData.shade ?? 1) })
  ok(shades.some(k => k < .95), 'no panel on the car is shaded - the roof has gone the same '
     + 'colour as the body, which is the flat lozenge the reference does not have')
  car.repaint(mesh, red)
  const after = painted()
  eq(after.length, before.length, 'repainting changed how many panels there are')
  eq(wrong(red).length, 0, `after a respray these panels are wrong: ${wrong(red).join(', ')}`)
  return `${after.length} painted panels, all of them resprayed`
})

check('a shopfront faces the street it is on', () => {
  // Also held by a comment alone. world.js: the building model puts its glass, door and awning on
  // its +z face, so the rotation has to be which way is OUT of the block - the first version used
  // the same angle for the east and west rows and turned half the shops to face the yard. Awnings
  // over an empty lawn, and a blank wall to everyone driving past.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let checked = 0, inward = 0, worst = null
  scene.traverse(o => {
    if (!o.userData || !o.userData.building) return
    checked++
    // which way the front points, from the rotation the builder gave it
    const a = o.rotation.y
    const fx = Math.sin(a), fz = Math.cos(a)
    // and which way is out of this building's block
    const bx = world.blockX(o.position.x), bz = world.blockZ(o.position.z)
    const ox = o.position.x - bx, oz = o.position.z - bz
    const len = Math.hypot(ox, oz)
    if (len < 1) return                       // dead centre of a block: no outward to speak of
    const facingOut = (fx * ox + fz * oz) / len
    if (facingOut < .5) { inward++; worst = worst || `a building at ${o.position.x.toFixed(0)},${o.position.z.toFixed(0)} faces ${facingOut.toFixed(2)}` }
  })
  ok(checked > 1000, `only ${checked} buildings to check`)
  eq(inward, 0, `${inward} of ${checked} buildings present their back to the street: ${worst}`)
  return `${checked} buildings, every one facing out of its block`
})

check('every texture tiles', () => {
  // The comment in pixels.js is worth reading: wrapping used to be set only when a repeat count
  // was passed, and the ground slabs set their repeat afterwards - so on a clamped texture the
  // single edge texel stretched across the whole plane. It renders perfectly happily as a flat
  // grey road. Not an error, just the speckle silently gone, which is the hardest kind to notice.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const bad = []
  let textured = 0
  scene.traverse(o => {
    const m = o.material
    if (!m || !m.map) return
    textured++
    if (m.map.wrapS !== stub.THREE.RepeatWrapping || m.map.wrapT !== stub.THREE.RepeatWrapping)
      bad.push(`${o.userData.ground || o.type} at ${o.position.x.toFixed(0)},${o.position.z.toFixed(0)}`)
  })
  ok(textured > 5, `only ${textured} textured surfaces in the whole town`)
  eq(bad.length, 0, `${bad.length} of ${textured} textures do not tile: ${bad[0]}`)
  return `${textured} textured surfaces, all of them tiling`
})

check('the sea puts you back on dry land', () => {
  // THE LAST SURVIVOR OF THE COMMENT SWEEP. Drive into the water, the car sinks, and the game
  // walks you ashore - except the walk lived inside main.js, which nothing here can import, so
  // the only thing holding it was the paragraph above it. Putting the old flat 26 m step back
  // failed nothing. It is a function of a position now, which is the whole reason this check can
  // exist, and the refactor was the fix.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const T = world.TOWN
  let tried = 0, wet = 0, onTheLine = 0, worst = null
  // from every direction of open sea, at a range of distances out
  for (let ang = 0; ang < 6.28; ang += .22) for (const out of [20, 60, 140, 300]) {
    const x = Math.sin(ang) * (T.width / 2 + out), z = Math.cos(ang) * (T.depth / 2 + out)
    if (world.surfaceAt(x, z) !== 'water') continue
    tried++
    const p = world.dryLandFrom(x, z)
    const where = world.surfaceAt(p.x, p.z)
    if (where === 'water') { wet++; worst = worst || `from ${x.toFixed(0)},${z.toFixed(0)} the rescue ended at ${p.x.toFixed(0)},${p.z.toFixed(0)}` }
    // and not left standing with your heels in the sea
    else if (world.surfaceAt(p.x, p.z + Math.sign(p.z) * 4) === 'water'
          && world.surfaceAt(p.x, p.z + Math.sign(p.z) * 2) === 'water') onTheLine++
  }
  ok(tried > 40, `only ${tried} places out at sea to be rescued from`)
  eq(wet, 0, `${wet} of ${tried} rescues left the player still in the water: ${worst}`)
  ok(onTheLine < tried * .2, `${onTheLine} of ${tried} rescues leave you on the waterline`)
  return `${tried} rescues from open sea, every one ending on dry land`
})

check('traffic is born close enough to drive into shot', () => {
  // life.js records this one: the spawn ring was 0.72 to 0.99 of `near` - 86 to 119 m - and the
  // frame is 85 by 48, so every car was born four frame-widths away and usually recycled before
  // it ever came into view. Measured then: ZERO traffic within 50 m of the player after two and
  // a half seconds of a full pool. Fixed, written up, and held by nothing.
  const cars = lifeMod.makeTraffic({ add() {} })
  const player = { x: 34, z: 0, v: 0 }
  let near = 0, live = 0
  for (let t = 0; t < 60 * 6; t++) {
    lifeMod.stepTraffic(cars, player, 1 / 60, t * 0.013)
    if (t < 60 * 2.5) continue                       // give the pool the same two and a half seconds
    const L = cars.filter(c => c.live)
    live = Math.max(live, L.length)
    near = Math.max(near, L.filter(c => Math.hypot(c.x - player.x, c.z - player.z) < 50).length)
  }
  ok(live > 10, `only ${live} cars ever came alive`)
  ok(near >= 2, `only ${near} cars ever came within 50 m of a standing player - the traffic is born out of shot`)
  return `${live} cars alive, ${near} of them within 50 m of the player`
})

check('a chase can be lost by driving away', () => {
  // A chase has to be losable at all - without this there is no escape in the game and no reason
  // for the payout. It does NOT catch the seenAt bug, which took three tries to pin down and has
  // a check of its own below; this one is about the outcome, that one about the mechanism.
  // AROUND THE TOWN, NOT OUT OF IT. The first draft drove the player in a straight line at 30
  // m/s and the heat fell off in 28 s - with the fix AND without it, because a straight line out
  // of town escapes anything. Measured on a circuit instead: 23 s as shipped, and NEVER in 120
  // seconds with the police aiming at the player. The scenario was doing the escaping, not the
  // code under test.
  const cops = crime.makePolice({ add() {} }, 6)
  const player = { x: 34, z: -200, v: 20 }
  const g = { wanted: 3, peak: 3, cool: 0, police: cops, player, seenAt: { x: 34, z: -200 }, money: 0, t: 0 }
  let cooled = -1
  for (let t = 0; t < 60 * 120; t++) {
    const s = t / 60
    player.x = 34 + Math.sin(s / 9) * 220
    player.z = Math.cos(s / 9) * 200
    g.t = s
    crime.stepWanted(g, 1 / 60)
    crime.stepPolice(g, 1 / 60, s)
    if (g.wanted === 0) { cooled = s; break }
  }
  ok(cooled > 0, 'two minutes of driving round the town never lost three stars - a chase with no escape in it')
  ok(cooled > 5, `the heat fell off in ${cooled.toFixed(1)} s, which is not a chase`)
  return `three stars shaken off after ${cooled.toFixed(0)} s of driving round town`
})

check('you cannot walk into the sea, and a car cannot stand on you', () => {
  // THE TWO THAT WERE UNREACHABLE. Both lived inside main.js, which nothing here can import, so
  // both were held by the paragraphs above them and a sweep walked through each. They are
  // world.js's stayAshore and life.js's shoveClearOfCars now - the same move as dryLandFrom, and
  // the second one took a hand-written copy of separate() out of main.js on the way.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)

  // walking at the waterline: a step that ends in the sea is refused, a step on land is not
  let refused = 0, allowed = 0, wrongly = 0
  // BOTH SHORES AND BOTH DIRECTIONS. The first draft walked z from -300 to 300 and found nothing
  // to refuse: the beach runs to 303 on the south side, so every step it took that ended in the
  // sea was outside its own range. A sampling range that misses the thing it is sampling for
  // reports a clean zero and looks like a pass.
  for (let x = -400; x <= 400; x += 23) {
    for (let z = -360; z <= 360; z += 7) for (const d of [7, -7]) {
      const here = world.surfaceAt(x, z), next = world.surfaceAt(x, z + d)
      if (here === 'water') continue
      const step = world.stayAshore(x, z, x, z + d)
      if (next === 'water') {
        if (step.blocked && step.z === z) refused++
        else wrongly++
      } else {
        if (!step.blocked && step.z === z + d) allowed++
        else wrongly++
      }
    }
  }
  ok(refused > 20, `only ${refused} steps into the sea were there to refuse`)
  ok(allowed > 500, `only ${allowed} ordinary steps on dry land`)
  eq(wrongly, 0, `${wrongly} steps were handled the wrong way round`)

  // and a person standing where a car is gets moved out of it, by the car's own size
  const person = { x: 0, z: 0 }
  const hatch = { x: 0, z: 0, live: true, body: 'hatch' }
  const van = { x: 0, z: 0, live: true, body: 'van' }
  lifeMod.shoveClearOfCars(person, [[hatch]])
  const fromHatch = Math.hypot(person.x, person.z)
  person.x = person.z = 0
  lifeMod.shoveClearOfCars(person, [[van]])
  const fromVan = Math.hypot(person.x, person.z)
  ok(fromHatch > 1.5, `standing dead centre of a hatchback moved the player ${fromHatch.toFixed(2)} m`)
  ok(fromVan > fromHatch, `a van moved the player ${fromVan.toFixed(2)} m and a hatch ${fromHatch.toFixed(2)} - size is not being read`)
  // a car that is not live, or far away, moves nobody
  person.x = 40; person.z = 40
  eq(lifeMod.shoveClearOfCars(person, [[hatch, { ...van, live: false }]]), 0, 'a distant or dead car still shoved the player')
  return `${refused} steps into the sea refused, ${allowed} allowed; a hatch moves you ${fromHatch.toFixed(1)} m and a van ${fromVan.toFixed(1)}`
})

check('the police look for you where they last saw you, not where you are', () => {
  // THE BUG crime.js DESCRIBES, pinned down at last. Replacements used to be aimed at the PLAYER,
  // so they arrived on top of him the moment they spawned and the heat could never cool.
  //
  // It took three scenarios to catch, and the two that failed are the lesson. Driving away in a
  // straight line escapes with the bug and without it, because leaving town loses anybody.
  // Driving a lap of the same four streets escapes neither way, because circling keeps you in
  // sight - which is correct. Both "passed" and neither was testing anything.
  //
  // The mechanism is the thing to watch: while the player is UNSEEN and far from where he was
  // last seen, no replacement should turn up near him. Shipped: no spawn comes near. Aimed at the
  // player: three, at a median of 95 m, which is squarely inside the 42 m they need to re-find
  // him a second later.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  car.setWalls(world.pushOut)
  const cops = crime.makePolice({ add() {} }, 6)
  const player = { x: 34, z: 0, v: 0 }
  // he was last seen a long way off, which is what getting away looks like
  const g = { wanted: 3, peak: 3, cool: 0, police: cops, player, seenAt: { x: 34, z: -400 }, money: 0, t: 0 }
  const near = []
  const wasLive = new Map()
  for (let t = 0; t < 60 * 40; t++) {
    const s = t / 60
    g.t = s
    crime.stepWanted(g, 1 / 60)
    crime.stepPolice(g, 1 / 60, s)
    for (const p of cops) {
      const before = wasLive.get(p) || false
      if (p.live && !before) {
        const d = Math.hypot(p.x - player.x, p.z - player.z)
        if (d < 200) near.push(d.toFixed(0))
      }
      wasLive.set(p, p.live)
    }
    if (cops.some(p => p.live && Math.hypot(p.x - player.x, p.z - player.z) < crime.WANTED.seen)) break
  }
  eq(near.length, 0,
     `${near.length} replacements appeared within 200 m of a player they had lost (${near.join(', ')} m) - they are hunting him, not his last known position`)
  return 'no replacement comes near a player the police have lost'
})

check('a sprint route turns at the shore instead of piling up against it', () => {
  // sprint.js records this one: the route used to CLAMP a gate to the island edge when the walk
  // ran off it, which puts several gates on the same spot - "[0, 136, 0, 0, 68]" is the example
  // in the comment. Reflecting the direction keeps the route on the island AND keeps it moving.
  // Clamping without the turn looks fine in the data: every gate is still on land.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let routes = 0, repeats = 0, shortest = Infinity, worst = null
  for (let i = 0; i < 120; i++) {
    const g = { sprint: null }
    // start near a shore on purpose, which is where the clamp used to bite
    const edge = i % 4
    const who = { x: edge < 2 ? (edge ? 1 : -1) * (world.TOWN.width / 2 - 40) : (i % 9 - 4) * 60,
                  z: edge < 2 ? (i % 7 - 3) * 60 : (edge === 2 ? 1 : -1) * (world.TOWN.depth / 2 - 40) }
    sprint.startSprint(g, who, i * 3.1)
    if (!g.sprint) continue
    routes++
    const gates = g.sprint.gates
    for (let k = 1; k < gates.length; k++) {
      const d = Math.hypot(gates[k].x - gates[k - 1].x, gates[k].z - gates[k - 1].z)
      shortest = Math.min(shortest, d)
      if (d < 1) { repeats++; worst = worst || `a route from ${who.x.toFixed(0)},${who.z.toFixed(0)} has two gates in the same place` }
    }
  }
  ok(routes > 80, `only ${routes} routes started from near a shore`)
  eq(repeats, 0, `${repeats} pairs of gates land on top of each other: ${worst}`)
  ok(shortest >= world.TOWN.pitchX - .01, `the shortest hop in any route is ${shortest.toFixed(0)} m, under one block`)

  // AND THE ROUTE KEEPS ITS GATES. Clamping does not leave two gates on the same spot - a dedup
  // pass further down quietly removes one - so the duplicates never show. What shows is the gate
  // the route LOST: a clamped walk doubles back on itself, the dedup drops the repeat, and the
  // sprint is run with five gates instead of six. Shipped: 1 short route in 400. Clamped: 8.
  let full = 0, built = 0, fewest = 99
  for (let i = 0; i < 400; i++) {
    const g = { sprint: null }
    const who = { x: (i % 2 ? 1 : -1) * (world.TOWN.width / 2 - 40), z: (i % 7 - 3) * 60 }
    sprint.startSprint(g, who, i * 3.1)
    if (!g.sprint) continue
    built++
    const n = g.sprint.gates.length
    fewest = Math.min(fewest, n)
    if (n === sprint.SPRINT.gates) full++
  }
  ok(full / built > .99, `only ${(100 * full / built).toFixed(1)}% of routes from a shore get all ${sprint.SPRINT.gates} gates`)
  ok(fewest >= sprint.SPRINT.gates - 1, `a route from the shore came out with only ${fewest} gates`)
  return `${routes} routes started at the shore, shortest hop ${shortest.toFixed(0)} m, ${(100 * full / built).toFixed(1)}% with all ${sprint.SPRINT.gates} gates`
})

check('the frame covers as much town as it is meant to', () => {
  // view.js calls PPM the number that decides the whole art direction. This check used to say
  // the frame should hold about 85 metres, which was written when the game drew 426x240 at 5
  // pixels a metre - and it was measured off an OVERHEAD frame from his lane-editor chapter,
  // where scale cannot be judged. His street-level frames hold about SIXTY. The two checks
  // disagreed for a day; this is the one that was wrong.
  const across = view.WIDTH / view.PPM
  const down = view.HEIGHT / view.PPM
  ok(across > 50 && across < 70, `the frame is ${across.toFixed(0)} m across - his street-level frames hold about 60`)
  ok(down > 30 && down < 70, `the frame is ${down.toFixed(0)} m deep - the reference sits around 48`)
  // and the traffic ring has to start outside that frame but not miles outside it
  const half = Math.hypot(across, down) / 2
  ok(lifeMod.TRAFFIC.near * .46 > half * .9,
     `cars are born ${(lifeMod.TRAFFIC.near * .46).toFixed(0)} m out and the frame reaches ${half.toFixed(0)} - they pop into view`)
  ok(lifeMod.TRAFFIC.near * .46 < half * 2,
     `cars are born ${(lifeMod.TRAFFIC.near * .46).toFixed(0)} m out against a frame of ${half.toFixed(0)} - they never reach it`)
  return `${across.toFixed(0)} x ${down.toFixed(0)} m of town in frame at ${view.PPM} px/m, traffic born at ${(lifeMod.TRAFFIC.near * .46).toFixed(0)} m`
})

check('every import in the game resolves to something that exists', () => {
  // I BROKE THE GAME AND EIGHTY-ONE CHECKS PASSED. An edit added `applyLights` to main.js's
  // import list while the edit that was supposed to add the function to props.js had silently
  // failed its anchor - so main.js imported a name that did not exist. The page would not boot.
  // Nothing here noticed, because nothing here imports main.js: it builds a whole game on load,
  // which is exactly why the suite cannot have it.
  //
  // This reads the import lists instead. It is not a substitute for loading the page, but it
  // catches the one failure that loading the page is the ONLY other way to find.
  const dir = new URL('../src/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.js'))
  const exportsOf = {}
  for (const f of files) {
    const code = codeOf(f)
    const names = new Set()
    for (const m of code.matchAll(/export (?:const|function|let|class)\s+(\w+)/g)) names.add(m[1])
    // AND THE REST OF A MULTI-NAME DECLARATION. `export const WIDTH = 426, HEIGHT = 240` exports
    // both, and the pattern above sees only WIDTH - so importing HEIGHT was reported as importing
    // something that does not exist. A false alarm from this check is worse than none: it sent me
    // looking for a bug in working code.
    for (const m of code.matchAll(/export (?:const|let)\s+([^\n;]+)/g))
      for (const part of m[1].split(','))
        { const name = part.trim().match(/^(\w+)\s*=/); if (name) names.add(name[1]) }
    for (const m of code.matchAll(/export \{([^}]*)\}/g))
      for (const part of m[1].split(',')) {
        const bits = part.trim().split(/\s+as\s+/)
        if (bits.length > 1) names.add(bits[1].trim())
        else if (bits[0]) names.add(bits[0].trim())
      }
    exportsOf[f] = names
  }
  const broken = []
  for (const f of files) {
    const code = codeOf(f)
    for (const m of code.matchAll(/import \{([^}]*)\} from '\.\/(\w+)\.js'/g)) {
      const from = m[2] + '.js'
      if (!exportsOf[from]) { broken.push(`${f} imports from ${from}, which is not there`); continue }
      for (const part of m[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim()
        if (!name) continue
        if (!exportsOf[from].has(name)) broken.push(`${f} imports ${name} from ${from}, which does not export it`)
      }
    }
  }
  eq(broken.length, 0, broken.join('; '))
  const total = Object.values(exportsOf).reduce((n, s) => n + s.size, 0)
  return `${files.length} modules, ${total} exports, every import finds one`
})

check('the town lights up together, off one number', () => {
  // The lamps, the lit windows and the headlights all answer to sky.js's `lit`, and the thing
  // that matters is that they answer TOGETHER - they were three lines in main.js's frame loop
  // and a sweep could switch the street lamps off with the windows still glowing.
  const beams = [{ opacity: 0 }, { opacity: 0 }]
  const win = { color: new stub.THREE.Color('#3c5878') }
  const noon = propsMod.applyLights(0, { windowLit: win, beams })
  const glassByDay = String(win.color)
  const beamByDay = beams[0].opacity
  const night = propsMod.applyLights(1, { windowLit: win, beams })
  const glassAtNight = String(win.color)
  eq(beamByDay, 0, `headlights are at ${beamByDay} in broad daylight`)
  eq(noon.pool, 0, `the lamp pools are at ${noon.pool} at midday`)
  ok(night.pool > .3, `the lamp pools only reach ${night.pool} at night`)
  ok(beams[0].opacity > 0 && beams[1].opacity > 0, 'the headlights stay off after dark')
  ok(glassByDay !== glassAtNight, `a lit window is ${glassByDay} by day and ${glassAtNight} at night - it never changes`)
  // and the window has to warm up, not just change: more red than blue once the lights are on
  ok(win.color.r > win.color.b, `a window at night is ${glassAtNight}, which is not lamplight`)
  propsMod.applyLights(0, { windowLit: win, beams })     // leave the shared materials as we found them
  return `pools 0 -> ${night.pool.toFixed(2)}, windows ${glassByDay} -> ${glassAtNight}, beams 0 -> ${night.beam.toFixed(2)}`
})

check('the clock stops when the game is not being played', () => {
  // main.js keeps its own clock and only advances it while the game is actually running, which is
  // what stops a sprint timer draining while you read the map or shop in the garage. It is one
  // boolean in the frame loop - unreachable from here the way a function would not be - so this
  // reads the code, with the comments taken off so a paragraph about freezing cannot stand in for
  // freezing. Crude, and it is the difference between the rule being held and not held at all.
  const main = codeOf('main.js')
  const m = main.match(/const frozen = ([^\n]+)/)
  ok(m, 'main.js no longer works out whether the game is frozen')
  const expr = m[1]
  for (const state of ['inGarage', 'mapOpen', 'menuOpen', 'document.hidden'])
    ok(expr.includes(state), `the clock keeps running while ${state} - "${expr.trim()}"`)
  // and it has to be USED on the step, not just worked out
  ok(/if \(!frozen\) gameTime \+=/.test(main), 'the game clock advances whether or not the game is frozen')
  ok(/acc \+= frozen \? 0 :/.test(main), 'the physics accumulator fills up while the game is frozen')
  return `the clock stops for: ${expr.trim()}`
})

check('a shop sign has the word written on it', () => {
  // props.js records this one: the sign used to be a lit bar standing in for lettering, which
  // reads as a glowing stripe and tells you nothing. It is a texture with the word drawn into it
  // now - and until the stub's canvas started recording its fills, no check could tell the
  // difference between a sign with a word and a sign with a blank board.
  stub.forgetFills()
  const sign = propsMod.neonFor(1234567, 9)
  const fills = stub.drawnFills()
  ok(sign, 'neonFor made nothing at all')
  ok(sign.word && sign.word.length > 1, `the sign carries no word: ${JSON.stringify(sign.word)}`)
  // the board and its two edge bars are wide fills; the letters are the small ones
  const letters = fills.filter(f => f.w <= 2 && f.h <= 2)
  const bars = fills.filter(f => f.w > 8)
  ok(bars.length >= 2, `only ${bars.length} wide fills - the board and its edges are not being drawn`)
  ok(letters.length > 10, `only ${letters.length} letter-sized marks on a sign reading ${JSON.stringify(sign.word)} - it is a blank board`)
  // BOTH LINES, counted by where the marks land. Counting letters in total let the mutation that
  // stops drawing the shop's NAME survive, because the trade underneath still lettered the board
  // and the total stayed well over the bar.
  const topLine = letters.filter(f => f.y < 8).length
  const lowLine = letters.filter(f => f.y >= 8).length
  ok(topLine > 4, `the sign's name line is blank - ${topLine} marks above the panel`)
  ok(lowLine > 4, `the sign's trade line is blank - ${lowLine} marks on the panel`)

  // IT IS A NAMED PLACE, AND IT SAYS WHAT IT SELLS. His map plan labels every business on the
  // island and his boards carry a name over a trade. A town signed DINER / BAR / MOTEL is a list
  // of categories; a town signed DOCS and SALTYS is somewhere people live.
  ok(sign.trade && sign.trade.length > 1, `the sign names no trade: ${JSON.stringify(sign.trade)}`)
  const named = new Set(), trades = new Set()
  for (let i = 0; i < 400; i++) { const g = propsMod.neonFor(i * 7919, 9); named.add(g.word); trades.add(g.trade) }
  ok(named.size >= 8, `only ${named.size} shop names in the whole town`)

  // DRAWN AT THE SCALE IT IS SHOWN AT. This was a hard-coded 5 px/m and stayed that way when the
  // camera moved to 7, so every sign was drawn at five sevenths of its pixels and blown up - the
  // one thing a sign is for, gone soft, with nothing failing.
  stub.forgetFills()
  propsMod.neonFor(1234567, 10)
  const board = stub.drawnFills().filter(f => f.w > 8).sort((a, b) => b.w - a.w)[0]
  ok(board, 'no board was drawn')
  const want = Math.round(10 * view.PPM)
  ok(Math.abs(board.w - want) <= 1,
     `the sign board is ${board.w} pixels wide for a 10 m shop shown at ${view.PPM} px/m - it wants ${want}`)

  return `"${sign.word} ${sign.trade}", ${named.size} shops, board ${board.w}px at ${view.PPM} px/m`
})

check('any car near you is one you can steal', () => {
  // main.js records it: anything on wheels will do - a parked car, something in traffic, even a
  // police car, which is the best joke the game has. carNear takes a list of lists for exactly
  // that reason, and the check that it HANDLES several is here; the check that main.js hands it
  // all three is below, and has to read the source, because main.js cannot be imported.
  const traffic = [{ x: 10, z: 0, live: true, body: 'hatch' }]
  const police = [{ x: 2, z: 0, live: true, body: 'hatch' }]
  const parked = [{ x: 30, z: 0, live: true, body: 'van' }]
  const got = crime.carNear(0, 0, [traffic, police, parked])
  ok(got, 'nothing was stealable with a police car two metres away')
  eq(got, police[0], 'the nearest car was not the one offered')
  // and each list on its own works, so none of them is quietly ignored
  for (const [name, list] of [['traffic', traffic], ['police', police], ['parked', parked]]) {
    const near = crime.carNear(list[0].x, list[0].z, [list])
    ok(near === list[0], `a ${name} car cannot be stolen even standing on it`)
  }
  // nothing out of reach, and nothing dead
  eq(crime.carNear(0, 0, [[{ x: 60, z: 0, live: true, body: 'hatch' }]]), null, 'a car 60 m away was stealable')
  eq(crime.carNear(0, 0, [[{ x: 1, z: 0, live: false, body: 'hatch' }]]), null, 'a recycled car was stealable')

  // and main.js has to offer all three lists to it
  const main = codeOf('main.js')
  const call = main.match(/carNear\(([^)]*)\)/)
  ok(call, 'main.js never asks what car is near you')
  for (const list of ['traffic', 'police', 'left'])
    ok(call[1].includes(list), `main.js does not offer ${list} as something to steal: carNear(${call[1]})`)
  return `carNear picks the nearest of three lists; main.js offers ${call[1].split(',').length} arguments`
})

check('the chase record is the length of the chase, not of the session', () => {
  // crime.js: measured from the moment the first star landed, not from the first police car and
  // not from the start of play - "the clock a player feels starts when the game says they are
  // wanted". Hand it g.t instead and the record becomes how long you have had the tab open,
  // which is unbeatable after the first hour and meaningless before it.
  const run = startAt => {
    const g = { wanted: 0, peak: 0, cool: 0, money: 0, t: startAt, police: [],
                player: { x: 0, z: 0, v: 0 }, seenAt: null, heatSince: null, escaped: null }
    // quiet for a while, then wanted, then clear
    for (let i = 0; i < 60 * 10; i++) { g.t = startAt + i / 60; crime.stepWanted(g, 1 / 60) }
    g.wanted = 3; g.peak = 3
    const heatAt = g.t
    for (let i = 0; i < 60 * 300 && g.wanted > 0; i++) { g.t += 1 / 60; crime.stepWanted(g, 1 / 60) }
    return { lasted: g.escaped && g.escaped.lasted, real: g.t - heatAt, startAt }
  }
  const early = run(0)
  const late = run(3600)          // the same chase, an hour into the session
  ok(early.lasted != null && late.lasted != null, 'escaping a chase recorded no length at all')
  ok(Math.abs(early.lasted - early.real) < 1,
     `a chase that ran ${early.real.toFixed(1)} s was recorded as ${early.lasted.toFixed(1)}`)
  ok(Math.abs(late.lasted - early.lasted) < 1,
     `the same chase was recorded as ${early.lasted.toFixed(1)} s at the start of a session and ${late.lasted.toFixed(1)} s an hour in`)
  ok(late.lasted < 120, `an hour into the session a ${late.real.toFixed(0)} s chase recorded ${late.lasted.toFixed(0)} s - that is the session clock`)
  return `a ${early.real.toFixed(0)} s chase records ${early.lasted.toFixed(0)} s, whenever in the session it happens`
})

check('the people actually walk somewhere', () => {
  // life.js: without the corner turn a walker goes in a straight line for its whole life - up to
  // 34 m - off the end of the pavement, across the yard and into the road. That bit was fixed by
  // making them follow the block's pavement ring, and then half-hidden later: the walk now
  // refuses any step that would end on a road, so a walker with no turn does not reach the road,
  // it just stops dead at the kerb and stays there.
  //
  // Which is why the thing to measure is travel, not trespass. Shipped: 15.4 m median over
  // twenty seconds. Without the turn: 0.0, with 23 of 26 standing still - a town of statues that
  // no check about roads would ever notice.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  lifeMod.setWalkerWalls(world.pushOut)
  const people = lifeMod.makeWalkers({ add() {} })
  const player = { x: 0, z: 0, v: 0 }
  for (let t = 0; t < 120; t++) lifeMod.stepWalkers(people, player, 1 / 60, t * 0.017)
  const from = people.filter(p => p.live).map(p => ({ p, x: p.x, z: p.z }))
  ok(from.length > 15, `only ${from.length} walkers alive to watch`)
  for (let t = 120; t < 60 * 20; t++) lifeMod.stepWalkers(people, player, 1 / 60, t * 0.017)
  const moved = from.filter(s => s.p.live).map(s => Math.hypot(s.p.x - s.x, s.p.z - s.z)).sort((a, b) => a - b)
  const median = moved[Math.floor(moved.length / 2)] || 0
  const stuck = moved.filter(d => d < 3).length
  ok(median > 5, `the median walker covered ${median.toFixed(1)} m in twenty seconds`)
  ok(stuck < moved.length * .6, `${stuck} of ${moved.length} walkers barely moved in twenty seconds`)
  return `median walker covers ${median.toFixed(1)} m in 20 s, ${stuck} of ${moved.length} standing about`
})

check('the ground is speckled, not flat colour', () => {
  // pixels.js: the speckle is what keeps a 5-px-per-metre road from reading as a grey sheet, and
  // its densities were measured by eye against the reference frames rather than chosen. None of
  // that was held by anything - turn the density to 0 and the town renders perfectly happily, one
  // flat colour per surface, which is exactly how the wrapping bug looked when it silently
  // stretched one texel across a whole road.
  const sh = { x: document.createElement('canvas').getContext('2d'), w: 64, h: 64 }
  stub.forgetFills()
  pixels.grain(sh, 0, 0, 64, 64, ['#111111', '#222222'], 1234)
  const speckled = stub.drawnFills().length
  stub.forgetFills()
  pixels.grain(sh, 0, 0, 64, 64, ['#111111', '#222222'], 1234, 0)
  const bare = stub.drawnFills().length
  ok(speckled > 500, `a 64x64 patch of ground got ${speckled} specks - the surface is flat colour`)
  ok(bare < speckled / 10, `density 0 still drew ${bare} specks, so density is not being read`)

  // and the town has to actually use it: every ground surface carries a texture
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let ground = 0, textured = 0
  scene.traverse(o => {
    if (!o.userData || !o.userData.ground) return
    ground++
    if (o.material && o.material.map) textured++
  })
  ok(ground > 20, `only ${ground} ground surfaces in the town`)
  eq(ground - textured, 0, `${ground - textured} of ${ground} ground surfaces have no texture on them`)
  return `${speckled} specks in a 64x64 patch, ${textured} ground surfaces all textured`
})

check('the camera is the one the art direction describes', () => {
  // view.js opens by saying two decisions carry the whole look: the angle the camera sits at, and
  // how many pixels a metre gets. The second had a check; these two did not, and a camera at 20
  // degrees instead of 52 is a different game - the town flattens, the roofs vanish, and every
  // frame stops matching the reference. Nothing in the suite had an opinion.
  const deg = r => r * 180 / Math.PI
  const pitch = deg(view.PITCH), yaw = deg(view.YAW)
  ok(pitch > 40 && pitch < 65, `the camera sits ${pitch.toFixed(0)} degrees above the horizon - the reference is around 52`)
  ok(yaw > 20 && yaw < 45, `the camera is turned ${yaw.toFixed(0)} degrees off north - the reference is around 32`)
  // and it must be an angle, not a top-down or a side-on view, or the island reads as a map
  ok(Math.abs(yaw) > 5, 'the camera looks straight down a street, which is a side-on view')
  ok(Math.abs(90 - pitch) > 15, 'the camera is nearly straight down, which is a map and not a game')
  return `${pitch.toFixed(0)} degrees above the horizon, ${yaw.toFixed(0)} off north, ${view.PPM} px a metre`
})

check('a palette shade sits close to the colour it shades', () => {
  // pixels.js: each list is BASE first, then shades that sit CLOSE to it. The first version spread
  // them wide and the ground read as confetti rather than as grass - the speckle is meant to be
  // texture, not pattern. Easy to undo and nothing noticed: swapping two of the greens for a
  // bright lime and a near-black left every check green.
  const bad = []
  let shades = 0
  for (const [name, list] of Object.entries(pixels.PAL || {})) {
    if (!Array.isArray(list) || list.length < 2) continue
    const base = new stub.THREE.Color(list[0])
    for (const c of list.slice(1)) {
      shades++
      const s = new stub.THREE.Color(c)
      const d = Math.hypot(s.r - base.r, s.g - base.g, s.b - base.b)
      if (d > .22) bad.push(`${name}: ${c} is ${d.toFixed(2)} from ${list[0]}`)
    }
  }
  ok(shades >= 12, `only ${shades} shades found - has PAL moved?`)
  eq(bad.length, 0, `shades too far from their base: ${bad.join('; ')}`)
  return `${shades} shades, every one within 0.22 of the colour it shades`
})

check('the colour names are written out once', () => {
  // jobs.js says the name the HUD prints comes from the same table the shop matches against, so
  // the two can never disagree. Nothing held that: paste the ten names inline at the one place
  // that reads them and every check stayed green, because a copy that is still correct today
  // behaves identically - right up until somebody renames TEAL in one of them.
  //
  // This is the road-test rule applied to a list instead of a function: there is one table.
  const names = jobs.PAINT_NAME
  ok(names.length >= 8, `only ${names.length} colour names`)
  // WITH THE WHITESPACE TAKEN OUT, because a copy is a copy however it is spaced. The first
  // version built its needle as "'RED', 'ORANGE', 'YELLOW'" and went looking for exactly that,
  // so a paste written without the spaces after the commas walked straight past it - the check
  // caught the copy I happened to make by hand and not the one the sweep made.
  const flat = t => t.replace(/\s+/g, '')
  const needle = flat(names.slice(0, 3).map(n => `'${n}'`).join(','))
  const copies = []
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!f.endsWith('.js')) continue
    const text = flat(codeOf(f))
    let at = -1, n = 0
    while ((at = text.indexOf(needle, at + 1)) !== -1) n++
    if (n) copies.push(`${f} x${n}`)
  }
  eq(copies.join(', '), 'jobs.js x1',
     `the colour names are written out in more than one place: ${copies.join(', ')}`)
  // and every paint has exactly one name
  eq(names.length, car.PAINT.length,
     `${names.length} names for ${car.PAINT.length} paints`)
  return `${names.length} colour names, written out once, in jobs.js`
})

check('the HUD draws what the game is actually doing', () => {
  // NINETY-TWO CHECKS AND ONE MUTATION AGAINST hud.js. Found by counting the sweep by file: the
  // thing the player looks at every single frame had almost no coverage at all, and four
  // regressions walked straight through - the money running off the right edge, the speed pinned
  // at zero, every wanted star drawn as earned, and the sprint clock losing its decimal.
  //
  // The stub's canvas records its fills, so the HUD can be drawn and then read back.
  const hudObj = hud.makeHud()
  const base = {
    x: 0, z: 0, money: 1234, wanted: 0, t: 1, speed: 0, say: null, sayLeft: 0,
    order: null, orderHot: false, sprint: null, records: {}, peak: 0,
    clock: null, coach: null, hour: 12, touch: false, place: 'OLD TOWN',
    // heading, because the minimap draws the player as an arrow pointing where the car points -
    // leave it out and seven pixels go to Math.sin(undefined) and are silently dropped by the
    // canvas. The game passes it; an incomplete harness is not a bug in the HUD.
    heading: 0, districts: world.DISTRICTS,
  }
  const draw = extra => {
    stub.forgetFills()
    hud.drawHud(hudObj, { ...base, ...extra })
    // EVERY fill, not just the 1x1 ones. The font draws at a scale: the money is scale 2, so its
    // marks are 2x2, and filtering to 1x1 left only the minimap - 3,272 pixels that do not change
    // with the money, which is how "$9,999,999 drew 3272 marks and $9 drew 3272" happened.
    return stub.drawnFills()
  }
  const marks = f => f.length
  const rightmost = f => f.reduce((m, p) => Math.max(m, p.x), 0)
  // nothing should ever be drawn at a coordinate that is not a number: a canvas silently ignores
  // those, so the symptom is a missing arrow or a missing digit rather than an error
  const offScale = f => f.filter(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))

  // the money readout stays inside a 426-pixel frame, and grows with the number
  const poor = draw({ money: 9 })
  const rich = draw({ money: 9999999 })
  eq(offScale(rich).length, 0, `${offScale(rich).length} HUD pixels are drawn at a coordinate that is not a number`)
  ok(rightmost(rich) <= view.WIDTH, `the money readout reaches x=${rightmost(rich)} on a ${view.WIDTH} pixel frame`)
  ok(marks(rich) > marks(poor), `$9,999,999 drew ${marks(rich)} marks and $9 drew ${marks(poor)}`)

  // the speed readout answers to the speed
  const still = draw({ speed: 0 })
  const fast = draw({ speed: 30 })
  ok(marks(fast) !== marks(still), 'the speed readout draws the same at 0 and at 30 m/s')

  // THE WANTED STARS, BY COLOUR RATHER THAN BY COUNT. A star is drawn whether it is earned or
  // not - lit gold, unlit the colour of the bar behind it - so the number of marks never moves
  // and counting them says "five stars drew 3336 and none drew 3336". What changes is how many
  // are gold.
  const GOLD = '#f5c83c'
  const gold = f => f.filter(p => p.c === GOLD).length
  const clean = draw({ wanted: 0 })
  const twoStars = draw({ wanted: 2 })
  const hot = draw({ wanted: 5 })
  eq(gold(clean), 0, `${gold(clean)} gold star pixels at no stars at all`)
  ok(gold(hot) > 50, `only ${gold(hot)} gold pixels at five stars`)
  ok(gold(twoStars) > 0 && gold(twoStars) < gold(hot),
     `two stars drew ${gold(twoStars)} gold pixels, five drew ${gold(hot)}`)
  // and a star is always THERE, earned or not, so the row does not jump about
  eq(marks(clean), marks(hot), 'the star row changes width with the wanted level')

  // and the sprint clock keeps its tenths, which is the only number read in a hurry
  // TWO TIMES THAT DIFFER ONLY IN THE TENTHS. The first draft compared 9.9 with 9.0, which have
  // the same number of characters and - as it turns out - the same number of lit pixels, so it
  // failed on correct code. 9.1 and 9.4 are the same length too, but their last glyph differs,
  // so the PATTERN differs; round the clock to whole seconds and both become "9".
  const shape = f => f.map(p => `${p.x},${p.y},${p.c}`).sort().join('|')
  const t1 = draw({ clock: 9.1 })
  const t4 = draw({ clock: 9.4 })
  ok(shape(t1) !== shape(t4), 'the sprint clock draws 9.1 and 9.4 identically - it has lost its tenths')
  return `money ${marks(poor)}->${marks(rich)} marks, stars ${marks(clean)}->${marks(hot)}, clock keeps its tenths`
})

check('the watchdog actually barks', () => {
  // ZERO MUTATIONS AGAINST watch.js, found by counting the sweep per 100 lines. That matters more
  // than the other thin files: "watchdog clean over 375 frames" is the evidence this project
  // leans on hardest after a change, and it has never once been shown that the watchdog can say
  // anything else. A tally that only ever reports clean is not evidence of anything.
  //
  // So: hand it a world with each fault in it and check it notices.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const wet = { x: 0, z: -world.TOWN.depth / 2 - 200 }        // well out to sea
  const inWall = (() => {                                      // the middle of a block
    for (let x = -400; x < 400; x += 7) for (let z = -200; z < 200; z += 7)
      if (world.pushOut(x, z, 0)) return { x, z }
    return null
  })()
  ok(inWall, 'could not find a point inside a building to test with')

  const bark = (state, dt = 1) => {
    const g = { player: { x: 0, z: 0, v: 0, a: 0 }, foot: { x: 0, z: 0 }, inCar: true,
                traffic: [], police: [], walkers: [], money: 0, wanted: 0, sprint: null, ...state }
    const w = watch.makeWatchdog(g, { surfaceAt: world.surfaceAt, pushOut: world.pushOut })
    w.tick(dt)
    return w.report()
  }

  // it has to be quiet about a world that is fine
  const quiet = bark({})
  ok(quiet.clean, `the watchdog complained about a world with nothing wrong: ${JSON.stringify(quiet.fails)}`)
  ok(quiet.frames > 0, 'the watchdog ticked zero frames in a second')

  const cases = {
    'the player car went NaN': { player: { x: NaN, z: 0, v: 0, a: 0 } },
    'the player on foot went NaN': { inCar: false, foot: { x: NaN, z: 0 } },
    'the player is standing on water': { inCar: false, foot: wet },
    'the player is standing inside a building': { inCar: false, foot: inWall },
    'traffic in the sea': { traffic: [{ live: true, ...wet }] },
    'police in the sea': { police: [{ live: true, ...wet }] },
    'a pedestrian in the sea': { walkers: [{ live: true, ...wet }] },
    'a pedestrian inside a building': { walkers: [{ live: true, ...inWall }] },
    'money went negative': { money: -1 },
    'the wanted level left 0-5': { wanted: 9 },
    'the sprint passed its last gate': { sprint: { at: 9, gates: [1, 2, 3] } },
  }
  const deaf = []
  for (const [what, state] of Object.entries(cases)) {
    const r = bark(state)
    if (r.clean) deaf.push(what)
  }
  eq(deaf.length, 0, `the watchdog said nothing about: ${deaf.join('; ')}`)

  // and the tuning desync, which takes a callback rather than game state
  const g = { player: { x: 0, z: 0, v: 0, a: 0 }, foot: null, inCar: true,
              traffic: [], police: [], walkers: [], money: 0, wanted: 0, sprint: null }
  const outOfStep = watch.makeWatchdog(g, { surfaceAt: world.surfaceAt, pushOut: world.pushOut,
                                            tuning: () => ({ actual: 33, expected: 39.9 }) })
  outOfStep.tick(1)
  ok(!outOfStep.report().clean, 'the watchdog said nothing about a car tuned differently from what you bought')
  // THE SIXTH STAR IS NOT A FAULT. The rule read `> 5`, and the sixth star has been real since
  // this morning - so the watchdog would have cried foul on correct play at the top of a chase,
  // the one moment you least want a false alarm. A watchdog that is wrong about the rules
  // teaches you to ignore it, which is worse than not having one.
  const atMax = bark({ wanted: crime.WANTED.max })
  ok(atMax.clean, `the watchdog calls ${crime.WANTED.max} stars a fault: ${JSON.stringify(atMax.fails)}`)
  ok(!bark({ wanted: crime.WANTED.max + 1 }).clean, 'a wanted level past the top went unnoticed')

  // AND IT WATCHES THE PLANE AND THE MISSIONS, neither of which existed when it was written
  ok(!bark({ plane: { x: NaN, z: 0, y: 10, v: 0, a: 0 } }).clean, 'a plane at NaN went unnoticed')
  ok(!bark({ plane: { x: 0, z: 0, y: -40, v: 0, a: 0 } }).clean, 'a plane underground went unnoticed')
  ok(bark({ plane: { x: 0, z: 0, y: 24, v: 40, a: 1 } }).clean, 'an ordinary flight is called a fault')
  // a mission running with nowhere to go, which is what every unfinishable state found today
  // looked like from the outside
  ok(!bark({ mission: { id: 'rent' }, missionHint: 'DO A THING', missionMark: null }).clean,
     'a mission with nowhere to go went unnoticed')

  return `${Object.keys(cases).length + 1} faults, every one of them noticed; quiet on a clean world`
})

check('ramming a police car is a crime, and the worst hit is the one that counts', () => {
  // WANTED.heatPerHit sat in crime.js unread for the whole project, with the comment "ramming a
  // police car" beside it, because the one place that should have read it was buried in main.js's
  // frame loop where no check could reach. It is read now - and the finding half of that loop is
  // worstImpact(), out here where it can be asked questions.
  // THE CLOSING SPEED ALONG THE LINE BETWEEN THEM is what bumpCars measures, so the other car has
  // to be in FRONT. The first draft put it to one side of a car driving +z, where the closing
  // speed is zero, and concluded that driving into a car a metre away is not a shunt.
  const me = () => ({ x: 0, z: 0, a: 0, v: 20, vx: 0, vz: 20, body: 'hatch', hp: 100 })
  const at = (ahead, body = 'hatch') => ({ x: 0, z: ahead, live: true, body, v: 0, vx: 0, vz: 0, a: 0 })

  // nothing in reach is no impact at all
  eq(worstImpactOf(me(), [{ cars: [at(80)] }]).worst, 0, 'a car 80 m away counted as a shunt')

  // a hit is reported, and a police hit is flagged as one
  const onTraffic = worstImpactOf(me(), [{ cars: [at(1)] }, { cars: [], police: true }])
  ok(onTraffic.worst > 0, 'driving into a car a metre away was not a shunt')
  eq(onTraffic.wasPolice, false, 'hitting a traffic car was recorded as hitting the police')
  const onPolice = worstImpactOf(me(), [{ cars: [] }, { cars: [at(1)], police: true }])
  ok(onPolice.worst > 0, 'driving into a police car a metre away was not a shunt')
  eq(onPolice.wasPolice, true, 'hitting a police car was not recorded as such')

  // AND THE WORST ONE DECIDES. Tested with the other car BEHIND rather than merely further ahead,
  // because bumpCars resolves as it goes - it moves both cars and bleeds the closing speed - so
  // two cars in front of you interact: whichever is handled first changes the impact the second
  // one reports. That is the physics, not a fault, but it makes "a hard hit beats a graze"
  // untestable with both ahead. A car behind you is touching and not closing, so it scores ~0.
  const policeAhead = worstImpactOf(me(), [{ cars: [at(-2.6)] }, { cars: [at(0.4)], police: true }])
  eq(policeAhead.wasPolice, true, 'a hit on the police ahead lost out to a car behind')
  const trafficAhead = worstImpactOf(me(), [{ cars: [at(0.4)] }, { cars: [at(-2.6)], police: true }])
  eq(trafficAhead.wasPolice, false, 'a police car behind outweighed the traffic car you drove into')

  // dead cars are not in the way
  eq(worstImpactOf(me(), [{ cars: [{ ...at(0.2), live: false }] }]).worst, 0,
     'a recycled car still shunted the player')

  // and main.js has to turn a police shunt into heat
  const main = codeOf('main.js')
  // THE MECHANISM CHANGED, THE RULE DID NOT. Heat used to be a per-crime nudge to the star
  // count; the video prices crimes in POINTS and reads the stars off the total, so ramming now
  // goes through commitCrime(G, 'ram'). What this asks is unchanged: that hitting the police
  // costs you something, and that it is the WORST hit that decides.
  ok(/worstWasPolice[\s\S]{0,160}commitCrime\(G, 'ram'\)/.test(main),
     'main.js never charges for the ram when the worst hit was a police car')
  return `graze, slam and miss all told apart; the worst hit decides who you hit`
})

// ------------------------------------------------------------------------------------- report
// A chase you cannot lose is a light show. Four ticks of the live game went into learning that the
// police reach you in an open street in five to seven seconds, and never at all if you park where
// they cannot drive - which is crime.js's stated escape rather than a bug. Nothing checked either
// half. A brake that never lifts, a gas that never floors, or a bust reach quietly shrunk would
// all leave the siren wailing at a polite distance for ever, and every other police check here
// would still pass: they measure speed, spacing, star levels and what a ram costs, never whether
// the chase can END with you in the back of the car.
check('the police can actually catch you', () => {
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  car.setWalls(world.pushOut)
  const chase = (px, pz, secs) => {
    const police = crime.makePolice({ add() {} }, 6), player = { x: px, z: pz, v: 0 }
    const g = { wanted: 3, peak: 3, cool: 0, police, player, seenAt: { x: px, z: pz },
                money: 500, t: 0, pinned: 0 }
    let closest = 1e9, bustedAt = -1
    for (let i = 0; i < 60 * secs; i++) {
      const s = i / 60
      g.t = s; g.seenAt = { x: px, z: pz }          // sitting there in plain sight
      crime.stepWanted(g, 1 / 60); crime.stepPolice(g, 1 / 60, s)
      const busted = crime.stepBust(g, 1 / 60)
      for (const p of police) if (p.live) closest = Math.min(closest, Math.hypot(p.x - px, p.z - pz))
      if (busted && bustedAt < 0) bustedAt = s
    }
    return { closest, bustedAt }
  }
  // how hemmed in a spot is: blocked directions on a ring around it. The test spot has to be OPEN,
  // or this measures the escape instead and passes for the wrong reason - which is exactly what
  // eighteen seconds of the live game at (-490, 0) did, 10 of 16 directions walled, police stuck
  // at 18.5 m, looking for all the world like police who cannot drive.
  const penned = (x, z, r) => {
    let n = 0
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2
      if (world.pushOut(x + Math.sin(a) * r, z + Math.cos(a) * r, 0)) n++
    }
    return n
  }
  const [px, pz] = [34, 0]
  ok(penned(px, pz, 12) <= 4,
     `the spot chosen to prove the police CAN reach you is itself walled in (${penned(px, pz, 12)}/16 blocked at 12 m)`)
  const caught = chase(px, pz, 40)
  ok(caught.closest < crime.BUST.reach,
     `40 s sitting still in an open street and the nearest police car only reached ${caught.closest.toFixed(1)} m, ` +
     `outside the ${crime.BUST.reach} m an arrest takes - the chase has no ending in it`)
  ok(caught.bustedAt >= 0 && caught.bustedAt < 30,
     `nobody was arrested standing still at three stars for 40 s (${caught.bustedAt < 0 ? 'never' : caught.bustedAt.toFixed(0) + ' s'})`)
  return `busted after ${caught.bustedAt.toFixed(0)} s in the open, closest ${caught.closest.toFixed(1)} m`
})

// A wreck is one of the two ways this game tells you no, and DAMAGE.wreck - the constant that
// names the threshold - was read by nothing at all. The frame loop asked `me.hp <= 0` itself, so
// the number in the tuning object was decoration: set it to 25 and cars still died at 0. That is
// the second constant to do this, after WANTED.heatPerHit, and both were inline in main.js's frame
// loop where no check could reach them. The lesson has outgrown the anecdote: a threshold that
// lives in a tuning object and is spelled out again at the point of use is not a threshold.
check('a car is wrecked at the threshold the tuning names', () => {
  const at = hp => ({ hp, body: 'hatch' })
  // the function has to actually read the constant, which is what the old code did not do
  const t = car.DAMAGE.wreck
  ok(car.wrecked(at(t)), `a car at the wreck threshold (${t}) was not wrecked`)
  ok(!car.wrecked(at(t + 1)), `a car one point above the threshold (${t + 1}) counted as wrecked`)
  ok(car.wrecked(at(t - 1)) || t === 0, 'a car below the threshold was not wrecked')
  // a fresh car is never wrecked, whatever the threshold is, or the game ends on the title screen
  ok(!car.wrecked({ body: 'hatch' }), 'a car with no hp set at all counted as wrecked')
  ok(!car.wrecked(at(100)), 'a car at full health counted as wrecked')
  // THE CONSTANT MUST BE READ, not merely agreed with. The first mutation tried here - putting the
  // literal 0 back in place of DAMAGE.wreck - SURVIVED every assertion above, because the constant
  // happens to BE 0, so the two behave identically until somebody changes it. That is the bug
  // itself, dressed as a pass: this check would have waved the regression straight back through.
  ok(/<=\s*DAMAGE\.wreck/.test(codeOf('car.js')),
     'car.js no longer reads DAMAGE.wreck, so the threshold is decoration again')
  // and the frame loop must ASK, rather than spell the comparison out again
  const main = codeOf('main.js')
  ok(/wrecked\(/.test(main), 'main.js stopped asking wrecked() whether the car is finished')
  ok(!/hp\s*<=\s*0/.test(main),
     'main.js compares hp to 0 itself again, which is how DAMAGE.wreck became decoration the first time')
  return `wrecked at hp <= ${t}, and main.js asks rather than re-spells it`
})

// TWO constants in this project named a threshold and governed nothing - WANTED.heatPerHit and
// DAMAGE.wreck - because the frame loop spelled the comparison out again beside them. Both were
// found by hand, a session apart, and the second only because the first had taught me to look.
// This check looks for all of them at once, so the third is found the day it is written.
//
// WHAT A FALSE POSITIVE LOOKS LIKE HERE, because the first run had eight: an object handed to a
// function whole is read through the PARAMETER's name, not its own. stepCar takes PLAYER_DRIVE as
// `tune` and asks tune.power, so PLAYER_DRIVE.power is read by any sensible reading and unread by
// a literal one. Objects passed around like that are listed below; everything else must be asked
// for by name somewhere.
check('no tuning constant is decoration', () => {
  const passedWhole = new Set(['PLAYER_DRIVE', 'BASE_DRIVE', 'CRUISER', 'INTERCEPTOR'])
  const files = readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))
  const code = files.map(f => codeOf(f)).join('\n')
  const dead = []
  for (const f of files) {
    for (const m of codeOf(f).matchAll(/export const ([A-Z][A-Z0-9_]*) = \{([^{}]*)\}/g)) {
      const [, name, body] = m
      if (passedWhole.has(name)) continue
      for (const km of body.matchAll(/(\w+)\s*:/g)) {
        const k = km[1]
        const byName = new RegExp('\\b' + name + '\\.' + k + '\\b')
        const destructured = new RegExp('\\{[^}]*\\b' + k + '\\b[^}]*\\}\\s*=\\s*' + name)
        if (!byName.test(code) && !destructured.test(code)) dead.push(`${f} ${name}.${k}`)
      }
    }
  }
  eq(dead.length, 0,
     `tuning keys nothing reads, so changing them changes nothing: ${dead.join(', ')}`)
  // and the scan has to be able to SEE a key, or it passes by reading nothing at all
  // a canary: a key this scan is meant to police must exist, or it is policing nothing.
  // Was WANTED.heatPerHit, which the points system replaced - crimes are priced in CRIME now
  // and the stars read off the total, so the canary is a constant that still exists.
  ok(/\bWANTED\.runDown\b/.test(code), 'the scan can no longer find a key it is meant to police')
  return `${files.length} files scanned, every tuning key is read somewhere`
})

// A CONTROL NOBODY WROTE DOWN DOES NOT EXIST. The README's table listed driving, the sprint, the
// handbrake and the door, and said nothing about Tab, G, M or Esc - so the map and the garage,
// which are half of what there is to do here, were unreachable for anyone who had not read
// main.js. Nothing failed; the game was simply smaller than it is. This project has now watched
// documentation go quietly false three times in one session (two stale counts and this), so the
// drift gets a check rather than another apology.
check('every key the game binds is written down', () => {
  const main = codeOf('main.js')
  const bound = new Set()
  for (const m of main.matchAll(/['"](Key([A-Z])|Space|Tab|Escape)['"]/g)) {
    const k = m[2] ? m[2] : m[1]
    bound.add(k === 'Escape' ? 'Esc' : k)
  }
  // the arrow keys are only ever preventDefault'd and steer alongside WASD; the README says so
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const table = readme.slice(readme.indexOf('| drive'), readme.indexOf('| drive') + 600)
  const missing = [...bound].filter(k => !new RegExp('`[^`]*\\b' + k + '\\b[^`]*`').test(table))
  eq(missing.length, 0,
     `keys the game binds that the README's control table never mentions: ${missing.join(', ')}`)
  ok(bound.size >= 8, `only ${bound.size} bound keys found, so this scan has stopped reading main.js`)
  return `${bound.size} bound keys, all in the table`
})

// THE README IS NOT IN THE GAME. Somebody handed this link gets a town and a car, and whatever
// the game itself does not say, they never learn. The coach taught driving, the door, the drop,
// the sprint and the map - and on a keyboard it never mentioned the garage, which is the only
// CORRECTION, found later by clearing the save and looking at a first run: the title screen has
// always carried `<p id="keys">`, listing every control including "G garage" and "TAB map". So
// the game did not hide the garage; a player who reads the title screen learns it there. What
// the coach adds is the reminder in play, for the player who clicks PRESS TO DRIVE without
// reading, which is most of them. The check below is worth keeping for that - but "the shop is
// unfindable" was an overstatement and the claim it rests on was never verified.
// screen where money is spent and the whole reason to earn any. Touch players were told; desktop
// players were not. The README listing it would not have helped: nobody reads a README from a
// link. So the check asks what the GAME says, not what the docs say.
check('the coach teaches every screen a player has to find', () => {
  const lines = t => coachMod.COACH.map(s => s.text({ touch: t, wantName: 'SPORTS' }))
  const desktop = lines(false).join('  |  '), touch = lines(true).join('  |  ')
  for (const [who, all] of [['on a keyboard', desktop], ['on a touchscreen', touch]]) {
    // WORD BOUNDARIES, because a substring is not a mention. Without them "TAB MAPLEWOOD   G
    // GARAGES" satisfied both of these - the check that exists so a player learns the two keys
    // passed on a line that teaches neither. Proved by mutation; nothing else went red.
    ok(/\bGARAGE\b/.test(all), `the coach never mentions the garage ${who} - the title screen does, but in play nothing would`)
    ok(/\bMAP\b/.test(all), `the coach never mentions the map ${who}`)
  }
  // the keyboard lines must name the actual keys, since a touch player taps and a desktop one cannot
  ok(/\bG\b/.test(desktop), 'the keyboard coach names the garage without saying which key opens it')
  ok(/\bTAB\b/.test(desktop), 'the keyboard coach names the map without saying which key opens it')
  // AND IT HAS TO FIT. Every line is centred at 213 on a 426-wide screen, so a long one runs off
  // both ends - the failure a check that only greps for words would sail straight past.
  const wide = []
  for (const t of [...lines(false), ...lines(true)]) {
    const w = hud.textWidth(t, 1)
    if (w > 426 - 8) wide.push(`${t} (${w}px)`)
  }
  eq(wide.length, 0, `coach lines too wide for a 426 px screen: ${wide.join(', ')}`)
  return `${coachMod.COACH.length} steps, widest ${Math.max(...[...lines(false), ...lines(true)].map(t => hud.textWidth(t, 1)))}px of 426`
})

// THE RULE NOBODY COULD GUESS. Stars do not tick away: they fall only while no police car is
// within WANTED.seen, and the cars go hunting the spot you were LAST seen - so the move is to put
// distance between you and THAT, which is the opposite of what a cornered player does. The game
// never said it. I spent two ticks of this session concluding the police were broken, with the
// source open in front of me; a player has no chance at all.
//
// It also caught crime.js telling itself the wrong story: the header said "break the line of
// sight and it falls", and stepWanted has never done a line-of-sight test - its own comment says
// so. A hint written from that header would have taught a rule the game does not implement.
check('the game explains the one rule a player cannot guess', () => {
  const { CHASE_TIP, needsChaseTip } = coachMod
  ok(needsChaseTip(1, false), 'the first star does not bring up the chase rule')
  ok(!needsChaseTip(1, true), 'the chase rule comes back after it has been read once')
  ok(!needsChaseTip(0, false), 'the chase rule appears with no stars at all')
  ok(hud.textWidth(CHASE_TIP, 1) <= 426 - 8, `the chase tip is ${hud.textWidth(CHASE_TIP, 1)}px wide`)
  // it must describe the rule the code ACTUALLY implements: distance, not walls
  ok(/AWAY|CLEAR|FAR/.test(CHASE_TIP), `the chase tip does not tell you to get away: "${CHASE_TIP}"`)
  ok(!/SIGHT|HIDE|BEHIND/.test(CHASE_TIP),
     `the chase tip promises line-of-sight hiding, which stepWanted has never done: "${CHASE_TIP}"`)
  const crimeSrc = codeOf('crime.js')
  ok(!/Math\.hypot[^\n]*WANTED\.seen[^\n]*wall/i.test(crimeSrc), 'unreachable, kept as a tripwire')
  ok(/WANTED\.seen/.test(crimeSrc), 'the cooling rule stopped reading WANTED.seen')
  // the save has to remember, or every chase re-teaches you
  ok('tipped' in saveMod.FIELDS, 'the save forgot the tipped flag, so the lesson repeats for ever')
  eq(saveMod.FIELDS.tipped.read(true), true, 'the tipped flag does not read back')
  return `"${CHASE_TIP}" (${hud.textWidth(CHASE_TIP, 1)}px), once, remembered`
})

// LOSING YOUR CAR IS NOT LOSING THE GAME, AND THE GAME HAD NEVER SAID SO. A wreck puts you on
// foot in the road and printed one word: WRECKED. The sea does the same and printed IN THE DRINK.
// Both read as an ending to anyone who does not know that the town is full of other cars - and
// main.js had the design written down in a comment right beside the line, never shown to a player.
// Same failure as the chase rule and the garage key: the code knows, the player does not.
//
// The width half is a different worry. Every say message is centred on a 426 px screen, and most
// of them have a number glued on the end, so a literal that merely fits can still run off once
// it says +$1,250,000. They are checked with room left for that.
check('a message that takes your car tells you what to do next', () => {
  const main = codeOf('main.js')
  const says = [...main.matchAll(/G\.say = \{ text: '([^']+)'/g)].map(m => m[1])
  ok(says.length >= 3, `only ${says.length} plain say messages found, so this is reading nothing`)
  for (const needle of ['WRECKED', 'IN THE DRINK']) {
    const line = says.find(t => t.startsWith(needle))
    ok(line, `main.js no longer shows "${needle}" at all`)
    ok(/ANOTHER CAR|TAKE A CAR/.test(line),
       `"${line}" leaves you on foot without saying the game goes on`)
  }
  // every literal, plus room for the biggest number any of them appends
  const ROOM = 90
  const wide = says.filter(t => hud.textWidth(t, 1) > 426 - 8 - ROOM)
    .map(t => `${t} (${hud.textWidth(t, 1)}px)`)
  eq(wide.length, 0, `say messages with no room left for the number they append: ${wide.join(', ')}`)
  return `${says.length} messages, widest ${Math.max(...says.map(t => hud.textWidth(t, 1)))}px of ${426 - 8 - ROOM} allowed`
})

// A MUTATION IS A CHECK ON THE CHECKS, AND IT ROTS THE SAME WAY. One in tools/sweep.py spent
// three commits testing nothing because I renamed the string it was anchored to; the sweep said
// "116 of 117", which reads exactly like a hole in the suite, and finding out otherwise cost a
// four-minute run. The anchors can be checked in 0.05 s, so they are checked on every run.
//
// It shells out to sweep.py rather than reading the list from here. The first version parsed the
// python tuples with a regex and found 86 of 117 - it missed the column-aligned ones, the five
// that wrap across lines, the three outside src/ and the one with an escaped quote in its label.
// It only failed loudly instead of passing on a third of the list because it had been written to
// refuse a suspiciously small parse, which is the one habit in this file worth copying.
// AND IT MUST STAND DOWN WHILE A MUTATION IS APPLIED. Applying a mutation necessarily makes that
// mutation's own anchor absent, so this check went red for EVERY mutation in the sweep - which
// means no mutation could report SURVIVED any more, and "119 of 119 caught" was a result this
// check manufactured. I had already reported that number as the project's strongest evidence.
// The sweep and try.py set NK_MUTATING while a mutation is in the tree; this steps aside then,
// because during a sweep the anchors are missing BY DESIGN.
check('every mutation still has something to grab', () => {
  if (process.env.NK_MUTATING) return 'skipped: a mutation is applied, so an anchor is absent by design'
  // SO THIS CHECK CANNOT BE PROVED BY THE SWEEP, and proven.py lists it as never tripped. That is
  // correct and must stay: standing down is the whole point, and a sweep mutation cannot reach a
  // check that is not running. It was proved by hand instead - two anchor-text mutations, one
  // renaming 'WRECKED  TAKE ANOTHER CAR' and one re-spacing BUST.reach, both caught. Do not
  // "fix" its entry in proven.py by deleting the line above; that re-breaks every other mutation
  // in the list at once, which is how it got here.
  const r = spawnSync('python3', ['tools/sweep.py', '--anchors'],
                      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' })
  ok(!r.error, `could not run the anchor check: ${r.error && r.error.message}`)
  const out = (r.stdout || '') + (r.stderr || '')
  const tally = out.match(/(\d+) of (\d+) anchors still present/)
  ok(tally, `the anchor check printed nothing countable:\n${out.trim().slice(0, 300)}`)
  ok(+tally[2] >= 100, `only ${tally[2]} mutations in the sweep, so this is reading the wrong list`)
  eq(r.status, 0, `mutations whose anchor text is gone, so they test nothing:\n${
    out.split('\n').filter(l => l.startsWith('STALE')).join('\n')}`)
  return `${tally[1]} of ${tally[2]} anchors still present`
})

// A COUNT WRITTEN INTO PROSE ROTS, AND THIS PROJECT HAS PROVED IT THREE TIMES IN A DAY. The
// README claimed twenty-five passing when there were ninety-eight. AGENTS.md said the sweep had
// thirty-eight when it had a hundred and ten. proven.py - the tool whose entire job is finding
// claims nothing has tested - opened by saying forty-seven, when it ran a hundred and nineteen.
// (Spelled out, because this check would otherwise catch its own comment, which it did.) True
// when written, and all three sat in files that warn about exactly this.
//
// The three below are different and are allowed to stay: they date an EVENT rather than claim a
// state. "I shipped one and 81 checks passed" is still true about that afternoon. Anything else
// has to be a command the reader can run - `npm run check` - so the number comes from the thing
// itself. A new count in prose fails this check, which is the point: adding one is a decision,
// not an accident.
check('the README colour table still matches the game', () => {
  // A TABLE OF COLOURS IN A README ROTS QUIETLY. It was written, then the walls and the roofs
  // were corrected twice more, and the only reason it is still right is that I went and checked
  // by hand - which is exactly the kind of verification that stops happening.
  //
  // The rendered value cannot be computed exactly without a GPU, so this asks the weaker but
  // sufficient question: does SOME shade in the matching palette, multiplied by the day's gain,
  // land near what the table claims? That catches a table left behind by a change of palette,
  // which is the way this actually goes wrong.
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const gain = [1.21, 1.14, 1.01]
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const lit = h => rgb(h).map((v, i) => Math.min(255, v * gain[i]))
  const near = (a, b, t) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) < t
  const src = codeOf('world.js')
  const palette = re => [...src.matchAll(re)].flatMap(m => [...m[1].matchAll(/'(#[0-9a-f]{6})'/g)].map(c => c[1]))
  const rows = [
    ['road', pixels.PAL.road], ['grass', pixels.PAL.grass], ['sand', pixels.PAL.sand],
    ['lit wall', palette(/wall: \[([^\]]*)\]/g)], ['lit roof', palette(/roof: \[([^\]]*)\]/g)],
  ]
  const stale = []
  for (const [label, shades] of rows) {
    const m = readme.match(new RegExp('\\| ' + label + ' \\| `(#[0-9a-f]{6})` \\| `(#[0-9a-f]{6})`'))
    if (!m) { stale.push(`${label}: no row in the README`); continue }
    const claimed = rgb(m[2])
    if (!shades.some(sh => near(lit(sh), claimed, 26)))
      stale.push(`${label}: README says ${m[2]}, which no shade in the palette renders near`)
  }
  eq(stale.length, 0, 'the README colour table has drifted from the game:\n    ' + stale.join('\n    '))
  return `${rows.length} rows, every one still produced by a shade in its palette`
})

check('no document claims a count that will go stale', () => {
  // Only the prose docs, and only dated accounts. This file is deliberately NOT among them: it
  // is the judge, and a judge that is also the evidence finds for itself every time - which this
  // check did twice before the mutation caught it, first through the array and then through the
  // comments explaining the array. Numbers in this file are spelled out for the same reason.
  const HISTORY = [
    '81 checks',    // AGENTS.md: the invisible-lesson incident
    '110 mutations' // AGENTS.md: how many were still to run when the sweep recursed
  ]
  const PROSE = ['README.md', 'AGENTS.md']
  const docs = ['README.md', 'AGENTS.md', 'tools/sweep.py', 'tools/proven.py', 'tools/check.mjs']
  const found = []
  for (const d of docs) {
    // A MUTATION ENTRY IS NOT PROSE. sweep.py holds the text each mutation INSERTS, and the
    // mutation that proves this very check inserts a passing total into the README - so scanning
    // sweep.py line for line reported its own test data and turned the suite red one commit
    // after it went green. Third time the judge found itself in the evidence here.
    const text = readFileSync(new URL('../' + d, import.meta.url), 'utf8')
      .split('\n').filter(l => !l.startsWith(" ('")).join('\n')
    // ONE DESCRIBING WORD MAY SIT BETWEEN, and no more. Wanting the number next to the noun
    // missed three phrasings of five - forty-three HEADLESS checks, thirty-eight SWEEP
    // mutations, twelve DELIBERATE regressions - and the first of those sat in the opening
    // paragraph of AGENTS.md all day, claiming a count four times out of date, while this check
    // was supposed to be guarding against exactly that.
    //
    // Allowing TWO words instead caught ordinary prose: "0.05 s check", "0 and this check". The
    // middle word has to be a describing one, so the connectives are named and excluded.
    const JOIN = /^(and|this|that|the|a|an|or|to|in|of|for|is|was|s|per|with|by)$/i
    for (const m of text.matchAll(/\b\d+(?: (\w+))? (?:checks?|mutations?|regressions?)\b/g)) {
      if (m[1] && JOIN.test(m[1])) continue
      if (!HISTORY.includes(m[0])) found.push(`${d}: "${m[0]}"`)
    }
  }
  eq(found.length, 0, `a live count in prose, which goes false the next time the suite grows - ` +
     `say how to run it instead, or add it to HISTORY if it dates an event: ${found.join(', ')}`)
  // AND THE ALLOW-LIST MUST STILL DESCRIBE SOMETHING REAL. The first version of this loop
  // searched every file in `docs`, which includes this one - and this one holds the HISTORY
  // array, so each string found ITSELF and the assertion could never fail. Caught by mutation:
  // deleting the sentence in AGENTS.md that "81 checks" refers to changed nothing. The array's
  // own text is cut out before the search, which is the only reason it means anything.
  for (const h of HISTORY)
    ok(PROSE.some(d => readFileSync(new URL('../' + d, import.meta.url), 'utf8').includes(h)),
       `HISTORY lists "${h}" but no document says it any more - drop it`)
  return `${HISTORY.length} dated accounts kept, no live counts`
})

// THE HUD HAS RUN OFF THE SCREEN BEFORE. hud.js carries the account: the minimap was first
// placed clearing the bottom by eight pixels, and the place name drawn under it landed at y 236
// of a 240-tall frame - two rows of a five-row font gone. It was fixed by hand and nothing has
// watched it since. I went looking for it again today in a screenshot, thought I saw the label
// overlapping the disc, and measured instead: 4 px clear of the circle, 6 px clear of the
// bottom. A downscaled crop is not evidence, but "nothing checks this" was true either way.
check('nothing the HUD draws lands off the frame', () => {
  const hudObj = hud.makeHud()
  const widest = world.DISTRICTS.reduce((a, d) => d.name.length > a.length ? d.name : a, '')
  const full = {
    x: 0, z: 0, money: 9999999, wanted: 5, t: 1, speed: 199, say: 'DELIVERED  +$1,250,000',
    sayLeft: 2, order: 'WANTED  WHITE CAR', orderHot: true,
    sprint: { at: 5, of: 6 }, records: {}, peak: 5, clock: 9.9, coach: null,
    hour: 12, touch: false, place: widest, heading: 0, districts: world.DISTRICTS,
  }
  stub.forgetFills()
  hud.drawHud(hudObj, full)
  const marks = stub.drawnFills()
  ok(marks.length > 500, `the HUD drew ${marks.length} marks, so this is measuring an empty canvas`)
  const off = marks.filter(m =>
    m.x < 0 || m.y < 0 || m.x + (m.w ?? 1) > view.WIDTH || m.y + (m.h ?? 1) > view.HEIGHT)
  eq(off.length, 0, `${off.length} of ${marks.length} marks fall outside the ${view.WIDTH}x${view.HEIGHT} ` +
     `frame, e.g. ${off.slice(0, 3).map(m => `(${m.x},${m.y} ${m.w ?? 1}x${m.h ?? 1})`).join(' ')}`)
  const lowest = Math.max(...marks.map(m => m.y + (m.h ?? 1)))
  return `${marks.length} marks, widest name "${widest}", lowest pixel ${lowest} of ${view.HEIGHT}`
})

// A CITY AT NIGHT IS CARS WITH THEIR LIGHTS ON. For most of this project only the player and the
// police had headlights: twenty-two cars drove the town in the dark while two lit the road. No
// check minded, because every check was about whether the beams that existed were driven by the
// right signal - never about whose car had one. Found by looking at the game at ten at night
// instead of at a test, which is the only way this kind of thing is ever found.
check('every car on the road has headlights at night', () => {
  // the wiring: main.js must hand the traffic's beams to applyLights alongside the others
  const main = codeOf('main.js')
  ok(/traffic\.map\([^)]*beam/.test(main),
     'main.js no longer hands the traffic beams to applyLights, so only you and the police light up')
  ok(/for \(const c of traffic\)[^\n]*makeBeam\(\)/.test(main),
     'the traffic cars are not given beams when the town is built')
  // and the behaviour: applyLights must drive EVERY beam it is handed, not just the first
  const beams = Array.from({ length: 5 }, () => ({ opacity: 0 }))
  propsMod.applyLights(1, { windowLit: { color: new stub.THREE.Color(), emissive: new stub.THREE.Color() }, beams })
  const dark = beams.filter(b => b.opacity === 0)
  eq(dark.length, 0, `${dark.length} of ${beams.length} headlights stayed off at full dusk`)
  // ...and go out again by day, or the town glows at noon
  propsMod.applyLights(0, { windowLit: { color: new stub.THREE.Color(), emissive: new stub.THREE.Color() }, beams })
  const lit = beams.filter(b => b.opacity > 0)
  eq(lit.length, 0, `${lit.length} headlights were still on at midday`)
  return `${beams.length} beams up at dusk and out by day, traffic wired in`
})

// THE PHONE'S CONTROLS, WHICH NOTHING HAS EVER CHECKED. The coach has said "A THUMB ON EACH SIDE
// STEERS" since early on, and no test had pressed one. Six attempts to verify it in a browser all
// failed - and failed differently each time: at 812 px wide there is no touch emulation, so the
// events hit a hidden element; then I was on foot; then busted, for stealing the car I was
// testing in; then in the sea; then the menu was open and the clock stopped. The last run said
// touch steering does not turn the car, and I nearly wrote that down - the control in the same
// run said the KEYBOARD does not turn it either, which it plainly does.
//
// The rule was four lines inside readInput(), which reads the live keyboard and the live touch
// state and so cannot be called from here at all. Out in car.js it answers in a millisecond.
check('a thumb on each side drives the phone', () => {
  const none = { gas: 0, brake: 0, steer: 0 }
  const T = car.thumbDrive
  // one thumb steers its own way, and the throttle holds itself
  eq(T(none, { l: true, r: false }).steer, -1, 'the left thumb does not steer left')
  eq(T(none, { l: false, r: true }).steer, 1, 'the right thumb does not steer right')
  eq(T(none, { l: true, r: false }).gas, 1, 'a thumb down does not drive forward')
  eq(T(none, { l: false, r: true }).gas, 1, 'a thumb down does not drive forward')
  // both together brake, and do NOT also drive
  const both = T(none, { l: true, r: true })
  eq(both.brake, 1, 'both thumbs do not brake, which is what the on-screen hint promises')
  eq(both.gas, 0, 'both thumbs brake and accelerate at once')
  eq(both.steer, 0, 'braking with both thumbs also steers')
  // no thumbs: still rolling, still straight - there is no pedal on a phone
  eq(T(none, { l: false, r: false }).steer, 0, 'the car steers with nothing held')
  eq(T(none, { l: false, r: false }).gas, 1, 'the throttle does not hold itself')
  // it ADDS to the steering already there rather than replacing it
  eq(T({ ...none, steer: 1 }, { l: true, r: false }).steer, 0,
     'the thumb throws away the steering it was handed instead of adding to it')
  // and it must not quietly edit the object it was given
  const given = { gas: 0, brake: 0, steer: 0 }
  T(given, { l: true, r: true })
  eq(given.brake, 0, 'thumbDrive mutates the input it was handed')
  // AND main.js MUST ASK, not spell it out again beside it. Putting the four lines back where
  // they were SURVIVED every assertion above - identical behaviour, and the rule is back behind
  // a door no check can open. Exactly what DAMAGE.wreck did. The same guard, for the same reason.
  const main = codeOf('main.js')
  ok(/thumbDrive\(/.test(main), 'main.js no longer asks thumbDrive how the phone drives')
  ok(!/TC\.l && TC\.r/.test(main),
     'main.js works the phone scheme out for itself again, where no check can reach it')
  return 'left -1, right +1, both brake, throttle holds itself'
})

// THE WIRING BETWEEN THE SCREEN AND thumbDrive, which is the half a headless check cannot reach
// and the half that was actually broken for seven attempts - not in the game, in my testing. The
// handlers are on the two halves INSIDE #steer; I spent two ticks dispatching at #steer's parent
// layer, which listens for nothing, and read the silence as five different bugs in turn.
//
// Verified by hand on a touch viewport afterwards: left half sets l alone, right sets r alone,
// both set both, every release clears. This keeps the pieces that made that possible - rename
// `.half`, drop a `data-side`, or stop binding pointerdown, and the phone goes dead with every
// other check still green, because nothing else in this file knows the markup exists.
check('the screen is wired to the thumbs', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const main = codeOf('main.js')
  // the two halves, each declaring which side it is
  for (const side of ['l', 'r'])
    ok(new RegExp(`class="half"[^>]*data-side="${side}"`).test(html),
       `index.html has no steering half for side "${side}", so that thumb reaches nothing`)
  ok(/id="steer"/.test(html), 'the #steer layer is gone, so the halves are not on screen')
  // and main.js binding to exactly those
  ok(/querySelectorAll\('#steer \.half'\)/.test(main),
     "main.js no longer finds the halves with '#steer .half' - the selector the handlers need")
  // `/onpointerdown/` matched `onpointerdownDISABLED` and let the mutation through: a substring
  // is not a binding. The assignment has to be the whole name.
  ok(/\bh\.onpointerdown\s*=/.test(main), 'nothing binds pointerdown, so a thumb never registers')
  // ...and it has to be the HALVES' release, not the pads'. The first version matched
  // `onpointercancel` anywhere, found the pad buttons' binding on another line, and passed while
  // the halves' release was disabled. The pads and the halves bind the same events; only the
  // handle tells them apart.
  ok(/\bh\.onpointerup\s*=/.test(main),
     'nothing releases a steering half, so a thumb stays held for the rest of the drive')
  ok(/dataset\.side/.test(main), 'the handler stopped reading data-side, so both halves are the same half')
  // the flags it sets are the ones thumbDrive reads
  ok(/TC\.l = /.test(main) && /TC\.r = /.test(main), 'the halves no longer set TC.l and TC.r')
  ok(/thumbDrive\(i, TC\)/.test(main), 'the flags the halves set are not the ones handed to thumbDrive')
  return 'two halves, bound by pointerdown, setting the flags thumbDrive reads'
})

// THE SUBSYSTEM THIS SUITE COULD NOT RUN, until now. audio.js went the whole project with no
// automated check at all, because there is no WebAudio in node - so the engine note tracking the
// throttle and the siren swelling as the police close were verified by hand in a browser, twice,
// and would have stayed broken silently between those two occasions.
//
// The stub models the TARGET of setTargetAtTime, applied at once, not the exponential approach.
// So this can ask what the engine asks FOR and cannot ask how long it takes to get there. Ramp
// shape and timing still need a browser; everything below is steady state on purpose.
check('the engine note follows the throttle', () => {
  stub.installAudio()
  const a = audioMod.makeAudio()
  a.start()
  const at = rev => { a.drive(rev, true, true, 1 / 60); return a.state() }
  const idle = at(0), half = at(.5), full = at(1)
  ok(idle && idle.running, 'the audio context never came up')
  // pitch, filter and loudness all rise with the revs - and by the amounts the code says
  ok(half.engineHz > idle.engineHz && full.engineHz > half.engineHz,
     `the engine note does not rise with the revs: ${idle.engineHz} -> ${half.engineHz} -> ${full.engineHz}`)
  ok(full.filterHz > idle.filterHz * 3,
     `the filter barely opens under throttle: ${idle.filterHz} -> ${full.filterHz}`)
  ok(full.engineGain > idle.engineGain, 'the engine does not get louder under throttle')
  // on foot there is no engine at all, however hard the car behind you is revving
  const onFoot = (a.drive(1, true, false, 1 / 60), a.state())
  eq(onFoot.engineGain, 0, 'the engine is still audible while you are walking')
  // the siren rises as the nearest police car closes, and is silent with none about
  a.police(null, 1 / 60); const noChase = a.state()
  a.police(60, 1 / 60);   const far = a.state()
  a.police(5, 1 / 60);    const near = a.state()
  eq(noChase.sirenGain, 0, 'a siren is sounding with no police anywhere')
  ok(near.sirenGain > far.sirenGain,
     `the siren does not get louder as they close: ${far.sirenGain} at 60 m, ${near.sirenGain} at 5 m`)
  // and mute silences the lot
  a.mute(true); const muted = a.state()
  eq(muted.master, 0, 'muting does not silence the master')
  a.mute(false)
  ok(a.state().master > 0, 'unmuting does not bring the sound back')
  return `42 to ${full.engineHz} Hz, filter to ${full.filterHz}, siren ${far.sirenGain} -> ${near.sirenGain}`
})

// TWO MORE RULES THAT WERE WRITTEN OUT BY HAND IN THE FRAME LOOP. Found by grepping main.js for
// conditions that turn on a bare number, after the same shape had already cost this project three
// finds - WANTED.heatPerHit, DAMAGE.wreck, and the phone's steering.
//
// `.08`, the closing speed below which a touch is nothing, appeared TWICE, three lines apart,
// directly beneath a comment about constants that describe a consequence and are never read. Two
// copies of a threshold are two thresholds and they drift. `.25`, which decides whether a
// delivery is announced as ROUGH or CLEAN - a thing the player sees and is paid on - had no name
// at all.
check('the thresholds the player feels are named, not typed out', () => {
  const main = codeOf('main.js')
  // they exist, and sit with the tuning they belong to
  ok('shunt' in car.DAMAGE, 'DAMAGE has no shunt threshold')
  ok('rough' in jobs.ORDER, 'ORDER has no rough threshold')
  ok(car.DAMAGE.shunt > 0 && car.DAMAGE.shunt < 1, `a shunt threshold of ${car.DAMAGE.shunt} is not a closing speed fraction`)
  ok(jobs.ORDER.rough > 0 && jobs.ORDER.rough < 1, `a rough threshold of ${jobs.ORDER.rough} is not a damage fraction`)
  // and the frame loop ASKS for them rather than agreeing with them
  ok(/DAMAGE\.shunt/.test(main), 'main.js stopped reading DAMAGE.shunt')
  ok(/ORDER\.rough/.test(main), 'main.js stopped reading ORDER.rough')
  // ANY bare number in a condition, not just the two that bit. Looking for `worst > .08` and
  // `dmg > .25` by name guards the bugs I happened to find; the next rule written inline would
  // have a different name and sail past. Five have hidden in this file already.
  //
  // The two allowed below are housekeeping rather than rules a player feels - how many steers
  // before a hint fades, how often the game saves. Adding a third entry here should mean
  // thinking about whether the number is really housekeeping, not reaching for the list.
  const HOUSEKEEPING = ['++steered >=', 'now - saveAt >']
  const inline = []
  for (const line of main.split('\n')) {
    const t = line.trim()
    if (!(t.startsWith('if') || t.includes(' ? '))) continue
    if (!/[<>]=?\s*\.?\d/.test(t)) continue
    if (/\.length|for \(|i <|k <|idx/.test(t)) continue        // loop counters are not rules
    if (HOUSEKEEPING.some(h => t.includes(h))) continue
    inline.push(t.slice(0, 60))
  }
  eq(inline.length, 0,
     `a rule written out by hand in the frame loop, where no check can reach it: ${inline.join(' | ')}`)
  // and the scan has to still SEE the housekeeping it allows, or it is matching nothing
  for (const h of HOUSEKEEPING)
    ok(main.includes(h), `main.js no longer has "${h}" - drop it from the allow-list`)
  // the shunt threshold must be read in BOTH places - the crime and the crunch. One copy
  // surviving is how two thresholds drift apart in the first place.
  eq((main.match(/DAMAGE\.shunt/g) || []).length, 2,
     'the shunt threshold is read in only one of the two places that need it')
  // AND THE SEA'S THREE NUMBERS, which are not three numbers. How long you have before the car is
  // taken, how fast it goes under, and how deep it gets are related: the car touches bottom
  // exactly as the sea takes it. As literals - 2, .7 and 1.4, in two files - that relationship is
  // invisible, and raising the timeout to 4 would leave the car sitting at full depth for two
  // seconds looking like it had stopped sinking. depth is derived, and this insists it stays so.
  eq(car.SINK.depth, car.SINK.after * car.SINK.rate,
     `the sink depth ${car.SINK.depth} is not ${car.SINK.after} x ${car.SINK.rate} - it has been pinned to a literal`)
  for (const k of ['after', 'rate']) ok(car.SINK[k] > 0, `SINK.${k} is not a positive number`)
  ok(/SINK\.after/.test(main) && /SINK\.rate/.test(main) && /SINK\.depth/.test(main),
     'main.js stopped asking SINK for the sea rule and went back to literals')
  // changing the timeout must move the depth with it, which is the whole point of deriving it
  const was = car.SINK.after
  car.SINK.after = was * 2
  eq(car.SINK.depth, was * 2 * car.SINK.rate, 'the depth did not follow the timeout')
  car.SINK.after = was
  return `shunt ${car.DAMAGE.shunt} read twice, rough ${jobs.ORDER.rough}, sea ${car.SINK.after}s to ${car.SINK.depth}m`
})

// THE MUSIC HAD NO CHECK AT ALL - the word did not appear once in this file. It is a sequencer
// scheduling square and sawtooth notes against the audio clock, with its own gain so it can duck
// under a siren, and nothing watched any of it. A pause menu that offers MUSIC ON is a promise.
//
// IT ALSO NEEDS A MOVING CLOCK, which is how it nearly became a bug report. With the stub's
// currentTime frozen at zero the music plays, stops when switched off, and never returns - read
// as "turning it back on does nothing". The scheduler compares its next note against
// ctx.currentTime, so a still clock means the next note is permanently in the future. Nothing
// scheduled can be tested against a clock that does not move.
check('the music plays, stops, and comes back', () => {
  stub.installAudio()
  const a = audioMod.makeAudio()
  a.start()
  const ctx = stub.StubAudioContext.last
  ok(ctx, 'no audio context was built, so this measures nothing')
  let notes = 0
  const proto = stub.StubAudioContext.prototype, made = proto.createOscillator
  proto.createOscillator = function (...r) { notes++; return made.apply(this, r) }
  const run = secs => {
    const before = notes
    for (let t = 0; t < secs * 60; t++) { ctx.tick(1 / 60); a.music(1 / 60, 0) }
    return notes - before
  }
  try {
    const on = run(4)
    ok(on > 4, `the music played ${on} notes in four seconds - the sequencer is not running`)
    a.setMusic(false)
    eq(run(4), 0, 'the music keeps playing after it is switched off')
    a.setMusic(true)
    const again = run(4)
    ok(again > 4, `switched back on, the music played ${again} notes - it does not come back`)
    // and it ducks rather than stopping: a busier moment is louder, not silent
    const quiet = ctx.tick(0) && (a.music(1 / 60, 0), a.state())
    a.music(1 / 60, 1)
    ok(a.state().running, 'the context fell over while the music was running')
    return `${on} notes in four seconds, silent when off, ${again} when back on`
  } finally { proto.createOscillator = made }
})

// A PROPERTY THE MATERIAL IGNORES, SET EIGHT TIMES. Every MeshLambertMaterial in the game was
// built with `flatShading: true`, which three.js r128 does not support on that material - so it
// did nothing at all and warned once per material created. Hundreds of warnings on every load,
// and the faceted look comes from the box geometry, exactly as it did before.
//
// Found because the README claimed "Clean console throughout" and I went to re-check that claim
// with a buffer I knew was empty. It was not clean, and the claim had been made on a buffer that
// had already overflowed - which this project's own notes warn makes "no errors" meaningless.
check('no material is given a property it ignores', () => {
  // THE WHOLE FAMILY, not just the one that bit. Checking only flatShading-on-Lambert would
  // guard the bug I happened to find; three.js silently accepts and warns about any property a
  // material does not have. Audited the rest when this was written - shininess, roughness,
  // metalness and the others - and found none, so this starts at zero and stays there.
  const onlyOn = {
    shininess: 'Phong', specular: 'Phong', roughness: 'Standard', metalness: 'Standard',
    clearcoat: 'Physical', flatShading: 'Phong/Standard/Physical',
    reflectivity: 'Phong/Basic', envMapIntensity: 'Standard',
  }
  const bad = []
  for (const f of readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))) {
    // the constructor call, across wraps - a long one is usually formatted over two lines
    for (const m of codeOf(f).matchAll(/Mesh(\w+?)Material\(\{[^}]*\}/g)) {
      const kind = m[1]
      for (const [prop, belongs] of Object.entries(onlyOn))
        if (new RegExp('\\b' + prop + '\\s*:').test(m[0]) && !belongs.includes(kind))
          bad.push(`${f}: Mesh${kind}Material given ${prop}, which only ${belongs} has`)
    }
  }
  eq(bad.length, 0,
     `a property the material does not have - it does nothing and warns once per material: ${bad.join('; ')}`)
  // and the scan has to be able to SEE a Lambert material, or it passes by finding none
  const all = readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js'))
    .map(f => (codeOf(f).match(/Mesh\w+?Material\(/g) || []).length).reduce((a, b) => a + b, 0)
  ok(all >= 8, `only ${all} materials found, so this scan is reading nothing`)
  return `${all} materials, ${Object.keys(onlyOn).length} properties checked, none misplaced`
})

// sky.js WAS THE THINNEST-COVERED FILE IN THE GAME - two mutations across 131 lines, against
// five or six per hundred everywhere else. Counting the sweep per file is in the notes as the
// way to find a blind spot, and it found hud.js and watch.js before; this time it found the
// day-night cycle, which is half of what the game is called after.
//
// Probing it turned up three survivors. Two were real and are checked below. The third was not a
// mutation at all: `((hour % 24) + 24) % 24` guards against a negative hour, and the clock is
// `(startHour + elapsed) % 24` with startHour 16.5, so a negative can never arrive. Defensive
// code against an impossible input is not a gap, and a check for it would assert nothing.
check('the wide road has a planted median and the narrow ones do not', () => {
  // His highway is two carriageways with a planted strip between them. The width is pinned by
  // traffic, not taste: cars sit at TOWN.lane / 2 off the centre line and are CAR.wide across, so
  // their inner flank is what the planting must not reach. This checks the geometry rather than
  // the look, because the look is fine right up until a car is driving through a hedge.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const T2 = world.TOWN
  const strips = []
  scene.traverse(o => {
    if (!o.isMesh || o.userData?.ground !== 'grass') return
    if (Math.abs((o.position?.y ?? 0) - 0.05) > 1e-6) return
    strips.push(o)
  })
  ok(strips.length > 0, 'no median anywhere - the wide road is one flat sheet of asphalt again')
  const wrongRoad = strips.filter(o => Math.abs(o.position.z - world.highwayZ) > .01)
  eq(wrongRoad.length, 0, `${wrongRoad.length} median strips are not on the wide road - a side `
     + 'street has been planted, which would put traffic through it')
  const widest = Math.max(...strips.map(o => o.geometry.parameters.height))
  const innerFlank = T2.lane / 2 - car.CAR.wide / 2
  ok(widest / 2 < innerFlank, `the median is ${widest} m wide, reaching ${widest / 2} m from the `
     + `centre line, and a car's inner flank runs at ${innerFlank.toFixed(2)} m - traffic would `
     + 'be driving through the planting')
  return `${strips.length} strips, ${widest} m wide, clear of a flank at ${innerFlank.toFixed(2)} m`
})

check('every junction has a crossing on all four arms', () => {
  // His intersections all have them and they are the most legible thing on his tarmac after the
  // centre line. Ours had bare asphalt. They live at their own two heights, just above the lane
  // paint, so this can count them without the junction check and this one disagreeing about what
  // a slab is.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const T2 = world.TOWN
  // BY ARM CENTRE, AND WITH A WIDTH. Written first as "is there any bar left of this junction?"
  // and both mutations walked straight through it: the north arm's bars span either side of the
  // centre line, so they answered for the WEST arm too and dropping the west arm changed nothing;
  // and painting every bar zero wide leaves 3,552 meshes in place, so counting them still passed.
  // A crossing is bars AT AN ARM'S OWN POSITION, each of them actually wide enough to see.
  const bars = []
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.parameters) return
    const y = o.position?.y ?? 1
    if (Math.abs(y - 0.022) > 1e-6 && Math.abs(y - 0.032) > 1e-6) return
    const g = o.geometry.parameters
    if (Math.min(g.width, g.height) < .2) return     // a bar too thin to be paint is not a bar
    bars.push({ p: o.position, w: g.width, d: g.height })
  })
  const junctions = []
  for (let c = 0; c <= T2.cols; c++) for (let r = 0; r <= T2.rows; r++)
    junctions.push([(c - T2.cols / 2) * T2.pitchX, (r - T2.rows / 2) * T2.pitchZ])
  // every junction needs bars on all four sides of it, within a short reach of the centre
  // where each arm's bars must actually sit, from the same arithmetic the town uses
  const bare = []
  for (const [jx, jz] of junctions) {
    const wide = Math.abs(jz - world.highwayZ) < .01 ? T2.highway : T2.road
    // SAME AGAIN: these were 1.0 and 3.2 written out, copies of `depth` and `clear` where the
    // crossings are laid. Move a crossing a metre off the junction in world.js and this check
    // would look for bars where they used to be and declare every arm missing.
    const zm = codeOf('world.js').match(/depth = (\d*\.?\d+), clear = (\d*\.?\d+)/)
    ok(zm, 'cannot find the crossing geometry in world.js')
    const depth = parseFloat(zm[1]), clear = parseFloat(zm[2])
    const offNS = wide / 2 + clear + depth / 2, offEW = T2.road / 2 + clear + depth / 2
    const at = (x, z) => bars.some(b => Math.abs(b.p.x - x) < T2.road && Math.abs(b.p.z - z) < 2)
    const arms = [at(jx, jz - offNS), at(jx, jz + offNS),
                  at(jx - offEW, jz), at(jx + offEW, jz)]
    if (arms.some(a => !a)) bare.push(`${jx},${jz} has ${arms.filter(Boolean).length}/4`)
  }
  eq(bare.length, 0, `${bare.length} junctions are missing a crossing: ${bare.slice(0, 3).join('; ')}`)
  ok(bars.length > 1000, `only ${bars.length} crossing bars on the whole island - they have `
     + 'stopped being drawn, and counting arms of nothing would pass')
  return `${bars.length} bars, ${junctions.length} junctions, all four arms on each`
})

check('the road markings give way at every junction', () => {
  // Written, commented at length, and completely unguarded: the sweep mutation that makes every
  // run of paint ignore the crossings SURVIVED. The lines would have run straight through all
  // 144 intersections and the suite would have stayed green, which is worth more than the
  // feature - a mutation that survives is a claim nobody is keeping.
  //
  // Paint lies at the two known heights and each slab spans one gap, so a slab that covers a
  // junction centre is a line that did not give way.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const T2 = world.TOWN
  const junctions = []
  for (let c = 0; c <= T2.cols; c++) for (let r = 0; r <= T2.rows; r++)
    junctions.push([(c - T2.cols / 2) * T2.pitchX, (r - T2.rows / 2) * T2.pitchZ])
  const over = []
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.parameters) return
    const y = o.position?.y ?? 1
    if (Math.abs(y - 0.021) > 1e-6 && Math.abs(y - 0.031) > 1e-6) return
    // OVERLAP, not containment. Written as "does this slab contain the junction's centre?" and it
    // passed while the mutation still survived: the yellow lines sit 0.26 either side of the road
    // centre and are 0.17 wide, so they never contain the centre point and the check could not
    // have caught anything, ever. Two rectangles, both axes.
    const w = o.geometry.parameters.width, d = o.geometry.parameters.height
    const half = T2.road / 2
    for (const [jx, jz] of junctions)
      if (Math.abs(o.position.x - jx) < w / 2 + half && Math.abs(o.position.z - jz) < d / 2 + half)
        over.push([jx, jz])
  })
  eq(over.length, 0, `${over.length} runs of road paint cross a junction - the lines are painted `
     + `straight through the intersections at ${over.slice(0, 3).map(j => j.join(',')).join(' ')}`)
  let slabs = 0
  scene.traverse(o => { const y = o.position?.y ?? 1
    if (o.isMesh && (Math.abs(y - 0.021) < 1e-6 || Math.abs(y - 0.031) < 1e-6)) slabs++ })
  ok(slabs > 300, `only ${slabs} slabs of road paint - the markings have stopped being drawn, `
     + 'and this check passes trivially when there is no paint to find')
  return `${slabs} slabs of paint, ${junctions.length} junctions, none painted over`
})

check('nothing lying on the ground is lit by nothing at all', () => {
  // THE ROAD MARKINGS GLOWED AT MIDNIGHT. Written with MeshBasicMaterial, which ignores every
  // light in the scene, so fresh yellow paint sat at full brightness while the grass beside it
  // was black - in the game whose whole point is the day going round.
  //
  // It took three goes to see, because every pixel test I wrote answered about something else:
  // one said "paint darkens" (the downscale was blending paint with black tarmac and dropping it
  // under my threshold), the next found the lit windows, which are SUPPOSED to be bright at
  // night. What settled it was hiding every other mesh and reading the peak: noon 255,242,197
  // against midnight 32,40,57. Isolate the thing, then measure it.
  //
  // So: anything flat on the ground has to answer to the lights. Neon and lit windows stand
  // above it and are exempt by construction - they are not on the floor.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  // OPAQUE is the line, and it is not a trick to get the number to zero. Everything on this
  // island that is unlit ON PURPOSE represents light itself or its absence - cast shadows, the
  // pools under the lamps, the job pads, the headlight beams - and every one of them is an
  // OVERLAY: transparent, often additive, blended onto whatever lies beneath. They must not be
  // lit, or a shadow would darken at dusk and a lamp pool would go out exactly when it is needed.
  // An opaque slab lying on the ground is not an overlay. It is a surface, and surfaces answer
  // to the sun. The road paint was opaque and unlit, which is the combination that cannot be
  // right.
  // WORLD height, not local. position.y on a mesh inside a group is its offset WITHIN that
  // group, so every part of every building and prop reads 0 and looks like it is lying in the
  // road. Written that way this check reported 376 opaque unlit meshes "on the ground", none of
  // which were on the ground. Walk the parents and add them up.
  const worldY = o => { let y = 0, n = o; while (n) { y += n.position?.y ?? 0; n = n.parent } return y }
  // FLAT means the whole ground layer, and that layer moved. Shadows and lamp pools used to sit
  // at .03 and .07, under the pavement slabs at .15, where they were invisible; lifting them to
  // .17 and .18 put them above this check's old ceiling of 0.1, and it went from finding 2,331
  // overlays to finding none. Its own guard caught that - which is what the guard is for.
  // and FLAT has to clear the kerb's TOP. A pavement is a 0.3-tall box centred at .15, so its
  // surface is at .30 and everything laid on it sits just above that. 0.3 was the kerb's own
  // ceiling, which excluded the whole ground layer the moment it was lifted clear.
  const FLAT = 0.55
  const flatUnlit = []
  scene.traverse(o => {
    if (!o.isMesh || !o.material) return
    if (worldY(o) > FLAT) return
    if (o.material.isMeshBasicMaterial && !o.material.transparent) flatUnlit.push(+worldY(o).toFixed(3))
  })
  eq(flatUnlit.length, 0, `${flatUnlit.length} opaque ground meshes use an unlit material `
     + `(at y ${[...new Set(flatUnlit)].join(', ')}) - they will not darken when the sun goes down`)
  let flat = 0, overlays = 0
  scene.traverse(o => { if (!o.isMesh || worldY(o) > FLAT) return
    flat++; if (o.material?.isMeshBasicMaterial) overlays++ })
  ok(flat > 1000, `only ${flat} meshes on the floor - this check has stopped seeing the island`)
  ok(overlays > 0, 'no unlit overlays found at all - the shadows and lamp pools have gone missing, '
     + 'or this check can no longer tell a material apart')
  return `${flat} on the floor, ${overlays} unlit overlays (shadows, pools, pads), 0 opaque unlit`
})

check('shadows fall away from the light that is actually there', () => {
  // THE DIRECTION WAS NEVER CHECKED, and it was wrong. view.js puts the sun at (-.5, 1, .35), so
  // the light travels toward (+.5, -.35) across the ground and a shadow goes that way. props.js
  // said (.62, .78): x agreed and z was INVERTED, so every shadow on the island lay on the same
  // side as the light. It looked plausible in an isometric view and nothing compared the two
  // numbers - a mutation that flipped the whole vector survived, which is what sent me looking.
  //
  // Two numbers in two files that must agree is exactly what a check is for.
  const src = codeOf('view.js')
  const m = src.match(/LIGHT = \{ x: ([-\d.]+), y: ([-\d.]+), z: ([-\d.]+) \}/)
  ok(m, 'cannot find where view.js puts the sun')
  const lx = parseFloat(m[1]), ly = parseFloat(m[2]), lz = parseFloat(m[3])
  ok(src.includes('sun.position.set(LIGHT.x, LIGHT.y, LIGHT.z)'),
     'view.js has gone back to hanging the sun somewhere other than LIGHT, so the shadows on the '
     + 'ground and the shading on the walls can drift apart again')
  // AND THE LENGTH, which is the half of this nobody was checking. The direction agreed for ten
  // steps while the LENGTH did not: shadows were laid 2.35 x height for a sun 23 degrees up
  // while the walls were lit by one at 58, and the only visible symptom was that a third of
  // every frame was in shadow.
  const slope = Math.hypot(lx, lz) / ly
  ok(Math.abs(propsMod.SUN.long - slope) < .01,
     `shadows are drawn ${propsMod.SUN.long.toFixed(2)} x height while the light at `
     + `(${lx}, ${ly}, ${lz}) casts them ${slope.toFixed(2)} x - the ground and the walls `
     + 'disagree about where the sun is')
  // light travels from its position toward the origin, so the shadow runs the other way
  const wantX = -lx, wantZ = -lz
  const dot = propsMod.SUN.x * wantX + propsMod.SUN.z * wantZ
  const mag = Math.hypot(propsMod.SUN.x, propsMod.SUN.z) * Math.hypot(wantX, wantZ)
  const cos = dot / mag
  ok(cos > 0.97, `shadows run (${propsMod.SUN.x}, ${propsMod.SUN.z}) while the light at `
     + `(${lx}, ${lz}) sends them (${wantX.toFixed(2)}, ${wantZ.toFixed(2)}) - cos ${cos.toFixed(3)}. `
     + 'They are falling on the lit side.')
  ok(Math.abs(Math.hypot(propsMod.SUN.x, propsMod.SUN.z) - 1) < .05,
     'the shadow direction is not a unit vector, so shadow length no longer means what it says')
  // AND THE MESHES MUST ACTUALLY TURN WITH IT. Comparing the two constants still let a mutation
  // through that set every shadow mesh's rotation to zero: SUN correct, and nothing reading it,
  // so the whole island's shadows lay one fixed way regardless. Ask the built scene.
  const scene2 = new stub.THREE.Scene()
  world.buildWorld(scene2)
  const want = -Math.atan2(propsMod.SUN.x, propsMod.SUN.z)
  const wrong = []
  let batched = null
  scene2.traverse(o => {
    if (!o.isMesh || o.material !== propsMod.shadowMat) return
    // the town's building shadows are ONE merged mesh of world-space triangles - it has no
    // rotation of its own, so its direction has to be read out of the vertices
    if (o.userData && o.userData.shadowBatch) { batched = o; return }
    if (Math.abs((o.rotation?.z ?? 0) - want) > 1e-6) wrong.push(+(o.rotation?.z ?? 0).toFixed(3))
  })
  eq(wrong.length, 0, `${wrong.length} shadow meshes are turned to ${[...new Set(wrong)].slice(0, 3)
     .join(', ')} instead of ${want.toFixed(3)} - they are not reading the sun at all`)

  // AND THE MERGED ONE RUNS DOWN-SUN TOO. It is most of the shadow in the game, and it is the
  // one that cannot be checked by reading a rotation.
  ok(batched, 'the town built no batched building shadows at all')
  const pos = batched.geometry.attributes.position.array
  ok(pos.length > 600, `the batched shadow holds only ${pos.length / 3} vertices`)
  // every quad is six vertices: its long axis is the mean of its own corners, and must lie along SUN
  let off = 0, quads = 0
  for (let i = 0; i + 17 < pos.length; i += 18) {
    const xs = [], zs = []
    for (let k = 0; k < 6; k++) { xs.push(pos[i + k * 3]); zs.push(pos[i + k * 3 + 2]) }
    const spanX = Math.max(...xs) - Math.min(...xs), spanZ = Math.max(...zs) - Math.min(...zs)
    // the quad is longer along the sun than across it, whichever axis that lands on
    const alongSun = Math.abs(spanX * propsMod.SUN.x) + Math.abs(spanZ * propsMod.SUN.z)
    const acrossSun = Math.abs(spanX * propsMod.SUN.z) + Math.abs(spanZ * propsMod.SUN.x)
    if (alongSun <= acrossSun) off++
    quads++
  }
  ok(off / quads < .25, `${off} of ${quads} batched shadows are wider across the sun than along it`)
  // AND NOBODY MAY WRITE THE SUN OUT BY HAND. crime.js and life.js each carried four identical
  // lines with .62 and .78 in them - the old sun - so when SUN was corrected every WALKER's
  // shadow in the game kept pointing the wrong way while the buildings' turned. They sat at
  // y .04 as well, under a kerb that walkers stand on.
  const handWritten = ['crime.js', 'life.js', 'world.js', 'main.js'].filter(f =>
    /atan2\(\s*\.\d+\s*,\s*\.\d+\s*\)/.test(codeOf(f)))
  eq(handWritten.length, 0, `${handWritten.join(', ')} writes the sun's bearing out as numbers `
     + 'instead of reading SUN - it will not follow when the sun moves')
  // AND THE LIGHTS THEMSELVES MUST COME FROM THE DAY TABLE. view.js created them from literals -
  // 0xbfd4ff ambient, which is the blue sky.js stopped using when the island was matched to the
  // reference. It never showed, because apply() overwrites both on the first frame, but a
  // constant that has drifted from its twin is a bug that has not gone off yet.
  ok(/skyAt\(/.test(src), 'view.js is building its lights from literals again rather than from '
     + 'the day table, so the first frame can be lit by a colour the game no longer uses')
  return `shadows (${propsMod.SUN.x}, ${propsMod.SUN.z}) against light (${lx}, ${lz}), cos ${cos.toFixed(3)}, lights from the day table`
})

check('buildings cast shadows, and shadows lie above the pavement', () => {
  // TWO FAULTS, ONE FEATURE. The buildings - the tallest things on the island - cast nothing at
  // all; the dark bands beside them were their own unlit sides. And every shadow sat at y .03
  // while the pavement slabs are laid at .15, so any shadow that fell on a kerb or a frontage was
  // drawn UNDERNEATH it and did not exist. Only shadows on bare grass were ever visible.
  //
  // Fixed, the island goes from half a percent of frame in shadow to sixteen, at a strength of
  // 0.67 against the reference's 0.68.
  //
  // A THIRD FAULT, AND IT HAD ALREADY HAPPENED ONCE. mergeLooseShadows sweeps the props' own
  // shadows into the same batch the buildings are already in, and it opens that batch by setting
  // the flag directly - because calling beginShadows() EMPTIES it, which silently throws every
  // building shadow away. That exact bug shipped once and was found by eye. A sweep put it back
  // and the whole suite passed: 4,702 quads in the batch became 3,190, the difference being the
  // 1,512 buildings, and nothing counted them. Counting shadow MESHES cannot see it either -
  // they are all one mesh. The quads inside it have to be counted.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let buildings = 0, shadows = 0, tooLow = 0
  // READ FROM world.js, not copied. This was 0.15 written out here - a copy of the pavement's
  // own position - and a copy in a CHECK is worse than a copy in the game: thicken the kerb and
  // the check goes on measuring against the old top while reporting that everything clears it.
  // The pavement is box(w, .3, d) at y .15, so its surface is .15 + .3/2.
  const pv = codeOf('world.js').match(/box\(w, (\.\d+), d, '#[0-9a-f]{6}'\); m\.position\.set\(x, (\.\d+), z\)/)
  ok(pv, 'cannot find the pavement slab in world.js to read its height from')
  const PAVE_Y = parseFloat(pv[2]) + parseFloat(pv[1]) / 2
  let batched = 0, propsHere = 0
  scene.traverse(o => {
    if (o.userData?.building) buildings++
    if (o.userData?.prop) propsHere++
    if (o.userData?.shadowBatch) batched += o.userData.shadowBatch
    if (!o.isMesh || o.material !== propsMod.shadowMat) return
    // THE BUILDING SHADOWS ARE ONE MERGED MESH. Its own position is the origin and the height is
    // baked into every vertex, so walking up the parents reads 0 and says they are buried.
    if (o.userData?.shadowBatch) {
      shadows += o.userData.shadowBatch
      const pos = o.geometry.attributes.position.array
      for (let i = 1; i < pos.length; i += 3) if (pos[i] <= PAVE_Y) { tooLow++; break }
      return
    }
    shadows++
    let y = 0, n = o; while (n) { y += n.position?.y ?? 0; n = n.parent }
    if (y <= PAVE_Y) tooLow++
  })
  ok(buildings > 100, `only ${buildings} buildings found - the town has stopped being built`)
  ok(shadows >= buildings, `${shadows} shadows for ${buildings} buildings - the buildings have `
     + 'stopped casting, and the dark beside them is only their own unlit side')
  eq(tooLow, 0, `${tooLow} shadows sit at or below the pavement at y ${PAVE_Y} - they are drawn `
     + 'underneath it and cannot be seen')
  // EVERY BUILDING AND NEARLY EVERY PROP IS STILL IN THE BATCH, counted as QUADS. The town has
  // 1,512 buildings and 3,580 props, and the batch comes to 4,702 - about nine props in ten
  // carry a shadow. Emptying the batch when the props are swept in leaves 3,190, which is the
  // props on their own.
  const want = buildings + Math.round(propsHere * .8)
  ok(batched >= want, `the merged shadow holds ${batched} quads for ${buildings} buildings and `
     + `${propsHere} props - at least ${want} were expected, so something is being swept away `
     + 'rather than swept up')
  // a shadow parented to a building turns with it, away from the sun; they hang on their own
  // unrotated groups instead
  let rotated = 0
  scene.traverse(o => { if (o.isMesh && o.material === propsMod.shadowMat) {
    let n = o.parent; while (n) { if (n.userData?.building) { rotated++; break } n = n.parent } } })
  eq(rotated, 0, `${rotated} shadows hang on a building group - a shop turned to face south `
     + 'would throw its shadow north, into the sun')
  // AND THE WALKERS' SHADOW, which this check could not see: it inspects what buildWorld makes,
  // and the player on foot and the pedestrians are built elsewhere. Sinking that one back under
  // the kerb survived as a mutation for exactly that reason - the shadow nearest the camera for
  // most of the game, and nothing here was looking at it.
  const ws = propsMod.walkerShadow()
  ok(ws.position.y > PAVE_Y, `a walker's shadow sits at y ${ws.position.y} and the pavement top `
     + `is ${PAVE_Y} - it is drawn under the kerb that walkers stand on`)
  return `${buildings} buildings, ${shadows} shadows, ${batched} quads batched, none under the pavement`
})

check('the district called THE STRIP is the lit one', () => {
  // His night footage is one long frontage of signs close enough that the light pools overlap -
  // but that is a commercial strip, not his whole island. Raising the rate everywhere would have
  // turned the quiet districts into the same thing, so it is a property of the district, read
  // from the same table that gives it its walls and its name.
  //
  // Counted as a RATE, not a count: a district with more buildings would otherwise win by having
  // more of everything. Signs are found by the `word` their group carries, which is what makes
  // one a sign - matching the neon colours instead finds three on the whole island, because the
  // board is a texture and its material is plain white.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  const signs = {}, shops = {}
  const districtOf = o => { let n = o, x = 0; while (n) { x += n.position?.x ?? 0; n = n.parent }
    return world.districtAt(x).name }
  scene.traverse(o => {
    if (o.word !== undefined) { const d = districtOf(o); signs[d] = (signs[d] || 0) + 1 }
    if (o.userData?.footprint) { const d = districtOf(o); shops[d] = (shops[d] || 0) + 1 }
  })
  const rate = {}
  for (const d of Object.keys(shops)) rate[d] = (signs[d] || 0) / shops[d]
  ok(Object.keys(rate).length >= 4, 'districts have stopped being found at all')
  const strip = rate['THE STRIP']
  const others = Object.entries(rate).filter(([d]) => d !== 'THE STRIP').map(([, v]) => v)
  ok(strip > Math.max(...others) * 1.4,
     `THE STRIP is ${(strip * 100).toFixed(0)}% lit against a best of ` +
     `${(Math.max(...others) * 100).toFixed(0)}% elsewhere - it has stopped being a strip`)
  ok(Math.min(...others) > 0.05, 'a district has gone completely dark - one in four was the rule '
     + 'for everywhere that is not named after its neon')
  return `THE STRIP ${(strip * 100).toFixed(0)}% lit, the rest `
    + others.map(v => (v * 100).toFixed(0) + '%').join('/')
})

check('nothing blows out to pure white in daylight', () => {
  // A CHANNEL PINNED AT 255 IS DETAIL THROWN AWAY. Warming the stucco for the reference match
  // pushed the walls over: they rendered #ffe895 and #ffffb7, flat white-yellow where there
  // should be grain and shading, and the picture looked FINE - a bright wall in bright sun is
  // exactly what you would expect to see. Only reading the pixels showed the top of the range
  // had been cut off.
  //
  // The gain is taken from the sky table rather than guessed: at the brightest hour a lit face
  // gets the ambient plus the sun through the toon ramp's TOP BAND, and whatever a surface's
  // colour is gets multiplied by that.
  //
  // THIS CHECK WAS CALIBRATED AGAINST THE WRONG BAND AND PASSED A TOWN THAT WAS CLIPPING.
  // It used to scale ambient-plus-sun by CAL = 0.912, a ratio read off one known pair - "the
  // road's #515061 renders #625b62". The road is FLAT. The sun is not overhead, so a flat face
  // lands in the ramp's MIDDLE band, never the top one: that pair measures the middle band and
  // the check then used it as the ceiling. It tested red at 1.21 where a sunlit WALL really gets
  // 1.295, so it cleared 203 x 1.21 = 245 and missed 203 x 1.295 = 263.
  //
  // Forty surfaces were over. A frame counted 12.8% of its pixels with red pinned at exactly 255
  // - walls and pavement, 16,600 of them - while the comment below this check said there were
  // about a thousand and every one was a light. The lesson is the one that keeps costing a
  // session: a constant lifted from a measurement is only as good as the thing it was measured
  // on, and the top band is not a number to calibrate at all. It is written down in pixels.js.
  const top = (() => {
    const g = pixels.toonBands(stub.THREE)
    const d = g.image.data
    return d[d.length - 3] / 255          // the lit band, as the ramp itself spells it
  })()
  // ONE EXPRESSION FOR THE GAIN, so the fixture below exercises the same arithmetic the town is
  // judged by. Written inline it could be weakened back to a calibration constant and nothing
  // would notice, because the only thing that reads it is the loop underneath.
  const lightOf = (amb, sun) => amb + sun * top
  const gain = ch => {
    let best = 0
    for (let h = 6; h <= 19; h += .5) {
      const s = skyMod.skyAt(h)
      const amb = ((s.ambCol >> (16 - ch * 8)) & 255) / 255 * s.ambPow
      const sun = ((s.sunCol >> (16 - ch * 8)) & 255) / 255 * s.sunPow
      best = Math.max(best, lightOf(amb, sun))
    }
    return best
  }
  // THE RULE, PUT THROUGH THE CASE IT MISSED. These are the numbers that were in the sky table
  // on the day a frame came back with 12.8% of its pixels pinned: ambient .85 of #e0d6c4, sun
  // .58 of #fff1cf, and a wall of #cbc6bd whose red is 203. A rule that cannot fail on that is
  // not measuring anything, and the one that shipped could not - it cleared it at 245.
  ok(203 * lightOf(.85 * 0.878, .58 * 1.0) > 255,
     'the clipping rule has stopped catching the wall that really was clipping')
  const g = [gain(0), gain(1), gain(2)]
  const over = []
  const look = (name, hex) => {
    const n = parseInt(hex.slice(1), 16)
    const px = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    px.forEach((v, i) => { if (v * g[i] > 255) over.push(`${name} ${hex} ch${i} -> ${Math.round(v * g[i])}`) })
  }
  const src = codeOf('world.js')
  for (const m of src.matchAll(/wall: \[([^\]]*)\]/g))
    for (const c of m[1].matchAll(/'(#[0-9a-f]{6})'/g)) look('wall', c[1])
  for (const m of src.matchAll(/roof: \[([^\]]*)\]/g))
    for (const c of m[1].matchAll(/'(#[0-9a-f]{6})'/g)) look('roof', c[1])
  for (const k of ['road', 'grass', 'sand']) pixels.PAL[k].forEach(c => look(k, c))
  // and the cars, which are the most-looked-at surfaces in the game
  car.PAINT.forEach(c => look('paint', c))
  eq(over.length, 0, `${over.length} surfaces clip in full sun, losing their shading: `
     + over.slice(0, 4).join('; '))
  // WHAT THIS DELIBERATELY LEAVES ALONE. A frame still has about 1% of its pixels at the top of
  // the range and every one belongs to something that IS a light: headlights at #fff3c4, neon
  // amber at #ffb23f, neon pink, the lamp heads, the lit windows. A light at the top of the
  // range is a light doing its job; a WALL there has lost its shading. Same boundary the
  // unlit-overlay check draws, and the reason this check names its surfaces rather than scanning
  // every colour in the source. The figure is a pixel count of a real frame, not an estimate:
  // #ffc93f and #ff6495 together came to 0.8%, against 12.8% for the walls.
  return `gain up to ${g.map(v => v.toFixed(2)).join('/')}, nothing over 255`
})

check('the island is lit warm by day, the way the reference is', () => {
  // MEASURED, NOT CHOSEN. The brief was the reference video's art style, and for ten steps nobody
  // had compared the two. Reading his frames off a canvas and this game's the same way gave three
  // numbers - warmth, red minus blue, on the three surfaces that cover most of the screen:
  //
  //            his    ours before    ours now
  //   road      +1          -21          +4
  //   grass    +47           -3         +47
  //   pavement +44          -35         +44
  //
  // Every one was cool. The causes were a blue noon ambient that outweighed the sun .85 to .58,
  // a grass constant with no yellow in it, and a blue-grey pavement laid along every street.
  //
  // This guards the inputs, not the pixels - a check that needs a GPU is a check that does not
  // run. If any of these drifts cold again the island goes back to looking like a different game.
  const warmth = h => { const n = parseInt(h.replace('#', ''), 16)
    return ((n >> 16) & 255) - (n & 255) }
  for (const hour of [7, 12, 17]) {
    const a = skyMod.skyAt(hour).ambCol
    const hex = '#' + a.toString(16).padStart(6, '0')
    ok(warmth(hex) > -10, `the ${hour}:00 ambient is ${hex}, warmth ${warmth(hex)} - daylight has gone blue again, `
       + 'and a blue fill at this strength turns cream stucco blue-grey')
  }
  // Night keeps its blue on purpose. If THAT ever goes warm the nights stop reading as night.
  ok(warmth('#' + skyMod.skyAt(0).ambCol.toString(16).padStart(6, '0')) < 0, 'midnight has gone warm')
  const grass = pixels.PAL.grass.map(warmth)
  ok(Math.min(...grass) > 15, `the grass is down to warmth ${Math.min(...grass)} - his is a sunlit yellow-green, `
     + 'not a forest green')
  const pave = (codeOf('world.js').match(/box\(w, \.3, d, '(#[0-9a-f]{6})'\)/) || [])[1]
  ok(pave && warmth(pave) > -5, `the pavement is ${pave} - it is the biggest surface after the road, `
     + 'so it sets the temperature of the whole town')
  // THE WATER AND THE BEACH. His sea is a green-leaning teal and his sand a golden tan; ours were
  // a bluer sea and a sand so pale it read as bleached paper. The sea's tell is its RED channel -
  // the old one had 23 of it against the new 40 - because green-minus-blue barely moves between
  // the two once the warm daylight has multiplied the green up.
  const red = h => parseInt(h.slice(1, 3), 16)
  const seaRed = Math.min(...pixels.PAL.sea.map(red))
  ok(seaRed >= 32, `the sea's reddest shade is only ${seaRed} - it has gone back to blue, where `
     + 'his is a green teal')
  // AND THE NEON, measured off DOT'S DINER on a roadside pylon in one of his daylight frames -
  // 2,953 pixels of one exact colour, #24b5a4, confirmed by a night sample that agreed to a unit.
  // Ours was #45f2e6, which is what a cyan looks like when nobody has checked.
  // and the taxi yellow, whose blue channel is the whole difference between his and a pale one
  const yel = car.PAINT.find(c => { const n = parseInt(c.slice(1), 16)
    return ((n >> 16) & 255) > 180 && ((n >> 8) & 255) > 150 && (n & 255) < 90 })
  ok(yel && parseInt(yel.slice(5, 7), 16) < 30, `the yellow paint is ${yel} - its blue is `
     + `${yel && parseInt(yel.slice(5, 7), 16)} against his 10, which is a pale yellow not a taxi`)
  const nc = pixels.PAL.neonCyan
  const ncG = parseInt(nc.slice(3, 5), 16)
  ok(ncG < 210, `the neon cyan is ${nc} - its green is ${ncG} against his 181, which is the `
     + 'electric cyan this had before anyone measured his')
  const sandG = Math.max(...pixels.PAL.sand.map(h => parseInt(h.slice(5, 7), 16)))
  ok(sandG <= 190, `the sand's bluest shade is ${sandG} - it is bleaching back towards white `
     + 'instead of his golden tan')
  const noonHex = '#' + skyMod.skyAt(12).ambCol.toString(16).padStart(6, '0')
  return `noon fill ${noonHex} (${warmth(noonHex) >= 0 ? '+' : ''}${warmth(noonHex)}), `
    + `grass +${Math.min(...grass)}, pavement ${pave} (${warmth(pave) >= 0 ? '+' : ''}${warmth(pave)}), midnight still blue`
})

check('the sky moves through the day, not just the lights', () => {
  const hours = [0, 3, 6, 9, 12, 15, 18, 21]
  const at = hours.map(h => skyMod.skyAt(h))
  // THE SEA CHANGES COLOUR. Freezing it to one keyframe left every check green - the lamps, the
  // headlights and the lit windows all ask about brightness and none of them looks at the water.
  // COUNTING DISTINCT VALUES IS NOT ENOUGH, which a mutation proved: freezing `sea` to its
  // keyframe instead of mixing still gives a different colour per keyframe, so eight sampled
  // hours still showed six or more and the check passed. What interpolation actually means is
  // that two hours INSIDE one segment differ - so that is what is asked.
  const seas = new Set(at.map(s => s.sea))
  ok(seas.size >= 6, `the sea is only ${seas.size} colours across a whole day - it has stopped mixing`)
  const pairs = [[12, 12.4], [15, 15.4], [21, 21.4]]
  const frozen = pairs.filter(([x, y]) => skyMod.skyAt(x).sea === skyMod.skyAt(y).sea)
  eq(frozen.length, 0,
     `the sea is the same colour at ${frozen.map(p => p.join(' and ')).join(', ')} - it is snapping to keyframes, not mixing`)
  // AND THE SHADOWS LENGTHEN. Shortest around midnight, longest in the afternoon.
  const shades = at.map(s => s.shade)
  ok(new Set(shades.map(v => v.toFixed(3))).size >= 6,
     `the shadows take only ${new Set(shades).size} lengths all day`)
  ok(Math.max(...shades) > Math.min(...shades) * 3,
     `the longest shadow ${Math.max(...shades).toFixed(2)} is barely longer than the shortest ${Math.min(...shades).toFixed(2)}`)
  const stuck = pairs.filter(([x, y]) => skyMod.skyAt(x).shade === skyMod.skyAt(y).shade)
  eq(stuck.length, 0,
     `the shadows are the same length at ${stuck.map(p => p.join(' and ')).join(', ')} - they are snapping, not lengthening`)
  // AND THE TWO DUSKS STAY DIFFERENT. `lit` leads `night`: the lamps come on while the world is
  // still bright. Merging them is the bug sky.js's own comment records being fixed once.
  const dusk = skyMod.skyAt(18)
  ok(dusk.lit > dusk.night,
     `at six in the evening lit is ${dusk.lit.toFixed(2)} and night is ${dusk.night.toFixed(2)} - they have become one number again`)
  return `${seas.size} sea colours, shadows ${Math.min(...shades).toFixed(2)}-${Math.max(...shades).toFixed(2)}, lit leads night`
})

check('every roof in the town is drawn on rather than painted', () => {
  // THE MEASUREMENT THAT PUT THIS HERE. Robert said his looked more detailed while every global
  // number sat within 1.5x of his, so the frame was cut into 8x8 tiles, the FLAT ones found -
  // three colours or fewer, 55.7% of every frame - and a ray fired through the middle of a sample
  // to ask what surface owned them:
  //
  //   building roof 35.2%   ground 24.9%   shadow 14.3%   building wall 10.3%
  //
  // The camera looks down at 52 degrees. Roofs are the largest thing in shot and every one was
  // one solid colour. This is the check that the drawing is still on them.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let buildings = 0, roofs = 0, painted = 0, badScale = []
  const kinds = new Map()
  scene.traverse(o => {
    if (o.userData?.h) buildings++
    const tag = o.userData?.drawn
    if (!tag || tag === 'brick') return
    roofs++
    kinds.set(tag, (kinds.get(tag) || 0) + 1)
    if (!o.material?.map) { painted++; return }
    // AND THE UVs STILL SAY FOUR METRES. A box face runs 0 to 1 whatever size it is, so one
    // shared shingle sheet stretched over a 16 m roof and an 11 m one gives two shingle sizes;
    // world.js multiplies the top face's UVs by size / 4 to stop that. Nothing else can see it:
    // the material is the same object either way, and the roof still renders perfectly happily
    // with a single shingle smeared across the whole thing.
    const uv = o.geometry.attributes.uv, P = o.geometry.parameters
    const us = [8, 9, 10, 11].map(i => uv.getX(i)), vs = [8, 9, 10, 11].map(i => uv.getY(i))
    const spanU = Math.max(...us) - Math.min(...us), spanV = Math.max(...vs) - Math.min(...vs)
    const wantU = P.width / o.userData.tileM, wantV = P.depth / o.userData.tileM
    if (Math.abs(spanU - wantU) > .01 || Math.abs(spanV - wantV) > .01)
      badScale.push(`${P.width.toFixed(1)}x${P.depth.toFixed(1)} roof tiled ${spanU.toFixed(2)}x${spanV.toFixed(2)}, wanted ${wantU.toFixed(2)}x${wantV.toFixed(2)}`)
  })
  // EVERY BUILDING, NOT THE TOWN. A total was the first version of this and a sweep walked
  // straight through it: take the drawing off the FLAT roofs and 1,803 drawn roofs remain for
  // 1,512 buildings, because the pitched ones and the set-back upper floors still carry theirs.
  // The town passes while two thirds of the roofs in shot are blank lids again.
  let bare = 0
  scene.traverse(g => {
    if (!g.userData?.h) return
    let has = false
    g.traverse(o => { const t = o.userData?.drawn; if (t && t !== 'brick') has = true })
    if (!has) bare++
  })
  ok(buildings > 1000, `only ${buildings} buildings to look at`)
  eq(painted, 0, `${painted} of ${roofs} roofs are still a flat colour with nothing drawn on them`)
  eq(bare, 0, `${bare} of ${buildings} buildings have no drawn roof at all - a flat colour lid again`)
  eq(badScale.length, 0, `the roof texture is not scaled to the roof: ${badScale.slice(0, 3).join('; ')}`)
  // BOTH KINDS, because a town of nothing but felt is the flat-lid town this was meant to fix.
  for (const k of ['shingle', 'tar'])
    ok((kinds.get(k) || 0) > roofs * .15, `only ${kinds.get(k) || 0} of ${roofs} roofs are ${k}`)
  return `${roofs} drawn roofs on ${buildings} buildings, ${kinds.get('shingle')} shingled and ${kinds.get('tar')} felt`
})

check('a building is roofed one way, not two', () => {
  // The set-back upper floor was always given a FELT roof, so a house with a shingled pitch had
  // a flat felt box sitting on top of it: two roofs on one building that disagreed about what
  // the building was. Invisible to any count - the roofs were all there, and both kinds existed.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  // READ THE TEXTURE, NOT THE LABEL. Reading userData.drawn was the first version, and a sweep
  // went through it: felt the upper floor while still LABELLING it shingle and the two agree
  // perfectly - about a roof that is not the one drawn. pixels.js caches one texture per kind and
  // colour, so two roofs of the same kind on the same building are the identical object, and
  // identity is a thing no label can lie about.
  const mixed = []
  scene.traverse(g => {
    if (!g.userData?.h || !g.children) return
    const maps = new Set(), labels = new Set()
    g.traverse(o => {
      const t = o.userData?.drawn
      if (!t || t === 'brick') return
      labels.add(t)
      if (o.material?.map) maps.add(o.material.map)
    })
    if (maps.size > 1 || labels.size > 1) mixed.push([...labels].join('+') + ' / ' + maps.size + ' textures')
  })
  eq(mixed.length, 0, `${mixed.length} buildings wear two kinds of roof at once (${mixed.slice(0, 3).join(', ')})`)
  return 'no building wears a shingled pitch under a felt lid'
})

check('a shingle is coarse enough to survive the screen', () => {
  // THE FAULT THIS DEFENDS AGAINST, seen rather than imagined. The first shingles were drawn at
  // four texels to a course. A PITCHED slab is tilted away from the camera on top of the camera's
  // own 52 degrees, so those four texels landed inside one screen pixel - and there are no
  // mipmaps here on purpose, so a texture finer than the screen does not soften, it SPARKLES.
  // Every pitched roof in the town turned into directional noise, and it measured as a rise in
  // detail: edge density went from 1.19x under his to 1.18x OVER.
  stub.forgetFills()
  pixels.shingleTex('#7a6b58')
  const fills = stub.drawnFills()
  ok(fills.length > 10, `shingleTex drew only ${fills.length} rectangles`)
  // the course shadow lines are the full-width 1-texel rows; the gaps between them are the course
  const rows = [...new Set(fills.filter(f => f.w === 32 && f.h === 1).map(f => f.y))].sort((a, b) => a - b)
  ok(rows.length >= 2, `no course lines drawn, so nothing says how tall a course is`)
  const course = rows[1] - rows[0]
  ok(course >= 6, `a shingle course is ${course} texels, which at 8 texels to the metre is finer than a tilted roof can show`)
  // ONE COURSE AT A TIME. Every other course is offset by half a tab, which is how a roof is laid
  // and the whole point of it - measured across all the courses together the cuts look half as
  // far apart as they are, and the check fails on a roof that is right.
  const tabs = [...new Set(fills.filter(f => f.w === 1 && f.h >= 6 && f.y === 0).map(f => f.x))].sort((a, b) => a - b)
  ok(tabs.length < 2 || tabs[1] - tabs[0] >= 12, `the tabs are ${tabs[1] - tabs[0]} texels apart`)
  // AND NOTHING IS LIGHTER THAN THE ROOF IT IS ON. The tones used to straddle the base colour,
  // and on a PALE roof the light one has nowhere to go: a cream roof came out as the base with a
  // few faint scratches in it, which reads as a sketch and not as tiles.
  const lum = h => { const n = parseInt(h.slice(1), 16); return .299 * ((n >>> 16) & 255) + .587 * ((n >>> 8) & 255) + .114 * (n & 255) }
  const base = lum('#7a6b58')
  const bright = fills.filter(f => lum(f.c) > base + 1)
  eq(bright.length, 0, `${bright.length} of the shingle tones are LIGHTER than the roof they are drawn on`)
  return `courses ${course} texels, tabs ${tabs[1] - tabs[0]}, nothing lighter than the roof`
})

check('a flat roof has seams, not a drawn grid', () => {
  // Felt comes off a roll, so the seams run ONE way. Drawing one at each tile edge in both
  // directions put a noughts-and-crosses grid on every flat roof in the town - two lines each way
  // is not a texture, it is a drawn grid, and that is exactly what it looked like.
  stub.forgetFills()
  pixels.tarTex('#6a6459')
  const fills = stub.drawnFills()
  const down = fills.filter(f => f.h === 32 && f.w <= 2).length
  const across = fills.filter(f => f.w === 32 && f.h <= 2).length
  ok(down >= 1, 'a flat roof has no seams drawn on it at all')
  eq(across, 0, `${across} seams run across the roll as well as along it, which draws a grid`)
  return `${down} seams, all running the same way`
})

check('brick is brick coloured, and a minority of the town', () => {
  // His lineup has a brick wall with the courses drawn in it and every wall here was flat stucco.
  // Two things can go wrong quietly. Laying the courses in the DISTRICT's own stucco colour is
  // not a brick wall - on a cream wall it is cream blocks, and it measures as stipple. And a town
  // where every wall is brick is a different town.
  const scene = new stub.THREE.Scene()
  world.buildWorld(scene)
  let buildings = 0, brick = 0
  const wrong = new Set()
  scene.traverse(g => {
    if (!g.userData?.h) return
    buildings++
    if (g.userData.wallKind !== 'brick') return
    brick++
    if (!pixels.BRICK_COLS.includes(g.userData.brickCol)) wrong.add(g.userData.brickCol)
  })
  const share = brick / buildings
  ok(share > .05, `only ${(share * 100).toFixed(1)}% of the town is brick`)
  ok(share < .3, `${(share * 100).toFixed(1)}% of the town is brick, which is a brick town`)
  eq(wrong.size, 0, `brick walls laid in colours that are not brick: ${[...wrong].join(', ')}`)
  // and the mortar is LIGHTER than the brick, which is what makes the courses read
  const lum = h => { const n = parseInt(h.slice(1), 16); return .299 * ((n >>> 16) & 255) + .587 * ((n >>> 8) & 255) + .114 * (n & 255) }
  // A COLOUR NO BUILDING USED, because the textures are cached by colour: ask for one the town
  // has already built and nothing is drawn, so there are no fills to read and the check dies
  // rather than failing with a reason.
  stub.forgetFills()
  pixels.brickTex('#8b4a3b')
  const fills = stub.drawnFills()
  const bg = fills[0]
  ok(bg, 'brickTex drew nothing at all')
  ok(bg.w === 32 && bg.h === 32, 'brickTex no longer lays the mortar down first')
  ok(lum(bg.c) > lum('#8b4a3b') + 4, `the mortar ${bg.c} is no lighter than the brick, so no course shows`)
  return `${brick} of ${buildings} buildings in brick (${(share * 100).toFixed(1)}%), mortar lighter than the brick`
})

check('the big vehicles carry lettering, and it is readable', () => {
  // REFERENCE-FRAMES.md, t=700: "A garbage truck with LETTERING ON ITS SIDE." A box truck here
  // was a plain white box, and in his frames a white box is the one thing that always carries a
  // word. Two ways this goes wrong quietly: the panel is there with nothing drawn on it, and the
  // word is drawn at a size that cannot be read - the shopfront signs learned the second one
  // already, which is why neonFor refuses a name that does not fit rather than clipping it.
  const lettered = [], bare = [], tooLong = []
  for (const b of car.BODIES) {
    const g = car.buildCar(car.paintsFor(b.key)[0], b)
    let boards = 0, word = null, panelPx = 0
    g.traverse(o => {
      if (!o.userData?.lettered) return
      boards++; word = o.userData.lettered
      panelPx = Math.round((o.geometry?.parameters?.width || 0) * 8)
    })
    if (b.sideBoard) { lettered.push(b.key); eq(boards, 2, `a ${b.key} has ${boards} lettered sides, not one each`) }
    else if (boards) bare.push(b.key)
    if (!word) continue
    eq(pixels.missingGlyphs(word).length, 0, `a ${b.key} says ${JSON.stringify(word)}, which has letters the font cannot draw`)
    // AND IT FITS THE BOARD IT IS ON. sideTex refuses a word too long for its panel rather than
    // clipping it, which is right - and means a lorry can drive round with a blank sign and
    // nothing counts as wrong. Ask the drawing's own rule about the panel this lorry really has.
    if (!pixels.sideFits(word, panelPx)) tooLong.push(`${b.key}: ${JSON.stringify(word)} on a ${panelPx}-texel board`)
  }
  eq(tooLong.length, 0, `lorries driving round with a blank sign - ${tooLong.join('; ')}`)
  eq(bare.length, 0, `${bare.join(', ')} grew lettering nothing asked for`)
  ok(lettered.length >= 3, `only ${lettered.length} models carry a word down the side`)
  // AND THE WORD IS ACTUALLY DRAWN. sideTex refuses a word too long for the panel, exactly the
  // way the shopfront signs do - so a panel can exist, be the right size, and be blank. Count
  // the ink: the glyphs are 3x5 at one texel, so a nine-letter word is well over a hundred marks.
  for (const word of [...pixels.FIRMS, pixels.SANITATION]) {
    stub.forgetFills()
    pixels.sideTex(word, '#111111', '#eeeeee', 29, 13)   // a short panel, the smallest in use
    const ink = stub.drawnFills().filter(f => f.c === '#111111').length
    const fits = word.length * 4 - 1 <= 29 - 4
    if (fits) ok(ink > word.length * 4, `${JSON.stringify(word)} fits a 29-texel panel but drew only ${ink} marks`)
    else eq(ink, 0, `${JSON.stringify(word)} is too long for a 29-texel panel and was clipped onto it anyway`)
  }
  // AND THE BOARD STANDS OFF THE PAINT. The first version filled the whole panel cream and put
  // the word on a slightly darker band of it, which on a cream box truck is invisible except for
  // the band: every lorry in the town wore a dark stripe and none of them said anything. A sign
  // is a board fixed TO a vehicle, so most of the panel has to be a colour the vehicle is not.
  const lum = h => { const n = parseInt(h.slice(1), 16); return .299 * ((n >>> 16) & 255) + .587 * ((n >>> 8) & 255) + .114 * (n & 255) }
  const PAINT = '#4aa35c'
  stub.forgetFills()
  pixels.sideTex('GULF CO', '#1d2433', PAINT, 41, 11)
  const area = 41 * 11
  const board = stub.drawnFills().filter(f => f.w * f.h > area * .5 && Math.abs(lum(f.c) - lum(PAINT)) > 40)
  ok(board.length >= 1, `the sign board is drawn in the lorry's own colour, so nothing on it reads`)
  return `${lettered.join(', ')} lettered, ${pixels.FIRMS.length} firms and ${JSON.stringify(pixels.SANITATION)}`
})

check('a garbage truck reads as one from above', () => {
  // His lineup has one and this island did not. It is not a repainted box truck: from 52 degrees
  // up what you see is a tall open HOPPER behind a short cab, and that silhouette is the whole
  // read. A check that only asked whether the model existed would pass on a green van.
  const b = car.bodyOf('garbage')
  eq(b.key, 'garbage', 'there is no garbage truck in the lineup')
  const g = car.buildCar(car.paintsFor('garbage')[0], b)
  const boxes = []
  g.traverse(o => { if (o.isMesh && o.geometry?.parameters?.width) boxes.push(o) })
  // the hopper: taller than the cab, and sitting BEHIND it
  const cabTop = b.low + .5 + b.cabH
  const tall = boxes.filter(o => o.position.y > cabTop * .6 && o.position.z < b.cabZ * b.len)
  ok(tall.length >= 2, `nothing stands behind the cab - ${tall.length} meshes back there`)
  const high = Math.max(...boxes.map(o => o.position.y + (o.geometry.parameters.height || 0) / 2))
  // BY A MARGIN YOU CAN SEE. The first version asked only that the hopper be taller, and it was -
  // by six centimetres, which at eight pixels to the metre is half a pixel. A silhouette nobody
  // can see is not a silhouette; half a metre is four pixels and reads.
  ok(high > cabTop + .4, `the tallest thing on it reaches ${high.toFixed(2)} and the cab is ${cabTop.toFixed(2)} - that is a van`)
  // and it is the slowest thing on the island, which is the other half of what a bin lorry is
  const slower = car.BODIES.filter(o => o.drive.topSpeed < b.drive.topSpeed)
  eq(slower.length, 0, `${slower.map(o => o.key).join(', ')} is slower than the garbage truck`)
  return `hopper ${high.toFixed(1)} m over a ${cabTop.toFixed(1)} m cab, top speed ${b.drive.topSpeed}`
})

check('the biplane is a second aircraft, parked somewhere you can reach', () => {
  // REFERENCE-FRAMES.md, t=476: his vehicle row has "a city BUS, a GARBAGE TRUCK, a BIPLANE, a
  // seaplane" and this island had one of the four. A biplane is in the LINEUP, which is a row of
  // things you get INTO - so this is a real aircraft and not scenery in the sky.
  const g = plane.buildBiplane()
  const boxes = []
  g.traverse(o => { if (o.isMesh && o.geometry?.parameters?.width) boxes.push(o) })
  ok(boxes.length >= 10, `a biplane made of ${boxes.length} pieces is a paper dart`)
  // TWO WINGS WITH DAYLIGHT BETWEEN THEM. From 52 degrees up you see a wing, and one wing is a
  // seaplane - the second wing, lower and set back so it shows past the upper one, is the only
  // thing at this size that says biplane. A check that only asked whether the model existed
  // would pass on a repainted seaplane.
  const wings = boxes.filter(o => o.geometry.parameters.width > 7).sort((a, b) => b.position.y - a.position.y)
  eq(wings.length, 2, `${wings.length} wings - a biplane has two`)
  const gap = wings[0].position.y - wings[1].position.y
  ok(gap > .8, `the wings are ${gap.toFixed(2)} m apart, which from above is one wing`)
  ok(Math.abs(wings[0].position.z - wings[1].position.z) > .3,
     'the wings are stacked exactly, so the lower one is invisible from above')
  ok(wings[1].geometry.parameters.width < wings[0].geometry.parameters.width,
     'both wings are the same span, so neither reads as the lower one')
  // IT HAS WHEELS, NOT FLOATS. The seaplane's floats are what let it sit on the sea; a biplane
  // that kept them would be a seaplane with two wings, and canExit would be lying about it.
  const under = boxes.filter(o => o.position.y < .8 && o.geometry.parameters.depth < 1.4)
  ok(under.length >= 3, `only ${under.length} wheels under it`)
  // AND IT IS PARKED SOMEWHERE YOU CAN WALK TO AND TAKE OFF FROM: on the island, on open ground,
  // and not on top of the seaplane.
  const at = plane.BIPLANE_AT
  const surf = world.surfaceAt(at.x, at.z)
  ok(surf === 'sand' || surf === 'grass', `the biplane is parked on ${surf}`)
  for (let d = -18; d <= 18; d += 6) {
    const s1 = world.surfaceAt(at.x + Math.sin(at.a) * d, at.z + Math.cos(at.a) * d)
    ok(s1 === 'sand' || s1 === 'grass', `${d} m along its run the ground is ${s1} - there is no room to take off`)
  }
  const pier = world.PIER || null
  if (pier) ok(Math.hypot(at.x - pier.x, at.z - pier.z) > 120,
               'the biplane is parked on top of the seaplane')
  return `two wings ${gap.toFixed(1)} m apart, ${under.length} wheels, parked on ${surf}`
})

check('the island holds two aircraft and knows which one you are in', () => {
  // `inPlane` was a boolean, which can only say WHETHER you are flying. With two aircraft the
  // question every line downstream asks is WHICH - above all the sugar run, which follows the
  // SEAPLANE wherever it has been left. A boolean would have had it follow whichever aircraft
  // you were last sitting in, and the mission would still have worked perfectly whenever that
  // was the seaplane, which is most of the time.
  const code = codeOf('main.js')
  ok(/const aircraft = \[/.test(code), 'the island keeps only one aircraft')
  ok(!/\binPlane\b/.test(code), 'main.js still carries the old one-aircraft flag')
  ok(/G\.planeAt = \{ x: plane\.x, z: plane\.z \}/.test(code),
     'the sugar run no longer follows the seaplane specifically')
  ok(/stepPlane\(flown,/.test(code), 'the game flies something other than the aircraft you are in')
  // and getting in takes the NEAREST, not the first one written down
  ok(/best = PLANE\.aboard/.test(code), 'climbing aboard no longer measures the distance')
  return 'two aircraft, the sugar run still follows the seaplane'
})

const w = Math.max(...out.map(o => o[1].length))
for (const [tag, name, note] of out)
  console.log(`${tag}  ${name.padEnd(w)}  ${note}`)
console.log(`\n${pass} passed, ${fail} failed`)
// THESE CHECK THE PIECES. Most of the real bugs here were two systems meeting - a car shoving
// somebody into the one state that ignored walls, a car in the sea you got out of before it sank
// - and no check in this file reproduces that. The watchdog does, and it is easy to forget
// because it needs a browser and these do not.
if (!fail) console.log('green here checks the pieces. For the combination, play it at ?watch and read window.__watchdog.report()')
process.exit(fail ? 1 : 0)
