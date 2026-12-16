import { useEffect, useRef } from "react"
import * as THREE from "three"

const STAR_COUNT = 170

const STAR_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aTint;
uniform float uTime;
varying float vAlpha;
varying float vSky;
varying vec3 vTint;
void main() {
  float twinkle = 0.5 + 0.5 * sin(uTime * 1.8 + aPhase);
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (0.78 + twinkle * 0.42);
  gl_Position = projectionMatrix * viewPosition;
  vAlpha = 0.22 + twinkle * 0.68;
  vSky = smoothstep(-0.15, 0.6, position.y);
  vTint = aTint;
}
`

const STAR_FRAGMENT = /* glsl */ `
precision highp float;
varying float vAlpha;
varying float vSky;
varying vec3 vTint;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float glow = exp(-r * r * 3.8) * (1.0 - smoothstep(0.82, 1.0, r));
  gl_FragColor = vec4(vTint * (0.72 + glow), glow * vAlpha * vSky);
}
`

type TimedGroup = {
  group: THREE.Group
  startedAt: number
  duration: number
}

type Meteor = TimedGroup & {
  velocityX: number
  velocityY: number
}

function disposeGroup(group: THREE.Group) {
  group.traverse((object) => {
    if (!(object instanceof THREE.Line)) return
    object.geometry.dispose()
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    materials.forEach((material) => material.dispose())
  })
}

export default function AncientStormCanvas({ animate = true }: { animate?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      })
    } catch {
      return
    }

    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
    camera.position.z = 5

    const starGeometry = new THREE.BufferGeometry()
    const starPositions = new Float32Array(STAR_COUNT * 3)
    const starSizes = new Float32Array(STAR_COUNT)
    const starPhases = new Float32Array(STAR_COUNT)
    const starTints = new Float32Array(STAR_COUNT * 3)
    for (let i = 0; i < STAR_COUNT; i++) {
      starPositions[i * 3 + 1] = Math.random() * 2 - 1
      starSizes[i] = 1.1 + Math.random() * 2.1
      starPhases[i] = Math.random() * Math.PI * 2
      const tint = Math.random()
      starTints.set(tint > 0.82 ? [0.55, 0.78, 1] : [0.78, 0.88, 1], i * 3)
    }
    starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3))
    starGeometry.setAttribute("aSize", new THREE.BufferAttribute(starSizes, 1))
    starGeometry.setAttribute("aPhase", new THREE.BufferAttribute(starPhases, 1))
    starGeometry.setAttribute("aTint", new THREE.BufferAttribute(starTints, 3))

    const starMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    scene.add(new THREE.Points(starGeometry, starMaterial))

    const meteors: Meteor[] = []
    const bolts: TimedGroup[] = []
    let aspect = 1
    let lastFrame = performance.now()
    let nextMeteorAt = lastFrame + 2400
    let nextBoltAt = lastFrame + 1900
    let raf = 0

    const addLine = (group: THREE.Group, points: THREE.Vector3[], color: number, opacity: number) => {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      line.userData.baseOpacity = opacity
      group.add(line)
    }

    const makeBolt = () => {
      const group = new THREE.Group()
      const startX = (Math.random() * 2 - 0.9) * aspect
      const direStrike = startX > aspect * 0.15
      const glowColor = direStrike ? 0xff466e : 0x3ca7ff
      const coreColor = direStrike ? 0xffd5e0 : 0xc3f4ff
      const points = [new THREE.Vector3(startX, 1.15, 0)]
      let x = startX
      let y = 1.15
      while (y > -0.05) {
        y -= 0.1 + Math.random() * 0.12
        x += (Math.random() - 0.5) * 0.24
        points.push(new THREE.Vector3(x, y, 0))
      }

      addLine(group, points, glowColor, 0.45)
      addLine(group, points, coreColor, 0.95)
      for (let branch = 0; branch < 4; branch++) {
        const index = 2 + Math.floor(Math.random() * Math.max(1, points.length - 4))
        const origin = points[index]
        const direction = branch % 2 === 0 ? 1 : -1
        const end = new THREE.Vector3(
          origin.x + direction * (0.12 + Math.random() * 0.3),
          origin.y - 0.16 - Math.random() * 0.2,
          origin.z,
        )
        const middle = new THREE.Vector3(
          (origin.x + end.x) / 2 + direction * 0.05,
          (origin.y + end.y) / 2,
          origin.z,
        )
        const branchPoints = [origin, middle, end]
        addLine(group, branchPoints, glowColor, 0.4)
        addLine(group, branchPoints, coreColor, 0.72)
      }
      scene.add(group)
      bolts.push({ group, startedAt: performance.now(), duration: 540 })
      window.dispatchEvent(new Event("trr-lightning"))
    }

    const spawnMeteor = (now: number) => {
      const group = new THREE.Group()
      const head = new THREE.Vector3(0, 0, 0)
      const tail = new THREE.Vector3(0.3, 0.18, 0)
      addLine(group, [tail, head], 0x46b9ff, 0.4)
      addLine(group, [tail.clone().multiplyScalar(0.76), head], 0xe7fbff, 0.95)
      group.position.set((Math.random() * 1.6 - 0.3) * aspect, 0.35 + Math.random() * 0.65, 0.25)
      scene.add(group)
      meteors.push({
        group,
        startedAt: now,
        duration: 1150 + Math.random() * 450,
        velocityX: -(0.52 + Math.random() * 0.4),
        velocityY: -(0.4 + Math.random() * 0.35),
      })
    }

    const disposeTimedGroup = (item: TimedGroup) => {
      scene.remove(item.group)
      disposeGroup(item.group)
    }

    const resize = () => {
      const width = Math.max(1, canvas.clientWidth)
      const height = Math.max(1, canvas.clientHeight)
      aspect = width / height
      camera.left = -aspect
      camera.right = aspect
      camera.top = 1
      camera.bottom = -1
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      for (let i = 0; i < STAR_COUNT; i++) {
        starPositions[i * 3] = (Math.random() * 2 - 1) * aspect
      }
      starGeometry.attributes.position.needsUpdate = true
      renderer.render(scene, camera)
    }

    const frame = (now: number) => {
      const delta = Math.min(now - lastFrame, 50) / 1000
      lastFrame = now
      starMaterial.uniforms.uTime.value = now / 1000

      if (now >= nextBoltAt) {
        makeBolt()
        nextBoltAt = now + 5800 + Math.random() * 6800
      }
      if (now >= nextMeteorAt && meteors.length < 2) {
        spawnMeteor(now)
        nextMeteorAt = now + 2800 + Math.random() * 5200
      }

      for (let i = bolts.length - 1; i >= 0; i--) {
        const bolt = bolts[i]
        const age = now - bolt.startedAt
        const flicker = age < 90 ? 1 : age < 150 ? 0.16 : age < 245 ? 0.85 : Math.max(0, (bolt.duration - age) / 300)
        bolt.group.traverse((object) => {
          if (object instanceof THREE.Line) {
            const material = object.material as THREE.LineBasicMaterial
            material.opacity = object.userData.baseOpacity * flicker
          }
        })
        if (age >= bolt.duration) {
          disposeTimedGroup(bolt)
          bolts.splice(i, 1)
        }
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const meteor = meteors[i]
        const age = now - meteor.startedAt
        const progress = age / meteor.duration
        const fade = Math.min(1, progress * 8, (1 - progress) * 4)
        meteor.group.position.x += meteor.velocityX * delta
        meteor.group.position.y += meteor.velocityY * delta
        meteor.group.traverse((object) => {
          if (object instanceof THREE.Line) {
            const material = object.material as THREE.LineBasicMaterial
            material.opacity = object.userData.baseOpacity * fade
          }
        })
        if (age >= meteor.duration) {
          disposeTimedGroup(meteor)
          meteors.splice(i, 1)
        }
      }

      renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const onVisibilityChange = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden && animate) {
        lastFrame = performance.now()
        raf = requestAnimationFrame(frame)
      } else if (!animate && !document.hidden) {
        renderer.render(scene, camera)
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange)
    if (animate && !document.hidden) raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener("visibilitychange", onVisibilityChange)
      observer.disconnect()
      bolts.forEach(disposeTimedGroup)
      meteors.forEach(disposeTimedGroup)
      starGeometry.dispose()
      starMaterial.dispose()
      renderer.dispose()
    }
  }, [animate])

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full pointer-events-none" />
}
