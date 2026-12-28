// The living map of «Сира» (27.12.2026): the real land from Mecca to Medina (Copernicus Sentinel pictures, Terrain Tiles heights)
// with the golden way of the episodes. Loaded only when the map is on the screen. Coordinates: km from E560 N2530 (UTM 37N), z to the south.
import {
  BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute, LinearMipmapLinearFilter, LinearSRGBColorSpace,
  Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Texture, Vector3, WebGLRenderer,
} from 'three';
import { mapFirst, picUrl, siraFiles, TEX } from './siraFiles';
import { PLACES, type PlaceId, type View } from './siraPlan';

const VE = 2.1, EXT = [-100, -200, 200, 400] as const;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const load = (u: string) => new Promise<HTMLImageElement>((r, j) => { const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); r(i); }; i.onerror = j; i.src = u; });

export interface Pin { id: PlaceId; big?: boolean; mark?: 'right' | 'wrong' | 'dim' }
/** What covers the map, in px: from the top, from the bottom, from the left. The way stays in the free part. */
export type Pad = readonly [number, number, number];
export interface SiraMap {
  /** How much of the way is lit: 0 to 1. */
  way: (p: number, ms?: number) => void;
  /** Where the camera looks; ms = 0 jumps there. */
  fly: (v: View, ms?: number) => void;
  pins: (l: Pin[]) => void;
  pad: (p: Pad) => void;
  close: () => void;
}
/** The end of the way to the cave, as a part of the whole line. */
let caveAt = 0.02;
export const wayTo = (done: number[]) => (done.some((n) => n >= 20) ? 1 : done.includes(19) || done.includes(18) ? caveAt : 0);

const SKY = `uniform vec3 hz,zen;vec3 skyc(vec3 d){return mix(hz,zen,smoothstep(0.,1.,pow(clamp(d.y*1.6+.03,0.,1.),.8)));}`;

export async function openMap(cv: HTMLCanvasElement, box: HTMLElement, onPin: (id: PlaceId) => void, start: View, still: boolean, pad: Pad): Promise<SiraMap> {
  const R = new WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'low-power' });
  let img: HTMLImageElement, him: HTMLImageElement;
  const first = await mapFirst(), whole = first[0] === TEX['big.jpg'];
  try { [img, him] = await Promise.all((await siraFiles(first)).map((b) => load(picUrl(b)))) as [HTMLImageElement, HTMLImageElement]; } catch (e) { R.dispose(); throw e; }
  R.outputColorSpace = LinearSRGBColorSpace;
  const S = new Scene(), cam = new PerspectiveCamera(42, 1, 1, 1500);
  const U = { hz: { value: new Color(.23, .25, .38) }, zen: { value: new Color(.025, .045, .12) }, sun: { value: new Vector3(-.62, .5, -.6).normalize() }, prog: { value: 0 }, fog: { value: .002 } };

  // heights: 16 bits in the red and green of the picture
  const w = him.width, h = him.height, hc = document.createElement('canvas'); hc.width = w; hc.height = h;
  const g2 = hc.getContext('2d', { willReadFrequently: true })!; g2.drawImage(him, 0, 0);
  const px = g2.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let k = 0; k < H.length; k++) H[k] = (px[k * 4]! * 256 + px[k * 4 + 1]!) / 10000 - .1;
  const hAt = (x: number, z: number) => {
    const u = clamp((x - EXT[0]) / EXT[2] * w - .5, 0, w - 1.001), v = clamp((z - EXT[1]) / EXT[3] * h - .5, 0, h - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * w + i;
    return ((H[k]! * (1 - f) + H[k + 1]! * f) * (1 - g) + (H[k + w]! * (1 - f) + H[k + w + 1]! * f) * g) * VE;
  };

  // the land
  const map = { value: null as Texture | null };
  const paint = (i: HTMLImageElement) => { const t = new Texture(i); t.anisotropy = R.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.needsUpdate = true; map.value?.dispose(); map.value = t; };
  paint(img);
  {
    const pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), ix = new Uint32Array((w - 1) * (h - 1) * 6); let q = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, u = (i + .5) / w, v = (j + .5) / h;
      pos.set([EXT[0] + u * EXT[2], H[k]! * VE, EXT[1] + v * EXT[3]], k * 3); uv.set([u, 1 - v], k * 2);
      if (i < w - 1 && j < h - 1) { ix.set([k, k + w, k + 1, k + 1, k + w, k + w + 1], q); q += 6; }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(ix, 1)); g.computeVertexNormals();
    const m = new Mesh(g, new ShaderMaterial({
      uniforms: { ...U, map },
      vertexShader: 'varying vec2 vu;varying vec3 vn,vw;void main(){vu=uv;vn=normal;vw=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      // an evening light: the land keeps its colours, the shadows and the sea go blue, the edges of the picture melt into the night
      fragmentShader: `uniform sampler2D map;uniform vec3 sun;uniform float fog;varying vec2 vu;varying vec3 vn,vw;${SKY}
      void main(){vec3 n=normalize(vn),c=texture2D(map,vu).rgb;vec3 V=vw-cameraPosition;float D=length(V);V/=D;
      float sea=smoothstep(.012,-.002,vw.y)*step(c.r+.04,c.b);float L=clamp(dot(n,sun),0.,1.);
      vec3 lit=c*(vec3(.34,.37,.50)+vec3(1.30,1.02,.72)*pow(L,1.1));lit=mix(lit,vec3(.035,.07,.16)+c*.16,sea);
      float f=1.-exp(-pow(D*fog,1.6));lit=mix(lit,skyc(vec3(V.x,.02,V.z)),clamp(f,0.,1.)*.8);
      vec2 b=min(vu,1.-vu)*vec2(200.,400.);float e=smoothstep(0.,34.,min(b.x,b.y*1.6));lit=mix(zen*1.1,lit,e);
      gl_FragColor=vec4(lit/(lit*.2+.9),1.);}`,
    }));
    m.frustumCulled = false; S.add(m);
  }
  const dome = new Mesh(new SphereGeometry(1200, 32, 20), new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    fragmentShader: `varying vec3 d;${SKY}void main(){vec3 v=normalize(d);gl_FragColor=vec4(v.y<0.?zen*1.1:skyc(v),1.);}` }));
  dome.renderOrder = -1; dome.frustumCulled = false; S.add(dome);

  // the way: Mecca, the cave of Thawr, along the sea, Quba, Medina
  const RT: (readonly [number, number])[] = [PLACES.mecca.at, PLACES.thawr.at, [12.59, 170.06], [-8.25, 139.15], PLACES.usfan.at, [-32.16, 80.55], [-26.03, 52.86], PLACES.juhfa.at, [-29.27, -19.09], [-27.3, -57.84], [-31.47, -96.58], [-17.33, -140.9], PLACES.quba.at, PLACES.medina.at];
  const N = 1200, curve = new CatmullRomCurve3(RT.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'), pts = curve.getSpacedPoints(N);
  { let best = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p.x - PLACES.thawr.at[0], p.z - PLACES.thawr.at[1]); if (d < best) { best = d; caveAt = i / N; } }); }
  {
    const pos: number[] = [], ce: number[] = [], uv: number[] = [], ix: number[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(N, i + 1)]!, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, y = hAt(p.x, p.z) + .12;
      for (const s of [-1, 1]) { pos.push(p.x - dz / l * s, y, p.z + dx / l * s); ce.push(p.x, y, p.z); uv.push(i / N, s); }
      if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    });
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('ce', new Float32BufferAttribute(ce, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, uniforms: U,
      vertexShader: 'attribute vec3 ce;varying vec2 q;void main(){q=uv;float D=distance(cameraPosition,ce);vec3 p=ce+(position-ce)*clamp(D*.013,.05,7.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `uniform float prog;varying vec2 q;void main(){float a=1.-abs(q.y),on=step(q.x,prog);float core=smoothstep(.55,.78,a),gl=a*a*.5;
      float dash=smoothstep(.62,.82,a)*step(.42,fract(q.x*95.))*.85;vec3 c=mix(vec3(1.,.7,.28),vec3(1.,.93,.72),core);gl_FragColor=vec4(mix(vec3(.93,.95,1.),c,on),mix(dash,max(core,gl),on));}` }));
    m.frustumCulled = false; m.renderOrder = 3; S.add(m);
  }

  // camera
  let W = 1, HH = 1, off = false, raf = 0;
  const cur = { x: start.to[0], z: start.to[1], d: start.d, az: start.az, p: start.p };
  let from = { ...cur }, goal = { ...cur }, t0 = 0, dur = 0, p0 = 0, p1 = 0, pt = 0, pd = 0;
  const list = new Map<PlaceId, HTMLElement>(), tmp = new Vector3();
  const draw = () => {
    // a wide screen shows less of the height for the same distance
    const D = cur.d * (W > HH ? .82 : 1), az = cur.az * Math.PI / 180, pi = cur.p * Math.PI / 180, y = hAt(cur.x, cur.z) * .7;
    cam.position.set(cur.x - Math.sin(az) * Math.cos(pi) * D, y + Math.sin(pi) * D, cur.z + Math.cos(az) * Math.cos(pi) * D);
    const gy = hAt(cam.position.x, cam.position.z) + 1; if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(cur.x, y, cur.z); cam.updateMatrixWorld(); R.render(S, cam);
    for (const [id, e] of list) {
      const [x, z] = PLACES[id].at; tmp.set(x, hAt(x, z) + .15, z).project(cam);
      const X = (tmp.x + 1) / 2 * W, Y = (1 - tmp.y) / 2 * HH, on = tmp.z < 1 && X > 10 && X < W - 10 && Y > 10 && Y < HH - 10;
      e.style.visibility = on ? 'visible' : 'hidden'; e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    }
  };
  const step = (n: number) => {
    raf = 0; if (off) return;
    let more = false;
    if (dur) { const k = clamp((n - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; for (const i of ['x', 'z', 'az', 'p'] as const) cur[i] = from[i] + (goal[i] - from[i]) * e; cur.d = Math.exp(Math.log(from.d) + (Math.log(goal.d) - Math.log(from.d)) * e); if (k < 1) more = true; else dur = 0; }
    if (pd) { const k = clamp((n - pt) / pd); U.prog.value = p0 + (p1 - p0) * ss(0, 1, k); if (k < 1) more = true; else pd = 0; }
    draw(); if (more) ask();
  };
  const ask = () => { if (!raf && !off) raf = requestAnimationFrame(step); };
  const size = () => {
    W = Math.max(1, box.clientWidth); HH = Math.max(1, box.clientHeight); R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(W, HH, false);
    cam.aspect = W / HH; cam.fov = W < HH ? 50 : 36; cam.setViewOffset(W, HH, -pad[2] / 2, (pad[1] - pad[0]) / 2, W, HH); cam.updateProjectionMatrix(); ask();
  };
  const ro = new ResizeObserver(size); ro.observe(box);

  // one finger moves the land, two fingers or the wheel come closer and turn
  const fingers = new Map<number, [number, number]>(); let two = 0, ang = 0;
  const keep = () => { cur.x = clamp(cur.x, -80, 80); cur.z = clamp(cur.z, -190, 180); cur.d = clamp(cur.d, 14, 520); cur.p = clamp(cur.p, 24, 78); };
  const down = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); two = 0; dur = 0; };
  const move = (e: PointerEvent) => {
    const o = fingers.get(e.pointerId); if (!o) return;
    const dx = e.clientX - o[0], dy = e.clientY - o[1];
    if (fingers.size === 1) {
      if (e.buttons === 2 || e.shiftKey) { cur.az -= dx * .3; cur.p += dy * .2; }
      else { const k = cur.d * .93 / HH * (W > HH ? .6 : 1), a = cur.az * Math.PI / 180, f = dy * k / Math.sin(cur.p * Math.PI / 180); cur.x -= dx * k * Math.cos(a) - f * Math.sin(a) * 1; cur.z -= dx * k * Math.sin(a) + f * Math.cos(a); }
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), g = Math.atan2(b[1] - a[1], b[0] - a[0]); if (two) { cur.d *= two / d; let t = (g - ang) * 180 / Math.PI; if (t > 180) t -= 360; if (t < -180) t += 360; cur.az -= t; } two = d; ang = g; }
    keep(); ask();
  };
  const up = (e: PointerEvent) => { fingers.delete(e.pointerId); two = 0; };
  const wheel = (e: WheelEvent) => { e.preventDefault(); dur = 0; cur.d *= Math.exp(e.deltaY * .001); keep(); ask(); };
  const menu = (e: Event) => e.preventDefault();
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('contextmenu', menu);
  const back = () => size(); cv.addEventListener('webglcontextrestored', back);
  size();
  // the map opens with a small picture, the whole one takes its place as soon as it is here
  if (!whole) siraFiles([TEX['big.jpg']!]).then(([b]) => load(picUrl(b!))).then((i) => { if (!off) { paint(i); ask(); } }).catch(() => { /* the small one stays */ });

  return {
    way(p, ms = 0) { if (ms && !still) { p0 = U.prog.value; p1 = p; pt = performance.now(); pd = ms; } else { pd = 0; U.prog.value = p; } ask(); },
    fly(v, ms = 1600) {
      goal = { x: v.to[0], z: v.to[1], d: v.d, az: v.az, p: v.p };
      if (!ms || still) { Object.assign(cur, goal); dur = 0; } else { from = { ...cur }; t0 = performance.now(); dur = ms; }
      ask();
    },
    pins(l) {
      for (const [id, e] of list) if (!l.some((p) => p.id === id)) { e.remove(); list.delete(id); }
      for (const p of l) {
        let e = list.get(p.id);
        if (!e) { const b = document.createElement('button'); b.type = 'button'; b.append(document.createElement('i'), document.createElement('span')); b.lastElementChild!.textContent = PLACES[p.id].name; b.addEventListener('click', () => onPin(p.id)); e = b; list.set(p.id, b); box.append(b); }
        e.className = `sra-pin${p.big ? ' sra-pb' : ''}${p.mark ? ` sra-${p.mark}` : ''}${PLACES[p.id].left ? ' sra-pl' : ''}`;
      }
      ask();
    },
    pad(p) { pad = p; size(); },
    close() { off = true; cancelAnimationFrame(raf); ro.disconnect(); for (const e of list.values()) e.remove(); list.clear(); S.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose(); } }); map.value?.dispose(); R.dispose(); R.forceContextLoss(); },
  };
}
