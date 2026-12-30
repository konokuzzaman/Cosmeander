import { NEAR } from '../data/galaxies';
/** A map of the galaxies around us that can be turned by hand, and a line-up of their sizes. */
const H = (tag: string, cls: string, text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};
const SIZES: [string, number, string, string?][] = [
  ['Small Magellanic Cloud', 19000, '#a9c8ff', 'smc'],
  ['Large Magellanic Cloud', 32000, '#a9c8ff', 'lmc'],
  ['Triangulum', 60000, '#9fc4ff', 'triangulum'],
  ['Milky Way', 100000, '#ffd9a0', 'milkyway'],
  ['Andromeda', 152000, '#ffcf9a', 'andromeda'],
  ['Pinwheel', 170000, '#9fc4ff', 'm101'],
  ['M87, stars only', 240000, '#ffd2a0', 'm87'],
  ['IC 1101, bright part', 550000, '#ffd2a0', 'ic1101'],
];
export function galaxyPage(page: HTMLElement, go: (id: string) => void) {
  const cv = document.createElement('canvas'),
    g = cv.getContext('2d')!;
  cv.className = 'play';
  cv.tabIndex = 0;
  cv.setAttribute('aria-label', 'Map of the galaxies around the Milky Way');
  const card = H('div', 'gcard'),
    list = H('div', 'row'),
    line = document.createElement('canvas'),
    q = line.getContext('2d')!;
  line.className = 'play short';
  line.setAttribute('aria-label', 'Galaxies drawn at the same scale');
  page.append(
    H('h2', '', 'Our corner of the universe'),
    H(
      'p',
      '',
      'About 100 galaxies travel together in the Local Group. These are the best known, at their true places. Drag to turn the map, scroll to zoom, press one to meet it.',
    ),
    cv,
    list,
    card,
    H('h3', '', 'How wide are they?'),
    H('p', '', 'All at the same scale. Press one to fly there.'),
    line,
    H(
      'p',
      'soft',
      'Widths are rounded. A galaxy has no edge, it only fades, so different books give different numbers. On the map, small galaxies are drawn larger than they are so that you can find them.',
    ),
  );
  let yaw = 0.7,
    pitch = 0.42,
    zoom = 1,
    raf = 0,
    W = 0,
    h = 0,
    pick = NEAR[1],
    last = performance.now(),
    idle = 0;
  const pos = NEAR.map((n) => {
      const l = (n.l * Math.PI) / 180,
        b = (n.b * Math.PI) / 180,
        d = n.ly / 1e6;
      return [d * Math.cos(b) * Math.cos(l), d * Math.sin(b), d * Math.cos(b) * Math.sin(l)];
    }),
    at = NEAR.map(() => [0, 0, 0]);
  const far = (ly: number) =>
    ly === 0
      ? 'our home'
      : ly < 1e6
        ? `${ly.toLocaleString('en')} light-years away`
        : `${+(ly / 1e6).toFixed(2)} million light-years away`;
  const show = (n: (typeof NEAR)[number]) => {
    pick = n;
    card.replaceChildren(
      H('h3', '', n.name),
      H('p', 'soft', `${far(n.ly)} · ${n.w.toLocaleString('en')} light-years wide`),
      H('p', '', n.note),
    );
    if (n.id) {
      const b = H(
        'button',
        'primary',
        n.id === 'milkyway' ? 'See it from outside' : 'Fly there',
      ) as HTMLButtonElement;
      b.onclick = () => go(n.id!);
      card.append(b);
    }
    for (const c of list.children) c.setAttribute('aria-pressed', String(c.textContent === n.name));
  };
  for (const n of NEAR) {
    const b = H('button', '', n.name) as HTMLButtonElement;
    b.onclick = () => show(n);
    list.append(b);
  }
  const fit = (c: HTMLCanvasElement, x: CanvasRenderingContext2D) => {
    const r = c.getBoundingClientRect(),
      k = Math.min(devicePixelRatio, 2);
    if (c.width !== Math.round(r.width * k)) {
      c.width = Math.round(r.width * k);
      c.height = Math.round(r.height * k);
    }
    x.setTransform(k, 0, 0, k, 0, 0);
    return [r.width, r.height];
  };
  const swirl = (
    x: CanvasRenderingContext2D,
    X: number,
    Y: number,
    R: number,
    c: string,
    tilt: number,
    turn: number,
    a = 1,
  ) => {
    x.save();
    x.translate(X, Y);
    x.rotate(turn);
    x.scale(1, tilt);
    let s = x.createRadialGradient(0, 0, 0, 0, 0, R);
    s.addColorStop(0, '#fff6e4');
    s.addColorStop(0.12, c);
    s.addColorStop(0.45, `${c}55`);
    s.addColorStop(1, `${c}00`);
    x.globalAlpha = a;
    x.fillStyle = s;
    x.beginPath();
    x.arc(0, 0, R, 0, 7);
    x.fill();
    if (R > 12) {
      x.globalAlpha = 0.5 * a;
      x.fillStyle = '#cfe0ff';
      for (let i = 0; i < Math.min(420, R * 6); i++) {
        const f = ((i * 0.618) % 1) ** 0.8,
          t = f * 5.4 + (i % 2) * Math.PI + (((i * 0.377) % 1) - 0.5) * 0.7,
          r = R * (0.1 + 0.82 * f);
        x.fillRect(Math.cos(t) * r, Math.sin(t) * r, 1.3, 1.3);
      }
    }
    x.restore();
  };
  const stars = Array.from({ length: 160 }, () => [Math.random(), Math.random(), Math.random()]);
  const draw = () => {
    raf = requestAnimationFrame(draw);
    const now = performance.now(),
      dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now > idle) yaw += dt * 0.08;
    [W, h] = fit(cv, g);
    g.clearRect(0, 0, W, h);
    g.fillStyle = '#fff';
    for (const [a, b, c] of stars) {
      g.globalAlpha = 0.1 + c * 0.3;
      g.fillRect(a * W, b * h, 1, 1);
    }
    g.globalAlpha = 1;
    const S = Math.min(W, h * 1.7) * 0.145 * zoom,
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      focus = zoom > 2.4 ? 0 : 1,
      mid = [-0.55 * focus, -0.5 * focus, 1.0 * focus],
      P = (p: number[]) => {
        const x0 = p[0] - mid[0],
          y0 = p[1] - mid[1],
          z0 = p[2] - mid[2],
          x = x0 * cy + z0 * sy,
          z = -x0 * sy + z0 * cy,
          y = y0 * cp - z * sp,
          d = y0 * sp + z * cp,
          k = 7 / (7 + d);
        return [W / 2 + x * S * k, h / 2 - y * S * k, d];
      };
    g.lineWidth = 1;
    for (let r = 1; r <= 3; r++) {
      g.strokeStyle = 'rgba(255,235,215,.10)';
      g.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * 6.2832,
          [x, y] = P([r * Math.cos(a), 0, r * Math.sin(a)]);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      const [x, y] = P([r, 0, 0]);
      g.fillStyle = 'rgba(255,235,215,.45)';
      g.font = '12px sans-serif';
      g.fillText(`${r} million light-years`, x + 6, y - 4);
    }
    const names: [number, number, number][] = [],
      me = P(pos[NEAR.indexOf(pick)]);
    names.push([me[0], me[1], pick.name.length * 8 + 40]);
    NEAR.map((n, i) => ({ n, i, p: P(pos[i]) }))
      .sort((a, b) => b.p[2] - a.p[2])
      .forEach(({ n, i, p }) => {
        const base = P([pos[i][0], 0, pos[i][2]]);
        at[i] = p;
        g.strokeStyle = 'rgba(255,235,215,.16)';
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(base[0], base[1]);
        g.stroke();
        const R = Math.max(5, (n.w / 1e6) * S * (n.w > 50000 ? 1.7 : 1.2)),
          on = n === pick;
        swirl(g, p[0], p[1], R, n.c, n.w > 50000 ? 0.55 : 0.8, i * 1.3);
        if (on) {
          g.strokeStyle = '#f4a26a';
          g.beginPath();
          g.arc(p[0], p[1], R + 7, 0, 7);
          g.stroke();
        }
        const LX = p[0] + R + 9,
          LW = n.name.length * 8,
          busy = names.some((q) => Math.abs(q[1] - p[1]) < 17 && LX < q[0] + q[2] && q[0] < LX + LW);
        if (on || (!busy && (n.w > 15000 || zoom > 1.7))) {
          names.push([LX, p[1], LW]);
          g.fillStyle = on ? '#fff' : 'rgba(255,240,225,.8)';
          g.font = `${n.w > 50000 ? 14 : 12}px sans-serif`;
          g.fillText(n.name, p[0] + R + 9, p[1] + 4);
        }
      });
  };
  const down = new Map<number, [number, number]>();
  let moved = 0;
  cv.style.touchAction = 'none';
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved = 0;
  };
  cv.onpointermove = (e) => {
    const o = down.get(e.pointerId);
    if (!o) return;
    const dx = e.clientX - o[0],
      dy = e.clientY - o[1];
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (down.size === 1) {
      yaw -= dx * 0.006;
      pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * 0.006));
      idle = performance.now() + 5000;
    }
  };
  cv.onpointerup = cv.onpointercancel = (e) => {
    down.delete(e.pointerId);
    if (moved > 6) return;
    const r = cv.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    let b = 40,
      k = -1;
    at.forEach((p, i) => {
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < b) {
        b = d;
        k = i;
      }
    });
    if (k >= 0) show(NEAR[k]);
  };
  cv.onwheel = (e) => {
    e.preventDefault();
    zoom = Math.max(0.6, Math.min(26, zoom * Math.exp(-e.deltaY * 0.0012)));
  };
  const spots: [number, number, number, string][] = [];
  const sizes = () => {
    const [w, H1] = fit(line, q);
    q.clearRect(0, 0, w, H1);
    spots.length = 0;
    const sum = SIZES.reduce((s, x) => s + Math.max(x[1], 46000), 0),
      k = (w - 30) / sum;
    let x = 15;
    SIZES.forEach(([name, d, c, id], i) => {
      const slot = Math.max(d, 46000) * k,
        R = (d * k) / 2,
        X = x + slot / 2,
        Y = H1 * 0.44;
      swirl(
        q,
        X,
        Y,
        Math.max(R, 2) * 1.05,
        c,
        name.startsWith('M87') || name.startsWith('IC') ? 0.85 : 0.42,
        -0.25,
      );
      q.fillStyle = 'rgba(255,240,225,.85)';
      q.font = '12px sans-serif';
      q.textAlign = 'center';
      const ty = H1 - 66 + (i % 3) * 20;
      q.fillText(name, Math.min(Math.max(X, 60), w - 70), ty);
      q.strokeStyle = 'rgba(255,240,225,.18)';
      q.beginPath();
      q.moveTo(X, Y + R * 0.5 + 6);
      q.lineTo(X, ty - 14);
      q.stroke();
      spots.push([X, Y, Math.max(R, 18), id ?? '']);
      x += slot;
    });
    q.textAlign = 'left';
  };
  line.onclick = (e) => {
    const r = line.getBoundingClientRect(),
      x = e.clientX - r.left,
      hit = spots.find((s) => Math.abs(s[0] - x) < s[2]);
    if (hit?.[3]) go(hit[3]);
  };
  const ro = new ResizeObserver(sizes);
  ro.observe(line);
  show(NEAR[1]);
  draw();
  sizes();
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
