import { Appearance } from './appearance'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'



/** The fitting room: camera, light, floor and mannequin. Garments are added by garmentView. World units are metres. */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30)
  readonly controls: OrbitControls
  readonly garment = new THREE.Group()
  readonly appearance = new Appearance(()=>this.draw())
  private lower = false
  private floor: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>
  private queued = false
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

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1.5))
    const key = new THREE.DirectionalLight(0xfff4e6, 2.6)
    key.position.set(1.9, 3.1, 2.4)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const c = key.shadow.camera
    c.left = -0.9; c.right = 0.9; c.top = 1.2; c.bottom = -1.2; c.near = 1; c.far = 8
    key.target.position.set(0, 1, 0)
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 4
    this.scene.add(key, key.target)
    const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1)
    rim.position.set(-2.4, 2.2, -2)
    this.scene.add(rim)

    this.floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 72), new THREE.MeshStandardMaterial({ roughness: 1 }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.scene.add(this.floor, this.garment, this.appearance.group)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enablePan = false
    this.controls.minDistance = 0.9; this.controls.maxDistance = 6.5
    this.controls.maxPolarAngle = Math.PI * 0.56
    this.controls.addEventListener('change', () => this.draw())
    this.renderer.domElement.style.touchAction = 'pan-y'
    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(host)
    this.look('front', false)
    this.resize()
  }

  frame(height:number, lower:boolean) {
    this.floor.material.color.set('#1d7161')
    this.height=height/1000
    this.lower=lower
  }

  private zoomed = true
  private targetY() { return this.height * (this.zoomed ? (this.lower ? .51 : .73) : .5) }

  /** Turns the camera to a named view; zoomed frames the upper body. */
  look(view: 'front' | 'side' | 'back', animate = true, zoomed = this.zoomed) {
    this.zoomed = zoomed
    const angle = { front: 0.32, side: Math.PI / 2, back: Math.PI - 0.25 }[view]
    const target = new THREE.Vector3(0, this.targetY(), 0)
    // On low screens the buttons cover a good part of the picture, so step back to keep the figure clear of them.
    const clear = 1 - 150 / Math.max(300, this.host.clientHeight || 800)
    const r = Math.max(zoomed ? 2.35 : 4.35, (zoomed ? 0.84 : 1.8) / clear / 0.5) * (this.height / 1.7) * Math.max(1, 0.82 / this.camera.aspect)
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



  dispose() {
    cancelAnimationFrame(this.anim)
    this.watch.disconnect()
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
    requestAnimationFrame(() => { this.queued = false; this.renderer.render(this.scene, this.camera) })
  }
}
