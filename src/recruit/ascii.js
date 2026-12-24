// Live ASCII pictures. A scene says how much ink sits at a point; the renderer samples
// each character cell at 2x3 points and picks the glyph whose own ink is closest in shape.
import shapes from './art/shapes.json';

const { chars, vec } = shapes;
const cache = new Map();

function glyph(s) {
  let key = 0;
  for (let i = 0; i < 6; i++) key = key * 6 + Math.round(s[i] * 5);
  let ch = cache.get(key);
  if (ch === undefined) {
    let best = Infinity;
    for (let g = 0; g < vec.length; g++) {
      let d = 0;
      for (let i = 0; i < 6; i++) d += (vec[g][i] - s[i]) ** 2;
      if (d < best) { best = d; ch = chars[g]; }
    }
    cache.set(key, ch);
  }
  return ch;
}

/** ink(x, y) -> 0..1. Units are character widths; a row is 2 units tall. (0,0) is the centre. */
function render(cols, rows, ink, stamps = []) {
  const s = [0, 0, 0, 0, 0, 0];
  const out = [];
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let c = 0; c < cols; c++) {
      for (let i = 0; i < 6; i++) {
        s[i] = ink(c + 0.25 + (i % 2) * 0.5 - cols / 2, (r + (Math.floor(i / 2) + 0.5) / 3) * 2 - rows);
      }
      line.push(glyph(s));
    }
    out.push(line);
  }
  for (const [x, y, text] of stamps) {
    const r = Math.floor((y + rows) / 2), c = Math.round(x + cols / 2);
    for (let i = 0; i < text.length; i++) if (out[r]?.[c + i] !== undefined) out[r][c + i] = text[i];
  }
  return out.map((l) => l.join('')).join('\n');
}

const { sin, cos, hypot, abs, max, min, PI, atan2, sqrt } = Math;
const clamp = (v) => max(0, min(1, v));
const stroke = (d, w = 0.6) => clamp(1.2 - abs(d) / w); // ink of a line at distance d
const fill = (d) => clamp(0.5 - d); // ink of a shape, d < 0 inside

// ── football: 12 pentagons and 20 hexagons projected on a sphere ──
const phi = (1 + sqrt(5)) / 2;
const unit = (v) => { const l = hypot(...v); return v.map((a) => a / l); };
const cyc = (a, b, c) => [[a, b, c], [b, c, a], [c, a, b]];
const pents = [], hexes = [];
for (const i of [1, -1]) for (const j of [1, -1]) {
  pents.push(...cyc(0, i, j * phi));
  hexes.push(...cyc(0, i / phi, j * phi));
  for (const k of [1, -1]) hexes.push([i, j, k]);
}
const faces = [...pents.map((v) => [...unit(v).map((a) => a / 0.9393), 1]), ...hexes.map((v) => [...unit(v).map((a) => a / 0.9149), 0])];

function ballInk(R, ax, ay) {
  const [ca, sa, cb, sb] = [cos(ax), sin(ax), cos(ay), sin(ay)];
  const turned = faces.map(([x, y, z, p]) => {
    const y1 = y * ca - z * sa, z1 = y * sa + z * ca;
    return [x * cb + z1 * sb, y1, z1 * cb - x * sb, p];
  });
  return (x, y) => {
    const d = hypot(x, y);
    if (d > R) return stroke(d - R, 0.7);
    const nx = x / R, ny = y / R, nz = sqrt(max(0, 1 - nx * nx - ny * ny));
    let a = -9, b = -9, pent = 0;
    for (const f of turned) {
      const v = f[0] * nx + f[1] * ny + f[2] * nz;
      if (v > a) { b = a; a = v; pent = f[3]; } else if (v > b) b = v;
    }
    const shade = clamp(0.1 + 0.45 * (nx * 0.55 + ny * 0.6 - nz * 0.45 + 0.35)); // light from top left
    const seam = clamp(1.1 - ((a - b) * R) / 0.85);
    return max(pent ? 0.82 + shade * 0.18 : shade * 0.55, seam * 0.8, stroke(d - R, 0.7));
  };
}

// ── scenes: (time in seconds, cols, rows) -> string ──

export const ball = (t, cols, rows) => render(cols, rows, ballInk(min(cols / 2, rows) - 1, 0.45 + sin(t * 0.3) * 0.25, t * 0.55));

export function gear(t, cols, rows) {
  const one = (cx, cy, R, teeth, a) => (x, y) => {
    x -= cx; y -= cy;
    const d = hypot(x, y), th = atan2(y, x) + a;
    const rim = R + 1.5 * clamp(cos(th * teeth) * 2.4 + 0.5) - 0.75;
    const spoke = abs(sin(th * 2.5)) * d < 1 ? 1 : 0;
    if (d > R * 0.72) return fill(d - rim);
    return max(fill(d - R * 0.3) * (d < R * 0.12 ? 0 : 1), spoke, stroke(d - R * 0.72, 0.5));
  };
  const R = rows * 0.72, r = R * 0.6, a = t * 0.5;
  const big = one(-r - 0.4, rows * 0.08, R, 15, a);
  const small = one(R + 0.6, -rows * 0.18, r, 9, (-a * 15) / 9 + 0.32);
  return render(cols, rows, (x, y) => max(big(x, y), small(x, y)));
}

const rand = (i, k) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

export function field(t, cols, rows) {
  const W = cols / 2 - 1.5, H = rows - 1.5;
  const lines = (x, y) => {
    const ax = abs(x), ay = abs(y);
    if (ax > W + 1 || ay > H + 1) return 0;
    return 0.75 * max(
      ay < H ? stroke(ax - W, 0.5) : 0, ax < W ? stroke(ay - H, 0.7) : 0, stroke(x, 0.45),
      stroke(hypot(x, y) - H * 0.42, 0.6),
      ay < H * 0.55 && ax > W * 0.76 ? stroke(ax - W * 0.76, 0.5) : 0,
      ax > W * 0.76 ? stroke(ay - H * 0.55, 0.7) : 0);
  };
  // a particle filter settling on the robot, then being kidnapped and starting over
  const k = t % 7, spread = max(0.03, 1 - k / 3.2) ** 1.5, run = Math.floor(t / 7);
  const px = sin(t * 0.35) * W * 0.55, py = cos(t * 0.5) * H * 0.5;
  const dots = [];
  for (let i = 0; i < 70; i++) {
    const x = px + (rand(i, run) - 0.5) * 2 * W * spread * 1.4, y = py + (rand(i, run + 9) - 0.5) * 2 * H * spread * 1.4;
    if (abs(x) < W - 1 && abs(y) < H - 1) dots.push([x, y, spread > 0.3 ? '.' : '+']);
  }
  return render(cols, rows, lines, [...dots, [px - 1, py, '[@]']]);
}

export function path(t, cols, rows) {
  const foes = [0, 1, 2, 3, 4].map((i) => [
    (i - 2) * cols * 0.16, sin(t * (0.45 + i * 0.09) + i * 2.1) * rows * 0.55, 3.6]);
  const free = (c, r) => foes.every(([x, y, R]) => hypot(c + 0.5 - cols / 2 - x, r * 2 + 1 - rows - y) > R + 1.6);
  // a real breadth-first search over the character grid, every frame
  const start = Math.floor(rows / 2) * cols + 3, goal = Math.floor(rows / 2) * cols + cols - 5;
  const from = new Int32Array(cols * rows).fill(-1), queue = [start];
  from[start] = start;
  for (let q = 0; q < queue.length && from[goal] < 0; q++) {
    const c = queue[q] % cols, r = (queue[q] - c) / cols;
    for (const [dc, dr] of [[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1]]) {
      const c2 = c + dc, r2 = r + dr, n = r2 * cols + c2;
      if (c2 < 1 || c2 >= cols - 1 || r2 < 0 || r2 >= rows || from[n] >= 0 || !free(c2, r2)) continue;
      from[n] = queue[q]; queue.push(n);
    }
  }
  const steps = [];
  if (from[goal] >= 0) for (let n = goal; n !== start; n = from[n]) steps.push(n);
  const at = (n) => [(n % cols) - cols / 2, Math.floor(n / cols) * 2 - rows];
  const go = Math.floor(t * 9) % 3;
  return render(cols, rows, (x, y) => max(...foes.map(([a, b, R]) => { const d = hypot(x - a, y - b); return max(fill(d - R) * 0.55, stroke(d - R, 0.7)); })),
    [...steps.map((n, i) => [...at(n), (i + go) % 3 ? '-' : '>']), [2 - cols / 2, at(start)[1], '[@]'], [cols / 2 - 6, at(goal)[1], '(o)']]);
}

export function track(t, cols, rows) {
  const R = rows * 0.36, W = cols / 2 - R - 5, H = rows - R - 1.6;
  const x = sin(t * 0.7) * W, y = H - abs(cos(t * 1.5)) * H * 1.7;
  const bx = sin((t - 0.09) * 0.7) * W, by = H - abs(cos((t - 0.09) * 1.5)) * H * 1.7;
  const ink = ballInk(R, 0.4, t * 1.1), B = R + 2;
  const box = (px, py) => {
    const ax = abs(px - bx), ay = abs(py - by);
    if (max(ax, ay) > B + 0.8 || (ax < B * 0.55 && ay > B - 1) || (ay < B * 0.55 && ax > B - 1)) return 0;
    return max(ax <= B ? stroke(ay - B, 0.6) : 0, ay <= B ? stroke(ax - B, 0.5) : 0);
  };
  const sure = (0.95 + 0.04 * sin(t * 2)).toFixed(2);
  return render(cols, rows, (px, py) => max(hypot(px - x, py - y) < R + 1 ? ink(px - x, py - y) : 0, box(px, py)),
    [[min(bx + B + 1, cols / 2 - 9), by - B + 1, `ball ${sure}`]]);
}

// a beetle: tripod gait, so three legs push while three swing
export function bug(t, cols, rows) {
  const s = rows / 16, cx = ((t * 7 + cols / 2 + 6) % (cols + 44)) - cols / 2 - 22, cy = sin(t * 0.9) * 2 * s;
  const seg = (px, py, ax, ay, bx, by) => {
    const k = clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    return hypot(px - ax - k * (bx - ax), py - ay - k * (by - ay));
  };
  const legs = [];
  for (const side of [1, -1]) for (const i of [0, 1, 2]) {
    const swing = sin(t * 9 + (i % 2 ? PI : 0) + (side > 0 ? 0 : PI)) * 1.8;
    const hx = (i - 1) * 5 * s, kx = hx + (i - 1) * 2.4 * s + swing * 0.5;
    legs.push([hx, side * 4.5 * s, kx, side * 9 * s], [kx, side * 9 * s, kx + (i - 1) * 2.2 * s + swing, side * 13 * s]);
  }
  const feel = sin(t * 5);
  legs.push([13 * s, 1.5 * s, 18 * s, (5 + feel) * s], [13 * s, -1.5 * s, 18 * s, (-5 + feel) * s]);
  return render(cols, rows, (x, y) => {
    x -= cx; y -= cy;
    if (abs(x) > 24 * s || abs(y) > 15 * s) return 0;
    const shell = (hypot(x / 10.5, y / 6.6) - s) * 7, head = hypot(x - 11.5 * s, y) - 3.2 * s;
    if (shell < 0) {
      const spots = min(hypot(x + 3 * s, abs(y) - 3 * s), hypot(x - 3.5 * s, abs(y) - 3.2 * s)) - 1.3 * s;
      return max(stroke(y, 0.5), stroke(shell, 0.9), spots < 0 ? 1 : 0.42);
    }
    return max(fill(head), ...legs.map((l) => stroke(seg(x, y, ...l), 0.55)));
  });
}

export const scenes = { gear, field, path, track, ball, bug };
