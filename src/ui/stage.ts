import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface StageColors { backdrop: string; floor: string; skin: string; layer: string }

/** The fitting room: camera, light, floor and mannequin. Garments are added by garmentView. World units are metres. */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.04, 30)
  readonly controls: OrbitControls
  readonly garment = new THREE.Group()
  private body?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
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
    this.scene.add(this.floor, this.garment)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enablePan = false
    this.controls.minDistance = 0.3; this.controls.maxDistance = 6.5
    this.controls.maxPolarAngle = Math.PI * 0.56
    this.controls.addEventListener('change', () => this.draw())
    this.renderer.domElement.style.touchAction = 'pan-y'
    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(host)
    this.look('front', false)
    this.resize()
  }

  setColors(c: StageColors) {
    this.floor.material.color.set(c.floor)
    if (this.body) {
      this.body.material.color.set(c.skin)
      ;(this.body.material.userData.layer as { value: THREE.Color }).value.set(c.layer)
    }
    this.draw()
  }

  setBody(positions: Float32Array, vertices: number, triangles: Uint16Array, layerEdge: Float32Array, colors: StageColors) {
    const pos = new Float32Array(vertices * 3)
    for (let i = 0; i < pos.length; i++) pos[i] = positions[i] / 1000
    if (!this.body) {
      const layer = { value: new THREE.Color(colors.layer) }
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 })
      mat.userData.layer = layer
      mat.onBeforeCompile = (s) => {
        s.uniforms.uLayer = layer
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLayer; varying float vLayer;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLayer; varying float vLayer;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nfloat w = fwidth(vLayer); diffuseColor.rgb = mix(diffuseColor.rgb, uLayer, smoothstep(-w, w, vLayer));')
      }
      const geo = new THREE.BufferGeometry()
      geo.setIndex(new THREE.BufferAttribute(triangles, 1))
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      this.body = new THREE.Mesh(geo, mat)
      this.body.castShadow = this.body.receiveShadow = true
      this.scene.add(this.body)
    }
    const g = this.body.geometry
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aLayer', new THREE.BufferAttribute(layerEdge, 1))
    g.computeVertexNormals(); g.computeBoundingSphere()
    let top = 0
    for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i])
    const changed = Math.abs(top - this.height) > 0.001
    this.height = top
    this.setColors(colors)
    if (changed) this.controls.target.y = this.targetY()
    this.controls.update()
    this.draw()
  }

  private zoomed = true
  /** Whether the closer view shows the lower half of the body, for skirts. */
  low = false
  private box: THREE.Box3 | null = null
  /** Frames this part of the scene in the closer view instead of half the figure. Tells whether that changes the picture. */
  frame(box: THREE.Box3 | null) {
    const near = (a: THREE.Box3 | null, b: THREE.Box3 | null) => (a && b ? a.min.distanceTo(b.min) + a.max.distanceTo(b.max) < 0.06 : a === b)
    if (near(box, this.box)) return false
    this.box = box
    return true
  }
  private targetY() { return this.height * (this.zoomed ? (this.low ? 0.36 : 0.68) : 0.5) }

  /** Turns the camera to a named view; zoomed frames the half of the body that the garment covers. */
  look(view: 'front' | 'side' | 'back', animate = true, zoomed = this.zoomed) {
    this.zoomed = zoomed
    const angle = { front: 0.32, side: Math.PI / 2, back: Math.PI - 0.25 }[view]
    const close = zoomed ? this.box : null, target = new THREE.Vector3(0, this.targetY(), 0)
    if (close) { close.getCenter(target); if (close.min.x < 0) target.x = 0 }
    // On low screens the buttons cover a good part of the picture, so step back to keep the figure clear of them.
    const clear = 1 - 150 / Math.max(300, this.host.clientHeight || 800)
    // Small things are shown large, but with some of the figure round them.
    const tall = close ? Math.max(0.3, (close.max.y - close.min.y) * 1.22) : 0, wide = close ? Math.max(close.max.x - close.min.x, close.max.z - close.min.z) * 1.15 : 0
    const r = close ? Math.max(tall / clear, wide / this.camera.aspect) / 2 / Math.tan((14 * Math.PI) / 180) + wide * 0.35 : Math.max(zoomed ? 2.35 : 4.35, (zoomed ? 0.84 : 1.8) / clear / 0.5) * (this.height / 1.7) * Math.max(1, 0.82 / this.camera.aspect)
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
  showBody(on: boolean, floor = true) { if (this.body) this.body.visible = on; this.floor.visible = floor; this.draw() }

  dispose() {
    cancelAnimationFrame(this.anim)
    this.watch.disconnect()
    this.controls.dispose()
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
