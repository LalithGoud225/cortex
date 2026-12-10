"use client";

import { useEffect, useRef } from "react";

/** Lightweight animated "brain" for the landing page: projected 3D points on a 2D canvas. */
export default function HeroBrain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const colors = ["#ff9f43", "#7c9cff", "#2ee6a6", "#ff5fa2", "#ffd84d"];
    const anchors = [
      [-0.45, 0.3, 0.6], [0.45, 0.35, 0.55], [-0.5, 0.45, -0.2], [0.5, 0.4, -0.25], [0, -0.45, -0.55],
    ];
    type P = { x: number; y: number; z: number; c: number; r: number; neuron: boolean; ph: number };
    const pts: P[] = [];
    for (let i = 0; i < 1400; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      let x = s * Math.cos(t), y = u, z = s * Math.sin(t);
      if (y < -0.6 && z > -0.3) continue;
      const fold = 1 + 0.04 * Math.sin(9 * x + 4 * z) * Math.sin(7 * y);
      x *= 0.82 * fold; y *= 0.66 * fold; z *= fold;
      if (Math.abs(x) < 0.04) x += Math.sign(x || 1) * 0.04;
      pts.push({ x, y, z, c: -1, r: 0.8, neuron: false, ph: Math.random() * 6 });
    }
    const neurons: P[] = [];
    anchors.forEach((a, ci) => {
      for (let i = 0; i < 22; i++) {
        const g = () => (Math.random() - 0.5) * 0.42;
        neurons.push({ x: a[0] * 0.8 + g(), y: a[1] * 0.75 + g(), z: a[2] * 0.85 + g(), c: ci, r: 1.6 + Math.random() * 2.2, neuron: true, ph: Math.random() * 6 });
      }
    });
    const links: Array<[number, number]> = [];
    neurons.forEach((n, i) => {
      const near = neurons
        .map((m, j) => ({ j, d: (m.x - n.x) ** 2 + (m.y - n.y) ** 2 + (m.z - n.z) ** 2 }))
        .filter((o) => o.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      near.forEach((o) => i < o.j && links.push([i, o.j]));
      if (Math.random() < 0.06) links.push([i, Math.floor(Math.random() * neurons.length)]);
    });
    let raf = 0;
    let angle = 0.6;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      angle += 0.0025;
      const scale = Math.min(w, h) * 0.42;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const tilt = 0.25;
      const proj = (p: P) => {
        const x = p.x * cos - p.z * sin;
        let z = p.x * sin + p.z * cos;
        const y = p.y * Math.cos(tilt) - z * Math.sin(tilt);
        z = p.y * Math.sin(tilt) + z * Math.cos(tilt);
        const f = 3 / (3 + z);
        return { sx: w / 2 + x * scale * f, sy: h / 2 - y * scale * f, f, z };
      };
      const t = performance.now() / 1000;
      ctx.globalCompositeOperation = "lighter";
      for (const p of pts) {
        const q = proj(p);
        ctx.fillStyle = `rgba(124,156,255,${0.12 + 0.18 * (1 - (q.z + 1) / 2)})`;
        ctx.fillRect(q.sx, q.sy, 1.2 * q.f, 1.2 * q.f);
      }
      const pn = neurons.map(proj);
      ctx.lineWidth = 0.6;
      links.forEach(([a, b], i) => {
        const A = pn[a], B = pn[b];
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.5 + i);
        ctx.strokeStyle = `rgba(160,180,255,${0.08 + 0.18 * pulse})`;
        ctx.beginPath(); ctx.moveTo(A.sx, A.sy); ctx.lineTo(B.sx, B.sy); ctx.stroke();
        const k = (t * 0.4 + i * 0.137) % 1;
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillRect(A.sx + (B.sx - A.sx) * k, A.sy + (B.sy - A.sy) * k, 1.4, 1.4);
      });
      neurons.forEach((n, i) => {
        const q = pn[i];
        const r = n.r * q.f * (1 + 0.15 * Math.sin(t * 2 + n.ph));
        const g = ctx.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, r * 6);
        g.addColorStop(0, colors[n.c]);
        g.addColorStop(0.25, colors[n.c] + "88");
        g.addColorStop(1, colors[n.c] + "00");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(q.sx, q.sy, r * 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(q.sx, q.sy, r * 0.5, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalCompositeOperation = "source-over";
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="h-full w-full" aria-hidden />;
}
