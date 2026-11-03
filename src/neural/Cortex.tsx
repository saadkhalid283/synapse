import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { anchors, fx, now, reveal } from './fx'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { randomUnit, seeded } from './layout'
import { brainShape, type Part } from './shape'

const MAX_HUBS = 8

/** Sculpts a geometry once on the CPU; the GPU then only shades it. */
function bake(src: THREE.BufferGeometry, part: Part) {
  const g = src.clone()
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const out = new Float32Array(p.count * 3)
  const groove = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) groove[i] = brainShape(p.getX(i), p.getY(i), p.getZ(i), part, out, i * 3)
  g.setAttribute('position', new THREE.BufferAttribute(out, 3))
  g.setAttribute('aGroove', new THREE.BufferAttribute(groove, 1))
  g.deleteAttribute('normal')
  g.computeBoundingSphere()
  return g
}

function cortexMaterial(doubleSided: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uRipple: { value: new THREE.Vector3() },
      uRippleT: { value: -1 },
      uHub: { value: Array.from({ length: MAX_HUBS }, () => new THREE.Vector3()) },
      uHubCol: { value: Array.from({ length: MAX_HUBS }, () => new THREE.Color()) },
      uHubPow: { value: new Array(MAX_HUBS).fill(0) },
    },
    vertexShader: /* glsl */ `
      attribute float aGroove;
      varying vec3 vWorld; varying vec3 vView; varying float vGroove;
      void main(){
        vGroove = aGroove;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mv = viewMatrix * w;
        vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uReveal, uRippleT;
      uniform vec3 uRipple;
      uniform vec3 uHub[${MAX_HUBS}];
      uniform vec3 uHubCol[${MAX_HUBS}];
      uniform float uHubPow[${MAX_HUBS}];
      varying vec3 vWorld; varying vec3 vView; varying float vGroove;
      void main(){
        vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
        vec3 v = normalize(-vView);
        float facing = abs(dot(n, v));
        float rim = pow(1.0 - facing, 2.6);
        float line = smoothstep(0.5, 0.95, vGroove);
        float crest = 1.0 - smoothstep(0.0, 0.45, vGroove);
        float light = clamp(dot(n, normalize(vec3(0.35, 0.75, 0.55))), 0.0, 1.0);

        // The cortex above each region takes that region's colour, brighter with charge.
        vec3 tint = vec3(0.0); float tw = 0.0;
        for (int i = 0; i < ${MAX_HUBS}; i++) {
          float d = distance(vWorld, uHub[i]);
          float k = exp(-d * d / 6.5) * uHubPow[i];
          tint += uHubCol[i] * k; tw += k;
        }
        vec3 regionCol = tw > 0.001 ? tint / tw : vec3(0.55, 0.8, 0.95);
        float region = clamp(tw, 0.0, 1.0);

        vec3 col = vec3(0.3, 0.38, 0.5) * (0.08 + crest * light * 0.26);
        col += mix(vec3(0.5, 0.75, 0.92), regionCol, region * 0.85) * line * 0.6;
        col += regionCol * region * crest * 0.16;
        col += vec3(0.55, 0.82, 1.0) * rim * 0.5;

        float wave = pow(0.5 + 0.5 * sin(dot(vWorld, vec3(0.2, 0.35, 0.9)) * 0.9 - uTime * 1.3), 14.0);
        col += vec3(0.5, 0.85, 1.0) * wave * line * 0.6;

        float rd = distance(vWorld, uRipple);
        float ring = uRippleT < 0.0 ? 0.0 : exp(-pow((rd - uRippleT * 7.5) * 1.3, 2.0)) * exp(-uRippleT * 1.2);
        col += vec3(1.0) * ring * (0.35 + line * 1.2);

        float a = (0.09 + rim * 0.55 + line * 0.32 + ring * 0.7 + wave * line * 0.2) * uReveal;
        a *= gl_FrontFacing ? 1.0 : 0.4;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    blending: THREE.AdditiveBlending,
  })
}

/** Synaptic sparks: points pinned to the same surface, flickering at random. */
function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aGroove; attribute float aPhase;
      uniform float uTime, uReveal, uPx;
      varying float vA;
      void main(){
        float g = aGroove;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = pow(0.5 + 0.5 * sin(uTime * (0.5 + aPhase * 1.8) + aPhase * 40.0), 40.0);
        vA = (0.025 + (1.0 - g) * 0.035 + s * 0.95) * uReveal;
        gl_PointSize = (0.8 + s * 3.0) * uPx * (18.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        if (max(abs(c.x), abs(c.y)) > 0.5) discard;
        gl_FragColor = vec4(vec3(0.75, 0.92, 1.0), vA);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

/** White-matter tracts: callosal arcs bridging the hemispheres and fibres descending to the stem. */
function tractGeometry() {
  const r = seeded(77)
  const pos: number[] = []
  const t: number[] = []
  const phase: number[] = []
  const add = (curve: THREE.Curve<THREE.Vector3>, ph: number) => {
    const pts = curve.getPoints(28)
    for (let i = 0; i < pts.length - 1; i++) {
      pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z)
      t.push(i / 28, (i + 1) / 28)
      phase.push(ph, ph)
    }
  }
  for (let i = 0; i < 70; i++) {
    const z = -5 + r() * 9.5
    const y = 0.6 + r() * 2.6
    const a = 1.4 + r() * 2.2
    add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-a, y, z), new THREE.Vector3(0, y + 1.1 + r(), z + (r() - 0.5)), new THREE.Vector3(a, y, z)), r())
  }
  for (let i = 0; i < 80; i++) {
    const side = r() < 0.5 ? -1 : 1
    const from = new THREE.Vector3(side * (1 + r() * 2.6), 0.5 + r() * 3, -5 + r() * 10)
    const to = new THREE.Vector3(side * 0.3 * r(), -1.6, -2.1 + r() * 0.6)
    add(new THREE.QuadraticBezierCurve3(from, new THREE.Vector3(side * (0.9 + r()), -0.2, from.z * 0.45), to), r())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1))
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
  return g
}

function tractMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aT; attribute float aPhase;
      varying float vT; varying float vPhase;
      void main(){ vT = aT; vPhase = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uReveal;
      varying float vT; varying float vPhase;
      void main(){
        float p = fract(uTime * (0.12 + vPhase * 0.18) + vPhase * 7.0);
        float pulse = exp(-pow((vT - p) * 16.0, 2.0));
        float a = (0.035 + pulse * 0.5) * uReveal * smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.92, vT);
        gl_FragColor = vec4(mix(vec3(0.45, 0.6, 0.85), vec3(0.8, 0.95, 1.0), pulse), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

export interface HubTint {
  pos: THREE.Vector3
  color: string
  charge: number
}

export function Cortex({ hubs }: { hubs: HubTint[] }) {
  const { gl, size } = useThree()
  const phone = size.width < 760

  const parts = useMemo(() => {
    const sphere = new THREE.IcosahedronGeometry(1, phone ? 26 : 40)
    sphere.deleteAttribute('uv')
    sphere.deleteAttribute('normal')
    // Shared vertices: sculpt each point once instead of once per triangle.
    const base = mergeVertices(sphere)
    const cyl = new THREE.CylinderGeometry(0.62, 0.42, 3.4, 48, 20, true)
    cyl.rotateX(0.32)
    cyl.translate(0, -2.6, -2.8)
    const out = {
      left: bake(base, 'left'),
      right: bake(base, 'right'),
      cerebellum: bake(base, 'cerebellum'),
      stem: bake(cyl, 'stem'),
    }
    sphere.dispose()
    base.dispose()
    cyl.dispose()
    return out
  }, [phone])
  const mats = useMemo(() => [cortexMaterial(!phone), cortexMaterial(!phone), cortexMaterial(!phone), cortexMaterial(false)], [phone])

  const sparks = useMemo(() => {
    const r = seeded(13)
    const n = phone ? 3500 : 9000
    const pos = new Float32Array(n * 3)
    const groove = new Float32Array(n)
    const phase = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const d = randomUnit(r)
      const part: Part = r() < 0.1 ? 'cerebellum' : r() < 0.5 ? 'left' : 'right'
      groove[i] = brainShape(d.x, d.y, d.z, part, pos, i * 3)
      phase[i] = r()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aGroove', new THREE.BufferAttribute(groove, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    return g
  }, [phone])
  const sparkMat = useMemo(() => sparkMaterial(), [])
  const tracts = useMemo(() => tractGeometry(), [])
  const tractMat = useMemo(() => tractMaterial(), [])

  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useEffect(() => () => sparks.dispose(), [sparks])

  useEffect(() => {
    for (const m of mats) {
      const u = m.uniforms
      for (let i = 0; i < MAX_HUBS; i++) {
        const h = hubs[i]
        ;(u.uHub.value as THREE.Vector3[])[i].copy(h ? h.pos : new THREE.Vector3(999, 999, 999))
        ;(u.uHubCol.value as THREE.Color[])[i].set(h ? h.color : '#000')
        ;(u.uHubPow.value as number[])[i] = h ? 0.25 + (h.charge / 100) * 0.9 : 0
      }
    }
  }, [hubs, mats])

  useFrame(() => {
    const t = now()
    // Shockwave from the most recently fired neuron.
    let latest = -10
    let key = ''
    for (const id in fx.neuronFire) {
      if (fx.neuronFire[id] > latest) {
        latest = fx.neuronFire[id]
        key = id
      }
    }
    const rt = t - latest
    const origin = anchors[`n:${key}`]
    const rv = reveal(0.2, 2.6)
    for (const m of mats) {
      m.uniforms.uTime.value = t
      m.uniforms.uReveal.value = rv
      m.uniforms.uRippleT.value = origin && rt < 4 ? rt : -1
      if (origin) (m.uniforms.uRipple.value as THREE.Vector3).copy(origin)
    }
    sparkMat.uniforms.uTime.value = t
    sparkMat.uniforms.uReveal.value = rv
    sparkMat.uniforms.uPx.value = gl.getPixelRatio()
    tractMat.uniforms.uTime.value = t
    tractMat.uniforms.uReveal.value = reveal(1.2, 2)
  })

  return (
    <group>
      <mesh geometry={parts.left} material={mats[0]} />
      <mesh geometry={parts.right} material={mats[1]} />
      <mesh geometry={parts.cerebellum} material={mats[2]} />
      <mesh geometry={parts.stem} material={mats[3]} />
      <lineSegments geometry={tracts} material={tractMat} />
      <points geometry={sparks} material={sparkMat} />
    </group>
  )
}
