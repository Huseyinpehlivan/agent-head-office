import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Camera, Compass, Eye, Focus, Sparkles } from 'lucide-react';
import type { AgentNode, SessionState, ToolExecutionNode } from '@shared/types';
import { describeToolAction, type Locale, t } from '../i18n';
import { formatDuration, getToolAccent } from '../utils/format';
import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
  officeName: string;
}

type CameraMode = 'isometric' | 'top' | 'focus';

interface DeskSlot {
  id: string;
  position: THREE.Vector3;
  rotationY: number;
  seatPosition: THREE.Vector3;
  approachPosition: THREE.Vector3;
  monitorScreen: THREE.Mesh;
  monitorCanvas: HTMLCanvasElement;
  monitorTexture: THREE.CanvasTexture;
  statusRing: THREE.Mesh;
  lampLight: THREE.PointLight;
  isLead: boolean;
}

interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  position: THREE.Vector3;
  target: THREE.Vector3;
  facingY: number;
  state: 'walking_to_desk' | 'working' | 'celebrating' | 'walking_to_lounge' | 'resting' | 'error';
  deskIndex: number;
  loungeSpot: THREE.Vector3;
  celebrateUntil: number;
  phaseOffset: number;
  accentHex: string;
}

interface EnergyPacket {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  speed: number;
}

const AGENT_PALETTES = [
  { shirt: '#6366f1', hair: '#1e1b4b', skin: '#f1c27d', pants: '#1e293b', accent: '#818cf8' }, // Lead
  { shirt: '#06b6d4', hair: '#3b2416', skin: '#f5cfa0', pants: '#1f2937', accent: '#22d3ee' }, // Explore
  { shirt: '#8b5cf6', hair: '#111827', skin: '#e0ac69', pants: '#1e293b', accent: '#a78bfa' }, // Architect
  { shirt: '#10b981', hair: '#4a2c18', skin: '#f1c27d', pants: '#172554', accent: '#34d399' }, // Coder
  { shirt: '#f59e0b', hair: '#27272a', skin: '#ffdbac', pants: '#1e293b', accent: '#fbbf24' }, // Tester
  { shirt: '#f43f5e', hair: '#18181b', skin: '#c68642', pants: '#0f172a', accent: '#fb7185' }, // Security
  { shirt: '#0ea5e9', hair: '#5c3a21', skin: '#f1c27d', pants: '#1e293b', accent: '#38bdf8' }, // Extra 1
];

const LOUNGE_SPOTS = [
  new THREE.Vector3(-6.2, 0, 3.8),
  new THREE.Vector3(-5.0, 0, 4.5),
  new THREE.Vector3(-7.0, 0, 2.5),
  new THREE.Vector3(-6.4, 0, 5.1),
  new THREE.Vector3(-4.2, 0, 4.8),
  new THREE.Vector3(-7.2, 0, 4.2),
];

function createScreenCanvas(): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture };
}

function paintMonitorScreen(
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
      const w1 = 28 + (seed % 46);
      const w2 = 40 + ((seed * 3) % 110);
      ctx.fillStyle = i % 3 === 0 ? accentHex : '#64748b';
      ctx.fillRect(14, y, w1, 6);
      ctx.fillStyle = i % 2 === 0 ? '#cbd5e1' : '#38bdf8';
      ctx.fillRect(18 + w1, y, Math.min(w2, canvas.width - 28 - w1), 6);
    }
    // Blinking cursor
    if (Math.floor(tick * 4) % 2 === 0) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(14, 128, 10, 7);
    }
  } else if (mode === 'completed') {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(106, 80);
    ctx.lineTo(122, 96);
    ctx.lineTo(154, 62);
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('OK', 118, 122);
  } else if (mode === 'failed') {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(112, 62);
    ctx.lineTo(144, 94);
    ctx.moveTo(144, 62);
    ctx.lineTo(112, 94);
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('ERROR', 108, 120);
  } else {
    // Subtle screensaver wave
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 10; x < canvas.width - 10; x += 6) {
      const y = 84 + Math.sin(x * 0.04 + tick * 2) * 14;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  texture.needsUpdate = true;
}

function paintWallSign(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  officeName: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const title = (officeName.trim() || 'PehlivanCore').toUpperCase();

  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top-to-bottom cyan/indigo gradient accent
  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, '#0ea5e9');
  grad.addColorStop(0.5, '#22d3ee');
  grad.addColorStop(1, '#818cf8');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  // Adaptive font size so long custom office names always fit cleanly
  const fontSize = title.length > 18 ? 30 : title.length > 13 ? 38 : 44;
  ctx.fillStyle = '#e0f2fe';
  ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⚡ ${title}`, canvas.width / 2, 52);

  ctx.fillStyle = '#67e8f9';
  ctx.font = '600 15px monospace';
  ctx.fillText('CANLI 3D AJAN OFİSİ', canvas.width / 2, 92);

  texture.needsUpdate = true;
}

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

function createTurkishFlagTexture(): THREE.CanvasTexture {
  const w = 480;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Official Turkish flag crimson red (#E30A17)
  ctx.fillStyle = '#E30A17';
  ctx.fillRect(0, 0, w, h);

  // Subtle fabric sheen for 3D realism
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Official proportions: G = height (320)
  const G = h;
  const outerCx = G * 0.5;
  const outerCy = G * 0.5;
  const outerR = G * 0.25;
  const innerCx = outerCx + G * 0.0625;
  const innerR = G * 0.2;

  // White crescent
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(outerCx, outerCy, outerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E30A17';
  ctx.beginPath();
  ctx.arc(innerCx, outerCy, innerR, 0, Math.PI * 2);
  ctx.fill();

  // Five-pointed white star facing the crescent
  const starR = G * 0.125;
  const starCx = innerCx + innerR - starR * 0.15 + G * 0.125;
  drawFivePointStar(ctx, starCx, outerCy, starR, starR * 0.39, -Math.PI / 10, '#FFFFFF');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGSLogoTexture(): THREE.CanvasTexture {
  const w = 360;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian display plaque backdrop
  ctx.fillStyle = '#0c0f18';
  ctx.fillRect(0, 0, w, h);

  // Gold outer frame border
  ctx.strokeStyle = '#FDB912';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // 5 Championship Gold Stars arched at the top
  const starCoords = [
    { x: 96, y: 54 },
    { x: 136, y: 40 },
    { x: 180, y: 34 },
    { x: 224, y: 40 },
    { x: 264, y: 54 },
  ];
  for (const sc of starCoords) {
    drawFivePointStar(ctx, sc.x, sc.y, 16, 6.8, 0, '#FDB912');
  }

  // Iconic Galatasaray Oval/Shield Crest (Sarı #FDB912 + Kırmızı #A90432)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w / 2, 218, 114, 134, 0, 0, Math.PI * 2);
  ctx.clip();

  // Left half Yellow, Right half Red
  ctx.fillStyle = '#FDB912';
  ctx.fillRect(0, 70, w / 2, 300);
  ctx.fillStyle = '#A90432';
  ctx.fillRect(w / 2, 70, w / 2, 300);

  // Inner dark contrast oval for crisp intertwined GS monogram
  ctx.beginPath();
  ctx.ellipse(w / 2, 218, 94, 114, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#12080c';
  ctx.fill();

  // Stylized bold intertwined "G" (Yellow) and "S" (Red)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Bold G in Sarı (#FDB912)
  ctx.font = '900 144px Georgia, serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0c0f18';
  ctx.strokeText('G', w / 2 - 22, 214);
  ctx.fillStyle = '#FDB912';
  ctx.fillText('G', w / 2 - 22, 214);

  // Bold S in Kırmızı (#E30A17 / #A90432 bright highlight)
  ctx.font = '900 132px Georgia, serif';
  ctx.strokeStyle = '#0c0f18';
  ctx.lineWidth = 7;
  ctx.strokeText('S', w / 2 + 24, 232);
  ctx.fillStyle = '#D90429';
  ctx.fillText('S', w / 2 + 24, 232);

  ctx.restore();

  // Gold ring around the crest
  ctx.beginPath();
  ctx.ellipse(w / 2, 218, 114, 134, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#FDB912';
  ctx.lineWidth = 7;
  ctx.stroke();

  // 1905 Heritage Footer
  ctx.fillStyle = '#FDB912';
  ctx.font = 'bold 26px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GALATASARAY · 1905', w / 2, 390);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWhiteboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 384, 220);

  // Subtle grid
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  for (let x = 24; x < 384; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 220);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('SİSTEM MİMARİSİ', 20, 28);

  const boxes = [
    { x: 24, y: 58, w: 88, h: 42, c: '#6366f1', label: 'Lider' },
    { x: 152, y: 40, w: 88, h: 36, c: '#06b6d4', label: 'Keşif' },
    { x: 152, y: 94, w: 88, h: 36, c: '#10b981', label: 'Kod' },
    { x: 274, y: 66, w: 86, h: 40, c: '#f59e0b', label: 'Test' },
  ];

  // Arrows
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(112, 78);
  ctx.lineTo(152, 58);
  ctx.moveTo(112, 78);
  ctx.lineTo(152, 112);
  ctx.moveTo(240, 58);
  ctx.lineTo(274, 86);
  ctx.moveTo(240, 112);
  ctx.lineTo(274, 86);
  ctx.stroke();

  for (const b of boxes) {
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(b.label, b.x + 14, b.y + 24);
  }

  // Notes at bottom
  ctx.fillStyle = '#334155';
  ctx.fillRect(24, 158, 160, 6);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(24, 174, 220, 5);
  ctx.fillRect(24, 188, 140, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWorkstation(
  x: number,
  z: number,
  rotationY: number,
  isLead: boolean,
  id: string
): { group: THREE.Group; slot: DeskSlot } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;

  const deskW = isLead ? 3.1 : 2.3;
  const deskD = isLead ? 1.35 : 1.1;
  const deskH = 0.78;

  const woodMat = new THREE.MeshStandardMaterial({
    color: isLead ? '#7c5338' : '#8b6245',
    roughness: 0.55,
    metalness: 0.08,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.4,
    metalness: 0.65,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.35,
    metalness: 0.5,
  });

  // Tabletop
  const top = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.08, deskD), woodMat);
  top.position.y = deskH;
  top.castShadow = true;
  top.receiveShadow = true;
  top.userData = { deskId: id };
  group.add(top);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.08, deskH, 0.08);
  const legOffsets = [
    [-deskW / 2 + 0.12, -deskD / 2 + 0.12],
    [deskW / 2 - 0.12, -deskD / 2 + 0.12],
    [-deskW / 2 + 0.12, deskD / 2 - 0.12],
    [deskW / 2 - 0.12, deskD / 2 - 0.12],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(lx, deskH / 2, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // Monitor stand + frame + emissive screen
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.08), metalMat);
  standNeck.position.set(0, deskH + 0.21, -deskD / 2 + 0.24);
  group.add(standNeck);

  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.26), metalMat);
  standBase.position.set(0, deskH + 0.05, -deskD / 2 + 0.24);
  group.add(standBase);

  const monW = isLead ? 1.45 : 1.05;
  const monH = isLead ? 0.72 : 0.58;
  const monitorBack = new THREE.Mesh(new THREE.BoxGeometry(monW + 0.08, monH + 0.08, 0.06), darkMat);
  monitorBack.position.set(0, deskH + 0.52, -deskD / 2 + 0.24);
  monitorBack.castShadow = true;
  group.add(monitorBack);

  const { canvas: monitorCanvas, texture: monitorTexture } = createScreenCanvas();
  const screenMat = new THREE.MeshStandardMaterial({
    map: monitorTexture,
    emissive: new THREE.Color('#22d3ee'),
    emissiveMap: monitorTexture,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const monitorScreen = new THREE.Mesh(new THREE.PlaneGeometry(monW, monH), screenMat);
  monitorScreen.position.set(0, deskH + 0.52, -deskD / 2 + 0.275);
  group.add(monitorScreen);

  // Secondary side monitor for Lead desk
  if (isLead) {
    const sideMon = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.54, 0.05), darkMat);
    sideMon.position.set(1.06, deskH + 0.48, -deskD / 2 + 0.38);
    sideMon.rotation.y = -0.35;
    sideMon.castShadow = true;
    group.add(sideMon);

    const sideGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.48),
      new THREE.MeshBasicMaterial({ color: '#1e3a5f' })
    );
    sideGlow.position.set(1.045, deskH + 0.48, -deskD / 2 + 0.408);
    sideGlow.rotation.y = -0.35;
    group.add(sideGlow);
  }

  // Keyboard & mouse
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.22), darkMat);
  kb.position.set(0, deskH + 0.05, 0.1);
  group.add(kb);

  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.13), metalMat);
  mouse.position.set(0.45, deskH + 0.05, 0.12);
  group.add(mouse);

  // Coffee mug
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.05, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: isLead ? '#fbbf24' : '#38bdf8', roughness: 0.3 })
  );
  mug.position.set(-deskW / 2 + 0.28, deskH + 0.1, 0.12);
  mug.castShadow = true;
  group.add(mug);

  // Warm desk lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 12), metalMat);
  lampBase.position.set(deskW / 2 - 0.28, deskH + 0.055, -0.18);
  group.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), metalMat);
  lampStem.position.set(deskW / 2 - 0.28, deskH + 0.26, -0.18);
  group.add(lampStem);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.15, 12),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#fbbf24',
      emissiveIntensity: 0.65,
    })
  );
  lampShade.position.set(deskW / 2 - 0.32, deskH + 0.45, -0.14);
  lampShade.rotation.z = 0.25;
  group.add(lampShade);

  const lampLight = new THREE.PointLight('#fbbf24', 0.45, 3.2);
  lampLight.position.set(deskW / 2 - 0.32, deskH + 0.36, -0.08);
  group.add(lampLight);

  // Ergonomic Office Chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, deskD / 2 + 0.48);

  const chairMat = new THREE.MeshStandardMaterial({
    color: isLead ? '#312e81' : '#1e293b',
    roughness: 0.7,
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.54), chairMat);
  seat.position.y = 0.46;
  seat.castShadow = true;
  chairGroup.add(seat);

  const backRest = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, isLead ? 0.72 : 0.56, 0.08),
    chairMat
  );
  backRest.position.set(0, isLead ? 0.84 : 0.76, 0.24);
  backRest.castShadow = true;
  chairGroup.add(backRest);

  const chairPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 10), metalMat);
  chairPole.position.y = 0.23;
  chairGroup.add(chairPole);

  const chairWheelBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 10), metalMat);
  chairWheelBase.position.y = 0.04;
  chairGroup.add(chairWheelBase);

  group.add(chairGroup);

  // Subtle floor status ring around the workstation
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(deskW * 0.56, deskW * 0.62, 32),
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.08,
    })
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.set(0, 0.015, 0.2);
  group.add(statusRing);

  // Compute world coordinates for seat & walk approach
  const seatLocal = new THREE.Vector3(0, 0, deskD / 2 + 0.42);
  const approachLocal = new THREE.Vector3(0, 0, deskD / 2 + 1.2);
  seatLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY).add(new THREE.Vector3(x, 0, z));
  approachLocal
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY)
    .add(new THREE.Vector3(x, 0, z));

  return {
    group,
    slot: {
      id,
      position: new THREE.Vector3(x, 0, z),
      rotationY,
      seatPosition: seatLocal,
      approachPosition: approachLocal,
      monitorScreen,
      monitorCanvas,
      monitorTexture,
      statusRing,
      lampLight,
      isLead,
    },
  };
}

function buildHumanCharacter(
  agentId: string,
  paletteIndex: number,
  isLead: boolean
): CharacterRig {
  const palette = AGENT_PALETTES[paletteIndex % AGENT_PALETTES.length];
  const root = new THREE.Group();
  root.userData = { agentId };

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shirtMat = new THREE.MeshStandardMaterial({ color: palette.shirt, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: palette.hair, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: palette.pants, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), shirtMat);
  torso.position.y = 0.98;
  torso.castShadow = true;
  torso.userData = { agentId };
  bodyGroup.add(torso);

  // Collar / badge detail
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.08, 0.03),
    new THREE.MeshStandardMaterial({
      color: palette.accent,
      emissive: palette.accent,
      emissiveIntensity: 0.45,
    })
  );
  badge.position.set(0.11, 1.08, -0.14);
  bodyGroup.add(badge);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0);
  bodyGroup.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  skull.castShadow = true;
  skull.userData = { agentId };
  head.add(skull);

  // Hair cap
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.13, 0.39), hairMat);
  hairTop.position.set(0, 0.16, 0.02);
  hairTop.castShadow = true;
  head.add(hairTop);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.1), hairMat);
  hairBack.position.set(0, 0.04, 0.16);
  head.add(hairBack);

  // Expressive Eyes (facing -Z in local character space so seated faces monitor)
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.02), eyeMat);
  leftEye.position.set(-0.08, 0.02, -0.185);
  head.add(leftEye);
  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.02), eyeMat);
  rightEye.position.set(0.08, 0.02, -0.185);
  head.add(rightEye);

  // Stylish developer headphones for subagents, sleek glasses for Lead
  if (isLead) {
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.07, 0.03),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, metalness: 0.8 })
    );
    glasses.position.set(0, 0.02, -0.19);
    head.add(glasses);
  } else {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.05, 0.08),
      new THREE.MeshStandardMaterial({ color: palette.accent, metalness: 0.5 })
    );
    band.position.set(0, 0.23, 0);
    head.add(band);
    for (const sx of [-0.21, 0.21]) {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10),
        new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: palette.accent, emissiveIntensity: 0.3 })
      );
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.02, 0);
      head.add(cup);
    }
  }

  // Arms (pivoting at shoulder height y = 1.2)
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.3, 1.2, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.14), shirtMat);
    upper.position.y = -0.2;
    upper.castShadow = true;
    armPivot.add(upper);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.12), skinMat);
    hand.position.y = -0.44;
    armPivot.add(hand);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Legs (pivoting at hip y = 0.68)
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.13, 0.68, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.17), pantsMat);
    leg.position.y = -0.28;
    leg.castShadow = true;
    legPivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.24), shoeMat);
    shoe.position.set(0, -0.61, -0.03);
    legPivot.add(shoe);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    facingY: 0,
    state: 'walking_to_desk',
    deskIndex: 0,
    loungeSpot: LOUNGE_SPOTS[paletteIndex % LOUNGE_SPOTS.length].clone(),
    celebrateUntil: 0,
    phaseOffset: paletteIndex * 1.7,
    accentHex: palette.accent,
  };
}

function buildPottedPlant(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.2, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.8 })
  );
  pot.position.y = 0.21;
  pot.castShadow = true;
  g.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22 + (i % 2) * 0.06, 0),
      i % 2 === 0 ? leafMat : leafMat2
    );
    leaf.position.set(Math.cos(angle) * 0.18, 0.56 + (i % 3) * 0.18, Math.sin(angle) * 0.18);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

export const Office3DScene: React.FC<Props> = ({
  session,
  now,
  selected,
  onSelect,
  locale,
  officeName,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const bubbleRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const signCanvasRef = useRef<{ canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } | null>(
    null
  );
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const cameraModeRef = useRef<CameraMode>('isometric');
  const sessionRef = useRef<SessionState>(session);
  const onSelectRef = useRef(onSelect);
  const knownAgentIdsRef = useRef<Set<string>>(new Set());

  sessionRef.current = session;
  onSelectRef.current = onSelect;
  cameraModeRef.current = cameraMode;

  // Live-update the 3D neon wall sign whenever officeName changes!
  useEffect(() => {
    if (signCanvasRef.current) {
      paintWallSign(signCanvasRef.current.canvas, signCanvasRef.current.texture, officeName);
    }
  }, [officeName]);

  // Ordered agents list for floating 3D-projected HTML bubbles
  const agentsList = useMemo(() => {
    return Object.values(session.agents).sort((a, b) => {
      if (a.role === 'main') return -1;
      if (b.role === 'main') return 1;
      return a.startedAt - b.startedAt;
    });
  }, [session.agents]);

  const getActiveToolForAgent = (agent: AgentNode): ToolExecutionNode | undefined => {
    for (let i = agent.toolIds.length - 1; i >= 0; i--) {
      const tool = session.tools[agent.toolIds[i]];
      if (tool) return tool;
    }
    return undefined;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d16');
    scene.fog = new THREE.FogExp2('#090d16', 0.026);

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(11.5, 10.5, 13.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.minDistance = 5;
    controls.maxDistance = 28;
    controls.target.set(0, 0.8, 0.2);

    // Lighting
    const hemiLight = new THREE.HemisphereLight('#c7d2fe', '#1e293b', 0.95);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#fff7ed', 1.45);
    dirLight.position.set(9, 15, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 40;
    dirLight.shadow.camera.left = -12;
    dirLight.shadow.camera.right = 12;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -12;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const cyanFill = new THREE.PointLight('#22d3ee', 0.75, 22);
    cyanFill.position.set(-6, 5, -5);
    scene.add(cyanFill);

    // Architectural Office Floor
    const floorBase = new THREE.Mesh(
      new THREE.BoxGeometry(18.4, 0.4, 14.4),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 })
    );
    floorBase.position.y = -0.22;
    floorBase.receiveShadow = true;
    scene.add(floorBase);

    const floorTop = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 14),
      new THREE.MeshStandardMaterial({ color: '#1b2434', roughness: 0.75, metalness: 0.05 })
    );
    floorTop.rotation.x = -Math.PI / 2;
    floorTop.receiveShadow = true;
    scene.add(floorTop);

    const grid = new THREE.GridHelper(18, 18, '#28354d', '#1e293b');
    grid.position.y = 0.005;
    scene.add(grid);

    // Cozy Central Tech Rug under Lead Desk
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.02, 3.6),
      new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.95 })
    );
    rug.position.set(0, 0.01, -3.5);
    rug.receiveShadow = true;
    scene.add(rug);

    // Lounge Carpet (Front-Left)
    const loungeRug = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.02, 3.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.95 })
    );
    loungeRug.position.set(-5.8, 0.01, 4.1);
    loungeRug.receiveShadow = true;
    scene.add(loungeRug);

    // Back & Left Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: '#131b2c', roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 4.2, 0.25), wallMat);
    backWall.position.set(0, 2.1, -7.0);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 14.2), wallMat);
    leftWall.position.set(-9.0, 2.1, 0);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    // Dynamic Neon Office Wall Sign (Center)
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 640;
    signCanvas.height = 124;
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signCanvasRef.current = { canvas: signCanvas, texture: signTex };
    paintWallSign(signCanvas, signTex, officeName);

    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.12),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#22d3ee'),
        emissiveIntensity: 0.72,
      })
    );
    signMesh.position.set(0, 3.05, -6.84);
    scene.add(signMesh);

    // Framed Turkish Flag (Left of Center Sign on Back Wall)
    const trFlagTex = createTurkishFlagTexture();
    const trFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.64, 1.82, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.35 })
    );
    trFrame.position.set(-5.1, 2.85, -6.86);
    scene.add(trFrame);

    const trFlagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.46, 1.64),
      new THREE.MeshStandardMaterial({
        map: trFlagTex,
        emissiveMap: trFlagTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    trFlagMesh.position.set(-5.1, 2.85, -6.81);
    scene.add(trFlagMesh);

    // Framed Galatasaray (GS) Crest (Right of Center Sign on Back Wall)
    const gsLogoTex = createGSLogoTexture();
    const gsFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 2.24, 0.08),
      new THREE.MeshStandardMaterial({ color: '#854d0e', metalness: 0.65, roughness: 0.3 })
    );
    gsFrame.position.set(4.75, 2.85, -6.86);
    scene.add(gsFrame);

    const gsLogoMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.1),
      new THREE.MeshStandardMaterial({
        map: gsLogoTex,
        emissiveMap: gsLogoTex,
        emissive: new THREE.Color('#fde047'),
        emissiveIntensity: 0.25,
        roughness: 0.35,
      })
    );
    gsLogoMesh.position.set(4.75, 2.85, -6.81);
    scene.add(gsLogoMesh);

    // Architecture Whiteboard on Left Wall
    const wbTex = createWhiteboardTexture();
    const wbFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.05, 3.5),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.4 })
    );
    wbFrame.position.set(-8.84, 2.15, -2.1);
    scene.add(wbFrame);

    const wbFace = new THREE.Mesh(
      new THREE.PlaneGeometry(3.32, 1.88),
      new THREE.MeshStandardMaterial({ map: wbTex, roughness: 0.35 })
    );
    wbFace.rotation.y = Math.PI / 2;
    wbFace.position.set(-8.77, 2.15, -2.1);
    scene.add(wbFace);

    // Server Rack (Back-Right) with Blinking LEDs
    const serverGroup = new THREE.Group();
    serverGroup.position.set(7.4, 0, -5.6);
    const rackBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.8, 1.1),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.7 })
    );
    rackBody.position.y = 1.4;
    rackBody.castShadow = true;
    serverGroup.add(rackBody);

    const serverLeds: THREE.Mesh[] = [];
    for (let row = 0; row < 6; row++) {
      const slotBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.26, 0.28, 0.05),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6 })
      );
      slotBar.position.set(0, 0.45 + row * 0.38, 0.54);
      serverGroup.add(slotBar);
      for (let col = 0; col < 2; col++) {
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.038, 8, 8),
          new THREE.MeshBasicMaterial({ color: col === 0 ? '#22d3ee' : '#34d399' })
        );
        led.position.set(-0.46 + col * 0.14, 0.45 + row * 0.38, 0.58);
        serverGroup.add(led);
        serverLeds.push(led);
      }
    }
    scene.add(serverGroup);

    // Coffee Corner Counter & Sofa (Front-Left)
    const coffeeGroup = new THREE.Group();
    coffeeGroup.position.set(-7.6, 0, 3.6);
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.9, 2.5),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.6 })
    );
    counter.position.y = 0.45;
    counter.castShadow = true;
    coffeeGroup.add(counter);

    const espresso = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.48, 0.48),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 })
    );
    espresso.position.set(0, 1.14, -0.45);
    espresso.castShadow = true;
    coffeeGroup.add(espresso);

    const coffeeGlow = new THREE.PointLight('#f59e0b', 0.6, 4.5);
    coffeeGlow.position.set(0.6, 1.9, 0);
    coffeeGroup.add(coffeeGlow);
    scene.add(coffeeGroup);

    // Office Plants
    scene.add(buildPottedPlant(-7.8, -5.8));
    scene.add(buildPottedPlant(7.9, 5.4));
    scene.add(buildPottedPlant(-7.9, 6.0));
    scene.add(buildPottedPlant(5.2, -6.0));

    // Holographic Globe above Lead Desk
    const holoOrb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.36, 1),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      })
    );
    holoOrb.position.set(0, 2.35, -4.2);
    scene.add(holoOrb);

    // Build Workstations: Desk 0 = Executive Lead Desk, Desks 1..6 = Developer Workstations
    const deskConfigs = [
      { x: 0, z: -4.2, rot: 0, isLead: true, id: 'desk-lead' },
      { x: -3.9, z: -0.6, rot: 0.12, isLead: false, id: 'desk-1' },
      { x: 0.3, z: -0.2, rot: 0, isLead: false, id: 'desk-2' },
      { x: 4.5, z: -0.6, rot: -0.12, isLead: false, id: 'desk-3' },
      { x: -0.2, z: 3.4, rot: 0, isLead: false, id: 'desk-4' },
      { x: 4.2, z: 3.4, rot: -0.1, isLead: false, id: 'desk-5' },
      { x: 7.2, z: 1.5, rot: -Math.PI / 2, isLead: false, id: 'desk-6' },
    ];

    const desks: DeskSlot[] = [];
    deskConfigs.forEach((cfg) => {
      const { group, slot } = buildWorkstation(cfg.x, cfg.z, cfg.rot, cfg.isLead, cfg.id);
      scene.add(group);
      desks.push(slot);
    });

    // Dynamic character rigs & flying task energy packets
    const rigs = new Map<string, CharacterRig>();
    const packets: EnergyPacket[] = [];
    const packetGeo = new THREE.SphereGeometry(0.11, 10, 10);

    const spawnEnergyPacket = (from: THREE.Vector3, to: THREE.Vector3, colorHex: string) => {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(packetGeo, mat);
      mesh.position.copy(from);
      scene.add(mesh);
      packets.push({
        mesh,
        start: from.clone(),
        end: to.clone(),
        progress: 0,
        speed: 1.25,
      });
    };

    // Raycasting for clicking 3D characters
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // was a drag
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const rigRoots = Array.from(rigs.values()).map((r) => r.root);
      const hits = raycaster.intersectObjects(rigRoots, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj) {
          if (obj.userData?.agentId) {
            onSelectRef.current({ kind: 'agent', id: obj.userData.agentId });
            return;
          }
          obj = obj.parent;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize handling
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animId = 0;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let screenPaintAccum = 0;

    const syncAgentsToRigs = (elapsed: number) => {
      const curSession = sessionRef.current;
      const ordered = Object.values(curSession.agents).sort((a, b) => {
        if (a.role === 'main') return -1;
        if (b.role === 'main') return 1;
        return a.startedAt - b.startedAt;
      });

      const activeIds = new Set(ordered.map((a) => a.id));

      // Remove stale rigs when switching sessions
      for (const [id, rig] of rigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          rigs.delete(id);
        }
      }

      ordered.forEach((agent, index) => {
        const deskIdx = Math.min(index, desks.length - 1);
        const desk = desks[deskIdx];
        let rig = rigs.get(agent.id);

        if (!rig) {
          rig = buildHumanCharacter(agent.id, index, agent.role === 'main');
          rig.deskIndex = deskIdx;
          if (agent.role === 'main') {
            rig.position.copy(desk.seatPosition);
            rig.target.copy(desk.seatPosition);
            rig.state = 'working';
          } else {
            // New subagent starts near Lead Desk and walks to its own desk!
            rig.position.set(0 + (index - 2) * 0.6, 0, -2.2);
            rig.target.copy(desk.seatPosition);
            rig.state = 'walking_to_desk';
            if (!knownAgentIdsRef.current.has(agent.id)) {
              knownAgentIdsRef.current.add(agent.id);
              spawnEnergyPacket(
                holoOrb.position.clone(),
                desk.position.clone().add(new THREE.Vector3(0, 1.3, 0)),
                rig.accentHex
              );
            }
          }
          rig.root.position.copy(rig.position);
          scene.add(rig.root);
          rigs.set(agent.id, rig);
        }

        // Determine desired behavior state from live telemetry
        const tools = agent.toolIds.map((tid) => curSession.tools[tid]).filter(Boolean);
        const latestTool = tools[tools.length - 1];
        const hasRunningTool = tools.some((tl) => tl.status === 'running');
        const hasRecentFailure = latestTool?.status === 'failed';

        if (agent.status === 'running' || hasRunningTool) {
          if (rig.state === 'resting' || rig.state === 'walking_to_lounge') {
            rig.state = 'walking_to_desk';
            rig.target.copy(desk.seatPosition);
          } else if (rig.state !== 'walking_to_desk') {
            rig.state = hasRecentFailure ? 'error' : 'working';
          }
        } else if (agent.status === 'failed') {
          rig.state = 'error';
        } else if (agent.status === 'completed') {
          if (rig.state === 'working' || rig.state === 'error' || rig.state === 'walking_to_desk') {
            rig.state = 'celebrating';
            rig.celebrateUntil = elapsed + 2.0;
          } else if (rig.state === 'celebrating' && elapsed > rig.celebrateUntil) {
            if (agent.role === 'main') {
              rig.state = 'resting';
            } else {
              rig.state = 'walking_to_lounge';
              rig.target.copy(rig.loungeSpot);
            }
          }
        }
      });
    };

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      screenPaintAccum += dt;

      syncAgentsToRigs(elapsed);

      const curSession = sessionRef.current;
      const anyBashRunning = Object.values(curSession.tools).some(
        (tl) => tl.status === 'running' && tl.toolName.toLowerCase().includes('bash')
      );

      // Animate holographic orb
      holoOrb.rotation.y = elapsed * 0.85;
      holoOrb.rotation.x = Math.sin(elapsed * 0.6) * 0.25;
      const holoScale = curSession.status === 'running' ? 1 + Math.sin(elapsed * 5) * 0.08 : 0.88;
      holoOrb.scale.setScalar(holoScale);

      // Animate server rack LEDs
      serverLeds.forEach((led, i) => {
        const speed = anyBashRunning ? 14 : 3.2;
        const on = Math.sin(elapsed * speed + i * 1.9) > (anyBashRunning ? -0.2 : 0.3);
        const mat = led.material as THREE.MeshBasicMaterial;
        mat.color.set(
          anyBashRunning && i % 3 === 0 ? '#fbbf24' : on ? (i % 2 === 0 ? '#22d3ee' : '#34d399') : '#1e293b'
        );
      });

      // Animate flying task energy packets
      for (let i = packets.length - 1; i >= 0; i--) {
        const pkt = packets[i];
        pkt.progress += dt * pkt.speed;
        if (pkt.progress >= 1) {
          scene.remove(pkt.mesh);
          (pkt.mesh.material as THREE.Material).dispose();
          packets.splice(i, 1);
          continue;
        }
        const p = pkt.progress;
        pkt.mesh.position.lerpVectors(pkt.start, pkt.end, p);
        pkt.mesh.position.y += Math.sin(p * Math.PI) * 1.6;
      }

      // Track desk occupancy for monitor screen updates
      const deskOwners = new Map<number, AgentNode>();
      let focusTarget: THREE.Vector3 | null = null;

      // Update each character rig
      for (const [agentId, rig] of rigs.entries()) {
        const agent = curSession.agents[agentId];
        if (!agent) continue;
        deskOwners.set(rig.deskIndex, agent);
        const desk = desks[rig.deskIndex];

        const tools = agent.toolIds.map((tid) => curSession.tools[tid]).filter(Boolean);
        const runningTool = [...tools].reverse().find((tl) => tl.status === 'running');
        if (runningTool && agent.role === 'subagent') {
          focusTarget = rig.position.clone();
        }

        if (rig.state === 'walking_to_desk' || rig.state === 'walking_to_lounge') {
          const toTarget = rig.target.clone().sub(rig.position);
          toTarget.y = 0;
          const dist = toTarget.length();
          if (dist < 0.14) {
            rig.position.copy(rig.target);
            rig.state = rig.state === 'walking_to_desk' ? 'working' : 'resting';
          } else {
            const speed = 2.9;
            toTarget.normalize();
            rig.position.addScaledVector(toTarget, Math.min(dist, speed * dt));
            // Face walking direction (character front is -Z, so atan2(-dx, -dz))
            const desiredAngle = Math.atan2(-toTarget.x, -toTarget.z);
            rig.root.rotation.y = desiredAngle;
            // Walking animation
            const stride = Math.sin(elapsed * 10 + rig.phaseOffset);
            rig.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 10 + rig.phaseOffset)) * 0.06;
            rig.bodyGroup.rotation.x = 0.06;
            rig.leftLeg.rotation.x = stride * 0.58;
            rig.rightLeg.rotation.x = -stride * 0.58;
            rig.leftArm.rotation.x = -stride * 0.45;
            rig.rightArm.rotation.x = stride * 0.45;
            rig.leftArm.rotation.z = 0;
            rig.rightArm.rotation.z = 0;
            rig.head.rotation.y = Math.sin(elapsed * 2 + rig.phaseOffset) * 0.12;
          }
        } else if (rig.state === 'working') {
          // Seated at desk typing!
          rig.position.lerp(desk.seatPosition, Math.min(1, dt * 8));
          rig.root.rotation.y = desk.rotationY;
          rig.bodyGroup.position.y = -0.22; // seated drop
          rig.leftLeg.rotation.x = Math.PI / 2.2;
          rig.rightLeg.rotation.x = Math.PI / 2.2;

          if (runningTool || agent.status === 'running') {
            const typeSpeed = runningTool ? 18 : 7;
            rig.bodyGroup.rotation.x = -0.1; // leaning toward monitor
            rig.leftArm.rotation.x = 1.15 + Math.sin(elapsed * typeSpeed + rig.phaseOffset) * 0.18;
            rig.rightArm.rotation.x =
              1.15 + Math.cos(elapsed * typeSpeed + rig.phaseOffset) * 0.18;
            rig.leftArm.rotation.z = 0.12;
            rig.rightArm.rotation.z = -0.12;
            rig.head.rotation.y = Math.sin(elapsed * 2.4 + rig.phaseOffset) * 0.18;
            rig.head.rotation.x = 0.08 + Math.sin(elapsed * 4.5) * 0.04;
          } else {
            rig.bodyGroup.rotation.x = 0;
            rig.leftArm.rotation.x = 0.7;
            rig.rightArm.rotation.x = 0.7;
            rig.head.rotation.y = Math.sin(elapsed * 1.1 + rig.phaseOffset) * 0.25;
            rig.head.rotation.x = 0;
          }
        } else if (rig.state === 'error') {
          // Alert / debugging gesture!
          rig.position.lerp(desk.seatPosition, Math.min(1, dt * 8));
          rig.root.rotation.y = desk.rotationY;
          rig.bodyGroup.position.y = -0.2;
          rig.bodyGroup.rotation.x = 0;
          rig.leftLeg.rotation.x = Math.PI / 2.2;
          rig.rightLeg.rotation.x = Math.PI / 2.2;
          rig.leftArm.rotation.x = 2.45 + Math.sin(elapsed * 12) * 0.2;
          rig.rightArm.rotation.x = 2.45 - Math.sin(elapsed * 12) * 0.2;
          rig.head.rotation.y = Math.sin(elapsed * 10) * 0.35;
        } else if (rig.state === 'celebrating') {
          // Arms raised in victory!
          rig.bodyGroup.position.y = -0.12 + Math.abs(Math.sin(elapsed * 8)) * 0.14;
          rig.bodyGroup.rotation.x = 0;
          rig.leftArm.rotation.x = 2.7;
          rig.rightArm.rotation.x = 2.7;
          rig.leftArm.rotation.z = -0.25;
          rig.rightArm.rotation.z = 0.25;
          rig.head.rotation.y = Math.sin(elapsed * 6) * 0.2;
        } else if (rig.state === 'resting') {
          // Relaxed breathing / coffee corner stance
          rig.bodyGroup.position.y =
            agent.role === 'main' ? -0.22 : Math.sin(elapsed * 2 + rig.phaseOffset) * 0.02;
          rig.bodyGroup.rotation.x = 0;
          rig.leftLeg.rotation.x = agent.role === 'main' ? Math.PI / 2.2 : 0;
          rig.rightLeg.rotation.x = agent.role === 'main' ? Math.PI / 2.2 : 0;
          rig.leftArm.rotation.x = 0.15;
          rig.rightArm.rotation.x = 0.55 + Math.sin(elapsed * 1.5 + rig.phaseOffset) * 0.12;
          rig.leftArm.rotation.z = 0;
          rig.rightArm.rotation.z = 0;
          rig.head.rotation.y = Math.sin(elapsed * 0.9 + rig.phaseOffset) * 0.3;
        }

        rig.root.position.copy(rig.position);

        // Project head world position to 2D screen for floating Turkish speech bubble
        const bubbleEl = bubbleRefs.current[agentId];
        if (bubbleEl) {
          projVec.set(rig.position.x, rig.position.y + 2.05, rig.position.z);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.z > -1;
          if (visible) {
            const sx = (projVec.x * 0.5 + 0.5) * container.clientWidth;
            const sy = (-projVec.y * 0.5 + 0.5) * container.clientHeight;
            bubbleEl.style.opacity = '1';
            bubbleEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          } else {
            bubbleEl.style.opacity = '0';
          }
        }
      }

      // Repaint glowing monitor canvases & floor status rings ~6x per second
      if (screenPaintAccum > 0.16) {
        screenPaintAccum = 0;
        desks.forEach((desk, idx) => {
          const owner = deskOwners.get(idx);
          const ringMat = desk.statusRing.material as THREE.MeshBasicMaterial;
          const screenMat = desk.monitorScreen.material as THREE.MeshStandardMaterial;

          if (!owner) {
            paintMonitorScreen(desk.monitorCanvas, desk.monitorTexture, 'idle', '#334155', 'HAZIR', elapsed);
            ringMat.opacity = 0.05;
            screenMat.emissive.set('#1e293b');
            return;
          }

          const tools = owner.toolIds.map((tid) => curSession.tools[tid]).filter(Boolean);
          const latestTool = tools[tools.length - 1];
          const runningTool = [...tools].reverse().find((tl) => tl.status === 'running');

          if (runningTool) {
            const acc = getToolAccent(runningTool.toolName);
            paintMonitorScreen(
              desk.monitorCanvas,
              desk.monitorTexture,
              'working',
              acc.hex,
              `${runningTool.toolName} · ${runningTool.summary}`,
              elapsed
            );
            ringMat.color.set(acc.hex);
            ringMat.opacity = 0.35 + Math.sin(elapsed * 6) * 0.14;
            screenMat.emissive.set(acc.hex);
          } else if (latestTool?.status === 'failed' || owner.status === 'failed') {
            paintMonitorScreen(
              desk.monitorCanvas,
              desk.monitorTexture,
              'failed',
              '#fb7185',
              latestTool?.toolName ?? 'HATA',
              elapsed
            );
            ringMat.color.set('#fb7185');
            ringMat.opacity = 0.45;
            screenMat.emissive.set('#fb7185');
          } else if (owner.status === 'completed') {
            paintMonitorScreen(
              desk.monitorCanvas,
              desk.monitorTexture,
              'completed',
              '#34d399',
              owner.name,
              elapsed
            );
            ringMat.color.set('#34d399');
            ringMat.opacity = 0.16;
            screenMat.emissive.set('#10b981');
          } else {
            paintMonitorScreen(
              desk.monitorCanvas,
              desk.monitorTexture,
              'working',
              '#22d3ee',
              owner.name,
              elapsed
            );
            ringMat.color.set('#22d3ee');
            ringMat.opacity = 0.25;
            screenMat.emissive.set('#22d3ee');
          }
        });
      }

      // Smooth camera mode transitions
      if (cameraModeRef.current === 'focus' && focusTarget) {
        const desiredTarget = focusTarget.clone().add(new THREE.Vector3(0, 1.0, 0));
        const desiredCam = focusTarget.clone().add(new THREE.Vector3(5.2, 5.2, 6.2));
        controls.target.lerp(desiredTarget, dt * 2.8);
        camera.position.lerp(desiredCam, dt * 2.2);
      } else if (cameraModeRef.current === 'top') {
        controls.target.lerp(new THREE.Vector3(0, 0, 0.2), dt * 3.5);
        camera.position.lerp(new THREE.Vector3(0, 18.5, 4.5), dt * 3.5);
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    // Expose camera reset helper via custom event on container
    const handleResetCam = (ev: Event) => {
      const detail = (ev as CustomEvent<CameraMode>).detail;
      if (detail === 'isometric') {
        camera.position.set(11.5, 10.5, 13.5);
        controls.target.set(0, 0.8, 0.2);
      }
    };
    container.addEventListener('pulse-cam-reset', handleResetCam);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pulse-cam-reset', handleResetCam);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const switchCamera = (mode: CameraMode) => {
    setCameraMode(mode);
    if (mode === 'isometric' && mountRef.current) {
      mountRef.current.dispatchEvent(new CustomEvent('pulse-cam-reset', { detail: 'isometric' }));
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090d16] select-none">
      {/* Three.js WebGL Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* 3D-Projected Live Speech & Action Bubbles Overlay */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {agentsList.map((agent, idx) => {
          const latestTool = getActiveToolForAgent(agent);
          const isRunningTool = latestTool?.status === 'running';
          const isSelected = selected?.kind === 'agent' && selected.id === agent.id;
          const elapsed =
            agent.status === 'running'
              ? Math.max(0, now - agent.startedAt)
              : agent.durationMs ?? (agent.endedAt ? agent.endedAt - agent.startedAt : 0);

          let actionLine = t(locale, 'officeThinking');
          if (isRunningTool && latestTool) {
            actionLine = describeToolAction(latestTool.toolName, latestTool.summary, locale);
          } else if (latestTool?.status === 'failed' || agent.status === 'failed') {
            actionLine = t(locale, 'officeError');
          } else if (agent.status === 'completed') {
            actionLine =
              agent.role === 'main' ? t(locale, 'officeDone') : t(locale, 'officeBreak');
          }

          const palette = AGENT_PALETTES[idx % AGENT_PALETTES.length];

          return (
            <button
              key={agent.id}
              ref={(el) => {
                bubbleRefs.current[agent.id] = el;
              }}
              onClick={() => onSelect({ kind: 'agent', id: agent.id })}
              style={{ opacity: 0, willChange: 'transform' }}
              className={`pointer-events-auto absolute top-0 left-0 max-w-[235px] rounded-xl border px-2.5 py-1.5 text-left shadow-xl backdrop-blur-md transition-colors cursor-pointer ${
                isSelected
                  ? 'border-cyan-400 bg-slate-950/95 ring-2 ring-cyan-400/35 z-30'
                  : latestTool?.status === 'failed'
                    ? 'border-rose-500/70 bg-rose-950/85 z-20'
                    : isRunningTool
                      ? 'border-cyan-400/60 bg-slate-950/90 z-20'
                      : 'border-slate-700/80 bg-slate-950/80 hover:border-slate-500 z-10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      agent.status === 'running' ? 'animate-pulse' : ''
                    }`}
                    style={{
                      backgroundColor:
                        latestTool?.status === 'failed'
                          ? '#fb7185'
                          : agent.status === 'completed'
                            ? '#34d399'
                            : palette.accent,
                    }}
                  />
                  <span className="truncate text-[11px] font-bold text-white">{agent.name}</span>
                </div>
                <span className="shrink-0 font-mono text-[9px] text-slate-400">
                  {formatDuration(elapsed)}
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-slate-200">
                {actionLine}
              </div>
            </button>
          );
        })}
      </div>

      {/* Top-Left Camera Mode Bar */}
      <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-950/85 p-1.5 backdrop-blur-md shadow-xl">
        <button
          onClick={() => switchCamera('isometric')}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            cameraMode === 'isometric'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          {t(locale, 'camIsometric')}
        </button>
        <button
          onClick={() => switchCamera('top')}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            cameraMode === 'top'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          {t(locale, 'camTop')}
        </button>
        <button
          onClick={() => switchCamera('focus')}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            cameraMode === 'focus'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Focus className="h-3.5 w-3.5" />
          {t(locale, 'camFocus')}
        </button>
      </div>

      {/* Top-Right Office Zone Badges */}
      <div className="pointer-events-none absolute top-3 right-3 z-20 hidden items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/80 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md lg:flex">
        <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
        <span>{t(locale, 'officeMeetingBoard')}</span>
        <span className="text-slate-600">·</span>
        <span>{t(locale, 'officeServerRack')}</span>
        <span className="text-slate-600">·</span>
        <span>{t(locale, 'officeCoffeeCorner')} ☕</span>
      </div>

      {/* Bottom Controls Hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
        <Camera className="h-3.5 w-3.5 text-cyan-400" />
        <span>{t(locale, 'officeControlsHint')}</span>
      </div>
    </div>
  );
};
