# Does a green suite mean anything? Break the game on purpose, one thing at a time, and watch.
#
# This exists because the answer was once no. Forty-seven checks were green while the car could
# not steer, the throttle did nothing, a chase paid nothing and upgrades changed nothing - the
# suite was thorough about the SHAPE of the world and silent about whether it could be PLAYED.
#
#   node tools/sweep.py      (python3 tools/sweep.py)
#
# Every line below must say "caught". A SURVIVED line is a hole in the suite, not a bug in the
# game: the game is fine, and nothing would have told you if it were not. Add a mutation whenever
# you add a system, and write the check by breaking the thing FIRST.
import subprocess, os, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# THIS SCRIPT RESTORES EACH FILE WITH `git checkout --`, WHICH MEANS IT DESTROYS UNCOMMITTED WORK
# IN src/. It did exactly that once: a finished traffic fix was wiped by the first mutation, every
# check after it failed for that reason rather than because the mutation was caught, the run
# reported a cheerful 23 of 23, and the commit that followed contained no fix at all. So it now
# refuses to start unless src/ is clean. Commit first - that is the whole point of the tool.
# ...but NOT for --anchors, which only reads. Putting this guard first meant `npm run check` -
# which asks for --anchors - failed the moment src/ had an uncommitted edit, which is the normal
# state of a working tree. The suite became unrunnable while you were working on it, and I shipped
# that for two ticks before an ordinary edit tripped it.
dirty = (subprocess.run(['git', 'status', '--porcelain', '--', 'src'],
                        capture_output=True, text=True).stdout.strip()
         if '--anchors' not in sys.argv else '')
if dirty:
    print('src/ has uncommitted changes, and this script would throw them away:\n')
    print('\n'.join('  ' + l for l in dirty.split('\n')))
    print('\nCommit or stash them first, then run the sweep.')
    sys.exit(2)
MUT = [
 ('the player cannot steer',        'src/car.js',    'c.a +=',                        'c.a += 0 *'),
 ('the throttle does nothing',      'src/car.js',    'if (gas) c.v += DRIVE.power',   'if (gas) c.v += 0 * DRIVE.power'),
 ('a chase never pays out',         'src/crime.js',  'const paid = 150 * g.peak',     'const paid = 0 * g.peak'),
 ('upgrades are ignored',           'src/garage.js', 'export function applyUpgrades(levels, bodyKey = \'hatch\') {',
                                                      'export function applyUpgrades(levels, bodyKey = \'hatch\') {\n  levels = { engine: 0, tyres: 0, plating: 0 }'),
 ('every job drops in one place',   'src/jobs.js',   'o.drop = dropPoint(who.x, who.z,', 'o.drop = dropPoint(0, 0,'),
 ('a save never loads',        'src/save.js',    'out[k] = f.read(saved[k])', 'out[k] = f.read(undefined)'),
 ('a save never writes',       'src/save.js',    'out[k] = state[k]',         'out[k] = undefined'),
 ('records never improve',     'src/records.js', 'if (better) records[key] = value', 'if (false) records[key] = value'),
 ('a record is beaten by a worse run', 'src/records.js', 'spec.lower ? value < old : value > old', 'spec.lower ? value > old : value < old'),
 ('upgrades are free',         'src/garage.js',  'return level >= MAX_LEVEL ? null : u.cost[level]', 'return level >= MAX_LEVEL ? null : 0'),
 ('upgrades never cap',        'src/garage.js',  'Math.min(MAX_LEVEL,',       'Math.min(99,'),
 ('the sprint never ends',     'src/sprint.js',  'export function stepSprint(g, who, gateMesh, t) {',
                                                  'export function stepSprint(g, who, gateMesh, t) {\n  if (g.sprint) g.sprint.until = t + 1e9'),
 ('the coach never speaks',    'src/coach.js',   'export function stepCoach(c, g, t) {',
                                                  'export function stepCoach(c, g, t) {\n  return null'),
 ('police never spawn',        'src/crime.js',   'export function makePolice(scene, n = POLICE_POOL) {',
                                                  'export function makePolice(scene, n = 6) {\n  n = 0'),
 ('the minimap shows sea as grass', 'src/hud.js', 'MAP_COL[surfaceAt(wx, wz)] || MAP_COL.grass', 'MAP_COL.grass'),
 ('a car drives through buildings', 'src/car.js', 'export const wallRadius = key => bodyOf(key).wide * 0.79', 'export const wallRadius = key => 0 * bodyOf(key).wide * 0.79'),
 ('a crash never damages the car', 'src/car.js', 'c.hp = Math.max(0, (c.hp ?? 100) - d)', 'c.hp = Math.max(0, (c.hp ?? 100) - 0)'),
 ('any nudge counts as a crash', 'src/car.js', 'if (closing < DAMAGE.from) return 0', 'if (closing < 0) return 0'),
 ('plating does nothing',       'src/garage.js', 'DAMAGE.scale   = BASE.scale    * pla.armour', 'DAMAGE.scale   = BASE.scale    * 1 *  pla.armour && BASE.scale'),
 ('the day never turns',        'src/sky.js',    'export const DAY_SECONDS = 1200', 'export const DAY_SECONDS = 1e12'),
 ('dusk never comes',           'src/sky.js',    'export function skyAt(hour) {', 'export function skyAt(hour) {\n  hour = 12'),
 ('traffic tailgates',          'src/life.js',   'along < TRAFFIC.gap && side < 2.4', 'along < 0 && side < 2.4'),
 ('the lock-up is free',        'src/garage.js', 'export const LOCKUP = { cost: 9000 }', 'export const LOCKUP = { cost: 0 }'),
 # drawn from the bug reports already written into the comments in src/ - each of these is a
 # thing that went wrong once and was fixed. A SURVIVED line means the fix is held by a comment
 # and nothing else, which is how it gets undone again.
 ('a stolen car keeps your old colour', 'src/car.js', 'export function repaint(mesh, col, hp = 100) {', 'export function repaint(mesh, col, hp = 100) {\n  return'),
 ('every shopfront faces the same way', 'src/world.js', "else { x += off; z += along; rot = Math.PI / 2 }", "else { x += off; z += along; rot = -Math.PI / 2 }"),
 ('textures stop tiling',       'src/pixels.js', 't.wrapS = t.wrapT = T.RepeatWrapping', 't.wrapS = t.wrapT = T.ClampToEdgeWrapping'),
 ('districts are scattered, not contiguous', 'src/world.js', 'const i = Math.floor((x + TOWN.width / 2) / span)', 'const i = Math.abs(Math.round(x / 37)) % DISTRICTS.length'),
 ('the sea rescue drops you in the sea', 'src/world.js', 'for (let i = 0; i < 60 && surfaceAt(x, z) === \'water\'; i++) {', 'for (let i = 0; i < 0; i++) {'),
 ('traffic is born too far to be seen', 'src/life.js', '  const ring = BORN_CLEAR + (n % 100) / 100 * (TRAFFIC.near - BORN_CLEAR)', '  const ring = TRAFFIC.near * 2.5'),
 ('police re-find you the moment they arrive', 'src/crime.js', 'const c = g.seenAt || g.player', 'const c = g.player'),
 ('a car drives through you on foot', 'src/life.js', 'moved += separate(p, c, bumpRadius(c.body) + .5)', 'moved += 0'),
 ('you can walk into the sea',   'src/world.js', "surfaceAt(x, z) === 'water' && surfaceAt(wasX, wasZ) !== 'water'", 'false'),
 ('the block pitch forgets the pavements', 'src/world.js', 'TOWN.pitchX = TOWN.block + TOWN.road + TOWN.pave * 2', 'TOWN.pitchX = TOWN.block + TOWN.road'),
 ('the clock runs while the map is open', 'src/main.js', 'const frozen = inGarage || mapOpen || menuOpen || document.hidden', 'const frozen = false'),
 ('the street lamps never come on', 'src/props.js', 'LAMP.pool.opacity = dusk * .55', 'LAMP.pool.opacity = 0'),
 ('lit windows stay the colour of glass', 'src/props.js', 'if (windowLit) windowLit.color.setRGB(', 'if (false) windowLit.color.setRGB('),
 ('a sprint route is clamped at the shore', 'src/sprint.js', 'dir = (dir + 2) % 4 }\n    if (cz > halfD', 'dir = dir }\n    if (cz > halfD'),
 ('the game is drawn at the wrong scale', 'src/view.js', 'export const PPM   = 8', 'export const PPM   = 5'),
 ('a chase record counts from the first police car', 'src/crime.js', 'const lasted = g.heatSince != null ? g.t - g.heatSince : 0', 'const lasted = g.t'),
 ('traffic stays afloat on the sea', 'src/life.js', "if (surfaceAt(c.x, c.z) === 'water') { c.live = false; c.g.visible = false; continue }", 'if (false) { continue }'),
 ('pedestrians ignore walls entirely', 'src/life.js', 'if (wallFn) { const push = wallFn(w.x, w.z, .4); if (push) { w.x += push[0]; w.z += push[1] } }', 'if (false) { }'),
 ('you can only steal traffic, not police', 'src/main.js', 'carNear(foot.x, foot.z, [traffic, police, parked, left])', 'carNear(foot.x, foot.z, [traffic])'),
 ('a shop sign has no word on it', 'src/props.js', "  if (!put(shop.name, 2, col)) put(shop.trade, 2, col)", '  // no name'),
 ('a car turns as sharply at 30 as at 2', 'src/car.js', 'turnAt: v => Math.min(1, v / 6) * (1 - .45 * Math.min(1, Math.max(0, (v - 12) / 24))),', 'turnAt: v => 1,'),
 ('a chop shop drop is next door',  'src/jobs.js', 'const MIN_DRIVE = 95', 'const MIN_DRIVE = 5'),
 ('a person on a car centre is skipped', 'src/car.js', 'const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0', 'if (d < 1e-4) return 0\n  const ux = dx / d, uz = dz / d'),
 ('walkers never turn the corner', 'src/life.js', '        w.a += (n2 & 1 ? 1 : -1) * Math.PI / 2', 'w.a += 0'),
 # the older checks, written before mutation-testing each one became the habit here. Forty-four
 # of eighty-eight had never been tripped by anything in this file; these are the first of them.
 ('upgrades compound when re-applied', 'src/garage.js', 'DRIVE.power    = BASE.power    * eng.power', 'DRIVE.power    = DRIVE.power    * eng.power'),
 ('every car body drives the same', 'src/car.js', 'drive: { power: .87,  topSpeed: .90, grip: 1.06 } },', 'drive: { power: 1,    topSpeed: 1,   grip: 1    } },'),
 ('five stars sends the same car as one', 'src/crime.js', 'export const UNIT_AT = [0, 0, 0, 1, 1, 1, 1]', 'export const UNIT_AT = [0, 0, 0, 0, 0, 0]'),
 ('a building has one floor, always', 'src/world.js', '  const floors = span[0] + (n >>> 3) % (span[1] - span[0] + 1)', '  const floors = 1'),
 ('the shipped tuning is not frozen', 'src/car.js', 'export const BASE_DRIVE = Object.freeze({ ...PLAYER_DRIVE })', 'export const BASE_DRIVE = PLAYER_DRIVE'),
 ('police drive on your upgrades', 'src/crime.js', 'p.tune = tune', 'p.tune = null'),
 ('two sprint gates can share a spot', 'src/sprint.js', 'if (!clean.some(q => Math.hypot(q.x - p.x, q.z - p.z) < TOWN.pitchX * .5)) clean.push(p)', 'clean.push(p)'),
 ('wrecking the car costs nothing', 'src/jobs.js', 'dmgPenalty: 420,', 'dmgPenalty: 0,'),
 ('every district is the same colour on the map', 'src/world.js', "{ name: 'THE STRIP', lit: 2, map: '#d6568f',", "{ name: 'THE STRIP', map: '#d98b4a',"),
 ('a returning player is coached again', 'src/coach.js', 'return { at: skip ? COACH.length : 0, since: null, done: !!skip }', 'return { at: 0, since: null, done: false }'),
 # NOT the tune objects - those are built at module load, when DRIVE still holds the shipped
 # values, so pointing them at DRIVE changes nothing. What matters is what stepPolice hands to
 # stepCar every frame.
 ('police drive on the player\'s live tuning', 'src/crime.js',
  [('BASE_DRIVE, bumpRadius, separate }', 'BASE_DRIVE, DRIVE, bumpRadius, separate }'),
   ('dt, p.tune || CRUISER)', 'dt, DRIVE)')]),
 ('you can deliver a car on foot', 'src/jobs.js', 'if (!inCar) return null', 'if (false) return null'),
 # one-off mutations from when these checks were written, made permanent. A check proved once is
 # a check proved once; the sweep is what proves it on every run.
 ('the town is rebuilt on top of itself', 'src/world.js', '  SOLID.clear()\n', ''),
 ('the road test rounds to the pitch again', 'src/world.js', 'export const roadAtX = x => Math.abs(x - nearRoadX(x)) < TOWN.road / 2', 'export const roadAtX = x => Math.abs(x - Math.round(x / TOWN.pitchX) * TOWN.pitchX) < TOWN.road / 2'),
 ('a dead export comes back',   'src/view.js', 'export const YAW   = 32 * Math.PI / 180', 'export const YAW   = 32 * Math.PI / 180\nexport const UNUSED_BY_ANYONE = 1'),
 ('the lighting is unexported', 'src/props.js', 'export function applyLights', 'function applyLights'),
 ('every car is the same size to collide with', 'src/car.js', 'export const bumpRadius = key => bodyOf(key).len * 0.381', 'export const bumpRadius = () => 1.6'),
 ('the shove goes back to a literal', 'src/life.js', 'const shoveFor = c => bumpRadius(c.body) + .4', 'const shoveFor = () => 2.0'),
 ('the traffic pool is too small to fill an order', 'src/life.js', '  count: 22,', '  count: 7,'),
 ('the stub stops telling colours apart', 'tools/stub-three.mjs', '  toString() {', '  toStringDISABLED() {'),
 ('mix goes back to a signed shift', 'src/pixels.js', 'return (n ^ (n >>> 16)) >>> 0', 'return (n ^ (n >>> 16)) >> 0'),
 ('a paint has no name',        'src/jobs.js',   "'PURPLE', 'WHITE', 'BLACK', 'TEAL', 'PINK',", "'PURPLE', 'WHITE', 'BLACK', 'TEAL',"),
 ('the shop never asks for a shape', 'src/jobs.js', 'const BODY_ODDS = 38', 'const BODY_ODDS = 0'),
 # NOT widening TOWN.overX: the drawing and surfaceAt both read it, so the island simply gets
 # bigger and nothing is wrong. The regression is the two DISAGREEING.
 ('surfaceAt claims land that is not drawn', 'src/world.js', "if (Math.abs(x) > halfW + TOWN.overX) return 'water'", "if (Math.abs(x) > halfW + TOWN.overX + 40) return 'water'"),
 ('a walker shadow writes the sun out by hand', 'src/crime.js', '  const sh = walkerShadow()', '  const sh = new T.Mesh(new T.PlaneGeometry(.9, 4.4), shadowMat)\n  sh.rotation.z = -Math.atan2(.62, .78)'),
 ('a long spoken line never drops to a smaller font', 'src/hud.js', '    const scale = textWidth(g.say, 2) + SAY_PAD * 2 <= WIDTH ? 2 : 1', '    const scale = 2'),
 ("the player's own car never shows smoke", 'src/wreck.js', '  plume.visible = on && car.live !== false', '  plume.visible = on && car.live'),
 ('the HUD is never handed the mission objective', 'src/main.js', '    missionHint: G.missionHint, atGiver: G.atGiver, giverPrompt: G.giverPrompt,', '    atGiver: G.atGiver, giverPrompt: G.giverPrompt,'),
 ('the HUD is never handed the cooling clock', 'src/main.js', '    cool: G.cool, districts: DISTRICTS })', '    districts: DISTRICTS })'),
 ('the HUD has its own idea of the default weapon', 'src/hud.js', '    const cur = weaponOf(g.weapon).name   // the module\'s own fallback, not a second guess', '    const cur = (WEAPONS.find(w2 => w2.key === g.weapon) || WEAPONS[0]).name'),
 ('an unknown weapon falls back to the first in the list', 'src/guns.js', '  WEAPONS.find(w => w.key === key) || WEAPONS.find(w => w.key === DEFAULT_WEAPON) || WEAPONS[0]', '  WEAPONS.find(w => w.key === key) || WEAPONS[0]'),
 ('a district with lit 1 goes pitch black', 'src/world.js', 'export const litDivisor = d => Math.max(2, (d && d.lit) || 4)', 'export const litDivisor = d => (d && d.lit) || 4'),
 ('every district builds the same heights', 'src/world.js', '  const span = (dist && dist.floors) || [1, 3]', '  const span = [1, 3]'),
 ('every car shape is equally common', 'src/car.js', '    at -= (b.common ?? 1)', '    at -= 1'),
 ('the traffic ignores the rarity weights', 'src/life.js', '    const body = i === WALKERS.rarest ? rarestBody() : bodyByWeight(mix(i, 17, 5))', '    const body = BODIES[(i * 3 + (i >> 2)) % BODIES.length]'),
 ('the dropped load forgets the plane speed', 'src/plane.js', '    vx: Math.sin(plane.a) * plane.v,', '    vx: 0,'),
 ('the lead is the same at any speed', 'src/plane.js', '  const v = plane.v ?? PLANE.speed', '  const v = PLANE.speed'),
 ('a missed drop counts as a hit', 'src/missions.js', '      if (miss <= s.r) return advance(g, m, run, t, scene, null)', '      return advance(g, m, run, t, scene, null)'),
 ('the plane never gets off the water', 'src/plane.js', '  const want = p.v >= PLANE.liftAt ? PLANE.height : 0', '  const want = 0'),
 ('the flying job is offered before the rent', 'src/missions.js', "  if (m.needs && !(g.missionsDoneIds || []).includes(m.needs)) return null", '  if (false) return null'),
 ('the camera aims away from a flying thing', 'src/view.js', '  return { x: x - Math.sin(yaw) * k, z: z - Math.cos(yaw) * k }', '  return { x: x + Math.sin(yaw) * k, z: z + Math.cos(yaw) * k }'),
 ('the camera ignores height entirely', 'src/view.js', '  const k = (y || 0) / Math.tan(pitch)', '  const k = 0'),
 ('the town is one body shape repeated', 'src/people.js', "  const grid = (SHAPES.find(s2 => s2.key === look.shape) || SHAPES[0]).blank", '  const grid = SHAPES[0].blank'),
 ('a shirtless outfit gets a default shirt', 'src/people.js', "    shirt: fit.shirt || skin,     // no shirt means skin: that is his tank top", "    shirt: fit.shirt || '#8a8f98',"),
 ('a hat no longer covers the hair', 'src/people.js', "    crown: fit.hat || fit.hair || skin,", '    crown: fit.hair || fit.hat || skin,'),
 ('everyone in town wears the same outfit', 'src/people.js', 'export const outfitFor = n => OUTFITS[n % OUTFITS.length]', 'export const outfitFor = n => OUTFITS[0]'),
 ('cars snap round corners instead of curving', 'src/life.js', '  const step = (TURN.speed * dt) / tn.r           // radians of arc covered this frame', '  const step = Math.PI / 2'),
 ('left and right turns use the same radius', 'src/life.js', 'export const turnRadius = sign => sign > 0 ? TURN.right : TURN.left', 'export const turnRadius = sign => TURN.right'),
 ('the arc bends the wrong way', 'src/life.js', '  const cx = c.x + (fz * sign) * r', '  const cx = c.x + (-fz * sign) * r'),
 ('only the end of a turn is checked for road', 'src/life.js', '        const clear = !taken && turnPath(c, want).every(p => onRoad(p.x, p.z))', '        const clear = !taken && onRoad(endX, endZ)'),
 ('the outline threshold is back where nothing shows', 'src/view.js', 'const OUTLINE_THRESH = 0.0010', 'const OUTLINE_THRESH = 0.0160'),
 ('the outline is a tint instead of black', 'src/view.js', '    gl_FragColor = vec4(mix(col.rgb, vec3(0.0), edge), col.a);', '    gl_FragColor = vec4(mix(col.rgb, vec3(0.0), edge * 0.5), col.a);'),
 ('the outline pass keeps no depth', 'src/view.js', '  target.depthTexture = new T2.DepthTexture(w, h)', '  target.depthTexture = null'),
 ('the frame skips the outline pass', 'src/main.js', '    gl.setRenderTarget(outline.target)', '    gl.setRenderTarget(null)'),
 ('the building kind ignores the street it stands on', 'src/world.js', '  const onMain = Math.abs(z - highwayZ) < FRONTAGE', '  const onMain = false'),
 ('every street is the main street', 'src/world.js', 'export const FRONTAGE = 26      // metres either side of the highway that count as its frontage', 'export const FRONTAGE = 9999'),
 ('the main street is shops the whole way down', 'src/world.js', '    return r < 7 ? (r & 1) : (r === 9 ? 3 : 4)', '    return r & 1'),
 ('cooling drops the star but not the points', 'src/crime.js', '      g.heat = WANTED.stars[dropTo]', '      g.heat = g.heat'),
 ('a mission can be taken while one is running', 'src/missions.js', '  if (!m || g.mission) return null', '  if (!m) return null'),
 ('the police shoot from any distance', 'src/guns.js', 'export const inPoliceRange = d => d <= POLICE_REACH', 'export const inPoliceRange = d => true'),
 ('you can step out of a plane in mid-air', 'src/plane.js', '  (plane.y ?? 0) <= PLANE.onWater && !overWater', '  true'),
 ('a destroyed car still takes blast damage', 'src/wreck.js', "    if (o === car || !o.live || o.burn === GONE) continue", '    if (o === car) continue'),
 ('walkers can be run down at a standstill', 'src/main.js', '  if (inCar && Math.abs(me.v) > WANTED.runDown) {', '  if (inCar) {'),
 ('the shotgun fires one pellet', 'src/guns.js', '  const n = w.pellets || 1', '  const n = 1'),
 ('a downed walker can be hit again', 'src/guns.js', '        if (o === b.from || o.live === false || o.down) continue', '        if (o === b.from || o.live === false) continue'),
 ('a punch reaches across the street', 'src/guns.js', "    if (Math.hypot(o.x - tipX, o.z - tipZ) > w.range) continue", '    if (false) continue'),
 ('knockDown fells somebody still standing', 'src/guns.js', '  if (!target || (target.hp ?? 100) > 0 || target.down) return false', '  if (!target) return false'),
 ('the wheel picks a weapon that does not exist', 'src/guns.js', '  return ((Math.round(a / step) % count) + count) % count', '  return Math.round(a / step)'),
 ('a mission step advances twice from one arrival', 'src/missions.js', '  run.step++', '  run.step += 2'),
 ('the plane climbs for ever', 'src/plane.js', '  p.v = Math.max(0, Math.min(PLANE.speed, p.v))', '  p.v = Math.max(0, p.v)'),
 ('a turn can begin while one is running', 'src/life.js', '    if (!c.turn && Math.abs(ahead - here) < 2.2) {', '    if (Math.abs(ahead - here) < 2.2) {'),
 ('the arc sweeps past a quarter circle', 'src/life.js', '  tn.swept = Math.min(Math.PI / 2, tn.swept + step)', '  tn.swept = tn.swept + step'),
 ('a person with no outfit still builds', 'src/people.js', '  return buildFrom(outfitFor(n), pick(SKIN, n >>> 17), n)', '  return buildFrom(outfitFor(0), pick(SKIN, n >>> 17), n)'),
 ('the outline reads colour instead of depth', 'src/view.js', '    return texture2D(tDepth, uv).x;', '    return texture2D(tDiffuse, uv).r;'),
 ('a building ignores its district floors', 'src/world.js', '  const floors = span[0] + (n >>> 3) % (span[1] - span[0] + 1)', '  const floors = span[1]'),
 ('the sixth star sends no more cars than the fifth', 'src/crime.js', '  perStar: [0, 1, 2, 3, 4, 5, 7],   // police cars that come for each level', '  perStar: [0, 1, 2, 3, 4, 5, 5],'),
 ('a shoved car never finds its lane again', 'src/life.js', '      const pull = Math.min(1, dt * LANE_PULL)', '      const pull = 0'),
 ('finished missions are not saved', 'src/main.js', '      missions: G.missionsDoneIds || [], weapon: G.weapon || null,', '      weapon: G.weapon || null,'),
 ('finished missions are never read back', 'src/main.js', '  missionsDoneIds: saved.missions, weapon: saved.weapon || DEFAULT_WEAPON }', '  weapon: saved.weapon || DEFAULT_WEAPON }'),
 ('a corrupt save can inject a mission list', 'src/save.js', '  missions: { read: v => Array.isArray(v) ? v.filter(x => typeof x === \'string\') : [],', '  missions: { read: v => v || [],'),
 ('the player stays in a car that blew up', 'src/main.js', '        if (inCar) act()', '        if (false) act()'),
 ('the runner drives into the sea', 'src/missions.js', "  if (surfaceAt(truck.x + Math.sin(truck.a) * LOOK, truck.z + Math.cos(truck.a) * LOOK) === 'water') {", '  if (false) {'),
 ('the runner never eases off', 'src/missions.js', '  const speed = gap > CHASE.slackAt ? CHASE.speed * CHASE.slack : CHASE.speed', '  const speed = CHASE.speed'),
 ('the seaplane step is pinned to the pier', 'src/missions.js', '  if (step && step.atPlane && g && g.planeAt) return { x: g.planeAt.x, z: g.planeAt.z }', '  if (false) return null'),
 ('the game never says where the plane is', 'src/main.js', '  G.planeAt = { x: plane.x, z: plane.z }', '  G.planeAt = null'),
 ('you can step out of a seaplane onto the open sea', 'src/plane.js', '  (plane.y ?? 0) <= PLANE.onWater && !overWater', '  (plane.y ?? 0) <= PLANE.onWater'),
 ('the game never asks what is under the plane', 'src/main.js', "    const wet = surfaceAt(flown.x, flown.z) === 'water'", '    const wet = false'),
 ('the sugar drop is aimed at a lawn in town', 'src/missions.js', 'const BEACH = { x: -250, z: 285 }', 'const BEACH = { x: -26, z: -40 }'),
 ('the falling load is never drawn', 'src/main.js', '  stepPack(packMesh, G.mission && G.mission.pkg)', '  stepPack(packMesh, null)'),
 ('the mission objective is not on the map', 'src/hud.js', '  if (g.missionMark) {', '  if (false) {'),
 ('the HUD is never handed the mission marker', 'src/main.js', '    hitMark: G.hitMark, missionMark: G.missionMark,', '    hitMark: G.hitMark,'),
 ('a field is worked out every frame and never read', 'src/main.js', '  G.aimSx = AIM.sx; G.aimSy = AIM.sy; G.onFoot = !inCar', '  G.aimSx = AIM.sx; G.aimSy = AIM.sy; G.onFoot = !inCar; G.unusedThing = 1'),
 ('the ice cream truck is a plain white van', 'src/missions.js', '  const mesh = dressAsIceCreamTruck(buildCar(TRUCK.paint, body), body)', '  const mesh = buildCar(TRUCK.paint, body)'),
 ('there is nobody at Brian\'s door', 'src/missions.js', '  scene.add(brian)', '  void brian'),
 ('the trailer park pickup is in another district', 'src/missions.js', 'const SUGAR = { x: 292, z: 34 }', 'const SUGAR = { x: -70, z: 46 }'),
 ('fly it south sends you north', 'src/missions.js', 'const BEACH = { x: -250, z: 285 }', 'const BEACH = { x: 0, z: -285 }'),
 ('the light is a smooth gradient again', 'src/pixels.js', '  t.magFilter = T.NearestFilter      // the point of the whole thing: no blending between steps', '  t.magFilter = T.LinearFilter'),
 ('the bands collapse to two tones', 'src/pixels.js', '  const S = [84, 214, 241]', '  const S = [84, 241, 241]'),
 ('a wall drops out of the lit band', 'src/pixels.js', '  const steps = [0, 0, 1, 1, 2, 2, 2, 2]', '  const steps = [0, 0, 0, 1, 1, 1, 2, 2]'),
 ('a door opens the same distance whatever the car', 'src/crime.js', 'export const doorReach = key => bumpRadius(key) + DOOR_GAP', 'export const doorReach = key => 3.6'),
 ('the exotic is as common as anything else', 'src/car.js', "name: 'EXOTIC', want: 'SOMETHING EXOTIC', common: 1,", "name: 'EXOTIC', want: 'SOMETHING EXOTIC', common: 8,"),
 ('the rarest car may not exist at all this session', 'src/life.js', '    const body = i === WALKERS.rarest ? rarestBody() : bodyByWeight(mix(i, 17, 5))', '    const body = bodyByWeight(mix(i, 17, 5))'),
 ('the harbour is built inland', 'src/props.js', 'export const HARBOUR = { x: 515, z: 0, run: 110, shops: 5 }', 'export const HARBOUR = { x: 300, z: 0, run: 110, shops: 5 }'),
 ('the harbour has one shop, not a row', 'src/props.js', 'export const HARBOUR = { x: 515, z: 0, run: 110, shops: 5 }', 'export const HARBOUR = { x: 515, z: 0, run: 110, shops: 1 }'),
 ('nobody ever crosses the road', 'src/life.js', 'export const CROSS = { span: 13, chance: 11, give: 26 }', 'export const CROSS = { span: 13, chance: 0, give: 26 }'),
 ('a crossing never ends', 'src/life.js', '      else if (w.cross.went > CROSS.give) w.cross = null', '      else if (false) w.cross = null'),
 ('the police drive into the sea', 'src/crime.js', "    if (surfaceAt(p.x, p.z) === 'water') {", '    if (false) {'),
 ('the watchdog calls the sixth star a fault', 'src/watch.js', '    if (g.wanted < 0 || g.wanted > maxWanted) note(`the wanted level left 0-${maxWanted}`)', '    if (g.wanted < 0 || g.wanted > 5) note(`the wanted level left 0-5`)'),
 ('the watchdog ignores the plane', 'src/watch.js', "      if (g.plane.y < -1) note('the plane is below the ground')", '      void 0'),
 ('the watchdog ignores a mission with nowhere to go', 'src/watch.js', "    if (g.mission && g.missionHint && !g.missionMark) note('a mission is running with nowhere to go')", '    void 0'),
 ('a body order reads as a noun glued to a noun', 'src/jobs.js', '    return b ? (b.want || b.name) : \'A CAR\'', "    return (b ? b.name : 'CAR') + ' CAR'"),
 ('the pool is smaller than the rules ask for', 'src/crime.js', 'export const POLICE_POOL = Math.max(...WANTED.perStar)', 'export const POLICE_POOL = 6'),
 ('a paint has no name to ask for it by', 'src/jobs.js', "  'RED', 'ORANGE', 'YELLOW', 'GREEN', 'BLUE',", "  'RED', 'ORANGE', 'YELLOW', 'GREEN',"),
 ('a star level has no points threshold', 'src/crime.js', '  stars: [0, 12, 36, 72, 120, 180, 260],', '  stars: [0, 12, 36, 72, 120, 180],'),
 ('the load falls instantly, so no lead is needed', 'src/plane.js', 'export const fallTime = (h = PLANE.height, g = PLANE.gravity) => Math.sqrt(2 * h / g)', 'export const fallTime = (h = PLANE.height, g = PLANE.gravity) => 0.01'),
 ('the streets have no parked cars', 'src/life.js', 'const PARKED = { count: 170, apart: 7.5 }', 'const PARKED = { count: 0, apart: 7.5 }'),
 ('parked cars stand in the carriageway', 'src/life.js', '    if (onRoad(x, z)) continue                       // the kerb, not the carriageway', '    if (false) continue'),
 ('a district has one roof repeated', 'src/world.js', "roof: ['#995847', '#965643', '#8d5c49', '#8d949c', '#c4b9a4', '#5f7a95', '#6e7a6a'] },", "roof: ['#995847', '#965643', '#8d5c49'] },"),
 ('every frontage end is a street lamp again', 'src/props.js', '      const ends = i === 0 || (i === count - 1 && ((n >>> 17) & 1) === 0)', '      const ends = i === 0 || i === count - 1'),
 ('the streets go back to bins instead of trees', 'src/props.js', '              : what < 15 ? tree(n)', '              : what < 9 ? tree(n)'),
 ('every building is the same size again', 'src/world.js', "        const fit = kind0 === 2 ? { w: .58, d: .68 }        // house: small, on the back streets", "        const fit = kind0 === 2 ? { w: 1, d: 1 }"),
 ('parked cars stand on the grass verge', 'src/life.js', '    scene.add(drive)', '    void drive'),
 ('the back yards are bare lawn', 'src/props.js', '  const many = YARD.least + (n0 >>> 5) % (YARD.most - YARD.least + 1)', '  const many = 0'),
 ('the yards fill with alphaTest quads', 'src/props.js', '    const g = what < YARD.treeIn ? tree(n) : hedge(n, 2 + (n >>> 23) % 3)', '    const g = tree(n)'),
 ('cars have no lights', 'src/car.js', "  slab(g, 0, low + .30, len * .49, wide * .74, .20, .10, '#f6efd8')", '  void 0'),
 ('every car carries four lamp meshes again', 'src/car.js', "  slab(g, 0, low + .30, -len * .49, wide * .74, .20, .10, '#c4342f')", "  slab(g, -wide*.3, low + .30, -len * .49, wide * .3, .20, .10, '#c4342f')\n  slab(g, wide*.3, low + .30, -len * .49, wide * .3, .20, .10, '#c4342f')"),
 ('a district has one wall colour repeated', 'src/world.js', "wall: ['#cbc6bd', '#c9c4bb', '#c9c5be', '#c6c2c6', '#cbc0b4', '#bfc4bc'],", "wall: ['#cbc6bd', '#c9c4bb', '#c9c5be'],"),
 ('the stucco drifts away from the colour match', 'src/world.js', "wall: ['#c9c6be', '#c8c4bc', '#c7c3bc', '#c4c6c0', '#cbc1b8', '#c1c3c7'],", "wall: ['#9c968e', '#98948c', '#97938c', '#94968f', '#9b9188', '#919397'],"),
 ('the camera stops leading the car', 'src/main.js', "  const look = groundAimFor(who.x + (who.vx || 0) * .45 + sh.x,\n                            who.z + (who.vz || 0) * .45 + sh.z, who.y || 0)", '  const look = groundAimFor(who.x + sh.x, who.z + sh.z, who.y || 0)'),
 ('the kerbs have no mailboxes', 'src/props.js', '              : what < 19 ? mailbox(n)', '              : what < 19 ? bin(n)'),
 ('the gardens have no fences', 'src/props.js', '  if (district && fencedDistrict(district.name)) {', '  if (false) {'),
 ('downtown gets fenced too', 'src/props.js', "const fencedDistrict = name => name !== 'DOWNTOWN' && name !== 'THE STRIP'", 'const fencedDistrict = name => true'),
 ('the see-through silhouette is drawn in front, not behind', 'src/view.js', '    depthFunc: T2.GreaterDepth,   // only where something is IN FRONT', '    depthFunc: T2.LessEqualDepth,'),
 ('the silhouette is too dark to read on a pale wall', 'src/view.js', 'const GHOST = { lift: 1.35, least: .55 }', 'const GHOST = { lift: 1.0, least: 0 }'),
 ('the body is painted flat, with no shades', 'src/people.js', 'const LIT = 1.22, DIM = .72', 'const LIT = 1, DIM = 1'),
 ('the player on foot goes back to being boxes', 'src/crime.js', '  const g = buildHero()', "  const g = new T.Group(); g.add(new T.Mesh(new T.BoxGeometry(.5,.95,.4), solid(T, { color: '#f0e9d8' })))"),
 ('shop signs are drawn at the old scale and blown up', 'src/props.js', '  const px = Math.max(28, Math.round(w * PPM))', '  const px = Math.max(28, Math.round(w * 5))'),
 ('every shop in town has the same name', 'src/props.js', '  const shop = pick(SIGN_SHOPS, n >>> 3)', '  const shop = SIGN_SHOPS[0]'),
 ('every model shares one paint palette', 'src/car.js', 'export const paintsFor = key => (BODIES.find(b => b.key === key) || {}).paint || PAINT', 'export const paintsFor = key => PAINT'),
 ('traffic ignores its model palette', 'src/life.js', '    const coats = paintsFor(body.key)', '    const coats = PAINT'),
 ('a taxi has no roof sign', 'src/car.js', '  if (body.roofSign) {', '  if (false) {'),
 ('a taxi is not always yellow', 'src/car.js', '    paint: [P.gold],', '    paint: [P.gold, P.blue, P.green],'),
 ('the canvas is stretched to the window again', 'src/view.js', '  const k = scaleOf(window.innerWidth || WIDTH, window.innerHeight || HEIGHT)', '  const k = (window.innerWidth || WIDTH) / WIDTH'),
 ('people are born in shot', 'src/life.js', '      if (Math.hypot(w.x - px, w.z - pz) < BORN_CLEAR) continue', '      if (false) continue'),
 ('cars are born in shot', 'src/life.js', '  if (Math.hypot(c.x - px, c.z - pz) < BORN_CLEAR) return', '  if (false) return'),
 ('a shadow is the same shape whatever casts it', 'src/props.js', '  const across = Math.abs(w * sz) + Math.abs(d * sx)', '  const across = (w + d) * .4'),
 ('the town\'s shadows stop being merged into one mesh', 'src/world.js', '  beginShadows()', '  // no batch'),
 ('the props keep their own shadow meshes', 'src/world.js', '  mergeLooseShadows(scene)', '  // left loose'),
 ('a shadow built from nothing passes silently', 'src/props.js', '  if (!(w > 0) || !(d > 0) || !(h >= 0)) throw new Error(`shadow(${w}, ${d}, ${h}) is not a size`)', '  if (false) throw new Error()'),
 ('merging the shadows throws the buildings away', 'src/props.js', '  batch.on = true\n  for (const m of loose) {', '  beginShadows()\n  for (const m of loose) {'),
 ('tree sprites do not turn to the camera', 'src/props.js', '  m.rotation.y = YAW', '  m.rotation.y = 0'),
 ('tree sprites are not tilted to the view', 'src/props.js', '  m.rotation.x = -(Math.PI / 2 - PITCH)', '  m.rotation.x = 0'),
 ('the weapon wheel stops the world dead', 'src/main.js', "(G.wheel ? WHEEL.slow : 1)", '(G.wheel ? 0 : 1)'),
 ('the wheel has no dead centre', 'src/guns.js', '  if (Math.hypot(dx, dy) < dead) return null', '  if (false) return null'),
 ('a module uses three without declaring it', 'src/guns.js', "const T = window.THREE", 'const T_UNUSED = window.THREE'),
 ('the screen shake never reaches the camera', 'src/main.js', '  const sh = shakeOffset(G, now)', '  const sh = { x: 0, z: 0 }'),
 ('the shake never fades', 'src/guns.js', '  g.shake = Math.max(0, g.shake - SHAKE.decay * dt * (g.shake / SHAKE.max + .35))', '  g.shake = g.shake'),
 ('the gun follows the cursor instead of sixteen directions', 'src/guns.js', '  const snapped = snapAim(aim)', '  const snapped = aim'),
 ('there are thirty-two aim directions, not sixteen', 'src/guns.js', 'export const AIMS = 16', 'export const AIMS = 32'),
 ('a bullet steps once a frame and jumps through people', 'src/guns.js', '    const slices = 4', '    const slices = 1'),
 ('a bullet carries on through whoever it hits', 'src/guns.js', '        b.live = false\n        hits.push({ target: o, x: b.x, z: b.z, dmg: b.dmg })', '        hits.push({ target: o, x: b.x, z: b.z, dmg: b.dmg })'),
 ('a bullet flies for ever', 'src/guns.js', '    if (b.left <= 0) { b.live = false; continue }', '    if (false) { b.live = false; continue }'),
 ('the police open fire at one star', 'src/guns.js', 'const POLICE_DRAW_AT = 3', 'const POLICE_DRAW_AT = 1'),
 ('a shooter can shoot themselves', 'src/guns.js', '        if (o === b.from || o.live === false || o.down) continue', '        if (o.live === false || o.down) continue'),
 ('every gun fires as fast as you can click', 'src/guns.js', '  return t - (shooter.lastShot ?? -99) >= 1 / w.rate', '  return true'),
 ('a smoking car is not slowed at all', 'src/wreck.js', "export const speedFactor = c => (c.burn === SMOKING || c.burn === BURNING) ? BURN.limp : 1", 'export const speedFactor = c => 1'),
 ('a car catches fire with health to spare', 'src/wreck.js', '  if (hp <= 0) return ignite(c, t)', '  if (hp <= 40) return ignite(c, t)'),
 ('the fuse never runs out', 'src/wreck.js', '  if (t < car.fuseAt) return null', '  if (true) return null'),
 ('a blast never spreads the fire', 'src/wreck.js', '    if ((o.hp ?? 100) <= BURN.chainAt) { ignite(o, t); caught.push(o) }', '    if (false) { ignite(o, t); caught.push(o) }'),
 ('the blast hurts everything the same wherever it stands', 'src/wreck.js', '    const near = 1 - d / BURN.blast                 // 1 at the centre, 0 at the edge', '    const near = 1'),
 ('a repaired car stops burning', 'src/wreck.js', "  if (c.burn === GONE || c.burn === BURNING) return c.burn", '  if (c.burn === GONE) return c.burn'),
 ('the truck runs at a speed that is not a number', 'src/missions.js', '  speed: 13.5,', '  speed: [7, 13],'),
 ('the truck runs toward you instead of away', 'src/missions.js', '  const away = Math.atan2(truck.x - player.x, truck.z - player.z)', '  const away = Math.atan2(player.x - truck.x, player.z - truck.z)'),
 ('a truck that gave up keeps running', 'src/missions.js', '  if (!truck || !truck.live || !truck.fleeing) return truck', '  if (!truck || !truck.live) return truck'),
 ('a long scrape counts as a ram every frame', 'src/missions.js', '    if (near && !run.touching) {', '    if (near) {'),
 ('the chase ends on the first touch', 'src/missions.js', '      if (run.hits >= s.hits) {', '      if (run.hits >= 1) {'),
 ('a finished mission pays nothing', 'src/missions.js', '    g.money += m.pay', '    g.money += 0'),
 ('every mission step advances without going anywhere', 'src/missions.js', '    if (Math.hypot(p.x - s.x, p.z - s.z) > s.r) return null', '    if (false) return null'),
 ('the sixth star cools like any other', 'src/crime.js', '  if (g.wanted >= WANTED.never) g.cool = 0', '  if (false) g.cool = 0'),
 ('a crime is worth no points', 'src/crime.js', '  g.heat = (g.heat || 0) + worth', '  g.heat = (g.heat || 0)'),
 ('one star takes far more than twelve points', 'src/crime.js', '  stars: [0, 12, 36, 72, 120, 180, 260],', '  stars: [0, 99, 136, 172, 220, 280, 360],'),
 ('a sprint gate adds no time', 'src/sprint.js', '    s.until += SPRINT.perGate', '    s.until += 0'),
 ('a sprint pays the same however far you got', 'src/sprint.js', '  pay: 220,         // per gate, on finishing', '  pay: 0,         // per gate, on finishing'),
 ('the grass changes and the README does not', 'src/pixels.js', "grass:    ['#5f8a45'", "grass:    ['#2f5a25'"),
 ('shadows sit inside the kerb, not under it', 'src/props.js', 'export function shadow(group, w, d, h, y = .34)', 'export function shadow(group, w, d, h, y = .17)'),
 ('walker shadows sink under the kerb', 'src/props.js', "  sh.position.set(SUN.x * 2.2, .34, SUN.z * 2.2)", "  sh.position.set(SUN.x * 2.2, .04, SUN.z * 2.2)"),
 ('the frame gets wider and the HUD does not', 'src/view.js', 'export const WIDTH = 480, HEIGHT = 270', 'export const WIDTH = 520, HEIGHT = 270'),
 ('the first frame is lit by a stale literal', 'src/view.js', '  const noon = skyAt(12)', '  const noon = { sunCol: 0xfff1cf, sunPow: .55, ambCol: 0xbfd4ff, ambPow: .85 }'),
 ('the kerbs go back to three slots a side', 'src/props.js', "    const count = 5 + (mix(n0, side, 5) % 2)", "    const count = 3 + (mix(n0, side, 5) % 2)"),
 ('no tree is ever in flower', 'src/props.js', "  const col = (n >>> 6) % 11 === 3 ? pick(BLOOM, n >>> 9)", "  const col = (n >>> 6) % 11 === 999 ? pick(BLOOM, n >>> 9)"),
 ('the canopies go thin again', 'src/props.js', "  const wide = h * .95", "  const wide = h * .5"),
 ('the outline threshold drops back onto the speckle', 'src/view.js', "const OUTLINE_THRESH = 0.0010", "const OUTLINE_THRESH = 0.0002"),
 ('the wires are strung the wrong way down the street', 'src/world.js', "      g.rotation.y = Math.PI / 2", "      g.rotation.y = -Math.PI / 2"),
 ('the power line loses its wires', 'src/props.js', "  if (spanX || spanZ) {", "  if (false) {"),
 ('the shadows go back to cyan', 'src/props.js', "  color: 0x231f45, transparent: true, opacity: .26, depthWrite: false,", "  color: 0x1b2742, transparent: true, opacity: .26, depthWrite: false,"),
 ('a tree goes back into the blended queue', 'src/props.js', "    new T.MeshBasicMaterial({ map: treeTexture(col, (n >>> 11) & 15), transparent: false,", "    new T.MeshBasicMaterial({ map: treeTexture(col, (n >>> 11) & 15), transparent: true,"),
 ('a person goes back into the blended queue', 'src/people.js', "    new T.MeshBasicMaterial({ map: textureFor(fit, skin), transparent: false,", "    new T.MeshBasicMaterial({ map: textureFor(fit, skin), transparent: true,"),
 ('the silhouette goes back to being drawn last', 'src/view.js', "export const PASS = { ghost: 500, worn: 600 }", "export const PASS = { ghost: 900, worn: 0 }"),
 ('the worn thing stops being drawn after its own ghost', 'src/main.js', "  drawInPass(mesh, PASS.worn)", "  drawInPass(mesh, 0)"),
 ('a sprite ghosts to a rectangle again', 'src/view.js', "    if (!src || !src.map) return plain", "    if (true) return plain"),
 ('the ghost stops being refitted when you get out', 'src/main.js', "  if (worn !== ghostOf) fitGhost(worn, inCar ? me.paint : ON_FOOT_GHOST)", "  if (false) fitGhost(worn, inCar ? me.paint : ON_FOOT_GHOST)"),
 ('shadows fall towards the sun', 'src/props.js', "export const SUN = { x: -LIGHT.x / flat, z: -LIGHT.z / flat, long: flat / LIGHT.y }", "export const SUN = { x: LIGHT.x / flat, z: LIGHT.z / flat, long: flat / LIGHT.y }"),
 ('shadows go back to being drawn for a different sun', 'src/props.js', "export const SUN = { x: -LIGHT.x / flat, z: -LIGHT.z / flat, long: flat / LIGHT.y }", "export const SUN = { x: -LIGHT.x / flat, z: -LIGHT.z / flat, long: 2.35 }"),
 ('the scene hangs its sun somewhere of its own again', 'src/view.js', "  sun.position.set(LIGHT.x, LIGHT.y, LIGHT.z)", "  sun.position.set(-.5, 1, .35)"),
 ('shadows all point one fixed way', 'src/props.js', '  m.rotation.z = -Math.atan2(SUN.x, SUN.z)', '  m.rotation.z = 0'),
 ('traffic forgets which side of the road', 'src/life.js', '  if (dir === 0) return [0,  LANE]       // east', '  if (dir === 0) return [0, -LANE]       // east'),
 ('every car drives down the centre line', 'src/life.js', 'const LANE = TOWN.lane / 2', 'const LANE = 0'),
 ('plating stops reducing damage', 'src/garage.js', "  DAMAGE.scale   = BASE.scale    * pla.armour[L('plating')]", "  DAMAGE.scale   = BASE.scale"),
 ('upgrades stop climbing after level one', 'src/garage.js', "  const L = k => Math.max(0, Math.min(MAX_LEVEL, (levels && levels[k]) || 0))", "  const L = k => Math.min(1, Math.max(0, Math.min(MAX_LEVEL, (levels && levels[k]) || 0)))"),
 ('an engine upgrade does nothing', 'src/garage.js', "  DRIVE.power    = BASE.power    * eng.power[L('engine')]       * b.power", "  DRIVE.power    = BASE.power    * b.power"),
 ('tyres stop improving grip', 'src/garage.js', "  DRIVE.grip     = BASE.grip     * tyr.grip[L('tyres')]         * b.grip", "  DRIVE.grip     = BASE.grip     * b.grip"),
 ('an upgrade costs the same at every level', 'src/garage.js', 'export function priceOf(u, level) {', 'export function priceOf(u, level) {\n  return u.cost'),
 ('a wrecked car delivers for full price', 'src/jobs.js', '    (ORDER.pay - ORDER.dmgPenalty * dmg + ORDER.heatBonus * heat) * rate))', '    (ORDER.pay + ORDER.heatBonus * heat) * rate))'),
 ('a chase pays no bonus on delivery', 'src/jobs.js', '    (ORDER.pay - ORDER.dmgPenalty * dmg + ORDER.heatBonus * heat) * rate))', '    (ORDER.pay - ORDER.dmgPenalty * dmg) * rate))'),
 ('you can deliver on foot', 'src/jobs.js', '  if (!inCar) return null', '  if (false) return null'),
 ('the unlit panes go blue again', 'src/world.js', "windowTex('#253d4d', '#c9c2b2')", "windowTex('#3c5878', '#c9c2b2')"),
 ('the windows go back to one long stripe', 'src/pixels.js', 'export function windowTex(glass, frame, panes = 5)', 'export function windowTex(glass, frame, panes = 1)'),
 ('the window panes lose their frames', 'src/pixels.js', '  sh.x.fillRect(0, 1, 6, 2)', '  sh.x.fillRect(0, 0, 8, 4)'),
 ('no window ever lights up',   'src/world.js',  "export const WINDOW = { lit: new T.MeshBasicMaterial({ map: windowTex('#3c5878', '#c9c2b2') }) }", 'export const WINDOW = { lit: null }'),
 ('you cannot be arrested on foot', 'src/crime.js', 'if (g.wanted <= 0) { g.pinned = 0; return null }', 'if (g.wanted <= 0 || !g.inCar) { g.pinned = 0; return null }'),
 ('the town is built with a dice roll', 'src/world.js', '  const floors = span[0] + (n >>> 3) % (span[1] - span[0] + 1)', '  const floors = span[0] + Math.floor(Math.random() * (span[1] - span[0] + 1))'),

 ('a sound is renamed out from under main.js', 'src/audio.js', '    crunch(hard) {', '    smash(hard) {'),
 ('a phone pad is deleted',     'index.html',    'class="pad"', 'class="padX"'),
 ('the heat never cools',       'src/crime.js',  '  cool: 7.5,', '  cool: 1e9,'),
 ('a car door is out of reach', 'src/crime.js', 'export const DOOR_GAP = 2.0', 'export const DOOR_GAP = 1.0'),
 ('a check reads source with the comments in', 'tools/check.mjs', "  const main = codeOf('main.js')\n  const call = main.match", "  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')\n  const call = main.match"),
 # BOTH water guards, because either alone keeps the police dry - the retry loop finds land, and
 # the fallback drops the placement when it cannot. Disabling one proves nothing; disabling both
 # puts 493 of 9,600 police-frames in the sea.
 ('police are placed in the sea', 'src/crime.js',
  [("while (surfaceAt(px, pz) === 'water' && tries++ < 7) {", 'while (false && tries++ < 7) {'),
   ("if (surfaceAt(px, pz) === 'water') continue", 'if (false) continue')]),
 ('a banner the game prints is too long for the frame', 'src/main.js', "'ORDER MATCHED  DELIVER IT'", "'ORDER MATCHED - TAKE IT TO THE PAD MARKED ON YOUR MAP RIGHT NOW'"),
 ('a sprint route runs off the island', 'src/sprint.js', 'const halfW = TOWN.width / 2 - TOWN.pitchX, halfD = TOWN.depth / 2 - TOWN.pitchZ', 'const halfW = TOWN.width, halfD = TOWN.depth'),
 ('a constant names a consequence nobody reads', 'src/crime.js', '  runDown: 6,', '  heatPerCar: 1,\n  heatPerShout: 3,'),
 ('a banner uses a character the font lacks', 'src/main.js', "'IN THE DRINK  TAKE ANOTHER CAR'", "'IN THE DRINK & TAKE ANOTHER CAR'"),
 ('a second road test appears in life.js', 'src/life.js', 'const nearestX = nearRoadX', 'const onRoadInline = (x) => Math.abs(x) < TOWN.road / 2\nconst nearestX = nearRoadX'),
 ('the car model divides by a zero speed', 'src/car.js', 'const grip = (hand ? DRIVE.slideGrip : DRIVE.grip) * S.grip', 'const grip = (hand ? DRIVE.slideGrip : DRIVE.grip) * S.grip * ((c.v - c.v) / (c.v - c.v))'),
 ('a generator answers with nothing', 'src/world.js', 'export const districtAt = x => {', 'export const districtAt = x => {\n  if (x > 123 && x < 125) return undefined'),
 ('five stars sends no more cars than one', 'src/crime.js', 'perStar: [0, 1, 2, 3, 4, 5, 7]', 'perStar: [0, 1, 1, 1, 1, 1]'),
 ('a mix value is shifted with a signed >>', 'src/props.js', '(n >>> 9) % 5', '(n >> 9) % 5'),
 ('the order name comes from its own list', 'src/jobs.js', 'return PAINT_NAME[order.paint]', "return ['RED','ORANGE','YELLOW','GREEN','BLUE','PURPLE','WHITE','BLACK','TEAL','PINK'][order.paint]"),
 ('the grass shades spread far from the base', 'src/pixels.js', "grass:    ['#5f8a45', '#68964b', '#587d40', '#72a252'],", "grass:    ['#3a7a38', '#11ff00', '#003311', '#88ff88'],"),
 ('the ground speckle is turned off', 'src/pixels.js', 'export function grain(sh, x0, y0, w, h, cols, n, density = 0.5) {', 'export function grain(sh, x0, y0, w, h, cols, n, density = 0) {'),
 ('the camera looks from a different angle', 'src/view.js', 'const PITCH = 52 * Math.PI / 180', 'const PITCH = 20 * Math.PI / 180'),
 # NOT 'a car stops finding its lane'. Replacing nearestZ with the identity changes nothing
 # measurable: traffic stays 100% on the roads and every car sits exactly 2.20 m from a road
 # centre, the lane offset, over two minutes - the same as shipped. The turn-snap re-computes a
 # value the car already has. Dropped rather than defended; see the three outcomes in AGENTS.md.
 # hud.js had ONE mutation against it, and the HUD is what the player looks at every frame.
 ('the money readout runs off the right edge', 'src/hud.js', "text(x, money, WIDTH - w - 8, 10, '#a6ed6b', 2)", "text(x, money, WIDTH - 8, 10, '#a6ed6b', 2)"),
 ('the speed is always zero', 'src/hud.js', 'const mph = Math.round(Math.abs(g.speed) * 2.23694)', 'const mph = 0'),
 ('every wanted star reads as earned', 'src/hud.js', 'i < g.wanted && !(top && hide)', 'true'),
 ('the stars never blink while they cool', 'src/hud.js', '  const hide = cooling && Math.floor((g.t || 0) * BLINK_HZ) % 2 === 1', '  const hide = false'),
 ('the HUD shows one star fewer than you can earn', 'src/hud.js', '  const n = WANTED.max, sw = 9', '  const n = WANTED.max - 1, sw = 9'),
 ('the sprint clock loses its decimal', 'src/hud.js', 'const c = g.clock.toFixed(1)', 'const c = String(Math.round(g.clock))'),
 # watch.js had ZERO mutations against it, and "watchdog clean over N frames" is the evidence
 # this project leans on hardest. A tally that can only ever report clean is not evidence.
 ('the watchdog never reports anything', 'src/watch.js', 'const note = k => { fails[k] = (fails[k] || 0) + 1 }', 'const note = k => {}'),
 ('the watchdog stops watching the sea', 'src/watch.js', "if (foot && !g.inCar && surfaceAt(foot.x, foot.z) === 'water') note('the player is standing on water')", 'if (false) note(0)'),
 ('the watchdog never ticks',   'src/watch.js', 'if (since < .1) return', 'if (since < 1e9) return'),
 ('ramming the police is free again', 'src/main.js', 'if (worstWasPolice && worst > DAMAGE.shunt) {', 'if (false) {'),
 ('every shunt counts as hitting the police', 'src/car.js', 'if (hit > worst) { worst = hit; wasPolice = !!police }', 'if (hit > worst) { worst = hit; wasPolice = true }'),
 ('a dead car still shunts you', 'src/car.js', '      if (!c.live) continue\n      const hit = bumpCars(me, c, true)', '      const hit = bumpCars(me, c, true)'),
 ('the police never floor it', 'src/crime.js', 'const gas = dist > 9 ? 1 : 0', 'const gas = 0'),
 ('the police always ride the brake', 'src/crime.js', 'const brake = dist < 6 ? .6 : 0', 'const brake = .6'),
 ('an arrest needs you nose to nose', 'src/crime.js', 'export const BUST = { reach: 7.5', 'export const BUST = { reach: 0.6'),
 ('the wreck threshold is decoration again', 'src/car.js', 'export const wrecked = c => (c.hp ?? 100) <= DAMAGE.wreck', 'export const wrecked = c => (c.hp ?? 100) <= 0'),
 ('a car at exactly the threshold survives', 'src/car.js', 'export const wrecked = c => (c.hp ?? 100) <= DAMAGE.wreck', 'export const wrecked = c => (c.hp ?? 100) < DAMAGE.wreck'),
 ('the frame loop spells the wreck test out again', 'src/main.js', 'if (wrecked(me) && inCar) {', 'if (me.hp <= 0 && inCar) {'),
 ('a new dead constant slips in', 'src/car.js', 'export const CAR = { wide: 1.9 }', 'export const CAR = { wide: 1.9, tall: 9 }'),
 # KeyZ, not KeyQ. This bound Q, and Q was undocumented when the mutation was written - then the
 # weapon wheel took Q and the README gained a line for it, so the mutation started binding a key
 # that IS written down and the check passed it. A mutation that names a specific key goes stale
 # the moment the game adopts that key.
 ('a new key is bound and never written down', 'src/main.js', "if (taps.has('KeyG') || TC.taps.has('KeyG')) {", "if (taps.has('KeyZ') || TC.taps.has('KeyG')) {"),
 ('the keyboard coach forgets the garage again', 'src/coach.js', "'R  SPRINT   TAB  MAP   G  GARAGE'", "'R  FOR A SPRINT    TAB  FOR THE MAP'"),
 ('the chase rule repeats every star', 'src/coach.js', 'export const needsChaseTip = (wanted, shown) => wanted > 0 && !shown', 'export const needsChaseTip = (wanted, shown) => wanted > 0'),
 ('the tip promises hiding the game does not do', 'src/coach.js', "'DRIVE AWAY FROM WHERE THEY LAST SAW YOU'", "'HIDE BEHIND A BUILDING TO BREAK THEIR SIGHT'"),
 ('the save forgets the lesson', 'src/save.js', '  tipped:   { read: v => !!v, sample: true },\n', ''),
 ('a wreck reads as game over again', 'src/main.js', "'WRECKED  TAKE ANOTHER CAR'", "'WRECKED'"),
 ('the sea leaves you with no idea what to do', 'src/main.js', "'IN THE DRINK  TAKE ANOTHER CAR'", "'IN THE DRINK'"),
 ('a losing sprint can be rerolled with R', 'src/sprint.js', '  if (g.sprint) return false', '  if (false) return false'),
 ('you only ever get one sprint', 'src/sprint.js', 'export function startSprint(', 'export function startSprintDISABLED('),
 ('a live count creeps back into the README', 'README.md', '## Checking it', 'The suite has 104 checks.\n\n## Checking it'),
 ('a count with an adjective creeps in', 'README.md', '## Checking it', 'The suite has 113 headless checks.\n\n## Checking it'),
 ('the dated accounts are forgotten', 'AGENTS.md', 'I shipped one and 81 checks passed', 'I shipped one and the suite passed'),
 ('the place name goes back off the bottom', 'src/hud.js', "cy + HH + 4, '#cdd6e6', 1)", "cy + HH + 17, '#cdd6e6', 1)"),
 ('the minimap is pushed off the left edge', 'src/hud.js', 'cx = HW + 8', 'cx = HW - 20'),
 ('the traffic drives in the dark again', 'src/main.js', 'for (const c of traffic) { c.beam = makeBeam(); c.g.add(c.beam) }', 'for (const c of traffic) { c.beam = null }'),
 ('only the first headlight comes on', 'src/props.js', 'for (const b of beams) if (b) b.opacity = dusk * .32', 'if (beams[0]) beams[0].opacity = dusk * .32'),
 ('the thumbs steer the wrong way', 'src/car.js', 'steer: input.steer + (r ? 1 : 0) - (l ? 1 : 0)', 'steer: input.steer + (l ? 1 : 0) - (r ? 1 : 0)'),
 ('both thumbs accelerate instead of braking', 'src/car.js', 'if (l && r) return { ...input, brake: 1, gas: 0 }', 'if (l && r) return { ...input, brake: 0, gas: 1 }'),
 ('the frame loop spells the phone scheme out again', 'src/main.js', '  return thumbDrive(i, TC)', '  if (TC.l && TC.r) { i.brake = 1; i.gas = 0 }\n  else { i.steer += Number(TC.r) - Number(TC.l); i.gas = 1 }\n  return i'),
 ('a steering half loses its side', 'index.html', '<div class="half" data-side="r"></div>', '<div class="half"></div>'),
 ('nothing binds the thumbs any more', 'src/main.js', '    h.onpointerdown = e => {', '    h.onpointerdownDISABLED = e => {'),
 ('a held thumb is never released', 'src/main.js', 'h.onpointerup = h.onpointercancel', 'h.onpointerupX = h.onpointercancelX'),
 ('the engine note stops tracking the revs', 'src/audio.js', 'const hz = 42 + rev * 150', 'const hz = 42 + rev * 0'),
 ('the engine plays on while you walk', 'src/audio.js', 'engGain.gain.setTargetAtTime(inCar ? (.10 + rev * .16) : 0, t, .1)', 'engGain.gain.setTargetAtTime(.10 + rev * .16, t, .1)'),
 ('the siren ignores how close they are', 'src/audio.js', 'const close = nearest == null ? 0 : Math.max(0, 1 - nearest / 70)', 'const close = nearest == null ? 0 : 0.5'),
 ('the shunt threshold is typed out again', 'src/main.js', 'if (worst > DAMAGE.shunt) {', 'if (worst > .08) {'),
 ('ROUGH goes back to a bare number', 'src/main.js', "(del.dmg > ORDER.rough ? '  ROUGH' : '  CLEAN')", "(del.dmg > .25 ? '  ROUGH' : '  CLEAN')"),
 ('the sink depth is pinned to a literal again', 'src/car.js', 'get depth() { return this.after * this.rate } }', 'depth: 1.4 }'),
 ('the sea takes the car on a bare number', 'src/main.js', 'if (inCar && me.sinking > SINK.after) {', 'if (inCar && me.sinking > 2) {'),
 ('the music never plays', 'src/audio.js', 'if (!ctx || !musicGain) return', 'if (!ctx || !musicGain || true) return'),
 ('the music never comes back once off', 'src/audio.js', 'setMusic(v) { musicOn = !!v },', 'setMusic(v) { musicOn = musicOn && !!v },'),
 ('flatShading comes back on a material', 'src/car.js', 'solid(T, { color: col })', 'new T.MeshLambertMaterial({ color: col, flatShading: true })'),
 ('a material is given shininess', 'src/car.js', 'solid(T, { color: col })', 'new T.MeshLambertMaterial({ color: col, shininess: 30 })'),
 ('a brand new rule is written inline', 'src/main.js', '  const coachLine = playing ? stepCoach(coach, {', "  if (G.wanted > 2 && me.v > 31) G.say = { text: 'FLOORING IT', until: now + 1 }\n  const coachLine = playing ? stepCoach(coach, {"),
 ('the sea never changes colour', 'src/sky.js', '    sea: mixHex(a.sea, b.sea, t),', '    sea: a.sea,'),
 # the reference match: the three constants that made the island cold, and the markings
 ('shadows go back under the pavement', 'src/props.js', 'export function shadow(group, w, d, h, y = .34)', 'export function shadow(group, w, d, h, y = .03)'),
 ('buildings stop casting a shadow', 'src/world.js', '        shadowAt(x, z, bw, bd, g.userData.h * .5)', '        // no shadow'),
 ('the strip stops being lit', 'src/world.js', "{ name: 'THE STRIP', lit: 2,", "{ name: 'THE STRIP', lit: 4,"),
 ('every district goes dark', 'src/world.js', '        const lit = litDivisor(districtAt(x))', '        const lit = 99'),
 ('a wall blows out to white in the sun', 'src/world.js', "wall: ['#cbc6bd'", "wall: ['#fff0d8'"),
 ('the camera stops following you', 'src/view.js', '  cam.position.set(ex, ey, ez)', '  cam.position.set(0, ey, 0)'),
 ('the camera stops snapping to the pixel grid', 'src/view.js', '    const su = Math.round(u * PPM) / PPM', '    const su = u'),
 ('a mutating tool stops taking the lock', 'tools/try.py', "_LOCK.write_text(str(os.getpid()))", "pass"),
 ('the watchdog never reports a fault', 'src/watch.js', "const note = k => { fails[k] = (fails[k] || 0) + 1 }", "const note = k => {}"),
 ('the watchdog stops watching the water', 'src/watch.js', "if (foot && !g.inCar && surfaceAt(foot.x, foot.z) === 'water') note('the player is standing on water')", "if (false) note('the player is standing on water')"),
 ('the watchdog never ticks', 'src/watch.js', '    if (since < .1) return', '    if (true) return'),
 ('a sprint record goes to the SLOWEST run', 'src/records.js', 'const better = old === null || (spec.lower ? value < old : value > old)', 'const better = old === null || (spec.lower ? value > old : value > old)'),
 ('every run overwrites the record', 'src/records.js', 'const better = old === null || (spec.lower ? value < old : value > old)', 'const better = true'),
 ('earnings stop adding up', 'src/records.js', 'records.earned = (records.earned || 0) + amount', 'records.earned = amount'),
 ('an escape pays the same at every star', 'src/crime.js', 'const paid = 150 * g.peak * g.peak', 'const paid = 150'),
 ('an escape pays nothing at all', 'src/crime.js', 'const paid = 150 * g.peak * g.peak', 'const paid = 0'),
 ('the save silently drops your money', 'src/save.js', "money:    { read: v => Number.isFinite(v) ? v : 1250, sample: 4200 }", "money:    { read: v => 1250, sample: 4200 }"),
 ('the save forgets your upgrades', 'src/save.js', "up:       { read: v => Object.assign({ engine: 0, tyres: 0, plating: 0 }, v || {})", "up:       { read: v => ({ engine: 0, tyres: 0, plating: 0 })"),
 ('the save forgets the car in your lockup', 'src/save.js', "car:      { read: v => (v && v.body) ? v : null", "car:      { read: v => null"),
 ('nobody but the police is a witness', 'src/crime.js', "return walkers.some(w => w.live && Math.hypot(w.x - x, w.z - z) < seen * .5)", "return false"),
 ('the taxi yellow goes pale again', 'src/car.js', "'#d0ae0a'", "'#d0ae37'"),
 ('the neon goes back to electric cyan', 'src/pixels.js', "neonCyan: '#24b5a4'", "neonCyan: '#45f2e6'"),
 ('the sand goes back to bleached white', 'src/pixels.js', "'#cab98e'", "'#e3d6a9'"),
 ('the sea goes back to blue', 'src/pixels.js', "'#289099'", "'#179aa6'"),
 ('the daylight goes blue again',  'src/sky.js',   'amb: [0xe0d6c4, .85]', 'amb: [0xbfd4ff, .85]'),
 ('the night stops being blue',    'src/sky.js',   'amb: [0x3f58a0, .74]', 'amb: [0xa09080, .74]'),
 ('the grass loses its yellow',    'src/pixels.js','#5f8a45', '#3a7a38'),
 ('the pavement goes blue-grey',   'src/world.js', "box(w, .3, d, '#9c9791')", "box(w, .3, d, '#9aa0ab')"),
 ('the median grows into the traffic', 'src/world.js', 'const MED = 2.0', 'const MED = 4.0'),
 ('the median is planted on every street', 'src/world.js', 'const med = wide > 11', 'const med = wide > 1'),
 ('the crossings lose an arm', 'src/world.js', "for (const sgn of [-1, 1]) zebra(jx + sgn * (halfNS + clear + depth / 2), jz, false, wide - 1.2, depth)", "for (const sgn of [1]) zebra(jx + sgn * (halfNS + clear + depth / 2), jz, false, wide - 1.2, depth)"),
 ('the crossings stop being drawn', 'src/world.js', 'const bar = .62, gap = .52, step = bar + gap', 'const bar = 0, gap = .52, step = bar + gap'),
 ("a car roof goes flat again", 'src/car.js', 'const ROOF_SHADE = .78', 'const ROOF_SHADE = 1'),
 ('the road paint stops being lit','src/world.js', 'new T.PlaneGeometry(w, d), solid(T, { color: col })', 'new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: col })'),
 ('the markings run through junctions', 'src/world.js', 'if (hi < at || lo > to) continue', 'if (true) continue'),
 ('the shadows never lengthen', 'src/sky.js', '    shade: lerp(a.shade, b.shade, t),', '    shade: a.shade,'),
 ('lit becomes the same number as night', 'src/sky.js', '    lit: Math.max(0, Math.min(1, (PEAK * .776 - lerp(a.sun[1], b.sun[1], t)) / (PEAK * .517))),', '    lit: Math.max(0, Math.min(1, (PEAK * .517 - lerp(a.sun[1], b.sun[1], t)) / (PEAK * .448))),'),
 ('the day sun goes back over the top of the range', 'src/sky.js', '{ h: 12, sun: [0xfff1cf, .45]', '{ h: 12, sun: [0xfff1cf, .58]'),
 ('the clipping check is calibrated down to the middle band again', 'tools/check.mjs', '  const lightOf = (amb, sun) => amb + sun * top', '  const lightOf = (amb, sun) => (amb + sun) * 0.912'),
 ('dusk is pinned to a number the sky table no longer uses', 'src/sky.js', 'const PEAK = Math.max(...KEYS.map(k => k.sun[1]))', 'const PEAK = 0.58'),
 # THE DRAWN SURFACES. Roofs are 35% of every flat tile in the frame and were one solid colour;
 # these are the ways that can go back to being true without anything else noticing.
 ('roofs go back to being painted lids', 'src/world.js',
  "drawnBox(w + .5, .4, d + .5, tarTex(roof), TOP, 'tar')", "box(w + .5, .4, d + .5, roof)"),
 ('a pitched roof loses its shingles', 'src/world.js',
  "drawnBox(w + .5, .4, d * .56, shingleTex(roof), TOP, 'shingle')", "box(w + .5, .4, d * .56, roof)"),
 ('one shingle is smeared over the whole roof', 'src/world.js',
  'for (const f of which) {', 'for (const f of []) {'),
 ('the roof texture is scaled to the wrong face', 'src/world.js',
  'const [iu, iv] = FACE_SPAN[f]', 'const [iu, iv] = FACE_SPAN[0]'),
 # THE WHOLE PATTERN, not the loop bound. Changing only the bound draws the same courses twice
 # as far down a canvas that is 32 tall, which is invisible and not the fault: the fault is a
 # course that is four texels instead of eight.
 ('shingles go back to sparkling', 'src/pixels.js', [
  ('for (let row = 0; row * 8 < 32; row++) {', 'for (let row = 0; row * 4 < 32; row++) {'),
  ('const y = row * 8, off = (row & 1) ? 8 : 0', 'const y = row * 4, off = (row & 1) ? 4 : 0'),
  ('for (let tab = -1; tab * 16 + off < 32; tab++) {', 'for (let tab = -1; tab * 8 + off < 32; tab++) {'),
  ('const x0 = tab * 16 + off', 'const x0 = tab * 8 + off'),
  ('x.fillRect(x0, y, 16, 8)', 'x.fillRect(x0, y, 8, 4)'),
  ('x.fillRect(x0 + 15, y, 1, 8)', 'x.fillRect(x0 + 7, y, 1, 4)'),
  ('x.fillRect(0, y + 7, 32, 1)', 'x.fillRect(0, y + 3, 32, 1)')]),
 ('a pale roof gets shingles lighter than itself', 'src/pixels.js',
  "const tone = [base, shade(base, .94), shade(base, .88)]", "const tone = [shade(base, 1.06), base, shade(base, .93)]"),
 ('a flat roof is drawn with a grid on it', 'src/pixels.js',
  "x.fillRect(0, 0, 1, 32); x.fillRect(16, 0, 1, 32)", "x.fillRect(0, 0, 1, 32); x.fillRect(0, 0, 32, 1)"),
 ('the upper floor is felted over a shingled pitch', 'src/world.js',
  'const upper = (pitched ? shingleTex : tarTex)(roof)', 'const upper = tarTex(roof)'),
 ('brick is laid in the wall colour again', 'src/world.js',
  'const brickCol = pick(BRICK_COLS, n >>> 15)', 'const brickCol = wall'),
 ('the whole town is brick', 'src/world.js',
  'const brick = (n >>> 27) % 8 === 0', 'const brick = true'),
 ('no wall is brick at all', 'src/world.js',
  'const brick = (n >>> 27) % 8 === 0', 'const brick = false'),
 ('the mortar stops showing between the bricks', 'src/pixels.js',
  'const mortar = shade(base, 1.28)', 'const mortar = base'),

 # THE LORRIES. A box truck was a plain white box and the island had no bin lorry at all; both
 # are in his lineup, and the lettering is named in the street frame.
 ('the lorries lose their lettering', 'src/car.js',
  'if (body.sideBoard) {', 'if (false && body.sideBoard) {'),
 ('a lorry carries a blank board', 'src/pixels.js',
  'if (sideFits(word, px)) drawTextTo(', 'if (false) drawTextTo('),
 ('the sign board stops standing off the paint', 'src/pixels.js',
  'x.fillStyle = BOARD\n    x.fillRect(2, 2, px - 4, py - 4)', 'x.fillStyle = panel\n    x.fillRect(2, 2, px - 4, py - 4)'),
 ('a lorry is lettered with a word too long for its board', 'src/pixels.js',
  "export const SANITATION = 'CITY SAN'", "export const SANITATION = 'CITY SANITATION DEPT'"),
 ('only one side of a lorry is lettered', 'src/car.js',
  'for (const sx of [-1, 1]) {\n      const m = new T.Mesh(new T.PlaneGeometry(bw, bh)', 'for (const sx of [-1]) {\n      const m = new T.Mesh(new T.PlaneGeometry(bw, bh)'),
 ('the garbage truck loses its hopper', 'src/car.js',
  'if (body.hopper) {', 'if (false && body.hopper) {'),
 ('the hopper shrinks to the height of the cab', 'src/car.js',
  'const hw = wide - .18, hh = 2.0,', 'const hw = wide - .18, hh = 1.2,'),
 ('the garbage truck is as quick as a van', 'src/car.js',
  "drive: { power: .62, topSpeed: .68, grip: 1.16 } },", "drive: { power: .87, topSpeed: .92, grip: 1.16 } },"),
 ('a hatchback quietly loses its palette', 'src/car.js',
  "paint: [P.red, P.blue, P.white, P.teal, P.green, P.gold],", "paint: [P.red],"),
 ('the taxi stops being marked as the yellow one', 'src/car.js',
  "uniform: true,   // a taxi is always yellow: see `uniform` below", ""),

 # THE BIPLANE, and the thing that made it possible: two aircraft instead of one.
 ('the biplane loses its lower wing', 'src/plane.js',
  "add(9.4, .30, 1.7, 0, 1.0, -.2, paint)", "add(1.4, .30, 1.7, 0, 1.0, -.2, paint)"),
 ('the biplane stacks its wings exactly', 'src/plane.js',
  "add(9.4, .30, 1.7, 0, 1.0, -.2, paint)", "add(9.4, .30, 1.7, 0, 1.0, .6, paint)"),
 ('the two wings close up into one', 'src/plane.js',
  "add(10.6, .30, 1.9, 0, 2.5, .6, paint)", "add(10.6, .30, 1.9, 0, 1.4, .6, paint)"),
 ('the biplane is parked in the sea', 'src/plane.js',
  "export const BIPLANE_AT = { x: -502, z: 281, a: Math.PI / 2 }",
  "export const BIPLANE_AT = { x: -502, z: 340, a: Math.PI / 2 }"),
 # NOT a heading change: the beach is 42 m deep and the plane is airborne in under two metres,
 # so turning it on the spot is not a fault and a mutation that says so is a mutation that lies.
 ('the biplane is parked in the middle of a road', 'src/plane.js',
  "export const BIPLANE_AT = { x: -502, z: 281, a: Math.PI / 2 }",
  "export const BIPLANE_AT = { x: 0, z: 0, a: Math.PI / 2 }"),
 ('the biplane keeps the seaplane\'s floats', 'src/plane.js',
  "for (const sx of [-1, 1]) add(.34, .62, .62, sx * 1.5, .32, 1.1, '#191d28')   // wheels, not floats",
  "for (const sx of [-1, 1]) add(.5, .7, 5.2, sx * 1.5, .32, 1.1, '#191d28')"),
 ('the sugar run follows whichever aircraft you last sat in', 'src/main.js',
  "G.planeAt = { x: plane.x, z: plane.z }   // the SEAPLANE, always: the sugar run is its mission",
  "G.planeAt = { x: (flown || plane).x, z: (flown || plane).z }"),
 ('the game flies an aircraft you are not in', 'src/main.js',
  "stepPlane(flown, input, dt)", "stepPlane(plane, input, dt)"),
 ('climbing aboard stops measuring the distance', 'src/main.js',
  "let near = null, best = PLANE.aboard", "let near = null, best = 1e9"),
]
def go(label, path, old, new=None):
    # a mutation is one (old, new) pair, or a list of them when the change needs two edits -
    # pointing the police at the player's live tuning needs the import as well as the call
    pairs = old if new is None else [(old, new)]
    s = open(path).read()
    missing = [o for o, _ in pairs if o not in s]
    if missing:
        # A STALE MUTATION IS NOT A SURVIVOR AND IS NOT HARMLESS. It tests nothing, and the
        # summary line counts it among the failures, which reads exactly like a hole in the
        # suite - a whole tick went into chasing one that turned out to be my own rename of
        # 'IN THE DRINK' three commits earlier. Say which pattern went missing, so the next
        # person repoints it in a minute instead of re-running a four-minute sweep to find out.
        print(f'  {"STALE":9} {label:38} anchor gone from {path}: {missing[0][:40]}'); return 1
    for o, n in pairs: s = s.replace(o, n, 1)
    open(path,'w').write(s)
    p = subprocess.run(['npm','run','check'], capture_output=True, text=True)
    subprocess.run(['git','checkout','--',path])
    if p.returncode == 0:
        print(f'  {"SURVIVED":9} {label:38} <- A HOLE IN THE SUITE'); return 1
    f=[l for l in p.stdout.split('\n') if l.startswith('FAIL')]
    # A NON-ZERO EXIT IS NOT PROOF A CHECK CAUGHT ANYTHING. Two mutations in this list spent the
    # whole project "caught" by node's module loader instead: one was a syntax error (a dangling
    # ||), the other a duplicate export. The suite never ran, npm exited 1, and the sweep called
    # it a pass. They printed an empty reason, which is the only way it ever showed.
    if not f:
        print(f'  {"NO CHECK":9} {label:38} the suite did not run - broken syntax, not a regression')
        return 1
    # HOW MANY went red, not just the first. A mutation that reddens one check is precise
    # evidence that THAT check holds the rule; one that reddens fifteen has mostly proved the
    # game still runs. Reading the first line alone made those two look identical, which is how
    # I spent a tick suspecting good mutations of being caught by unrelated checks - the
    # unrelated check was simply the one that happened to run first.
    print(f'  {"caught":9} {label:38} {len(f):2} red  {f[0][4:].strip()[:40]}'); return 0
# --anchors: just check that every mutation still has something to grab, in a second rather than
# the four minutes a full sweep costs. A mutation whose anchor has moved tests nothing, and the
# summary line counts it among the failures, which reads like a hole in the suite. Checked here
# rather than from check.mjs because the list lives here and parsing python tuples with a regex
# from JavaScript missed 9 of 117 - the multi-line entries, the ones outside src/, and the one
# with an escaped quote in its label.
# A FLAG THIS DOES NOT KNOW MUST NOT START A SWEEP. check.mjs shells out to `--anchors`, so a
# typo or a disabled branch here turns a 0.05 s check into a four-minute run that rewrites src/
# from inside the suite - and since that run calls `npm run check` 117 times, and the check calls
# back into here, it RECURSES. I did exactly that, proving a mutation, and had to kill the tree of
# processes by hand and restore four mutated files. A sweep is destructive; it starts on purpose
# or not at all.
_flags = [a for a in sys.argv[1:] if a.startswith('-')]
if [f for f in _flags if f != '--anchors']:
    print(f'sweep.py: unknown flag {_flags}; the only one is --anchors'); raise SystemExit(2)

if '--anchors' in sys.argv:
    gone = []
    for m in MUT:
        label, path, old = m[0], m[1], m[2]
        new_ = m[3] if len(m) > 3 else None          # a two-part mutation is a list of pairs
        pairs = old if new_ is None else [(old, new_)]
        src = open(path).read()
        for o, _ in pairs:
            if o not in src: gone.append(f'{label} ({path}): {o[:50]}')
    for g in gone: print('STALE  ' + g)
    print(f'{len(MUT) - len(gone)} of {len(MUT)} anchors still present')
    raise SystemExit(1 if gone else 0)

if os.environ.get('NK_SWEEPING'):
    print('sweep.py: refusing to sweep from inside a sweep'); raise SystemExit(2)
os.environ['NK_SWEEPING'] = '1'
os.environ['NK_MUTATING'] = '1'   # so the anchor check stands down: anchors go missing by design

# A LOCK, SO NOTHING COMMITS WHILE A FILE IS REWRITTEN. Twice now a `git add -A` has run during a
# sweep and captured a live mutation - once nearly, once for real: a commit went in with every
# delivery drop pinned to the island's centre. The tree looks CLEAN at that moment, because the
# sweep restores each file to whatever was on disk when it started, so git has nothing to warn
# about. The pre-commit hook in tools/hooks/ reads this file and refuses.
import atexit, pathlib
LOCK = pathlib.Path(__file__).resolve().parent.parent / '.sweep-running'
LOCK.write_text(str(os.getpid()))
atexit.register(lambda: LOCK.exists() and LOCK.unlink())

bad = sum(go(*m) or 0 for m in MUT)
print(f'\n{len(MUT) - bad} of {len(MUT)} regressions caught')
raise SystemExit(1 if bad else 0)
