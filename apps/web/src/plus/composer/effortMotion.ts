// Adapted from Barometer-2002/t3code-enhancer v0.2.8 usage-rings-ui.mjs (MIT, see NOTICE).
import { observeResize } from "../../lib/observeResize";
export interface SliderSelection {
  count: number;
  index: number;
  cosmic: boolean;
  disabled: boolean;
  fastActive: boolean;
  onSelectIndex: (index: number, locked: boolean) => void;
}
interface Drag {
  id: number;
  start: number;
  zoom: number;
  fromLock: boolean;
  grab: number;
  onThumb: boolean;
  since: number | null;
  pulling: boolean;
  index: number | null;
}
// Ultra 粒子终点相对球心的偏移（px）与起飞延时（ms）。
export const T3_BURST_SPARKS = [
  [-3, -34, 0],
  [15, -29, 8],
  [30, -19, 0],
  [34, -2, 12],
  [26, 20, 0],
  [12, 31, 10],
  [-6, 34, 0],
  [-22, 26, 14],
  [-32, 9, 0],
  [-32, -10, 8],
  [-21, -26, 0],
  [7, -24, 6],
  [24, -9, 0],
  [20, 10, 10],
  [-9, 21, 0],
  [-25, -5, 12],
] as const;

// 18 independently wandering micro-stars: [x%, y%, sizePx, opacity, scale, wxPx, wyPx, wanderSec, twinkleSec, phaseSec]
export const T3_STARFIELD = [
  [6, 30, 2.6, 0.88, 0.92, 4, -3, 2.8, 2.2, -0.4],
  [12, 68, 2.2, 0.62, 0.72, -3, 4, 3.6, 2.9, -1.5],
  [18, 42, 3.0, 0.96, 1.04, 5, 2, 2.4, 1.9, -0.9],
  [24, 78, 2.2, 0.56, 0.68, -4, -3, 4.1, 3.3, -2.2],
  [30, 24, 2.5, 0.82, 0.86, 3, 4, 3.2, 2.6, -0.6],
  [36, 58, 2.9, 0.9, 0.96, -5, -2, 2.7, 2.1, -1.8],
  [42, 34, 2.1, 0.58, 0.65, 4, 3, 4.4, 3.4, -2.7],
  [48, 72, 2.8, 0.86, 0.92, -3, -4, 2.9, 2.3, -1.1],
  [54, 44, 2.4, 0.72, 0.78, 5, -2, 3.7, 2.8, -0.3],
  [60, 22, 3.1, 0.98, 1.06, -4, 3, 2.3, 1.8, -1.6],
  [66, 66, 2.2, 0.6, 0.7, 3, -4, 4.0, 3.1, -2.4],
  [72, 38, 2.6, 0.84, 0.88, -5, 2, 3.1, 2.4, -0.8],
  [78, 76, 2.7, 0.8, 0.9, 4, -3, 3.4, 2.7, -1.9],
  [83, 48, 2.1, 0.64, 0.68, -3, 4, 4.5, 3.5, -2.9],
  [88, 26, 2.9, 0.92, 0.98, 4, 3, 2.6, 2.1, -0.5],
  [93, 64, 2.4, 0.74, 0.8, -4, -3, 3.5, 2.6, -1.3],
  [21, 56, 2.0, 0.5, 0.6, 3, -2, 4.7, 3.6, -3.1],
  [63, 80, 2.3, 0.66, 0.74, -3, -3, 3.8, 2.9, -1.7],
] as const;

export const T3_FAST_MOTES = Array.from({ length: 14 }, (_, i) => {
  const duration = 1.9 / (0.8 + 0.4 * t3Hash01(i, 21));
  return [
    12 + 76 * t3Hash01(i, 23),
    3,
    0.4 + 0.6 * t3Hash01(i, 11),
    0.5 + 0.45 * t3Hash01(i, 12),
    duration,
    (i * 1.9) / 14 - duration,
  ] as const;
});

function t3Hash01(idx: number, salt: number) {
  const v = Math.sin((idx + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function t3Clamp01(v: number) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function t3CirclePath(cx: number, r: number) {
  return `M${cx.toFixed(2)} ${(-r).toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 0 ${(2 * r).toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 0 ${(-2 * r).toFixed(2)}Z`;
}

// Exact 17-sample 2-circle liquid metaball bridge: left thumb at (-gap, 0) radius r1, ∞ button at (0, 0) radius r2.
function t3BuildLensPath(gap: number, r1: number, r2: number) {
  const neckMax = Math.min(8, gap - Math.abs(r1 - r2));
  if (neckMax <= 0.01) return t3CirclePath(r1 > r2 ? -gap : 0, Math.max(r1, r2));
  const clearGap = gap - r1 - r2;
  if (clearGap >= neckMax) return t3CirclePath(-gap, r1) + t3CirclePath(0, r2);
  const sample = (t: number) => {
    const ra = r1 + neckMax * t * t;
    const rb = r2 + neckMax * (1 - t) * (1 - t);
    const a = (gap * gap + ra * ra - rb * rb) / (2 * gap);
    return { x: a - gap, y: Math.sqrt(Math.max(0, ra * ra - a * a)) };
  };
  const split = Math.sqrt(Math.max(0, (clearGap / neckMax - 0.5) / 2));
  const poly = (t0: number, t1: number, sign: number) => {
    let pts = "";
    for (let i = 0; i <= 16; i++) {
      const pt = sample(t0 + ((t1 - t0) * i) / 16);
      pts += (i ? " " : "") + pt.x.toFixed(2) + " " + (sign * pt.y).toFixed(2);
    }
    return pts;
  };
  const p0 = sample(0);
  const p1 = sample(1);
  const leftArc = `A${r1.toFixed(2)} ${r1.toFixed(2)} 0 ${p0.x > -gap ? 1 : 0} 1 ${p0.x.toFixed(2)} ${(-p0.y).toFixed(2)}Z`;
  const rightArc = `A${r2.toFixed(2)} ${r2.toFixed(2)} 0 ${p1.x < 0 ? 1 : 0} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  if (split > 0) {
    return `M${poly(0, 0.5 - split, -1)} L${poly(0.5 - split, 0, 1)} ${leftArc} M${poly(0.5 + split, 1, -1)} ${rightArc} L${poly(1, 0.5 + split, 1)}Z`;
  }
  return `M${poly(0, 1, -1)} ${rightArc} L${poly(1, 0, 1)} ${leftArc}`;
}

function t3MountAuroraWebGL(canvas: HTMLCanvasElement) {
  if (!canvas || typeof window === "undefined") return null;
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const vsrc = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
    `;
  // 每个光斑由中心、振幅、两轴频率、亮度频率和 RGB 定义。
  // 在 CPU 每帧只计算 12 个中心，像素着色器仅做距离加权与亮度混合。
  const fields = [
    [0.18, 0.36, 0.18, 0.42, 0.42, 0.5, 0.91, 0.592, 0.388, 0.945],
    [0.34, 0.62, 0.24, 0.38, 0.62, 0.47, 1.07, 0.831, 0.71, 0.953],
    [0.52, 0.3, 0.28, 0.36, 0.38, 0.58, 0.76, 0.286, 0.0, 0.404],
    [0.7, 0.68, 0.24, 0.36, 0.54, 0.41, 1.18, 0.145, 0.055, 0.478],
    [0.88, 0.36, 0.16, 0.4, 0.74, 0.64, 1.03, 0.592, 0.0, 0.996],
    [0.12, 0.72, 0.2, 0.3, 0.48, 0.7, 0.83, 0.78, 0.459, 0.914],
    [0.3, 0.44, 0.22, 0.42, 0.58, 0.52, 1.24, 0.725, 0.576, 1.0],
    [0.46, 0.72, 0.26, 0.32, 0.68, 0.56, 0.96, 0.4, 0.212, 0.82],
    [0.6, 0.26, 0.28, 0.38, 0.44, 0.6, 1.11, 0.882, 0.69, 1.0],
    [0.76, 0.54, 0.22, 0.4, 0.5, 0.66, 0.72, 0.498, 0.345, 0.957],
    [0.92, 0.66, 0.15, 0.3, 0.7, 0.46, 1.29, 0.659, 0.275, 0.91],
    [0.06, 0.32, 0.14, 0.4, 0.4, 0.6, 0.88, 0.212, 0.063, 0.4],
  ] as const;
  const centers = new Float32Array(fields.length * 3);
  const fsrc = `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime, uTint;
      uniform vec2 uRes;
      uniform vec3 centers[12], colors[12];
      void main() {
        vec2 p = vec2(vUv.x, 0.4 + vUv.y * 0.18);
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 12; ++i) {
          vec2 delta = (p - centers[i].xy) * vec2(1.55, 1.0);
          sum += vec4(colors[i], 1.0) * centers[i].z * exp(-12.0 * dot(delta, delta));
        }
        vec3 rgb = mix(colors[3], sum.rgb / max(0.00001, sum.w), 0.96);
        float noise = fract(43758.5453 * sin(dot(vUv * uRes * 0.5 + uTime, vec2(12.9898, 78.233))));
        vec3 shift = vec3(sin(uTime * 0.5), cos(uTime * 0.7), sin(uTime * 0.6));
        rgb = pow(rgb, vec3(0.9)) + (noise - 0.5) * 0.024 + shift * 0.02;
        gl_FragColor = vec4(pow(max(rgb, vec3(0.0)), vec3(0.92)) - 0.16 * uTint, 1.0);
      }
    `;
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, vsrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const aPos = gl.getAttribLocation(prog, "aPos");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uTint = gl.getUniformLocation(prog, "uTint");
  const uCenters = gl.getUniformLocation(prog, "centers[0]");
  const uRes = gl.getUniformLocation(prog, "uRes");
  gl.useProgram(prog);
  gl.uniform3fv(
    gl.getUniformLocation(prog, "colors[0]"),
    new Float32Array(fields.flatMap((f) => f.slice(7))),
  );
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const t0 = window.performance.now();
  return {
    resize(w: number, h: number) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      gl.viewport(0, 0, pw, ph);
      gl.uniform2f(uRes, w, h);
    },
    render(now: number, tint: number) {
      const t = (now - t0) / 1000;
      for (let i = 0; i < fields.length; i++) {
        const [x, y, ax, ay, fx, fy, rate] = fields[i]!;
        const horizontal = i % 2 ? Math.cos : Math.sin;
        const vertical = i % 2 ? Math.sin : Math.cos;
        centers[3 * i] = x + ax * horizontal(t * 1.25 * fx);
        centers[3 * i + 1] = y + ay * vertical(t * 1.25 * fy);
        centers[3 * i + 2] = 0.7 + 0.3 * horizontal(t * rate);
      }
      gl.uniform3fv(uCenters, centers);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uTint, tint);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    destroy() {
      try {
        gl.deleteBuffer(buf);
        gl.deleteProgram(prog);
      } catch {
        /* The context may already be lost. */
      }
    },
  };
}

// Zero-reflow 2D Canvas 3D-projected orbital starfield + real tick-dot liftoff + 72px collision-synced shimmer sweep.
function t3CreateOrbitParticles(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const DEG = Math.PI / 180;
  const makeDot = (i: number, isTick: boolean) => {
    const r1 = t3Hash01(i, 1);
    const r2 = t3Hash01(i, 2);
    return {
      x: r1,
      y: (r2 - 0.5) * 16,
      home: r1,
      seed: r1,
      orbitRx: 0.3 + 0.18 * r1,
      phase: 2 * Math.PI * t3Hash01(i, 3),
      radius: isTick ? 1.02 + 0.31 * r2 : 0.47 + 0.78 * t3Hash01(i, 4),
      holdSpeed: (26 + 7 * Math.sin((137.50776 * i + 41) * DEG)) * DEG,
      orbitSpeed: (isTick ? 49 + 3 * i : 53 + 18 * Math.sin(75 * i * DEG)) * DEG,
      angle: 2 * Math.PI * t3Hash01(i, 3),
      height: 5 + 5 * r2,
    };
  };
  const baseStars = Array.from({ length: 29 }, (_, i) => makeDot(i, false));
  const tickMap = new Map<number, ReturnType<typeof makeDot>>();
  let allDots = baseStars;
  let width = 0;
  let dpr = 1;
  let phaseTime = 0;
  let speedMul = 1;
  let orbitBlend = 0;
  let moveBlend = 0;
  let sweepMs = Infinity;
  const easeFactor = (cur: number, tgt: number, dt: number) =>
    tgt === 0
      ? Math.pow(Math.max(0, Math.pow(cur, 0.25) - dt / 280), 4)
      : cur + (tgt - cur) * (1 - Math.exp(-dt / 90));

  return {
    layout(tickCenters: number[], totalWidth: number) {
      if (!totalWidth) return;
      width = totalWidth;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.ceil(width * dpr);
      const ph = Math.ceil(24 * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      allDots = baseStars.slice();
      for (let i = 0; i < tickCenters.length - 1; i++) {
        const home = tickCenters[i]! / width;
        let dot = tickMap.get(i);
        if (!dot) {
          dot = { ...makeDot(i, true), x: home, y: 0 };
          tickMap.set(i, dot);
        }
        dot.home = home;
        allDots.push(dot);
      }
    },
    resetBlend(locked: boolean) {
      orbitBlend = locked ? 1 : 0;
      moveBlend = locked ? 1 : 0;
    },
    triggerSweep() {
      sweepMs = 0;
    },
    isIdle() {
      return orbitBlend < 0.004 && moveBlend < 0.004 && sweepMs > 460;
    },
    draw({
      dt,
      thumbX,
      targetOrbit,
      locked,
      moving,
      fastActive,
      isDark,
    }: {
      dt: number;
      thumbX: number;
      targetOrbit: number;
      locked: boolean;
      moving: boolean;
      fastActive: boolean;
      isDark: boolean;
    }) {
      if (!width) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, 24);
      const tickCol = isDark ? "rgba(212,212,218,0.52)" : "rgba(110,115,125,0.52)";
      speedMul += ((fastActive ? 1.8 : 1) - speedMul) * Math.min(1, dt / 100);
      const stepS = (dt * speedMul) / 1000;
      phaseTime += stepS;
      sweepMs = locked ? (sweepMs < 6000 ? sweepMs + 0.82 * dt : sweepMs) : Infinity;
      const slowDown = t3Clamp01((sweepMs - 620) / 440);
      const orbitDelta = 0.82 * stepS * (1 - 0.35 * slowDown);
      const enteringOrbit = targetOrbit > 0 && orbitBlend === 0;
      orbitBlend = easeFactor(orbitBlend, targetOrbit, dt);
      moveBlend = easeFactor(moveBlend, moving ? 1 : 0, dt);

      if (sweepMs < 430 && thumbX > 24) {
        const sx = thumbX * (1 - (sweepMs - 50) / 300);
        const grad = ctx.createLinearGradient(sx - 36, 0, sx + 36, 0);
        grad.addColorStop(0, "transparent");
        grad.addColorStop(0.5, "#ffffff");
        grad.addColorStop(1, "transparent");
        ctx.save();
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(0, 0, thumbX, 24, [12, 0, 0, 12]);
        else ctx.rect(0, 0, thumbX, 24);
        ctx.fill();
        ctx.restore();
      }

      const filledTickAlpha = fastActive ? 0 : 0.3;
      for (let i = 0; i < allDots.length; i++) {
        const pt = allDots[i]!;
        if (enteringOrbit) {
          pt.angle =
            Math.acos(Math.max(-1, Math.min(1, (pt.x - 0.5) / pt.orbitRx))) * (pt.y < 0 ? -1 : 1);
        }
        pt.angle += locked ? orbitDelta * pt.orbitSpeed : stepS * pt.holdSpeed;
        const ph2 = pt.phase + phaseTime * (1 + pt.seed);
        const hx = pt.home + (7 * Math.sin(ph2) * moveBlend) / width;
        const hy = Math.cos(ph2) * pt.height * moveBlend;
        const ob = Math.pow(orbitBlend, 0.7 + 0.6 * pt.seed);
        pt.x = hx + (0.5 + Math.cos(pt.angle) * pt.orbitRx - hx) * ob;
        pt.y = hy + (Math.sin(pt.angle) * pt.height - hy) * ob;
        const isTick = i >= 29;
        const px = pt.x * width;
        const flash = Math.max(0, 1 - Math.abs(sweepMs - (1 - pt.home) * 300 - 50) / 80);
        const clipFade = t3Clamp01((thumbX - 14 - px) / 8);
        const starAlpha = 0.6 + 0.15 * Math.sin(ph2) + 0.25 * flash;
        const rad = (isTick ? 2 + (pt.radius - 2) * moveBlend : pt.radius) * (1 + 0.35 * flash);
        if (isTick) {
          const insideFill = px <= thumbX;
          ctx.fillStyle = insideFill ? "#ffffff" : tickCol;
          ctx.globalAlpha =
            (insideFill ? filledTickAlpha : 0.5) * (1 - moveBlend) +
            starAlpha * clipFade * moveBlend;
        } else {
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = starAlpha * clipFade * (i < 14 ? moveBlend : orbitBlend);
        }
        if (ctx.globalAlpha <= 0.005) continue;
        ctx.beginPath();
        ctx.arc(px, 12 + pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// 弹簧在档位坐标中运动，最后一段到 ∞ 的间距与普通档距不同。
// 欠阻尼解析解保留中途变向的速度，低帧率时也无须补积分步。
function t3EffortSpring(value: number) {
  let velocity = 0;
  return {
    get value() {
      return value;
    },
    jump(next: number) {
      value = next;
      velocity = 0;
    },
    advance(target: number, seconds: number, frequency: number, decay: number) {
      const offset = value - target;
      if (!offset && !velocity) return false;
      const w = Math.sqrt(frequency ** 2 - decay ** 2);
      const envelope = Math.exp(-decay * seconds);
      const cos = Math.cos(w * seconds);
      const sin = Math.sin(w * seconds) / w;
      value = target + envelope * (offset * cos + (velocity + decay * offset) * sin);
      velocity = envelope * (velocity * cos - (decay * velocity + frequency ** 2 * offset) * sin);
      if (Math.abs(value - target) > 0.0001 || Math.abs(velocity) > 0.001) return true;
      this.jump(target);
      return false;
    },
  };
}

export function mountEffortSlider(row: HTMLDivElement, props: SliderSelection) {
  const find = <T extends Element = HTMLElement>(selector: string) =>
    row.querySelector<T>(selector)!;
  const document = row.ownerDocument;
  const window = document.defaultView!;
  const track = find("[data-e4-slider-track]");
  const thumb = find("[data-e4-slider-thumb]");
  const fill = find("[data-e4-slider-fill]");
  const ultra = find("[data-e4-slider-fill-ultra]");
  const button = row.querySelector<HTMLButtonElement>("[data-e4-cosmic-btn]");
  const lens = row.querySelector<SVGPathElement>("[data-e4-lenses-svg] path");
  const ink = row.querySelector<SVGPathElement>("[data-e4-infinity-ink]");
  const last = props.count - 1;
  const limit = last + Number(Boolean(button));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const orbit = reduced
    ? null
    : t3CreateOrbitParticles(find<HTMLCanvasElement>("[data-e4-orbit-canvas]"));
  let aurora: ReturnType<typeof t3MountAuroraWebGL> | undefined;
  const position = t3EffortSpring(props.cosmic ? limit : props.index);
  const impact = t3EffortSpring(0);
  const distance = 80,
    retreat = 7,
    duration = 1000,
    unlock = 15;
  let width = 0,
    end = 0,
    stride = 0,
    gapToButton = 0,
    lastX = -1;
  let drag: Drag | null = null,
    suppressClick = false;
  let selected = props.index,
    locked = props.cosmic;
  let tint = Number(locked),
    impactStart: number | null = null;
  let lensUntil = 0,
    fadeUntil = 0,
    burstPending = false;
  let raf = 0,
    previous: number | null = null;
  // Freeze the orbital field once the entry sweep settles. Idle popovers must not repaint.
  let animateUntil = window.performance.now() + 1100;
  orbit?.resetBlend(locked);

  function measure() {
    width = track.offsetWidth;
    end = width - 13;
    stride = Math.max(1, width - 26) / Math.max(1, last);
    const full = row.offsetWidth;
    gapToButton = button ? full - button.offsetWidth / 2 - end : 0;
    ultra.style.setProperty("--t3e-aurora-w", full + "px");
    aurora?.resize(full, 24);
    orbit?.layout(
      Array.from({ length: limit + 1 }, (_, i) => pixel(i)),
      full,
    );
    request();
  }

  function pixel(index: number) {
    const i = Math.max(0, Math.min(limit, index));
    return i >= last ? end + (i - last) * gapToButton : 13 + i * stride;
  }

  function request() {
    if (raf) return;
    previous ??= window.performance.now();
    raf = window.requestAnimationFrame(frame);
  }

  function setSelection(index: number, cosmic: boolean) {
    if (locked === cosmic && selected === index) return;
    animateUntil = window.performance.now() + 1100;
    const wasLit = locked || selected === last;
    if (locked && !cosmic) lensUntil = window.performance.now() + 280;
    selected = index;
    locked = cosmic;
    const entering = !cosmic && last > 0 && index === last && !wasLit;
    burstPending = entering && !reduced;
    track.dataset.burst = "";
    track.dataset.reveal = entering ? "true" : "";
    if (wasLit && !cosmic && index !== last) fadeUntil = window.performance.now() + 280;
    request();
  }

  function choose(index: number, cosmic = false) {
    if (locked === cosmic && selected === index) return;
    setSelection(index, cosmic);
    props.onSelectIndex(index, cosmic);
  }

  function ready(now: number) {
    return drag?.since != null && now - drag.since >= duration;
  }

  function frame(now: number) {
    raf = 0;
    const elapsed = Math.max(0, now - (previous ?? now));
    previous = now;
    if (!width) return;
    const held = ready(now);
    const joined = held || locked;
    const pulling = Boolean(drag?.pulling);
    const progress = reduced || drag?.since == null ? 0 : t3Clamp01((now - drag.since) / duration);
    const target = joined ? limit : selected;
    const dt = elapsed / 1000;
    let moving = false;
    if (drag?.index != null && !held) position.jump(drag.index);
    else if (reduced) position.jump(target);
    else if (held) {
      const frequency = (2 * Math.PI) / 0.177;
      moving = position.advance(target, dt, frequency, frequency * 0.7);
    } else moving = position.advance(target, dt, Math.sqrt(300), 27 / 2);

    if (held && impactStart == null && !reduced) impactStart = now;
    if (!held) impactStart = null;
    if (impactStart != null) {
      const frequency = (2 * Math.PI) / 0.218;
      const pressed = now - impactStart < 81;
      impact.advance(pressed ? 0.245 : 0, dt, frequency, frequency * 0.52);
    } else impact.jump(0);

    const x = pixel(position.value);
    const gap = Math.max(0, pixel(limit) - x);
    const lit = joined || (last > 0 && selected === last);
    const step = reduced ? 1 : elapsed / 140;
    if (joined && !tint && step > 0) orbit?.triggerSweep();
    tint = t3Clamp01(tint + (joined ? step : -step));
    if (lastX !== x) {
      lastX = x;
      track.style.setProperty("--t3e-x", x.toFixed(3) + "px");
      fill.dataset.empty = last > 0 && x <= 13.01 ? "true" : "";
    }
    if (burstPending && x >= end - Math.max(8, (width - 26) * 0.06)) {
      burstPending = false;
      track.dataset.burst = pulling ? "" : "true";
    }

    const showLens = Boolean(lens && !reduced && (joined || pulling || now < lensUntil));
    if (row.dataset.lenses !== String(showLens)) row.dataset.lenses = String(showLens);
    if (showLens && lens) {
      const lift = t3Clamp01((32 - gap) / 8);
      const stretch = joined || pulling ? Math.min(1, gap / 19.44) * (1 - tint) : 0;
      const pinch = lift * Math.max(0, 1 - progress / 0.18) ** 3;
      const r = 1 + impact.value;
      const path = t3BuildLensPath(
        gap,
        14 * (r + 0.12 * stretch),
        14 * (r - 0.095 * pinch * stretch),
      );
      if (lens.getAttribute("d") !== path) lens.setAttribute("d", path);
      lens.parentElement!.style.setProperty("--lift", String(lift));
    }
    if (ink && (drag || ink.style.visibility === "visible")) {
      (ink.previousElementSibling as SVGPathElement).style.opacity = String(
        1 - 0.7 * t3Clamp01(progress / 0.18),
      );
      ink.style.visibility = progress > 0 ? "visible" : "hidden";
      ink.style.strokeDashoffset = String(100 * (1 - progress));
    }

    const glow = lit || now < fadeUntil;
    if (glow) {
      if (!reduced && aurora === undefined) {
        aurora = t3MountAuroraWebGL(find<HTMLCanvasElement>("[data-e4-aurora-canvas]"));
        aurora?.resize(row.offsetWidth, 24);
      }
      if (pulling && track.dataset.reveal) track.dataset.reveal = "";
      if (ultra.style.getPropertyValue("--t3e-fill-tint") !== String(tint)) {
        ultra.style.setProperty("--t3e-fill-tint", String(tint));
      }
      aurora?.render(now, tint);
    }

    const stars = joined || pulling || (lit && !props.fastActive);
    const draw = Boolean(orbit && (stars || !orbit.isIdle()));
    if (row.dataset.orbitLive !== String(draw)) row.dataset.orbitLive = String(draw);
    if (draw && orbit) {
      const charge = (1 - Math.cos(Math.PI * progress)) / 2;
      const approach = 0.42 * t3Clamp01((32 - gap) / 12.56);
      orbit.draw({
        dt: Math.min(50, elapsed),
        thumbX: x,
        moving: stars,
        targetOrbit: joined || pulling ? Math.max(tint, charge + (1 - charge) * approach) : 0,
        locked: joined && tint > 0,
        fastActive: props.fastActive,
        isDark: document.documentElement.classList.contains("dark"),
      });
    }
    if (
      moving ||
      ((draw || (aurora && glow)) && now < animateUntil) ||
      now < lensUntil ||
      tint !== Number(joined) ||
      (drag?.since != null && !held)
    )
      request();
    else previous = null;
  }

  function down(ev: PointerEvent) {
    if (props.disabled || drag || ev.button !== 0 || !ev.isPrimary) return;
    const isButton = ev.currentTarget === button;
    suppressClick = false;
    if (isButton && !locked) return; // 未选中的 ∞ 只响应点击。
    const rect = track.getBoundingClientRect();
    if (!width || !rect.width) return;
    ev.preventDefault();
    const zoom = rect.width / width;
    const onThumb = isButton || ev.target === thumb;
    const local = (ev.clientX - rect.left) / zoom;
    const index = Math.round(Math.max(0, Math.min(last, (local - 13) / stride)));
    // 抓白球时从当前动画位置起算，已选中的独立按钮则以自身圆心为准。
    drag = {
      id: ev.pointerId,
      start: ev.clientX,
      zoom,
      fromLock: locked && onThumb,
      grab: isButton ? pixel(limit) : onThumb ? pixel(position.value) : local,
      onThumb,
      since: null,
      pulling: false,
      index: onThumb ? position.value : null,
    };
    track.dataset.pointerDown = "true";
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    if (!onThumb) choose(index);
    request();
  }

  function move(ev: PointerEvent) {
    if (!drag || ev.pointerId !== drag.id) return;
    if (ev.pointerType === "mouse" && !(ev.buttons & 1)) return cancel();
    const dx = ev.clientX - drag.start;
    animateUntil = window.performance.now() + 1100;
    if (Math.abs(dx) > 4) suppressClick = true;
    track.dataset.dragging = "true";
    if (drag.fromLock && locked && dx > -unlock) {
      drag.index = limit - (5.78 * t3Clamp01(-dx / unlock)) / gapToButton;
    } else {
      const raw = drag.grab + dx / drag.zoom;
      // 触发距离用指针的屏幕坐标，拉伸位移用轨道的布局坐标。
      const extra = dx + (drag.grab - end) * drag.zoom;
      const pull = button && drag.onThumb && !locked ? t3Clamp01(extra / distance) : 0;
      if (drag.pulling && !pull) lensUntil = window.performance.now() + 280;
      drag.pulling = pull > 0;
      if (!pull || extra <= distance - retreat) drag.since = null;
      else if (extra >= distance) drag.since ??= ev.timeStamp;
      drag.index = pull
        ? last + (26 * pull * (1 - 0.44 * pull)) / gapToButton
        : Math.min(last, Math.max(0, (raw - 13) / stride));
      choose(Math.min(last, Math.round(drag.index)));
    }
    request();
  }

  function finish(ev: PointerEvent | null, commit: boolean) {
    if (!drag || (ev && ev.pointerId !== drag.id)) return;
    const lock = commit && ev && ready(ev.timeStamp);
    if (drag.pulling && !lock) lensUntil = window.performance.now() + 280;
    drag = null;
    track.dataset.pointerDown = track.dataset.dragging = "";
    if (lock) choose(last, true);
    request();
  }
  const cancel = () => {
    if (drag) {
      suppressClick = true;
      finish(null, false);
    }
  };
  const toggle = (ev: MouseEvent) => {
    if (!props.disabled && (!ev.detail || !suppressClick)) choose(selected, !locked);
  };

  let delta = 0,
    lastWheel = 0;
  function wheel(ev: WheelEvent & { webkitDirectionInvertedFromDevice?: boolean }) {
    if (ev.ctrlKey || props.disabled || drag || last < 1) return;
    ev.preventDefault();
    ev.stopPropagation();
    const raw = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : -ev.deltaY;
    const amount =
      (ev.deltaMode ? 30 * Math.sign(raw) : raw) * (ev.webkitDirectionInvertedFromDevice ? -1 : 1);
    if (ev.timeStamp - lastWheel > 160 || Math.sign(delta) !== Math.sign(amount)) delta = 0;
    lastWheel = ev.timeStamp;
    delta += amount;
    if (Math.abs(delta) < 30) return;
    const dir = Math.sign(delta);
    const next = (locked ? limit : selected) + dir;
    delta = next < 0 || next > last ? 0 : delta - dir * 30;
    if (next >= 0 && next <= last) choose(next);
  }
  function key(ev: KeyboardEvent) {
    if (ev.key === "Escape") return cancel();
    if (props.disabled || drag || ev.target !== track) return;
    const index = locked ? limit : selected;
    const keys: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: last,
    };
    const next = keys[ev.key];
    if (typeof next !== "number") return;
    ev.preventDefault();
    if (next >= 0 && next <= last) choose(next);
  }

  const events = new window.AbortController();
  const options = { signal: events.signal };
  for (const element of [track, button]) {
    if (!element) continue;
    element.addEventListener("pointerdown", down, options);
    element.addEventListener("pointermove", move, options);
    element.addEventListener("pointerup", (ev) => finish(ev, true), options);
    element.addEventListener("pointercancel", (ev) => finish(ev, false), options);
    element.addEventListener("lostpointercapture", (ev) => finish(ev, false), options);
  }
  button?.addEventListener("click", toggle, options);
  row.addEventListener("wheel", wheel, { ...options, passive: false });
  window.addEventListener("keydown", key, { ...options, capture: true });
  window.addEventListener("blur", cancel, options);
  document.addEventListener("visibilitychange", cancel, options);
  const stopObserving = observeResize(track, measure);
  measure();
  return {
    update(next: SliderSelection) {
      props = next;
      if (props.disabled && drag) cancel();
      if (!drag) setSelection(props.index, props.cosmic);
      request();
    },
    destroy() {
      events.abort();
      stopObserving();
      window.cancelAnimationFrame(raf);
      aurora?.destroy();
    },
  };
}
