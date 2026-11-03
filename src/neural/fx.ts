import * as THREE from 'three'

/** Mutable effect clock shared by the scene. Times are performance.now() seconds. */
export const fx = {
  bootAt: 0,
  neuronFire: {} as Record<string, number>,
  regionFlash: {} as Record<string, number>,
  coreFlash: -10,
  shake: -10,
}

/** World positions that DOM labels follow, keyed `r:<areaId>` or `n:<habitId>`. */
export const anchors: Record<string, THREE.Vector3> = {}
export const labelEls: Record<string, HTMLElement | null> = {}
/** Screen position of a world anchor; set by the scene each frame. */
export const view = { project: (_key: string): { x: number; y: number } | null => null }

export const now = () => performance.now() / 1000

export const reveal = (delay: number, dur = 0.9) => {
  const t = (now() - fx.bootAt - delay) / dur
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3
}

let glow: THREE.Texture | null = null
export function glowTexture() {
  if (glow) return glow
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.18, 'rgba(255,255,255,0.55)')
  grd.addColorStop(0.45, 'rgba(255,255,255,0.12)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  glow = new THREE.CanvasTexture(c)
  return glow
}

const noise = /* glsl */ `
  float hash3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`

const rimVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vPos;
  void main(){
    vUv = uv; vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

/** Axon shader: myelin thickness glow, signal flow toward the core, fire pulse, flicker, risk alarm. */
export function pathwayMaterial(color: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uPulse: { value: -1 },
      uFlicker: { value: 0 },
      uReveal: { value: 0 },
      uRisk: { value: 0 },
      uGold: { value: 0 },
    },
    vertexShader: rimVertex,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime, uStrength, uPulse, uFlicker, uReveal, uRisk, uGold;
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main(){
        float x = vUv.x;
        if (x > uReveal) discard;
        float rim = pow(1.0 - abs(dot(vN, vView)), 1.4);
        float flow = pow(0.5 + 0.5*sin(x*46.0 - uTime*(1.5 + uStrength*7.0)), 10.0) * (0.15 + uStrength);
        float pulse = uPulse >= 0.0 ? exp(-pow((x - uPulse)*14.0, 2.0)) : 0.0;
        float tip = smoothstep(uReveal - 0.04, uReveal, x) * step(uReveal, 0.999);
        float flick = mix(1.0, 0.25 + 0.75*step(0.45, fract(sin(floor(uTime*9.0 + x*3.0)*43.1)*9531.3)), uFlicker);
        vec3 base = mix(uColor, vec3(1.0, 0.82, 0.42), uGold);
        vec3 col = mix(base, vec3(1.0, 0.22, 0.18), uRisk*(0.55 + 0.45*sin(uTime*5.0)));
        // Myelin sheath segments separated by nodes of Ranvier.
        float seg = fract(x*34.0);
        float myelin = mix(0.35, 1.0, smoothstep(0.0, 0.07, seg) * smoothstep(1.0, 0.93, seg));
        flow *= myelin;
        float a = ((0.06 + uStrength*0.5)*myelin + rim*0.3 + flow*0.9)*flick + pulse*1.5 + tip;
        gl_FragColor = vec4(col*(0.45 + uStrength*1.1*myelin + flow*1.6) + vec3(1.0)*pulse*2.2 + col*tip*3.0, clamp(a, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

export function coreMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 0.5 },
      uFlash: { value: 0 },
    },
    vertexShader: rimVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime, uCharge, uFlash;
      varying vec3 vN; varying vec3 vView; varying vec3 vPos;
      ${noise}
      void main(){
        float rim = pow(1.0 - abs(dot(vN, vView)), 2.2);
        vec3 p = vPos*2.2;
        float n = vnoise(p + vec3(0.0, uTime*0.6, uTime*0.3)) * 0.6 + vnoise(p*2.3 - uTime*0.8)*0.4;
        float veins = smoothstep(0.42, 0.5, n) - smoothstep(0.5, 0.58, n);
        vec3 deep = vec3(0.05, 0.12, 0.35);
        vec3 hot = mix(vec3(0.24, 0.95, 1.0), vec3(1.0, 0.85, 0.55), uCharge*uCharge);
        vec3 col = deep + hot*(veins*1.6 + rim*(1.2 + uCharge*1.5)) + n*hot*0.35*uCharge;
        col = col*0.75 + vec3(1.0)*uFlash*1.2;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/** Translucent cortex: points on a folded two-hemisphere surface, brightest at the silhouette. */
export function cortexMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uReveal: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aNormal; attribute float aFold;
      uniform float uTime, uFlash, uReveal, uPx;
      varying float vA; varying float vFold;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * aNormal);
        float rim = pow(1.0 - abs(dot(n, normalize(-mv.xyz))), 2.0);
        float wave = 0.5 + 0.5*sin(position.z*0.9 - uTime*1.4 + position.y*0.5);
        float flash = uFlash * exp(-abs(length(position) - (1.0 - uFlash)*9.0)*0.8);
        vA = (0.05 + rim*0.55 + aFold*0.18 + wave*0.06 + flash*0.8) * uReveal;
        vFold = aFold;
        gl_PointSize = (1.4 + aFold*1.2) * uPx * (22.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vFold;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        if (max(abs(c.x), abs(c.y)) > 0.5) discard;
        vec3 col = mix(vec3(0.42, 0.5, 0.62), vec3(0.75, 0.86, 0.95), vFold);
        gl_FragColor = vec4(col, vA);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
