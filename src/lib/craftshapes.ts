import * as THREE from 'three';
import type { SatDef } from '../data/objects';

let kit: {
  foil: THREE.Material;
  dark: THREE.Material;
  cells: THREE.Material;
  white: THREE.Material;
  grey: THREE.Material;
  black: THREE.Material;
  mirror: THREE.Material;
  paint: THREE.Material;
} | null = null;
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Gold and silver foil, solar cells, white paint: the things satellites are made of. */
export function parts() {
  if (kit) return kit;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cells = canvas(256, 256, (g) => {
    g.fillStyle = '#c9ced6';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 8; j++) {
        const v = 14 + r() * 14;
        g.fillStyle = `rgb(${v * 0.7},${v * 1.1},${v * 3.1})`;
        g.fillRect(i * 64 + 1.5, j * 32 + 1.5, 61, 29);
        g.fillStyle = 'rgba(200,210,230,.28)';
        for (let k = 1; k < 4; k++) g.fillRect(i * 64 + k * 16, j * 32 + 1, 0.8, 30);
      }
  });
  const crease = canvas(
    256,
    256,
    (g) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const x = r() * 256,
          y = r() * 256,
          a = r() * 6.28,
          l = 10 + r() * 46,
          q = r() * 255;
        const d = g.createLinearGradient(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
        d.addColorStop(0, `rgba(${q},${q},${q},0)`);
        d.addColorStop(0.5, `rgba(${q},${q},${q},.5)`);
        d.addColorStop(1, `rgba(${255 - q},${255 - q},${255 - q},0)`);
        g.fillStyle = d;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.lineTo(x + Math.cos(a + 0.9) * l * 0.8, y + Math.sin(a + 0.9) * l * 0.8);
        g.fill();
      }
    },
    false,
  );
  const M = (o: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
  kit = {
    foil: M({ color: 0xd89a3a, roughness: 0.36, metalness: 0.55, bumpMap: crease, bumpScale: 3 }),
    dark: M({ color: 0x2b2d33, roughness: 0.6, metalness: 0.3, bumpMap: crease, bumpScale: 2 }),
    cells: M({ map: cells, roughness: 0.24, metalness: 0.35 }),
    white: M({ color: 0xe6e6e2, roughness: 0.55 }),
    grey: M({ color: 0x9a9da2, roughness: 0.42, metalness: 0.5 }),
    black: M({ color: 0x15161a, roughness: 0.35, metalness: 0.2 }),
    mirror: M({ color: 0xdfe5ec, roughness: 0.16, metalness: 0.75, bumpMap: crease, bumpScale: 1 }),
    paint: M({ color: 0xb8bcc0, roughness: 0.7, metalness: 0.1, bumpMap: crease, bumpScale: 0.6 }),
  };
  return kit;
}
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    q.position.set(x, y, z);
    return q;
  },
  rod = (r: number, l: number, m: THREE.Material, x = 0, y = 0, z = 0, r2 = r) => {
    const q = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, l, 28), m);
    q.position.set(x, y, z);
    return q;
  };
function wing(w: number, h: number, n: number) {
  const g = new THREE.Group(),
    k = parts(),
    geo = new THREE.BoxGeometry(w * 0.965, h, 0.012),
    uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((w / h) * 2)), uv.getY(i) * 2);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(geo, k.cells);
    p.position.x = (i + 0.5) * w;
    g.add(p);
  }
  g.add(box(w * n, 0.014, 0.02, k.grey, (w * n) / 2, 0, -0.012));
  return g;
}
function wings(g: THREE.Group, at: number, w: number, h: number, n: number, one = false) {
  const k = parts();
  for (const s of one ? [1] : [-1, 1]) {
    const q = wing(w, h, n);
    q.position.x = s * (at + 0.1);
    q.rotation.y = s < 0 ? Math.PI : 0;
    q.rotation.x = 0.22;
    g.add(q);
    const a = rod(0.012, 0.14, k.grey, s * (at + 0.05));
    a.rotation.z = Math.PI / 2;
    g.add(a);
  }
}
function dish(r: number, m = parts().white) {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    p.push(new THREE.Vector2(Math.max(0.001, f * r), f * f * r * 0.36));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry(p, 48), m));
  const k = parts();
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094,
      e = rod(0.006, r * 0.95, k.grey, Math.cos(a) * r * 0.36, r * 0.42, Math.sin(a) * r * 0.36);
    e.rotation.set(-Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75);
    g.add(e);
  }
  g.add(rod(r * 0.08, r * 0.12, k.grey, 0, r * 0.76));
  return g;
}
const kindOf = (d: SatDef) => {
  const n = d.name;
  if (/Ajisai|LAGEOS|LARES|Stella|LCS/.test(n)) return 'ball';
  if (/Zenit/.test(n)) return 'stage';
  if (/ACS3/.test(n)) return 'sail';
  if (/BlueWalker/.test(n)) return 'sheet';
  if (/Starlink|OneWeb|Qianfan/.test(n)) return 'flat';
  if (/Radarsat|TerraSAR|TanDEM|Sentinel-1|ALOS|ERS|Seasat|Envisat/.test(n)) return 'radar';
  if (/SMAP/.test(n)) return 'mesh';
  if (d.cat === 'Telescope' || /DAMPE|Hitomi/.test(n)) return 'tube';
  if (d.cat === 'Navigation') return 'nav';
  if (d.el.a > 40000) return d.cat === 'Weather' ? 'geo' : 'tv';
  return 'polar';
};
/** Builds a model that suits the kind of satellite. Not exact copies, but the right shape and materials. */
export function craftShape(d: SatDef): THREE.Group {
  const g = new THREE.Group(),
    k = parts(),
    t = kindOf(d);
  if (t === 'ball') {
    const n = /Ajisai/.test(d.name);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.72, 48, 32), n ? k.black : k.grey));
    const c = new THREE.CircleGeometry(n ? 0.075 : 0.036, n ? 4 : 18),
      m = n ? k.mirror : k.black,
      v = new THREE.Vector3();
    const N = n ? 260 : 300;
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 2,
        q = Math.sqrt(1 - y * y),
        a = i * 2.39996;
      v.set(Math.cos(a) * q, y, Math.sin(a) * q);
      const e = new THREE.Mesh(c, m);
      e.position.copy(v).multiplyScalar(0.727);
      e.lookAt(v.multiplyScalar(3));
      g.add(e);
    }
    if (/LCS/.test(d.name)) g.clear().add(new THREE.Mesh(new THREE.SphereGeometry(0.72, 64, 48), k.mirror));
  } else if (t === 'stage') {
    g.add(
      rod(0.36, 1.5, k.paint),
      rod(0.365, 0.06, k.dark, 0, 0.3),
      rod(0.365, 0.06, k.dark, 0, -0.45),
      rod(0.2, 0.3, k.black, 0, -0.95, 0, 0.09),
    );
    for (let i = 0; i < 4; i++)
      g.add(
        rod(
          0.055,
          0.2,
          k.grey,
          Math.cos(i * 1.57 + 0.78) * 0.28,
          -0.86,
          Math.sin(i * 1.57 + 0.78) * 0.28,
          0.025,
        ),
      );
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.33, 32, 12, 0, 6.2832, 0, 1.57), k.foil);
    top.position.y = 0.75;
    top.scale.y = 0.4;
    g.add(top);
    g.rotation.z = 1;
  } else if (t === 'sail') {
    const q = 1.05,
      geo = new THREE.BufferGeometry();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708 + 0.785,
        b = a + 1.5708;
      const tri = new THREE.Shape();
      tri.moveTo(0.05 * Math.cos((a + b) / 2), 0.05 * Math.sin((a + b) / 2));
      tri.lineTo(q * Math.cos(a), q * Math.sin(a));
      tri.quadraticCurveTo(
        q * 0.62 * Math.cos((a + b) / 2),
        q * 0.62 * Math.sin((a + b) / 2),
        q * Math.cos(b),
        q * Math.sin(b),
      );
      g.add(new THREE.Mesh(new THREE.ShapeGeometry(tri), k.mirror));
      const l = rod(0.006, q, k.black, Math.cos(a) * q * 0.5, Math.sin(a) * q * 0.5, -0.01);
      l.rotation.z = a - Math.PI / 2;
      g.add(l);
    }
    geo.dispose();
    g.add(box(0.1, 0.1, 0.16, k.grey, 0, 0, -0.08));
  } else if (t === 'sheet') {
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++)
        g.add(box(0.27, 0.27, 0.02, (i + j) % 2 ? k.cells : k.black, i * 0.28, j * 0.28));
    g.add(box(0.26, 0.26, 0.16, k.foil, 0, 0, 0.09));
  } else if (t === 'flat') {
    g.add(box(0.86, 0.42, 0.045, k.black), box(0.8, 0.36, 0.05, k.white, 0, 0, 0.004));
    for (let i = 0; i < 4; i++) {
      const c = rod(0.075, 0.03, k.grey, -0.29 + i * 0.19, 0, -0.035);
      c.rotation.x = Math.PI / 2;
      g.add(c);
    }
    const w = wing(0.26, 0.42, 6);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.2, 0.05);
    g.add(w);
  } else if (t === 'radar') {
    g.add(
      box(0.95, 0.24, 0.26, k.foil),
      box(1.7, 0.02, 0.36, k.white, 0, -0.22, 0),
      box(1.66, 0.012, 0.32, k.dark, 0, -0.236, 0),
    );
    for (let i = 0; i < 9; i++) g.add(box(0.008, 0.03, 0.36, k.grey, -0.76 + i * 0.19, -0.215, 0));
    const w = wing(0.3, 0.34, 4);
    w.position.set(0.1, 0.16, -0.1);
    w.rotation.set(0.5, -1.2, 0.25);
    g.add(w);
  } else if (t === 'mesh') {
    g.add(box(0.36, 0.42, 0.36, k.foil));
    wings(g, 0.18, 0.24, 0.34, 2);
    const q = dish(0.72, k.mirror);
    q.position.set(0, 0.62, 0.25);
    q.rotation.x = 0.6;
    g.add(q);
    g.add(rod(0.015, 0.5, k.grey, 0, 0.4));
  } else if (t === 'tube') {
    g.add(
      rod(0.25, 1.05, k.foil, 0, 0.12),
      rod(0.27, 0.05, k.dark, 0, 0.62),
      rod(0.215, 0.02, k.black, 0, 0.655),
      box(0.58, 0.34, 0.5, k.dark, 0, -0.42),
      rod(0.27, 0.04, k.grey, 0, 0.1),
    );
    const lid = rod(0.26, 0.02, k.mirror, 0, 0.78, -0.24);
    lid.rotation.x = 1.15;
    g.add(lid);
    wings(g, 0.29, 0.34, 0.52, 2);
    const a = dish(0.13);
    a.position.set(0.12, -0.62, 0.1);
    a.rotation.x = Math.PI;
    g.add(a);
  } else if (t === 'nav') {
    g.add(box(0.44, 0.5, 0.42, k.white), box(0.445, 0.4, 0.36, k.foil));
    wings(g, 0.22, 0.31, 0.36, 3);
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236,
        R = i % 3 ? 0.17 : 0.07;
      g.add(rod(0.022, 0.12, k.grey, Math.cos(a) * R, -0.31, Math.sin(a) * R, 0.012));
    }
    g.add(rod(0.21, 0.03, k.grey, 0, -0.262));
  } else if (t === 'tv') {
    g.add(box(0.42, 0.66, 0.44, k.foil), box(0.43, 0.3, 0.45, k.dark, 0, 0.14));
    wings(g, 0.21, 0.34, 0.42, 5);
    for (const s of [-1, 1])
      for (const h of [0.1, -0.24]) {
        const q = dish(h > 0 ? 0.27 : 0.19);
        q.position.set(0, h, s * 0.42);
        q.rotation.x = s * 1.05 + (s < 0 ? 0 : 0) + Math.PI * 0;
        q.rotation.x = s > 0 ? 2.3 : -2.3;
        g.add(q);
      }
    const f = dish(0.14);
    f.position.y = -0.4;
    f.rotation.x = Math.PI;
    g.add(f);
  } else if (t === 'geo') {
    g.add(
      box(0.44, 0.52, 0.5, k.foil),
      rod(0.11, 0.2, k.black, 0.08, -0.34, 0.08),
      rod(0.07, 0.16, k.grey, -0.12, -0.32, -0.1),
      box(0.18, 0.12, 0.16, k.white, 0.08, 0.3, 0),
    );
    wings(g, 0.22, 0.34, 0.5, 4, true);
    const b = rod(0.008, 1.1, k.grey, -0.76);
    b.rotation.z = Math.PI / 2;
    g.add(b, box(0.05, 0.05, 0.05, k.black, -1.3));
    const q = dish(0.15);
    q.position.set(-0.05, -0.36, -0.2);
    q.rotation.x = Math.PI;
    g.add(q);
  } else {
    g.add(
      box(0.44, 0.8, 0.4, k.foil),
      box(0.3, 0.2, 0.26, k.white, 0.02, -0.5, 0.03),
      rod(0.09, 0.14, k.black, -0.05, -0.66, 0.04),
      box(0.445, 0.2, 0.405, k.dark, 0, 0.2),
    );
    const w = wing(0.36, 0.56, 4);
    w.position.set(0.3, 0.1, 0);
    w.rotation.x = 0.3;
    g.add(w);
    const l = rod(0.012, 0.12, k.grey, 0.26, 0.1);
    l.rotation.z = Math.PI / 2;
    g.add(l);
    const q = dish(0.16);
    q.position.set(-0.14, -0.52, -0.16);
    q.rotation.x = Math.PI;
    g.add(q);
    const m = rod(0.007, 0.8, k.grey, -0.42, 0.3, -0.1);
    m.rotation.z = 1.2;
    g.add(m);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  const s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  const out = new THREE.Group();
  g.scale.setScalar(2 / Math.max(s.x, s.y, s.z, 1));
  out.add(g);
  return out;
}
/** Lost things: panels, bolts, a glove, foil, a broken antenna, half a rocket stage. Sizes in metres. */
export function wrecks(): { mesh: THREE.Object3D; size: number; text: string }[] {
  const k = parts(),
    out: { mesh: THREE.Object3D; size: number; text: string }[] = [],
    add = (mesh: THREE.Object3D, size: number, text: string) => {
      mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
      });
      out.push({ mesh, size, text });
    };
  {
    const g = new THREE.Group(),
      w = wing(0.6, 1.1, 2);
    g.add(w);
    const p = w.children[1] as THREE.Mesh;
    p.rotation.set(0.5, 0.35, 0.1);
    p.position.y += 0.1;
    for (let i = 0; i < 5; i++) {
      const s = box(0.12 + i * 0.03, 0.09, 0.012, k.cells, 1.35 + i * 0.12, -0.3 + i * 0.13, 0.05 * i);
      s.rotation.set(i, i * 2, i * 3);
      g.add(s);
    }
    add(g, 1.6, 'A torn solar panel');
  }
  {
    const g = new THREE.Group();
    g.add(rod(0.35, 1.2, k.paint), rod(0.355, 0.05, k.dark, 0, 0.4));
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.5, 24, 1, true, 0, 4.2), k.dark);
    s.position.y = -0.82;
    g.add(s);
    add(g, 4, 'An empty rocket stage');
  }
  {
    const g = new THREE.Group(),
      b = rod(0.05, 0.16, k.grey),
      h = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6), k.grey);
    h.position.y = 0.1;
    g.add(b, h);
    add(g, 0.35, 'A bolt');
  }
  {
    const geo = new THREE.PlaneGeometry(1, 1, 18, 18),
      p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      p.setZ(i, 0.16 * Math.sin(x * 7 + y * 3) + 0.12 * Math.sin(y * 9 - x * 4) + 0.08 * Math.sin(x * 17));
      p.setX(i, x * (0.8 + 0.2 * Math.sin(y * 5)));
    }
    geo.computeVertexNormals();
    add(new THREE.Mesh(geo, k.foil), 0.9, 'A sheet of gold foil');
  }
  {
    const g = new THREE.Group(),
      d = dish(0.5);
    g.add(d);
    d.children[1].rotation.x += 0.7;
    const r = rod(0.02, 0.9, k.grey, 0.2, -0.4);
    r.rotation.z = 0.5;
    g.add(r);
    add(g, 1.2, 'A broken antenna');
  }
  {
    const g = new THREE.Group();
    g.add(box(0.5, 0.36, 0.3, k.foil), box(0.18, 0.12, 0.31, k.black, 0.08, 0.02));
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.25, 0.1 - i * 0.05, 0),
            new THREE.Vector3(-0.45, 0.2 * Math.sin(i * 2), 0.1),
            new THREE.Vector3(-0.62, 0.1 - i * 0.12, 0.2 * Math.cos(i * 3)),
          ]),
          12,
          0.012,
          5,
        ),
        i % 2 ? k.white : k.dark,
      );
      g.add(c);
    }
    add(g, 0.8, 'Part of a dead satellite');
  }
  return out;
}
