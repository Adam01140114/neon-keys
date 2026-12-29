// A THREE AND A DOM SMALL ENOUGH TO IMPORT THE GAME WITHOUT A BROWSER.
//
// The modules worth checking - world generation, sprint routes, drop points, the upgrade maths -
// are pure functions, but they sit in files that also build meshes, and a file has to import
// before any of it can be called. This is the smallest fake that lets those imports succeed.
//
// It is deliberately DUMB. It draws nothing and asserts nothing; anything a check asks of it
// gets a shape-correct answer and no behaviour. A stub that starts imitating three.js is a second
// renderer to keep in step with the first, and the checks it passes stop meaning anything.
// A COLOUR WITH COMPONENTS, because the game does arithmetic on them. paintDamage multiplies a
// car's base colour down toward soot with setRGB(b.r * k, ...), so a Col that only remembers the
// string it was handed cannot be driven through the code that matters - which is why a respray
// could be deleted entirely and the suite stayed green. r, g and b are real now, and toString
// renders them back to hex so a check can say "every panel is #d8484a".
class Col {
  constructor(c) { this.set(c) }
  set(c) {
    if (c instanceof Col) return this.copy(c)
    if (typeof c === 'number') { this.r = ((c >> 16) & 255) / 255; this.g = ((c >> 8) & 255) / 255; this.b = (c & 255) / 255; return this }
    const h = String(c).replace('#', '')
    const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16)
    if (Number.isFinite(n)) { this.r = ((n >> 16) & 255) / 255; this.g = ((n >> 8) & 255) / 255; this.b = (n & 255) / 255 }
    else { this.r = this.g = this.b = 1 }
    return this
  }
  // multiplyScalar, because real three.js has it and the game now uses it to shade a car's roof
  // a few steps below its bodywork. Without it the check for that threw instead of answering,
  // which is the stub being asked a question it had never been taught - the third time today.
  multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this }
  setHex(h) { return this.set(h) }
  copy(o) { this.r = o.r; this.g = o.g; this.b = o.b; return this }
  clone() { const c = new Col(0); return c.copy(this) }
  lerp(o, t) { this.r += (o.r - this.r) * t; this.g += (o.g - this.g) * t; this.b += (o.b - this.b) * t; return this }
  getHexString() { return String(this).slice(1) }
  get v() { return String(this) }                 // what older checks read
  toString() {
    const hex = x => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')
    return '#' + hex(this.r) + hex(this.g) + hex(this.b)
  }
}
class Vec {
  constructor() { this.x = this.y = this.z = 0 }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this }
  copy(o) { return this.set(o.x, o.y, o.z) }
}
class Obj3 {
  constructor() {
    this.children = []; this.position = new Vec(); this.rotation = new Vec()
    this.scale = new Vec().set(1, 1, 1); this.userData = {}; this.visible = true
  }
  // PARENT, because real three.js sets it and a check cannot work out where anything actually
  // IS without it. position.y is an offset within the parent group, so a sign board six metres
  // up a post reads 0 on its own; walking parents is the only way to get the real height, and
  // walking parents needs this line. A check that asked for world height without it reported 376
  // meshes lying in the road, not one of which was in the road.
  add(...o) { for (const c of o) if (c) c.parent = this; this.children.push(...o); return this }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); if (o) o.parent = null } return this }
  traverse(f) { f(this); for (const c of this.children) c.traverse && c.traverse(f) }
  // CLONE, because the see-through silhouette is a clone of whatever the player is wearing, and
  // without this the check for it died rather than failing - which is a check that tests nothing
  // dressed up as a check that is broken.
  clone(deep = true) {
    const c = new this.constructor(this.geometry, this.material)
    c.position.set(this.position.x, this.position.y, this.position.z)
    c.rotation.set?.(this.rotation.x, this.rotation.y, this.rotation.z)
    c.userData = { ...this.userData }
    if (deep) for (const k of this.children) if (k.clone) c.add(k.clone(true))
    return c
  }
}
class Mesh extends Obj3 {
  // isMesh, because real three.js sets it and every check that wants to walk the scene asks for
  // it. Without it `scene.traverse(o => o.isMesh && ...)` matches NOTHING, and a check written
  // that way counts zero, finds zero faults and passes - which is how the unlit road paint got
  // a green check written specially to catch it.
  constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; this.isMesh = true }
}
// CLASSES, NOT FACTORIES. The game writes `new T.BoxGeometry(...)`, and an arrow function is not
// a constructor - the first run of these checks died on exactly that.
class Geo { dispose() {} }
// BufferGeometry and BufferAttribute, because the town's shadows are one merged mesh now and
// without these the whole suite died on import rather than failing a check.
class BufferGeometry extends Geo {
  constructor() { super(); this.attributes = {} }
  setAttribute(k, v) { this.attributes[k] = v; return this }
  computeBoundingSphere() {}
}
class BufferAttribute {
  constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize }
  getX(i) { return this.array[i * this.itemSize] }
  getY(i) { return this.array[i * this.itemSize + 1] }
  setXY(i, x, y) { this.array[i * this.itemSize] = x; this.array[i * this.itemSize + 1] = y; return this }
}
// BoxGeometry remembers its size too, for the same reason PlaneGeometry does: a check needs to be
// able to ask a building how big the thing it drew actually is.
// AND IT CARRIES REAL UVs. world.js rescales the UV of a single face so one shared shingle
// texture stays the same size on a wide roof and a narrow one; with no uv attribute here the
// whole suite died on import, and stubbing it as an empty object would have let any mutation to
// that arithmetic through. Four vertices per face in three.js's own order - +x, -x, +y, -y, +z,
// -z - each spanning the unit square, so a check can read a roof's UVs and say how many metres
// of shingle it thinks it is drawing.
class BoxGeo extends Geo {
  constructor(w = 1, h = 1, d = 1) {
    super(); this.parameters = { width: w, height: h, depth: d }
    const face = [0, 1, 1, 1, 0, 0, 1, 0]
    this.attributes = { uv: new BufferAttribute(new Float32Array([0,1,2,3,4,5].flatMap(() => face)), 2) }
  }
}
// PlaneGeometry remembers its size, so a check can work out what each ground slab covers and
// compare that with what surfaceAt claims. Without this the stub cannot answer "what is drawn
// here", which is the one question the island's waterline bug turned on.
class PlaneGeo extends Geo { constructor(w = 1, d = 1) { super(); this.parameters = { width: w, height: d } } }
class Mat {
  constructor(o = {}) { Object.assign(this, o); this.color = new Col(o.color ?? 0xffffff) }
  dispose() {}
}

export const THREE = {
  BufferGeometry, BufferAttribute,
  GreaterDepth: 206, LessEqualDepth: 203, LessDepth: 201, AlwaysDepth: 207,
  Group: Obj3, Object3D: Obj3, Scene: Obj3, Mesh,
  // enough of a render target and a shader material for the outline pass to be built and
  // inspected without a GPU - the checks can then read its uniforms rather than its source text
  DataTexture: class { constructor(d, w, h, f) { this.image = { data: d, width: w, height: h }
    this.format = f; this.isDataTexture = true } },
  // the same Mat as every other material, so a toon one has a real Color with clone() on it -
  // the town is built from these now and half the checks read material.color
  MeshToonMaterial: class extends Mat { constructor(o) { super(o); this.type = 'MeshToonMaterial'
    this.isMeshToonMaterial = true } },
  RGBFormat: 1022,
  WebGLRenderTarget: class { constructor(w, h, o = {}) { this.width = w; this.height = h
    Object.assign(this, o); this.texture = { isTexture: true }; this.depthTexture = null } },
  DepthTexture: class { constructor(w, h) { this.width = w; this.height = h; this.isDepthTexture = true } },
  ShaderMaterial: class { constructor(o = {}) { Object.assign(this, o); this.isShaderMaterial = true } },
  Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y } },
  UnsignedShortType: 1012, RGBAFormat: 1023,
  BoxGeometry: BoxGeo, PlaneGeometry: PlaneGeo, SphereGeometry: Geo,
  CylinderGeometry: Geo, ConeGeometry: Geo, CircleGeometry: Geo, EdgesGeometry: Geo,
  // EACH MATERIAL ITS OWN CLASS. They were all one Mat, so the stub could not tell a lit
  // material from an unlit one - and "is this lit?" is not a pedantic question: road markings
  // written with MeshBasicMaterial glowed at midnight, and no headless check could have seen it
  // because headlessly they were the same object. A stub that answers every question the same
  // way is a stub that cannot catch anything.
  MeshBasicMaterial: class extends Mat { constructor(o) { super(o); this.type = 'MeshBasicMaterial'; this.isMeshBasicMaterial = true } },
  MeshLambertMaterial: class extends Mat { constructor(o) { super(o); this.type = 'MeshLambertMaterial'; this.isMeshLambertMaterial = true } },
  MeshStandardMaterial: class extends Mat { constructor(o) { super(o); this.type = 'MeshStandardMaterial'; this.isMeshStandardMaterial = true } },
  MeshPhongMaterial: class extends Mat { constructor(o) { super(o); this.type = 'MeshPhongMaterial'; this.isMeshPhongMaterial = true } },
  LineBasicMaterial: Mat, SpriteMaterial: Mat,
  Sprite: Mesh, Line: Mesh, LineSegments: Mesh, Points: Mesh, PointsMaterial: Mat,
  Color: Col, Vector3: Vec, Vector2: Vec,
  // textures need the handful of fields the game writes to them: repeat and offset are vectors
  // it calls .set() on, and a stub without them throws on the first ground slab
  Texture: class { constructor() { this.needsUpdate = false; this.repeat = new Vec(); this.offset = new Vec(); this.wrapS = this.wrapT = 0 } },
  CanvasTexture: class { constructor() { this.needsUpdate = false; this.repeat = new Vec(); this.offset = new Vec(); this.wrapS = this.wrapT = 0 } },
  NearestFilter: 1003, RepeatWrapping: 1000, ClampToEdgeWrapping: 1001,
  DoubleSide: 2, FrontSide: 0, BackSide: 1,
  AmbientLight: Obj3, DirectionalLight: Obj3, HemisphereLight: Obj3, PointLight: Obj3,
  Fog: class { constructor(c, n, f) { this.color = new Col(c); this.near = n; this.far = f } },
  FogExp2: class { constructor(c, d) { this.color = new Col(c); this.density = d } },
  // A CAMERA IS NOT JUST AN OBJECT. Mapped to the bare Obj3, so it had no lookAt and no
  // updateProjectionMatrix - and a check that aimed the camera threw instead of answering, which
  // is how "the camera stops following you" survived as a mutation. It remembers what it was
  // pointed at, because that is the thing worth asking about.
  OrthographicCamera: class extends Obj3 {
    constructor(l, r, t, b, n, f) { super(); Object.assign(this, { left: l, right: r, top: t, bottom: b, near: n, far: f })
      this.isCamera = true; this.target = new Vec() }
    lookAt(x, y, z) { this.target.set(x, y, z); return this }
    updateProjectionMatrix() {}
  },
  PerspectiveCamera: Obj3,
  WebGLRenderer: class { constructor() { this.domElement = {} } setSize() {} render() {} setPixelRatio() {} },
  InstancedMesh: Mesh, Matrix4: class { makeRotationY() { return this } setPosition() { return this } },
}

// the few DOM calls these modules make, all of them inside functions rather than at import
// A CANVAS THAT REMEMBERS WHAT IT WAS TOLD TO DRAW. It used to be a Proxy that swallowed every
// call, so nothing drawn in 2d could be checked at all - the minimap could paint the whole sea
// green and the suite had no way to know. fillStyle is now a real property and the fills are
// kept, so a check can ask what colour went where. Everything else is still swallowed.
const ctx2dState = { fillStyle: '#000', _fills: [], _reset() { this._fills.length = 0 } }
const ctx2d = new Proxy(ctx2dState, {
  get: (t, k) => {
    if (k === 'canvas') return fakeCanvas
    if (k in t) return typeof t[k] === 'function' ? t[k].bind(t) : t[k]
    if (k === 'fillRect') return (x, y, w, h) => t._fills.push({ x, y, w, h, c: t.fillStyle })
    return () => ({ data: [] })
  },
  set: (t, k, v) => { t[k] = v; return true },
})
// A COPY, not the live array. It used to hand back ctx2dState._fills itself, and forgetFills()
// empties that same array - so two readings taken either side of a redraw were the same object,
// and a check comparing them was comparing a thing with itself. It read as "$9,999,999 drew 3272
// marks and $9 drew 3272", which looks exactly like a HUD that ignores the money.
// DEPTH COMPARISON CONSTANTS. The see-through silhouette turns the depth test round, and the
// check for it asserted material.depthFunc === THREE.GreaterDepth. Neither name existed here, so
// it compared undefined with undefined and passed just as happily with the test the right way
// round - which is exactly what the sweep found.
export const GreaterDepth = 206
export const LessEqualDepth = 203
export const LessDepth = 201
export const AlwaysDepth = 207

export const drawnFills = () => ctx2dState._fills.slice()
export const forgetFills = () => ctx2dState._reset()
const fakeCanvas = { width: 1, height: 1, getContext: () => ctx2d, style: {} }

export function installBrowser() {
  globalThis.window = globalThis.window || {}
  globalThis.window.THREE = THREE
  globalThis.THREE = THREE
  globalThis.document = globalThis.document || {
    createElement: () => ({ ...fakeCanvas, getContext: () => ctx2d, classList: { add() {}, remove() {}, toggle() {} }, append() {}, appendChild() {} }),
    body: { appendChild() {}, append() {}, classList: { add() {}, remove() {}, toggle() {} } },
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
  }
  globalThis.addEventListener = globalThis.addEventListener || (() => {})
  globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false }))
  globalThis.localStorage = globalThis.localStorage || {
    getItem: () => null, setItem() {}, removeItem() {},
  }
}

// ---------------------------------------------------------------- a WebAudio stub, deliberately thin
// audio.js was "the one subsystem this suite cannot run" for the whole project, so the engine note
// tracking the throttle and the siren swelling as the police close were checked by hand in a
// browser or not at all. The surface audio.js actually touches is small: three node types, four
// AudioParam methods, and a clock.
//
// WHAT THIS DOES NOT MODEL, and no check here may pretend otherwise: setTargetAtTime schedules an
// exponential approach, and this applies the TARGET at once. So it can answer "does the engine ask
// for a higher note when you open the throttle" and cannot answer "how long does it take to get
// there". Anything about ramp shape or timing still needs a browser.
class StubParam {
  constructor(v) { this.value = v; this.calls = [] }
  setTargetAtTime(target, t, tau) { this.calls.push(['target', target, t, tau]); this.value = target; return this }
  setValueAtTime(v, t) { this.calls.push(['set', v, t]); this.value = v; return this }
  linearRampToValueAtTime(v, t) { this.calls.push(['ramp', v, t]); this.value = v; return this }
  exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); this.value = v; return this }
  cancelScheduledValues() { return this }
}
const stubNode = extra => ({ connect() { return this }, disconnect() {}, start() {}, stop() {}, ...extra })
export class StubAudioContext {
  // THE CLOCK HAS TO MOVE, and the test has to be able to move it. audio.js schedules notes
  // against ctx.currentTime: with a frozen clock the music plays seven notes, stops when muted,
  // and never comes back - which reads exactly like "turning the music back on does not work"
  // and is entirely the stub standing still. `last` is how a check reaches the context the
  // module built for itself and advances it.
  static last = null
  constructor() {
    this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0
    this.destination = stubNode({})
    StubAudioContext.last = this
  }
  tick(dt) { this.currentTime += dt; return this }
  createGain() { return stubNode({ gain: new StubParam(1) }) }
  createOscillator() { return stubNode({ frequency: new StubParam(440), detune: new StubParam(0), type: 'sine' }) }
  createBiquadFilter() { return stubNode({ frequency: new StubParam(350), Q: new StubParam(1), type: 'lowpass' }) }
  createBufferSource() { return stubNode({ buffer: null, loop: false, playbackRate: new StubParam(1) }) }
  createBuffer(c, len, rate) { return { length: len, sampleRate: rate, getChannelData: () => new Float32Array(len) } }
  createStereoPanner() { return stubNode({ pan: new StubParam(0) }) }
  resume() { this.state = 'running'; return Promise.resolve() }
}
// audio.js reads `window.AudioContext`, and installBrowser's window is its own object - setting
// this on globalThis alone leaves ctx undefined and every reading null, which looks exactly like
// an audio module that does nothing. Both, then.
export const installAudio = () => {
  for (const scope of [globalThis, globalThis.window].filter(Boolean)) {
    scope.AudioContext = StubAudioContext
    scope.webkitAudioContext = StubAudioContext
  }
}
