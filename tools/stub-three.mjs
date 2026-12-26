// A THREE AND A DOM SMALL ENOUGH TO IMPORT THE GAME WITHOUT A BROWSER.
//
// The modules worth checking - world generation, sprint routes, drop points, the upgrade maths -
// are pure functions, but they sit in files that also build meshes, and a file has to import
// before any of it can be called. This is the smallest fake that lets those imports succeed.
//
// It is deliberately DUMB. It draws nothing and asserts nothing; anything a check asks of it
// gets a shape-correct answer and no behaviour. A stub that starts imitating three.js is a second
// renderer to keep in step with the first, and the checks it passes stop meaning anything.
class Col {
  constructor(c) { this.v = c }
  clone() { return new Col(this.v) }
  copy(o) { this.v = o.v; return this }
  setHex(h) { this.v = h; return this }
  set(c) { this.v = c; return this }
  // A COLOUR THAT PRINTS AS ITSELF. Without this, String(mat.color) is "[object Object]" for
  // every colour alike, and a tally of what the town wears comes back saying all 26 pedestrians
  // are identical - which is exactly what it told me, convincingly, before I checked the stub
  // rather than the game. A measuring instrument that reports equal for everything is worse than
  // no instrument, so this one has to say what it holds.
  toString() { return typeof this.v === 'number' ? '#' + this.v.toString(16).padStart(6, '0') : String(this.v) }
  getHexString() { return String(this).replace('#', '') }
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
  add(...o) { this.children.push(...o); return this }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); return this }
  traverse(f) { f(this); for (const c of this.children) c.traverse && c.traverse(f) }
}
class Mesh extends Obj3 {
  constructor(geo, mat) { super(); this.geometry = geo; this.material = mat }
}
// CLASSES, NOT FACTORIES. The game writes `new T.BoxGeometry(...)`, and an arrow function is not
// a constructor - the first run of these checks died on exactly that.
class Geo { dispose() {} }
// BoxGeometry remembers its size too, for the same reason PlaneGeometry does: a check needs to be
// able to ask a building how big the thing it drew actually is.
class BoxGeo extends Geo { constructor(w = 1, h = 1, d = 1) { super(); this.parameters = { width: w, height: h, depth: d } } }
// PlaneGeometry remembers its size, so a check can work out what each ground slab covers and
// compare that with what surfaceAt claims. Without this the stub cannot answer "what is drawn
// here", which is the one question the island's waterline bug turned on.
class PlaneGeo extends Geo { constructor(w = 1, d = 1) { super(); this.parameters = { width: w, height: d } } }
class Mat {
  constructor(o = {}) { Object.assign(this, o); this.color = new Col(o.color ?? 0xffffff) }
  dispose() {}
}

export const THREE = {
  Group: Obj3, Object3D: Obj3, Scene: Obj3, Mesh,
  BoxGeometry: BoxGeo, PlaneGeometry: PlaneGeo, BufferGeometry: Geo, SphereGeometry: Geo,
  CylinderGeometry: Geo, ConeGeometry: Geo, CircleGeometry: Geo, EdgesGeometry: Geo,
  MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, MeshStandardMaterial: Mat,
  MeshPhongMaterial: Mat, LineBasicMaterial: Mat, SpriteMaterial: Mat,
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
  OrthographicCamera: Obj3, PerspectiveCamera: Obj3,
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
export const drawnFills = () => ctx2dState._fills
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
