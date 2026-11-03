import { Billboard, OrbitControls, PerformanceMonitor, Sparkles, Trail } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { useEffect, useMemo, useRef, useState, type ComponentRef, type Ref } from 'react'
import * as THREE from 'three'
import { useBrainCtx } from '../brainContext'
import { achievements } from '../engine/achievements'
import type { AreaStats, HabitStats } from '../engine/brain'
import { useStore } from '../store'
import { Cortex, type HubTint } from './Cortex'
import { anchors, coreMaterial, fx, glowTexture, labelEls, view, now, pathwayMaterial, reveal } from './fx'
import { bridgeCurve, buildLayout, dendrites, hash, seeded, type NeuronLayout } from './layout'

const GREY = new THREE.Color('#5b6478')

function Glow({ color, scale, opacity = 1, spriteRef }: {
  color: THREE.ColorRepresentation
  scale: number
  opacity?: number
  spriteRef?: Ref<THREE.Sprite>
}) {
  return (
    <sprite ref={spriteRef} scale={scale}>
      <spriteMaterial
        map={glowTexture()}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </sprite>
  )
}

function Fibres({ positions, color, opacity }: { positions: Float32Array; color: THREE.Color; opacity: number }) {
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const m = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    return new THREE.LineSegments(g, m)
  }, [positions, color, opacity])
  useEffect(() => () => {
    obj.geometry.dispose()
    ;(obj.material as THREE.Material).dispose()
  }, [obj])
  return <primitive object={obj} />
}

function Neuron({ s, layout, color, index }: {
  s: HabitStats
  layout: NeuronLayout
  color: THREE.Color
  index: number
}) {
  const select = useStore((st) => st.select)
  const m = s.momentum / 100
  const bucket = Math.round(s.momentum / 5)
  const geo = useMemo(
    () => new THREE.TubeGeometry(layout.path, 96, 0.006 + (bucket / 20) * 0.026, 8, false),
    [layout.path, bucket],
  )
  const mat = useMemo(() => pathwayMaterial(color), [color])
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => () => mat.dispose(), [mat])

  const fibres = useMemo(
    () => dendrites(layout.pos, hash(s.habit.id), 6 + Math.round(m * 6), 0.5 + m * 0.4, 3),
    [layout.pos, s.habit.id, Math.round(m * 6)],
  )
  const soma = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Sprite>(null)
  const ring = useRef<THREE.Mesh>(null)
  const crown = useRef<THREE.Mesh>(null)
  const fired = useRef(-1)
  const delay = 0.8 + index * 0.13

  useFrame(() => {
    const t = now()
    const u = mat.uniforms
    u.uTime.value = t
    u.uStrength.value = THREE.MathUtils.lerp(u.uStrength.value, 0.08 + m * 0.92, 0.05)
    u.uReveal.value = reveal(delay + 0.3, 1.6)
    u.uFlicker.value = s.fading ? 1 : 0
    u.uRisk.value = s.atRisk ? 1 : 0
    u.uGold.value = s.hardwired ? 0.85 : 0

    const fireAt = fx.neuronFire[s.habit.id] ?? -10
    const ft = t - fireAt
    if (ft >= 0 && ft < 1.3) {
      u.uPulse.value = 1 - (1 - ft / 1.3) ** 2
      if (fired.current !== fireAt && ft > 0.55) {
        fx.regionFlash[s.habit.areaId] = t
      }
      if (ft > 1.2 && fired.current !== fireAt) {
        fired.current = fireAt
        fx.coreFlash = t
        fx.shake = t
      }
    } else u.uPulse.value = -1

    const rf = t - (fx.regionFlash[s.habit.areaId] ?? -10)
    const bump = (ft >= 0 && ft < 2 ? 1.6 * Math.exp(-ft * 4) : 0) + (rf >= 0 && rf < 2 ? 0.45 * Math.exp(-rf * 5) : 0)
    const base = (0.07 + m * 0.09) * reveal(delay, 0.7)
    const breathe = 1 + Math.sin(t * (1 + m * 2) + index) * 0.06
    soma.current?.scale.setScalar(base * breathe * (1 + bump))
    if (halo.current) {
      halo.current.scale.setScalar((0.35 + m * 0.7) * reveal(delay, 0.7) * (1 + bump * 0.8))
      ;(halo.current.material as THREE.SpriteMaterial).opacity =
        (s.fading ? 0.35 + 0.35 * Math.random() : 0.45 + m * 0.5) + bump * 0.3
    }
    if (ring.current) {
      const on = ft >= 0 && ft < 1
      ring.current.visible = on
      if (on) {
        ring.current.scale.setScalar(0.2 + ft * 3.2)
        ;(ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - ft) ** 2
      }
    }
    if (crown.current) crown.current.rotation.z = t * 0.8
  })

  const somaColor = s.atRisk ? '#ff4a3d' : s.hardwired ? '#ffd27a' : color
  const onClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    select(s.habit.areaId)
  }

  return (
    <group>
      <mesh geometry={geo} material={mat} />
      <Fibres positions={fibres} color={color} opacity={0.1 + m * 0.3} />
      <group position={layout.pos}>
        <mesh ref={soma} onClick={onClick} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial color={somaColor} toneMapped={false} />
        </mesh>
        <Glow spriteRef={halo} color={somaColor} scale={1} />
        <Billboard>
          <mesh ref={ring} visible={false}>
            <ringGeometry args={[0.92, 1, 64]} />
            <meshBasicMaterial color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          {s.hardwired && (
            <mesh ref={crown}>
              <ringGeometry args={[0.32, 0.34, 6]} />
              <meshBasicMaterial color="#ffd27a" transparent opacity={0.9} toneMapped={false} />
            </mesh>
          )}
        </Billboard>
      </group>
    </group>
  )
}

function Region({ a, hub, selected }: { a: AreaStats; hub: THREE.Vector3; selected: boolean }) {
  const select = useStore((s) => s.select)
  const color = useMemo(() => {
    const c = new THREE.Color(a.area.color)
    return a.dormant ? c.lerp(GREY, 0.55) : c
  }, [a.area.color, a.dormant])
  const fibres = useMemo(
    () => dendrites(hub, hash(a.area.id) + a.stage, 5 + a.stage * 5, 1.3 + a.stage * 0.28),
    [hub, a.area.id, a.stage],
  )
  const core = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Sprite>(null)
  const sel = useRef<THREE.Mesh>(null)
  const delay = 0.4 + a.index * 0.15
  const c = a.charge / 100

  useFrame(() => {
    const t = now()
    const rf = t - (fx.regionFlash[a.area.id] ?? -10)
    const bump = rf >= 0 && rf < 2 ? Math.exp(-rf * 3.5) : 0
    const rv = reveal(delay, 0.8)
    const pulse = a.dormant ? 0.85 + 0.15 * Math.sin(t * 0.8) : 1 + 0.08 * Math.sin(t * 2 + a.index)
    core.current?.scale.setScalar((0.16 + c * 0.12) * rv * pulse * (1 + bump * 0.9))
    halo.current?.scale.setScalar((1.2 + c * 1.6 + a.stage * 0.25) * rv * (1 + bump))
    if (sel.current) {
      sel.current.rotation.z = t * 0.6
      sel.current.scale.setScalar(selected ? 1 : 0.001)
    }
  })

  const onClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    select(selected ? null : a.area.id)
  }

  return (
    <group>
      <Fibres positions={fibres} color={color} opacity={a.dormant ? 0.06 : 0.1 + a.stage * 0.025} />
      <group position={hub}>
        <mesh ref={core} onClick={onClick} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
          <icosahedronGeometry args={[1, 3]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <Glow spriteRef={halo} color={color} scale={1} opacity={a.dormant ? 0.35 : 0.8} />
        <Sparkles
          count={8 + a.stage * 16}
          scale={2.6 + a.stage * 0.4}
          size={1.6 + a.stage * 0.6}
          speed={a.dormant ? 0.1 : 0.35}
          color={color}
          opacity={a.dormant ? 0.3 : 0.8}
        />
        <Billboard>
          <mesh ref={sel}>
            <ringGeometry args={[0.62, 0.66, 3, 1]} />
            <meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} />
          </mesh>
        </Billboard>
      </group>
    </group>
  )
}

function Bridge({ from, to, strength, colorA, colorB, i }: {
  from: THREE.Vector3
  to: THREE.Vector3
  strength: number
  colorA: string
  colorB: string
  i: number
}) {
  const curve = useMemo(() => bridgeCurve(from, to), [from, to])
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 80, 0.006 + strength * 0.022, 6, false), [curve, strength])
  const mat = useMemo(
    () => pathwayMaterial(new THREE.Color(colorA).lerp(new THREE.Color(colorB), 0.5)),
    [colorA, colorB],
  )
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    mat.uniforms.uTime.value = now()
    mat.uniforms.uStrength.value = strength * 0.7
    mat.uniforms.uReveal.value = reveal(2.2 + i * 0.1, 1.4)
  })
  return <mesh geometry={geo} material={mat} />
}

function Core({ charge, integration }: { charge: number; integration: number }) {
  const mat = useMemo(() => coreMaterial(), [])
  const g = useRef<THREE.Group>(null)
  const lattice = useRef<THREE.LineSegments>(null)
  const halo = useRef<THREE.Sprite>(null)
  const r1 = useRef<THREE.Mesh>(null)
  const r2 = useRef<THREE.Mesh>(null)
  const latticeGeo = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.45, 1)), [])

  useFrame(() => {
    const t = now()
    const flash = Math.max(0, Math.exp(-(t - fx.coreFlash) * 3)) * (t >= fx.coreFlash ? 1 : 0)
    mat.uniforms.uTime.value = t
    mat.uniforms.uCharge.value = THREE.MathUtils.lerp(mat.uniforms.uCharge.value, charge / 100, 0.04)
    mat.uniforms.uFlash.value = flash
    const rv = reveal(0, 1.2)
    g.current?.scale.setScalar(rv * (1 + flash * 0.18 + Math.sin(t * 1.6) * 0.02))
    if (lattice.current) {
      lattice.current.rotation.y = t * 0.15
      lattice.current.rotation.x = t * 0.07
    }
    halo.current?.scale.setScalar(3.5 + (charge / 100) * 3 + flash * 3)
    if (r1.current) r1.current.rotation.z = t * 0.25
    if (r2.current) r2.current.rotation.z = -t * 0.18
  })

  const ringOpacity = 0.12 + (integration / 100) * 0.7
  return (
    <group ref={g}>
      <mesh material={mat}>
        <sphereGeometry args={[0.8, 64, 64]} />
      </mesh>
      <lineSegments ref={lattice} geometry={latticeGeo}>
        <lineBasicMaterial color="#5ef2ff" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <Glow spriteRef={halo} color="#7fe9ff" scale={6} opacity={0.28} />
      <group rotation={[1.2, 0.2, 0]}>
        <mesh ref={r1}>
          <torusGeometry args={[2.1, 0.008, 8, 160]} />
          <meshBasicMaterial color="#9ef7ff" transparent opacity={ringOpacity} toneMapped={false} />
        </mesh>
      </group>
      <group rotation={[1.9, -0.5, 0.3]}>
        <mesh ref={r2}>
          <torusGeometry args={[2.5, 0.006, 8, 160]} />
          <meshBasicMaterial color="#d6a8ff" transparent opacity={ringOpacity * 0.8} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

/** Each unlocked achievement is a square gold frame orbiting the core on its own axis. */
function Structures({ count }: { count: number }) {
  const g = useRef<THREE.Group>(null)
  const frames = useMemo(() => {
    const r = seeded(31)
    return Array.from({ length: count }, (_, i) => ({
      size: 2.6 + i * 0.32,
      tilt: [r() * Math.PI, r() * Math.PI, 0] as [number, number, number],
      speed: (r() - 0.5) * 0.4,
    }))
  }, [count])
  const geo = useMemo(() => {
    const p = [-1, -1, 0, 1, -1, 0, 1, -1, 0, 1, 1, 0, 1, 1, 0, -1, 1, 0, -1, 1, 0, -1, -1, 0]
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    return b
  }, [])
  useFrame(() => {
    const t = now()
    g.current?.children.forEach((c, i) => {
      c.rotation.z = t * frames[i].speed
      const k = reveal(2.4 + i * 0.12, 1)
      c.scale.setScalar(frames[i].size * k)
    })
  })
  return (
    <group ref={g}>
      {frames.map((f, i) => (
        <group key={i} rotation={f.tilt}>
          <lineSegments geometry={geo}>
            <lineBasicMaterial color="#d9b26a" transparent opacity={0.35} depthWrite={false} />
          </lineSegments>
        </group>
      ))}
    </group>
  )
}

function Spark({ hub }: { hub: THREE.Vector3 }) {
  const m = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const t = now()
    m.current?.position.set(
      hub.x + Math.sin(t * 1.3) * 1.3,
      hub.y + Math.sin(t * 2.1) * 0.7,
      hub.z + Math.cos(t * 1.1) * 1.3,
    )
  })
  return (
    <Trail width={1.4} length={7} color="#fff1a8" attenuation={(w) => w * w} decay={1.2}>
      <mesh ref={m}>
        <sphereGeometry args={[0.07, 16, 16]} />
        <meshBasicMaterial color="#fff6c8" toneMapped={false} />
        <Glow color="#ffe27a" scale={1.1} />
      </mesh>
    </Trail>
  )
}

function Dust() {
  const pts = useRef<THREE.Points>(null)
  const geo = useMemo(() => {
    const r = seeded(7)
    const n = PHONE ? 900 : 2200
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    const palette = ['#3cf2ff', '#b47bff', '#6b8cff', '#ffffff'].map((c) => new THREE.Color(c))
    for (let i = 0; i < n; i++) {
      const d = 7 + r() ** 0.6 * 22
      const u = r() * 2 - 1
      const a = r() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      pos.set([s * Math.cos(a) * d, u * d * 0.6, s * Math.sin(a) * d], i * 3)
      const c = palette[Math.floor(r() * palette.length)]
      col.set([c.r, c.g, c.b], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }, [])
  useFrame(() => {
    if (pts.current) pts.current.rotation.y = now() * 0.008
  })
  return (
    <points ref={pts} geometry={geo}>
      <pointsMaterial size={0.05} vertexColors transparent opacity={0.55} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/** Height each sheet state covers: a fraction of the screen, or pixels. */
const SHEET_FRAC = { peek: 150, half: 0.56, full: 0.92 } as const

function Rig({ focus }: { focus: THREE.Vector3 | null }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, size } = useThree()
  const until = useRef(0)
  const narrow = size.width < 720
  useEffect(() => {
    until.current = now() + 1.6
  }, [focus, narrow])

  const shift = useRef({ x: 0, y: 0 })

  useFrame(() => {
    const c = controls.current
    if (!c) return
    const t = now()
    // Keep the brain centred in the space the panels leave free.
    const persp = camera as THREE.PerspectiveCamera
    const wantX = narrow ? 0 : focus ? (size.width < 1180 ? -210 : -10) : 200
    // On phones, centre the brain in the strip between the header and the bottom sheet.
    const covered = focus ? 0.64 : SHEET_FRAC[useStore.getState().sheet]
    const sheetPx = typeof covered === 'number' && covered <= 1 ? covered * size.height : covered
    const wantY = narrow ? size.height / 2 - (100 + size.height - sheetPx) / 2 : 0
    shift.current.x += (wantX - shift.current.x) * 0.06
    shift.current.y += (wantY - shift.current.y) * 0.06
    persp.setViewOffset(size.width, size.height, -shift.current.x, shift.current.y, size.width, size.height)
    // Boot: sweep in from far away.
    const b = reveal(0, 3)
    if (b < 1) {
      const d = (narrow ? 27 : 15.5) + (1 - b) * 26
      camera.position.setLength(d)
    }
    if (t < until.current) {
      const target = focus ?? new THREE.Vector3()
      c.target.lerp(target, 0.06)
      let dir = camera.position.clone().normalize()
      if (focus) {
        // Frame the region from the side, looking back toward the core.
        const h = new THREE.Vector3(focus.x, 0, focus.z)
        dir = (h.length() < 1.5 ? new THREE.Vector3(0, 0, 1) : h.normalize()).add(new THREE.Vector3(0, 0.35, 0)).normalize()
      }
      const want = target.clone().add(dir.multiplyScalar(focus ? (narrow ? 13 : 8.5) : narrow ? 27 : 15.5))
      if (b >= 1) camera.position.lerp(want, 0.05)
    }
    c.update()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      enablePan={false}
      autoRotate={!focus}
      autoRotateSpeed={0.35}
      minDistance={3}
      maxDistance={48}
      onStart={() => (until.current = 0)}
    />
  )
}

function World() {
  const brain = useBrainCtx()
  const areas = useStore((s) => s.areas)
  const habits = useStore((s) => s.habits)
  const selected = useStore((s) => s.selected)
  const logs = useStore((s) => s.logs)
  const built = useMemo(() => achievements(brain, habits, logs).filter((a) => a.unlocked).length, [brain, habits, logs])
  const layout = useMemo(() => buildLayout(areas, habits), [areas, habits])
  useEffect(() => {
    for (const k of Object.keys(anchors)) delete anchors[k]
    for (const [id, hub] of Object.entries(layout.hubs)) anchors[`r:${id}`] = hub.clone().add(new THREE.Vector3(0, -0.75, 0))
    for (const [id, n] of Object.entries(layout.neurons)) anchors[`n:${id}`] = n.pos.clone().add(new THREE.Vector3(0, 0.45, 0))
  }, [layout])
  const colors = useMemo(
    () => Object.fromEntries(areas.map((a) => [a.id, new THREE.Color(a.color)])),
    [areas],
  )
  const world = useRef<THREE.Group>(null)

  useFrame(() => {
    const st = now() - fx.shake
    const k = st >= 0 && st < 0.5 ? (1 - st / 0.5) * 0.12 : 0
    world.current?.position.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, 0)
  })

  const tints = useMemo<HubTint[]>(
    () =>
      brain.areas
        .filter((a) => layout.hubs[a.area.id] && a.habits.length)
        .map((a) => ({ pos: layout.hubs[a.area.id], color: a.area.color, charge: a.charge })),
    [brain.areas, layout],
  )
  const focus = selected ? layout.hubs[selected] ?? null : null
  let ni = 0
  return (
    <group ref={world}>
      <Cortex hubs={tints} />
      <Core charge={brain.charge} integration={brain.integration} />
      <Structures count={built} />
      {brain.areas.map((a) =>
        layout.hubs[a.area.id] ? (
          <Region key={a.area.id} a={a} hub={layout.hubs[a.area.id]} selected={selected === a.area.id} />
        ) : null,
      )}
      {brain.areas.flatMap((a) =>
        a.habits.map((s) => {
          const l = layout.neurons[s.habit.id]
          if (!l) return null
          return (
            <Neuron
              key={s.habit.id}
              s={s}
              layout={l}
              color={colors[a.area.id]}
              index={ni++}
            />
          )
        }),
      )}
      {brain.bridges
        .filter((b) => b.strength > 0)
        .map((b, i) => (
          <Bridge
            key={b.a + b.b}
            i={i}
            from={layout.hubs[b.a]}
            to={layout.hubs[b.b]}
            strength={b.strength}
            colorA={areas.find((x) => x.id === b.a)!.color}
            colorB={areas.find((x) => x.id === b.b)!.color}
          />
        ))}
      {brain.sparkAreaId && !brain.sparkAbsorbed && layout.hubs[brain.sparkAreaId] && (
        <Spark hub={layout.hubs[brain.sparkAreaId]} />
      )}
      <Rig focus={focus} />
    </group>
  )
}

/** Projects 3D anchors onto the DOM label layer every frame. */
function LabelProjector() {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    const tmp = new THREE.Vector3()
    view.project = (key) => {
      const p = anchors[key]
      if (!p) return null
      tmp.copy(p).project(camera)
      if (tmp.z > 1) return null
      return { x: ((tmp.x + 1) / 2) * size.width, y: ((1 - tmp.y) / 2) * size.height }
    }
  }, [camera, size])
  useFrame(() => {
    const k = size.width < 720 ? 11 : 9
    for (const [key, el] of Object.entries(labelEls)) {
      const p = anchors[key]
      if (!el || !p) continue
      v.copy(p).project(camera)
      if (v.z > 1 || v.z < -1) {
        el.style.opacity = '0'
        continue
      }
      const x = ((v.x + 1) / 2) * size.width
      const y = ((1 - v.y) / 2) * size.height
      const sc = Math.min(1.15, Math.max(0.5, k / camera.position.distanceTo(p)))
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(3)})`
      el.style.opacity = String(reveal(1.2, 1))
      el.style.zIndex = String(Math.round((1 - v.z) * 1000))
    }
  })
  return null
}

function FireListener() {
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        const ev = s.events[s.events.length - 1]
        if (ev && ev !== prev.events[prev.events.length - 1]) fx.neuronFire[ev.habitId] = ev.at / 1000
      }),
    [],
  )
  return null
}

const PHONE = window.innerWidth < 760

export default function Scene() {
  const select = useStore((s) => s.select)
  // Stop rendering when the brain can't be seen: quick-fire covers it, the phone sheet is full, or the tab is hidden.
  const covered = useStore((s) => s.mode === 'quick' || (PHONE && s.sheet === 'full' && !s.selected))
  const [visible, setVisible] = useState(!document.hidden)
  const [dpr, setDpr] = useState(PHONE ? 1.5 : 1.75)
  useEffect(() => {
    fx.bootAt = now()
    const v = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [])
  return (
    <Canvas
      className="scene"
      dpr={dpr}
      frameloop={visible && !covered ? 'always' : 'never'}
      camera={{ position: [30, 13, 24], fov: 45, near: 0.1, far: 200 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      onPointerMissed={() => select(null)}
    >
      {/* Quality governor: drop resolution when frames slow down, restore it when they recover. */}
      <PerformanceMonitor
        bounds={(refresh) => (refresh > 90 ? [50, 90] : [45, 58])}
        onDecline={() => setDpr((d) => Math.max(1, +(d - 0.25).toFixed(2)))}
        onIncline={() => setDpr((d) => Math.min(PHONE ? 1.5 : 1.75, +(d + 0.25).toFixed(2)))}
        flipflops={3}
        onFallback={() => setDpr(1)}
      />
      <color attach="background" args={['#050608']} />
      <fog attach="fog" args={['#050608', 26, 62]} />
      <FireListener />
      <LabelProjector />
      <Dust />
      <World />
      {PHONE ? (
        <EffectComposer multisampling={0} resolutionScale={0.5}>
          <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.22} luminanceSmoothing={0.3} radius={0.6} />
          <Vignette offset={0.25} darkness={0.85} />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.22} luminanceSmoothing={0.3} radius={0.6} />
          <ChromaticAberration offset={new THREE.Vector2(0.0007, 0.0005)} radialModulation={false} modulationOffset={0} />
          <Noise opacity={0.035} blendFunction={BlendFunction.SCREEN} />
          <Vignette offset={0.25} darkness={0.85} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
