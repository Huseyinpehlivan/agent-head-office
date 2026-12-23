import * as THREE from 'three';
import type { CountryFlagCode } from '../types/officeSettings';

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotationRad: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function overlayFabricFolds(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Subtle realistic vertical silk drapery folds and top rod shadow
  const folds = ctx.createLinearGradient(0, 0, w, 0);
  folds.addColorStop(0.0, 'rgba(0,0,0,0.16)');
  folds.addColorStop(0.14, 'rgba(255,255,255,0.12)');
  folds.addColorStop(0.28, 'rgba(0,0,0,0.12)');
  folds.addColorStop(0.45, 'rgba(255,255,255,0.11)');
  folds.addColorStop(0.62, 'rgba(0,0,0,0.13)');
  folds.addColorStop(0.78, 'rgba(255,255,255,0.1)');
  folds.addColorStop(0.92, 'rgba(0,0,0,0.14)');
  folds.addColorStop(1.0, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = folds;
  ctx.fillRect(0, 0, w, h);

  const topShadow = ctx.createLinearGradient(0, 0, 0, h * 0.18);
  topShadow.addColorStop(0, 'rgba(0,0,0,0.26)');
  topShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, h * 0.18);
}

export function createWoodFloorTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isLight ? '#d6b892' : '#2a221d';
  ctx.fillRect(0, 0, size, size);

  const plankH = 64;
  const tones = isLight
    ? ['#d8bc96', '#cfa97e', '#dec5a4', '#c9a378', '#d4b48c']
    : ['#2c241e', '#251e19', '#322922', '#211b17', '#2e251f'];

  for (let row = 0; row < size / plankH; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      ctx.fillStyle = tones[(row * 3 + col + 10) % tones.length];
      ctx.fillRect(x, y, 256, plankH);

      // Subtle wood grain fibers
      ctx.strokeStyle = isLight ? 'rgba(120, 82, 42, 0.11)' : 'rgba(255, 225, 195, 0.045)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 9; g++) {
        const gy = y + 5 + g * 6.5;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 85, gy + (g % 2 ? 2 : -2), x + 170, gy + (g % 2 ? -2 : 2), x + 256, gy);
        ctx.stroke();
      }

      // Plank bevel seam
      ctx.strokeStyle = isLight ? 'rgba(92, 61, 30, 0.25)' : 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, 255, plankH - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  return tex;
}

export function createRugTexture(isLight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isLight ? '#dce4ee' : '#182438';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven textile pattern
  ctx.fillStyle = isLight ? 'rgba(100,116,139,0.12)' : 'rgba(148,163,184,0.08)';
  for (let y = 0; y < 256; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < 256; x += 6) {
      ctx.fillRect(x, y, 3, 2);
    }
  }

  // Architectural inset border
  ctx.strokeStyle = isLight ? '#94a3b8' : '#2b3e5c';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 232, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkylineWindowTexture(isLight: boolean): THREE.CanvasTexture {
  const w = 640;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (isLight) {
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.55, '#bae6fd');
    sky.addColorStop(1, '#fef3c7');
  } else {
    sky.addColorStop(0, '#070b1a');
    sky.addColorStop(0.6, '#111b36');
    sky.addColorStop(1, '#1e2948');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (isLight) {
    // Warm sun glow & soft sunlit clouds
    const sun = ctx.createRadialGradient(520, 66, 8, 520, 66, 95);
    sun.addColorStop(0, 'rgba(255,251,235,0.95)');
    sun.addColorStop(0.4, 'rgba(254,240,138,0.45)');
    sun.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(400, 0, 240, 180);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    const clouds = [
      [110, 72, 48],
      [148, 66, 36],
      [82, 78, 30],
      [320, 96, 56],
      [365, 92, 38],
      [285, 102, 32],
    ];
    for (const [cx, cy, r] of clouds) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Crisp stars & glowing moon
    ctx.fillStyle = 'rgba(248,250,252,0.85)';
    for (let i = 0; i < 42; i++) {
      const sx = (i * 97) % w;
      const sy = (i * 53) % 150;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
    }
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(520, 64, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Modern City Skyline Silhouettes
  const buildings = [
    { x: 10, bw: 54, bh: 118 },
    { x: 70, bw: 44, bh: 152 },
    { x: 120, bw: 66, bh: 102 },
    { x: 194, bw: 52, bh: 175 },
    { x: 254, bw: 68, bh: 132 },
    { x: 332, bw: 46, bh: 164 },
    { x: 386, bw: 72, bh: 115 },
    { x: 468, bw: 56, bh: 185 },
    { x: 534, bw: 48, bh: 138 },
    { x: 588, bw: 54, bh: 110 },
  ];

  for (const b of buildings) {
    const by = h - b.bh;
    ctx.fillStyle = isLight ? '#64748b' : '#0b1224';
    ctx.fillRect(b.x, by, b.bw, b.bh);
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(56,189,248,0.12)';
    ctx.fillRect(b.x, by, 6, b.bh);

    // Building windows
    for (let wy = by + 12; wy < h - 12; wy += 16) {
      for (let wx = b.x + 10; wx < b.x + b.bw - 10; wx += 14) {
        const lit = ((wx * 7 + wy * 13) % 5) !== 0;
        if (!lit) continue;
        ctx.fillStyle = isLight
          ? 'rgba(224,242,254,0.62)'
          : (wx + wy) % 3 === 0
            ? 'rgba(253,224,71,0.75)'
            : 'rgba(125,211,252,0.55)';
        ctx.fillRect(wx, wy, 7, 9);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function paintWallSign(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  officeName: string,
  isLight: boolean,
  locale: 'tr' | 'en' = 'tr'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const title = (officeName.trim() || 'PehlivanCore').toUpperCase();

  ctx.fillStyle = isLight ? '#f8fafc' : '#0a101e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  if (isLight) {
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#4f46e5');
  } else {
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#818cf8');
  }

  ctx.strokeStyle = grad;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  const fontSize = title.length > 18 ? 30 : title.length > 13 ? 38 : 44;
  ctx.fillStyle = isLight ? '#0f172a' : '#f0f9ff';
  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚡ ${title}`, canvas.width / 2, 52);

  ctx.fillStyle = isLight ? '#0284c7' : '#67e8f9';
  ctx.font = '600 15px monospace';
  ctx.fillText(
    locale === 'tr' ? 'CANLI 3D AJAN OFİSİ' : 'LIVE 3D AGENT OFFICE',
    canvas.width / 2,
    92
  );

  texture.needsUpdate = true;
}

export function paintCountryFlag(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  code: CountryFlagCode
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (code === 'TR') {
    ctx.fillStyle = '#E30A17';
    ctx.fillRect(0, 0, w, h);
    const G = h;
    const outerCx = G * 0.5;
    const outerCy = G * 0.5;
    const outerR = G * 0.25;
    const innerCx = outerCx + G * 0.0625;
    const innerR = G * 0.2;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(outerCx, outerCy, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E30A17';
    ctx.beginPath();
    ctx.arc(innerCx, outerCy, innerR, 0, Math.PI * 2);
    ctx.fill();

    const starR = G * 0.125;
    const starCx = innerCx + innerR - starR * 0.15 + G * 0.125;
    drawFivePointStar(ctx, starCx, outerCy, starR, starR * 0.39, -Math.PI / 10, '#FFFFFF');
  } else if (code === 'AZ') {
    ctx.fillStyle = '#00B5E2';
    ctx.fillRect(0, 0, w, h / 3);
    ctx.fillStyle = '#EF3340';
    ctx.fillRect(0, h / 3, w, h / 3);
    ctx.fillStyle = '#509E2F';
    ctx.fillRect(0, (h * 2) / 3, w, h / 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.47, h * 0.5, h * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EF3340';
    ctx.beginPath();
    ctx.arc(w * 0.505, h * 0.5, h * 0.105, 0, Math.PI * 2);
    ctx.fill();
    drawFivePointStar(ctx, w * 0.57, h * 0.5, h * 0.075, h * 0.032, 0, '#FFFFFF');
  } else if (code === 'KKTC') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E30A17';
    ctx.fillRect(0, h * 0.1, w, h * 0.1);
    ctx.fillRect(0, h * 0.8, w, h * 0.1);
    ctx.beginPath();
    ctx.arc(w * 0.43, h * 0.5, h * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.48, h * 0.5, h * 0.165, 0, Math.PI * 2);
    ctx.fill();
    drawFivePointStar(ctx, w * 0.6, h * 0.5, h * 0.1, h * 0.04, -Math.PI / 10, '#E30A17');
  } else if (code === 'DE') {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h / 3);
    ctx.fillStyle = '#DD0000';
    ctx.fillRect(0, h / 3, w, h / 3);
    ctx.fillStyle = '#FFCE00';
    ctx.fillRect(0, (h * 2) / 3, w, h / 3);
  } else if (code === 'GB') {
    ctx.fillStyle = '#012169';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = h * 0.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.moveTo(w, 0);
    ctx.lineTo(0, h);
    ctx.stroke();
    ctx.strokeStyle = '#C8102E';
    ctx.lineWidth = h * 0.08;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.4, 0, w * 0.2, h);
    ctx.fillRect(0, h * 0.36, w, h * 0.28);
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(w * 0.44, 0, w * 0.12, h);
    ctx.fillRect(0, h * 0.42, w, h * 0.16);
  } else if (code === 'US') {
    const stripeH = h / 13;
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#B22234' : '#FFFFFF';
      ctx.fillRect(0, i * stripeH, w, stripeH + 1);
    }
    ctx.fillStyle = '#3C3B6E';
    ctx.fillRect(0, 0, w * 0.42, stripeH * 7);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        drawFivePointStar(ctx, 18 + c * 30, 18 + r * 30, 7, 3, 0, '#FFFFFF');
      }
    }
  } else if (code === 'JP') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#BC002D';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  overlayFabricFolds(ctx, w, h);
  texture.needsUpdate = true;
}

export function paintDualColorBanner(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  color1: string,
  color2: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Elegant diagonal dual-color silk flag (Color 1 top-left, Color 2 bottom-right)
  ctx.fillStyle = color1;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = color2;
  ctx.beginPath();
  ctx.moveTo(w * 0.68, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.32, h);
  ctx.closePath();
  ctx.fill();

  // Crisp subtle diagonal seam shimmer between the two colors
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.68, 0);
  ctx.lineTo(w * 0.32, h);
  ctx.stroke();

  // Subtle stitched fabric trim along outer edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  overlayFabricFolds(ctx, w, h);
  texture.needsUpdate = true;
}

export function paintLiveWallClock(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  isLight: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const s = canvas.width;
  const c = s / 2;
  const r = c - 10;

  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = isLight ? '#ffffff' : '#0f172a';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = isLight ? '#cbd5e1' : '#334155';
  ctx.stroke();

  // Hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.strokeStyle = isLight ? '#334155' : '#94a3b8';
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * (r - 18), c + Math.sin(a) * (r - 18));
    ctx.lineTo(c + Math.cos(a) * (r - 8), c + Math.sin(a) * (r - 8));
    ctx.stroke();
  }

  const now = new Date();
  const sec = now.getSeconds();
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;

  const drawHand = (angle: number, len: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(angle - Math.PI / 2) * len, c + Math.sin(angle - Math.PI / 2) * len);
    ctx.stroke();
  };

  drawHand((hr * Math.PI) / 6, r * 0.5, 6, isLight ? '#0f172a' : '#f8fafc');
  drawHand((min * Math.PI) / 30, r * 0.72, 4, isLight ? '#334155' : '#cbd5e1');
  drawHand((sec * Math.PI) / 30, r * 0.78, 2, '#06b6d4');

  ctx.beginPath();
  ctx.arc(c, c, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#06b6d4';
  ctx.fill();

  texture.needsUpdate = true;
}

export function createWhiteboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 420, 240);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  for (let x = 24; x < 420; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 240);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 17px Inter, sans-serif';
  ctx.fillText('SİSTEM MİMARİSİ', 22, 30);

  const boxes = [
    { x: 24, y: 66, w: 94, h: 44, c: '#4f46e5', label: 'Patron' },
    { x: 162, y: 44, w: 94, h: 38, c: '#0891b2', label: 'Keşif' },
    { x: 162, y: 102, w: 94, h: 38, c: '#059669', label: 'Kod' },
    { x: 298, y: 74, w: 92, h: 42, c: '#d97706', label: 'Test' },
  ];

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(118, 88);
  ctx.lineTo(162, 63);
  ctx.moveTo(118, 88);
  ctx.lineTo(162, 121);
  ctx.moveTo(256, 63);
  ctx.lineTo(298, 95);
  ctx.moveTo(256, 121);
  ctx.lineTo(298, 95);
  ctx.stroke();

  for (const b of boxes) {
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillText(b.label, b.x + 14, b.y + 26);
  }

  ctx.fillStyle = '#475569';
  ctx.fillRect(24, 174, 175, 6);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(24, 192, 250, 5);
  ctx.fillRect(24, 206, 160, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function paintMonitorScreen(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  mode: 'idle' | 'working' | 'completed' | 'failed',
  accentHex: string,
  label: string,
  tick: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = mode === 'failed' ? '#240910' : '#090f1c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // IDE Sidebar
  ctx.fillStyle = '#0e172a';
  ctx.fillRect(0, 22, 32, canvas.height - 22);

  // Top title bar
  ctx.fillStyle = mode === 'failed' ? '#881337' : '#131d33';
  ctx.fillRect(0, 0, canvas.width, 22);
  ctx.fillStyle = mode === 'failed' ? '#fda4af' : accentHex;
  ctx.beginPath();
  ctx.arc(12, 11, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(label.slice(0, 26), 22, 15);

  if (mode === 'working') {
    const scroll = Math.floor(tick * 6) % 8;
    for (let i = 0; i < 8; i++) {
      const y = 34 + i * 13;
      const seed = (i + scroll) * 19;
      const w1 = 22 + (seed % 40);
      const w2 = 36 + ((seed * 3) % 98);
      ctx.fillStyle = i % 3 === 0 ? accentHex : '#64748b';
      ctx.fillRect(42, y, w1, 6);
      ctx.fillStyle = i % 2 === 0 ? '#cbd5e1' : '#38bdf8';
      ctx.fillRect(46 + w1, y, Math.min(w2, canvas.width - 54 - w1), 6);
    }
    if (Math.floor(tick * 4) % 2 === 0) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(42, 128, 10, 7);
    }
  } else if (mode === 'completed') {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(118, 80);
    ctx.lineTo(134, 96);
    ctx.lineTo(166, 62);
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('HAZIR', 120, 122);
  } else if (mode === 'failed') {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(124, 62);
    ctx.lineTo(156, 94);
    ctx.moveTo(156, 62);
    ctx.lineTo(124, 94);
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('HATA', 124, 120);
  } else {
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 40; x < canvas.width - 12; x += 6) {
      const y = 84 + Math.sin(x * 0.04 + tick * 2) * 14;
      if (x === 40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  texture.needsUpdate = true;
}
