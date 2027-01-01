import { Motion, type Moment } from './motion'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Appearance } from './appearance'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'



/** The fitting room: camera, light, floor and mannequin. Garments are added by garmentView. World units are metres. */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.04, 30)
  readonly controls: OrbitControls
  readonly garment = new THREE.Group()
  readonly appearance = new Appearance(()=>this.draw())
  private figure = new THREE.Group()
  private lower = false
  private pair = false
  private floor: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>
  /** Called for every moment of a movement, and when one has to be waited for. */
  onMoment: Moment = () => {}
  onWaiting: (waiting: boolean) => void = () => {}
  readonly motion = new Motion(this.appearance.bones, (M, c) => this.onMoment(M, c), () => this.draw(), (w) => this.onWaiting(w))
  private queued = false
  private disposed=false
  private height = 1.7
  private anim = 0
  private watch: ResizeObserver

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NeutralToneMapping
    host.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'

    // A bright room gives soft light from all sides; one large lamp models the folds.
    const maker = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = maker.fromScene(new RoomEnvironment(), 0.05).texture
    this.scene.environmentIntensity = 0.3
    maker.dispose()
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xc9b8a8, 0.3))
    const key = new THREE.DirectionalLight(0xfff1e0, 2.5)
    key.position.set(2.5, 2.9, 1.9)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const c = key.shadow.camera
    c.left = -0.9; c.right = 0.9; c.top = 1.2; c.bottom = -1.2; c.near = 1; c.far = 8
    key.target.position.set(0, 1, 0)
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 7
    this.scene.add(key, key.target)
    const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1)
    rim.position.set(-2.4, 2.2, -2)
    rim.intensity=1.3
    const fill=new THREE.DirectionalLight(0xffeee6,.45)
    fill.position.set(-1.6,2.1,2.8)
    this.scene.add(rim,fill)

    this.floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 72), new THREE.MeshStandardMaterial({ roughness: 1 }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.figure.add(this.appearance.group)
    this.scene.add(this.floor, this.garment, this.figure)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enablePan = false
    this.controls.minDistance = 0.3; this.controls.maxDistance = 6.5
    this.controls.maxPolarAngle = Math.PI * 0.56
    this.controls.addEventListener('change', () => this.draw())
    this.renderer.domElement.style.touchAction = 'pan-y'
    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(host)
    document.addEventListener('visibilitychange', this.awake)
    this.look('front', false)
    this.resize()
    if (import.meta.env.DEV) (window as unknown as { __stage: Stage }).__stage = this
  }

  private awake = () => this.draw()

  setFigure(height:number, lower:boolean, pair=false) {
    this.pair=pair
    this.floor.material.color.set('#1d7161')
    this.height=height/1000
    this.lower=lower
  }

  private zoomed = true
  /** Whether the closer view shows the lower half of the body, for skirts. */
  low = false
  /** Heights (m) of a very close view that overrides the others. */
  close: { from: number; to: number } | null = null
  private box: THREE.Box3 | null = null
  /** Frames this part of the scene in the closer view instead of half the figure. Tells whether that changes the picture. */
  frame(box: THREE.Box3 | null) {
    const near = (a: THREE.Box3 | null, b: THREE.Box3 | null) => (a && b ? a.min.distanceTo(b.min) + a.max.distanceTo(b.max) < 0.06 : a === b)
    if (near(box, this.box)) return false
    this.box = box
    return true
  }
  private targetY() { return this.height * (this.zoomed ? (this.low ? 0.36 : this.pair ? .62 : this.lower ? .51 : .73) : 0.5) }

  /** Turns the camera to a named view; zoomed frames the half of the body that the garment covers. */
  look(view: 'front' | 'side' | 'back', animate = true, zoomed = this.zoomed) {
    this.zoomed = zoomed
    const angle = { front: 0.32, side: Math.PI / 2, back: Math.PI - 0.25 }[view]
    const close = zoomed ? this.box : null, target = new THREE.Vector3(0, this.targetY(), 0)
    const c = this.close
    if (c) target.y = (c.from + c.to) / 2
    else if (close) { close.getCenter(target); if (close.min.x < 0) target.x = 0 }
    // On low screens the buttons cover a good part of the picture, so step back to keep the figure clear of them.
    const clear = 1 - 150 / Math.max(300, this.host.clientHeight || 800)
    // Small things are shown large, but with some of the figure round them.
    const tall = close ? Math.max(0.3, (close.max.y - close.min.y) * 1.22) : 0, wide = close ? Math.max(close.max.x - close.min.x, close.max.z - close.min.z) * 1.15 : 0
    const r = c ? ((c.to - c.from) / clear / 2 / Math.tan((14 * Math.PI) / 180) + 0.14) * Math.max(1, 0.8 / this.camera.aspect) : close ? Math.max(tall / clear, wide / this.camera.aspect) / 2 / Math.tan((14 * Math.PI) / 180) + wide * 0.35 : Math.max(zoomed ? 2.35 : 4.35, (zoomed ? 0.84 : 1.8) / clear / 0.5) * (this.height / 1.7) * Math.max(1, 0.82 / this.camera.aspect)
    const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls?.target ?? target))
    const to = new THREE.Spherical(r, 1.48, angle)
    const apply = (t: number) => {
      const th = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)) * t
      this.camera.position.setFromSpherical(new THREE.Spherical(from.radius + (to.radius - from.radius) * t, from.phi + (to.phi - from.phi) * t, th)).add(target)
      this.controls?.target.copy(target)
      this.camera.lookAt(target)
      this.controls?.update()
      this.draw()
    }
    cancelAnimationFrame(this.anim)
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply(1)
    const t0 = performance.now()
    const step = () => { const t = Math.min(1, (performance.now() - t0) / 450); apply(1 - (1 - t) ** 3); if (t < 1) this.anim = requestAnimationFrame(step) }
    step()
  }

  private tapes = new THREE.Group()
  /** Lays a tape measure on the body: a flat band along the given line (mm). */
  showTape(t: { points: [number, number, number][]; closed: boolean } | null, color = '#ffd21f') {
    if (!this.tapes.parent) this.scene.add(this.tapes)
    this.tapes.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    this.tapes.clear()
    if (t && t.points.length > 1) {
      const P = t.points.map((p) => new THREE.Vector3(p[0] / 1000, p[1] / 1000, p[2] / 1000))
      const curve = new THREE.CatmullRomCurve3(P, t.closed, 'centripetal')
      const g = new THREE.TubeGeometry(curve, 160, 0.0055, 8, t.closed)
      this.tapes.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.35 })))
    }
    this.draw()
  }

  /** Hides the figure for garments that are shown on their own, and the floor for things that do not stand on it. */
  showBody(on: boolean, floor = true) { this.figure.visible = on; this.floor.visible = floor; this.draw() }

  dispose() {
    cancelAnimationFrame(this.anim)
    this.disposed=true
    this.watch.disconnect()
    document.removeEventListener('visibilitychange', this.awake)
    this.motion.dispose()
    this.controls.dispose()
    this.appearance.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.draw()
  }

  draw() {
    if (this.queued) return
    this.queued = true
    requestAnimationFrame(now => {
      this.queued=false
      if(this.disposed)return
      if(this.motion.advance(now))this.draw()
      this.renderer.render(this.scene, this.camera)
    })
  }
}
