import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { anchors, fx, now, reveal } from './fx'
import { randomUnit, seeded } from './layout'

/* Ashima Arts 3D simplex noise (MIT). */
const SNOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`

/**
 * Maps a point on the unit sphere to the brain surface.
 * mode 0 = cerebral hemisphere (side -1 left, +1 right), 1 = cerebellum, 2 = brainstem (position used as-is).
 * `groove` is 1 deep in a sulcus and 0 on a gyrus crest.
 */
const SHAPE = /* glsl */ `
${SNOISE}
float sulci(vec3 p){
  // Zero-crossings of 3D noise trace the meandering grooves between gyri.
  float a = 1.0 - abs(snoise(p));
  float b = 1.0 - abs(snoise(p * 2.13 + 11.7));
  return max(pow(a, 11.0), pow(b, 14.0) * 0.6);
}
vec3 brainShape(vec3 n, float side, float mode, out float groove){
  groove = 0.0;
  if (mode > 1.5) {
    groove = pow(1.0 - abs(sin(atan(n.x, n.z) * 7.0 + n.y * 0.6)), 8.0) * 0.6;
    return n;
  }
  if (mode > 0.5) {
    vec3 r = vec3(2.75, 1.35, 1.85);
    float f = sin(n.y * 36.0 + snoise(n * 2.4) * 2.2);
    groove = pow(1.0 - abs(f), 6.0);
    vec3 q = n * r;
    if (q.z > 0.5) q.z = 0.5 + (q.z - 0.5) * 0.35;
    if (abs(q.x) < 0.5) q.z -= 0.25 * (1.0 - abs(q.x) / 0.5);
    q += normalize(n / r) * (-groove * 0.1);
    return q + vec3(0.0, -2.0, -5.35);
  }
  vec3 p = n;
  if (p.x * side < 0.0) p.x *= 0.12;
  vec3 r = vec3(3.85, 4.4, 7.4);
  r.y *= mix(1.0, 0.8, smoothstep(0.1, -1.0, p.z));
  r.x *= mix(1.0, 0.84, smoothstep(0.2, 1.0, p.z));
  vec3 q = p * r;
  if (q.y < -1.4) q.y = -1.4 + (q.y + 1.4) * 0.3;
  float lateral = smoothstep(0.15, 0.85, p.x * side);
  float temporal = lateral * smoothstep(-0.75, -0.05, p.z) * smoothstep(0.7, 0.15, p.z) * smoothstep(0.05, -0.55, p.y);
  q.y -= temporal * 1.6;
  q.x += side * temporal * 0.25;
  float syl = lateral * exp(-pow((p.y + 0.1 - p.z * 0.4) * 10.0, 2.0)) * smoothstep(0.7, -0.3, p.z);
  float cen = smoothstep(-0.1, 0.7, p.y) * exp(-pow((p.z - 0.02 + p.y * 0.32 + 0.05 * sin(p.x * 14.0)) * 15.0, 2.0));
  float s = sulci(n * 3.4 + side * 5.3);
  groove = clamp(max(s, max(syl, cen * 0.9)), 0.0, 1.0);
  q += normalize(p / r) * (0.06 - s * 0.34 - syl * 0.5 - cen * 0.18);
  q.x += side * 0.62;
  q.y += 0.35;
  return q;
}
`

const MAX_HUBS = 8

function cortexMaterial(side: number, mode: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSide: { value: side },
      uMode: { value: mode },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uRipple: { value: new THREE.Vector3() },
      uRippleT: { value: -1 },
      uHub: { value: Array.from({ length: MAX_HUBS }, () => new THREE.Vector3()) },
      uHubCol: { value: Array.from({ length: MAX_HUBS }, () => new THREE.Color()) },
      uHubPow: { value: new Array(MAX_HUBS).fill(0) },
    },
    vertexShader: /* glsl */ `
      uniform float uSide, uMode;
      varying vec3 vWorld; varying vec3 vView; varying float vGroove;
      ${SHAPE}
      void main(){
        float g;
        vec3 q = brainShape(position, uSide, uMode, g);
        vGroove = g;
        vec4 w = modelMatrix * vec4(q, 1.0);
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
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
}

/** Synaptic sparks: points pinned to the same surface, flickering at random. */
function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSide; attribute float aMode; attribute float aPhase;
      uniform float uTime, uReveal, uPx;
      varying float vA;
      ${SHAPE}
      void main(){
        float g;
        vec3 q = brainShape(position, aSide, aMode, g);
        vec4 mv = modelViewMatrix * vec4(q, 1.0);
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
  const detail = phone ? 26 : 40

  const sphere = useMemo(() => new THREE.IcosahedronGeometry(1, detail), [detail])
  const stem = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.62, 0.42, 3.4, 48, 20, true)
    g.rotateX(0.32)
    g.translate(0, -2.6, -2.8)
    return g
  }, [])
  const mats = useMemo(() => [cortexMaterial(-1, 0), cortexMaterial(1, 0), cortexMaterial(0, 1), cortexMaterial(0, 2)], [])
  const sparks = useMemo(() => {
    const r = seeded(13)
    const n = phone ? 4500 : 9000
    const pos = new Float32Array(n * 3)
    const side = new Float32Array(n)
    const mode = new Float32Array(n)
    const phase = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const d = randomUnit(r)
      pos.set([d.x, d.y, d.z], i * 3)
      const cereb = r() < 0.1
      mode[i] = cereb ? 1 : 0
      side[i] = r() < 0.5 ? -1 : 1
      phase[i] = r()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    g.setAttribute('aMode', new THREE.BufferAttribute(mode, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    // Shapes are computed in the shader, so give the culler a box that covers the whole brain.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12)
    return g
  }, [phone])
  const sparkMat = useMemo(() => sparkMaterial(), [])
  const tracts = useMemo(() => tractGeometry(), [])
  const tractMat = useMemo(() => tractMaterial(), [])

  useEffect(() => () => sphere.dispose(), [sphere])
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
    for (const [id, at] of Object.entries(fx.neuronFire)) {
      if (at > latest) {
        latest = at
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
      <mesh geometry={sphere} material={mats[0]} frustumCulled={false} />
      <mesh geometry={sphere} material={mats[1]} frustumCulled={false} />
      <mesh geometry={sphere} material={mats[2]} frustumCulled={false} />
      <mesh geometry={stem} material={mats[3]} />
      <lineSegments geometry={tracts} material={tractMat} />
      <points geometry={sparks} material={sparkMat} />
    </group>
  )
}
