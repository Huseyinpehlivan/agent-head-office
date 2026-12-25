import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Camera,
  Compass,
  Eye,
  Focus,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  AgentNode,
  AgentRole,
  CharacterStyle,
  CharacterType,
  DetectedAiProcess,
  SessionState,
  ToolExecutionNode,
} from '@shared/types';
import { describeToolAction, type Locale, t } from '../i18n';
import {
  getDeskName,
  LEAD_DESK_KEYS,
  managerDeskKey,
  SECTION_COLOR_PALETTE,
  teamDeskKey,
  type OfficeSettings,
  hashString,
} from '../types/officeSettings';
import { formatDuration, getProviderMeta, getToolAccent } from '../utils/format';
import {
  createRugTexture,
  createSkylineWindowTexture,
  createStudioFloorTexture,
  createWhiteboardTexture,
  paintCountryFlag,
  paintDualColorBanner,
  paintLiveWallClock,
  paintMonitorScreen,
  paintWallSign,
} from '../utils/officeTextures';

import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
  settings: OfficeSettings;
  /** Aktif CMD / terminal süreçleri (masa rengi ve bakiye vurgusu için) */
  detectedProcesses: DetectedAiProcess[];
  /** Masa adı değiştirildiğinde (3D ofiste masaya tıklayınca) */
  onRenameDesk?: (key: string, name: string) => void;
  /** Bölüm adı değiştirildiğinde: 'patron' | 'mgr' | 'team:<n>' */
  onRenameSection?: (key: string, name: string) => void;
}

type CameraMode = 'isometric' | 'top' | 'focus';

interface DeskSlot {
  id: string;
  position: THREE.Vector3;
  rotationY: number;
  seatPosition: THREE.Vector3;
  monitorScreen: THREE.Mesh;
  monitorCanvas: HTMLCanvasElement;
  monitorTexture: THREE.CanvasTexture;
  statusRing: THREE.Mesh;
  lampShadeMat: THREE.MeshStandardMaterial;
  lastPaintKey: string;
  roleTitle: AgentRole | null;
  /** Masanın ait olduğu ofis bölümü: patron, direktör, genel müdür veya ajan ekibi */
  zone: DeskZone;
  /** Masa adı anahtarı (ayarlar.deskNames içinde) */
  nameKey: string;
  plateCanvas: HTMLCanvasElement;
  plateTex: THREE.CanvasTexture;
  /** Tıklanınca masa yeniden adlandırma açan nesneler */
  pickables: THREE.Object3D[];
  /** Masa grubu (müdür masaları açık CMD sayısına göre yeniden konumlanır) */
  group: THREE.Group;
  /** Koltuğun masaya göre yerel konumu (döndürülmüş) */
  seatOffset: THREE.Vector3;
  /** Masa üstü malzemesi — bağlı olduğu müdürün renginde boyanır */
  topMat: THREE.MeshStandardMaterial;
  baseSurfaceColor: string;
  lastTintKey: string;
}

type DeskZone = 'patron' | 'mgr' | 'pod';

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
  state:
    | 'walking_to_desk'
    | 'working'
    | 'celebrating'
    | 'walking_to_lounge'
    | 'resting'
    | 'error'
    | 'patrolling';
  deskIndex: number;
  loungeSpot: THREE.Vector3;
  celebrateUntil: number;
  phaseOffset: number;
  accentHex: string;
  characterType: CharacterType;
  /** Sandalyeye otururken gövdeyi indirme miktarı (klasik insan -0.22, LEGO -0.11 → kalça tam oturakta) */
  sitOffsetY: number;
  /** Polis gibi devreye çıkış rotası (müdür cmd açıkken) */
  patrolRoute: THREE.Vector3[];
  patrolSeg: number;
  patrolProgress: number;
  /** Bir sonraki devreye çıkış için geri sayım (saniye) */
  patrolTimer: number;
}

interface ServerRepairJob {
  phase: 'approach' | 'repair' | 'return';
  repairStartedAt: number;
  home: THREE.Vector3;
  homeTarget: THREE.Vector3;
  homeState: CharacterRig['state'];
  serviceSpot: THREE.Vector3;
}

interface EnergyPacket {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  speed: number;
}

interface SteamPuff {
  mesh: THREE.Mesh;
  age: number;
  offsetX: number;
  offsetZ: number;
}

interface ThemeSceneHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  fillLight: THREE.PointLight;
  studioAccentMats: THREE.MeshStandardMaterial[];
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  rugMat: THREE.MeshStandardMaterial;
  loungeRugMat: THREE.MeshStandardMaterial;
  skyMat: THREE.MeshBasicMaterial;
  pendantMats: THREE.MeshStandardMaterial[];
  lampShadeMats: THREE.MeshStandardMaterial[];
  signCanvas: HTMLCanvasElement;
  signTex: THREE.CanvasTexture;
  clockCanvas: HTMLCanvasElement;
  clockTex: THREE.CanvasTexture;
  countryFlagGroup: THREE.Group;
  countryFlagCanvas: HTMLCanvasElement;
  countryFlagTex: THREE.CanvasTexture;
  bannerCanvas: HTMLCanvasElement;
  bannerTex: THREE.CanvasTexture;
}

const AGENT_PALETTES = [
  { shirt: '#312e81', hair: '#1e1b4b', skin: '#f1c27d', pants: '#0f172a', accent: '#6366f1' }, // Boss / Lead
  { shirt: '#0e7490', hair: '#3b2416', skin: '#f5cfa0', pants: '#1f2937', accent: '#22d3ee' }, // Explore
  { shirt: '#6d28d9', hair: '#111827', skin: '#e0ac69', pants: '#1e293b', accent: '#a78bfa' }, // Architect
  { shirt: '#047857', hair: '#4a2c18', skin: '#f1c27d', pants: '#172554', accent: '#34d399' }, // Coder
  { shirt: '#b45309', hair: '#27272a', skin: '#ffdbac', pants: '#1e293b', accent: '#fbbf24' }, // Tester
  { shirt: '#be123c', hair: '#18181b', skin: '#c68642', pants: '#0f172a', accent: '#fb7185' }, // Security
  { shirt: '#0369a1', hair: '#5c3a21', skin: '#f1c27d', pants: '#1e293b', accent: '#38bdf8' }, // Extra
];

const LOUNGE_SPOTS = [
  new THREE.Vector3(-5.9, 0, 3.8),
  new THREE.Vector3(-4.9, 0, 4.6),
  new THREE.Vector3(-6.7, 0, 2.7),
  new THREE.Vector3(-6.1, 0, 5.2),
  new THREE.Vector3(-4.2, 0, 4.8),
  new THREE.Vector3(-7.0, 0, 4.3),
];

/** Patron ve Ekip Müdürleri (açık CMD ajanları) iş bitince de koltuklarında kalır */
function staysSeated(agent: AgentNode): boolean {
  return agent.role === 'main' || agent.roleTitle === 'manager';
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/** Müdür masasının etrafında gizli memuru rotası: koltuk → öne → sağa → koltuk */
function buildPatrolRoute(desk: DeskSlot): THREE.Vector3[] {
  const p = desk.seatPosition.clone();
  const dir = new THREE.Vector3(Math.sin(desk.rotationY), 0, Math.cos(desk.rotationY)).normalize();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  return [
    p,
    p.clone().addScaledVector(dir, 1.8),
    p.clone().addScaledVector(dir, 1.8).addScaledVector(right, 1.4),
    p.clone().addScaledVector(right, 1.8),
    p,
  ];
}

function createScreenCanvas(): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture };
}

function buildHangingFlag(
  width: number,
  height: number,
  canvasW: number,
  canvasH: number
): {
  group: THREE.Group;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  clothMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const supportMat = new THREE.MeshStandardMaterial({
    color: '#122238',
    metalness: 0.84,
    roughness: 0.24,
  });
  const digitalEdgeMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#0891b2',
    emissiveIntensity: 0.42,
    metalness: 0.55,
    roughness: 0.28,
  });
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.045),
    supportMat
  );
  backing.position.z = 0.005;
  group.add(backing);

  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, width + 0.34, 10),
    supportMat
  );
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, height / 2 + 0.04, 0.03);
  group.add(rod);

  const frameBars: Array<[number, number, number, number]> = [
    [width + 0.12, 0.026, 0, height / 2 + 0.06],
    [width + 0.12, 0.026, 0, -height / 2 - 0.06],
    [0.026, height + 0.12, -width / 2 - 0.06, 0],
    [0.026, height + 0.12, width / 2 + 0.06, 0],
  ];
  for (const [barWidth, barHeight, x, y] of frameBars) {
    const frameBar = new THREE.Mesh(
      new THREE.BoxGeometry(barWidth, barHeight, 0.028),
      digitalEdgeMat
    );
    frameBar.position.set(x, y, 0.075);
    group.add(frameBar);
  }

  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), digitalEdgeMat);
    cap.position.set(sx * (width / 2 + 0.17), height / 2 + 0.04, 0.03);
    group.add(cap);
  }

  for (let i = 0; i < 5; i++) {
    const rx = -width / 2 + 0.14 + (i / 4) * (width - 0.28);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 6, 10), digitalEdgeMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(rx, height / 2 + 0.01, 0.03);
    group.add(ring);
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  // Lightweight single-quad holographic panel; its surface detail is baked into the texture.
  const clothGeo = new THREE.PlaneGeometry(width, height, 1, 1);
  const clothMat = new THREE.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    emissive: '#ffffff',
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.position.set(0, 0, 0.04);
  group.add(clothMesh);

  return { group, canvas, texture, clothMesh };
}

function buildRealisticWorkstation(
  x: number,
  z: number,
  rotationY: number,
  roleTitle: AgentRole | null,
  id: string,
  zone: DeskZone = 'pod'
): { group: THREE.Group; slot: DeskSlot } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;

  // Masa boyutu: Patron > Ekip Müdürü > İşçi
  const isBoss = zone === 'patron';
  const isManagerSeat = zone === 'mgr' || roleTitle === 'manager';
  const isLead = isBoss || zone === 'mgr';

  const deskW = isBoss ? 3.6 : zone === 'mgr' ? 2.6 : 2.3;
  const deskD = isBoss ? 1.6 : zone === 'mgr' ? 1.3 : 1.1;
  const deskH = 0.78;
  const baseSurfaceColor = isLead ? '#17243a' : '#1b2a40';
  const deskSurfaceMat = new THREE.MeshStandardMaterial({
    color: baseSurfaceColor,
    roughness: 0.34,
    metalness: 0.38,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.28,
    metalness: 0.8,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.25,
    metalness: 0.85,
  });
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.4,
    metalness: 0.45,
  });

  // Beveled Tabletop
  const top = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.075, deskD), deskSurfaceMat);
  top.position.y = deskH;
  top.castShadow = true;
  top.receiveShadow = true;
  top.userData = { deskId: id };
  group.add(top);

  const deskAccentMat = new THREE.MeshStandardMaterial({
    color: isLead ? '#a78bfa' : '#22d3ee',
    emissive: isLead ? '#7c3aed' : '#0891b2',
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.5,
  });
  const deskAccent = new THREE.Mesh(
    new THREE.BoxGeometry(deskW * 0.88, 0.014, 0.018),
    deskAccentMat
  );
  deskAccent.position.set(0, deskH - 0.027, deskD / 2 + 0.006);
  group.add(deskAccent);

  // Sleek Desk Pad Mat
  const deskPad = new THREE.Mesh(
    new THREE.BoxGeometry(isLead ? 1.55 : 1.15, 0.008, 0.48),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })
  );
  deskPad.position.set(0, deskH + 0.042, 0.14);
  deskPad.receiveShadow = true;
  group.add(deskPad);

  // Architectural A-frame metal legs
  const legGeo = new THREE.CylinderGeometry(0.032, 0.028, deskH, 10);
  const legOffsets = [
    [-deskW / 2 + 0.15, -deskD / 2 + 0.15],
    [deskW / 2 - 0.15, -deskD / 2 + 0.15],
    [-deskW / 2 + 0.15, deskD / 2 - 0.15],
    [deskW / 2 - 0.15, deskD / 2 - 0.15],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, steelMat);
    leg.position.set(lx, deskH / 2, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // Brushed aluminum monitor stand + ultrawide display
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.24), aluminumMat);
  standBase.position.set(0, deskH + 0.048, -deskD / 2 + 0.26);
  group.add(standBase);

  const standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.36, 12), aluminumMat);
  standNeck.position.set(0, deskH + 0.22, -deskD / 2 + 0.24);
  group.add(standNeck);

  const monW = isLead ? 1.56 : 1.14;
  const monH = isLead ? 0.74 : 0.6;
  const monitorBack = new THREE.Mesh(new THREE.BoxGeometry(monW + 0.06, monH + 0.06, 0.045), matteBlackMat);
  monitorBack.position.set(0, deskH + 0.54, -deskD / 2 + 0.25);
  monitorBack.castShadow = true;
  group.add(monitorBack);

  const { canvas: monitorCanvas, texture: monitorTexture } = createScreenCanvas();
  const screenMat = new THREE.MeshStandardMaterial({
    map: monitorTexture,
    emissive: new THREE.Color('#22d3ee'),
    emissiveMap: monitorTexture,
    emissiveIntensity: 0.8,
    roughness: 0.15,
    metalness: 0.1,
  });
  const monitorScreen = new THREE.Mesh(new THREE.PlaneGeometry(monW, monH), screenMat);
  monitorScreen.position.set(0, deskH + 0.54, -deskD / 2 + 0.276);
  group.add(monitorScreen);

  // Secondary vertical code monitor for Lead Desk
  if (isLead) {
    const sideBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.84, 0.04), matteBlackMat);
    sideBack.position.set(1.12, deskH + 0.56, -deskD / 2 + 0.38);
    sideBack.rotation.y = -0.38;
    sideBack.castShadow = true;
    group.add(sideBack);

    const sideGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.78),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    sideGlow.position.set(1.105, deskH + 0.56, -deskD / 2 + 0.404);
    sideGlow.rotation.y = -0.38;
    group.add(sideGlow);
  }

  // Mechanical Keyboard + Ergonomic Mouse
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.024, 0.2), matteBlackMat);
  kb.position.set(-0.04, deskH + 0.056, 0.14);
  group.add(kb);

  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.05, 6, 10), matteBlackMat);
  mouse.rotation.x = Math.PI / 2;
  mouse.position.set(0.4, deskH + 0.056, 0.15);
  group.add(mouse);

  // Ceramic Coffee Mug + Notebook
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.048, 0.115, 16),
    new THREE.MeshStandardMaterial({ color: isLead || isManagerSeat ? '#f59e0b' : '#f8fafc', roughness: 0.22 })
  );
  mug.position.set(-deskW / 2 + 0.3, deskH + 0.095, 0.15);
  mug.castShadow = true;
  group.add(mug);

  const notebook = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.02, 0.34),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
  );
  notebook.position.set(-deskW / 2 + 0.42, deskH + 0.05, -0.16);
  notebook.rotation.y = 0.18;
  group.add(notebook);

  // Architect Desk Lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.025, 16), steelMat);
  lampBase.position.set(deskW / 2 - 0.28, deskH + 0.05, -0.22);
  group.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 10), aluminumMat);
  lampStem.position.set(deskW / 2 - 0.28, deskH + 0.28, -0.22);
  group.add(lampStem);
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    emissive: '#fbbf24',
    emissiveIntensity: 0.65,
    metalness: 0.5,
    roughness: 0.35,
  });
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.14, 12), lampShadeMat);
  lampShade.position.set(deskW / 2 - 0.34, deskH + 0.48, -0.16);
  lampShade.rotation.z = 0.3;
  group.add(lampShade);

  // Realistic Ergonomic Mesh Office Chair with Armrests & 5-Star Base
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, deskD / 2 + 0.46);

  const chairFabric = new THREE.MeshStandardMaterial({
    color: isLead || isManagerSeat ? '#1e1b4b' : '#1e293b',
    roughness: 0.78,
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.52), chairFabric);
  seat.position.y = 0.46;
  seat.castShadow = true;
  chairGroup.add(seat);

  const backRest = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, isLead ? 0.78 : 0.6, 0.065),
    chairFabric
  );
  backRest.position.set(0, isLead ? 0.87 : 0.78, 0.23);
  backRest.rotation.x = -0.08;
  backRest.castShadow = true;
  chairGroup.add(backRest);

  // Armrests
  for (const side of [-1, 1]) {
    const armSupport = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.05), steelMat);
    armSupport.position.set(side * 0.29, 0.56, 0.04);
    chairGroup.add(armSupport);
    const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.32), matteBlackMat);
    armPad.position.set(side * 0.29, 0.67, 0.02);
    chairGroup.add(armPad);
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.38, 12), aluminumMat);
  pole.position.y = 0.24;
  chairGroup.add(pole);

  // 5-star caster legs
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const starLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.32), aluminumMat);
    starLeg.position.set(Math.sin(angle) * 0.14, 0.065, Math.cos(angle) * 0.14);
    starLeg.rotation.y = angle;
    chairGroup.add(starLeg);
  }
  group.add(chairGroup);

  // Masa adı tabelası — tüm masalarda iki yüzlü masaüstü tabela; yönetici masalarında ayrıca ön panel.
  // İçerik applyLayoutSettings() ile ayarlardaki masa adından çizilir; tıklanınca yeniden adlandırılır.
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 112;
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.anisotropy = 4;
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, toneMapped: false });
  const pickables: THREE.Object3D[] = [top];

  const tent = new THREE.Group();
  const tentW = isLead ? 1.15 : 0.98;
  const tentH = tentW * (112 / 512);
  const tentFront = new THREE.Mesh(new THREE.PlaneGeometry(tentW, tentH), plateMat);
  const tentBack = new THREE.Mesh(new THREE.PlaneGeometry(tentW, tentH), plateMat);
  tentBack.rotation.y = Math.PI;
  tent.add(tentFront, tentBack);
  tent.position.set(-deskW / 2 + tentW / 2 + 0.12, deskH + 0.04 + tentH / 2, deskD / 2 - 0.12);
  tentFront.userData = { deskId: id };
  tentBack.userData = { deskId: id };
  group.add(tent);
  pickables.push(tentFront, tentBack);


  // Subtle ambient floor status halo
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(deskW * 0.54, deskW * 0.59, 40),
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

  const seatOffset = new THREE.Vector3(0, 0, deskD / 2 + 0.42).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  const seatLocal = seatOffset.clone().add(new THREE.Vector3(x, 0, z));

  return {
    group,
    slot: {
      id,
      position: new THREE.Vector3(x, 0, z),
      rotationY,
      seatPosition: seatLocal,
      monitorScreen,
      monitorCanvas,
      monitorTexture,
      statusRing,
      lampShadeMat,
      lastPaintKey: '',
      roleTitle,
      zone,
      nameKey: id,
      plateCanvas,
      plateTex,
      pickables,
      group,
      seatOffset,
      topMat: deskSurfaceMat,
      baseSurfaceColor,
      lastTintKey: '',
    },
  };
}

/** Masayı yeni konuma taşır (koltuk konumu da güncellenir) */
function moveDesk(slot: DeskSlot, x: number, z: number): void {
  slot.group.position.set(x, 0, z);
  slot.position.set(x, 0, z);
  slot.seatPosition.copy(slot.seatOffset).add(slot.position);
}

/** Masa üstünü müdür/ekip rengine boyar (null = varsayılan yüzey rengi) */
function tintDesk(slot: DeskSlot, color: string | null): void {
  const key = color ?? 'base';
  if (slot.lastTintKey === key) return;
  slot.lastTintKey = key;
  slot.topMat.color.set(slot.baseSurfaceColor);
  if (color) slot.topMat.color.lerp(new THREE.Color(color), 0.62);
  const ring = slot.statusRing.material as THREE.MeshBasicMaterial;
  if (color) ring.color.set(color);
}

/** Masa adı tabelasını çizer */
function paintDeskPlate(slot: DeskSlot, name: string, color: string): void {
  const c = slot.plateCanvas;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.beginPath();
  ctx.roundRect(4, 4, c.width - 8, c.height - 8, 22);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(22, 26, 10, c.height - 52);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let size = 50;
  ctx.font = `bold ${size}px "Segoe UI", sans-serif`;
  while (ctx.measureText(name).width > c.width - 80 && size > 22) {
    size -= 2;
    ctx.font = `bold ${size}px "Segoe UI", sans-serif`;
  }
  ctx.fillText(name, 50, c.height / 2 + 2);
  slot.plateTex.needsUpdate = true;
}

/**
 * LEGO minifig tarzı karakter: sarı silindir kafa + saç parçası, trapez gövde,
 * blok bacaklar, C şeklinde eller. Eski gerçekçi insan modelinin yerini alır.
 */
function buildRealisticHuman(
  agentId: string,
  paletteIndex: number,
  roleTitle: AgentRole | null,
  characterType: CharacterType,
  style: CharacterStyle = 'classic'
): CharacterRig {
  const palette = AGENT_PALETTES[paletteIndex % AGENT_PALETTES.length];

  // Özel stil: Matrix ajanı / Jedi / Trooper (misafir karakterlerle aynı minifig modeli)
  if (style !== 'classic') {
    const built = buildAmbientActor(style);
    built.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.userData = { ...(mesh.userData ?? {}), agentId };
      }
    });
    return {
      root: built.root,
      bodyGroup: built.parts.bodyGroup,
      head: (built.parts.head ?? built.parts.bodyGroup) as THREE.Group,
      leftArm: (built.parts.leftArm ?? new THREE.Group()) as THREE.Group,
      rightArm: (built.parts.rightArm ?? new THREE.Group()) as THREE.Group,
      leftLeg: (built.parts.leftLeg ?? new THREE.Group()) as THREE.Group,
      rightLeg: (built.parts.rightLeg ?? new THREE.Group()) as THREE.Group,
      position: new THREE.Vector3(),
      target: new THREE.Vector3(),
      state: 'walking_to_desk',
      deskIndex: 0,
      loungeSpot: LOUNGE_SPOTS[paletteIndex % LOUNGE_SPOTS.length].clone(),
      celebrateUntil: 0,
      phaseOffset: paletteIndex * 1.7,
      accentHex: palette.accent,
      characterType,
      sitOffsetY: -0.11,
      patrolRoute: [],
      patrolSeg: 0,
      patrolProgress: 0,
      patrolTimer: 5 + Math.random() * 10,
    };
  }

  const root = new THREE.Group();
  root.userData = { agentId };

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isManager = roleTitle === 'manager';
  const isLead = isManager || roleTitle === 'generalManager';
  const isFemale = characterType === 'female';

  const plastic = (color: string, roughness = 0.35) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });

  const torsoMat = plastic(palette.shirt, 0.3);
  const legMat = plastic(palette.pants, 0.4);
  const yellowMat = plastic('#f6c40f', 0.28); // klasik LEGO sarısı
  const hairMat = plastic(palette.hair, 0.42);
  const accentMat = plastic(palette.accent, 0.25);
  const whiteMat = plastic('#f8fafc', 0.45);
  const faceMat = new THREE.MeshBasicMaterial({ color: '#111827' });

  // "Dijital" görünüm: karakter varyantı (0 klasik, 1 AR vizör, 2 kulaklık+anten, 3 parlak göz)
  const variant = paletteIndex % 4;
  const glowMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 1.25,
    roughness: 0.3,
    metalness: 0.1,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#22d3ee',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const tag = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { agentId };
    return mesh;
  };

  // ---- Gövde: LEGO trapezoid (4 kenarlı silindir, 45° döndürülüp kare prizma olur) ----
  const torsoGeo = new THREE.CylinderGeometry(0.34, 0.27, 0.52, 4, 1);
  const torso = tag(new THREE.Mesh(torsoGeo, torsoMat));
  torso.rotation.y = Math.PI / 4;
  torso.scale.set(1, 1, 0.62);
  torso.position.y = 0.97;
  bodyGroup.add(torso);

  // Gömlek baskısı: beyaz yaka + parlayan kravat (ön yüz -Z)
  const collar = tag(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.02), whiteMat));
  collar.position.set(0, 1.16, -0.178);
  bodyGroup.add(collar);
  const tie = tag(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.02), glowMat));
  tie.position.set(0, 1.03, -0.172);
  bodyGroup.add(tie);
  const knot = tag(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.02), glowMat));
  knot.position.set(0, 1.14, -0.176);
  bodyGroup.add(knot);

  // Dijital devre çizgileri (göğsün iki yanında ince neon şeritler)
  for (const sx of [-1, 1]) {
    const circuit = tag(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.015), cyanGlowMat));
    circuit.position.set(sx * 0.145, 1.0, -0.152);
    circuit.rotation.z = sx * 0.3;
    bodyGroup.add(circuit);
  }

  // Kalça bloğu
  const hips = tag(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.3), legMat));
  hips.position.y = 0.67;
  bodyGroup.add(hips);

  // Ekip müdürü rozeti
  if (isManager) {
    const pin = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 12), plastic('#fbbf24', 0.2)));
    pin.rotation.x = Math.PI / 2;
    pin.position.set(0.16, 1.07, -0.182);
    bodyGroup.add(pin);
  }

  // ---- Boyun + Kafa ----
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), yellowMat));
  neck.position.y = 1.27;
  bodyGroup.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.46, 0);
  bodyGroup.add(head);

  const skull = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.3, 24), yellowMat));
  head.add(skull);

  // Tepedeki LEGO sapı (stud)
  const stud = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 18), yellowMat));
  stud.position.y = 0.175;
  head.add(stud);

  // Yüz (ön -Z): varyanta göre klasik yüz veya dijital yüz
  if (variant === 1) {
    // AR vizör: parlayan cam şerit
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.105, 0.02), faceMat);
    visorFrame.position.set(0, 0.025, -0.166);
    head.add(visorFrame);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.07, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#0e7490',
        emissive: '#22d3ee',
        emissiveIntensity: 1.6,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    visor.position.set(0, 0.025, -0.172);
    head.add(visor);
  } else {
    const eyeMat = variant === 3 ? cyanGlowMat : faceMat;
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), eyeMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(sx * 0.062, 0.035, -0.172);
      head.add(eye);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 8, 18, Math.PI), faceMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.03, -0.168);
    head.add(smile);
  }

  // Dijital tip 2: kulaklık bandı, parlayan kulaklık ve anten
  if (variant === 2) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.016, 8, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.35 })
    );
    band.position.set(0, 0.05, 0);
    head.add(band);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 14), glowMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(-0.19, 0.03, 0);
    head.add(cup);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), plastic('#334155'));
    antenna.position.set(0.12, 0.24, 0.02);
    head.add(antenna);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
    tip.position.set(0.12, 0.33, 0.02);
    head.add(tip);
  }

  // Saç parçası
  const hairCap = tag(
    new THREE.Mesh(new THREE.SphereGeometry(0.196, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat)
  );
  hairCap.scale.set(1, 1.08, 1.05);
  hairCap.position.set(0, 0.045, 0.012);
  head.add(hairCap);

  if (isFemale) {
    const backHair = tag(new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), hairMat));
    backHair.scale.set(1.08, 1.55, 0.74);
    backHair.position.set(0, -0.09, 0.075);
    head.add(backHair);

    for (const side of [-1, 1] as const) {
      const lock = tag(
        new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.4, 16), hairMat)
      );
      lock.position.set(side * 0.15, -0.075, -0.025);
      lock.rotation.z = -side * 0.045;
      head.add(lock);

      const roundedEnd = tag(new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), hairMat));
      roundedEnd.position.set(side * 0.15, -0.27, -0.025);
      head.add(roundedEnd);
    }
  }

  // Müdür / Genel müdür: LEGO gözlük
  if (isLead) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.25, metalness: 0.5 });
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.01, 8, 18), frameMat);
      rim.position.set(sx * 0.066, 0.035, -0.176);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), frameMat);
    bridge.position.set(0, 0.042, -0.176);
    head.add(bridge);
  }

  // ---- Kollar: silindir kol + LEGO C-şekli el ----
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.31, 1.16, 0);

    const shoulder = tag(new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), torsoMat));
    armPivot.add(shoulder);

    const sleeve = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.36, 14), torsoMat));
    sleeve.position.set(side * 0.02, -0.2, -0.03);
    sleeve.rotation.x = -0.22;
    armPivot.add(sleeve);

    // Dijital bileklik: sağ kolda parlayan neon halka
    if (side === 1) {
      const wrist = tag(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.017, 8, 16), cyanGlowMat));
      wrist.rotation.x = Math.PI / 2;
      wrist.position.set(side * 0.02, -0.33, -0.06);
      armPivot.add(wrist);
    }

    // LEGO eli: yarım halka (C)
    const hand = tag(
      new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.03, 8, 14, Math.PI * 1.35), yellowMat)
    );
    hand.rotation.y = Math.PI / 2;
    hand.rotation.z = side === 1 ? Math.PI * 0.18 : Math.PI * 0.62;
    hand.position.set(side * 0.02, -0.42, -0.11);
    armPivot.add(hand);

    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // ---- Bacaklar: blok bacaklar (kalça pivotunda döner) ----
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, 0.62, 0);

    const limb = tag(new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.62, 0.3), legMat));
    limb.position.y = -0.31;
    legPivot.add(limb);

    // Ayak burnu (ön çıkıntı)
    const foot = tag(new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.1, 0.08), legMat));
    foot.position.set(0, -0.56, -0.185);
    legPivot.add(foot);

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
    state: 'walking_to_desk',
    deskIndex: 0,
    loungeSpot: LOUNGE_SPOTS[paletteIndex % LOUNGE_SPOTS.length].clone(),
    celebrateUntil: 0,
    phaseOffset: paletteIndex * 1.7,
    accentHex: palette.accent,
    characterType,
    sitOffsetY: -0.11,
    patrolRoute: [],
    patrolSeg: 0,
    patrolProgress: 0,
    patrolTimer: 5 + Math.random() * 10,
  };
}

// ═══════════════════════════════════════════════════════════════════
// Ara sıra ofisten geçen "misafir" karakterler (easter egg):
// Matrix ajanı, R2 tarzı droid, Jedi ve trooper benzeri LEGO minifigleri
// ═══════════════════════════════════════════════════════════════════

type AmbientKind = 'matrix' | 'droid' | 'jedi' | 'trooper';

interface AmbientParts {
  bodyGroup: THREE.Group;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
}

interface AmbientWalker {
  kind: AmbientKind;
  root: THREE.Group;
  parts: AmbientParts;
  path: THREE.Vector3[];
  seg: number;
  progress: number;
  speed: number;
  phase: number;
}

function buildAmbientActor(kind: AmbientKind): { root: THREE.Group; parts: AmbientParts } {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const plastic = (color: string, roughness = 0.35) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });
  const cast = (m: THREE.Mesh) => {
    m.castShadow = true;
    return m;
  };
  const box = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // ── R2 tarzı droid ──
  if (kind === 'droid') {
    const white = plastic('#f1f5f9', 0.3);
    const blue = plastic('#2563eb', 0.3);
    const dark = plastic('#1e293b', 0.4);

    const hull = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.52, 20), white));
    hull.position.y = 0.62;
    body.add(hull);
    for (const y of [0.48, 0.78]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 20), blue);
      band.position.y = y;
      body.add(band);
    }
    const dome = cast(
      new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), white)
    );
    dome.position.y = 0.88;
    body.add(dome);
    const domeRing = new THREE.Mesh(
      new THREE.SphereGeometry(0.213, 20, 8, 0, Math.PI * 2, 0.42, 0.2),
      blue
    );
    domeRing.position.y = 0.88;
    body.add(domeRing);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), dark);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.97, -0.195);
    body.add(lens);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    led.position.set(0, 0.97, -0.214);
    body.add(led);

    for (const sx of [-1, 1]) {
      const leg = cast(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.2), white));
      leg.position.set(sx * 0.26, 0.3, 0.02);
      body.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.28), plastic('#cbd5e1', 0.45));
      foot.position.set(sx * 0.26, 0.05, 0);
      body.add(foot);
    }
    const centerFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10), white);
    centerFoot.position.set(0, 0.19, 0.02);
    body.add(centerFoot);

    return { root, parts: { bodyGroup: body, head: dome } };
  }

  // ── Minifig tabanlı misafirler ──
  const cfg =
    kind === 'matrix'
      ? { torso: '#0b0f1a', legs: '#0b0f1a', arm: '#0b0f1a', head: '#f6c40f' }
      : kind === 'jedi'
        ? { torso: '#8a6b4f', legs: '#5b4636', arm: '#8a6b4f', head: '#f6c40f' }
        : { torso: '#f1f5f9', legs: '#f1f5f9', arm: '#f1f5f9', head: '#f1f5f9' };
  const torsoMat = plastic(cfg.torso, 0.32);
  const legMat = plastic(cfg.legs, 0.4);
  const armMat = plastic(cfg.arm, 0.32);
  const headMat = plastic(cfg.head, 0.3);
  const black = plastic('#111827', 0.4);
  const yellow = plastic('#f6c40f', 0.3);

  // Gövde (LEGO trapez)
  const torso = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.52, 4, 1), torsoMat));
  torso.rotation.y = Math.PI / 4;
  torso.scale.set(1, 1, 0.62);
  torso.position.y = 0.97;
  body.add(torso);
  const hips = cast(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.3), legMat));
  hips.position.y = 0.67;
  body.add(hips);

  // Ön baskı
  if (kind === 'matrix') {
    box(body, 0.2, 0.26, 0.02, plastic('#f8fafc', 0.4), 0, 1.03, -0.171);
    box(body, 0.06, 0.28, 0.02, black, 0, 1.02, -0.175);
  } else if (kind === 'jedi') {
    box(body, 0.16, 0.3, 0.02, plastic('#d6bd97', 0.5), 0, 1.0, -0.17);
    box(body, 0.47, 0.06, 0.02, plastic('#3f2f22', 0.5), 0, 0.84, -0.166);
  } else {
    box(body, 0.24, 0.06, 0.02, black, 0, 1.12, -0.173);
    box(body, 0.1, 0.05, 0.02, plastic('#38bdf8', 0.35), 0, 0.98, -0.171);
  }

  // Kafa
  const head = new THREE.Group();
  head.position.set(0, 1.46, 0);
  body.add(head);
  const skull = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.3, 24), headMat));
  head.add(skull);
  const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 18), headMat);
  stud.position.y = 0.175;
  head.add(stud);

  if (kind === 'matrix') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.196, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      plastic('#0b0f1a', 0.42)
    );
    hair.scale.set(1, 1.08, 1.05);
    hair.position.set(0, 0.045, 0.012);
    head.add(hair);
    // Güneş gözlüğü + tel
    box(head, 0.26, 0.06, 0.03, black, 0, 0.03, -0.172);
    box(head, 0.04, 0.02, 0.02, black, 0, 0.05, -0.172);
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 10, Math.PI * 1.4), black);
    wire.position.set(-0.19, 0, 0);
    wire.rotation.y = Math.PI / 2;
    head.add(wire);
  } else if (kind === 'jedi') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      plastic('#7c5a3a', 0.55)
    );
    hood.scale.set(1.02, 1.15, 1.05);
    hood.position.set(0, 0.05, 0.03);
    head.add(hood);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), black);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(sx * 0.062, 0.03, -0.172);
      head.add(eye);
    }
    box(head, 0.16, 0.07, 0.02, plastic('#7c5a3a', 0.5), 0, -0.09, -0.168);
  } else {
    // Trooper kaskı: siyah vizör + solunum deliği + kubbe
    box(head, 0.29, 0.075, 0.03, black, 0, 0.03, -0.171);
    box(head, 0.16, 0.05, 0.025, black, 0, -0.09, -0.17);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      plastic('#e2e8f0', 0.3)
    );
    dome.position.y = 0.06;
    head.add(dome);
  }

  // Kollar
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.31, 1.16, 0);
    const shoulder = cast(new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), armMat));
    armPivot.add(shoulder);
    const sleeve = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.36, 14), armMat));
    sleeve.position.set(side * 0.02, -0.2, -0.03);
    sleeve.rotation.x = -0.22;
    armPivot.add(sleeve);
    const handMat = kind === 'trooper' ? plastic('#f1f5f9', 0.3) : yellow;
    const hand = cast(
      new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 14, Math.PI * 1.35), handMat)
    );
    hand.rotation.y = Math.PI / 2;
    hand.position.set(side * 0.02, -0.42, -0.11);
    armPivot.add(hand);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Jedi ışık kılıcı (sağ elde, yukarı bakar)
  if (kind === 'jedi') {
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10),
      plastic('#cbd5e1', 0.25)
    );
    hilt.position.set(0.02, -0.4, -0.13);
    rightArm.add(hilt);
    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.8, 10),
      new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 2.2,
        roughness: 0.2,
      })
    );
    blade.position.set(0.02, 0.06, -0.13);
    rightArm.add(blade);
  }

  // Bacaklar
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, 0.62, 0);
    const limb = cast(new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.62, 0.3), legMat));
    limb.position.y = -0.31;
    legPivot.add(limb);
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.245, 0.1, 0.08),
      kind === 'trooper' ? plastic('#e2e8f0', 0.4) : legMat
    );
    foot.position.set(0, -0.56, -0.185);
    legPivot.add(foot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  return {
    root,
    parts: { bodyGroup: body, head, leftArm, rightArm, leftLeg, rightLeg },
  };
}

function buildFicusTree(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const planter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.24, 0.5, 16),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 })
  );
  planter.position.y = 0.25;
  planter.castShadow = true;
  g.add(planter);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.95 })
  );
  soil.position.y = 0.49;
  g.add(soil);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 0.85, 10),
    new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 })
  );
  trunk.position.y = 0.85;
  trunk.castShadow = true;
  g.add(trunk);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.24 + (i % 2) * 0.05, 12, 10),
      i % 2 === 0 ? leafMat1 : leafMat2
    );
    canopy.position.set(Math.cos(a) * 0.2, 1.2 + (i % 3) * 0.16, Math.sin(a) * 0.2);
    canopy.castShadow = true;
    g.add(canopy);
  }
  return g;
}

function buildLoungeSofa(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const fabric = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
  const accentPillow = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.8 });
  const woodLeg = new THREE.MeshStandardMaterial({ color: '#17243a', roughness: 0.42, metalness: 0.3 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.88), fabric);
  base.position.y = 0.3;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 0.22), fabric);
  back.position.set(0, 0.64, 0.33);
  back.castShadow = true;
  g.add(back);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.88), fabric);
    arm.position.set(sx * 0.96, 0.5, 0);
    arm.castShadow = true;
    g.add(arm);

    const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.18, 8), woodLeg);
    legF.position.set(sx * 0.92, 0.09, -0.34);
    g.add(legF);
    const legB = legF.clone();
    legB.position.z = 0.34;
    g.add(legB);
  }

  for (const sx of [-0.46, 0.46]) {
    const seatCush = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.68), cushionMat);
    seatCush.position.set(sx, 0.48, -0.06);
    g.add(seatCush);
  }

  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.12), accentPillow);
  pillow.position.set(-0.68, 0.66, 0.14);
  pillow.rotation.z = 0.18;
  g.add(pillow);

  return g;
}

function buildBookshelf(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.35 });
  const shelfWood = new THREE.MeshStandardMaterial({ color: '#17243a', roughness: 0.42, metalness: 0.32 });

  for (const sx of [-0.62, 0.62]) {
    const postF = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.2, 0.04), frameMat);
    postF.position.set(sx, 1.1, 0.22);
    g.add(postF);
    const postB = postF.clone();
    postB.position.z = -0.22;
    g.add(postB);
  }

  const bookColors = ['#0ea5e9', '#f59e0b', '#10b981', '#6366f1', '#f43f5e', '#e2e8f0'];
  for (let row = 0; row < 4; row++) {
    const sy = 0.35 + row * 0.52;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.04, 0.46), shelfWood);
    board.position.y = sy;
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);

    for (let b = 0; b < 6; b++) {
      const bh = 0.22 + ((row + b) % 3) * 0.05;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, bh, 0.24),
        new THREE.MeshStandardMaterial({ color: bookColors[(row * 3 + b) % bookColors.length], roughness: 0.65 })
      );
      book.position.set(-0.44 + b * 0.16, sy + 0.02 + bh / 2, 0);
      book.castShadow = true;
      g.add(book);
    }
  }
  return g;
}

export const Office3DScene: React.FC<Props> = ({
  session,
  now,
  selected,
  onSelect,
  locale,
  settings,
  detectedProcesses,
  onRenameDesk,
  onRenameSection,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const bubbleRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const handlesRef = useRef<ThemeSceneHandles | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const [ecoMode, setEcoMode] = useState(false);
  const cameraModeRef = useRef<CameraMode>('isometric');
  const ecoModeRef = useRef(false);
  const sessionRef = useRef<SessionState>(session);
  const settingsRef = useRef<OfficeSettings>(settings);
  const detectedProcessesRef = useRef<DetectedAiProcess[]>([]);
  const patrollingRef = useRef<Set<string>>(new Set());
  const onSelectRef = useRef(onSelect);
  const onRenameDeskRef = useRef(onRenameDesk);
  onRenameDeskRef.current = onRenameDesk;
  const onRenameSectionRef = useRef(onRenameSection);
  onRenameSectionRef.current = onRenameSection;
  const commitRename = (key: string, value: string) => {
    if (key.startsWith('section:')) onRenameSectionRef.current?.(key.slice(8), value);
    else onRenameDesk?.(key, value);
  };
  const layoutApplyRef = useRef<(() => void) | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ key: string; value: string; x: number; y: number } | null>(null);
  const [serverRepairNotice, setServerRepairNotice] = useState<{
    status: 'repairing' | 'complete' | 'unavailable';
    technicians: string[];
  } | null>(null);

  // Bölüm / masa adı ayarları değişince 3D tabelaları yeniden çiz
  useEffect(() => {
    layoutApplyRef.current?.();
  }, [
    settings.teamSections,
    settings.deskNames,
    settings.mgmtSectionName,
    settings.mgrSectionName,
    settings.managerTeams,
    settings.managerProfiles,
  ]);
  const knownAgentIdsRef = useRef<Set<string>>(new Set());

  sessionRef.current = session;
  settingsRef.current = settings;
  detectedProcessesRef.current = detectedProcesses;
  onSelectRef.current = onSelect;
  cameraModeRef.current = cameraMode;
  ecoModeRef.current = ecoMode;

  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.dirLight.castShadow = !ecoMode;
    h.renderer.shadowMap.enabled = !ecoMode;
    h.renderer.setPixelRatio(ecoMode ? 1 : Math.min(window.devicePixelRatio, 1.25));
  }, [ecoMode]);

  const isLight = settings.theme === 'light';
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

  // Live reactive updates to 3D theme, office sign, country flag, and 2-color banner without rebuilding WebGL!
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    const light = settings.theme === 'light';

    // Scene atmosphere & lighting
    h.scene.background = new THREE.Color(light ? '#e8eff7' : '#050914');
    h.scene.fog = new THREE.FogExp2(light ? '#e8eff7' : '#050914', light ? 0.014 : 0.028);

    h.hemiLight.color.set(light ? '#ffffff' : '#c7d2fe');
    h.hemiLight.groundColor.set(light ? '#cbd5e1' : '#101a2b');
    h.hemiLight.intensity = light ? 1.2 : 0.72;

    h.dirLight.color.set(light ? '#e0f2fe' : '#dbeafe');
    h.dirLight.intensity = light ? 1.75 : 1.05;

    h.fillLight.color.set(light ? '#38bdf8' : '#22d3ee');
    h.fillLight.intensity = light ? 0.42 : 0.72;
    for (const accent of h.studioAccentMats) {
      accent.emissiveIntensity = light ? 0.22 : 0.58;
    }

    // Materials & procedural textures
    const nextFloor = createStudioFloorTexture(light);
    h.floorMat.map?.dispose();
    h.floorMat.map = nextFloor;
    h.floorMat.needsUpdate = true;

    h.wallMat.color.set(light ? '#e4ebf3' : '#101a2b');

    const nextRug = createRugTexture(light);
    h.rugMat.map?.dispose();
    h.rugMat.map = nextRug;
    h.rugMat.needsUpdate = true;

    const nextSky = createSkylineWindowTexture(light);
    h.skyMat.map?.dispose();
    h.skyMat.map = nextSky;
    h.skyMat.needsUpdate = true;

    for (const pm of h.pendantMats) {
      pm.emissiveIntensity = light ? 0.45 : 1.1;
    }
    for (const lm of h.lampShadeMats) {
      lm.emissiveIntensity = light ? 0.25 : 0.85;
    }

    // Wall sign, clock, country flag, 2-color banner
    paintWallSign(
      h.signCanvas,
      h.signTex,
      settings.officeName,
      light,
      settings.officeSubtitle.trim() || t(locale, 'brandSubtitle')
    );
    paintLiveWallClock(h.clockCanvas, h.clockTex, light);

    if (settings.countryFlag === 'NONE') {
      h.countryFlagGroup.visible = false;
    } else {
      h.countryFlagGroup.visible = true;
      paintCountryFlag(h.countryFlagCanvas, h.countryFlagTex, settings.countryFlag);
    }

    paintDualColorBanner(h.bannerCanvas, h.bannerTex, settings.bannerColor1, settings.bannerColor2);
  }, [
    settings.theme,
    settings.officeName,
    settings.officeSubtitle,
    settings.countryFlag,
    settings.bannerColor1,
    settings.bannerColor2,
    locale,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = settingsRef.current;
    const initLight = initial.theme === 'light';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initLight ? '#e8eff7' : '#050914');
    scene.fog = new THREE.FogExp2(initLight ? '#e8eff7' : '#050914', initLight ? 0.014 : 0.028);

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(11.8, 10.2, 13.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
    });
    renderer.setSize(width, height);
    // Cap pixel ratio to 1.25x for crisp visuals at 3x lower GPU fill-rate on HiDPI laptops
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.minDistance = 4.8;
    controls.maxDistance = 28;
    controls.target.set(0, 0.85, 0.2);

    // Lightweight, clean 3-light architectural rig (zero per-desk PointLights!)
    const hemiLight = new THREE.HemisphereLight(
      initLight ? '#ffffff' : '#c7d2fe',
      initLight ? '#cbd5e1' : '#101a2b',
      initLight ? 1.3 : 0.86
    );
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(
      initLight ? '#e0f2fe' : '#dbeafe',
      initLight ? 1.75 : 1.1
    );
    dirLight.position.set(10, 16, 9);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 40;
    dirLight.shadow.camera.left = -12;
    dirLight.shadow.camera.right = 12;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -12;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.PointLight(
      initLight ? '#38bdf8' : '#22d3ee',
      initLight ? 0.42 : 0.72,
      26
    );
    fillLight.position.set(-6.5, 4.8, -4);
    scene.add(fillLight);

    // Modular studio floor slab (dynamically expandable along +Z as more agents join!)
    const BASE_WIDTH = 18.2;
    const BASE_DEPTH = 14.2;
    const BACK_WALL_Z = -7.1;

    const slabBase = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_WIDTH + 0.4, 0.44, BASE_DEPTH + 0.4),
      new THREE.MeshStandardMaterial({
        color: initLight ? '#cbd5e1' : '#080e19',
        roughness: 0.62,
        metalness: 0.28,
      })
    );
    slabBase.position.y = -0.23;
    slabBase.receiveShadow = true;
    scene.add(slabBase);

    const floorMat = new THREE.MeshStandardMaterial({
      map: createStudioFloorTexture(initLight),
      roughness: 0.42,
      metalness: 0.28,
    });
    const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(BASE_WIDTH, BASE_DEPTH), floorMat);
    floorTop.rotation.x = -Math.PI / 2;
    floorTop.receiveShadow = true;
    scene.add(floorTop);

    // Zoned studio floor insets
    const rugMat = new THREE.MeshStandardMaterial({
      map: createRugTexture(initLight),
      roughness: 0.62,
      metalness: 0.14,
    });
    const execRug = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.02, 3.3), rugMat);
    execRug.position.set(0, 0.01, -4.95);
    execRug.receiveShadow = true;
    scene.add(execRug);

    const loungeRugMat = rugMat;
    const loungeRug = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.02, 4.0), loungeRugMat);
    loungeRug.position.set(-5.8, 0.01, 4.0);
    loungeRug.receiveShadow = true;
    scene.add(loungeRug);

    // Architectural Back Wall & Expandable Left Wall with Baseboards
    const wallMat = new THREE.MeshStandardMaterial({
      color: initLight ? '#e4ebf3' : '#101a2b',
      roughness: 0.72,
      metalness: 0.1,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH + 0.2, 4.5, 0.28), wallMat);
    backWall.position.set(0, 2.25, BACK_WALL_Z);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.5, BASE_DEPTH + 0.2), wallMat);
    leftWall.position.set(-9.1, 2.25, 0);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    // Baseboard trim
    const trimMat = new THREE.MeshStandardMaterial({
      color: initLight ? '#64748b' : '#17243a',
      roughness: 0.4,
      metalness: 0.45,
    });
    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH, 0.14, 0.05), trimMat);
    trimBack.position.set(0, 0.07, -6.94);
    scene.add(trimBack);
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, BASE_DEPTH), trimMat);
    trimLeft.position.set(-8.94, 0.07, 0);
    scene.add(trimLeft);

    const studioAccentMats: THREE.MeshStandardMaterial[] = [];
    const backGuideMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: initLight ? 0.22 : 0.58,
      roughness: 0.3,
      metalness: 0.45,
    });
    const backGuide = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_WIDTH * 0.96, 0.018, 0.025),
      backGuideMat
    );
    backGuide.position.set(0, 0.17, -6.9);
    scene.add(backGuide);
    studioAccentMats.push(backGuideMat);

    const sideGuideMat = new THREE.MeshStandardMaterial({
      color: '#a78bfa',
      emissive: '#7c3aed',
      emissiveIntensity: initLight ? 0.16 : 0.42,
      roughness: 0.3,
      metalness: 0.45,
    });
    const sideGuide = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.018, BASE_DEPTH * 0.94),
      sideGuideMat
    );
    sideGuide.position.set(-8.9, 0.17, 0);
    scene.add(sideGuide);
    studioAccentMats.push(sideGuideMat);

    // Panoramik deniz + güneş manzaralı cam pencere (sol duvar, ön bölüm)
    const skyMat = new THREE.MeshBasicMaterial({ map: createSkylineWindowTexture(initLight), toneMapped: false });
    const skyBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.55), skyMat);
    skyBackdrop.rotation.y = Math.PI / 2;
    skyBackdrop.position.set(-8.92, 2.35, 2.4);
    scene.add(skyBackdrop);

    const mullionMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.8,
      roughness: 0.25,
    });
    // Outer frame + vertical window mullions
    const winTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 5.75), mullionMat);
    winTop.position.set(-8.9, 3.65, 2.4);
    const winBot = winTop.clone();
    winBot.position.y = 1.05;
    scene.add(winTop, winBot);

    for (const wz of [-0.42, 1.46, 3.34, 5.22]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.65, 0.08), mullionMat);
      bar.position.set(-8.9, 2.35, wz);
      scene.add(bar);
    }

    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.55),
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.12,
        roughness: 0.1,
        metalness: 0.25,
      })
    );
    glassPane.rotation.y = Math.PI / 2;
    glassPane.position.set(-8.86, 2.35, 2.4);
    scene.add(glassPane);

    // Suspended Ceiling Linear LED Pendant Lights
    const pendantMats: THREE.MeshStandardMaterial[] = [];
    for (const [lightIndex, [px, pz]] of [
      [-1.9, -4.6],
      [1.9, -4.6],
      [6.3, -2.4],
      [-0.9, 2.5],
      [5.0, 2.5],
    ].entries()) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.18), mullionMat);
      housing.position.set(px, 4.3, pz);
      scene.add(housing);
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: lightIndex % 2 === 0 ? '#22d3ee' : '#a78bfa',
        emissiveIntensity: initLight ? 0.38 : 0.95,
      });
      pendantMats.push(diffuserMat);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.03, 0.14), diffuserMat);
      diffuser.position.set(px, 4.25, pz);
      scene.add(diffuser);
    }

    // Customizable Illuminated Office Wall Sign (Center Back Wall)
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 640;
    signCanvas.height = 124;
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    paintWallSign(
      signCanvas,
      signTex,
      initial.officeName,
      initLight,
      initial.officeSubtitle.trim() || t(initial.locale, 'brandSubtitle')
    );

    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(5.76, 1.22, 0.08), mullionMat);
    signFrame.position.set(0, 3.15, -6.92);
    scene.add(signFrame);

    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.08),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.95,
        roughness: 0.25,
      })
    );
    signMesh.position.set(0, 3.15, -6.87);
    scene.add(signMesh);

    // Hanging Country Flag (Left of Sign on Back Wall) — Configurable in Settings!
    const countryFlag = buildHangingFlag(2.55, 1.7, 480, 320);
    countryFlag.group.position.set(-5.15, 2.85, -6.92);
    countryFlag.group.visible = initial.countryFlag !== 'NONE';
    if (initial.countryFlag !== 'NONE') {
      paintCountryFlag(countryFlag.canvas, countryFlag.texture, initial.countryFlag);
    }
    scene.add(countryFlag.group);

    // Hanging Dual-Color Custom Flag (Right of Sign on Back Wall) — Configurable with 2 HEX Colors!
    const dualBanner = buildHangingFlag(2.55, 1.7, 480, 320);
    dualBanner.group.position.set(4.9, 2.85, -6.92);
    paintDualColorBanner(
      dualBanner.canvas,
      dualBanner.texture,
      initial.bannerColor1,
      initial.bannerColor2
    );
    scene.add(dualBanner.group);

    // Live Analog Wall Clock (between Back Wall edge & Window)
    const clockCanvas = document.createElement('canvas');
    clockCanvas.width = 256;
    clockCanvas.height = 256;
    const clockTex = new THREE.CanvasTexture(clockCanvas);
    clockTex.colorSpace = THREE.SRGBColorSpace;
    paintLiveWallClock(clockCanvas, clockTex, initLight);

    const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 28), mullionMat);
    clockBody.rotation.z = Math.PI / 2;
    clockBody.position.set(-8.91, 3.2, -5.55);
    scene.add(clockBody);

    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 28),
      new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.2 })
    );
    clockFace.rotation.y = Math.PI / 2;
    clockFace.position.set(-8.87, 3.2, -5.55);
    scene.add(clockFace);

    // Architecture Whiteboard on Left Wall (rear section)
    const wbTex = createWhiteboardTexture();
    const wbFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 3.1), mullionMat);
    wbFrame.position.set(-8.91, 2.1, -2.7);
    scene.add(wbFrame);

    const wbFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.96, 1.72),
      new THREE.MeshStandardMaterial({ map: wbTex, roughness: 0.22 })
    );
    wbFace.rotation.y = Math.PI / 2;
    wbFace.position.set(-8.86, 2.1, -2.7);
    scene.add(wbFace);

    // The back-right wall becomes a compact, glass-fronted data-core service bay.
    const serverWallFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.82, 1.32, 0.12),
      new THREE.MeshStandardMaterial({ color: '#101c2c', roughness: 0.34, metalness: 0.78 })
    );
    serverWallFrame.position.set(7.65, 3.48, -6.65);
    serverWallFrame.castShadow = true;
    scene.add(serverWallFrame);

    const serverScreenCanvas = document.createElement('canvas');
    serverScreenCanvas.width = 768;
    serverScreenCanvas.height = 320;
    const serverScreenTexture = new THREE.CanvasTexture(serverScreenCanvas);
    const paintServerScreen = (status: 'ready' | 'repairing' | 'complete' | 'unavailable') => {
      const ctx = serverScreenCanvas.getContext('2d');
      if (!ctx) return;
      const accent =
        status === 'repairing' ? '#fbbf24' : status === 'unavailable' ? '#fb7185' : '#34d399';
      const label =
        status === 'repairing'
          ? 'MAINTENANCE IN PROGRESS'
          : status === 'complete'
            ? 'SERVICE SEQUENCE COMPLETE'
            : status === 'unavailable'
              ? 'NO TECHNICIAN AVAILABLE'
              : 'SYSTEM NOMINAL';
      ctx.fillStyle = '#07111f';
      ctx.fillRect(0, 0, 768, 320);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 20; x < 768; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 320);
        ctx.stroke();
      }
      for (let y = 16; y < 320; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(768, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#67e8f9';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText('AI DATA CORE', 28, 44);
      ctx.fillStyle = accent;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(label, 28, 88);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(28, 142);
      for (let x = 28; x <= 735; x += 8) {
        const y = 195 + Math.sin(x * 0.035) * (status === 'repairing' ? 38 : 18);
        if (x === 28) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText('CLICK THE RACK TO RUN A MAINTENANCE SIMULATION', 28, 286);
      serverScreenTexture.needsUpdate = true;
    };
    paintServerScreen('ready');
    const serverScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.52, 1.02),
      new THREE.MeshBasicMaterial({ map: serverScreenTexture, toneMapped: false })
    );
    serverScreen.position.set(7.65, 3.48, -6.575);
    scene.add(serverScreen);

    const serverWallRailMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: initLight ? 0.28 : 0.72,
      roughness: 0.28,
      metalness: 0.65,
    });
    for (const x of [6.18, 9.12]) {
      const wallRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 1.65, 0.04),
        serverWallRailMat
      );
      wallRail.position.set(x, 3.48, -6.61);
      scene.add(wallRail);
    }
    const serverTopRail = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 0.025, 0.04),
      serverWallRailMat
    );
    serverTopRail.position.set(7.65, 4.25, -6.61);
    scene.add(serverTopRail);

    // Server rack with clickable service surface and live status LEDs.
    const serverGroup = new THREE.Group();
    serverGroup.position.set(7.65, 0, -5.75);
    const rackBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 2.75, 1.05),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.78 })
    );
    rackBody.position.y = 1.375;
    rackBody.castShadow = true;
    serverGroup.add(rackBody);

    const serverLeds: THREE.Mesh[] = [];
    for (let row = 0; row < 6; row++) {
      const slotBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.26, 0.04),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7 })
      );
      slotBar.position.set(0, 0.44 + row * 0.37, 0.53);
      serverGroup.add(slotBar);
      for (let col = 0; col < 2; col++) {
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.036, 8, 8),
          new THREE.MeshBasicMaterial({ color: col === 0 ? '#22d3ee' : '#34d399' })
        );
        led.position.set(-0.45 + col * 0.14, 0.44 + row * 0.37, 0.56);
        serverGroup.add(led);
        serverLeds.push(led);
      }
    }
    scene.add(serverGroup);

    // Bookshelf against back wall left-corner
    scene.add(buildBookshelf(-7.5, -6.55));

    // Coffee Lounge Corner: Modern Espresso Bar + Plush Sofa + Rising Steam Particles
    const coffeeGroup = new THREE.Group();
    coffeeGroup.position.set(-7.8, 0, 3.3);
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.92, 2.3),
      new THREE.MeshStandardMaterial({ color: '#17243a', roughness: 0.42, metalness: 0.32 })
    );
    counter.position.y = 0.46;
    counter.castShadow = true;
    counter.receiveShadow = true;
    coffeeGroup.add(counter);

    const marbleTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.06, 2.38),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.18, metalness: 0.08 })
    );
    marbleTop.position.y = 0.94;
    coffeeGroup.add(marbleTop);

    const espresso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.52),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 })
    );
    espresso.position.set(0, 1.2, -0.45);
    espresso.castShadow = true;
    coffeeGroup.add(espresso);

    const coffeeCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.05, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 })
    );
    coffeeCup.position.set(0.26, 1.03, 0.15);
    coffeeGroup.add(coffeeCup);
    scene.add(coffeeGroup);

    // Rising Coffee Steam Particles
    const steamPuffs: SteamPuff[] = [];
    const steamGeo = new THREE.SphereGeometry(0.055, 8, 8);
    for (let i = 0; i < 6; i++) {
      const puffMat = new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.25,
      });
      const mesh = new THREE.Mesh(steamGeo, puffMat);
      mesh.position.set(-7.54, 1.15 + i * 0.12, 3.45);
      scene.add(mesh);
      steamPuffs.push({
        mesh,
        age: i / 6,
        offsetX: (i % 2 === 0 ? 1 : -1) * 0.03,
        offsetZ: ((i + 1) % 2 === 0 ? 1 : -1) * 0.02,
      });
    }

    // Modern Lounge Sofa & Coffee Table
    scene.add(buildLoungeSofa(-5.3, 5.7));

    // Office Ficus Trees
    scene.add(buildFicusTree(-8.1, -5.8));
    scene.add(buildFicusTree(8.1, 5.5));
    scene.add(buildFicusTree(5.7, -6.1));

    // Floating Holographic Coordination Orb above Boss Desk
    const holoOrb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 1),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        wireframe: true,
        transparent: true,
        opacity: 0.65,
      })
    );
    holoOrb.position.set(0, 2.3, -4.15);
    scene.add(holoOrb);

    // ─── Ofis Yerleşimi: 4 net bölüm ───
    // Bölüm 1 · Yönetim      → Patron ve Direktör masaları YAN YANA (arka duvar önünde, odaya bakar)
    // Bölüm 2 · Genel Müdürlük → sağ arka köşe
    // Bölüm 3 / 4 · Ajan Adaları → 4'er masalık birleşik adalar (toplam 8 masa)
    // Kapasite dolunca öne doğru yeni bir sıra (2 ada = 8 masa) otomatik açılır.
    const desks: DeskSlot[] = [];
    const lampShadeMats: THREE.MeshStandardMaterial[] = [];
    let currentExtraRows = 0;

    const addWorkstationToScene = (cfg: {
      x: number;
      z: number;
      rot: number;
      roleTitle: AgentRole | null;
      id: string;
      zone: DeskZone;
    }) => {
      const { group, slot } = buildRealisticWorkstation(cfg.x, cfg.z, cfg.rot, cfg.roleTitle, cfg.id, cfg.zone);
      slot.lampShadeMat.emissiveIntensity = settingsRef.current.theme === 'light' ? 0.25 : 0.85;
      scene.add(group);
      desks.push(slot);
      lampShadeMats.push(slot.lampShadeMat);
    };

    // Zemin bölge çerçevesi (yarı saydam renkli alan + ince kenar çizgisi)
    const addZoneFloor = (cx: number, cz: number, w: number, d: number, color: string, parent: THREE.Object3D = scene) => {
      const tileMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.06, depthWrite: false });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tileMat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(cx, 0.024, cz);
      parent.add(tile);
      const edgeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false });
      const t = 0.05;
      const edges: Array<[number, number, number, number]> = [
        [cx, cz - d / 2, w, t],
        [cx, cz + d / 2, w, t],
        [cx - w / 2, cz, t, d],
        [cx + w / 2, cz, t, d],
      ];
      for (const [ex, ez, ew, ed] of edges) {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(ew, ed), edgeMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(ex, 0.028, ez);
        parent.add(strip);
      }
      return { tileMat, edgeMat, tile };
    };

    // Zemine yatırılmış, ışıktan etkilenmeyen okunaklı bölüm etiketi
    const paintFloorLabel = (
      canvas: HTMLCanvasElement,
      tex: THREE.CanvasTexture,
      title: string,
      sub: string,
      color: string
    ) => {
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, 1024, 190);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.beginPath();
      ctx.roundRect(6, 6, 1012, 178, 36);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(80, 95, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';
      let size = 64;
      ctx.font = `bold ${size}px "Segoe UI", "JetBrains Mono", sans-serif`;
      while (ctx.measureText(title).width > 860 && size > 30) {
        size -= 2;
        ctx.font = `bold ${size}px "Segoe UI", "JetBrains Mono", sans-serif`;
      }
      ctx.fillText(title, 130, sub ? 72 : 96);
      if (sub) {
        ctx.fillStyle = color;
        ctx.font = '600 38px "Segoe UI", "JetBrains Mono", sans-serif';
        ctx.fillText(sub, 132, 138);
      }
      tex.needsUpdate = true;
    };

    const floorLabelMeshes: THREE.Mesh[] = [];
    const addFloorLabel = (
      x: number,
      z: number,
      title: string,
      sub: string,
      color: string,
      width = 3.8,
      parent: THREE.Object3D = scene,
      labelKey?: string
    ) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 190;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(width, width * (190 / 1024)),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
      );
      label.rotation.x = -Math.PI / 2;
      label.position.set(x, 0.035, z);
      parent.add(label);
      if (labelKey) {
        label.userData = { labelKey };
        floorLabelMeshes.push(label);
      }
      paintFloorLabel(canvas, tex, title, sub, color);
      return { canvas, tex, mesh: label };
    };

    // Alçak cam bölme (bölümleri görsel olarak ayırır, görüşü kapatmaz)
    const partitionGlassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.14,
      roughness: 0.05,
      metalness: 0.2,
      depthWrite: false,
    });
    const addGlassPartition = (x1: number, x2: number, z: number, accent: string, h = 1.05) => {
      const len = x2 - x1;
      const cx = (x1 + x2) / 2;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.04), partitionGlassMat);
      glass.position.set(cx, h / 2, z);
      scene.add(glass);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.05, 0.08), mullionMat);
      rail.position.set(cx, h, z);
      scene.add(rail);
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.025, 0.05),
        new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
      );
      glow.position.set(cx, 0.06, z);
      scene.add(glow);
    };

    // Adalar arası bitkili saksı ayırıcı
    const addPlanterDivider = (x: number, z: number, length = 3.6, parent: THREE.Object3D = scene) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.46, length),
        new THREE.MeshStandardMaterial({ color: '#17243a', roughness: 0.48, metalness: 0.24 })
      );
      box.position.set(x, 0.23, z);
      box.castShadow = true;
      parent.add(box);
      const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
      const count = Math.max(3, Math.round(length / 0.75));
      for (let i = 0; i < count; i++) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), leafMat);
        bush.position.set(x, 0.62, z - length / 2 + 0.4 + (i * (length - 0.8)) / Math.max(1, count - 1));
        bush.castShadow = true;
        parent.add(bush);
      }
    };

    const addPendant = (px: number, pz: number, len = 2.6, parent: THREE.Object3D = scene) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.18), mullionMat);
      housing.position.set(px, 4.3, pz);
      parent.add(housing);
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: pendantMats.length % 2 === 0 ? '#22d3ee' : '#a78bfa',
        emissiveIntensity: settingsRef.current.theme === 'light' ? 0.38 : 0.95,
      });
      pendantMats.push(diffuserMat);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.03, 0.14), diffuserMat);
      diffuser.position.set(px, 4.25, pz);
      parent.add(diffuser);
    };

    // ═══ Ofis düzeni ═══
    //  Arka  : tek Patron masası (odaya bakar)
    //  Önünde: açık her CMD penceresi (Hermes / Codex / Claude...) için bir Ekip Müdürü masası, ekip renginde
    //  Arkada: işçi ofisi — 4 masalık adalar; her ada bağlı olduğu müdürün renginde
    const PATRON_COLOR = '#f59e0b';
    addWorkstationToScene({ x: 0, z: -4.6, rot: Math.PI, roleTitle: null, id: LEAD_DESK_KEYS.patron, zone: 'patron' });
    addZoneFloor(0, -4.95, 8.2, 3.6, PATRON_COLOR);
    addGlassPartition(-4.1, -0.9, -2.95, PATRON_COLOR);
    addGlassPartition(0.9, 4.1, -2.95, PATRON_COLOR);
    const mgmtLabel = addFloorLabel(0, -3.4, 'Patron', '', PATRON_COLOR, 3.2, scene, 'patron');

    // ── Ekip Müdürleri (Patronun önünde) — 5'ten fazla müdürde 2. sıra açılır ──
    const MGR_ROW_Z = -0.95;
    const MGR_ROW_GAP = 2.7; // 2. sıranın 1. sıraya uzaklığı
    const MGR_PER_ROW = 5;
    const mgrDeskIdxs: number[] = [];
    const mgrZone = addZoneFloor(0, MGR_ROW_Z - 0.35, 16.6, 2.9, '#94a3b8');
    mgrZone.tileMat.opacity = 0.035;
    const mgrRow2Area = new THREE.Group();
    scene.add(mgrRow2Area);
    const mgrZone2 = addZoneFloor(0, MGR_ROW_Z + MGR_ROW_GAP - 0.1, 16.6, 2.5, '#94a3b8', mgrRow2Area);
    mgrZone2.tileMat.opacity = 0.035;
    mgrRow2Area.visible = false;
    const mgrLabel = addFloorLabel(0, MGR_ROW_Z + 1.05, 'Ekip Müdürleri', '', '#e2e8f0', 3.6, scene, 'mgr');
    const managerSlotX = (i: number, n: number) => {
      const spacing = n <= 4 ? 3.4 : 3.1;
      return (i - (n - 1) / 2) * spacing;
    };
    let mgrLayoutCount = -1;
    const ensureManagerDesks = (n: number) => {
      const want = Math.max(1, n);
      while (mgrDeskIdxs.length < want) {
        const k = mgrDeskIdxs.length;
        mgrDeskIdxs.push(desks.length);
        addWorkstationToScene({ x: 0, z: MGR_ROW_Z, rot: Math.PI, roleTitle: 'manager', id: `desk-mgr-${k}`, zone: 'mgr' });
      }
      if (mgrLayoutCount === want) return;
      mgrLayoutCount = want;
      const twoRows = want > MGR_PER_ROW;
      const row1 = twoRows ? Math.ceil(want / 2) : want;
      const row2 = want - row1;
      mgrDeskIdxs.forEach((di, i) => {
        const d = desks[di];
        d.group.visible = i < want;
        if (i >= want) moveDesk(d, 0, -30); // kullanılmayan müdür masası sahne dışına
        else if (i < row1) moveDesk(d, managerSlotX(i, row1), MGR_ROW_Z);
        else moveDesk(d, managerSlotX(i - row1, row2), MGR_ROW_Z + MGR_ROW_GAP);
      });
      mgrRow2Area.visible = twoRows;
      // Bölüm etiketi müdürlerin önünde; 2 sırada en öndeki sıranın önüne geçer
      mgrLabel.mesh.position.z = MGR_ROW_Z + 1.05 + (twoRows ? MGR_ROW_GAP + 0.15 : 0);
      setPodShift(twoRows ? MGR_ROW_GAP + 0.6 : 0);
    };

    // ── İşçi adaları: 4 masa birleşik (2 karşılıklı x 2 yan yana) ──
    interface PodSlot {
      label: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: THREE.Mesh };
      tileMat: THREE.MeshBasicMaterial;
      edgeMat: THREE.MeshBasicMaterial;
      stripMat: THREE.MeshBasicMaterial;
      deskIdxs: number[];
      /** Bu adanın bağlı olduğu ekip (müdür) — -1: boş ada */
      team: number;
      /** Ekibin kaçıncı adası (0 tabanlı) — masa numaraları için */
      teamPodNo: number;
    }
    const podSlots: PodSlot[] = [];
    let podCount = 0;
    // İşçi ofisi tek grup: 2. müdür sırası açılınca hepsi birlikte geriye kayar
    const podArea = new THREE.Group();
    scene.add(podArea);
    let podShift = 0;
    const podDeskBase = new Map<number, { x: number; z: number }>();
    const addPod = (cx: number, cz: number) => {
      const podNo = podCount++;
      const color = '#64748b';
      const firstDesk = desks.length;
      const offsets: Array<[number, number, number]> = [
        [-1.175, 0.55, 0],
        [1.175, 0.55, 0],
        [-1.175, -0.55, Math.PI],
        [1.175, -0.55, Math.PI],
      ];
      offsets.forEach(([dx, dz, rot], i) => {
        podDeskBase.set(desks.length, { x: cx + dx, z: cz + dz });
        addWorkstationToScene({ x: cx + dx, z: cz + dz + podShift, rot, roleTitle: null, id: `desk-pod${podNo}-${i}`, zone: 'pod' });
      });
      const divider = new THREE.Mesh(new THREE.BoxGeometry(4.66, 0.46, 0.035), partitionGlassMat);
      divider.position.set(cx, 1.05, cz);
      podArea.add(divider);
      const stripMat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.66, 0.03, 0.05), stripMat);
      strip.position.set(cx, 1.29, cz);
      podArea.add(strip);
      const { tileMat, edgeMat } = addZoneFloor(cx, cz, 5.3, 4.5, color, podArea);
      const label = addFloorLabel(cx, cz + 2.6, 'Boş ada', '4 masa', color, 4.4, podArea, 'pod');
      podSlots.push({
        label,
        tileMat,
        edgeMat,
        stripMat,
        deskIdxs: [firstDesk, firstDesk + 1, firstDesk + 2, firstDesk + 3],
        team: -1,
        teamPodNo: 0,
      });
    };

    // Ekip adı/rengi (App'teki teamName/teamColor ile aynı kaynak: ayarlardaki bölümler)
    // Müdür → bölüm sabit eşlemesi (settings.managerTeams[sessionId] = sectionId): bir pencereyi
    // kapatıp yeniden açtığında diğer müdürlerin rengi/numarası değişmez.
    const teamSection = (k: number) => {
      const sessionId = managerSessionByTeam.get(k);
      const sectionId = sessionId ? settingsRef.current.managerTeams?.[sessionId] : undefined;
      const idx =
        sectionId ? settingsRef.current.teamSections.findIndex((s) => s.id === sectionId) : -1;
      if (idx >= 0) return settingsRef.current.teamSections[idx];
      // Fallback: oturum kimliğinden türetilen sabit renk (sıra indekse bağlı değil).
      // Bir müdür penceresi kapanıp yeniden açıldığında diğer müdürlerin rengi değişmez.
      const stableIdx = sessionId ? hashString(sessionId) % SECTION_COLOR_PALETTE.length : k % SECTION_COLOR_PALETTE.length;
      return {
        id: `team-extra-${sessionId || k + 1}`,
        name: `Ajan Ekibi ${sessionId ? sessionId.slice(-4) : k + 1}`,
        color: SECTION_COLOR_PALETTE[stableIdx],
      };
    };
    // Ada → müdür eşleşmesi değişince adı/rengi/masa adlarını yeniden çiz
    const managerNameByTeam = new Map<number, string>();
    const managerSessionByTeam = new Map<number, string>();
    const applyLayoutSettings = () => {
      const st = settingsRef.current;
      paintFloorLabel(mgmtLabel.canvas, mgmtLabel.tex, st.mgmtSectionName?.trim() || 'Patron', '', PATRON_COLOR);
      paintFloorLabel(mgrLabel.canvas, mgrLabel.tex, st.mgrSectionName?.trim() || 'Ekip Müdürleri', '', '#e2e8f0');
      const patronDesk = desks.find((d) => d.zone === 'patron');
      if (patronDesk) {
        patronDesk.nameKey = patronDesk.id;
        paintDeskPlate(patronDesk, getDeskName(st, patronDesk.id), PATRON_COLOR);
        tintDesk(patronDesk, null);
      }
      podSlots.forEach((slot) => {
        if (slot.team < 0) {
          slot.label.mesh.userData.labelKey = undefined;
          // Boş adayı gizle: sadece dolu olan ekiplerin etiketleri görünür
          slot.label.mesh.visible = false;
          const grey = '#64748b';
          slot.tileMat.color.set(grey);
          slot.edgeMat.color.set(grey);
          slot.stripMat.color.set(grey);
          slot.deskIdxs.forEach((di, n) => {
            const d = desks[di];
            d.nameKey = `free#${di}`;
            paintDeskPlate(d, '', grey);
            tintDesk(d, null);
          });
          return;
        }
        const sec = teamSection(slot.team);
        slot.label.mesh.userData.labelKey = `team:${slot.team}`;
        slot.tileMat.color.set(sec.color);
        slot.edgeMat.color.set(sec.color);
        slot.stripMat.color.set(sec.color);
        const mgr = managerNameByTeam.get(slot.team);
        paintFloorLabel(
          slot.label.canvas,
          slot.label.tex,
          sec.name,
          `${locale === 'en' ? 'Manager' : 'Müdür'}: ${mgr ?? `${slot.team + 1}.`}${slot.teamPodNo > 0 ? ` · ${slot.teamPodNo + 1}. ada` : ''}`,
          sec.color
        );
        slot.deskIdxs.forEach((di, n) => {
          const d = desks[di];
          d.nameKey = teamDeskKey(sec.id, slot.teamPodNo * 4 + n + 1);
          paintDeskPlate(d, getDeskName(st, d.nameKey), sec.color);
          tintDesk(d, sec.color);
        });
      });
      // Müdür masaları: masa adı > müdür adı > "N. Ekip Müdürü"
      mgrDeskIdxs.forEach((di, k) => {
        const d = desks[di];
        const sec = teamSection(k);
        d.nameKey = managerDeskKey(k);
        const custom = st.deskNames?.[d.nameKey]?.trim();
        paintDeskPlate(d, custom || managerNameByTeam.get(k) || getDeskName(st, d.nameKey), sec.color);
        tintDesk(d, sec.color);
      });
    };
    layoutApplyRef.current = applyLayoutSettings;

    const POD_ROW_STEP = 5.4;
    const POD_ROW0_Z = 3.0;
    const POD_COLUMNS = [-0.9, 5.0];
    POD_COLUMNS.forEach((cx) => addPod(cx, POD_ROW0_Z));
    addPlanterDivider(2.05, POD_ROW0_Z, 3.6, podArea);

    // Zemin / duvar boyunu ada sıraları + müdür sırası kaymasına göre ayarla
    const resizeFloor = () => {
      const nextDepth = BASE_DEPTH + currentExtraRows * POD_ROW_STEP + podShift;
      const scaleZ = nextDepth / BASE_DEPTH;
      const centerZ = BACK_WALL_Z + nextDepth / 2;
      floorTop.scale.set(1, scaleZ, 1);
      floorTop.position.z = centerZ;
      if (floorMat.map) {
        floorMat.map.repeat.set(5, 4 * scaleZ);
        floorMat.map.needsUpdate = true;
      }
      slabBase.scale.set(1, 1, (nextDepth + 0.4) / (BASE_DEPTH + 0.4));
      slabBase.position.z = centerZ;
      leftWall.scale.set(1, 1, (nextDepth + 0.2) / (BASE_DEPTH + 0.2));
      leftWall.position.z = centerZ;
      trimLeft.scale.set(1, 1, scaleZ);
      trimLeft.position.z = centerZ;
      controls.maxDistance = Math.max(28, 26 + currentExtraRows * 5 + podShift);
      dirLight.shadow.camera.bottom = -13 - currentExtraRows * 4 - podShift;
      dirLight.shadow.camera.updateProjectionMatrix();
    };

    // Yeni ada sırası aç (öne doğru) + zemini uzat
    const addPodRow = () => {
      currentExtraRows += 1;
      const rowZ = POD_ROW0_Z + currentExtraRows * POD_ROW_STEP;
      POD_COLUMNS.forEach((cx) => {
        addPod(cx, rowZ);
        addPendant(cx, rowZ, 2.6, podArea);
      });
      addPlanterDivider(2.05, rowZ, 3.6, podArea);
      podArea.add(buildFicusTree(8.1, rowZ + 1.2));
      resizeFloor();
    };

    /** İşçi ofisini z ekseninde kaydır (2. müdür sırası için yer açar) */
    const setPodShift = (shift: number) => {
      if (shift === podShift) return;
      podShift = shift;
      podArea.position.z = shift;
      for (const [di, b] of podDeskBase.entries()) moveDesk(desks[di], b.x, b.z + shift);
      resizeFloor();
    };

    /**
     * Adaları ekiplere dağıtır: ekip t'nin işçi sayısı need[t] ise ceil(need/4) ada ayrılır (sırayla).
     * Ekipsiz işçiler için de yer kalacak şekilde gerekirse yeni ada sırası açılır.
     */
    ensureManagerDesks(1);
    let lastPodSig = '';
    const allocatePods = (need: number[], extra: number) => {
      const podsPerTeam = need.map((n) => Math.ceil(n / 4));
      const total = podsPerTeam.reduce((x, y) => x + y, 0) + Math.ceil(extra / 4);
      while (podSlots.length < total) addPodRow();
      let k = 0;
      podSlots.forEach((p) => {
        p.team = -1;
        p.teamPodNo = 0;
      });
      podsPerTeam.forEach((cnt, t) => {
        for (let j = 0; j < cnt; j++) {
          podSlots[k].team = t;
          podSlots[k].teamPodNo = j;
          k++;
        }
      });
      const sig =
        podSlots.map((p) => `${p.team}:${p.teamPodNo}`).join(',') +
        '|' +
        [...managerNameByTeam.entries()].map(([t, n]) => `${t}=${n}`).join(',') +
        '|' +
        [...managerSessionByTeam.entries()]
          .map(([teamIndex, sessionId]) => {
            const section = teamSection(teamIndex);
            return `${teamIndex}=${sessionId}:${section.id}:${section.color}`;
          })
          .join(',');
      if (sig !== lastPodSig) {
        lastPodSig = sig;
        applyLayoutSettings();
      }
    };
    applyLayoutSettings();

    // Store handles for live theme & settings reactivity
    handlesRef.current = {
      renderer,
      scene,
      hemiLight,
      dirLight,
      fillLight,
      studioAccentMats,
      floorMat,
      wallMat,
      rugMat,
      loungeRugMat,
      skyMat,
      pendantMats,
      lampShadeMats,
      signCanvas,
      signTex,
      clockCanvas,
      clockTex,
      countryFlagGroup: countryFlag.group,
      countryFlagCanvas: countryFlag.canvas,
      countryFlagTex: countryFlag.texture,
      bannerCanvas: dualBanner.canvas,
      bannerTex: dualBanner.texture,
    };

    const rigs = new Map<string, CharacterRig>();
    const serverRepairCrew = new Map<string, ServerRepairJob>();
    const rigAppearance = new Map<string, string>();
    const bubbleQueue: Array<{ el: HTMLButtonElement; sx: number; sy: number; prio: number; depth: number; scale: number }> = [];

    // Müdür → ekip üyesi bağlantı çizgileri (kavisli, ekip renginde)
    const LINK_SEGMENTS = 24;
    const teamLinks = new Map<string, { line: THREE.Line; mat: THREE.LineBasicMaterial }>();
    const linkFrom = new THREE.Vector3();
    const linkTo = new THREE.Vector3();
    const updateTeamLinks = (agentsById: Record<string, AgentNode>, elapsed: number) => {
      const alive = new Set<string>();
      for (const [memberId, rig] of rigs.entries()) {
        const member = agentsById[memberId];
        if (!member?.managerId) continue;
        const mgrRig = rigs.get(member.managerId);
        if (!mgrRig) continue;
        alive.add(memberId);
        let link = teamLinks.get(memberId);
        if (!link) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINK_SEGMENTS + 1) * 3), 3));
          const mat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
          const line = new THREE.Line(geo, mat);
          line.frustumCulled = false;
          scene.add(line);
          link = { line, mat };
          teamLinks.set(memberId, link);
        }
        link.mat.color.set(member.teamColor ?? '#34d399');
        const working = member.status === 'running';
        const onBreak = rig.state === 'resting' || rig.state === 'walking_to_lounge';
        link.mat.opacity = working
          ? 0.6 + Math.sin(elapsed * 4 + member.startedAt) * 0.3
          : onBreak
            ? 0.08
            : 0.3;
        linkFrom.set(mgrRig.position.x, 1.75, mgrRig.position.z);
        linkTo.set(rig.position.x, 1.75, rig.position.z);
        const lift = 0.5 + linkFrom.distanceTo(linkTo) * 0.12;
        const pos = link.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i <= LINK_SEGMENTS; i++) {
          const tt = i / LINK_SEGMENTS;
          pos.setXYZ(
            i,
            linkFrom.x + (linkTo.x - linkFrom.x) * tt,
            linkFrom.y + (linkTo.y - linkFrom.y) * tt + Math.sin(tt * Math.PI) * lift,
            linkFrom.z + (linkTo.z - linkFrom.z) * tt
          );
        }
        pos.needsUpdate = true;
      }
      for (const [id, link] of teamLinks.entries()) {
        if (!alive.has(id)) {
          scene.remove(link.line);
          link.line.geometry.dispose();
          link.mat.dispose();
          teamLinks.delete(id);
        }
      }
    };
    const packets: EnergyPacket[] = [];
    const packetGeo = new THREE.SphereGeometry(0.1, 10, 10);

    const spawnEnergyPacket = (from: THREE.Vector3, to: THREE.Vector3, colorHex: string) => {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(packetGeo, mat);
      mesh.position.copy(from);
      scene.add(mesh);
      packets.push({ mesh, start: from.clone(), end: to.clone(), progress: 0, speed: 1.3 });
    };

    // Raycasting for clicking characters
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const startServerRepair = () => {
      if (serverRepairCrew.size > 0) return;
      const technicians = [...rigs.entries()]
        .filter(
          ([agentId, rig]) =>
            Boolean(sessionRef.current.agents[agentId]) && rig.state !== 'patrolling'
        )
        .sort(([, a], [, b]) => a.position.distanceTo(serverGroup.position) - b.position.distanceTo(serverGroup.position))
        .slice(0, 2);

      if (technicians.length === 0) {
        paintServerScreen('unavailable');
        setServerRepairNotice({ status: 'unavailable', technicians: [] });
        return;
      }

      const serviceSpots = [
        new THREE.Vector3(7.08, 0, -4.72),
        new THREE.Vector3(8.22, 0, -4.72),
      ];
      technicians.forEach(([agentId, rig], index) => {
        serverRepairCrew.set(agentId, {
          phase: 'approach',
          repairStartedAt: 0,
          home: rig.position.clone(),
          homeTarget: rig.target.clone(),
          homeState: rig.state,
          serviceSpot: serviceSpots[index].clone(),
        });
      });
      const names = technicians.map(
        ([agentId]) => sessionRef.current.agents[agentId]?.name ?? (locale === 'tr' ? 'Ofis ajanı' : 'Office agent')
      );
      paintServerScreen('repairing');
      setServerRepairNotice({ status: 'repairing', technicians: names });
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (raycaster.intersectObjects(serverGroup.children, true).length > 0) {
        startServerRepair();
        return;
      }

      const hits = raycaster.intersectObjects(
        Array.from(rigs.values()).map((r) => r.root),
        true
      );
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

      // Bölüm etiketine (zemin yazısı) tıklandı → bölüm adını değiştir
      const labelHits = raycaster
        .intersectObjects(floorLabelMeshes, false)
        .filter((h) => typeof h.object.userData?.labelKey === 'string');
      if (labelHits.length > 0 && onRenameSectionRef.current) {
        const key = labelHits[0].object.userData.labelKey as string;
        const st = settingsRef.current;
        const current =
          key === 'patron'
            ? st.mgmtSectionName || 'Patron'
            : key === 'mgr'
              ? st.mgrSectionName || 'Ekip Müdürleri'
              : teamSection(Number(key.split(':')[1])).name;
        const cRect = container.getBoundingClientRect();
        setRenameTarget({
          key: `section:${key}`,
          value: current,
          x: Math.min(e.clientX - cRect.left, cRect.width - 290),
          y: Math.min(e.clientY - cRect.top, cRect.height - 140),
        });
        return;
      }

      // Masaya / masa tabelasına tıklandı → masa adı düzenleme penceresi
      const deskHits = raycaster.intersectObjects(desks.flatMap((d) => d.pickables), false);
      if (deskHits.length > 0) {
        const deskId = deskHits[0].object.userData?.deskId as string | undefined;
        const desk = desks.find((d) => d.id === deskId);
        if (desk && onRenameDeskRef.current) {
          const cRect = container.getBoundingClientRect();
          setRenameTarget({
            key: desk.nameKey,
            value: getDeskName(settingsRef.current, desk.nameKey),
            x: Math.min(e.clientX - cRect.left, cRect.width - 290),
            y: Math.min(e.clientY - cRect.top, cRect.height - 140),
          });
        }
      } else {
        setRenameTarget(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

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

    let animId = 0;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpTarget = new THREE.Vector3();
    const tmpCam = new THREE.Vector3();
    let screenPaintAccum = 0;
    let clockPaintAccum = 0;
    let lastFrameTime = 0;

    // Pause rendering completely when browser tab is hidden (0% GPU in background!)
    let isTabHidden = document.hidden;
    const onVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (!isTabHidden) {
        clock.getDelta();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const syncAgentsToRigs = (elapsed: number) => {
      const curSession = sessionRef.current;
      const ordered = Object.values(curSession.agents).sort((a, b) => {
        // Patron (unified:main) her zaman ilk sırada
        if (a.id === 'unified:main' && b.id !== 'unified:main') return -1;
        if (b.id === 'unified:main' && a.id !== 'unified:main') return 1;
        const roleOrder: Record<string, number> = { generalManager: 1, manager: 2, agent: 3, subagent: 4 };
        const ra = roleOrder[a.roleTitle ?? 'agent'] ?? 3;
        const rb = roleOrder[b.roleTitle ?? 'agent'] ?? 3;
        if (ra !== rb) return ra - rb;
        return a.startedAt - b.startedAt;
      });
      const activeIds = new Set(ordered.map((a) => a.id));

      // Masa ataması (Patron → Müdür → Ajan):
      //  • Patron → patron masası, Genel Müdür rolü → yanındaki masa
      //  • Her CMD ajanı (Ekip Müdürü) → k. ekip adasının 1. koltuğu
      //  • Müdürün alt ajanları → aynı adanın diğer 3 masası; taşanlar boş masalara
      const isBossAgent = (a: AgentNode) =>
        a.id === 'unified:main' || (a.role === 'main' && !a.parentAgentId);
      const boss = ordered.find(isBossAgent);
      const managers = ordered
        .filter((a) => a !== boss && a.roleTitle === 'manager' && typeof a.teamIndex === 'number')
        .sort((a, b) => (a.teamIndex ?? 0) - (b.teamIndex ?? 0));
      const teamCount = Math.max(0, ...managers.map((m) => (m.teamIndex ?? 0) + 1));
      ensureManagerDesks(teamCount);

      // Müdür adları (ada etiketleri ve müdür masası tabelası için)
      managerNameByTeam.clear();
      managerSessionByTeam.clear();
      for (const m of managers) {
        managerNameByTeam.set(m.teamIndex ?? 0, m.customName || m.name);
        managerSessionByTeam.set(m.teamIndex ?? 0, m.sessionId);
      }

      // İşçiler: ekibine göre grupla
      const workers = ordered.filter((a) => a !== boss && !managers.includes(a));
      const byTeam: AgentNode[][] = Array.from({ length: teamCount }, () => []);
      const teamless: AgentNode[] = [];
      for (const w of workers) {
        const t = w.teamIndex;
        if (typeof t === 'number' && t < teamCount) byTeam[t].push(w);
        else teamless.push(w);
      }
      allocatePods(
        byTeam.map((list) => list.length),
        teamless.length
      );

      const usedDesks = new Set<number>();
      const deskAssignment = new Map<string, number>();
      const assign = (a: AgentNode, idx: number) => {
        if (idx < 0 || usedDesks.has(idx)) return false;
        usedDesks.add(idx);
        deskAssignment.set(a.id, idx);
        return true;
      };
      if (boss) assign(boss, desks.findIndex((d) => d.zone === 'patron'));
      managers.forEach((m) => assign(m, mgrDeskIdxs[m.teamIndex ?? 0]));
      byTeam.forEach((list, t) => {
        const teamDesks = podSlots
          .filter((ps) => ps.team === t)
          .sort((x, y) => x.teamPodNo - y.teamPodNo)
          .flatMap((ps) => ps.deskIdxs);
        list.forEach((w, n) => assign(w, teamDesks[n] ?? -1));
      });
      const freeDesks = podSlots.filter((ps) => ps.team < 0).flatMap((ps) => ps.deskIdxs);
      for (const w of teamless) assign(w, freeDesks.find((i) => !usedDesks.has(i)) ?? -1);

      for (const [id, rig] of rigs.entries()) {
        if (!activeIds.has(id)) {
          if (serverRepairCrew.delete(id) && serverRepairCrew.size === 0) {
            paintServerScreen('unavailable');
            setServerRepairNotice({ status: 'unavailable', technicians: [] });
          }
          scene.remove(rig.root);
          rigs.delete(id);
        }
      }

      ordered.forEach((agent, index) => {
        const deskIdx = deskAssignment.get(agent.id) ?? -1;
        const desk = desks[deskIdx];
        if (!desk) return;
        let rig = rigs.get(agent.id);
        if (serverRepairCrew.has(agent.id)) return;

        // Masası yer değiştirdiyse (ör. yeni müdür geldi, sıra yeniden ortalandı) hedefi güncelle
        if (rig && rig.deskIndex === deskIdx && rig.state === 'walking_to_desk') {
          rig.target.copy(desk.seatPosition);
        }
        // Rolü değişen ajan yeni masasına yürür
        if (rig && rig.deskIndex !== deskIdx) {
          rig.deskIndex = deskIdx;
          if (rig.state !== 'resting' && rig.state !== 'walking_to_lounge') {
            rig.state = 'walking_to_desk';
            rig.target.copy(desk.seatPosition);
          }
        }

        // Görünüm (stil / cinsiyet) değişince karakteri yeniden inşa et
        const appearanceSig = `${agent.roleTitle ?? ''}|${agent.characterType ?? 'neutral'}|${agent.characterStyle ?? 'classic'}|${index}`;
        if (rig && rigAppearance.get(agent.id) !== appearanceSig) {
          scene.remove(rig.root);
          disposeAmbient(rig.root);
          rigs.delete(agent.id);
          rig = undefined;
        }

        if (!rig) {
          rig = buildRealisticHuman(
            agent.id,
            index,
            agent.roleTitle ?? null,
            agent.characterType ?? 'neutral',
            agent.characterStyle ?? 'classic'
          );
          rigAppearance.set(agent.id, appearanceSig);
          rig.deskIndex = deskIdx;
          if (staysSeated(agent)) {
            rig.position.copy(desk.seatPosition);
            rig.target.copy(desk.seatPosition);
            rig.state = 'working';
          } else {
            rig.position.set((index - 2) * 0.65, 0, -2.1);
            rig.target.copy(desk.seatPosition);
            rig.state = 'walking_to_desk';
            if (!knownAgentIdsRef.current.has(agent.id)) {
              knownAgentIdsRef.current.add(agent.id);
              spawnEnergyPacket(
                holoOrb.position.clone(),
                desk.position.clone().add(new THREE.Vector3(0, 1.35, 0)),
                rig.accentHex
              );
            }
          }
          rig.root.position.copy(rig.position);
          scene.add(rig.root);
          rigs.set(agent.id, rig);
        }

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
        } else if (agent.status === 'idle' && staysSeated(agent)) {
          // CMD açık, komut bekliyor → koltuğunda otursun
          if (rig.state === 'walking_to_lounge' || rig.state === 'working' || rig.state === 'error') {
            rig.state = 'walking_to_desk';
            rig.target.copy(desk.seatPosition);
          } else if (rig.state !== 'walking_to_desk' && rig.state !== 'celebrating') {
            rig.state = 'resting';
          }
        } else if (agent.status === 'completed') {
          if (rig.state === 'working' || rig.state === 'error' || rig.state === 'walking_to_desk') {
            rig.state = 'celebrating';
            rig.celebrateUntil = elapsed + 2.0;
          } else if (rig.state === 'celebrating' && elapsed > rig.celebrateUntil) {
            if (staysSeated(agent)) {
              rig.state = 'resting';
            } else {
              rig.state = 'walking_to_lounge';
              rig.target.copy(rig.loungeSpot);
            }
          }
        }
      });
    };

    // ── Ara sıra ofisten geçen "misafir" karakterler (Matrix ajanı, droid, Jedi, trooper) ──
    const ambientWalkers: AmbientWalker[] = [];
    let ambientTimer = 7;
    const AMBIENT_ROUTES: THREE.Vector3[][] = [
      [new THREE.Vector3(-8.5, 0, 0.45), new THREE.Vector3(8.5, 0, 0.45)],
      [new THREE.Vector3(8.5, 0, 0.45), new THREE.Vector3(-8.5, 0, 0.45)],
      [
        new THREE.Vector3(-8.5, 0, 0.45),
        new THREE.Vector3(8.45, 0, 0.45),
        new THREE.Vector3(8.45, 0, 6.2),
      ],
      [
        new THREE.Vector3(8.45, 0, 6.2),
        new THREE.Vector3(8.45, 0, 0.45),
        new THREE.Vector3(-8.5, 0, 0.45),
      ],
    ];

    const spawnAmbientWalker = () => {
      const kinds: AmbientKind[] = ['matrix', 'droid', 'jedi', 'trooper'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const route = AMBIENT_ROUTES[Math.floor(Math.random() * AMBIENT_ROUTES.length)];
      const built = buildAmbientActor(kind);
      const start = route[0];
      built.root.position.set(start.x, 0, start.z);
      const firstDir = route[1].clone().sub(start);
      built.root.rotation.y = Math.atan2(-firstDir.x, -firstDir.z);
      scene.add(built.root);
      ambientWalkers.push({
        kind,
        root: built.root,
        parts: built.parts,
        path: route.map((pt) => pt.clone()),
        seg: 0,
        progress: 0,
        speed: kind === 'matrix' ? 2.15 : kind === 'droid' ? 1.55 : 1.45,
        phase: Math.random() * Math.PI * 2,
      });
    };

    const disposeAmbient = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material) material.dispose();
      });
    };

    const animate = (frameTime = 0) => {
      animId = requestAnimationFrame(animate);
      if (isTabHidden) return;

      // Smart 30 FPS pacing (20 FPS in Eco mode) — fluid animations at ~50% lower GPU load!
      const minFrameMs = ecoModeRef.current ? 48 : 32;
      if (frameTime - lastFrameTime < minFrameMs) return;
      lastFrameTime = frameTime;

      const dt = Math.min(0.06, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const camPos = camera.position;
      screenPaintAccum += dt;
      clockPaintAccum += dt;

      syncAgentsToRigs(elapsed);

      // Aktif (hermes) CMD'si olan müdür takımları: bu takımların müdürleri polis gibi devreye çıkar
      const activeHermesProcesses = detectedProcessesRef.current.filter(
        (p) => p.provider === 'hermes' && p.active
      );
      const activeCmdManagerTeams = new Set<number>();
      activeHermesProcesses.forEach((process) => {
        const manager = Object.values(sessionRef.current.agents).find(
          (agent) =>
            agent.roleTitle === 'manager' &&
            agent.sessionId === `proc-${process.pid}` &&
            typeof agent.teamIndex === 'number'
        );
        if (typeof manager?.teamIndex === 'number') {
          activeCmdManagerTeams.add(manager.teamIndex);
        }
      });

      // Gentle zero-cost hanging flag sway (no GPU vertex buffer uploads!)
      if (countryFlag.group.visible) {
        countryFlag.clothMesh.rotation.y = Math.sin(elapsed * 1.1) * 0.022;
      }
      dualBanner.clothMesh.rotation.y = Math.sin(elapsed * 1.1 + 1.8) * 0.022;

      // Update live real-time wall clock every second
      if (clockPaintAccum > 1.0) {
        clockPaintAccum = 0;
        paintLiveWallClock(clockCanvas, clockTex, settingsRef.current.theme === 'light');
      }

      // Animate coffee steam rising
      for (const puff of steamPuffs) {
        puff.age = (puff.age + dt * 0.42) % 1;
        puff.mesh.position.set(
          -7.54 + Math.sin(elapsed * 2 + puff.age * 4) * 0.04 + puff.offsetX,
          1.12 + puff.age * 0.65,
          3.45 + puff.offsetZ
        );
        puff.mesh.scale.setScalar(0.5 + puff.age * 1.1);
        (puff.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(puff.age * Math.PI) * 0.28;
      }

      const curSession = sessionRef.current;
      const anyBashRunning = Object.values(curSession.tools).some(
        (tl) => tl.status === 'running' && tl.toolName.toLowerCase().includes('bash')
      );

      holoOrb.rotation.y = elapsed * 0.85;
      holoOrb.rotation.x = Math.sin(elapsed * 0.6) * 0.22;
      holoOrb.scale.setScalar(curSession.status === 'running' ? 1 + Math.sin(elapsed * 5) * 0.07 : 0.86);

      serverLeds.forEach((led, i) => {
        const speed = anyBashRunning ? 14 : 3.2;
        const on = Math.sin(elapsed * speed + i * 1.9) > (anyBashRunning ? -0.2 : 0.3);
        (led.material as THREE.MeshBasicMaterial).color.set(
          serverRepairCrew.size > 0 && i % 3 === 0
            ? on
              ? '#fbbf24'
              : '#78350f'
            : anyBashRunning && i % 3 === 0
              ? '#fbbf24'
              : on
                ? i % 2 === 0
                  ? '#22d3ee'
                  : '#34d399'
                : '#1e293b'
        );
      });

      // ── Misafir karakterler: arada bir ofisten geçip giderler ──
      ambientTimer -= dt;
      if (ambientTimer <= 0 && ambientWalkers.length < 2) {
        ambientTimer = 13 + Math.random() * 16;
        spawnAmbientWalker();
      }
      for (let ai = ambientWalkers.length - 1; ai >= 0; ai--) {
        const w = ambientWalkers[ai];
        const from = w.path[w.seg];
        const to = w.path[w.seg + 1];
        tmpDir.copy(to).sub(from);
        const segLen = tmpDir.length();
        tmpDir.normalize();
        w.progress += w.speed * dt;
        if (w.progress >= segLen) {
          w.progress -= segLen;
          w.seg += 1;
          if (w.seg + 1 >= w.path.length) {
            scene.remove(w.root);
            disposeAmbient(w.root);
            ambientWalkers.splice(ai, 1);
            continue;
          }
        }
        const segFrom = w.path[w.seg];
        const segTo = w.path[w.seg + 1];
        tmpDir.copy(segTo).sub(segFrom);
        const curLen = tmpDir.length();
        tmpDir.normalize();
        w.root.position.copy(segFrom).addScaledVector(tmpDir, Math.min(w.progress, curLen));
        const desiredAngle = Math.atan2(-tmpDir.x, -tmpDir.z);
        w.root.rotation.y = lerpAngle(w.root.rotation.y, desiredAngle, Math.min(1, dt * 8));
        const stride = Math.sin(
          elapsed * (w.kind === 'matrix' ? 11 : w.kind === 'droid' ? 9 : 8.5) + w.phase
        );
        const parts = w.parts;
        if (w.kind === 'droid') {
          parts.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 9 + w.phase)) * 0.025;
          if (parts.head) parts.head.rotation.y = Math.sin(elapsed * 1.5 + w.phase) * 0.35;
        } else {
          parts.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 9.5 + w.phase)) * 0.05;
          if (parts.leftLeg) parts.leftLeg.rotation.x = stride * 0.55;
          if (parts.rightLeg) parts.rightLeg.rotation.x = -stride * 0.55;
          if (parts.leftArm) parts.leftArm.rotation.x = w.kind === 'matrix' ? 0.02 : -stride * 0.42;
          if (parts.rightArm) parts.rightArm.rotation.x = w.kind === 'matrix' ? 0.02 : stride * 0.42;
          if (parts.head) {
            parts.head.rotation.y =
              Math.sin(elapsed * (w.kind === 'matrix' ? 0.9 : 2) + w.phase) * 0.2;
          }
        }
      }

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
        pkt.mesh.position.y += Math.sin(p * Math.PI) * 1.55;
      }

      const deskOwners = new Map<number, AgentNode>();
      let focusTarget: THREE.Vector3 | null = null;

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

        const repairJob = serverRepairCrew.get(agentId);
        if (repairJob) {
          if (repairJob.phase === 'repair') {
            tmpDir.set(
              serverGroup.position.x - rig.position.x,
              0,
              serverGroup.position.z - rig.position.z
            );
            const desiredAngle = Math.atan2(-tmpDir.x, -tmpDir.z);
            rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredAngle, Math.min(1, dt * 8));
            rig.bodyGroup.position.y = Math.sin(elapsed * 8 + rig.phaseOffset) * 0.025;
            rig.bodyGroup.rotation.x = -0.12;
            rig.leftArm.rotation.x = 0.55 + Math.sin(elapsed * 10 + rig.phaseOffset) * 0.22;
            rig.rightArm.rotation.x = -0.72 + Math.cos(elapsed * 11 + rig.phaseOffset) * 0.2;
            rig.leftArm.rotation.z = -0.14;
            rig.rightArm.rotation.z = 0.18;
            rig.head.rotation.x = 0.12;
            rig.head.rotation.y = Math.sin(elapsed * 2.5 + rig.phaseOffset) * 0.08;
            if (elapsed - repairJob.repairStartedAt >= 3.2) {
              repairJob.phase = 'return';
            }
          } else {
            const target = repairJob.phase === 'approach' ? repairJob.serviceSpot : repairJob.home;
            tmpDir.copy(target).sub(rig.position);
            tmpDir.y = 0;
            const dist = tmpDir.length();
            if (dist < 0.16) {
              rig.position.copy(target);
              if (repairJob.phase === 'approach') {
                repairJob.phase = 'repair';
                repairJob.repairStartedAt = elapsed;
              } else {
                rig.target.copy(repairJob.homeTarget);
                rig.state = repairJob.homeState;
                serverRepairCrew.delete(agentId);
                if (serverRepairCrew.size === 0) {
                  paintServerScreen('complete');
                  setServerRepairNotice((notice) =>
                    notice ? { ...notice, status: 'complete' } : null
                  );
                }
              }
            } else {
              tmpDir.normalize();
              rig.position.addScaledVector(tmpDir, Math.min(dist, 2.55 * dt));
              const desiredAngle = Math.atan2(-tmpDir.x, -tmpDir.z);
              rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredAngle, Math.min(1, dt * 9));
              const stride = Math.sin(elapsed * 9.5 + rig.phaseOffset);
              rig.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 9.5 + rig.phaseOffset)) * 0.05;
              rig.bodyGroup.rotation.x = 0.04;
              rig.leftLeg.rotation.x = stride * 0.55;
              rig.rightLeg.rotation.x = -stride * 0.55;
              rig.leftArm.rotation.x = -stride * 0.42;
              rig.rightArm.rotation.x = stride * 0.42;
              rig.leftArm.rotation.z = 0;
              rig.rightArm.rotation.z = 0;
              rig.head.rotation.y = Math.sin(elapsed * 2 + rig.phaseOffset) * 0.12;
            }
          }
        } else if (rig.state === 'walking_to_desk' || rig.state === 'walking_to_lounge') {
          tmpDir.copy(rig.target).sub(rig.position);
          tmpDir.y = 0;
          const dist = tmpDir.length();
          if (dist < 0.14) {
            rig.position.copy(rig.target);
            rig.state = rig.state === 'walking_to_desk' ? 'working' : 'resting';
          } else {
            const speed = 2.85;
            tmpDir.normalize();
            rig.position.addScaledVector(tmpDir, Math.min(dist, speed * dt));
            const desiredAngle = Math.atan2(-tmpDir.x, -tmpDir.z);
            rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredAngle, Math.min(1, dt * 10));

            const stride = Math.sin(elapsed * 9.5 + rig.phaseOffset);
            rig.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 9.5 + rig.phaseOffset)) * 0.055;
            rig.bodyGroup.rotation.x = 0.05;
            rig.leftLeg.rotation.x = stride * 0.55;
            rig.rightLeg.rotation.x = -stride * 0.55;
            rig.leftArm.rotation.x = -stride * 0.42;
            rig.rightArm.rotation.x = stride * 0.42;
            rig.leftArm.rotation.z = 0;
            rig.rightArm.rotation.z = 0;
            rig.head.rotation.y = Math.sin(elapsed * 2 + rig.phaseOffset) * 0.12;
          }
        } else if (rig.state === 'working') {
          rig.position.lerp(desk.seatPosition, Math.min(1, dt * 8));
          rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desk.rotationY, Math.min(1, dt * 10));
          rig.bodyGroup.position.y = rig.sitOffsetY;
          rig.leftLeg.rotation.x = Math.PI / 2.2;
          rig.rightLeg.rotation.x = Math.PI / 2.2;

          if (runningTool || agent.status === 'running') {
            const typeSpeed = runningTool ? 17 : 6.5;
            rig.bodyGroup.rotation.x = -0.09;
            rig.leftArm.rotation.x = 1.15 + Math.sin(elapsed * typeSpeed + rig.phaseOffset) * 0.16;
            rig.rightArm.rotation.x = 1.15 + Math.cos(elapsed * typeSpeed + rig.phaseOffset) * 0.16;
            rig.leftArm.rotation.z = 0.12;
            rig.rightArm.rotation.z = -0.12;
            rig.head.rotation.y = Math.sin(elapsed * 2.2 + rig.phaseOffset) * 0.17;
            rig.head.rotation.x = 0.07 + Math.sin(elapsed * 4.2) * 0.035;
          } else {
            rig.bodyGroup.rotation.x = 0;
            rig.leftArm.rotation.x = 0.65;
            rig.rightArm.rotation.x = 0.65;
            rig.head.rotation.y = Math.sin(elapsed * 1.1 + rig.phaseOffset) * 0.22;
            rig.head.rotation.x = 0;
          }
        } else if (rig.state === 'error') {
          rig.position.lerp(desk.seatPosition, Math.min(1, dt * 8));
          rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desk.rotationY, Math.min(1, dt * 10));
          rig.bodyGroup.position.y = rig.sitOffsetY;
          rig.bodyGroup.rotation.x = 0;
          rig.leftLeg.rotation.x = Math.PI / 2.2;
          rig.rightLeg.rotation.x = Math.PI / 2.2;
          rig.leftArm.rotation.x = 2.4 + Math.sin(elapsed * 11) * 0.18;
          rig.rightArm.rotation.x = 2.4 - Math.sin(elapsed * 11) * 0.18;
          rig.head.rotation.y = Math.sin(elapsed * 9) * 0.32;
        } else if (rig.state === 'celebrating') {
          rig.bodyGroup.position.y = -0.1 + Math.abs(Math.sin(elapsed * 7.5)) * 0.13;
          rig.bodyGroup.rotation.x = 0;
          rig.leftArm.rotation.x = 2.65;
          rig.rightArm.rotation.x = 2.65;
          rig.leftArm.rotation.z = -0.22;
          rig.rightArm.rotation.z = 0.22;
          rig.head.rotation.y = Math.sin(elapsed * 5.5) * 0.18;
        } else if (rig.state === 'resting') {
          rig.patrolTimer -= dt;
          // Müdür cmd açıkken polis gibi devreye çıkış (koltuktan kalkar, "düşman var mı?")
          const isManagerCmdActive =
            agent.roleTitle === 'manager' &&
            typeof agent.teamIndex === 'number' &&
            activeCmdManagerTeams.has(agent.teamIndex);
          // Matrix karakter odada kısa bir rota dolaşır, ardından koltuğa döner
          const isMatrixRoam =
            agent.characterStyle === 'matrix' &&
            agent.roleTitle !== 'manager' &&
            desk &&
            rig.patrolTimer <= 0;
          if (
            isManagerCmdActive &&
            staysSeated(agent) &&
            desk &&
            rig.patrolTimer <= 0
          ) {
            patrollingRef.current.add(agent.id);
            rig.state = 'patrolling';
            rig.patrolRoute = buildPatrolRoute(desk);
            rig.patrolSeg = 0;
            rig.patrolProgress = 0;
          } else if (isMatrixRoam) {
            patrollingRef.current.add(agent.id);
            rig.state = 'patrolling';
            rig.patrolRoute = buildPatrolRoute(desk);
            rig.patrolSeg = 0;
            rig.patrolProgress = 0;
          } else if (staysSeated(agent) && desk) {
            rig.position.lerp(desk.seatPosition, Math.min(1, dt * 8));
            rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desk.rotationY, Math.min(1, dt * 10));
          }
          rig.bodyGroup.position.y = staysSeated(agent)
            ? rig.sitOffsetY
            : Math.sin(elapsed * 2 + rig.phaseOffset) * 0.018;
          rig.bodyGroup.rotation.x = 0;
          rig.leftLeg.rotation.x = staysSeated(agent) ? Math.PI / 2.2 : 0;
          rig.rightLeg.rotation.x = staysSeated(agent) ? Math.PI / 2.2 : 0;
          rig.leftArm.rotation.x = 0.14;
          rig.rightArm.rotation.x = 0.52 + Math.sin(elapsed * 1.4 + rig.phaseOffset) * 0.1;
          rig.leftArm.rotation.z = 0;
          rig.rightArm.rotation.z = 0;
          rig.head.rotation.y = Math.sin(elapsed * 0.9 + rig.phaseOffset) * 0.28;
        } else if (rig.state === 'patrolling') {
          if (!desk || rig.patrolRoute.length === 0) {
            patrollingRef.current.delete(agent.id);
            rig.state = 'resting';
            rig.patrolTimer = 10 + Math.random() * 15;
          } else {
            const route = rig.patrolRoute;
            const from = route[rig.patrolSeg];
            const to = route[rig.patrolSeg + 1];
            if (to) {
              tmpDir.copy(to).sub(from);
              tmpDir.y = 0;
              const segLen = tmpDir.length();
              tmpDir.normalize();
              rig.patrolProgress += 2.6 * dt;
              if (rig.patrolProgress >= segLen) {
                rig.patrolProgress -= segLen;
                rig.patrolSeg += 1;
                if (rig.patrolSeg + 1 >= route.length) {
                  patrollingRef.current.delete(agent.id);
                  rig.state = 'walking_to_desk';
                  rig.target.copy(desk.seatPosition);
                  rig.patrolTimer = 20 + Math.random() * 25;
                } else {
                  rig.patrolProgress = 0;
                }
              }
              rig.position.copy(from).addScaledVector(tmpDir, Math.min(rig.patrolProgress, segLen));
              const desiredAngle = Math.atan2(-tmpDir.x, -tmpDir.z);
              rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredAngle, Math.min(1, dt * 10));
              const stride = Math.sin(elapsed * 10 + rig.phaseOffset);
              rig.bodyGroup.position.y = Math.abs(Math.cos(elapsed * 10 + rig.phaseOffset)) * 0.05;
              rig.leftLeg.rotation.x = stride * 0.55;
              rig.rightLeg.rotation.x = -stride * 0.55;
              rig.leftArm.rotation.x = -stride * 0.42;
              rig.rightArm.rotation.x = stride * 0.42;
              rig.head.rotation.y = Math.sin(elapsed * 2 + rig.phaseOffset) * 0.12;
            } else {
              patrollingRef.current.delete(agent.id);
              rig.state = 'walking_to_desk';
              rig.target.copy(desk.seatPosition);
              rig.patrolTimer = 20 + Math.random() * 25;
            }
          }
        }

        rig.root.position.copy(rig.position);

        const bubbleEl = bubbleRefs.current[agentId];
        if (bubbleEl) {
          projVec.set(rig.position.x, rig.position.y + 2.08, rig.position.z);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.z > -1;
          if (visible && bubbleEl.dataset.hidden === '1') {
            bubbleEl.style.opacity = '0';
            bubbleEl.style.pointerEvents = 'none';
          } else if (visible) {
            // Yakınlaştırmaya göre etiket boyutu: kamera uzaklaştıkça HTML etiketleri küçülsün,
            // çok alt ajanlı ekiplerde etiketlerin birbirine_binmesini önler.
            const d = Math.max(1, camPos.distanceTo(rig.position));
            const labelScale = Math.min(1.0, Math.max(0.5, 10 / d));
            bubbleQueue.push({
              el: bubbleEl,
              sx: (projVec.x * 0.5 + 0.5) * container.clientWidth,
              sy: (-projVec.y * 0.5 + 0.5) * container.clientHeight,
              prio: agent.role === 'main' ? 0 : agent.roleTitle === 'manager' ? 1 : 2,
              depth: projVec.z,
              scale: labelScale,
            });
          } else {
            bubbleEl.style.opacity = '0';
            bubbleEl.style.pointerEvents = 'none';
          }
        }
      }

      // Balon çakışma önleme: öncelik (Patron > Müdür > Üye), sonra kameraya yakınlık; çakışan balon yukarı kaydırılır
      bubbleQueue.sort((x, y) => x.prio - y.prio || x.depth - y.depth);
      const sizes = bubbleQueue.map((b) => ({ w: b.el.offsetWidth, h: b.el.offsetHeight }));
      const placed: Array<{ l: number; r: number; t: number; b: number }> = [];
      bubbleQueue.forEach((b, i) => {
        const { w, h } = sizes[i];
        const l = b.sx - w / 2;
        const r = b.sx + w / 2;
        let bottom = b.sy;
        for (let guard = 0; guard < 12; guard++) {
          const top = bottom - h;
          const hit = placed.find((pp) => l < pp.r - 2 && r > pp.l + 2 && top < pp.b - 1 && bottom > pp.t + 1);
          if (!hit) break;
          bottom = hit.t - 3;
        }
        // Ekip üyesi etiketi kendi ajanından çok uzağa itiliyorsa gizle (sütun halinde yığılmayı önler)
        if (b.prio === 2 && b.sy - bottom > 46) {
          b.el.style.opacity = '0';
          b.el.style.pointerEvents = 'none';
          return;
        }
        placed.push({ l, r, t: bottom - h, b: bottom });
        b.el.style.opacity = '1';
        b.el.style.pointerEvents = 'auto';
        b.el.style.transform = `translate3d(${b.sx.toFixed(1)}px, ${bottom.toFixed(1)}px, 0) translate(-50%, -100%) scale(${b.scale.toFixed(2)})`;
      });
      bubbleQueue.length = 0;

      updateTeamLinks(curSession.agents, elapsed);

      // Repaint monitor textures ONLY when state changes or an active tool is running (~2.5 FPS max)
      if (screenPaintAccum > 0.4) {
        screenPaintAccum = 0;
        desks.forEach((desk, idx) => {
          const owner = deskOwners.get(idx);
          const ringMat = desk.statusRing.material as THREE.MeshBasicMaterial;
          const screenMat = desk.monitorScreen.material as THREE.MeshStandardMaterial;

          if (!owner) {
            if (desk.lastPaintKey !== 'idle') {
              desk.lastPaintKey = 'idle';
              paintMonitorScreen(desk.monitorCanvas, desk.monitorTexture, 'idle', '#334155', 'HAZIR', elapsed);
              ringMat.opacity = 0.04;
              screenMat.emissive.set('#1e293b');
            }
            return;
          }

          const tools = owner.toolIds.map((tid) => curSession.tools[tid]).filter(Boolean);
          const latestTool = tools[tools.length - 1];
          const runningTool = [...tools].reverse().find((tl) => tl.status === 'running');

          if (runningTool) {
            const acc = getToolAccent(runningTool.toolName);
            desk.lastPaintKey = `run:${runningTool.id}`;
            paintMonitorScreen(
              desk.monitorCanvas,
              desk.monitorTexture,
              'working',
              acc.hex,
              `${runningTool.toolName} · ${runningTool.summary}`,
              elapsed
            );
            ringMat.color.set(acc.hex);
            ringMat.opacity = 0.32 + Math.sin(elapsed * 5) * 0.1;
            screenMat.emissive.set(acc.hex);
          } else if (latestTool?.status === 'failed' || owner.status === 'failed') {
            const key = `fail:${owner.id}:${latestTool?.id ?? ''}`;
            if (desk.lastPaintKey !== key) {
              desk.lastPaintKey = key;
              paintMonitorScreen(
                desk.monitorCanvas,
                desk.monitorTexture,
                'failed',
                '#fb7185',
                latestTool?.toolName ?? 'HATA',
                elapsed
              );
              ringMat.color.set('#fb7185');
              ringMat.opacity = 0.4;
              screenMat.emissive.set('#fb7185');
            }
          } else if (owner.status === 'completed') {
            const key = `done:${owner.id}`;
            if (desk.lastPaintKey !== key) {
              desk.lastPaintKey = key;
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
            }
          } else {
            const key = `active:${owner.id}`;
            if (desk.lastPaintKey !== key) {
              desk.lastPaintKey = key;
              paintMonitorScreen(
                desk.monitorCanvas,
                desk.monitorTexture,
                'working',
                '#22d3ee',
                owner.name,
                elapsed
              );
              ringMat.color.set('#22d3ee');
              ringMat.opacity = 0.22;
              screenMat.emissive.set('#22d3ee');
            }
          }
        });
      }

      // Aktif CMD'yi açan müdürün masasını müdür (bölüm) rengiyle vurgula, her kare pulse
      activeCmdManagerTeams.forEach((teamIndex) => {
        const deskIdx = mgrDeskIdxs[teamIndex];
        if (deskIdx === undefined) return;
        const desk = desks[deskIdx];
        if (!desk) return;
        const sec = teamSection(teamIndex);
        const ringMat = desk.statusRing.material as THREE.MeshBasicMaterial;
        ringMat.color.set(sec.color);
        ringMat.opacity = 0.3 + Math.abs(Math.sin(elapsed * 10)) * 0.2;
        desk.topMat.color.lerp(new THREE.Color(sec.color), 0.5);
        (desk.monitorScreen.material as THREE.MeshStandardMaterial).emissive.set(
          sec.color
        );
      });

      if (cameraModeRef.current === 'focus' && focusTarget) {
        tmpTarget.copy(focusTarget).add(tmpDir.set(0, 1.0, 0));
        tmpCam.copy(focusTarget).add(tmpDir.set(5.2, 5.2, 6.2));
        controls.target.lerp(tmpTarget, dt * 2.8);
        camera.position.lerp(tmpCam, dt * 2.2);
      } else if (cameraModeRef.current === 'top') {
        controls.target.lerp(tmpTarget.set(0, 0, 0.2), dt * 3.5);
        camera.position.lerp(tmpCam.set(0, 18.5, 4.5), dt * 3.5);
      }

      controls.update();
      // Yakınlaştırmaya göre floor etiket boyutunu ayarla: kamera ne kadar yakınsa etiket o kadar küçük,
      // böylece ekrandaki görünür boyut sabit kalır ve çok yakınlaşınca yazı ekranı kaplamaz.
      floorLabelMeshes.forEach((lm) => {
        const d = Math.max(1, camPos.distanceTo(lm.position));
        lm.scale.setScalar(Math.min(1.8, Math.max(0.45, d / 13)));
      });

      renderer.render(scene, camera);
    };

    animate(0);

    const handleResetCam = (ev: Event) => {
      const detail = (ev as CustomEvent<CameraMode>).detail;
      if (detail === 'isometric') {
        camera.position.set(11.8, 10.2, 13.8);
        controls.target.set(0, 0.85, 0.2);
      }
    };
    container.addEventListener('pulse-cam-reset', handleResetCam);

    return () => {
      handlesRef.current = null;
      cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
    <div
      className={`relative h-full w-full overflow-hidden select-none ${
        isLight ? 'bg-[#e8eff7]' : 'bg-[#090d16]'
      }`}
    >
      <div ref={mountRef} className="h-full w-full" />

      {/* 3D-Projected Live Speech & Action Bubbles */}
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
          if (patrollingRef.current.has(agent.id)) {
            actionLine = locale === 'tr' ? 'Düşman var mı?' : 'Is there an enemy?';
          } else if (isRunningTool && latestTool) {
            actionLine = describeToolAction(latestTool.toolName, latestTool.summary, locale);
          } else if (latestTool?.status === 'failed' || agent.status === 'failed') {
            actionLine = t(locale, 'officeError');
          } else if (agent.status === 'idle' && agent.roleTitle === 'manager') {
            actionLine = locale === 'tr' ? 'Komut bekliyor' : 'Waiting for a command';
          } else if (agent.status === 'completed') {
            actionLine = staysSeated(agent) ? t(locale, 'officeDone') : t(locale, 'officeBreak');
          }

          const palette = AGENT_PALETTES[idx % AGENT_PALETTES.length];
          const prov = getProviderMeta(agent.provider);
          // Ekip üyeleri: araç çalıştırmıyor ve seçili değilse yalnızca küçük ad etiketi (balon kalabalığını önler)
          const compact = !staysSeated(agent) && !isSelected && !isRunningTool;

          return (
            <button
              key={agent.id}
              ref={(el) => {
                bubbleRefs.current[agent.id] = el;
              }}
              onClick={() => onSelect({ kind: 'agent', id: agent.id })}
              data-hidden={compact && agent.status === 'completed' ? '1' : '0'}
              style={{ opacity: 0, willChange: 'transform' }}
              className={`pointer-events-auto absolute top-0 left-0 max-w-[255px] rounded-xl border text-left shadow-xl backdrop-blur-md transition-colors cursor-pointer ${
                compact ? 'px-1.5 py-0.5 opacity-80' : 'px-2.5 py-1.5'
              } ${
                isLight
                  ? isSelected
                    ? 'border-sky-500 bg-white/95 ring-2 ring-sky-400/35 z-30'
                    : latestTool?.status === 'failed'
                      ? 'border-rose-500 bg-rose-50/95 z-20'
                      : isRunningTool
                        ? 'border-sky-400 bg-white/92 z-20'
                        : 'border-slate-300/90 bg-white/88 hover:border-slate-400 z-10'
                  : isSelected
                    ? 'border-cyan-400 bg-slate-950/95 ring-2 ring-cyan-400/35 z-30'
                    : latestTool?.status === 'failed'
                      ? 'border-rose-500/70 bg-rose-950/85 z-20'
                      : isRunningTool
                        ? 'border-cyan-400/60 bg-slate-950/90 z-20'
                        : 'border-slate-700/80 bg-slate-950/82 hover:border-slate-500 z-10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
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
                            ? '#10b981'
                            : palette.accent,
                    }}
                  />
                  <span
                    className={`truncate text-[11px] font-bold ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {agent.customName || agent.name}
                  </span>
                  {!compact && agent.roleTitle === 'manager' && typeof agent.teamIndex === 'number' && (
                    <span className="shrink-0 rounded border border-amber-400/60 bg-amber-400/15 px-1 font-mono text-[8px] font-bold text-amber-300">
                      {agent.teamIndex + 1}. {locale === 'tr' ? 'EKİP MÜDÜRÜ' : 'TEAM LEAD'}
                    </span>
                  )}
                  {!compact && (
                    <span
                      className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[8px] font-bold uppercase ${
                        isLight ? prov.badgeLight : prov.badgeDark
                      }`}
                    >
                      {prov.label}
                    </span>
                  )}
                </div>
                {!compact && (
                  <span
                    className={`shrink-0 font-mono text-[9px] ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {formatDuration(elapsed)}
                  </span>
                )}
              </div>
              {!compact && agent.managerName && (
                <div className="mt-0.5 truncate text-[9.5px] font-semibold" style={{ color: agent.teamColor ?? '#34d399' }}>
                  ↳ {locale === 'tr' ? 'Müdür' : 'Manager'}: {agent.managerName}
                  {agent.teamName ? ` · ${agent.teamName}` : ''}
                </div>
              )}
              {/* Molada olan ajanlarda balon kompakt (üst üste binmeyi azaltır) */}
              {!compact && (
                <div
                  className={`mt-0.5 truncate font-mono text-[10px] ${
                    isLight ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {actionLine}
                </div>
              )}
              {!compact && agent.task && (
                <div
                  className={`mt-0.5 truncate font-mono text-[10px] italic ${
                    isLight ? 'text-cyan-400' : 'text-cyan-300'
                  }`}
                >
                  ▸ {agent.task}
                  {agent.taskCompleted && ' ✅'}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Top-Left Camera Mode Bar */}
      <div
        className={`absolute top-3 left-3 z-30 flex flex-wrap items-center gap-1.5 rounded-xl border p-1.5 backdrop-blur-md shadow-xl ${
          isLight
            ? 'border-slate-300/90 bg-white/88'
            : 'border-slate-800/90 bg-slate-950/85'
        }`}
      >
        {(
          [
            { id: 'isometric', label: t(locale, 'camIsometric'), icon: Compass },
            { id: 'top', label: t(locale, 'camTop'), icon: Eye },
            { id: 'focus', label: t(locale, 'camFocus'), icon: Focus },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => switchCamera(id)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              cameraMode === id
                ? isLight
                  ? 'bg-sky-500/15 text-sky-700 border border-sky-400/50'
                  : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
        <div className={`mx-0.5 h-4 w-px ${isLight ? 'bg-slate-300' : 'bg-slate-800'}`} />
        <button
          onClick={() => setEcoMode((e) => !e)}
          title={
            locale === 'tr'
              ? 'Düşük GPU/CPU tüketimi için gölgeleri kapat ve 20 FPS hafif moda geç'
              : 'Disable shadows & cap 20 FPS for ultra-low CPU/GPU usage'
          }
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            ecoMode
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/45'
              : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          {locale === 'tr' ? 'Hafif Mod' : 'Eco Mode'}
        </button>
      </div>

      {/* Top-Right Dynamic Office Capacity & Provider Legend */}
      <div
        className={`pointer-events-none absolute top-3 right-3 z-20 hidden items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] backdrop-blur-md lg:flex ${
          isLight
            ? 'border-slate-300/80 bg-white/85 text-slate-700'
            : 'border-slate-800/80 bg-slate-950/80 text-slate-300'
        }`}
      >
        <Sparkles className="h-3.5 w-3.5 text-sky-500" />
        <span className="font-mono font-semibold">
          {agentsList.length} {t(locale, 'agentsUnit')} ·{' '}
          {3 + Math.max(8, Math.ceil(Math.max(0, agentsList.length - 1) / 8) * 8)}{' '}
          {locale === 'tr' ? 'masa' : 'desks'}
        </span>
        <span className="opacity-40">|</span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-indigo-400">
          ● Claude
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400">
          ● Codex
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-400">
          ● Hermes
        </span>
      </div>

      {/* Masa adı düzenleme penceresi (3D ofiste masaya tıklayınca açılır) */}
      {renameTarget && (
        <div
          className={`absolute z-40 w-[280px] rounded-xl border p-3 shadow-2xl backdrop-blur-md ${
            isLight ? 'border-slate-300 bg-white/95 text-slate-800' : 'border-cyan-500/40 bg-slate-950/95 text-slate-100'
          }`}
          style={{ left: renameTarget.x, top: renameTarget.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">
              {renameTarget.key.startsWith('section:') ? t(locale, 'renameSectionTitle') : t(locale, 'renameDeskTitle')}
            </span>
            <button
              onClick={() => setRenameTarget(null)}
              className="rounded px-1.5 text-xs text-slate-400 hover:text-rose-400 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <input
            autoFocus
            maxLength={28}
            value={renameTarget.value}
            onChange={(e) => setRenameTarget({ ...renameTarget, value: e.target.value })}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitRename(renameTarget.key, renameTarget.value.trim());
                setRenameTarget(null);
              } else if (e.key === 'Escape') {
                setRenameTarget(null);
              }
            }}
            className={`w-full rounded-lg border px-2.5 py-1.5 text-sm focus:outline-none ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
            }`}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500">{t(locale, 'renameDeskHint')}</span>
            <button
              onClick={() => {
                commitRename(renameTarget.key, renameTarget.value.trim());
                setRenameTarget(null);
              }}
              className="rounded-lg bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              {t(locale, 'saveLabel')}
            </button>
          </div>
        </div>
      )}

      {serverRepairNotice && (
        <section
          aria-label={locale === 'tr' ? 'Sunucu bakım simülasyonu' : 'Server maintenance simulation'}
          aria-live="polite"
          role="status"
          className={`absolute right-3 top-3 z-20 w-[min(90%,320px)] rounded-2xl border p-3 shadow-[0_12px_32px_rgba(0,0,0,0.25)] ${
            isLight
              ? 'border-slate-300 bg-white text-slate-900'
              : 'border-cyan-900/80 bg-[#07111f]/95 text-slate-100'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={`text-[9px] font-bold uppercase tracking-[0.16em] ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>
                {locale === 'tr' ? 'AI veri merkezi · simülasyon' : 'AI data core · simulation'}
              </p>
              <p className="mt-1 text-xs font-semibold">
                {serverRepairNotice.status === 'repairing'
                  ? locale === 'tr'
                    ? 'Bakım ekibi sunucuya müdahale ediyor'
                    : 'Technicians are servicing the rack'
                  : serverRepairNotice.status === 'complete'
                    ? locale === 'tr'
                      ? 'Bakım sekansı tamamlandı'
                      : 'Maintenance sequence complete'
                    : locale === 'tr'
                      ? 'Bakım için ofiste ajan yok'
                      : 'No office characters are available'}
              </p>
            </div>
            <button
              type="button"
              aria-label={locale === 'tr' ? 'Bakım bildirimini kapat' : 'Dismiss maintenance notice'}
              onClick={() => setServerRepairNotice(null)}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none ${
                isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              ×
            </button>
          </div>
          {serverRepairNotice.technicians.length > 0 && (
            <p className={`mt-2 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              {locale === 'tr' ? 'Teknisyenler' : 'Technicians'} · {serverRepairNotice.technicians.join(' · ')}
            </p>
          )}
          <p className={`mt-2 border-t pt-2 text-[9px] leading-relaxed ${isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
            {locale === 'tr'
              ? 'Bu, ofis içi görsel bir etkileşimdir; gerçek altyapı durumunu değiştirmez.'
              : 'This is an in-office visual interaction; it does not change real infrastructure.'}
          </p>
        </section>
      )}
    </div>
  );
};
