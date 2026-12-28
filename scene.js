const PORTS = {
  desk: [-2.09, 0.82, 0.93],
  server: [0.9, 1.05, 0.92],
  'router-lan': [0.85, 1.47, 0.92],
  'router-wan': [1.28, 1.47, 0.92],
  isp: [2.89, 1.99, 0.12],
  sw1: [0.67, 2.04, 0.92],
  sw2: [1.07, 2.04, 0.92],
  sw3: [1.47, 2.04, 0.92]
};

const vertexSource = `
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec3 color;
  attribute float material;
  uniform mat4 projection;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vColor;
  varying float vMaterial;
  void main() {
    vPosition = position;
    vNormal = normal;
    vColor = color;
    vMaterial = material;
    gl_Position = projection * vec4(position, 1.0);
  }
`;

const fragmentSource = `
  precision mediump float;
  uniform vec3 eye;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vColor;
  varying float vMaterial;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 mainDir = normalize(vec3(-0.3, 0.95, 0.75));
    vec3 rimDir = normalize(vec3(0.9, 0.6, -0.85));
    float lit = max(0.0, dot(mainDir, N));
    float rim = max(0.0, dot(rimDir, N));
    float spec = pow(max(0.0, dot(normalize(mainDir + normalize(eye - vPosition)), N)), 25.0);
    vec3 result = vColor * (0.36 + lit * 0.76) + rim * vec3(0.016, 0.042, 0.058) + spec * 0.06;
    if (vMaterial > 1.5) {
      vec2 grid = abs(fract(vPosition.xz * 1.25 - 0.5) - 0.5);
      float line = 1.0 - smoothstep(0.016, 0.037, min(grid.x, grid.y));
      float halo = exp(-length((vPosition.xz - vec2(0.9, 0.2)) * vec2(0.35, 0.64)));
      float rackShadow = exp(-length((vPosition.xz - vec2(1.07, 0.2)) * vec2(2.0, 1.35)));
      float deskShadow = exp(-length((vPosition.xz - vec2(-2.15, 0.05)) * vec2(1.0, 1.95)));
      result += vec3(0.018, 0.06, 0.09) * halo + line * vec3(0.025, 0.035, 0.05) * halo;
      result *= 1.0 - 0.54 * max(rackShadow, deskShadow);
    } else if (vMaterial > 0.5) {
      result = vColor;
    }
    float fog = smoothstep(6.0, 20.0, length(eye - vPosition));
    result = mix(result, vec3(0.034, 0.053, 0.084), fog * 0.8);
    gl_FragColor = vec4(result, 1.0);
  }
`;

const palette = {
  rack: '#263744',
  trim: '#526371',
  chassis: '#263644',
  panel: '#152530',
  grille: '#0e171f',
  slot: '#08131b',
  cyan: '#5ae5ec',
  dim: '#40606a',
  amber: '#e5a669'
};

function rgb(hex) {
  return [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
}

function addVertex(target, point, normal, color, material) {
  target.push(...point, ...normal, ...color, material);
}

function box(target, x, y, z, width, height, depth, hex, material = 0) {
  const low = [x - width / 2, y - height / 2, z - depth / 2];
  const high = [x + width / 2, y + height / 2, z + depth / 2];
  const points = [
    [low[0], low[1], low[2]], [high[0], low[1], low[2]],
    [high[0], high[1], low[2]], [low[0], high[1], low[2]],
    [low[0], low[1], high[2]], [high[0], low[1], high[2]],
    [high[0], high[1], high[2]], [low[0], high[1], high[2]]
  ];
  const faces = [
    [[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]],
    [[0, 4, 7, 3], [-1, 0, 0]], [[1, 2, 6, 5], [1, 0, 0]],
    [[3, 7, 6, 2], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]]
  ];
  const color = rgb(hex);
  for (const [[a, b, c, d], normal] of faces) {
    for (const index of [a, b, c, a, c, d]) {
      addVertex(target, points[index], normal, color, material);
    }
  }
}

function stripe(target, x, y, z, width, color, height = 0.013) {
  box(target, x, y, z, width, height, 0.004, color, 1);
}

function screen(target, x, y, z, width, height) {
  box(target, x, y, z, width + 0.09, height + 0.09, 0.065, '#273943');
  box(target, x, y, z + 0.035, width, height, 0.006, '#0c202b', 1);
  stripe(target, x, y + height * 0.4, z + 0.04, width * 0.92, '#275061', 0.009);
  const widths = [0.28, 0.49, 0.36, 0.65, 0.22];
  for (const [index, ratio] of widths.entries()) {
    stripe(target, x - width * (0.45 - ratio / 2), y + height * (0.24 - index * 0.125),
      z + 0.041, width * ratio, index === 0 ? '#63d2d7' : '#2d6372');
  }
}

function rackUnit(target, center, height, kind) {
  const y = center;
  box(target, 1.06, y, 0.39, 1.49, height, 0.91, palette.chassis);
  box(target, 1.06, y, 0.865, 1.57, height * 0.87, 0.048, palette.panel);
  box(target, 1.06, y + height * 0.42, 0.894, 1.53, 0.014, 0.01, '#425866');
  for (const x of [0.32, 1.8]) {
    box(target, x, y, 0.895, 0.031, height * 0.55, 0.008, '#495a68');
  }
  if (kind === 'switch') {
    stripe(target, 0.46, y, 0.899, 0.07, '#53727d', 0.018);
    stripe(target, 1.67, y, 0.899, 0.077, palette.cyan, 0.012);
  } else if (kind === 'server') {
    for (const x of [0.53, 0.7, 1.1, 1.29, 1.48, 1.65]) {
      box(target, x, y - 0.004, 0.9, 0.12, height * 0.59, 0.014, palette.grille);
      stripe(target, x + 0.034, y + height * 0.17, 0.909, 0.016, palette.dim, 0.01);
    }
  } else {
    for (let indexed = 0; indexed < 10; indexed += 1) {
      stripe(target, 1.42 + indexed * 0.025, y + 0.01, 0.903, 0.012, '#263d48', 0.055);
    }
    stripe(target, 0.47, y + 0.005, 0.901, 0.095, palette.amber, 0.024);
  }
}

function buildInterior() {
  const vertices = [];
  const put = (...args) => box(vertices, ...args);
  // Floor, rear partitions and ceiling lighting.
  const floorColor = rgb('#182334');
  for (let x = -10; x < 10; x += 2) {
    for (let z = -6; z < 12; z += 2) {
      const a = [x, -0.01, z];
      const b = [x, -0.01, z + 2];
      const c = [x + 2, -0.01, z + 2];
      const d = [x + 2, -0.01, z];
      for (const point of [a, b, c, a, c, d]) addVertex(vertices, point, [0, 1, 0], floorColor, 2);
    }
  }
  put(0, 2.03, -2.62, 15, 4.13, 0.18, '#1b2a38');
  put(5.9, 1.9, -0.25, 0.15, 3.9, 4.5, '#1d2b37');
  for (let index = -3; index <= 3; index += 1) {
    const x = index * 1.72;
    put(x, 2.00, -2.51, 1.66, 3.88, 0.033, index % 2 ? '#202e3d' : '#243343');
    stripe(vertices, x + 0.785, 1.99, -2.487, 0.011, '#455769', 3.84);
  }
  put(0, 0.18, -2.39, 14, 0.28, 0.11, '#283845');
  stripe(vertices, 0, 0.33, -2.33, 13, '#39535e', 0.022);
  put(0, 3.9, -1.7, 10.5, 0.1, 1.1, '#26384a');
  put(0, 3.84, -1.46, 9.2, 0.026, 0.05, '#5d8fac', 1);
  put(0, 3.74, -0.22, 9.4, 0.08, 0.16, '#162532');
  put(0, 3.689, -0.22, 6.5, 0.015, 0.06, '#8cdff0', 1);
  // Glazed adjacent room.
  put(-3.22, 2.25, -2.44, 3.85, 1.6, 0.06, '#1c3446', 1);
  put(-3.22, 2.72, -2.39, 3.75, 0.038, 0.04, '#577a91', 1);
  put(-3.22, 1.75, -2.39, 3.75, 0.023, 0.04, '#345b72', 1);
  for (const x of [-5.12, -3.86, -2.59, -1.32]) {
    put(x, 2.25, -2.36, 0.045, 1.59, 0.05, '#233442');
  }
  // Low ceiling utilities, floor trunk, equipment mat.
  put(0.79, 3.62, -1.88, 0.15, 0.14, 1.1, '#395161');
  put(0.79, 2.76, -1.32, 0.15, 1.65, 0.15, '#354853');
  put(0.84, 0.022, 0.36, 2.23, 0.026, 2.42, '#1b2933');
  put(0.84, 0.037, 1.54, 2.26, 0.02, 0.025, '#4b635e');
  for (let index = 0; index < 12; index += 1) {
    put(-0.15 + index * 0.18, 0.051, 1.56, 0.09, 0.009, 0.049, '#8a8052');
  }
  // Open-front rack frame.
  put(1.06, 0.15, 0.33, 1.84, 0.19, 1.05, palette.rack);
  put(1.06, 2.82, 0.33, 1.84, 0.14, 1.05, palette.rack);
  put(1.06, 1.48, -0.18, 1.79, 2.64, 0.045, '#111e2a');
  put(1.91, 1.49, 0.24, 0.037, 2.56, 0.86, '#20313d');
  for (const x of [0.19, 1.93]) {
    for (const z of [-0.15, 0.82]) {
      put(x, 1.49, z, 0.087, 2.66, 0.087, palette.rack);
      if (z > 0) put(x, 1.49, z + 0.046, 0.018, 2.59, 0.007, palette.trim);
    }
    for (let index = 0; index < 20; index += 1) {
      put(x, 0.28 + index * 0.124, 0.871, 0.018, 0.019, 0.006, '#111c25');
    }
    put(x, 0.048, 0.64, 0.13, 0.09, 0.14, '#141e25');
  }
  put(1.06, 2.61, 0.36, 1.58, 0.16, 0.94, '#202e39');
  stripe(vertices, 1.06, 2.62, 0.842, 1.43, '#416273', 0.011);
  for (let index = 0; index < 17; index += 1) {
    stripe(vertices, 0.38 + index * 0.086, 2.47, 0.84, 0.04, '#253e4e', 0.024);
  }
  rackUnit(vertices, 2.04, 0.25, 'switch');
  rackUnit(vertices, 1.47, 0.29, 'router');
  rackUnit(vertices, 1.05, 0.36, 'server');
  rackUnit(vertices, 0.55, 0.19, 'power');
  // Workstation and desk.
  put(-2.33, 0.99, 0.05, 2.45, 0.11, 1.02, '#334451');
  put(-2.33, 0.971, 0.577, 2.43, 0.024, 0.02, '#57717d');
  for (const x of [-3.38, -1.2]) {
    for (const z of [-0.35, 0.43]) put(x, 0.49, z, 0.075, 0.93, 0.077, '#273b48');
  }
  put(-2.72, 1.074, -0.06, 0.42, 0.042, 0.34, '#172632');
  put(-2.72, 1.27, -0.16, 0.10, 0.39, 0.12, '#293a47');
  screen(vertices, -2.72, 1.73, -0.11, 1.29, 0.71);
  put(-2.63, 1.061, 0.35, 0.64, 0.031, 0.21, '#182735');
  for (let row = 0; row < 4; row += 1) {
    for (let index = 0; index < 13; index += 1) {
      put(-2.92 + index * 0.047, 1.079, 0.28 + row * 0.045, 0.036, 0.009, 0.032, '#405361');
    }
  }
  put(-2.09, 0.64, 0.53, 0.36, 0.62, 0.72, '#202e39');
  put(-2.09, 0.64, 0.898, 0.33, 0.58, 0.013, '#14232e');
  for (let index = 0; index < 9; index += 1) {
    stripe(vertices, -2.09, 0.4 + index * 0.022, 0.909, 0.21, '#2c404d', 0.008);
  }
  stripe(vertices, -2.16, 0.904, 0.909, 0.03, '#65a3b6', 0.019);
  // Provider handoff and conduit.
  put(2.89, 2.06, -0.19, 0.065, 2.48, 0.057, '#4d626e');
  put(2.89, 2.03, -0.10, 0.55, 0.54, 0.35, '#354753');
  put(2.89, 2.03, 0.081, 0.47, 0.45, 0.025, '#243643');
  stripe(vertices, 2.89, 2.15, 0.099, 0.33, '#678898', 0.016);
  stripe(vertices, 2.89, 1.90, 0.099, 0.23, '#52b0be', 0.012);
  for (const point of Object.values(PORTS)) {
    const [x, y, z] = point;
    put(x, y, z - 0.014, 0.142, 0.111, 0.028, '#768b99');
    put(x, y - 0.003, z + 0.004, 0.107, 0.078, 0.009, palette.slot);
    for (let pin = 0; pin < 6; pin += 1) {
      put(x - 0.038 + pin * 0.014, y + 0.026, z + 0.011, 0.007, 0.013, 0.004, '#a58053');
    }
  }
  return new Float32Array(vertices);
}

const TAU = Math.PI * 2;
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b) => a.map((value, index) => value + b[index]);
const scale = (v, n) => v.map((value) => value * n);

function normalize(vector) {
  return scale(vector, 1 / (Math.hypot(...vector) || 1));
}

function bezier(a, b, c, d, t) {
  const unit = 1 - t;
  return a.map((value, index) => unit ** 3 * value + 3 * unit ** 2 * t * b[index]
    + 3 * unit * t ** 2 * c[index] + t ** 3 * d[index]);
}

function makeTube(mesh, path, hex, radius) {
  const rings = [];
  const sides = 8;
  const color = rgb(hex);
  for (const [index, point] of path.entries()) {
    const direction = normalize(subtract(path[Math.min(index + 1, path.length - 1)], path[Math.max(index - 1, 0)]));
    const horizontal = normalize(cross(direction, [0, 0, 1]));
    const vertical = cross(direction, horizontal);
    const ring = [];
    for (let side = 0; side < sides; side += 1) {
      const angle = side / sides * TAU;
      const normal = add(scale(horizontal, Math.cos(angle)), scale(vertical, Math.sin(angle)));
      ring.push([add(point, scale(normal, radius)), normal]);
    }
    rings.push(ring);
  }
  for (let index = 1; index < rings.length; index += 1) {
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      const a = rings[index - 1][side];
      const b = rings[index][side];
      const c = rings[index][next];
      const d = rings[index - 1][next];
      for (const [point, normal] of [a, b, c, a, c, d]) {
        addVertex(mesh, point, normal, color, 0);
      }
    }
  }
}

const CABLE_COLORS = ['#51d6ed', '#e8ae69', '#ad9af7', '#79edb0', '#e887ae'];
const FRAMES_PER_CABLE = 27;

function buildCables(state) {
  const vertices = [];
  const paths = [];
  const occupied = new Set();
  for (const [index, pair] of (state.cables || []).entries()) {
    const [first, second] = pair;
    if (!PORTS[first] || !PORTS[second]) continue;
    occupied.add(first);
    occupied.add(second);
    const a = add(PORTS[first], [0, 0, 0.03]);
    const d = add(PORTS[second], [0, 0, 0.03]);
    const length = Math.hypot(d[0] - a[0], d[1] - a[1]);
    const slack = 0.36 + length * 0.20 + index * 0.043;
    const b = [a[0], Math.max(0.15, a[1] - slack), a[2] + 0.58 + index * 0.044];
    const c = [d[0], Math.max(0.15, d[1] - slack), d[2] + 0.57 + index * 0.044];
    const color = CABLE_COLORS[index % CABLE_COLORS.length];
    const path = Array.from({length: FRAMES_PER_CABLE + 1}, (_, segment) =>
      bezier(a, b, c, d, segment / FRAMES_PER_CABLE));
    makeTube(vertices, path, color, 0.023);
    for (const [x, y, z] of [a, d]) box(vertices, x, y, z + 0.024, 0.091, 0.062, 0.106, color);
    paths.push({a, b, c, d, color});
  }
  for (const [id, [x, y, z]] of Object.entries(PORTS)) {
    const color = state.selected === id ? '#fff0aa' : occupied.has(id) ? '#7bf5b7' : '#557c8b';
    box(vertices, x - 0.047, y + 0.078, z, 0.037, 0.014, 0.012, color, 1);
  }
  return {vertices: new Float32Array(vertices), paths};
}

function projectionMatrix(eye, target, aspect, fov) {
  const z = normalize(subtract(eye, target));
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  const view = [
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
  ];
  const near = 0.08;
  const far = 60;
  const f = 1 / Math.tan(fov / 2);
  const perspective = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0,
    (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  return new Float32Array(view.map((_, index) => {
    const column = Math.floor(index / 4) * 4;
    const row = index % 4;
    return view[column] * perspective[row] + view[column + 1] * perspective[row + 4]
      + view[column + 2] * perspective[row + 8] + view[column + 3] * perspective[row + 12];
  }));
}

function shader(gl, type, source) {
  const compiled = gl.createShader(type);
  gl.shaderSource(compiled, source);
  gl.compileShader(compiled);
  if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(compiled));
  }
  return compiled;
}

function createProgram(gl) {
  const program = gl.createProgram();
  const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function createScene(canvas) {
  let state = {cables: []};
  let mode = 'overview';
  let matrix;
  let eye;
  let started = true;
  let lost = false;
  let frame;
  let art;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const options = {alpha: false, antialias: true, powerPreference: 'high-performance'};
  const gl = canvas.getContext('webgl', options);
  const fallback = gl ? null : canvas.getContext('2d');
  const interior = buildInterior();
  let fallbackCables = new Float32Array();
  let yaw = 0;
  let pitch = 0;
  let drag;
  const background = 'radial-gradient(ellipse at 52% 58%, #213b4a, #101926 66%, #0a111d)';
  canvas.style.background = background;

  function setup() {
    if (!gl) return;
    const program = createProgram(gl);
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.034, 0.053, 0.084, 1);
    const attributes = ['position', 'normal', 'color', 'material'].map((name) =>
      gl.getAttribLocation(program, name));
    for (const attribute of attributes) gl.enableVertexAttribArray(attribute);
    const solid = gl.createBuffer();
    const cables = gl.createBuffer();
    const packets = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, solid);
    gl.bufferData(gl.ARRAY_BUFFER, interior, gl.STATIC_DRAW);
    art = {
      program, attributes, solid, cables, packets,
      eye: gl.getUniformLocation(program, 'eye'),
      projection: gl.getUniformLocation(program, 'projection'),
      solidCount: interior.length / 10,
      cableCount: 0,
      paths: []
    };
  }

  function refreshCables() {
    if ((!art && !fallback) || lost) return;
    const {vertices, paths} = buildCables(state);
    if (fallback) {
      fallbackCables = vertices;
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, art.cables);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    art.cableCount = vertices.length / 10;
    art.paths = paths;
  }

  function refreshProjection() {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    const aspect = width / height;
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 1.75, 1920 / width, 1200 / height);
    if (canvas.width !== Math.floor(width * ratio)) canvas.width = Math.max(1, Math.floor(width * ratio));
    if (canvas.height !== Math.floor(height * ratio)) canvas.height = Math.max(1, Math.floor(height * ratio));
    const rackView = mode === 'rack';
    const target = rackView ? [0.64, 1.48, 0.35] : [-0.22, 1.41, 0.10];
    const startEye = rackView ? [1.1, 2.05, 5.57] : [2.22, 2.9, 8.6];
    const zoom = Math.max(1, 1.32 / aspect);
    const [x, y, z] = subtract(startEye, target);
    const rotated = [x * Math.cos(yaw) + z * Math.sin(yaw), y + pitch,
      z * Math.cos(yaw) - x * Math.sin(yaw)];
    eye = add(target, scale(rotated, zoom));
    matrix = projectionMatrix(eye, target, aspect, rackView ? 0.68 : 0.60);
  }

  function renderBuffer(buffer, count) {
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [index, attribute] of art.attributes.entries()) {
      gl.vertexAttribPointer(attribute, index === 3 ? 1 : 3, gl.FLOAT, false, 40, index * 12);
    }
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  function showFallback() {
    const width = canvas.width;
    const height = canvas.height;
    fallback.fillStyle = '#101926';
    fallback.fillRect(0, 0, width, height);
    const polygons = [];
    const main = normalize([-0.3, 0.95, 0.75]);
    for (const mesh of [interior, fallbackCables]) {
      for (let index = 0; index < mesh.length; index += 30) {
        const vertex = mesh.subarray(index, index + 10);
        const n = vertex.subarray(3, 6);
        if (dot(n, subtract(eye, vertex.subarray(0, 3))) < 0) continue;
        const projected = [];
        let depth = 0;
        for (let point = 0; point < 3; point += 1) {
          const [x, y, z] = mesh.subarray(index + point * 10, index + point * 10 + 3);
          const w = x * matrix[3] + y * matrix[7] + z * matrix[11] + matrix[15];
          if (w < 0.07) break;
          const px = (x * matrix[0] + y * matrix[4] + z * matrix[8] + matrix[12]) / w;
          const py = (x * matrix[1] + y * matrix[5] + z * matrix[9] + matrix[13]) / w;
          projected.push([(px + 1) * width / 2, (1 - py) * height / 2]);
          depth += w;
        }
        if (projected.length !== 3) continue;
        const brightness = vertex[9] === 1 ? 1 : 0.44 + 0.73 * Math.max(0, dot(n, main));
        const color = Array.from(vertex.subarray(6, 9), (value) => Math.round(value * brightness * 255));
        polygons.push({projected, color, depth});
      }
    }
    polygons.sort((a, b) => b.depth - a.depth);
    for (const {projected: [a, b, c], color} of polygons) {
      fallback.fillStyle = 'rgb(' + color.join(',') + ')';
      fallback.beginPath();
      fallback.moveTo(...a);
      fallback.lineTo(...b);
      fallback.lineTo(...c);
      fallback.closePath();
      fallback.fill();
    }
  }

  function draw(timestamp) {
    frame = null;
    if (!started || lost) return;
    refreshProjection();
    if (fallback) {
      showFallback();
      return;
    }
    if (!art) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(art.projection, false, matrix);
    gl.uniform3fv(art.eye, eye);
    renderBuffer(art.solid, art.solidCount);
    renderBuffer(art.cables, art.cableCount);
    if (art.paths.length && !reducedMotion?.matches && state.traffic !== false) {
      const pulses = [];
      for (const [index, {a, b, c, d}] of art.paths.entries()) {
        const t = ((timestamp / 1850) + index * 0.28) % 1;
        const [x, y, z] = bezier(a, b, c, d, t);
        box(pulses, x, y, z, 0.064, 0.064, 0.064, '#f5fbff', 1);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, art.packets);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pulses), gl.STREAM_DRAW);
      renderBuffer(art.packets, pulses.length / 10);
      schedule();
    }
  }

  function schedule() {
    if (started && frame == null && !lost && (art || fallback)) frame = requestAnimationFrame(draw);
  }

  function onResize() {
    refreshProjection();
    schedule();
  }

  function onPointerDown(event) {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch};
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (drag?.id !== event.pointerId) return;
    yaw = Math.max(-0.35, Math.min(0.35, drag.yaw - (event.clientX - drag.x) * 0.003));
    pitch = Math.max(-0.50, Math.min(0.75, drag.pitch + (event.clientY - drag.y) * 0.005));
    onResize();
  }

  function onPointerUp() {
    drag = undefined;
  }

  function onLost(event) {
    event.preventDefault();
    lost = true;
    canvas.classList.add('scene-unavailable');
  }

  function onRestored() {
    lost = false;
    setup();
    canvas.classList.remove('scene-unavailable');
    refreshCables();
    onResize();
  }

  try {
    setup();
  } catch (error) {
    console.warn('NetWorkYa scene could not initialize', error);
  }
  canvas.classList.toggle('scene-unavailable', !art && !fallback);
  refreshCables();
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
  observer?.observe(canvas);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  reducedMotion?.addEventListener('change', schedule);
  onResize();

  return {
    get available() { return !lost && Boolean(art || fallback); },
    update(next) {
      state = next || {cables: []};
      state = {...state, selected: state.selected ?? state.selectedPort};
      refreshCables();
      schedule();
    },
    setView(next) {
      mode = next;
      yaw = 0;
      pitch = 0;
      onResize();
    },
    getPortPositions() {
      if (!matrix) refreshProjection();
      const positions = {};
      for (const [id, [x, y, z]] of Object.entries(PORTS)) {
        const clipX = x * matrix[0] + y * matrix[4] + z * matrix[8] + matrix[12];
        const clipY = x * matrix[1] + y * matrix[5] + z * matrix[9] + matrix[13];
        const w = x * matrix[3] + y * matrix[7] + z * matrix[11] + matrix[15];
        const px = (clipX / w + 1) / 2;
        const py = (1 - clipY / w) / 2;
        positions[id] = {x: px * canvas.clientWidth, y: py * canvas.clientHeight,
          visible: w > 0 && px > 0.04 && py > 0.04 && px < 0.96 && py < 0.96};
      }
      return positions;
    },
    destroy() {
      started = false;
      if (frame != null) cancelAnimationFrame(frame);
      observer?.disconnect();
      reducedMotion?.removeEventListener('change', schedule);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('lostpointercapture', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (!gl || !art || lost) return;
      for (const buffer of [art.solid, art.cables, art.packets]) gl.deleteBuffer(buffer);
      gl.deleteProgram(art.program);
    }
  };
}
