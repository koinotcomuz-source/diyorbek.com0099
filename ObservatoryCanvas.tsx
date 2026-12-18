import React, { useEffect, useRef, useState } from "react";
import {
  CELESTIAL_BODIES,
  HR_REFERENCE_STARS,
  type CelestialBody,
  type Language,
  type SimulationMode,
} from "../data/astronomyData";
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface ObservatoryCanvasProps {
  mode: SimulationMode;
  language: Language;
  isPlaying: boolean;
  timeScale: number;
  showOrbits: boolean;
  showLabels: boolean;
  showGrid: boolean;
  selectedBodyId: string;
  onSelectBody: (id: string) => void;
  moonAngleDeg: number;
  onChangeMoonAngle: (deg: number) => void;
  stellarMassSolar: number;
  planetRadiusEarth: number;
  orbitalPeriodDays: number;
  canvasRefOut?: React.RefObject<HTMLCanvasElement | null>;
}

interface StarParticle {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

interface AsteroidParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
}

export const ObservatoryCanvas: React.FC<ObservatoryCanvasProps> = ({
  mode,
  language,
  isPlaying,
  timeScale,
  showOrbits,
  showLabels,
  showGrid,
  selectedBodyId,
  onSelectBody,
  moonAngleDeg,
  onChangeMoonAngle,
  stellarMassSolar,
  planetRadiusEarth,
  orbitalPeriodDays,
  canvasRefOut,
}) => {
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = canvasRefOut || internalCanvasRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [cursorCoords, setCursorCoords] = useState<{ x: string; y: string } | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });
  const simTimeRef = useRef(0);
  const moonAngleRef = useRef(moonAngleDeg);
  const fluxHistoryRef = useRef<number[]>([]);

  useEffect(() => {
    moonAngleRef.current = moonAngleDeg;
  }, [moonAngleDeg]);

  // Pre-generate deterministic starfield and asteroid belt once
  const starsRef = useRef<StarParticle[]>([]);
  const asteroidsRef = useRef<AsteroidParticle[]>([]);
  if (starsRef.current.length === 0) {
    for (let i = 0; i < 220; i++) {
      starsRef.current.push({
        x: Math.random(),
        y: Math.random(),
        size: Math.random() < 0.85 ? 1 : 1.7,
        alpha: 0.25 + Math.random() * 0.65,
      });
    }
    for (let i = 0; i < 160; i++) {
      asteroidsRef.current.push({
        angle: Math.random() * Math.PI * 2,
        radius: 192 + Math.random() * 22,
        speed: 0.09 + Math.random() * 0.04,
        size: 0.8 + Math.random() * 1.3,
      });
    }
  }

  // Latest props in ref for smooth 60fps loop without recreating RAF
  const stateRef = useRef({
    mode,
    language,
    isPlaying,
    timeScale,
    showOrbits,
    showLabels,
    showGrid,
    selectedBodyId,
    zoom,
    pan,
    stellarMassSolar,
    planetRadiusEarth,
    orbitalPeriodDays,
  });

  useEffect(() => {
    stateRef.current = {
      mode,
      language,
      isPlaying,
      timeScale,
      showOrbits,
      showLabels,
      showGrid,
      selectedBodyId,
      zoom,
      pan,
      stellarMassSolar,
      planetRadiusEarth,
      orbitalPeriodDays,
    };
  }, [
    mode,
    language,
    isPlaying,
    timeScale,
    showOrbits,
    showLabels,
    showGrid,
    selectedBodyId,
    zoom,
    pan,
    stellarMassSolar,
    planetRadiusEarth,
    orbitalPeriodDays,
  ]);

  // Reset pan/zoom slightly when switching modes
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(mode === "solar_system" ? 0.92 : 1.0);
    fluxHistoryRef.current = [];
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(320, Math.floor(rect.height * dpr));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let rafId = 0;
    let lastTs = performance.now();

    const getPlanetPosition = (body: CelestialBody, t: number) => {
      if (body.orbitRadiusPx === 0) return { x: 0, y: 0, angle: 0 };
      const angularSpeed = (2 * Math.PI) / Math.max(10, Math.sqrt(body.orbitalPeriodDays) * 1.4);
      const angle = t * angularSpeed + body.id.charCodeAt(0) * 1.7;
      const a = body.orbitRadiusPx;
      const b = a * Math.sqrt(1 - Math.pow(body.eccentricity * 0.7, 2));
      return {
        x: Math.cos(angle) * a,
        y: Math.sin(angle) * b,
        angle,
      };
    };

    const drawGrid = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      cx: number,
      cy: number,
      z: number
    ) => {
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      const step = 60 * z;
      if (step > 18) {
        for (let x = cx % step; x < w; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = cy % step; y < h; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "rgba(6, 182, 212, 0.14)";
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
      ctx.stroke();
      ctx.restore();
    };

    const renderSolarSystem = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      s: typeof stateRef.current
    ) => {
      const cx = w / 2 + s.pan.x;
      const cy = h / 2 + s.pan.y;

      if (s.showGrid) drawGrid(ctx, w, h, cx, cy, s.zoom);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s.zoom, s.zoom);

      // Habitable zone subtle band (0.95 - 1.37 AU ~ 122 - 155 px)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 140, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.12)";
      ctx.lineWidth = 22;
      ctx.stroke();
      ctx.restore();

      // Asteroid belt between Mars (168) and Jupiter (235)
      ctx.fillStyle = "rgba(148, 163, 184, 0.42)";
      for (const ast of asteroidsRef.current) {
        const a = ast.angle + simTimeRef.current * ast.speed * 0.4;
        const ax = Math.cos(a) * ast.radius;
        const ay = Math.sin(a) * ast.radius;
        ctx.fillRect(ax, ay, ast.size, ast.size);
      }

      // Orbits
      if (s.showOrbits) {
        for (const body of CELESTIAL_BODIES) {
          if (body.orbitRadiusPx === 0) continue;
          const isSelected = body.id === s.selectedBodyId;
          ctx.beginPath();
          const a = body.orbitRadiusPx;
          const b = a * Math.sqrt(1 - Math.pow(body.eccentricity * 0.7, 2));
          ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected
            ? "rgba(6, 182, 212, 0.75)"
            : "rgba(148, 163, 184, 0.18)";
          ctx.lineWidth = isSelected ? 1.5 / s.zoom : 1 / s.zoom;
          ctx.stroke();
        }
      }

      // Celestial bodies
      for (const body of CELESTIAL_BODIES) {
        const pos = getPlanetPosition(body, simTimeRef.current);
        const isSelected = body.id === s.selectedBodyId;

        if (body.id === "sun") {
          const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 68);
          glow.addColorStop(0, "rgba(253, 224, 71, 0.95)");
          glow.addColorStop(0.35, "rgba(245, 158, 11, 0.45)");
          glow.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, 68, 0, Math.PI * 2);
          ctx.fill();
        }

        // Saturn rings
        if (body.hasRing) {
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(-0.35);
          ctx.beginPath();
          ctx.ellipse(0, 0, body.radiusPx * 2.1, body.radiusPx * 0.65, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.restore();
        }

        // Planet disk
        const grad = ctx.createRadialGradient(
          pos.x - body.radiusPx * 0.3,
          pos.y - body.radiusPx * 0.3,
          1,
          pos.x,
          pos.y,
          body.radiusPx
        );
        grad.addColorStop(0, body.accentColor);
        grad.addColorStop(1, body.color);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, body.radiusPx, 0, Math.PI * 2);
        ctx.fill();

        // Earth's moon
        if (body.id === "earth") {
          const ma = simTimeRef.current * 2.8;
          const mx = pos.x + Math.cos(ma) * 16;
          const my = pos.y + Math.sin(ma) * 16;
          ctx.fillStyle = "#CBD5E1";
          ctx.beginPath();
          ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Selection reticle + velocity vector
        if (isSelected) {
          const r = body.radiusPx + 8;
          ctx.strokeStyle = "#06B6D4";
          ctx.lineWidth = 1.6 / s.zoom;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
          ctx.stroke();

          if (body.orbitRadiusPx > 0) {
            const vx = -Math.sin(pos.angle) * 28;
            const vy = Math.cos(pos.angle) * 28;
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.lineTo(pos.x + vx, pos.y + vy);
            ctx.strokeStyle = "#10B981";
            ctx.lineWidth = 1.5 / s.zoom;
            ctx.stroke();
          }
        }

        if (s.showLabels) {
          ctx.fillStyle = isSelected ? "#67E8F9" : "#CBD5E1";
          ctx.font = `${Math.max(10, 11 / Math.sqrt(s.zoom))}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(body.name[s.language], pos.x, pos.y + body.radiusPx + 14);
        }
      }

      ctx.restore();
    };

    const renderMoonPhases = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      s: typeof stateRef.current
    ) => {
      if (s.isPlaying) {
        moonAngleRef.current = (moonAngleRef.current + 18 * s.timeScale * 0.016) % 360;
      }
      const angleDeg = moonAngleRef.current;
      const rad = (angleDeg * Math.PI) / 180;

      const cx = w * 0.44;
      const cy = h * 0.54;
      const orbitR = Math.min(w, h) * 0.28;

      if (s.showGrid) drawGrid(ctx, w, h, cx, cy, 1);

      // Sun rays from left
      ctx.save();
      const sunGrad = ctx.createLinearGradient(0, 0, w * 0.24, 0);
      sunGrad.addColorStop(0, "rgba(245, 158, 11, 0.25)");
      sunGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w * 0.24, h);

      ctx.fillStyle = "#F59E0B";
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(s.language === "uz" ? "QUYOSH NURLARI →" : "SUNLIGHT RAYS →", 20, 34);
      for (let y = cy - orbitR; y <= cy + orbitR; y += 44) {
        ctx.strokeStyle = "rgba(251, 191, 36, 0.22)";
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(110, y);
        ctx.stroke();
      }
      ctx.restore();

      // Earth shadow umbra cone extending right
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.beginPath();
      ctx.moveTo(cx, cy - 26);
      ctx.lineTo(cx + orbitR * 1.45, cy - 10);
      ctx.lineTo(cx + orbitR * 1.45, cy + 10);
      ctx.lineTo(cx, cy + 26);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Moon orbit ring
      ctx.beginPath();
      ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Earth in center (left lit, right night)
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 26, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fillStyle = "#0EA5E9";
      ctx.fill();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (s.showLabels) {
        ctx.fillStyle = "#E2E8F0";
        ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(s.language === "uz" ? "Yer" : "Earth", cx, cy + 42);
      }
      ctx.restore();

      // Moon position (0 deg = New Moon between Earth & Sun on left: angle=180 in screen coords -> let's map 0 deg = left side!)
      const mx = cx - Math.cos(rad) * orbitR;
      const my = cy - Math.sin(rad) * orbitR;

      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fillStyle = "#1E293B";
      ctx.fill();
      // Lit hemisphere faces left (toward Sun)
      ctx.beginPath();
      ctx.arc(mx, my, 12, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fillStyle = "#F1F5F9";
      ctx.fill();
      ctx.strokeStyle = "#06B6D4";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (s.showLabels) {
        ctx.fillStyle = "#67E8F9";
        ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(s.language === "uz" ? "Oy" : "Moon", mx, my + 26);
      }
      ctx.restore();

      // Earth-view Moon Phase inset (Top Right)
      const boxW = 148;
      const boxH = 164;
      const bx = w - boxW - 20;
      const by = 20;
      ctx.save();
      ctx.fillStyle = "rgba(15, 20, 31, 0.92)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94A3B8";
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(
        s.language === "uz" ? "YERDAN KO'RINISHI" : "VIEW FROM EARTH",
        bx + boxW / 2,
        by + 20
      );

      // Draw phase disc
      const px = bx + boxW / 2;
      const py = by + 82;
      const pr = 38;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();

      // Illumination fraction = (1 - cos(rad)) / 2
      const illum = (1 - Math.cos(rad)) / 2;
      // Render sunlit disc using crescent/gibbous terminator ellipse
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.clip();

      const waxing = angleDeg <= 180;
      const cosA = Math.cos(rad);
      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      if (waxing) {
        ctx.arc(px, py, pr, -Math.PI / 2, Math.PI / 2);
        ctx.ellipse(px, py, Math.abs(cosA) * pr, pr, 0, Math.PI / 2, -Math.PI / 2, cosA > 0);
      } else {
        ctx.arc(px, py, pr, Math.PI / 2, (3 * Math.PI) / 2);
        ctx.ellipse(px, py, Math.abs(cosA) * pr, pr, 0, -Math.PI / 2, Math.PI / 2, cosA > 0);
      }
      ctx.fill();
      ctx.restore();

      const phaseName =
        angleDeg < 18 || angleDeg > 342
          ? s.language === "uz"
            ? "Yangi oy (Quyosh tutilishi)"
            : "New Moon"
          : angleDeg < 75
          ? s.language === "uz"
            ? "O'sayotgan o'roq"
            : "Waxing Crescent"
          : angleDeg < 105
          ? s.language === "uz"
            ? "Birinchi chorak"
            : "First Quarter"
          : angleDeg < 162
          ? s.language === "uz"
            ? "O'sayotgan oy"
            : "Waxing Gibbous"
          : angleDeg <= 198
          ? s.language === "uz"
            ? "To'lin oy (Oy tutilishi)"
            : "Full Moon"
          : angleDeg < 255
          ? s.language === "uz"
            ? "Kamayayotgan oy"
            : "Waning Gibbous"
          : angleDeg < 285
          ? s.language === "uz"
            ? "Oxirgi chorak"
            : "Last Quarter"
          : s.language === "uz"
          ? "Kamayayotgan o'roq"
          : "Waning Crescent";

      ctx.fillStyle = "#F8FAFC";
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(phaseName, px, by + 138);
      ctx.fillStyle = "#06B6D4";
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(`${Math.round(illum * 100)}% · ${Math.round(angleDeg)}°`, px, by + 154);
      ctx.restore();
    };

    const renderHRDiagram = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      s: typeof stateRef.current
    ) => {
      const padL = 68;
      const padR = 32;
      const padT = 36;
      const padB = 54;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      // Map Temp (40,000K left -> 2,500K right, log scale)
      const tempToX = (t: number) => {
        const minLog = Math.log10(2500);
        const maxLog = Math.log10(40000);
        const ratio = (maxLog - Math.log10(Math.max(2500, Math.min(40000, t)))) / (maxLog - minLog);
        return padL + ratio * plotW;
      };
      // Map Luminosity (10^-4 bottom -> 10^6 top, log scale)
      const lumToY = (lum: number) => {
        const minLog = -4;
        const maxLog = 6;
        const ratio = (Math.log10(Math.max(1e-4, Math.min(1e6, lum))) - minLog) / (maxLog - minLog);
        return padT + (1 - ratio) * plotH;
      };

      // Grid lines
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      for (let logL = -4; logL <= 6; logL += 2) {
        const y = lumToY(Math.pow(10, logL));
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = "#94A3B8";
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.textAlign = "right";
        ctx.fillText(`10^${logL}`, padL - 8, y + 4);
      }

      const temps = [30000, 15000, 10000, 6000, 4000, 3000];
      for (const t of temps) {
        const x = tempToX(t);
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, h - padB);
        ctx.stroke();
        ctx.fillStyle = "#94A3B8";
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${t / 1000}k K`, x, h - padB + 18);
      }

      // Main sequence band
      ctx.beginPath();
      for (let m = 0.15; m <= 45; m += 0.35) {
        const lum = Math.pow(m, 3.5);
        const temp = 5778 * Math.pow(m, 0.54);
        const x = tempToX(temp);
        const y = lumToY(lum);
        if (m === 0.15) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(6, 182, 212, 0.25)";
      ctx.lineWidth = 22;
      ctx.lineCap = "round";
      ctx.stroke();

      // Axis labels
      ctx.fillStyle = "#CBD5E1";
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(
        s.language === "uz" ? "Sirt harorati (T_eff, K) — O B A F G K M" : "Surface Temperature (K) — O B A F G K M",
        padL + plotW / 2,
        h - 14
      );

      // Reference stars
      for (const star of HR_REFERENCE_STARS) {
        const sx = tempToX(star.tempK);
        const sy = lumToY(star.lumSolar);
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(sx, sy, star.type === "supergiant" ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
        if (s.showLabels) {
          ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
          ctx.font = '10px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = "left";
          ctx.fillText(star.name, sx + 7, sy + 3);
        }
      }

      // Active simulated star from stellarMassSolar
      const m = s.stellarMassSolar;
      const activeLum = Math.pow(m, 3.5);
      const activeTemp = 5778 * Math.pow(m, 0.54);
      const ax = tempToX(activeTemp);
      const ay = lumToY(activeLum);

      const starColor =
        activeTemp > 10000
          ? "#60A5FA"
          : activeTemp > 7500
          ? "#E0F2FE"
          : activeTemp > 5200
          ? "#FDE047"
          : activeTemp > 3800
          ? "#FB923C"
          : "#EF4444";

      const glow = ctx.createRadialGradient(ax, ay, 2, ax, ay, 26);
      glow.addColorStop(0, starColor);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ax, ay, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = starColor;
      ctx.beginPath();
      ctx.arc(ax, ay, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#06B6D4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#67E8F9";
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = "left";
      ctx.fillText(`${m.toFixed(1)} M☉`, ax + 16, ay - 6);
      ctx.restore();
    };

    const renderExoplanetTransit = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      s: typeof stateRef.current
    ) => {
      const starCx = w * 0.5;
      const starCy = h * 0.34;
      const starR = Math.min(w, h) * 0.14;

      if (s.showGrid) drawGrid(ctx, w, h, starCx, starCy, 1);

      // Orbiting exoplanet kinematics
      const speed = (Math.PI * 2) / Math.max(3, s.orbitalPeriodDays * 0.35);
      const phase = (simTimeRef.current * speed) % (Math.PI * 2);
      const orbitRx = Math.min(w * 0.38, starR * 3.1);
      const px = starCx + Math.sin(phase) * orbitRx;
      const py = starCy + Math.cos(phase) * 14;
      const inFront = Math.cos(phase) > 0;

      // Radius ratio: Sun = 109 Earth radii; scale visually so 0.5-15 R_earth is clearly visible
      const planetRatio = (s.planetRadiusEarth / 109) * 2.6;
      const planetR = Math.max(4, starR * planetRatio);

      const drawPlanet = () => {
        ctx.fillStyle = inFront ? "#07090E" : "#0EA5E9";
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, planetR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };

      // Orbit path ellipse
      ctx.beginPath();
      ctx.ellipse(starCx, starCy, orbitRx, 14, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (!inFront) drawPlanet();

      // Star glow + photosphere
      const starGlow = ctx.createRadialGradient(starCx, starCy, starR * 0.3, starCx, starCy, starR * 2.1);
      starGlow.addColorStop(0, "rgba(251, 191, 36, 0.45)");
      starGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = starGlow;
      ctx.beginPath();
      ctx.arc(starCx, starCy, starR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const starDisk = ctx.createRadialGradient(starCx, starCy, 4, starCx, starCy, starR);
      starDisk.addColorStop(0, "#FEF08A");
      starDisk.addColorStop(0.85, "#F59E0B");
      starDisk.addColorStop(1, "#B45309");
      ctx.fillStyle = starDisk;
      ctx.beginPath();
      ctx.arc(starCx, starCy, starR, 0, Math.PI * 2);
      ctx.fill();

      // Compute realistic flux drop ΔF = (Rp / R*)^2 when overlapping star disc
      let flux = 1.0;
      const dx = Math.abs(px - starCx);
      if (inFront && dx < starR + planetR) {
        const realDepth = Math.pow(s.planetRadiusEarth / 109, 2);
        const overlap = Math.min(1, Math.max(0, (starR + planetR - dx) / (2 * planetR)));
        flux = 1.0 - realDepth * overlap;
      }

      if (inFront) drawPlanet();

      // Record flux history
      if (s.isPlaying) {
        fluxHistoryRef.current.push(flux);
        if (fluxHistoryRef.current.length > 240) {
          fluxHistoryRef.current.shift();
        }
      }

      // Light curve chart in bottom 36% of canvas
      const chartX = 64;
      const chartY = h * 0.62;
      const chartW = w - 92;
      const chartH = h * 0.28;

      ctx.save();
      ctx.fillStyle = "rgba(15, 20, 31, 0.85)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(chartX, chartY, chartW, chartH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94A3B8";
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(
        s.language === "uz"
          ? `YORUG'LIK EGRI CHIZIG'I (FLUX): ${(flux * 100).toFixed(4)}%`
          : `TRANSIT LIGHT CURVE (FLUX): ${(flux * 100).toFixed(4)}%`,
        chartX + 12,
        chartY + 18
      );

      // Baseline 1.0
      const maxDip = Math.max(0.002, Math.pow(s.planetRadiusEarth / 109, 2) * 1.45);
      const fluxToY = (f: number) => {
        const norm = (1.0 - f) / maxDip;
        return chartY + 30 + Math.min(1, Math.max(0, norm)) * (chartH - 44);
      };

      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.beginPath();
      ctx.moveTo(chartX + 10, fluxToY(1.0));
      ctx.lineTo(chartX + chartW - 10, fluxToY(1.0));
      ctx.stroke();

      const hist = fluxHistoryRef.current;
      if (hist.length > 1) {
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const x = chartX + 12 + (i / 239) * (chartW - 24);
          const y = fluxToY(hist[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "#06B6D4";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    };

    const loop = (now: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const s = stateRef.current;

      if (s.isPlaying) {
        simTimeRef.current += dt * s.timeScale;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep space background
      ctx.fillStyle = "#07090E";
      ctx.fillRect(0, 0, w, h);

      // Subtle starfield
      for (const star of starsRef.current) {
        ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
        ctx.fillRect(star.x * w, star.y * h, star.size, star.size);
      }

      if (s.mode === "solar_system") {
        renderSolarSystem(ctx, w, h, s);
      } else if (s.mode === "moon_phases") {
        renderMoonPhases(ctx, w, h, s);
      } else if (s.mode === "hr_diagram") {
        renderHRDiagram(ctx, w, h, s);
      } else {
        renderExoplanetTransit(ctx, w, h, s);
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [canvasRef]);

  // Hit-testing on click for Solar System planets & Moon Phases dragging
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const rx = ((e.clientX - rect.left - rect.width / 2 - pan.x) / zoom).toFixed(0);
      const ry = ((e.clientY - rect.top - rect.height / 2 - pan.y) / zoom).toFixed(0);
      setCursorCoords({ x: rx, y: ry });
    }

    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) {
      dragStartRef.current.moved = true;
    }

    if (mode === "solar_system") {
      setPan({
        x: dragStartRef.current.panX + dx,
        y: dragStartRef.current.panY + dy,
      });
    } else if (mode === "moon_phases" && canvas) {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width * 0.44;
      const cy = rect.height * 0.54;
      const vx = e.clientX - rect.left - cx;
      const vy = e.clientY - rect.top - cy;
      let deg = (Math.atan2(-vy, -vx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      onChangeMoonAngle(Math.round(deg));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragStartRef.current.moved;
    isDraggingRef.current = false;
    if (wasMoved || mode !== "solar_system") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = (e.clientX - rect.left - rect.width / 2 - pan.x) / zoom;
    const clickY = (e.clientY - rect.top - rect.height / 2 - pan.y) / zoom;

    const t = simTimeRef.current;
    let closestId: string | null = null;
    let closestDist = Infinity;

    for (const body of CELESTIAL_BODIES) {
      let bx = 0;
      let by = 0;
      if (body.orbitRadiusPx > 0) {
        const angularSpeed = (2 * Math.PI) / Math.max(10, Math.sqrt(body.orbitalPeriodDays) * 1.4);
        const angle = t * angularSpeed + body.id.charCodeAt(0) * 1.7;
        const a = body.orbitRadiusPx;
        const b = a * Math.sqrt(1 - Math.pow(body.eccentricity * 0.7, 2));
        bx = Math.cos(angle) * a;
        by = Math.sin(angle) * b;
      }
      const dist = Math.hypot(clickX - bx, clickY - by);
      const hitRadius = Math.max(18, body.radiusPx + 12);
      if (dist <= hitRadius && dist < closestDist) {
        closestDist = dist;
        closestId = body.id;
      }
    }

    if (closestId) {
      onSelectBody(closestId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (mode !== "solar_system") return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.min(2.8, Math.max(0.42, Number((z * factor).toFixed(2)))));
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[380px] overflow-hidden bg-[#07090E] rounded-lg border border-slate-800/90"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          isDraggingRef.current = false;
          setCursorCoords(null);
        }}
        onWheel={handleWheel}
        className="w-full h-full block cursor-crosshair touch-none"
      />

      {/* Coordinate HUD */}
      {cursorCoords && (
        <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded bg-[#0F141F]/90 border border-slate-800 text-[11px] font-mono text-slate-300">
          X: {cursorCoords.x} · Y: {cursorCoords.y}
        </div>
      )}

      {/* Zoom Controls for Solar System */}
      {mode === "solar_system" && (
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-[#0F141F]/90 border border-slate-800 rounded-md p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.8, Number((z * 1.18).toFixed(2))))}
            title={language === "uz" ? "Yaqinlashtirish" : "Zoom in"}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.42, Number((z * 0.85).toFixed(2))))}
            title={language === "uz" ? "Uzoqlashtirish" : "Zoom out"}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(0.92);
              setPan({ x: 0, y: 0 });
            }}
            title={language === "uz" ? "Markazga qaytarish" : "Reset view"}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
