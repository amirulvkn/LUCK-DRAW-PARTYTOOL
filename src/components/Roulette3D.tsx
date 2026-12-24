import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Trophy } from 'lucide-react';
import { CATEGORY_STYLE, type Entry, type ThemeMode } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps, randomIntInclusive } from '../utils/random';

interface Roulette3DProps {
  eligible: Entry[];
  spinning: boolean;
  winner: Entry | null;
  durationMs: number;
  spinNonce: number;
  theme: ThemeMode;
  interactive?: boolean;
  spaceNonce?: number;
  onRequestSpace?: () => void;
  onSpinComplete: (selected?: Entry) => void;
  stageControls?: ReactNode;
}

type R3DPhase =
  | 'idle'
  | 'stage1_bouncing'
  | 'stage1_locking'
  | 'stage1_summary'
  | 'stage2_bouncing'
  | 'stage2_coasting'
  | 'stage2_winner';

interface PocketMeshSet {
  entry: Entry;
  index: number;
  angleCenter: number;
  wedgeMesh: THREE.Mesh;
  wedgeMat: THREE.MeshStandardMaterial;
  tileMesh: THREE.Mesh;
  tileMat: THREE.MeshBasicMaterial;
  tileTex: THREE.CanvasTexture;
  baseColorHex: number;
  alt: boolean;
}

interface BoardTileSet {
  entry: Entry;
  index: number;
  row: number;
  col: number;
  worldX: number;
  worldZ: number;
  baseMesh: THREE.Mesh;
  baseMat: THREE.MeshStandardMaterial;
  faceMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  faceTex: THREE.CanvasTexture;
  baseColorHex: number;
  alt: boolean;
}

// Reusable module-scope math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _curLook = new THREE.Vector3(0, 0.5, 0);
const _dummyObj = new THREE.Object3D();

const WHEEL_INNER_R = 1.68;
const WHEEL_OUTER_R = 4.82;
const POCKET_MID_R = 3.28;
const POCKET_FLOOR_Y = 0.48;
const RAIL_R = 5.45;
const RAIL_Y = 1.28;
const BALL_R = 0.31;
const TRAIL_COUNT = 10;

// Stage 1: ALL icons arranged 8 per line -> select 8 finalists -> Stage 2 roulette bowl
const GRID_COLS = 8;
const FINALIST_COUNT = 8;
const BOARD_TOP_Y = 0.32;

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function shuffleWithCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomIntInclusive(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp zero-padding emoji texture for both 3D board tiles (Stage 1) and wheel pockets (Stage 2) */
function drawIconCardTexture(
  entry: Entry,
  widthPx: number,
  heightPx: number,
  showName: boolean,
  isDark: boolean,
  highlighted: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, widthPx, heightPx);
    const minDim = Math.min(widthPx, heightPx);

    // Zero wasted padding — icon fills ~90% of tile
    const iconSize = showName ? Math.floor(minDim * 0.62) : Math.floor(minDim * 0.86);
    const iconY = showName ? heightPx * 0.44 : heightPx * 0.53;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${iconSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(entry.icon, widthPx / 2, iconY);

    // High-contrast number chip at top-left (board) or top-center (wheel pocket)
    const numStr = `#${entry.number}`;
    if (showName) {
      const numFont = Math.floor(minDim * 0.13);
      ctx.font = `900 ${numFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const numPadStr = `#${String(entry.number).padStart(3, '0')}`;
      const badgeW = Math.min(widthPx * 0.72, numPadStr.length * numFont * 0.76 + numFont * 0.8);
      const badgeH = numFont * 1.32;
      const badgeY = heightPx * 0.04;
      ctx.fillStyle = highlighted
        ? isDark
          ? 'rgba(0,0,0,0.92)'
          : 'rgba(255,255,255,0.96)'
        : isDark
          ? 'rgba(8,12,22,0.88)'
          : 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.roundRect((widthPx - badgeW) / 2, badgeY, badgeW, badgeH, badgeH * 0.35);
      ctx.fill();

      ctx.fillStyle = highlighted
        ? isDark
          ? '#FFE600'
          : '#000000'
        : isDark
          ? '#FDE68A'
          : '#0F172A';
      ctx.fillText(numPadStr, widthPx / 2, badgeY + badgeH / 2 + 1);

      const nameFont = Math.floor(minDim * 0.125);
      ctx.font = `800 ${nameFont}px system-ui, -apple-system, sans-serif`;
      const label = entry.name.length > 12 ? `${entry.name.slice(0, 11)}…` : entry.name;
      const pillW = Math.min(widthPx * 0.94, label.length * nameFont * 0.62 + nameFont * 0.9);
      const pillH = nameFont * 1.42;
      const pillY = heightPx - pillH - heightPx * 0.03;
      ctx.fillStyle = highlighted
        ? isDark
          ? 'rgba(0,0,0,0.92)'
          : 'rgba(255,255,255,0.96)'
        : isDark
          ? 'rgba(8,12,22,0.85)'
          : 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.roundRect((widthPx - pillW) / 2, pillY, pillW, pillH, pillH * 0.32);
      ctx.fill();

      ctx.fillStyle = highlighted
        ? isDark
          ? '#FFFFFF'
          : '#000000'
        : isDark
          ? '#FFFFFF'
          : '#0F172A';
      ctx.fillText(label, widthPx / 2, pillY + pillH / 2 + 1);
    } else {
      const numFont = Math.floor(minDim * 0.19);
      ctx.font = `900 ${numFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const badgeW = numStr.length * numFont * 0.64 + numFont * 0.65;
      const badgeH = numFont * 1.24;
      const badgeX = widthPx * 0.035;
      const badgeY = heightPx * 0.04;
      ctx.fillStyle = highlighted
        ? isDark
          ? 'rgba(0,0,0,0.94)'
          : 'rgba(255,255,255,0.96)'
        : isDark
          ? 'rgba(8,12,22,0.84)'
          : 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, badgeH * 0.3);
      ctx.fill();

      ctx.fillStyle = highlighted
        ? isDark
          ? '#FFE600'
          : '#000000'
        : isDark
          ? '#FDE68A'
          : '#0F172A';
      ctx.textAlign = 'left';
      ctx.fillText(numStr, badgeX + numFont * 0.32, badgeY + badgeH / 2 + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getBaseColor(entry: Entry, alt: boolean, isDark: boolean): number {
  if (isDark) {
    const cat = CATEGORY_STYLE[entry.category];
    const hex = alt ? cat.wheelAlt : cat.wheelColor;
    return parseInt(hex.replace('#', ''), 16);
  }
  return alt ? 0xe2e8f0 : 0xffffff;
}

export function Roulette3D({
  eligible,
  spinning,
  winner,
  durationMs,
  spinNonce,
  theme,
  interactive = false,
  spaceNonce = 0,
  onRequestSpace,
  onSpinComplete,
  stageControls,
}: Roulette3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<R3DPhase>('idle');
  const [finalists, setFinalists] = useState<Entry[]>([]);
  const [lockedFinalistIds, setLockedFinalistIds] = useState<Set<string>>(new Set());
  const [activeEntry, setActiveEntry] = useState<Entry | null>(null);
  const [championEntry, setChampionEntry] = useState<Entry | null>(null);
  const [spacePrompt, setSpacePrompt] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  // Refs synced for the single-mount Three.js loop
  const themeRef = useRef<ThemeMode>(theme);
  const spinningRef = useRef<boolean>(spinning);
  const interactiveRef = useRef<boolean>(interactive);
  const durationRef = useRef<number>(durationMs);
  const onSpinCompleteRef = useRef(onSpinComplete);
  const eligibleRef = useRef<Entry[]>(eligible);
  const winnerRef = useRef<Entry | null>(winner);
  const prevSpaceNonceRef = useRef<number>(spaceNonce);
  const spaceActionRef = useRef<(() => void) | null>(null);

  themeRef.current = theme;
  spinningRef.current = spinning;
  interactiveRef.current = interactive;
  durationRef.current = durationMs;
  onSpinCompleteRef.current = onSpinComplete;
  eligibleRef.current = eligible;
  winnerRef.current = winner;

  const engineApiRef = useRef<{
    applyTheme: (isDark: boolean) => void;
    startDrawRun: (pool: Entry[], isInteractive: boolean, totalMs: number) => void;
    resetIdle: (pool: Entry[]) => void;
  } | null>(null);

  // Forward Space presses to the active interactive action
  useEffect(() => {
    if (spaceNonce === prevSpaceNonceRef.current) return;
    prevSpaceNonceRef.current = spaceNonce;
    if (spinning && interactive && spaceActionRef.current) {
      const fn = spaceActionRef.current;
      spaceActionRef.current = null;
      fn();
    }
  }, [spaceNonce, spinning, interactive]);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.2, 160);
    camera.position.set(0, 10.6, 12.2);
    camera.lookAt(0, 0.4, 0);

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e1b18, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(10, 20, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 52;
    const sd = 15;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
    rimLight.position.set(-12, 11, -13);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xfde68a, 18, 34, 2);
    warmFill.position.set(0, 8.2, 0.5);
    scene.add(warmFill);

    // Studio floor disc
    const floorGeo = new THREE.CircleGeometry(60, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b111e,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdcb45c,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.3,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.14,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x2f1810,
      roughness: 0.38,
      metalness: 0.08,
    });

    // ════════════════════════════════════════════════════════════════
    // STAGE 1: FULL-POOL 3D GRID BOARD (ALL ICONS, 8 PER LINE)
    // ════════════════════════════════════════════════════════════════
    const boardGroup = new THREE.Group();
    boardGroup.visible = false;
    scene.add(boardGroup);

    let boardTiles: BoardTileSet[] = [];
    let boardFrameMesh: THREE.Mesh | null = null;
    let boardTrimMesh: THREE.Mesh | null = null;
    let boardWidth = 16.0;
    let boardDepth = 9.0;
    let boardTexW = 256;
    let boardTexH = 128;
    let boardHighlightIdx = -1;
    const boardLockedIndices = new Set<number>();
    let sharedTileBaseGeo: THREE.BoxGeometry | null = null;
    let sharedTileFaceGeo: THREE.PlaneGeometry | null = null;

    const disposeBoard = () => {
      for (const bt of boardTiles) {
        bt.baseMat.dispose();
        bt.faceMat.dispose();
        bt.faceTex.dispose();
        boardGroup.remove(bt.baseMesh);
        boardGroup.remove(bt.faceMesh);
      }
      boardTiles = [];
      if (sharedTileBaseGeo) {
        sharedTileBaseGeo.dispose();
        sharedTileBaseGeo = null;
      }
      if (sharedTileFaceGeo) {
        sharedTileFaceGeo.dispose();
        sharedTileFaceGeo = null;
      }
      if (boardFrameMesh) {
        boardFrameMesh.geometry.dispose();
        (boardFrameMesh.material as THREE.Material).dispose();
        boardGroup.remove(boardFrameMesh);
        boardFrameMesh = null;
      }
      if (boardTrimMesh) {
        boardTrimMesh.geometry.dispose();
        boardGroup.remove(boardTrimMesh);
        boardTrimMesh = null;
      }
      boardHighlightIdx = -1;
      boardLockedIndices.clear();
    };

    const setBoardTileState = (idx: number, highlighted: boolean, locked: boolean, isDark: boolean) => {
      const bt = boardTiles[idx];
      if (!bt) return;
      const lit = highlighted || locked;
      if (lit) {
        if (isDark) {
          bt.baseMat.color.setHex(0xffe600);
          bt.baseMat.emissive.setHex(0xffd000);
          bt.baseMat.emissiveIntensity = locked ? 0.65 : 0.48;
        } else {
          bt.baseMat.color.setHex(0x050505);
          bt.baseMat.emissive.setHex(0x000000);
          bt.baseMat.emissiveIntensity = 0;
        }
      } else {
        bt.baseMat.color.setHex(bt.baseColorHex);
        bt.baseMat.emissive.setHex(0x000000);
        bt.baseMat.emissiveIntensity = 0;
      }
      // Lift locked tiles slightly in 3D so the 8 chosen finalists pop physically off the board
      const targetY = locked ? 0.24 : highlighted ? 0.14 : 0;
      bt.baseMesh.position.y = BOARD_TOP_Y - 0.08 + targetY;
      bt.faceMesh.position.y = BOARD_TOP_Y + 0.02 + targetY;

      const nextTex = drawIconCardTexture(bt.entry, boardTexW, boardTexH, false, isDark, lit);
      nextTex.anisotropy = maxAniso;
      bt.faceTex.dispose();
      bt.faceTex = nextTex;
      bt.faceMat.map = nextTex;
      bt.faceMat.needsUpdate = true;
    };

    const rebuildBoard = (entries: Entry[]) => {
      disposeBoard();
      if (entries.length === 0) return;

      const isDark = themeRef.current === 'dark';
      const total = entries.length;
      const rows = Math.ceil(total / GRID_COLS);

      // Exact full-bleed 16:9 (1920x1080) rectangle filling all sides edge-to-edge
      const rect = container.getBoundingClientRect();
      const liveW = spinningRef.current ? window.innerWidth : rect.width || window.innerWidth;
      const liveH = spinningRef.current ? window.innerHeight : rect.height || window.innerHeight;
      const viewAspect = Math.max(1.2, Math.min(2.4, liveW / Math.max(1, liveH)));
      camera.aspect = viewAspect;
      camera.updateProjectionMatrix();

      const targetBoardW = 16.0;
      const targetBoardD = targetBoardW / viewAspect;
      const gapX = 0.04;
      const gapZ = 0.04;
      const tileW = (targetBoardW - (GRID_COLS - 1) * gapX) / GRID_COLS;
      const tileH = (targetBoardD - (rows - 1) * gapZ) / rows;

      boardWidth = targetBoardW;
      boardDepth = targetBoardD;
      // Match texture aspect ratio cleanly at crisp 1080p density
      boardTexW = 320;
      boardTexH = Math.max(64, Math.min(320, Math.round(320 * (tileH / tileW))));

      // Flush dark/slate tray directly underneath the rectangle (zero wasted side margin)
      const trayGeo = new THREE.BoxGeometry(boardWidth, 0.18, boardDepth);
      const trayMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x090d16 : 0xcbd5e1,
        roughness: 0.55,
        metalness: 0.18,
      });
      boardFrameMesh = new THREE.Mesh(trayGeo, trayMat);
      boardFrameMesh.position.set(0, 0.09, 0);
      boardFrameMesh.receiveShadow = true;
      boardGroup.add(boardFrameMesh);

      // Flush brass perimeter base
      const trimShape = new THREE.BoxGeometry(boardWidth + 0.02, 0.06, boardDepth + 0.02);
      boardTrimMesh = new THREE.Mesh(trimShape, brassMat);
      boardTrimMesh.position.set(0, 0.03, 0);
      boardGroup.add(boardTrimMesh);

      sharedTileBaseGeo = new THREE.BoxGeometry(tileW, 0.16, tileH);
      sharedTileFaceGeo = new THREE.PlaneGeometry(tileW, tileH);

      const startX = -boardWidth / 2 + tileW / 2;
      const startZ = -boardDepth / 2 + tileH / 2;

      for (let i = 0; i < total; i += 1) {
        const entry = entries[i];
        const row = Math.floor(i / GRID_COLS);
        const col = i % GRID_COLS;
        const alt = (row + col) % 2 === 1;
        const wx = startX + col * (tileW + gapX);
        const wz = startZ + row * (tileH + gapZ);

        const baseColorHex = getBaseColor(entry, alt, isDark);
        const baseMat = new THREE.MeshStandardMaterial({
          color: baseColorHex,
          roughness: isDark ? 0.42 : 0.55,
          metalness: isDark ? 0.12 : 0.04,
        });
        const baseMesh = new THREE.Mesh(sharedTileBaseGeo, baseMat);
        baseMesh.position.set(wx, BOARD_TOP_Y - 0.08, wz);
        baseMesh.castShadow = true;
        baseMesh.receiveShadow = true;
        boardGroup.add(baseMesh);

        const faceTex = drawIconCardTexture(entry, boardTexW, boardTexH, false, isDark, false);
        faceTex.anisotropy = maxAniso;
        const faceMat = new THREE.MeshBasicMaterial({
          map: faceTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const faceMesh = new THREE.Mesh(sharedTileFaceGeo, faceMat);
        faceMesh.position.set(wx, BOARD_TOP_Y + 0.02, wz);
        faceMesh.rotation.x = -Math.PI / 2;
        boardGroup.add(faceMesh);

        boardTiles.push({
          entry,
          index: i,
          row,
          col,
          worldX: wx,
          worldZ: wz,
          baseMesh,
          baseMat,
          faceMesh,
          faceMat,
          faceTex,
          baseColorHex,
          alt,
        });
      }
    };

    const highlightBoardTile = (idx: number) => {
      const isDark = themeRef.current === 'dark';
      if (boardHighlightIdx !== -1 && boardHighlightIdx !== idx && !boardLockedIndices.has(boardHighlightIdx)) {
        setBoardTileState(boardHighlightIdx, false, false, isDark);
      }
      boardHighlightIdx = idx;
      if (idx >= 0 && idx < boardTiles.length) {
        setBoardTileState(idx, true, boardLockedIndices.has(idx), isDark);
        setActiveEntry(boardTiles[idx].entry);
      }
    };

    // ════════════════════════════════════════════════════════════════
    // STAGE 2: COMPOSITE 3D ROULETTE BOWL & 8-POCKET SPINNING ROTOR
    // ════════════════════════════════════════════════════════════════
    const wheelSceneGroup = new THREE.Group();
    scene.add(wheelSceneGroup);

    const bowlShadowTex = createContactShadowTexture();
    const bowlShadowGeo = new THREE.PlaneGeometry(15.6, 15.6);
    const bowlShadowMat = new THREE.MeshBasicMaterial({
      map: bowlShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const bowlShadow = new THREE.Mesh(bowlShadowGeo, bowlShadowMat);
    bowlShadow.rotation.x = -Math.PI / 2;
    bowlShadow.position.y = 0.02;
    wheelSceneGroup.add(bowlShadow);

    const bowlGroup = new THREE.Group();
    wheelSceneGroup.add(bowlGroup);

    const bowlProfile = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(5.95, 0.02),
      new THREE.Vector2(6.3, 0.55),
      new THREE.Vector2(6.48, 1.38),
      new THREE.Vector2(6.32, 1.5),
      new THREE.Vector2(5.98, 1.46),
      new THREE.Vector2(5.04, 0.85),
      new THREE.Vector2(4.86, 0.5),
      new THREE.Vector2(4.8, 0.42),
      new THREE.Vector2(0.0, 0.42),
    ];
    const bowlLatheGeo = new THREE.LatheGeometry(bowlProfile, 72);
    const bowlMesh = new THREE.Mesh(bowlLatheGeo, woodMat);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    bowlGroup.add(bowlMesh);

    const trackGeo = new THREE.CylinderGeometry(6.02, 5.02, 0.62, 72, 1, true);
    const trackMat = new THREE.MeshStandardMaterial({
      color: 0x161c28,
      roughness: 0.25,
      metalness: 0.35,
      side: THREE.BackSide,
    });
    const trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.position.y = 1.15;
    trackMesh.receiveShadow = true;
    bowlGroup.add(trackMesh);

    const outerRimGeo = new THREE.TorusGeometry(6.24, 0.14, 18, 84);
    const outerRim = new THREE.Mesh(outerRimGeo, brassMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 1.48;
    outerRim.castShadow = true;
    bowlGroup.add(outerRim);

    const midRimGeo = new THREE.TorusGeometry(4.92, 0.075, 14, 84);
    const midRim = new THREE.Mesh(midRimGeo, brassMat);
    midRim.rotation.x = Math.PI / 2;
    midRim.position.y = 0.85;
    bowlGroup.add(midRim);

    const baseTrimGeo = new THREE.TorusGeometry(6.0, 0.08, 12, 84);
    const baseTrim = new THREE.Mesh(baseTrimGeo, brassMat);
    baseTrim.rotation.x = Math.PI / 2;
    baseTrim.position.y = 0.08;
    bowlGroup.add(baseTrim);

    // 8 Brass Diamond Deflectors
    const deflectorGeo = new THREE.OctahedronGeometry(0.18, 0);
    const deflectors = new THREE.InstancedMesh(deflectorGeo, brassMat, 8);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      _dummyObj.position.set(Math.cos(a) * 5.56, 1.19, Math.sin(a) * 5.56);
      _dummyObj.rotation.set(0.32, -a, i % 2 === 0 ? 0 : Math.PI / 4);
      _dummyObj.scale.set(1.0, 0.55, 1.75);
      _dummyObj.updateMatrix();
      deflectors.setMatrixAt(i, _dummyObj.matrix);
    }
    deflectors.instanceMatrix.needsUpdate = true;
    deflectors.computeBoundingSphere();
    bowlGroup.add(deflectors);

    // Spinning Rotor
    const rotorGroup = new THREE.Group();
    wheelSceneGroup.add(rotorGroup);

    const pocketsGroup = new THREE.Group();
    rotorGroup.add(pocketsGroup);

    const coneProfile = [
      new THREE.Vector2(0.0, 0.44),
      new THREE.Vector2(1.74, 0.44),
      new THREE.Vector2(1.66, 0.72),
      new THREE.Vector2(1.05, 1.2),
      new THREE.Vector2(0.46, 1.48),
      new THREE.Vector2(0.34, 1.98),
      new THREE.Vector2(0.0, 2.02),
    ];
    const coneGeo = new THREE.LatheGeometry(coneProfile, 48);
    const coneMesh = new THREE.Mesh(coneGeo, woodMat);
    coneMesh.castShadow = true;
    coneMesh.receiveShadow = true;
    rotorGroup.add(coneMesh);

    const hubRingGeo = new THREE.TorusGeometry(1.69, 0.08, 16, 64);
    const hubRing = new THREE.Mesh(hubRingGeo, brassMat);
    hubRing.rotation.x = Math.PI / 2;
    hubRing.position.y = 0.58;
    rotorGroup.add(hubRing);

    const spindleGeo = new THREE.CylinderGeometry(0.18, 0.34, 0.7, 24);
    const spindle = new THREE.Mesh(spindleGeo, brassMat);
    spindle.position.y = 2.15;
    spindle.castShadow = true;
    rotorGroup.add(spindle);

    const finialGeo = new THREE.SphereGeometry(0.26, 24, 24);
    const finial = new THREE.Mesh(finialGeo, brassMat);
    finial.position.y = 2.62;
    finial.castShadow = true;
    rotorGroup.add(finial);

    const armGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.35, 12);
    const tipGeo = new THREE.SphereGeometry(0.14, 16, 16);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const arm = new THREE.Mesh(armGeo, chromeMat);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = a;
      arm.position.set(0, 1.92, 0);
      arm.castShadow = true;
      rotorGroup.add(arm);

      const tip = new THREE.Mesh(tipGeo, brassMat);
      tip.position.set(Math.cos(a) * 1.18, 1.92, -Math.sin(a) * 1.18);
      rotorGroup.add(tip);
    }

    // ─── Hero 3D Jumping Ball + Contact Shadow + Comet Trail + Burst Ring ───
    const ballGeo = new THREE.SphereGeometry(BALL_R, 28, 28);
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: 0xffe600,
      emissiveIntensity: 0.24,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const ballShadowTex = createContactShadowTexture();
    const ballShadowGeo = new THREE.PlaneGeometry(1.05, 1.05);
    const ballShadowMat = new THREE.MeshBasicMaterial({
      map: ballShadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = POCKET_FLOOR_Y + 0.05;
    scene.add(ballShadow);

    const trailGeo = new THREE.SphereGeometry(BALL_R * 0.62, 12, 12);
    const trailMeshes: THREE.Mesh[] = [];
    const trailMats: THREE.MeshBasicMaterial[] = [];
    const trailPositions: THREE.Vector3[] = [];
    for (let i = 0; i < TRAIL_COUNT; i += 1) {
      const m = new THREE.MeshBasicMaterial({
        color: 0xffe600,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const s = new THREE.Mesh(trailGeo, m);
      s.visible = false;
      scene.add(s);
      trailMeshes.push(s);
      trailMats.push(m);
      trailPositions.push(new THREE.Vector3(0, 1, 0));
    }

    const burstGeo = new THREE.TorusGeometry(0.62, 0.075, 12, 48);
    const burstMat = new THREE.MeshBasicMaterial({
      color: 0xffe600,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const burstRing = new THREE.Mesh(burstGeo, burstMat);
    burstRing.rotation.x = Math.PI / 2;
    burstRing.visible = false;
    scene.add(burstRing);

    let burstTimer = 0;
    const triggerBurst = (x: number, y: number, z: number, colorHex = 0xffe600) => {
      burstRing.position.set(x, y, z);
      burstMat.color.setHex(colorHex);
      burstMat.opacity = 0.95;
      burstRing.scale.setScalar(0.5);
      burstRing.visible = true;
      burstTimer = 0.52;
    };

    // ─── Dynamic Stage 2 Wheel Pockets (8 Giant Wedges) ───
    let pocketSets: PocketMeshSet[] = [];
    let fretsMesh: THREE.InstancedMesh | null = null;
    let highlightedPocketIdx = -1;
    const lockedPocketIndices = new Set<number>();

    const disposePockets = () => {
      for (const ps of pocketSets) {
        ps.wedgeMesh.geometry.dispose();
        ps.wedgeMat.dispose();
        ps.tileMesh.geometry.dispose();
        ps.tileMat.dispose();
        ps.tileTex.dispose();
        pocketsGroup.remove(ps.wedgeMesh);
        pocketsGroup.remove(ps.tileMesh);
      }
      pocketSets = [];
      if (fretsMesh) {
        fretsMesh.geometry.dispose();
        pocketsGroup.remove(fretsMesh);
        fretsMesh = null;
      }
      highlightedPocketIdx = -1;
      lockedPocketIndices.clear();
    };

    const setPocketVisualState = (idx: number, highlighted: boolean, isDark: boolean) => {
      const ps = pocketSets[idx];
      if (!ps) return;
      if (highlighted) {
        if (isDark) {
          ps.wedgeMat.color.setHex(0xffe600);
          ps.wedgeMat.emissive.setHex(0xffd000);
          ps.wedgeMat.emissiveIntensity = 0.55;
        } else {
          ps.wedgeMat.color.setHex(0x050505);
          ps.wedgeMat.emissive.setHex(0x000000);
          ps.wedgeMat.emissiveIntensity = 0;
        }
      } else {
        ps.wedgeMat.color.setHex(ps.baseColorHex);
        ps.wedgeMat.emissive.setHex(0x000000);
        ps.wedgeMat.emissiveIntensity = 0;
      }
      const nextTex = drawIconCardTexture(ps.entry, 320, 320, true, isDark, highlighted);
      nextTex.anisotropy = maxAniso;
      ps.tileTex.dispose();
      ps.tileTex = nextTex;
      ps.tileMat.map = nextTex;
      ps.tileMat.needsUpdate = true;
    };

    const rebuildWheel = (entries: Entry[]) => {
      disposePockets();
      if (entries.length === 0) return;

      const isDark = themeRef.current === 'dark';
      const n = entries.length;
      const arc = (Math.PI * 2) / n;

      const fretGeo = new THREE.BoxGeometry(WHEEL_OUTER_R - WHEEL_INNER_R, 0.2, 0.06);
      fretsMesh = new THREE.InstancedMesh(fretGeo, brassMat, n);
      const midR = (WHEEL_INNER_R + WHEEL_OUTER_R) / 2;

      for (let i = 0; i < n; i += 1) {
        const entry = entries[i];
        const a0 = i * arc;
        const aMid = a0 + arc / 2;
        const alt = i % 2 === 1;

        const shape = new THREE.Shape();
        const segs = Math.max(4, Math.ceil((arc / (Math.PI * 2)) * 48));
        shape.moveTo(Math.cos(a0) * WHEEL_INNER_R, Math.sin(a0) * WHEEL_INNER_R);
        for (let s = 0; s <= segs; s += 1) {
          const a = a0 + (arc * s) / segs;
          shape.lineTo(Math.cos(a) * WHEEL_OUTER_R, Math.sin(a) * WHEEL_OUTER_R);
        }
        for (let s = segs; s >= 0; s -= 1) {
          const a = a0 + (arc * s) / segs;
          shape.lineTo(Math.cos(a) * WHEEL_INNER_R, Math.sin(a) * WHEEL_INNER_R);
        }
        shape.closePath();

        const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
        wedgeGeo.rotateX(Math.PI / 2);

        const baseColorHex = getBaseColor(entry, alt, isDark);
        const wedgeMat = new THREE.MeshStandardMaterial({
          color: baseColorHex,
          roughness: isDark ? 0.42 : 0.55,
          metalness: isDark ? 0.14 : 0.04,
        });
        const wedgeMesh = new THREE.Mesh(wedgeGeo, wedgeMat);
        wedgeMesh.position.y = POCKET_FLOOR_Y + 0.02;
        wedgeMesh.receiveShadow = true;
        pocketsGroup.add(wedgeMesh);

        const chordAtMid = 2 * POCKET_MID_R * Math.sin(arc / 2);
        const tileSize = Math.min(2.38, Math.max(0.85, chordAtMid * 0.92));
        const tileGeo = new THREE.PlaneGeometry(tileSize, tileSize);
        const tileTex = drawIconCardTexture(entry, 320, 320, true, isDark, false);
        tileTex.anisotropy = maxAniso;
        const tileMat = new THREE.MeshBasicMaterial({
          map: tileTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const tileMesh = new THREE.Mesh(tileGeo, tileMat);
        // Shape rotated by +PI/2 around X maps (x, y, 0) -> (x, 0, +y)
        const wx = Math.cos(aMid) * POCKET_MID_R;
        const wz = Math.sin(aMid) * POCKET_MID_R;
        tileMesh.position.set(wx, POCKET_FLOOR_Y + 0.034, wz);
        tileMesh.rotation.order = 'YXZ';
        tileMesh.rotation.y = -Math.PI / 2 - aMid;
        tileMesh.rotation.x = -Math.PI / 2;
        pocketsGroup.add(tileMesh);

        pocketSets.push({
          entry,
          index: i,
          angleCenter: aMid,
          wedgeMesh,
          wedgeMat,
          tileMesh,
          tileMat,
          tileTex,
          baseColorHex,
          alt,
        });

        const fx = Math.cos(a0) * midR;
        const fz = Math.sin(a0) * midR;
        _dummyObj.position.set(fx, POCKET_FLOOR_Y + 0.09, fz);
        _dummyObj.rotation.set(0, -a0, 0);
        _dummyObj.scale.set(1, 1, 1);
        _dummyObj.updateMatrix();
        fretsMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      fretsMesh.instanceMatrix.needsUpdate = true;
      fretsMesh.computeBoundingSphere();
      pocketsGroup.add(fretsMesh);
    };

    const applyTheme = (isDark: boolean) => {
      scene.background = new THREE.Color(isDark ? 0x090d16 : 0xf1f5f9);
      scene.fog = new THREE.Fog(isDark ? 0x090d16 : 0xf1f5f9, 34, 72);
      floorMat.color.setHex(isDark ? 0x0b101b : 0xe2e8f0);
      woodMat.color.setHex(isDark ? 0x311910 : 0x5c3a28);
      trackMat.color.setHex(isDark ? 0x121928 : 0xcbd5e1);
      hemiLight.color.setHex(isDark ? 0xdbeafe : 0xffffff);
      hemiLight.groundColor.setHex(isDark ? 0x1e1b18 : 0x94a3b8);
      hemiLight.intensity = isDark ? 0.72 : 1.05;
      bowlShadowMat.opacity = isDark ? 0.62 : 0.34;
      ballMat.emissive.setHex(isDark ? 0xffe600 : 0x000000);
      ballMat.emissiveIntensity = isDark ? 0.24 : 0;
      for (const m of trailMats) {
        m.color.setHex(isDark ? 0xffe600 : 0x0f172a);
      }
      if (boardFrameMesh) {
        (boardFrameMesh.material as THREE.MeshStandardMaterial).color.setHex(
          isDark ? 0x111726 : 0xcbd5e1
        );
      }
      for (let i = 0; i < boardTiles.length; i += 1) {
        const bt = boardTiles[i];
        bt.baseColorHex = getBaseColor(bt.entry, bt.alt, isDark);
        setBoardTileState(i, i === boardHighlightIdx, boardLockedIndices.has(i), isDark);
      }
      for (let i = 0; i < pocketSets.length; i += 1) {
        const ps = pocketSets[i];
        ps.baseColorHex = getBaseColor(ps.entry, ps.alt, isDark);
        const isLit = i === highlightedPocketIdx || lockedPocketIndices.has(i);
        setPocketVisualState(i, isLit, isDark);
      }
    };

    const highlightPocket = (idx: number) => {
      const isDark = themeRef.current === 'dark';
      if (highlightedPocketIdx !== -1 && highlightedPocketIdx !== idx && !lockedPocketIndices.has(highlightedPocketIdx)) {
        setPocketVisualState(highlightedPocketIdx, false, isDark);
      }
      highlightedPocketIdx = idx;
      if (idx >= 0 && idx < pocketSets.length) {
        setPocketVisualState(idx, true, isDark);
        setActiveEntry(pocketSets[idx].entry);
      }
    };

    const getPocketWorldPos = (idx: number, radius: number, y: number, out: THREE.Vector3) => {
      const ps = pocketSets[idx];
      if (!ps) {
        out.set(radius, y, 0);
        return out;
      }
      const worldA = ps.angleCenter - rotorGroup.rotation.y;
      out.set(Math.cos(worldA) * radius, y, Math.sin(worldA) * radius);
      return out;
    };

    // ─── Ball Jump & Draw State Machine ───
    let rotorAngle = 0;
    let rotorSpeed = 0.42;
    let targetRotorSpeed = 0.42;

    let ballPos = new THREE.Vector3(POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, 0);
    let jumpActive = false;
    let jumpElapsed = 0;
    let jumpDuration = 0.26;
    let jumpStart = new THREE.Vector3();
    let jumpPeakH = 1.65;
    let jumpTargetIdx = 0;
    let jumpTargetRail = false;
    let jumpTargetRailAngle = 0;
    let settleBounceCount = 0;
    let currentIdx = 0;

    let drawPhase: R3DPhase = 'idle';
    let runElapsedMs = 0;
    let runStartTime = 0;
    let runTotalMs = 9600;
    let runIsInteractive = false;
    let r1Finalists: Entry[] = [];
    let r1FinalistTileIndices: number[] = [];
    let r1LockIdx = 0;
    let r1StageTimer = 0;
    let r1WaitAfterStop = false;
    let r1ExtraHopsLeft = 0;

    let r2ExtraHopsTotal = 0;
    let r2ExtraHopsLeft = 0;
    let r2ChosenWinner: Entry | null = null;
    let r2WinnerPocketIdx = 0;
    let r2ZoomActive = false;
    let r2SummaryTimer = 0;

    let camAngle = 0;
    let trailTimer = 0;

    const isStage1Mode = () =>
      drawPhase === 'stage1_bouncing' ||
      drawPhase === 'stage1_locking' ||
      drawPhase === 'stage1_summary';

    const getBoardTargetPos = (idx: number, out: THREE.Vector3) => {
      const bt = boardTiles[idx];
      if (!bt) {
        out.set(0, BOARD_TOP_Y + BALL_R, 0);
        return out;
      }
      const lift = boardLockedIndices.has(idx) ? 0.24 : 0;
      out.set(bt.worldX, BOARD_TOP_Y + lift + BALL_R, bt.worldZ);
      return out;
    };

    const launchJump = (
      targetIdx: number,
      duration: number,
      peakHeight: number,
      playAudio: boolean,
      viaRail = false
    ) => {
      jumpStart.copy(ballPos);
      jumpTargetIdx = targetIdx;
      jumpTargetRail = viaRail;
      jumpTargetRailAngle = Math.random() * Math.PI * 2;
      jumpDuration = Math.max(0.08, duration);
      jumpPeakH = peakHeight;
      jumpElapsed = 0;
      jumpActive = true;
      if (playAudio) {
        soundEngine.playBallBounce(Math.min(1, peakHeight / 2.6));
      }
    };

    const launchBoardFreeJump = (playAudio: boolean) => {
      if (boardTiles.length === 0) return;
      let nextIdx = randomIntInclusive(0, boardTiles.length - 1);
      if (boardTiles.length > 1 && nextIdx === currentIdx) {
        nextIdx = (nextIdx + randomIntInclusive(1, boardTiles.length - 1)) % boardTiles.length;
      }
      const dur = 0.16 + Math.random() * 0.11;
      const peak = 1.45 + Math.random() * 1.95;
      launchJump(nextIdx, dur, peak, playAudio, false);
    };

    const launchWheelFreeJump = (playAudio: boolean) => {
      if (pocketSets.length === 0) return;
      let nextIdx = randomIntInclusive(0, pocketSets.length - 1);
      if (pocketSets.length > 1 && nextIdx === currentIdx) {
        nextIdx = (nextIdx + randomIntInclusive(1, pocketSets.length - 1)) % pocketSets.length;
      }
      const hitRail = Math.random() < 0.22;
      const dur = hitRail ? 0.26 + Math.random() * 0.14 : 0.19 + Math.random() * 0.14;
      const peak = hitRail ? 1.9 + Math.random() * 1.15 : 1.2 + Math.random() * 1.55;
      launchJump(nextIdx, dur, peak, playAudio, hitRail);
    };

    const beginStage2 = (poolFinalists: Entry[]) => {
      boardGroup.visible = false;
      wheelSceneGroup.visible = true;
      ballMesh.scale.setScalar(1.0);
      rebuildWheel(poolFinalists);
      setFinalists(poolFinalists);
      setLockedFinalistIds(new Set(poolFinalists.map((f) => f.id)));
      drawPhase = 'stage2_bouncing';
      setPhase('stage2_bouncing');
      r2ZoomActive = false;
      r2SummaryTimer = 0;
      r2ChosenWinner = null;
      currentIdx = 0;
      targetRotorSpeed = 0.68;
      getPocketWorldPos(0, POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, ballPos);
      ballMesh.position.copy(ballPos);
      soundEngine.playStageTransition();
      launchWheelFreeJump(true);

      if (runIsInteractive) {
        setSpacePrompt('Roll Final Jump');
        spaceActionRef.current = () => {
          if (drawPhase !== 'stage2_bouncing') return;
          setSpacePrompt(null);
          const extra = randomFinalExtraSteps(); // 5 + random(1..10) => 6..15 unbiased jumps
          r2ExtraHopsTotal = extra;
          r2ExtraHopsLeft = extra;
          drawPhase = 'stage2_coasting';
          setPhase('stage2_coasting');
          targetRotorSpeed = 0.42;
        };
      }
    };

    const startDrawRun = (pool: Entry[], isInteractive: boolean, totalMs: number) => {
      if (pool.length === 0) return;
      runIsInteractive = isInteractive;
      runTotalMs = Math.max(6000, totalMs);
      runStartTime = performance.now();
      runElapsedMs = 0;
      setElapsedMs(0);
      setChampionEntry(null);
      setLockedFinalistIds(new Set());
      r2ZoomActive = false;
      r2ChosenWinner = null;
      spaceActionRef.current = null;
      settleBounceCount = 0;

      if (pool.length === 1) {
        boardGroup.visible = false;
        wheelSceneGroup.visible = true;
        ballMesh.scale.setScalar(1.0);
        rebuildWheel(pool);
        setFinalists(pool);
        r2ChosenWinner = pool[0];
        r2WinnerPocketIdx = 0;
        highlightPocket(0);
        drawPhase = 'stage2_winner';
        setPhase('stage2_winner');
        setChampionEntry(pool[0]);
        setSpacePrompt(null);
        r2ZoomActive = true;
        r2SummaryTimer = 1.25;
        return;
      }

      if (pool.length <= FINALIST_COUNT) {
        const shuffled = shuffleWithCrypto(pool);
        beginStage2(shuffled);
        return;
      }

      // STAGE 1: Put ALL eligible icons in an 8-per-line 3D board, ball jumps & selects 8 finalists
      const shuffledEntries = shuffleWithCrypto(pool);
      const pickedIndices = shuffleWithCrypto(shuffledEntries.map((_, i) => i)).slice(0, FINALIST_COUNT);
      r1FinalistTileIndices = pickedIndices;
      r1Finalists = pickedIndices.map((idx) => shuffledEntries[idx]);
      r1LockIdx = 0;
      r1StageTimer = 0;
      r1WaitAfterStop = false;
      r1ExtraHopsLeft = 0;

      wheelSceneGroup.visible = false;
      boardGroup.visible = true;
      ballMesh.scale.setScalar(1.18);
      rebuildBoard(shuffledEntries);
      setFinalists([]);
      drawPhase = 'stage1_bouncing';
      setPhase('stage1_bouncing');

      currentIdx = randomIntInclusive(0, shuffledEntries.length - 1);
      getBoardTargetPos(currentIdx, ballPos);
      ballMesh.position.copy(ballPos);
      highlightBoardTile(currentIdx);

      // Snap camera straight down for exact pixel-for-pixel 16:9 (1920x1080) rectangle fill
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const halfTanV = Math.tan(vFov / 2);
      const halfTanH = halfTanV * camera.aspect;
      const distV = (boardDepth * 0.5) / halfTanV;
      const distH = (boardWidth * 0.5) / halfTanH;
      const snapDist = Math.max(distV, distH);
      camera.position.set(0, BOARD_TOP_Y + snapDist, 0.001);
      _curLook.set(0, BOARD_TOP_Y, 0);
      camera.lookAt(_curLook);

      launchBoardFreeJump(true);

      if (isInteractive) {
        setSpacePrompt('Pick 8 Finalists');
        spaceActionRef.current = () => {
          if (drawPhase !== 'stage1_bouncing') return;
          setSpacePrompt(null);
          r1ExtraHopsLeft = randomFinalExtraSteps();
          r1WaitAfterStop = true;
        };
      } else {
        setSpacePrompt(null);
      }
    };

    const resetIdle = (pool: Entry[]) => {
      spaceActionRef.current = null;
      drawPhase = 'idle';
      setPhase('idle');
      setSpacePrompt(null);
      setChampionEntry(null);
      setLockedFinalistIds(new Set());
      setFinalists([]);
      r2ZoomActive = false;
      targetRotorSpeed = 0.28;

      boardGroup.visible = false;
      wheelSceneGroup.visible = true;
      ballMesh.scale.setScalar(1.0);
      const preview = pool.slice(0, Math.min(pool.length, FINALIST_COUNT));
      rebuildWheel(preview);
      if (preview.length > 0) {
        currentIdx = 0;
        getPocketWorldPos(0, POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, ballPos);
        ballMesh.position.copy(ballPos);
        launchWheelFreeJump(false);
      }
    };

    engineApiRef.current = { applyTheme, startDrawRun, resetIdle };

    applyTheme(themeRef.current === 'dark');
    if (spinningRef.current) {
      startDrawRun(eligibleRef.current, interactiveRef.current, durationRef.current);
    } else {
      resetIdle(eligibleRef.current);
    }

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const handleLanding = () => {
      // ─── Stage 1 Landing (8-per-line full board) ───
      if (isStage1Mode()) {
        currentIdx = jumpTargetIdx;
        getBoardTargetPos(currentIdx, ballPos);
        highlightBoardTile(currentIdx);

        if (drawPhase === 'stage1_bouncing') {
          if (r1WaitAfterStop) {
            r1ExtraHopsLeft -= 1;
            if (r1ExtraHopsLeft <= 0) {
              drawPhase = 'stage1_locking';
              setPhase('stage1_locking');
              r1WaitAfterStop = false;
            } else {
              launchBoardFreeJump(true);
              return;
            }
          } else if (!runIsInteractive && runElapsedMs >= runTotalMs * 0.34) {
            drawPhase = 'stage1_locking';
            setPhase('stage1_locking');
          } else {
            launchBoardFreeJump(true);
            return;
          }
        }

        if (drawPhase === 'stage1_locking') {
          if (r1LockIdx < r1FinalistTileIndices.length) {
            const targetTileIdx = r1FinalistTileIndices[r1LockIdx];
            if (currentIdx !== targetTileIdx) {
              // First jump straight to the next chosen finalist tile
              const hopTime = runIsInteractive
                ? 0.2
                : Math.max(0.16, (runTotalMs * 0.22) / Math.max(1, r1Finalists.length) / 1000);
              launchJump(targetTileIdx, hopTime, 1.85 + Math.random() * 0.7, true, false);
              return;
            }

            // Landed squarely on chosen finalist tile -> LOCK IT!
            boardLockedIndices.add(targetTileIdx);
            const bt = boardTiles[targetTileIdx];
            if (bt) {
              setBoardTileState(targetTileIdx, true, true, themeRef.current === 'dark');
              triggerBurst(
                bt.worldX,
                BOARD_TOP_Y + 0.38,
                bt.worldZ,
                themeRef.current === 'dark' ? 0xffe600 : 0x000000
              );
            }
            soundEngine.playLock(r1LockIdx);
            r1LockIdx += 1;
            const lockedSlice = r1Finalists.slice(0, r1LockIdx);
            setFinalists(lockedSlice);
            setLockedFinalistIds(new Set(lockedSlice.map((f) => f.id)));

            if (r1LockIdx < r1FinalistTileIndices.length) {
              const nextTileIdx = r1FinalistTileIndices[r1LockIdx];
              const hopTime = runIsInteractive
                ? 0.22
                : Math.max(0.18, (runTotalMs * 0.22) / Math.max(1, r1Finalists.length) / 1000);
              launchJump(nextTileIdx, hopTime, 2.0 + Math.random() * 0.85, false, false);
            } else {
              drawPhase = 'stage1_summary';
              setPhase('stage1_summary');
              r1StageTimer = runIsInteractive ? 1.15 : 1.05;
            }
          }
        }
        return;
      }

      // ─── Stage 2 / Idle Landing (8-pocket 3D Roulette Bowl) ───
      if (jumpTargetRail) {
        jumpTargetRail = false;
        const bounceDuration =
          drawPhase === 'stage2_coasting'
            ? 0.24 + (1 - r2ExtraHopsLeft / Math.max(1, r2ExtraHopsTotal)) * 0.14
            : 0.22;
        const nextIdx = randomIntInclusive(0, Math.max(0, pocketSets.length - 1));
        launchJump(nextIdx, bounceDuration, 1.35, drawPhase !== 'idle', false);
        return;
      }

      currentIdx = jumpTargetIdx;
      getPocketWorldPos(currentIdx, POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, ballPos);
      highlightPocket(currentIdx);

      if (drawPhase === 'idle') {
        launchWheelFreeJump(false);
        return;
      }

      if (drawPhase === 'stage2_bouncing') {
        if (!runIsInteractive && runElapsedMs >= runTotalMs * 0.78) {
          const extra = randomFinalExtraSteps();
          r2ExtraHopsTotal = extra;
          r2ExtraHopsLeft = extra;
          drawPhase = 'stage2_coasting';
          setPhase('stage2_coasting');
          targetRotorSpeed = 0.35;
        } else {
          launchWheelFreeJump(true);
          return;
        }
      }

      if (drawPhase === 'stage2_coasting') {
        if (r2ExtraHopsLeft > 0) {
          const prog = 1 - r2ExtraHopsLeft / Math.max(1, r2ExtraHopsTotal);
          r2ExtraHopsLeft -= 1;

          let nextIdx = randomIntInclusive(0, pocketSets.length - 1);
          if (pocketSets.length > 1 && nextIdx === currentIdx) {
            nextIdx = (nextIdx + randomIntInclusive(1, pocketSets.length - 1)) % pocketSets.length;
          }
          const hopDur = 0.14 + Math.pow(prog, 1.7) * 0.28;
          const peakH = 2.05 * (1 - prog * 0.62) + 0.38;
          targetRotorSpeed = 0.48 * (1 - prog * 0.72);
          launchJump(nextIdx, hopDur, peakH, true, false);
          return;
        }

        if (settleBounceCount === 0) {
          settleBounceCount = 1;
          launchJump(currentIdx, 0.16, 0.38, true, false);
          soundEngine.playDuelTick(false);
          return;
        }
        if (settleBounceCount === 1) {
          settleBounceCount = 2;
          launchJump(currentIdx, 0.12, 0.15, true, false);
          soundEngine.playDuelTick(true);
          return;
        }

        settleBounceCount = 0;
        const winEntry = pocketSets[currentIdx]?.entry ?? pocketSets[0]?.entry;
        if (winEntry) {
          r2ChosenWinner = winEntry;
          r2WinnerPocketIdx = currentIdx;
          lockedPocketIndices.add(currentIdx);
          setPocketVisualState(currentIdx, true, themeRef.current === 'dark');
          getPocketWorldPos(currentIdx, POCKET_MID_R, POCKET_FLOOR_Y + 0.18, _vec3B);
          triggerBurst(_vec3B.x, _vec3B.y, _vec3B.z, themeRef.current === 'dark' ? 0xffe600 : 0x000000);
          setChampionEntry(winEntry);
          drawPhase = 'stage2_winner';
          setPhase('stage2_winner');
          targetRotorSpeed = 0.08;
          r2ZoomActive = true;
          r2SummaryTimer = 1.45;
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (spinningRef.current && drawPhase !== 'idle' && drawPhase !== 'stage2_winner') {
        runElapsedMs = now - runStartTime;
        setElapsedMs(runElapsedMs);
      }

      if (!isStage1Mode()) {
        rotorSpeed = THREE.MathUtils.damp(rotorSpeed, targetRotorSpeed, 3.2, dt);
        rotorAngle += rotorSpeed * dt;
        rotorGroup.rotation.y = rotorAngle;
      }

      if (drawPhase === 'stage1_summary') {
        r1StageTimer -= dt;
        if (r1StageTimer <= 0) {
          beginStage2(r1Finalists);
        }
      } else if (drawPhase === 'stage2_winner') {
        r2SummaryTimer -= dt;
        if (r2SummaryTimer <= 0 && r2ChosenWinner) {
          const w = r2ChosenWinner;
          r2ChosenWinner = null;
          onSpinCompleteRef.current(w);
        }
      }

      // Advance ballistic ball jump
      const floorBaseY = isStage1Mode() ? BOARD_TOP_Y : POCKET_FLOOR_Y;
      if (jumpActive) {
        jumpElapsed += dt;
        const rawT = Math.min(1, jumpElapsed / jumpDuration);

        if (isStage1Mode()) {
          getBoardTargetPos(jumpTargetIdx, _vec3A);
        } else if (jumpTargetRail) {
          _vec3A.set(Math.cos(jumpTargetRailAngle) * RAIL_R, RAIL_Y + BALL_R, Math.sin(jumpTargetRailAngle) * RAIL_R);
        } else {
          getPocketWorldPos(jumpTargetIdx, POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, _vec3A);
        }

        ballPos.lerpVectors(jumpStart, _vec3A, rawT);
        ballPos.y += 4 * jumpPeakH * rawT * (1 - rawT);

        if (rawT > 0.72) {
          if (isStage1Mode() && boardTiles.length > 0) {
            highlightBoardTile(jumpTargetIdx);
          } else if (!jumpTargetRail && pocketSets.length > 0) {
            highlightPocket(jumpTargetIdx);
          }
        }

        if (rawT >= 1) {
          jumpActive = false;
          handleLanding();
        }
      } else if (isStage1Mode() && boardTiles.length > 0) {
        getBoardTargetPos(currentIdx, ballPos);
      } else if (pocketSets.length > 0) {
        getPocketWorldPos(currentIdx, POCKET_MID_R, POCKET_FLOOR_Y + BALL_R, ballPos);
      }

      ballMesh.position.copy(ballPos);

      // Contact shadow height feedback
      const heightAboveFloor = Math.max(0, ballPos.y - (floorBaseY + BALL_R));
      ballShadow.position.set(ballPos.x, floorBaseY + 0.055, ballPos.z);
      const sScale = THREE.MathUtils.clamp(1 + heightAboveFloor * 0.34, 0.9, 2.2);
      ballShadow.scale.setScalar(sScale);
      ballShadowMat.opacity = THREE.MathUtils.clamp(0.66 - heightAboveFloor * 0.2, 0.14, 0.66);

      // Comet jump trail
      trailTimer += dt;
      if (trailTimer >= 0.018) {
        trailTimer = 0;
        for (let i = TRAIL_COUNT - 1; i > 0; i -= 1) {
          trailPositions[i].copy(trailPositions[i - 1]);
        }
        trailPositions[0].copy(ballPos);
      }
      const showTrail = drawPhase !== 'stage2_winner' && heightAboveFloor > 0.12;
      for (let i = 0; i < TRAIL_COUNT; i += 1) {
        const mesh = trailMeshes[i];
        const mat = trailMats[i];
        if (!showTrail) {
          mat.opacity = 0;
          mesh.visible = false;
        } else {
          mesh.visible = true;
          mesh.position.copy(trailPositions[i]);
          const f = 1 - i / TRAIL_COUNT;
          mesh.scale.setScalar(f * 0.95);
          mat.opacity = f * 0.44;
        }
      }

      // Shockwave ring burst
      if (burstTimer > 0) {
        burstTimer -= dt;
        const p = 1 - Math.max(0, burstTimer / 0.52);
        burstRing.scale.setScalar(0.5 + p * 3.1);
        burstMat.opacity = (1 - p) * 0.92;
        if (burstTimer <= 0) burstRing.visible = false;
      }

      // Stage 1: straight-down 3D camera so left/right/top/bottom touch exact 1920x1080 (16:9) edges
      if (isStage1Mode()) {
        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const halfTanV = Math.tan(vFov / 2);
        const halfTanH = halfTanV * camera.aspect;
        const distV = (boardDepth * 0.5) / halfTanV;
        const distH = (boardWidth * 0.5) / halfTanH;
        const fitDist = Math.max(distV, distH);
        _camTarget.set(0, BOARD_TOP_Y + fitDist, 0.001);
        _lookTarget.set(0, BOARD_TOP_Y, 0);
      } else if (r2ZoomActive && pocketSets[r2WinnerPocketIdx]) {
        const wp = getPocketWorldPos(r2WinnerPocketIdx, POCKET_MID_R, POCKET_FLOOR_Y + 0.4, _vec3A);
        const dirA = Math.atan2(wp.z, wp.x);
        _camTarget.set(wp.x + Math.cos(dirA) * 5.2, 5.3, wp.z + Math.sin(dirA) * 5.2);
        _lookTarget.copy(wp);
      } else {
        camAngle += (drawPhase === 'idle' ? 0.14 : 0.22) * dt;
        const dist = drawPhase === 'stage2_bouncing' || drawPhase === 'stage2_coasting' ? 11.4 : 12.6;
        const camY = drawPhase === 'stage2_bouncing' || drawPhase === 'stage2_coasting' ? 10.1 : 10.9;
        _camTarget.set(Math.sin(camAngle) * dist * 0.28, camY, dist);
        _lookTarget.set(0, 0.35, 0);
      }
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 3.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 3.8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 3.8, dt);
      _curLook.x = THREE.MathUtils.damp(_curLook.x, _lookTarget.x, 4.2, dt);
      _curLook.y = THREE.MathUtils.damp(_curLook.y, _lookTarget.y, 4.2, dt);
      _curLook.z = THREE.MathUtils.damp(_curLook.z, _lookTarget.z, 4.2, dt);
      camera.lookAt(_curLook);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      disposeBoard();
      disposePockets();
      floorGeo.dispose();
      floorMat.dispose();
      bowlShadowGeo.dispose();
      bowlShadowMat.dispose();
      bowlShadowTex.dispose();
      bowlLatheGeo.dispose();
      woodMat.dispose();
      trackGeo.dispose();
      trackMat.dispose();
      brassMat.dispose();
      chromeMat.dispose();
      outerRimGeo.dispose();
      midRimGeo.dispose();
      baseTrimGeo.dispose();
      deflectorGeo.dispose();
      coneGeo.dispose();
      hubRingGeo.dispose();
      spindleGeo.dispose();
      finialGeo.dispose();
      armGeo.dispose();
      tipGeo.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      ballShadowGeo.dispose();
      ballShadowMat.dispose();
      ballShadowTex.dispose();
      trailGeo.dispose();
      for (const m of trailMats) m.dispose();
      burstGeo.dispose();
      burstMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      engineApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineApiRef.current?.applyTheme(theme === 'dark');
  }, [theme]);

  const eligibleSig = useMemo(() => eligible.map((e) => e.id).join(','), [eligible]);
  useEffect(() => {
    const api = engineApiRef.current;
    if (!api) return;
    if (spinning && eligible.length > 0) {
      api.startDrawRun(eligible, interactive, durationMs);
    } else if (!spinning) {
      api.resetIdle(eligible);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning, spinNonce, eligibleSig]);

  const progressPct = useMemo(() => {
    if (!spinning || interactive || durationMs <= 0) return 0;
    return Math.min(100, Math.round((elapsedMs / durationMs) * 100));
  }, [spinning, interactive, elapsedMs, durationMs]);

  const stageLabel =
    phase === 'stage1_bouncing' || phase === 'stage1_locking'
      ? `Round 1 · All ${eligible.length} (8/line) → Pick 8`
      : phase === 'stage1_summary'
        ? '8 Finalists Locked'
        : phase === 'stage2_bouncing'
          ? 'Round 2 · Final 8 → 1'
          : phase === 'stage2_coasting'
            ? 'Final Bounce…'
            : phase === 'stage2_winner'
              ? 'Winner!'
              : '3D Roulette';

  const isHighlightedEntry = (e: Entry) =>
    activeEntry?.id === e.id || championEntry?.id === e.id;

  return (
    <div
      className={
        spinning
          ? 'relative flex h-full w-full flex-col overflow-hidden bg-slate-100 dark:bg-[#090D16]'
          : 'relative h-[460px] sm:h-[540px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-lg dark:border-white/10 dark:bg-[#090D16]'
      }
    >
      {/* Isolated WebGL canvas container (true 0px-chrome fullscreen during Stage 1 rolling) */}
      <div
        ref={mountRef}
        className={
          spinning && !phase.startsWith('stage1')
            ? 'absolute inset-x-0 top-[20px] bottom-0'
            : 'absolute inset-0 h-full w-full'
        }
      />

      {/* Top HUD bar: hidden while rolling first draw (hover top edge to reveal); slim 20px otherwise */}
      {spinning && (
        <div
          className={
            phase === 'stage1_bouncing' || phase === 'stage1_locking'
              ? 'group fixed inset-x-0 top-0 z-30 h-[28px]'
              : 'relative z-20 shrink-0'
          }
        >
          <div
            className={`flex h-[20px] items-center justify-between gap-2 border-b border-slate-300/80 bg-white/95 px-2 leading-none transition-opacity duration-150 dark:border-white/10 dark:bg-[#080C15]/95 ${
              phase === 'stage1_bouncing' || phase === 'stage1_locking'
                ? 'opacity-0 group-hover:opacity-100'
                : 'opacity-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-[10px] font-extrabold tracking-tight text-amber-700 whitespace-nowrap leading-none dark:text-[#FFE600]">
                {stageLabel}
              </span>
              <span className="hidden sm:inline text-[9px] font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap leading-none dark:text-slate-300">
                {`${finalists.length}/8`}
              </span>
              {!interactive && progressPct > 0 && (
                <div className="hidden md:block h-1 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-100 dark:bg-[#FFE600]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {interactive && spacePrompt && (
                <button
                  type="button"
                  onClick={onRequestSpace}
                  className="inline-flex h-[16px] items-center gap-1 rounded-[4px] bg-[#FFE600] px-2 font-display text-[9px] font-black leading-none text-black hover:bg-[#FFF04D] whitespace-nowrap"
                >
                  <span className="rounded-[2px] bg-black/15 px-1 font-mono text-[8px] font-black leading-none">
                    SPACE
                  </span>
                  {spacePrompt}
                </button>
              )}
              {stageControls}
            </div>
          </div>
        </div>
      )}

      {/* Idle label overlay */}
      {!spinning && (
        <div className="pointer-events-none relative z-10 flex items-center justify-between px-4 py-3">
          <div className="rounded-lg border border-slate-300/80 bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-xs dark:border-white/12 dark:bg-[#090D16]/88 dark:text-amber-300">
            3D Roulette · All Icons (8/line) → 8 → 1
          </div>
          <div className="hidden sm:block rounded-lg border border-slate-300/80 bg-white/90 px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-600 dark:border-white/12 dark:bg-[#090D16]/88 dark:text-slate-300">
            {eligible.length} in pool
          </div>
        </div>
      )}

      {/* Live bouncing ball target readout (hidden during Stage 1 rolling to keep 1920x1080 clear) */}
      {spinning && activeEntry && !phase.startsWith('stage1') && (
        <div className="pointer-events-none relative z-20 flex justify-center pt-2 px-4">
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 shadow-md transition-colors duration-100 ${
              championEntry
                ? 'border-black bg-black text-white shadow-[0_0_24px_rgba(0,0,0,0.5)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:text-black dark:shadow-[0_0_28px_rgba(255,230,0,0.6)]'
                : 'border-slate-300 bg-white/90 text-slate-900 dark:border-white/15 dark:bg-[#0B101D]/90 dark:text-white'
            }`}
          >
            {championEntry && <Trophy className="h-3.5 w-3.5 shrink-0" />}
            <span className="text-lg leading-none select-none opacity-100" aria-hidden="true">
              {activeEntry.icon}
            </span>
            <span className="font-mono text-[11px] font-black tabular-nums opacity-85">
              #{String(activeEntry.number).padStart(3, '0')}
            </span>
            <span className="font-display text-xs sm:text-sm font-extrabold tracking-tight truncate max-w-[160px] sm:max-w-[220px]">
              {activeEntry.name}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Compact 8-Finalist Strip (Stage 1 shows only once picks start locking; Stage 2 always shows all 8) */}
      {spinning && (!phase.startsWith('stage1') || finalists.length > 0) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-20 flex w-full flex-col items-center px-2">
          <div className="grid w-full max-w-[780px] grid-cols-4 sm:grid-cols-8 gap-1">
            {Array.from({ length: FINALIST_COUNT }, (_, slotIdx) => {
              const entry = finalists[slotIdx] ?? null;
              const isLocked = entry ? lockedFinalistIds.has(entry.id) : false;
              const isLit = entry ? isHighlightedEntry(entry) : false;
              const isChamp = entry && championEntry?.id === entry.id;

              return (
                <div
                  key={entry ? entry.id : `slot-${slotIdx}`}
                  className={`relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-md border transition-transform duration-150 ${
                    isLit || isChamp
                      ? 'z-10 scale-105 border-black bg-black text-white shadow-[0_0_20px_rgba(0,0,0,0.65)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:text-black dark:shadow-[0_0_24px_rgba(255,230,0,0.7)]'
                      : isLocked
                        ? 'border-slate-400 bg-white/95 text-slate-900 dark:border-amber-300/45 dark:bg-[#111827]/95 dark:text-white'
                        : 'border-slate-300/60 bg-white/55 text-slate-400 dark:border-white/10 dark:bg-[#0D1322]/65 dark:text-slate-600'
                  }`}
                  style={{ containerType: 'size' }}
                >
                  {entry ? (
                    <>
                      <span
                        className="select-none leading-none opacity-100"
                        style={{ fontSize: 'min(92cqw, 92cqh)' }}
                        aria-hidden="true"
                      >
                        {entry.icon}
                      </span>
                      <span
                        className={`pointer-events-none absolute top-0.5 left-0.5 rounded px-0.5 font-mono text-[8px] font-black leading-tight tabular-nums ${
                          isLit || isChamp
                            ? 'bg-white text-black dark:bg-black dark:text-[#FFE600]'
                            : 'bg-white/90 text-slate-900 dark:bg-black/80 dark:text-amber-300'
                        }`}
                      >
                        #{entry.number}
                      </span>
                    </>
                  ) : (
                    <span className="font-mono text-[10px] font-bold tabular-nums">
                      {slotIdx + 1}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
