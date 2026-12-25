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

function overlayDigitalSurface(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 18; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 16; y < h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let y = 4; y < h; y += 8) ctx.fillRect(0, y, w, 1);

  ctx.strokeStyle = 'rgba(165, 243, 252, 0.76)';
  ctx.lineWidth = Math.max(2, w / 240);
  const corner = Math.min(w, h) * 0.11;
  const inset = Math.min(w, h) * 0.035;
  ctx.beginPath();
  ctx.moveTo(inset + corner, inset);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset, inset + corner);
  ctx.moveTo(w - inset - corner, inset);
  ctx.lineTo(w - inset, inset);
  ctx.lineTo(w - inset, inset + corner);
  ctx.moveTo(inset, h - inset - corner);
  ctx.lineTo(inset, h - inset);
  ctx.lineTo(inset + corner, h - inset);
  ctx.moveTo(w - inset - corner, h - inset);
  ctx.lineTo(w - inset, h - inset);
  ctx.lineTo(w - inset, h - inset - corner);
  ctx.stroke();

  ctx.fillStyle = 'rgba(165, 243, 252, 0.82)';
  for (const x of [inset + corner + 8, w - inset - corner - 8]) {
    ctx.fillRect(x - 2, inset - 2, 4, 4);
    ctx.fillRect(x - 2, h - inset - 2, 4, 4);
  }
  ctx.restore();
}

export function createStudioFloorTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isLight ? '#dce6f1' : '#0b1220';
  ctx.fillRect(0, 0, size, size);

  const tile = 64;
  const panels = isLight
    ? ['#dce6f1', '#d4e0ed', '#e1eaf3', '#d8e3ef']
    : ['#0b1220', '#0f1a2a', '#0d1726', '#111c2d'];
  for (let row = 0; row < size / tile; row++) {
    for (let col = 0; col < size / tile; col++) {
      ctx.fillStyle = panels[(row + col * 3) % panels.length];
      ctx.fillRect(col * tile, row * tile, tile, tile);
    }
  }

  ctx.lineWidth = 1;
  ctx.strokeStyle = isLight ? 'rgba(71, 105, 137, 0.18)' : 'rgba(125, 170, 206, 0.12)';
  for (let pos = 0; pos <= size; pos += tile) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  ctx.lineWidth = 2;
  ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.16)' : 'rgba(34, 211, 238, 0.2)';
  for (let pos = 0; pos <= size; pos += tile * 4) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  ctx.fillStyle = isLight ? 'rgba(2, 132, 199, 0.24)' : 'rgba(103, 232, 249, 0.4)';
  for (let y = tile * 2; y <= size; y += tile * 4) {
    for (let x = tile * 2; x <= size; x += tile * 4) {
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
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

  ctx.strokeStyle = isLight ? 'rgba(2,132,199,0.2)' : 'rgba(34,211,238,0.16)';
  ctx.lineWidth = 1;
  for (let pos = 24; pos < 256; pos += 24) {
    ctx.beginPath();
    ctx.moveTo(pos, 18);
    ctx.lineTo(pos, 238);
    ctx.moveTo(18, pos);
    ctx.lineTo(238, pos);
    ctx.stroke();
  }

  ctx.strokeStyle = isLight ? '#0284c7' : '#22d3ee';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.strokeStyle = isLight ? 'rgba(99,102,241,0.45)' : 'rgba(167,139,250,0.52)';
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, 216, 216);

  ctx.fillStyle = isLight ? '#0284c7' : '#67e8f9';
  for (const [x, y] of [[20, 20], [236, 20], [20, 236], [236, 236]]) {
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkylineWindowTexture(isLight: boolean): THREE.CanvasTexture {
  // Pencereden deniz + güneş manzarası (açık tema: öğle güneşi, koyu tema: gün batımı)
  const w = 1024;
  const h = 466;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const horizon = Math.round(h * 0.55);

  // Gökyüzü
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  if (isLight) {
    sky.addColorStop(0, '#0ea5e9');
    sky.addColorStop(0.55, '#7dd3fc');
    sky.addColorStop(1, '#fef9c3');
  } else {
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.45, '#9d174d');
    sky.addColorStop(0.8, '#f97316');
    sky.addColorStop(1, '#fde68a');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  // Güneş + hale
  const sunX = isLight ? 720 : 610;
  const sunY = isLight ? 105 : horizon - 34;
  const sunR = isLight ? 44 : 58;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.6, sunX, sunY, sunR * 4.2);
  glow.addColorStop(0, isLight ? 'rgba(255,251,235,0.95)' : 'rgba(254,215,170,0.95)');
  glow.addColorStop(0.35, isLight ? 'rgba(254,240,138,0.45)' : 'rgba(251,146,60,0.45)');
  glow.addColorStop(1, 'rgba(254,240,138,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = isLight ? '#fffbeb' : '#fed7aa';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Yumuşak bulutlar
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.78)' : 'rgba(253,186,116,0.35)';
  const cloudSets: Array<[number, number, number]> = [
    [150, 82, 1], [390, 58, 0.8], [880, 92, 0.9], [560, 150, 0.6],
  ];
  for (const [cx, cy, s] of cloudSets) {
    for (const [dx, dy, r] of [[-40, 6, 26], [-12, -8, 34], [22, -2, 30], [50, 8, 22]] as const) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * s, cy + dy * s, r * s * 1.3, r * s * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Martılar
  ctx.strokeStyle = isLight ? 'rgba(30,41,59,0.7)' : 'rgba(30,27,75,0.75)';
  ctx.lineWidth = 2.2;
  for (const [gx, gy, gs] of [[260, 130, 1], [300, 112, 0.8], [840, 150, 0.9]] as const) {
    ctx.beginPath();
    ctx.moveTo(gx - 10 * gs, gy);
    ctx.quadraticCurveTo(gx - 5 * gs, gy - 7 * gs, gx, gy);
    ctx.quadraticCurveTo(gx + 5 * gs, gy - 7 * gs, gx + 10 * gs, gy);
    ctx.stroke();
  }

  // Uzak kıyı tepeleri + kubbe ve minare silueti
  const shore = isLight ? 'rgba(71,85,105,0.55)' : 'rgba(46,16,101,0.85)';
  ctx.fillStyle = shore;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= w; x += 16) {
    const y = horizon - 14 - Math.sin(x * 0.006) * 10 - Math.sin(x * 0.019 + 1.3) * 5;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, horizon);
  ctx.closePath();
  ctx.fill();
  // Kubbe + minareler (sol kıyı)
  ctx.beginPath();
  ctx.arc(170, horizon - 22, 18, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(140, horizon - 62, 4, 42);
  ctx.fillRect(196, horizon - 62, 4, 42);
  ctx.beginPath();
  ctx.moveTo(138, horizon - 62); ctx.lineTo(142, horizon - 74); ctx.lineTo(146, horizon - 62);
  ctx.moveTo(194, horizon - 62); ctx.lineTo(198, horizon - 74); ctx.lineTo(202, horizon - 62);
  ctx.fill();
  // Kule (sağ kıyı)
  ctx.fillRect(905, horizon - 50, 10, 32);
  ctx.beginPath();
  ctx.moveTo(901, horizon - 50); ctx.lineTo(910, horizon - 66); ctx.lineTo(919, horizon - 50);
  ctx.fill();

  // Uzaktaki asma köprü
  const bridgeCol = isLight ? 'rgba(51,65,85,0.75)' : 'rgba(30,27,75,0.9)';
  ctx.strokeStyle = bridgeCol;
  ctx.fillStyle = bridgeCol;
  const bL = 330, bR = 560, deckY = horizon - 16;
  ctx.fillRect(bL, deckY - 46, 5, 48);
  ctx.fillRect(bR, deckY - 46, 5, 48);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(250, deckY); ctx.lineTo(650, deckY);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(250, deckY - 4);
  ctx.quadraticCurveTo((bL + 250) / 2, deckY - 18, bL + 2, deckY - 46);
  ctx.quadraticCurveTo((bL + bR) / 2, deckY - 2, bR + 2, deckY - 46);
  ctx.quadraticCurveTo((bR + 650) / 2, deckY - 18, 650, deckY - 4);
  ctx.stroke();

  // Deniz
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  if (isLight) {
    sea.addColorStop(0, '#38bdf8');
    sea.addColorStop(0.45, '#0284c7');
    sea.addColorStop(1, '#075985');
  } else {
    sea.addColorStop(0, '#fb923c');
    sea.addColorStop(0.3, '#7c2d12');
    sea.addColorStop(1, '#172554');
  }
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, h - horizon);

  // Güneşin denizdeki parıltı yolu
  for (let y = horizon + 4; y < h; y += 7) {
    const t = (y - horizon) / (h - horizon);
    const spread = 18 + t * 120;
    for (let i = 0; i < 3; i++) {
      const len = 10 + ((y * 7 + i * 31) % 26);
      const ox = ((y * 13 + i * 57) % (spread * 2)) - spread;
      ctx.fillStyle = isLight
        ? `rgba(255,255,255,${0.75 - t * 0.5})`
        : `rgba(254,215,170,${0.85 - t * 0.55})`;
      ctx.fillRect(sunX + ox - len / 2, y, len, 2);
    }
  }

  // Dalga çizgileri
  ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.28)' : 'rgba(253,186,116,0.22)';
  ctx.lineWidth = 1.6;
  for (let y = horizon + 14; y < h; y += 16) {
    const amp = 1.5 + ((y - horizon) / (h - horizon)) * 3;
    for (let x0 = ((y * 3) % 40) - 40; x0 < w; x0 += 70) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.quadraticCurveTo(x0 + 14, y - amp, x0 + 28, y);
      ctx.stroke();
    }
  }

  // Yelkenliler + vapur
  const drawSail = (x: number, y: number, s: number) => {
    ctx.fillStyle = isLight ? '#1e293b' : '#111827';
    ctx.fillRect(x - 16 * s, y, 32 * s, 6 * s);
    ctx.fillStyle = isLight ? '#ffffff' : '#fde68a';
    ctx.beginPath();
    ctx.moveTo(x, y - 2 * s); ctx.lineTo(x, y - 40 * s); ctx.lineTo(x + 18 * s, y - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 2 * s, y - 2 * s); ctx.lineTo(x - 2 * s, y - 30 * s); ctx.lineTo(x - 14 * s, y - 2 * s);
    ctx.closePath();
    ctx.fill();
  };
  drawSail(120, horizon + 60, 1);
  drawSail(860, horizon + 38, 0.7);
  // Vapur
  const fx = 420, fy = horizon + 92;
  ctx.fillStyle = isLight ? '#f8fafc' : '#fde68a';
  ctx.fillRect(fx, fy - 14, 96, 14);
  ctx.fillStyle = isLight ? '#0f172a' : '#111827';
  ctx.beginPath();
  ctx.moveTo(fx - 12, fy); ctx.lineTo(fx + 108, fy); ctx.lineTo(fx + 96, fy + 12); ctx.lineTo(fx, fy + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isLight ? '#dc2626' : '#b91c1c';
  ctx.fillRect(fx + 40, fy - 28, 12, 14);
  ctx.fillStyle = isLight ? 'rgba(14,165,233,0.9)' : 'rgba(251,191,36,0.9)';
  for (let i = 0; i < 7; i++) ctx.fillRect(fx + 6 + i * 13, fy - 10, 7, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function paintWallSign(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  officeName: string,
  isLight: boolean,
  subtitle: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const title = (officeName.trim() || 'PehlivanCore HeadOffice').toUpperCase();
  const tagline = subtitle.trim().toUpperCase();

  const panel = ctx.createLinearGradient(0, 0, 0, canvas.height);
  panel.addColorStop(0, '#0b1730');
  panel.addColorStop(1, '#030914');
  ctx.fillStyle = panel;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, '#22d3ee');
  grad.addColorStop(0.52, '#38bdf8');
  grad.addColorStop(1, '#a78bfa');

  const ambientGlow = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    12,
    canvas.width / 2,
    canvas.height / 2,
    canvas.width * 0.62
  );
  ambientGlow.addColorStop(0, 'rgba(14, 165, 233, 0.16)');
  ambientGlow.addColorStop(1, 'rgba(3, 9, 20, 0)');
  ctx.fillStyle = ambientGlow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(103, 232, 249, 0.045)';
  for (let y = 9; y < canvas.height - 8; y += 7) {
    for (let x = 12; x < canvas.width - 12; x += 9) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.shadowColor = isLight ? 'rgba(34, 211, 238, 0.9)' : 'rgba(34, 211, 238, 0.72)';
  ctx.shadowBlur = isLight ? 14 : 18;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  ctx.shadowBlur = 0;

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.35)';
  ctx.strokeRect(13, 13, canvas.width - 26, canvas.height - 26);

  ctx.fillStyle = '#34d399';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(25 + i * 12, 22, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(34, 211, 238, 0.75)';
  ctx.fillRect(canvas.width - 75, 20, 44, 2);
  ctx.fillRect(canvas.width - 58, 25, 27, 2);

  const fontSize = title.length > 18 ? 30 : title.length > 13 ? 38 : 44;
  ctx.fillStyle = '#f0fdff';
  ctx.shadowColor = 'rgba(34, 211, 238, 0.85)';
  ctx.shadowBlur = isLight ? 10 : 13;
  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚡ ${title}`, canvas.width / 2, 52, canvas.width - 54);

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#67e8f9';
  ctx.font = `600 ${tagline.length > 38 ? 11 : tagline.length > 26 ? 13 : 15}px monospace`;
  ctx.fillText(tagline, canvas.width / 2, 94, canvas.width - 64);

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
    ctx.shadowColor = 'rgba(255, 255, 255, 0.68)';
    ctx.shadowBlur = h * 0.045;
    ctx.beginPath();
    ctx.arc(outerCx, outerCy, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E30A17';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(innerCx, outerCy, innerR, 0, Math.PI * 2);
    ctx.fill();

    const starR = G * 0.125;
    const starCx = innerCx + innerR - starR * 0.15 + G * 0.125;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.7)';
    ctx.shadowBlur = h * 0.04;
    drawFivePointStar(ctx, starCx, outerCy, starR, starR * 0.39, -Math.PI / 10, '#FFFFFF');
    ctx.shadowBlur = 0;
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

  overlayDigitalSurface(ctx, w, h);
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

  // Keep the two-color split legible while giving it a luminous interface-panel finish.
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

  ctx.shadowColor = 'rgba(103, 232, 249, 0.8)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.68, 0);
  ctx.lineTo(w * 0.32, h);
  ctx.stroke();
  ctx.shadowBlur = 0;

  overlayDigitalSurface(ctx, w, h);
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
  ctx.fillText('SYSTEM ARCHITECTURE', 22, 30);

  const boxes = [
    { x: 24, y: 66, w: 94, h: 44, c: '#4f46e5', label: 'Boss' },
    { x: 162, y: 44, w: 94, h: 38, c: '#0891b2', label: 'Explore' },
    { x: 162, y: 102, w: 94, h: 38, c: '#059669', label: 'Code' },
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
