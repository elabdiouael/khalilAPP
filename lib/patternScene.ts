import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderer } from "three";

/**
 * Page background: a Moroccan zellige lattice of eight-pointed stars (khatam),
 * drawn entirely in one fragment shader on a single full-screen quad.
 * The pattern drifts slowly, breathes in waves, and turns to gold under the pointer.
 */

const VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec2 uRes;      // CSS pixels
  uniform float uDpr;
  uniform float uTime;
  uniform vec2 uMouse;    // CSS pixels, y down
  uniform float uHover;
  uniform float uCell;    // cell size in CSS pixels
  uniform float uContent; // width of the text column in CSS pixels
  uniform vec3 uInk;
  uniform vec3 uTeal;
  uniform vec3 uGold;

  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  float box(vec2 p, float r) { vec2 d = abs(p) - r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  // Eight-pointed star: a square and the same square turned by 45°.
  float star(vec2 p, float r) { return min(box(p, r), box(rot(0.7853982) * p, r)); }
  float octagon(vec2 p, float r) { return max(box(p, r), box(rot(0.7853982) * p, r)); }

  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 p = px / uCell + vec2(uTime * 0.012, uTime * 0.007);
    vec2 cell = floor(p);
    vec2 q = fract(p) - 0.5;
    vec2 c = fract(p + 0.5) - 0.5;

    float big = star(q, 0.25);
    float small = star(c, 0.115);
    float inner = octagon(q, 0.155);
    // Strapwork joining the stars: diagonals, kept outside the stars.
    float diag = abs(abs(q.x) - abs(q.y)) * 0.7071;
    float strap = max(diag, -min(big, small));
    strap = max(strap, -(abs(q.x) + abs(q.y) - 0.62));

    float w = 1.0 / uCell;           // one CSS pixel, in cell units
    float line = 0.0;
    line = max(line, smoothstep(1.6 * w, 0.4 * w, abs(big)));
    line = max(line, smoothstep(1.4 * w, 0.3 * w, abs(small)));
    line = max(line, 0.7 * smoothstep(1.2 * w, 0.2 * w, abs(inner)));
    line = max(line, 0.8 * smoothstep(1.2 * w, 0.2 * w, strap));

    float checker = mod(cell.x + cell.y, 2.0);
    float fillBig = smoothstep(w, -w, big) * (0.45 + 0.55 * checker);
    float fillSmall = smoothstep(w, -w, small);

    // A slow wave spreading from the centre of the screen.
    vec2 centre = uRes * 0.5;
    float wave = 0.5 + 0.5 * sin(length(px - centre) / 140.0 - uTime * 0.7);

    // The pointer lights the tiles in gold.
    vec2 d = px - uMouse;
    float light = min(1.0, exp(-dot(d, d) / (260.0 * 260.0)) * uHover * 1.4);

    // Quieter behind the text column, so reading stays easy.
    float side = smoothstep(uContent * 0.42, uContent * 0.62, abs(px.x - centre.x));
    float calm = mix(0.45, 1.0, side);

    vec3 lineColor = mix(uInk, uGold, light);
    vec3 fillColor = mix(uTeal, uGold, light * 0.8);

    float aLine = line * (0.16 + 0.08 * wave + 0.55 * light) * calm;
    float aFill = (fillBig * 0.05 + fillSmall * 0.08) * (0.7 + 0.6 * wave) * calm + (fillBig + fillSmall) * light * 0.12;

    float a = aLine + aFill * (1.0 - aLine);
    vec3 color = (lineColor * aLine + fillColor * aFill * (1.0 - aLine)) / max(a, 1e-4);
    gl_FragColor = vec4(color * a, a);
  }
`;

const srgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function createPatternScene(canvas: HTMLCanvasElement, { reduced }: { reduced: boolean }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25); // a soft pattern needs no more, and saves fill rate
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const uniforms = {
    uRes: { value: [1, 1] as [number, number] },
    uDpr: { value: dpr },
    uTime: { value: 0 },
    uMouse: { value: [-9999, -9999] as [number, number] },
    uHover: { value: 0 },
    uCell: { value: 104 },
    uContent: { value: 1120 },
    uInk: { value: srgb("#0c4a3b") },
    uTeal: { value: srgb("#1f8a6d") },
    uGold: { value: srgb("#b8862b") },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const target = { x: -9999, y: -9999, hover: 0 };
  let clock = 0;
  let last = performance.now();

  const draw = (dt: number) => {
    clock += dt;
    uniforms.uTime.value = clock;
    const ease = 1 - Math.exp(-dt * 5);
    uniforms.uHover.value += (target.hover - uniforms.uHover.value) * ease;
    const [mx, my] = uniforms.uMouse.value;
    uniforms.uMouse.value =
      mx < -999 ? [target.x, target.y] : [mx + (target.x - mx) * ease * 1.5, my + (target.y - my) * ease * 1.5];
    renderer.render(scene, camera);
  };

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    uniforms.uRes.value = [w, h];
    uniforms.uCell.value = w < 600 ? 76 : 104;
    uniforms.uContent.value = Math.min(1120, w);
    if (reduced) draw(0);
  };

  let frame = 0;
  let running = false;
  let lastMove = 0;
  let tick = 0;
  const loop = (now: number) => {
    // The drift is slow enough for half rate; the gold light gets every frame while the pointer moves.
    const busy = now - lastMove < 600;
    if (busy || ++tick % 2 === 0) {
      draw(Math.min(0.08, (now - last) / 1000));
      last = now;
    }
    frame = requestAnimationFrame(loop);
  };
  const sync = () => {
    if (!document.hidden && !reduced && !running) {
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (document.hidden && running) {
      running = false;
      cancelAnimationFrame(frame);
    }
  };

  const move = (e: PointerEvent) => {
    // Over the 3D card the background is hidden anyway: leave the GPU to the card.
    if (!(e.target as Element | null)?.closest?.(".page")) lastMove = performance.now();
    target.x = e.clientX;
    target.y = e.clientY;
    target.hover = 1;
    if (reduced) draw(0);
  };
  const leave = () => {
    target.hover = 0;
    if (reduced) draw(0);
  };

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  document.addEventListener("visibilitychange", sync);
  resize();
  draw(0.016);
  sync();

  return () => {
    running = false;
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", leave);
    document.removeEventListener("visibilitychange", sync);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
