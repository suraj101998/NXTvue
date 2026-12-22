import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * The "Nova Agent" robot from the Chainmind design, built entirely from primitives.
 * No images or video: one transparent WebGL canvas that sits behind the page content.
 */
export interface NovaScene {
  setTheme: (dark: boolean) => void
  setSize: (w: number, h: number) => void
  setPointer: (x: number, y: number) => void
  /** Scroll progress in viewport heights (scrollY / innerHeight). 0 = intro pose, >=1 = close-up on the face. */
  setScroll: (p: number) => void
  render: (timeSec: number) => void
  dispose: () => void
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function rrShape(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}

/** Map every vertex to 0..1 across the geometry bounds, so a gradient texture wraps the whole frame. */
function remapUV(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x)
    uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y)
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function ringTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const grad = g.createConicGradient(-Math.PI / 4, 256, 256)
  const stops = ['#ff3d8b', '#ff5a5f', '#ff8a3d', '#ffb347', '#ff8a3d', '#ff5a5f', '#ff3d8b']
  stops.forEach((s, i) => grad.addColorStop(i / (stops.length - 1), s))
  g.fillStyle = grad
  g.fillRect(0, 0, 512, 512)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function faceCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  let last = -1
  const draw = (open: number) => {
    const q = Math.round(open * 50) / 50
    if (q === last) return
    last = q
    g.fillStyle = '#000'
    g.fillRect(0, 0, 512, 512)
    g.fillStyle = '#fff'
    g.shadowColor = 'rgba(255,255,255,.9)'
    g.shadowBlur = 18
    for (const [x, y] of [
      [196, 262],
      [316, 252],
    ]) {
      g.beginPath()
      g.ellipse(x, y, 30, Math.max(3, 38 * q), 0, 0, Math.PI * 2)
      g.fill()
    }
    tex.needsUpdate = true
  }
  draw(1)
  return { tex, draw }
}

export function createNovaScene(canvas: HTMLCanvasElement): NovaScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = envRT.texture

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)

  // ---- lights
  const hemi = new THREE.HemisphereLight(0xfff6ee, 0xd9d2c8, 0.7)
  const key = new THREE.DirectionalLight(0xfff3e6, 1.7)
  key.position.set(-3, 5, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 6
  key.shadow.bias = -0.0005
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 })
  const rim = new THREE.DirectionalLight(0xfff0e6, 1.2)
  rim.position.set(4, 2, -4)
  const fill = new THREE.PointLight(0xff9a6a, 2.2, 6)
  fill.position.set(-3.2, 1.2, 0.6)
  scene.add(hemi, key, rim, fill)

  // ---- materials
  const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p)
  const shell = phys({ color: 0xeeebe6, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.3 })
  const shellLight = phys({ color: 0xf8f6f2, roughness: 0.34, clearcoat: 0.3, clearcoatRoughness: 0.3 })
  const dark = phys({ color: 0x1b1b1f, roughness: 0.55, metalness: 0.3 })
  const deep = phys({ color: 0x0f0f12, roughness: 0.6 })
  const pedestalMat = phys({ color: 0x2a2928, roughness: 0.9 })
  const ringMap = ringTexture()
  const ring = phys({
    color: 0xffffff,
    map: ringMap,
    emissive: 0xffffff,
    emissiveMap: ringMap,
    emissiveIntensity: 0.22,
    roughness: 0.5,
    clearcoat: 0.35,
  })
  const face = faceCanvas()
  const screen = phys({
    color: 0x050507,
    roughness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: 0xffffff,
    emissiveMap: face.tex,
    emissiveIntensity: 1.6,
  })
  const envMats = [shell, shellLight, dark, deep, pedestalMat, ring, screen]

  // ---- helpers
  const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat)
    m.castShadow = m.receiveShadow = true
    return m
  }
  const ball = (r: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat)
    m.castShadow = true
    return m
  }
  const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
    o.position.set(x, y, z)
    return o
  }
  const frame = (ow: number, oh: number, or: number, iw: number, ih: number, ir: number, depth: number, bevel: number, mat: THREE.Material) => {
    const s = rrShape(ow, oh, or)
    s.holes.push(rrShape(iw, ih, ir))
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 10,
    })
    remapUV(geo)
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = m.receiveShadow = true
    return m
  }

  const robot = new THREE.Group()
  scene.add(robot)

  // pedestal
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.6, 1.7), pedestalMat)
  pedestal.position.set(0, -2.22, 0)
  pedestal.receiveShadow = true
  pedestal.castShadow = true
  scene.add(pedestal)

  const body = new THREE.Group()
  robot.add(body)

  // legs + feet
  for (const s of [-1, 1]) {
    body.add(at(rbox(0.46, 0.22, 0.62, 0.09, shellLight), s * 0.3, -1.31, 0.06))
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16), dark)
    body.add(at(ankle, s * 0.3, -1.14, 0))
    body.add(at(rbox(0.36, 0.5, 0.36, 0.1, shell), s * 0.3, -0.83, 0))
    body.add(at(ball(0.16, dark), s * 0.3, -0.56, 0))
  }
  // pelvis + torso
  body.add(at(rbox(1.0, 0.22, 0.7, 0.08, dark), 0, -0.48, 0))
  const torso = at(rbox(1.22, 1.12, 0.92, 0.24, shell), 0, 0.16, 0)
  body.add(torso)
  body.add(at(rbox(1.0, 0.14, 0.78, 0.07, shellLight), 0, 0.72, 0))
  const ledColors = [0xff8a3d, 0xff5a5f, 0xff3d8b]
  ledColors.forEach((c, i) => {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 12, 8),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }),
    )
    body.add(at(led, (i - 1) * 0.12, 0.5, 0.47))
  })
  for (const s of [-1, 1]) {
    body.add(at(rbox(0.2, 0.4, 0.08, 0.09, deep), s * 0.24, 0.06, 0.45))
  }
  // neck
  body.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 24), deep), 0, 0.88, 0))

  // arms
  const arms: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const arm = new THREE.Group()
    arm.position.set(s * 0.8, 0.45, 0)
    arm.rotation.z = s * 0.16
    arm.add(ball(0.18, dark))
    arm.add(at(rbox(0.28, 0.5, 0.3, 0.11, shell), 0, -0.34, 0))
    arm.add(at(ball(0.13, dark), 0, -0.64, 0))
    const fore = new THREE.Group()
    fore.position.set(0, -0.64, 0)
    fore.rotation.x = -0.35
    fore.add(at(rbox(0.3, 0.46, 0.32, 0.11, shell), 0, -0.28, 0))
    fore.add(at(rbox(0.32, 0.22, 0.36, 0.1, shellLight), 0, -0.58, 0))
    fore.add(at(rbox(0.07, 0.16, 0.1, 0.03, shellLight), s * 0.19, -0.62, 0.1))
    arm.add(fore)
    body.add(arm)
    arms.push(arm)
  }

  // head
  const head = new THREE.Group()
  head.position.set(0, 0.86, 0)
  body.add(head)
  const skullY = 0.72
  head.add(at(rbox(1.5, 1.42, 1.3, 0.2, shell), 0, skullY, 0))
  head.add(at(rbox(1.28, 1.14, 0.9, 0.14, dark), 0, skullY, -0.72))
  const bar = new THREE.BoxGeometry(0.1, 0.035, 0.02)
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(bar, deep)
    const onTop = i % 4 === 0
    if (onTop) {
      m.position.set((Math.random() - 0.5) * 1.0, skullY + 0.575, -0.72 + (Math.random() - 0.5) * 0.6)
      m.rotation.x = Math.PI / 2
    } else {
      m.position.set((Math.random() - 0.5) * 1.0, skullY + (Math.random() - 0.5) * 0.85, -1.18)
    }
    m.scale.x = 0.6 + Math.random() * 1.2
    head.add(m)
  }
  head.add(at(frame(1.5, 1.44, 0.3, 1.08, 1.02, 0.2, 0.1, 0.03, ring), 0, skullY, 0.6))
  head.add(at(frame(1.08, 1.02, 0.2, 0.86, 0.8, 0.12, 0.06, 0.012, shellLight), 0, skullY, 0.63))
  const screenGeo = new THREE.ShapeGeometry(rrShape(0.9, 0.84, 0.14), 12)
  remapUV(screenGeo)
  head.add(at(new THREE.Mesh(screenGeo, screen), 0, skullY, 0.665))
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 28), shellLight)
    ear.rotation.z = Math.PI / 2
    ear.castShadow = true
    head.add(at(ear, s * 0.8, skullY, -0.05))
  }
  const cable = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 10, 24, Math.PI), dark)
  cable.rotation.y = Math.PI / 2
  cable.rotation.z = Math.PI
  head.add(at(cable, 0.88, skullY - 0.1, -0.05))

  // ---- state
  const pointer = { x: 0, y: 0, cx: 0, cy: 0 }
  const scroll = { target: 0, value: 0 }
  let aspect = 1
  let blinkAt = 2.5
  let blinkT = -1

  const setTheme = (isDark: boolean) => {
    hemi.color.set(isDark ? 0xffeadf : 0xfff6ee)
    hemi.groundColor.set(isDark ? 0x2a1424 : 0xcfd4ec)
    hemi.intensity = isDark ? 0.3 : 0.7
    key.intensity = isDark ? 1.5 : 1.7
    rim.color.set(isDark ? 0xffdcb8 : 0xfff0e6)
    rim.intensity = isDark ? 2.4 : 1.2
    fill.intensity = isDark ? 3.4 : 2.2
    pedestalMat.color.set(isDark ? 0x2a1520 : 0x2b2a38)
    for (const m of envMats) m.envMapIntensity = isDark ? 0.5 : 0.9
  }
  setTheme(false)

  const setSize = (w: number, h: number) => {
    if (!w || !h) return
    renderer.setSize(w, h, false)
    aspect = w / h
    camera.aspect = aspect
    camera.updateProjectionMatrix()
  }

  const render = (t: number) => {
    pointer.cx += (pointer.x - pointer.cx) * 0.06
    pointer.cy += (pointer.y - pointer.cy) * 0.06
    const px = pointer.cx
    const py = pointer.cy

    // blink
    if (blinkT < 0 && t > blinkAt) blinkT = t
    if (blinkT >= 0) {
      const k = (t - blinkT) / 0.18
      if (k >= 1) {
        blinkT = -1
        blinkAt = t + 2.5 + Math.random() * 3
        face.draw(1)
      } else {
        face.draw(1 - 0.9 * Math.sin(k * Math.PI))
      }
    }

    // scroll: eased toward its target, then mapped onto the intro -> close-up pose (smoothstep)
    scroll.value += (scroll.target - scroll.value) * 0.08
    const k = Math.min(1, Math.max(0, scroll.value / 0.9))
    const s = k * k * (3 - 2 * k)

    const zoom = aspect < 1 ? 1.25 : 1
    camera.position.set(
      px * 0.25,
      lerp(0.9, 1.95, s) - py * 0.1,
      lerp(11.2, 6.9, s) * zoom,
    )
    camera.lookAt(0, lerp(0.1, 1.72, s), 0)

    body.position.y = Math.sin(t * 1.4) * 0.02
    body.rotation.y = lerp(-0.42, 0, s) + px * 0.12 - 0.06 * (1 - s)
    head.rotation.y = lerp(-0.6, 0, s) + px * 0.45 + Math.sin(t * 0.8) * 0.03
    head.rotation.x = lerp(0.16, 0, s) + py * 0.18
    head.rotation.z = lerp(0.22, 0, s)
    arms[0].rotation.x = Math.sin(t * 1.2) * 0.05
    arms[1].rotation.x = -Math.sin(t * 1.2) * 0.05

    renderer.render(scene, camera)
  }

  const dispose = () => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
    })
    for (const m of envMats) m.dispose()
    ringMap.dispose()
    face.tex.dispose()
    envRT.dispose()
    pmrem.dispose()
    renderer.dispose()
  }

  return {
    setTheme,
    setSize,
    setPointer: (x, y) => {
      pointer.x = x
      pointer.y = y
    },
    setScroll: (p) => {
      scroll.target = p
    },
    render,
    dispose,
  }
}
