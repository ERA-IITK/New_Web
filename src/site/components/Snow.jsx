import { useEffect, useRef } from 'react';

// Snow over the whole page, on one canvas: small clumps far away, a few ice crystals, and some large
// out-of-focus flakes close to the viewer. It never catches clicks, stops while the tab is hidden,
// and is not drawn for people who asked their device for less motion.

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const sprite = (size, paint) => {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.translate(size / 2, size / 2);
  paint(ctx, size / 2);
  return c;
};

const blob = (ctx, x, y, r, alpha) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${alpha})`);
  g.addColorStop(0.4, `rgba(244,248,255,${alpha * 0.75})`);
  g.addColorStop(0.75, `rgba(176,198,236,${alpha * 0.2})`); // a hint of shade, so white shows on light sections
  g.addColorStop(1, 'rgba(176,198,236,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
};

// Real flakes are lumpy clusters, not circles.
const clump = () => sprite(20, (ctx, R) => {
  blob(ctx, 0, 0, R * 0.7, 0.9);
  for (let i = 0; i < 4; i += 1) {
    const a = rand(0, 6.3);
    blob(ctx, Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.35, R * rand(0.3, 0.6), 0.7);
  }
});
const blurred = () => sprite(96, (ctx, R) => {
  blob(ctx, 0, 0, R * 0.95, 0.55);
  blob(ctx, R * 0.15, -R * 0.1, R * 0.7, 0.35);
});

// Six equal arms. Each branch is [distance along the arm, length], growing at 60 degrees as ice does.
// Drawn at the exact size it is shown at: shrinking a big drawing would break the thin lines into dots.
const crystal = (r, scale, [branches, plate]) => sprite(Math.ceil(r * 2 * scale), (ctx, R) => {
  const L = R * 0.84;
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(58,96,180,0.8)'; // keeps the white lines readable on light sections
  ctx.shadowBlur = 2.5 * scale;
  for (let arm = 0; arm < 6; arm += 1) {
    ctx.lineWidth = Math.max(1.3 * scale, R * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -L);
    ctx.stroke();
    ctx.lineWidth = Math.max(scale, R * 0.07);
    ctx.beginPath();
    for (const [at, len] of branches) {
      for (const side of [-1, 1]) {
        ctx.moveTo(0, -L * at);
        ctx.lineTo(side * L * len * 0.866, -L * (at + len * 0.5));
      }
    }
    if (plate) {
      ctx.moveTo(0, -L * plate);
      ctx.lineTo(L * plate * 0.866, -L * plate * 0.5);
    }
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
});
const shapes = [
  [[[0.36, 0.34], [0.66, 0.24]], 0],
  [[[0.55, 0.36]], 0.3],
  [[[0.3, 0.24], [0.52, 0.3], [0.76, 0.18]], 0],
];

const Snow = () => {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const clumps = Array.from({ length: 6 }, clump);
    const soft = [blurred()];
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const crystals = [9, 12, 16].flatMap((r) => shapes.map((s) => ({ r, img: crystal(r, scale, s) })));

    let w = 0;
    let h = 0;
    let flakes = [];
    // r: radius in px, v: fall speed, a: opacity, drift: how strongly the wind moves it
    const kinds = {
      far: () => ({ img: pick(clumps), r: rand(1.3, 2.6), v: rand(16, 30), a: rand(0.45, 0.75), drift: 0.5 }),
      mid: () => ({ img: pick(clumps), r: rand(2.8, 4.8), v: rand(32, 52), a: rand(0.7, 0.95), drift: 0.9 }),
      crystal: () => ({ ...pick(crystals), v: rand(20, 34), a: rand(0.75, 0.95), drift: 0.8, tumble: rand(0.4, 0.9) }),
      near: () => ({ img: soft[0], r: rand(12, 24), v: rand(70, 105), a: rand(0.18, 0.34), drift: 1.7 }),
    };
    const add = (kind, n) => {
      for (let i = 0; i < n; i += 1) {
        flakes.push({ ...kinds[kind](), x: rand(0, w), y: rand(0, h), t: rand(0, 100), sway: rand(0.5, 1.1), turn: rand(0, 6.3), spin: rand(-0.5, 0.5) });
      }
    };
    const resize = () => {
      const wide = window.innerWidth !== w;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * scale;
      canvas.height = h * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      if (!wide) return; // a phone's address bar changes only the height: keep the same snow
      const many = Math.min(1, Math.max(0.35, (w * h) / 1300000));
      flakes = [];
      add('far', Math.round(80 * many));
      add('mid', Math.round(34 * many));
      add('crystal', Math.round(11 * many));
      add('near', Math.round(6 * many));
    };

    let frame;
    let last;
    let clock = rand(0, 60);
    const draw = (now) => {
      const dt = Math.min((now - (last ?? now)) / 1000, 0.05);
      last = now;
      clock += dt;
      const wind = 9 * Math.sin(clock * 0.21) + 6 * Math.sin(clock * 0.53 + 2); // slow gusts, both ways
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.t += dt;
        f.turn += f.spin * dt;
        f.x += (wind * f.drift + 9 * Math.sin(f.t * f.sway) + 5 * Math.sin(f.t * f.sway * 2.3)) * dt;
        f.y += f.v * (1 + 0.18 * Math.sin(f.t * 1.3)) * dt;
        const edge = f.r + 4;
        if (f.y > h + edge) { f.y = -edge; f.x = rand(0, w); }
        if (f.x > w + edge) f.x = -edge;
        else if (f.x < -edge) f.x = w + edge;
        ctx.globalAlpha = f.a;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.turn);
        if (f.tumble) ctx.scale(1, 0.8 + 0.2 * Math.cos(f.t * f.tumble)); // tips towards you as it falls
        ctx.drawImage(f.img, -f.r, -f.r, f.r * 2, f.r * 2);
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      last = undefined;
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };

    resize();
    run();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);

  return <canvas ref={ref} aria-hidden data-snow className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
};

// Settled snow along the bottom of the hero: an uneven drift, lit from above, that ends in the colour
// of the section below it.
export const SnowBank = () => (
  <svg viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-px h-7 w-full sm:h-10">
    <defs>
      <linearGradient id="snowbank" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.45" stopColor="#eef4fd" />
        <stop offset="1" stopColor="#e1e9f6" />
      </linearGradient>
    </defs>
    <path fill="url(#snowbank)" d="M0 12 C40 14 70 25 128 30 C190 35 236 33 300 37 C390 42 450 45 540 43 C640 41 700 45 790 44 C880 43 930 36 1010 34 C1070 32 1100 35 1160 29 C1230 22 1290 19 1340 10 C1375 4 1410 5 1440 3 V60 H0 Z" />
  </svg>
);

export default Snow;
