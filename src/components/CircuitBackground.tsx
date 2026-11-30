import { useEffect, useRef } from 'react';

interface Point {
  x: number;
  y: number;
}

interface PcbTrace {
  points: Point[];
  cumulativeLengths: number[];
  totalLength: number;
  midX: number;
  midY: number;
  accent: 'cyan' | 'amber';
}

interface PcbNode {
  x: number;
  y: number;
  radius: number;
  accent: 'cyan' | 'amber';
  isVia: boolean;
}

interface CurrentDot {
  traceIndex: number;
  progress: number;
  speed: number;
  direction: 1 | -1;
}

const PROXIMITY_RADIUS = 165;
const PROXIMITY_RADIUS_SQ = PROXIMITY_RADIUS * PROXIMITY_RADIUS;

/**
 * Simple deterministic PRNG (Mulberry32) so the PCB layout is cleanly balanced.
 */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a lightweight PCB trace network with orthogonal + 45-degree chamfer bends
 * and circular junction pad nodes across the viewport.
 */
function buildPcbNetwork(width: number, height: number): {
  traces: PcbTrace[];
  nodes: PcbNode[];
  dots: CurrentDot[];
} {
  const rng = createRng(19850713);
  const grid = width < 640 ? 64 : 76;
  const cols = Math.max(5, Math.ceil(width / grid));
  const rows = Math.max(6, Math.ceil(height / grid));

  // Keep trace count balanced and light on CPU
  const targetTraceCount = Math.min(
    36,
    Math.max(16, Math.floor((cols * rows) / 7))
  );

  const traces: PcbTrace[] = [];
  const nodeMap = new Map<string, PcbNode>();

  const registerNode = (
    x: number,
    y: number,
    accent: 'cyan' | 'amber',
    isVia: boolean
  ) => {
    const key = `${Math.round(x)}:${Math.round(y)}`;
    if (!nodeMap.has(key)) {
      nodeMap.set(key, {
        x,
        y,
        radius: isVia ? 3.2 : 2.1,
        accent,
        isVia,
      });
    }
  };

  for (let i = 0; i < targetTraceCount; i++) {
    const startCol = Math.floor(rng() * (cols + 1));
    const startRow = Math.floor(rng() * (rows + 1));
    let cx = startCol * grid;
    let cy = startRow * grid;

    const points: Point[] = [{ x: cx, y: cy }];
    const accent: 'cyan' | 'amber' = rng() < 0.2 ? 'amber' : 'cyan';

    // Orthogonal run -> 45-degree chamfer bend -> orthogonal run (2 to 4 legs)
    const horizontalFirst = rng() < 0.5;
    const dirX = rng() < 0.5 ? 1 : -1;
    const dirY = rng() < 0.5 ? 1 : -1;
    const run1 = (1 + Math.floor(rng() * 3)) * grid;
    const diag = grid * (rng() < 0.65 ? 1 : 0.5);
    const run2 = (1 + Math.floor(rng() * 3)) * grid;

    if (horizontalFirst) {
      cx += dirX * run1;
      points.push({ x: cx, y: cy });

      cx += dirX * diag;
      cy += dirY * diag;
      points.push({ x: cx, y: cy });

      cx += dirX * run2;
      points.push({ x: cx, y: cy });

      if (rng() < 0.4) {
        cy += dirY * grid;
        points.push({ x: cx, y: cy });
      }
    } else {
      cy += dirY * run1;
      points.push({ x: cx, y: cy });

      cx += dirX * diag;
      cy += dirY * diag;
      points.push({ x: cx, y: cy });

      cy += dirY * run2;
      points.push({ x: cx, y: cy });

      if (rng() < 0.4) {
        cx += dirX * grid;
        points.push({ x: cx, y: cy });
      }
    }

    // Precompute segment lengths for fast O(1)-ish dot interpolation
    const cumulativeLengths: number[] = [0];
    let totalLength = 0;
    let sumX = points[0].x;
    let sumY = points[0].y;

    for (let j = 1; j < points.length; j++) {
      const dx = points[j].x - points[j - 1].x;
      const dy = points[j].y - points[j - 1].y;
      totalLength += Math.hypot(dx, dy);
      cumulativeLengths.push(totalLength);
      sumX += points[j].x;
      sumY += points[j].y;
    }

    if (totalLength < 40) continue;

    traces.push({
      points,
      cumulativeLengths,
      totalLength,
      midX: sumX / points.length,
      midY: sumY / points.length,
      accent,
    });

    // Endpoint pads (vias) + occasional bend junction nodes
    registerNode(points[0].x, points[0].y, accent, true);
    registerNode(
      points[points.length - 1].x,
      points[points.length - 1].y,
      accent,
      true
    );
    if (points.length >= 3 && rng() < 0.55) {
      registerNode(points[1].x, points[1].y, accent, false);
    }
  }

  // Create a lightweight pool of tiny traveling current dots
  const dotCount = Math.min(9, Math.max(5, Math.floor(traces.length / 4)));
  const dots: CurrentDot[] = [];
  for (let i = 0; i < dotCount; i++) {
    const traceIndex = Math.floor((i * traces.length) / dotCount);
    dots.push({
      traceIndex,
      progress: rng(),
      speed: 0.032 + rng() * 0.036,
      direction: rng() < 0.5 ? 1 : -1,
    });
  }

  return {
    traces,
    nodes: Array.from(nodeMap.values()),
    dots,
  };
}

/**
 * Sample (x, y) at normalized progress [0..1] along a polyline trace.
 */
function samplePointOnTrace(trace: PcbTrace, progress: number): Point {
  const targetDist = Math.max(0, Math.min(1, progress)) * trace.totalLength;
  const lens = trace.cumulativeLengths;
  const pts = trace.points;

  for (let i = 1; i < lens.length; i++) {
    if (targetDist <= lens[i]) {
      const segLen = lens[i] - lens[i - 1] || 1;
      const t = (targetDist - lens[i - 1]) / segLen;
      return {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
      };
    }
  }

  return pts[pts.length - 1];
}

/**
 * Compute minimum squared distance from point (px, py) to polyline trace.
 */
function minDistSqToTrace(px: number, py: number, trace: PcbTrace): number {
  let minSq = Infinity;
  const pts = trace.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x;
    const ay = pts[i].y;
    const bx = pts[i + 1].x;
    const by = pts[i + 1].y;
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    let t = 0;
    if (abLenSq > 0) {
      t = ((px - ax) * abx + (py - ay) * aby) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const dx = px - (ax + abx * t);
    const dy = py - (ay + aby * t);
    const dSq = dx * dx + dy * dy;
    if (dSq < minSq) minSq = dSq;
  }
  return minSq;
}

export function CircuitBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let network = buildPcbNetwork(width, height);

    const pointer = {
      targetX: width * 0.5,
      targetY: height * 0.35,
      x: width * 0.5,
      y: height * 0.35,
      strength: 0,
      targetStrength: 0,
      lastActiveAt: 0,
    };

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      network = buildPcbNetwork(width, height);
      drawFrame(0);
    };

    const drawFrame = (dtSec: number) => {
      ctx.clearRect(0, 0, width, height);

      const now = performance.now();
      if (
        pointer.targetStrength > 0 &&
        now - pointer.lastActiveAt > 2400
      ) {
        pointer.targetStrength = 0;
      }

      // Smooth pointer interpolation
      const smooth = Math.min(1, dtSec * 8 || 1);
      pointer.x += (pointer.targetX - pointer.x) * smooth;
      pointer.y += (pointer.targetY - pointer.y) * smooth;
      pointer.strength += (pointer.targetStrength - pointer.strength) * Math.min(1, dtSec * 4 || 1);

      const hasActivePointer = pointer.strength > 0.015;

      // Soft radial proximity illumination aura around pointer
      if (hasActivePointer && !prefersReducedMotion) {
        const aura = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          PROXIMITY_RADIUS
        );
        aura.addColorStop(0, `rgba(0, 229, 255, ${(0.075 * pointer.strength).toFixed(3)})`);
        aura.addColorStop(0.55, `rgba(0, 229, 255, ${(0.028 * pointer.strength).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(0, 229, 255, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, PROXIMITY_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Draw PCB traces
      for (let i = 0; i < network.traces.length; i++) {
        const trace = network.traces[i];
        let proximity = 0;

        if (hasActivePointer && !prefersReducedMotion) {
          const distSq = minDistSqToTrace(pointer.x, pointer.y, trace);
          if (distSq < PROXIMITY_RADIUS_SQ) {
            const dist = Math.sqrt(distSq);
            proximity = (1 - dist / PROXIMITY_RADIUS) * pointer.strength;
          }
        }

        const isAmber = trace.accent === 'amber';
        const baseAlpha = isAmber ? 0.08 : 0.1;
        const alpha = baseAlpha + proximity * (isAmber ? 0.34 : 0.42);
        const rgb = isAmber ? '255, 179, 0' : '0, 229, 255';

        ctx.beginPath();
        ctx.moveTo(trace.points[0].x, trace.points[0].y);
        for (let j = 1; j < trace.points.length; j++) {
          ctx.lineTo(trace.points[j].x, trace.points[j].y);
        }

        // Soft outer glow layer only when illuminated nearby
        if (proximity > 0.08) {
          ctx.strokeStyle = `rgba(${rgb}, ${(proximity * 0.16).toFixed(3)})`;
          ctx.lineWidth = 4.2;
          ctx.stroke();
        }

        ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.05 + proximity * 0.55;
        ctx.stroke();
      }

      // Draw circular junction nodes / vias
      for (let i = 0; i < network.nodes.length; i++) {
        const node = network.nodes[i];
        let proximity = 0;

        if (hasActivePointer && !prefersReducedMotion) {
          const dx = pointer.x - node.x;
          const dy = pointer.y - node.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < PROXIMITY_RADIUS_SQ) {
            const dist = Math.sqrt(distSq);
            proximity = (1 - dist / PROXIMITY_RADIUS) * pointer.strength;
          }
        }

        const isAmber = node.accent === 'amber';
        const rgb = isAmber ? '255, 179, 0' : '0, 229, 255';
        const alpha = (isAmber ? 0.1 : 0.12) + proximity * 0.65;

        if (proximity > 0.1) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 4.5 * proximity, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(proximity * 0.22).toFixed(3)})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        if (node.isVia) {
          ctx.fillStyle = '#070B14';
          ctx.fill();
          ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      // Advance and draw tiny traveling current dots
      if (!prefersReducedMotion) {
        for (let i = 0; i < network.dots.length; i++) {
          const dot = network.dots[i];
          const trace = network.traces[dot.traceIndex];
          if (!trace) continue;

          dot.progress += dot.direction * dot.speed * dtSec;
          if (dot.progress > 1) {
            dot.progress = 0;
            dot.traceIndex = (dot.traceIndex + 3) % network.traces.length;
          } else if (dot.progress < 0) {
            dot.progress = 1;
            dot.traceIndex = (dot.traceIndex + 5) % network.traces.length;
          }

          const pt = samplePointOnTrace(trace, dot.progress);
          let boost = 0;
          if (hasActivePointer) {
            const dx = pointer.x - pt.x;
            const dy = pointer.y - pt.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < PROXIMITY_RADIUS_SQ) {
              boost = (1 - Math.sqrt(distSq) / PROXIMITY_RADIUS) * pointer.strength;
            }
          }

          const isAmber = trace.accent === 'amber';
          const rgb = isAmber ? '255, 179, 0' : '0, 229, 255';
          const dotAlpha = 0.26 + boost * 0.65;

          // Subtle halo
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.2 + boost * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(0.08 + boost * 0.22).toFixed(3)})`;
          ctx.fill();

          // Crisp electron core
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.55 + boost * 0.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${dotAlpha.toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    resizeCanvas();

    // Pointer / Touch / Scroll interaction handlers (passive for smooth scrolling)
    const onMouseMove = (event: MouseEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointer.targetStrength = 1;
      pointer.lastActiveAt = performance.now();
    };

    const onMouseLeave = () => {
      pointer.targetStrength = 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      pointer.targetX = touch.clientX;
      pointer.targetY = touch.clientY;
      pointer.targetStrength = 0.9;
      pointer.lastActiveAt = performance.now();
    };

    const onScroll = () => {
      // Gently glide illumination along viewport during scroll (great for mobile)
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      pointer.targetX = width * (0.2 + 0.6 * Math.sin(ratio * Math.PI * 2) * 0.5 + 0.3);
      pointer.targetY = height * (0.22 + ratio * 0.56);
      pointer.targetStrength = 0.72;
      pointer.lastActiveAt = performance.now();
    };

    let resizeTimer: number | undefined;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resizeCanvas, 150);
    };

    let rafId: number | null = null;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (prefersReducedMotion || document.hidden) {
        rafId = null;
        return;
      }
      const dtMs = now - lastTime;
      // Cap rendering around ~40fps to keep CPU usage minimal
      if (dtMs >= 24) {
        const dtSec = Math.min(0.08, dtMs / 1000);
        lastTime = now;
        drawFrame(dtSec);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion || document.hidden || rafId !== null) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    };

    const onMotionPrefChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        drawFrame(0);
      } else {
        startLoop();
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('touchstart', onTouchMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery.addEventListener?.('change', onMotionPrefChange);

    if (!prefersReducedMotion) {
      startLoop();
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.clearTimeout(resizeTimer);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('touchstart', onTouchMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery.removeEventListener?.('change', onMotionPrefChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070B14]"
    >
      {/* Subtle blueprint micro-grid */}
      <div className="blueprint-grid absolute inset-0 opacity-75" />

      {/* Subtle ambient power-grid luminance fields */}
      <div
        className="absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full opacity-[0.08] blur-[120px]"
        style={{
          background: 'radial-gradient(circle, #00E5FF 0%, transparent 70%)',
        }}
      />
      <div
        className="absolute top-[52%] -left-48 h-[460px] w-[460px] rounded-full opacity-[0.055] blur-[120px]"
        style={{
          background: 'radial-gradient(circle, #FFB300 0%, transparent 70%)',
        }}
      />

      {/* Interactive PCB Circuit Canvas Layer */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
