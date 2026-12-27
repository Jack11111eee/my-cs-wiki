/* 窗影：一小段着色器，百叶窗条纹 + 窗框 + 一枝树叶。
   画布只画光影，纸色由 CSS 决定；没有 WebGL 时页面照常。 */
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uStrength, uOpen, uTilt, uDark, uSun;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
// 一枝树叶：从右上角伸进来，叶子沿枝条左右交替，各自轻轻晃
vec2 stem(float t){ return vec2(0.06 - 1.12 * t, 0.47 - 0.10 * t - 0.26 * t * t); }
float twig(vec2 q){
if (q.y < -0.12) return 0.0;
float wind = sin(uTime * 0.5) * 0.5 + sin(uTime * 0.83 + 1.3) * 0.3 + uTilt * 0.35;
q.y += wind * 0.012 * q.x;
float m = 0.0;
for (int i = 0; i < 15; i++) {
  float f = float(i), t = 0.07 + f * 0.064, side = mod(f, 2.0) * 2.0 - 1.0;
  vec2 d = normalize(stem(t + 0.02) - stem(t));
  float r = hash(vec2(f, 3.7)), an = side * (0.62 + r * 0.45) + sin(uTime * (0.55 + r * 0.5) + f * 1.7) * 0.05 + wind * 0.05;
  d = mat2(cos(an), sin(an), -sin(an), cos(an)) * d;
  vec2 v = q - stem(t);
  float L = (0.21 - 0.085 * t) * (0.82 + r * 0.36), x = dot(v, d) / L, y = dot(v, vec2(-d.y, d.x)) - side * 0.10 * L * x * x;
  float w = L * 0.19 * sin(3.1416 * pow(clamp(x, 0.0, 1.0), 0.8));
  float soft = 0.010 + 0.016 * t;
  m = max(m, smoothstep(soft, -soft, abs(y) - w) * smoothstep(-0.05, 0.06, x) * smoothstep(1.05, 0.94, x));
}
float t = clamp((0.06 - q.x) / 1.12, 0.0, 1.0);
m = max(m, smoothstep(0.013, 0.0, abs(q.y - stem(t).y)) * 0.7 * step(q.x, 0.06) * smoothstep(-1.08, -1.0, q.x));
return m;
}
void main(){
float asp = uRes.x / uRes.y;
vec2 uv = gl_FragCoord.xy / uRes.y - vec2(asp, 0.5);      // 原点在右侧中点，光从右边来
float a = 0.36 + uTilt * 0.05;
vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * uv;
float far = clamp(-p.x / clamp(asp, 0.62, 1.6), 0.0, 1.0);                  // 离窗越远越虚、越淡
float sway = (noise(vec2(uTime * 0.11, p.x * 1.4)) - 0.5) * 0.10;

float y = p.y * mix(8.6, 6.0, far) + sway + uTilt * 0.12;
float s = abs(fract(y) - 0.5) * 2.0;
float blur = mix(0.22, 0.75, far);
float slat = smoothstep(uOpen - blur, uOpen + blur, s);

float frame = 1.0 - smoothstep(0.02, 0.10 + far * 0.1, abs(p.x + 0.42));

float branch = twig(uv / clamp(asp / 1.25, 0.52, 1.15));

float shade = 1.0 - (1.0 - slat * 0.62) * (1.0 - frame * 0.36);
shade *= mix(1.0, 0.16, smoothstep(0.0, 1.0, far));
shade = 1.0 - (1.0 - shade) * (1.0 - branch * 0.8);
float alpha = shade * uStrength + (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
alpha = clamp(alpha, 0.0, 1.0) * step(0.0005, uStrength);
// 封面离开时，只有透过窗缝的光和附近的漫反射变暖。两种纸色共用同一道光。
float ray = (1.0 - slat) * (1.0 - frame * 0.7) * (1.0 - branch * 0.85) * (1.0 - smoothstep(0.0, 1.0, far));
float lit = ray * uStrength * 0.9;
vec4 ink = mix(vec4(0.0, 0.0, 0.0, alpha), vec4(vec3(1.0, 0.86, 0.68) * lit, lit), uDark);
vec2 d = gl_FragCoord.xy / uRes - vec2(0.85, 0.68);
float warmth = uSun * (0.085 + 0.16 * ray) * exp(-2.25 * dot(d, d));
vec3 sun = mix(vec3(1.0, 0.75, 0.43), vec3(1.0, 0.54, 0.20), uDark);
gl_FragColor = ink * (1.0 - warmth) + vec4(sun * warmth, warmth);
}`
const state = { strength: 0, open: 0.5, tilt: 0, dark: 0, sun: 0 }

export function startLight(canvas, preference) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) { canvas.remove(); return state }
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const pr = gl.createProgram()
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'))
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(pr); gl.useProgram(pr)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0)
  const u = (n) => gl.getUniformLocation(pr, n)
  const U = { res: u('uRes'), time: u('uTime'), strength: u('uStrength'), open: u('uOpen'), tilt: u('uTilt'), dark: u('uDark'), sun: u('uSun') }

  const size = () => {
    canvas.width = innerWidth; canvas.height = innerHeight    // 影子本来就是虚的，1 倍分辨率足够
    gl.viewport(0, 0, canvas.width, canvas.height); drawn = -1
  }
  let drawn = -1, last = 0, tilt = 0, goal = 0
  const draw = (t) => {
    tilt += (goal - tilt) * 0.04
    gl.uniform2f(U.res, canvas.width, canvas.height)
    gl.uniform1f(U.time, t / 1000)
    gl.uniform1f(U.strength, state.strength)
    gl.uniform1f(U.open, state.open)
    gl.uniform1f(U.dark, state.dark)
    gl.uniform1f(U.sun, state.sun)
    gl.uniform1f(U.tilt, tilt + state.tilt)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    drawn = state.strength
  }
  size()
  addEventListener('resize', () => { size(); if (preference.matches) draw(0) })
  state.redraw = () => draw(0)
  addEventListener('pointermove', (e) => { if (!preference.matches) goal = e.clientX / innerWidth - .5 }, { passive: true })
  let frame
  const loop = (t) => {
    frame = requestAnimationFrame(loop)
    if (t - last < 30 || (state.strength === 0 && drawn === 0)) return
    last = t; draw(t)
  }
  // 放映时停止窗影的帧循环，等片尾遮黑后再恢复。
  state.suspend = (pause) => {
    if (pause || preference.matches) {
      cancelAnimationFrame(frame)
      frame = null
    } else if (frame == null) frame = requestAnimationFrame(loop)
  }
  preference.addEventListener('change', () => {
    state.suspend(document.documentElement.classList.contains('screening'))
    if (preference.matches) { tilt = goal = 0; draw(0) }
  })
  state.suspend(false)
  if (preference.matches) requestAnimationFrame(() => draw(0))
  return state
}
