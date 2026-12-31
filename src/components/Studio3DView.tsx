import {
  Box,
  Camera,
  Cloud,
  Download,
  Film,
  Grid,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Move,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { formatBytes } from '../lib/format';
import { fmt } from '../lib/i18n';
import type { SupportedLocale } from '../lib/i18nTypes';
import type { ToolModule } from '../lib/smartRouter';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { hasSignificantTransparency } from '../lib/emblem3d';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { STUDIO3D_EXTRA_LOCALES } from '../lib/studio3dExtraLocales';
import {
  parsePromptToBlueprint,
  QUICK_OBJECT_PROMPTS,
} from '../lib/proceduralAssembler';
import { buildProceduralObject } from '../lib/proceduralBuilders';
import {
  tryFreeCloudImageTo3D,
  tryFreeCloudTextToImage,
} from '../lib/aiCloud3dBridge';
import { buildOpentypeVectorText3D, loadDefaultTtfFontBuffer } from '../lib/vectorText3d';
import {
  DEFAULT_MATERIAL,
  DEFAULT_TRANSFORM,
  LIGHTING_PRESETS,
  MATERIAL_PRESETS,
  PRIMITIVE_OPTIONS,
  computeAutoFitScale,
  formatCountCompact,
  get3DFileExtension,
  is3DModelFile,
  replaceFileExt,
  type LightingPresetId,
  type MaterialPresetId,
  type MaterialState,
  type MeshStats,
  type PrimitiveKind,
  type TransformState,
} from '../lib/threeStudio';
import type { Image3DMode, Text3DFontId, Text3DPresetId } from '../lib/threeMeshBuilder';
import {
  buildImage3DObject,
  buildText3DObject,
  createSampleColorfulLogoCanvas,
  prepareExportableSceneClone,
} from '../lib/threeStudioGenerators';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import { triggerDownload } from '../lib/zipExporter';
import { ConfettiBurst } from './ConfettiBurst';
import { SendToMenu } from './SendToMenu';

interface Studio3DViewProps {
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<unknown>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, celebrate?: boolean) => void;
}

interface ThreeRuntime {
  THREE: typeof import('three');
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  renderer: import('three').WebGLRenderer;
  controls: import('three/examples/jsm/controls/OrbitControls.js').OrbitControls;
  transformControls: import('three/examples/jsm/controls/TransformControls.js').TransformControls;
  gizmoHelper: import('three').Object3D;
  grid: import('three').GridHelper;
  shadowPlane: import('three').Mesh;
  hemiLight: import('three').HemisphereLight;
  keyLight: import('three').DirectionalLight;
  fillLight: import('three').DirectionalLight;
  rimLight: import('three').DirectionalLight;
  modelRoot: import('three').Group;
  envTexture: import('three').Texture;
  isSoftwareGl: boolean;
  requestRender: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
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

function disposeMaterialSet(
  THREE: typeof import('three'),
  matOrArr: import('three').Material | import('three').Material[] | undefined,
  disposedMats: Set<import('three').Material>,
  disposedTex: Set<import('three').Texture>
): void {
  if (!matOrArr) return;
  const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
  for (const mat of mats) {
    if (disposedMats.has(mat)) continue;
    disposedMats.add(mat);
    const record = mat as unknown as Record<string, unknown>;
    for (const val of Object.values(record)) {
      if (val instanceof THREE.Texture && !disposedTex.has(val)) {
        disposedTex.add(val);
        val.dispose();
      }
    }
    mat.dispose();
  }
}

function disposeObject3D(
  THREE: typeof import('three'),
  root: import('three').Object3D
): void {
  const disposedGeos = new Set<import('three').BufferGeometry>();
  const disposedMats = new Set<import('three').Material>();
  const disposedTex = new Set<import('three').Texture>();

  root.traverse((obj) => {
    const mesh = obj as import('three').Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    disposeMaterialSet(THREE, mesh.material, disposedMats, disposedTex);
    const orig = mesh.userData.__dpOriginalMat as
      | import('three').Material
      | import('three').Material[]
      | undefined;
    if (orig) {
      disposeMaterialSet(THREE, orig, disposedMats, disposedTex);
      delete mesh.userData.__dpOriginalMat;
    }
  });
}

function computeStats(
  THREE: typeof import('three'),
  group: import('three').Object3D
): MeshStats {
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    const m = obj as import('three').Mesh;
    if (!m.isMesh || !m.geometry) return;
    const instCount = (obj as import('three').InstancedMesh).isInstancedMesh
      ? Math.max(1, (obj as import('three').InstancedMesh).count)
      : 1;
    meshes += 1;
    const pos = m.geometry.getAttribute('position');
    if (pos) vertices += pos.count * instCount;
    const idx = m.geometry.getIndex();
    if (idx) triangles += Math.floor(idx.count / 3) * instCount;
    else if (pos) triangles += Math.floor(pos.count / 3) * instCount;
  });
  const box = new THREE.Box3().setFromObject(group);
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return {
    meshes,
    vertices,
    triangles,
    width: Number(size.x.toFixed(2)),
    height: Number(size.y.toFixed(2)),
    depth: Number(size.z.toFixed(2)),
  };
}

function groundAndCenterObject(
  THREE: typeof import('three'),
  obj: import('three').Object3D,
  targetExtent = 2.2
): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const fit = computeAutoFitScale(size.x, size.y, size.z, targetExtent);
  obj.scale.multiplyScalar(fit);
  obj.position.set(
    -center.x * fit,
    -box.min.y * fit,
    -center.z * fit
  );
  obj.updateMatrixWorld(true);
}

function createSamplePrismSculpture(
  THREE: typeof import('three'),
  isSoftwareGl = false
): import('three').Group {
  const group = new THREE.Group();
  group.name = 'DropPress_Prism_Showcase';

  const baseGeo = new THREE.CylinderGeometry(1.12, 1.24, 0.24, 8);
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.78,
    roughness: 0.26,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.12;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const ringGeo = new THREE.TorusGeometry(0.92, 0.032, 16, 64);
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#06B6D4',
    emissive: '#06B6D4',
    emissiveIntensity: 1.35,
    metalness: 0.4,
    roughness: 0.18,
  });
  const glowRing = new THREE.Mesh(ringGeo, ringMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.245;
  group.add(glowRing);

  const plinthGeo = new THREE.CylinderGeometry(0.56, 0.72, 0.34, 32);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.85,
    roughness: 0.22,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.41;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const crystalGeo = new THREE.OctahedronGeometry(0.76, 0);
  crystalGeo.scale(0.86, 1.28, 0.86);
  const crystalMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: '#6366F1',
        metalness: 0.28,
        roughness: 0.12,
        transparent: true,
        opacity: 0.76,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#6366F1',
        metalness: 0.18,
        roughness: 0.08,
        transmission: 0.55,
        thickness: 0.9,
        ior: 1.48,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.name = 'Prism_Crystal';
  crystal.position.y = 1.42;
  crystal.castShadow = true;
  group.add(crystal);

  const coreGeo = new THREE.IcosahedronGeometry(0.32, 2);
  const coreMat = new THREE.MeshStandardMaterial({
    color: '#67E8F9',
    emissive: '#06B6D4',
    emissiveIntensity: 1.65,
    metalness: 0.2,
    roughness: 0.15,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 1.42;
  group.add(core);

  const orbitMat1 = new THREE.MeshStandardMaterial({
    color: '#38BDF8',
    metalness: 0.9,
    roughness: 0.16,
  });
  const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.024, 16, 72), orbitMat1);
  orbit1.position.y = 1.42;
  orbit1.rotation.set(0.68, 0.35, 0.15);
  orbit1.castShadow = true;
  group.add(orbit1);

  const orbitMat2 = new THREE.MeshStandardMaterial({
    color: '#818CF8',
    emissive: '#6366F1',
    emissiveIntensity: 0.45,
    metalness: 0.82,
    roughness: 0.22,
  });
  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.018, 14, 72), orbitMat2);
  orbit2.position.y = 1.42;
  orbit2.rotation.set(-0.52, 1.1, 0.42);
  group.add(orbit2);

  return group;
}

function createPrimitiveMesh(
  THREE: typeof import('three'),
  kind: PrimitiveKind,
  matState: MaterialState
): import('three').Mesh {
  let geo: import('three').BufferGeometry;
  switch (kind) {
    case 'box':
      geo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
      break;
    case 'sphere':
      geo = new THREE.SphereGeometry(0.75, 48, 32);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.65, 0.65, 1.35, 48);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.75, 1.5, 48);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(0.72, 0.26, 28, 72);
      break;
    case 'icosahedron':
    default:
      geo = new THREE.IcosahedronGeometry(0.82, 1);
      break;
  }
  const mat = new THREE.MeshStandardMaterial({
    color: matState.color,
    metalness: matState.metalness,
    roughness: matState.roughness,
    emissive: matState.emissive,
    emissiveIntensity: matState.emissiveIntensity,
    wireframe: matState.wireframe,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `Primitive_${kind}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const DEFAULT_RES_FOR_MODE: Record<Image3DMode, number> = {
  emblem: 180,
  volumetric: 112,
  relief: 120,
  cutout: 56,
  voxel: 30,
};

export function Studio3DView({
  locale = 'en',
  initialFile,
  onNotify,
  onSaveToVault,
  onSendTo,
  onRecordSavings,
}: Studio3DViewProps) {
  const s3d = STUDIO3D_LOCALES[locale];
  const sx = STUDIO3D_EXTRA_LOCALES[locale];
  const aiCopy = AI_HUB_LOCALES[locale];

  const mountRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<ThreeRuntime | null>(null);
  const webglUnavailableRef = useRef(s3d.webglUnavailable);
  webglUnavailableRef.current = s3d.webglUnavailable;
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const spinRef = useRef(true);
  const lastInitialTokenRef = useRef<number | null>(null);
  const sourceImageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageFileRef = useRef<File | null>(null);
  const sourceImageNameRef = useRef<string>('colorful-logo.png');
  const sourceDepthMapRef = useRef<{ data: Float32Array; width: number; height: number } | null>(null);
  const customFontBufferRef = useRef<ArrayBuffer | null>(null);
  const rebuildTimerRef = useRef<number | null>(null);
  const suppressTransformSyncRef = useRef(false);
  const isDraggingGizmoRef = useRef(false);
  const gizmoModeRef = useRef<'off' | 'translate' | 'rotate' | 'scale'>('off');
  const recordingRef = useRef(false);
  const loadModelFileRef = useRef<((file: File) => Promise<void>) | null>(null);

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ pct: number; label: string } | null>(null);
  const [cloudFallbackBanner, setCloudFallbackBanner] = useState<{
    kind: 'image' | 'text';
    message: string;
  } | null>(null);
  const [recordingWebm, setRecordingWebm] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [activeTab, setActiveTab] = useState<'scene' | 'image3d' | 'text3d' | 'export'>('scene');
  const [burstKey, setBurstKey] = useState(0);
  const [lastPngExport, setLastPngExport] = useState<{ blob: Blob; filename: string } | null>(null);

  const [lightingId, setLightingId] = useState<LightingPresetId>('obsidian-rim');
  const [showGrid, setShowGrid] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);
  const [gizmoMode, setGizmoMode] = useState<'off' | 'translate' | 'rotate' | 'scale'>('off');
  const [materialPreset, setMaterialPreset] = useState<MaterialPresetId>('original');
  const [modelName, setModelName] = useState('prism-showcase.glb');
  const [stats, setStats] = useState<MeshStats>({
    meshes: 0,
    vertices: 0,
    triangles: 0,
    width: 0,
    height: 0,
    depth: 0,
  });

  const [transform, setTransform] = useState<TransformState>(DEFAULT_TRANSFORM);
  const [material, setMaterial] = useState<MaterialState>(DEFAULT_MATERIAL);
  const [hasCustomImported, setHasCustomImported] = useState(false);

  // Full-Color 3D Emblem (default) & 360° Volumetric Depth Pillow controls
  const [imgMode, setImgMode] = useState<Image3DMode>('emblem');
  const [imgResolution, setImgResolution] = useState<number>(DEFAULT_RES_FOR_MODE.emblem);
  const [imgDepth, setImgDepth] = useState<number>(0.62);
  const [imgBaseThickness, setImgBaseThickness] = useState<number>(0.18);
  const [imgMicroDetail, setImgMicroDetail] = useState<number>(0.14);
  const [imgSmoothing, setImgSmoothing] = useState<number>(1);
  const [imgInvert, setImgInvert] = useState<boolean>(false);
  const [imgAlphaCutoff, setImgAlphaCutoff] = useState<number>(128);
  const [imgAutoCutout, setImgAutoCutout] = useState<boolean>(true);
  const [aiCloudBoost, setAiCloudBoost] = useState<boolean>(false);
  const [hasSourceImage, setHasSourceImage] = useState(false);

  // Zero-Key Text-to-3D Maker controls (Mode A: Smart 3D Object / Mode B: Vector Typography)
  const [textSubMode, setTextSubMode] = useState<'object' | 'type'>('object');
  const [objPrompt, setObjPrompt] = useState('cyber spaceship');
  const [textValue, setTextValue] = useState('DROP');
  const [textFont, setTextFont] = useState<Text3DFontId>('sans');
  const [customFontName, setCustomFontName] = useState<string | null>(null);
  const [textPreset, setTextPreset] = useState<Text3DPresetId>('two-tone');
  const [textFrontColor, setTextFrontColor] = useState('#22D3EE');
  const [textSideColor, setTextSideColor] = useState('#1E293B');
  const [textDepth, setTextDepth] = useState(0.45);
  const [textBevelThick, setTextBevelThick] = useState(0.05);
  const [textBevelSize, setTextBevelSize] = useState(0.04);
  const [textSpacing, setTextSpacing] = useState(0.35);
  const [textCurvedArc, setTextCurvedArc] = useState(false);

  spinRef.current = autoSpin;
  gizmoModeRef.current = gizmoMode;

  const localizedLightLabel = (id: LightingPresetId): string => {
    if (id === 'obsidian-rim') return s3d.lightObsidian;
    if (id === 'daylight-softbox') return s3d.lightDaylight;
    return s3d.lightCyber;
  };

  const localizedPrimLabel = (id: PrimitiveKind): string => {
    switch (id) {
      case 'box': return s3d.primBox;
      case 'sphere': return s3d.primSphere;
      case 'cylinder': return s3d.primCylinder;
      case 'cone': return s3d.primCone;
      case 'torus': return s3d.primTorus;
      case 'icosahedron': default: return s3d.primIcosahedron;
    }
  };

  const localizedImgModeName = useCallback(
    (mode: Image3DMode): string => {
      if (mode === 'emblem') return aiCopy.studio3dEmblemMode;
      if (mode === 'volumetric') return aiCopy.studio3dPillowMode;
      if (mode === 'cutout') return s3d.imgModeCutout;
      if (mode === 'voxel') return s3d.imgModeVoxel;
      return s3d.imgModeRelief;
    },
    [aiCopy.studio3dEmblemMode, aiCopy.studio3dPillowMode, s3d.imgModeCutout, s3d.imgModeRelief, s3d.imgModeVoxel]
  );

  const syncStats = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    setStats(computeStats(rt.THREE, rt.modelRoot));
  }, []);

  const clearModelRoot = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.transformControls.detach();
    rt.gizmoHelper.visible = false;
    disposeObject3D(rt.THREE, rt.modelRoot);
    while (rt.modelRoot.children.length > 0) {
      rt.modelRoot.remove(rt.modelRoot.children[0]);
    }
    rt.modelRoot.position.set(0, 0, 0);
    rt.modelRoot.rotation.set(0, 0, 0);
    rt.modelRoot.scale.set(1, 1, 1);
  }, []);

  const applyLightingPreset = useCallback((id: LightingPresetId) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const cfg = LIGHTING_PRESETS[id];
    const { THREE, scene, renderer, hemiLight, keyLight, fillLight, rimLight, grid, shadowPlane } = rt;

    scene.background = new THREE.Color(cfg.background);
    scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);
    renderer.toneMappingExposure = cfg.exposure;

    hemiLight.color.set(cfg.hemiSky);
    hemiLight.groundColor.set(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    keyLight.color.set(cfg.keyColor);
    keyLight.intensity = cfg.keyIntensity;
    keyLight.position.set(...cfg.keyPosition);

    fillLight.color.set(cfg.fillColor);
    fillLight.intensity = cfg.fillIntensity;
    fillLight.position.set(...cfg.fillPosition);

    rimLight.color.set(cfg.rimColor);
    rimLight.intensity = cfg.rimIntensity;
    rimLight.position.set(...cfg.rimPosition);

    // Rebuild GridHelper so vertex colors render true preset hues cleanly
    const wasGridVisible = grid.visible;
    scene.remove(grid);
    if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
    else grid.material.dispose();
    grid.geometry.dispose();
    const nextGrid = new THREE.GridHelper(12, 24, cfg.gridPrimary, cfg.gridSecondary);
    nextGrid.position.y = 0;
    nextGrid.visible = wasGridVisible;
    scene.add(nextGrid);
    rt.grid = nextGrid;

    const sMat = shadowPlane.material as import('three').MeshBasicMaterial;
    sMat.opacity = cfg.isLight ? 0.22 : 0.45;
    rt.requestRender();
  }, []);

  const loadSampleSculpture = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    clearModelRoot();
    const sculpture = createSamplePrismSculpture(rt.THREE, rt.isSoftwareGl);
    rt.modelRoot.add(sculpture);
    setTransform(DEFAULT_TRANSFORM);
    setMaterialPreset('original');
    setHasCustomImported(false);
    setModelName('prism-showcase.glb');
    syncStats();
    rt.requestRender();
  }, [clearModelRoot, syncStats]);

  // Dynamically initialize Three.js only when user enters 3D Studio
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let frameId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let cleanupFns: (() => void)[] = [];

    (async () => {
      try {
        const [THREE, { OrbitControls }, { TransformControls }, { RoomEnvironment }] =
          await Promise.all([
            import('three'),
            import('three/examples/jsm/controls/OrbitControls.js'),
            import('three/examples/jsm/controls/TransformControls.js'),
            import('three/examples/jsm/environments/RoomEnvironment.js'),
          ]);
        if (cancelled) return;

        const isSoftwareGl = detectSoftwareGl();
        const width = Math.max(container.clientWidth, 280);
        const height = Math.max(container.clientHeight, 260);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
        camera.position.set(3.2, 2.2, 4.0);

        const renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
        renderer.setSize(width, height);
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.shadowMap.enabled = !isSoftwareGl;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.touchAction = 'none';

        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTexture;
        pmremGenerator.dispose();

        const shadowPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(18, 18),
          new THREE.ShadowMaterial({ opacity: 0.45 })
        );
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = -0.002;
        shadowPlane.receiveShadow = true;
        scene.add(shadowPlane);

        const grid = new THREE.GridHelper(12, 24, 0x1e293b, 0x111827);
        grid.position.y = 0;
        scene.add(grid);

        const hemiLight = new THREE.HemisphereLight(0x67e8f9, 0x1e1b4b, 0.72);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
        keyLight.position.set(4.5, 6.5, 5);
        keyLight.castShadow = !isSoftwareGl;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -4;
        keyLight.shadow.camera.right = 4;
        keyLight.shadow.camera.top = 4;
        keyLight.shadow.camera.bottom = -4;
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 20;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.04;
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x6366f1, 0.9);
        fillLight.position.set(-5, 2.5, 3);
        scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.9);
        rimLight.position.set(-2, 4, -5.5);
        scene.add(rimLight);

        const modelRoot = new THREE.Group();
        modelRoot.name = 'DropPress_Scene_Root';
        scene.add(modelRoot);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !isSoftwareGl;
        controls.dampingFactor = 0.06;
        controls.minDistance = 1.1;
        controls.maxDistance = 18;
        controls.maxPolarAngle = Math.PI * 0.495;
        controls.target.set(0, 1.0, 0);
        controls.update();

        let renderBusy = false;
        let renderDirty = false;
        let disposed = false;

        const requestRender = () => {
          if (disposed) return;
          if (renderBusy) {
            renderDirty = true;
            return;
          }
          renderBusy = true;
          frameId = window.requestAnimationFrame(() => {
            if (disposed) return;
            renderDirty = false;
            controls.update();
            renderer.render(scene, camera);
            const done = () => {
              renderBusy = false;
              if (renderDirty && !disposed) requestRender();
            };
            if (isSoftwareGl) {
              frameId = window.setTimeout(done, 45);
            } else {
              done();
            }
          });
        };

        const onControlsChange = () => requestRender();
        controls.addEventListener('change', onControlsChange);
        cleanupFns.push(() => controls.removeEventListener('change', onControlsChange));

        const transformControls = new TransformControls(camera, renderer.domElement);
        const gizmoHelper = transformControls.getHelper();
        gizmoHelper.visible = false;
        scene.add(gizmoHelper);

        const rt: ThreeRuntime = {
          THREE,
          scene,
          camera,
          renderer,
          controls,
          transformControls,
          gizmoHelper,
          grid,
          shadowPlane,
          hemiLight,
          keyLight,
          fillLight,
          rimLight,
          modelRoot,
          envTexture,
          isSoftwareGl,
          requestRender,
        };
        runtimeRef.current = rt;

        const onGizmoDraggingChanged = (event: { value?: unknown }) => {
          const dragging = Boolean(event.value);
          isDraggingGizmoRef.current = dragging;
          controls.enabled = !dragging;
        };
        const onGizmoChange = () => requestRender();
        const onGizmoObjectChange = () => {
          const rad2deg = THREE.MathUtils.radToDeg;
          suppressTransformSyncRef.current = true;
          const avgScale = Number(
            (
              (Math.abs(modelRoot.scale.x) +
                Math.abs(modelRoot.scale.y) +
                Math.abs(modelRoot.scale.z)) /
              3
            ).toFixed(2)
          );
          setTransform({
            posX: Number(modelRoot.position.x.toFixed(2)),
            posY: Number(modelRoot.position.y.toFixed(2)),
            posZ: Number(modelRoot.position.z.toFixed(2)),
            rotX: Math.round(rad2deg(modelRoot.rotation.x)),
            rotY: Math.round(rad2deg(modelRoot.rotation.y)),
            rotZ: Math.round(rad2deg(modelRoot.rotation.z)),
            scale: Math.max(0.2, Math.min(3.5, avgScale)),
          });
          requestRender();
        };
        transformControls.addEventListener('dragging-changed', onGizmoDraggingChanged);
        transformControls.addEventListener('change', onGizmoChange);
        transformControls.addEventListener('objectChange', onGizmoObjectChange);
        cleanupFns.push(() => {
          transformControls.removeEventListener('dragging-changed', onGizmoDraggingChanged);
          transformControls.removeEventListener('change', onGizmoChange);
          transformControls.removeEventListener('objectChange', onGizmoObjectChange);
          transformControls.detach();
          scene.remove(gizmoHelper);
          transformControls.dispose();
        });

        const applyResize = (width: number, height: number) => {
          if (disposed) return;
          const w = Math.max(Math.round(width), 100);
          const h = Math.max(Math.round(height), 100);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        };
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            applyResize(entry.contentRect.width, entry.contentRect.height);
          });
          resizeObserver.observe(container);
        } else {
          const onWinResize = () => applyResize(container.clientWidth, container.clientHeight);
          window.addEventListener('resize', onWinResize);
          cleanupFns.push(() => window.removeEventListener('resize', onWinResize));
        }

        applyLightingPreset('obsidian-rim');
        const initialSculpture = createSamplePrismSculpture(THREE, isSoftwareGl);
        modelRoot.add(initialSculpture);
        setStats(computeStats(THREE, modelRoot));

        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }

        let lastTime = performance.now();
        let spinRaf = 0;
        const spinTick = (now: number) => {
          if (disposed) return;
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          if (
            !isSoftwareGl &&
            !recordingRef.current &&
            gizmoModeRef.current === 'off' &&
            !isDraggingGizmoRef.current &&
            spinRef.current &&
            modelRoot.children.length > 0
          ) {
            modelRoot.rotation.y += dt * 0.42;
            controls.update();
            renderer.render(scene, camera);
          }
          spinRaf = window.requestAnimationFrame(spinTick);
        };
        if (!isSoftwareGl) {
          spinRaf = window.requestAnimationFrame(spinTick);
        } else {
          requestRender();
        }
        cleanupFns.push(() => {
          if (spinRaf) window.cancelAnimationFrame(spinRaf);
        });

        cleanupFns.push(() => {
          disposed = true;
          if (rebuildTimerRef.current) window.clearTimeout(rebuildTimerRef.current);
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
          resizeObserver?.disconnect();
          controls.dispose();
          disposeObject3D(THREE, modelRoot);
          disposeObject3D(THREE, shadowPlane);
          if (Array.isArray(rt.grid.material)) rt.grid.material.forEach((m) => m.dispose());
          else rt.grid.material.dispose();
          rt.grid.geometry.dispose();
          envTexture.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
          runtimeRef.current = null;
        });

        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setInitError(err instanceof Error ? err.message : webglUnavailableRef.current);
        }
      }
    })();

    return () => {
      cancelled = true;
      for (const fn of cleanupFns) fn();
      cleanupFns = [];
      // Release lazily loaded AI cutout / depth tensors to protect mobile RAM
      void import('../lib/bgRemoval').then((m) => m.disposeSegmentationPipelines()).catch(() => {});
      void import('../lib/neuralDepth3d').then((m) => m.disposeDepthPipeline()).catch(() => {});
    };
  }, [applyLightingPreset]);

  useEffect(() => {
    if (ready) applyLightingPreset(lightingId);
  }, [applyLightingPreset, lightingId, ready]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.grid.visible = showGrid;
    rt.requestRender();
  }, [showGrid]);

  useEffect(() => {
    if (suppressTransformSyncRef.current) {
      suppressTransformSyncRef.current = false;
      return;
    }
    const rt = runtimeRef.current;
    if (!rt) return;
    const deg = rt.THREE.MathUtils.degToRad;
    rt.modelRoot.position.set(transform.posX, transform.posY, transform.posZ);
    rt.modelRoot.rotation.set(deg(transform.rotX), deg(transform.rotY), deg(transform.rotZ));
    rt.modelRoot.scale.setScalar(transform.scale);
    rt.requestRender();
  }, [transform]);

  // Attach/detach interactive TransformControls & bind W / E / R shortcuts
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt || !ready) return;
    if (gizmoMode === 'off' || rt.modelRoot.children.length === 0 || recordingWebm) {
      rt.transformControls.detach();
      rt.gizmoHelper.visible = false;
    } else {
      rt.transformControls.setMode(gizmoMode);
      rt.transformControls.attach(rt.modelRoot);
      rt.gizmoHelper.visible = true;
    }
    rt.requestRender();
  }, [gizmoMode, ready, stats.meshes, recordingWebm]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'w') setGizmoMode('translate');
      else if (key === 'e') setGizmoMode('rotate');
      else if (key === 'r') setGizmoMode('scale');
      else if (key === 'escape') setGizmoMode('off');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const applyMaterialPreset = useCallback(
    (presetId: MaterialPresetId) => {
      setMaterialPreset(presetId);
      const rt = runtimeRef.current;
      if (!rt) return;
      const spec = MATERIAL_PRESETS[presetId];

      rt.modelRoot.traverse((obj) => {
        const m = obj as import('three').Mesh;
        if (!m.isMesh) return;
        if (!m.userData.__dpOriginalMat) {
          m.userData.__dpOriginalMat = m.material;
        }
        const originalMat = m.userData.__dpOriginalMat as
          | import('three').Material
          | import('three').Material[];

        if (presetId === 'original') {
          if (m.material !== originalMat) {
            const oldArr = Array.isArray(m.material) ? m.material : [m.material];
            for (const om of oldArr) om.dispose();
            m.material = originalMat;
          }
          const origArr = Array.isArray(m.material) ? m.material : [m.material];
          for (const om of origArr) {
            if ('wireframe' in om) {
              (om as import('three').MeshStandardMaterial).wireframe = material.wireframe;
            }
          }
          return;
        }

        if (m.material !== originalMat) {
          const oldArr = Array.isArray(m.material) ? m.material : [m.material];
          for (const om of oldArr) om.dispose();
        }

        if (presetId === 'frosted-glass' && !rt.isSoftwareGl) {
          m.material = new rt.THREE.MeshPhysicalMaterial({
            color: spec.color,
            metalness: spec.metalness,
            roughness: spec.roughness,
            emissive: spec.emissive,
            emissiveIntensity: spec.emissiveIntensity,
            transmission: 0.9,
            thickness: 0.65,
            ior: 1.45,
            clearcoat: 0.6,
            wireframe: material.wireframe,
          });
        } else if (presetId === 'frosted-glass') {
          m.material = new rt.THREE.MeshStandardMaterial({
            color: spec.color,
            metalness: spec.metalness,
            roughness: spec.roughness,
            emissive: spec.emissive,
            emissiveIntensity: spec.emissiveIntensity,
            transparent: true,
            opacity: 0.45,
            wireframe: material.wireframe,
          });
        } else {
          m.material = new rt.THREE.MeshStandardMaterial({
            color: spec.color,
            metalness: spec.metalness,
            roughness: spec.roughness,
            emissive: spec.emissive,
            emissiveIntensity: spec.emissiveIntensity,
            wireframe: material.wireframe,
          });
        }
      });

      setMaterial((prev) => ({
        ...prev,
        color: spec.color,
        metalness: spec.metalness,
        roughness: spec.roughness,
        emissive: spec.emissive,
        emissiveIntensity: spec.emissiveIntensity,
      }));
      rt.requestRender();
    },
    [material.wireframe]
  );

  const applyMaterialPatch = useCallback(
    (patch: Partial<MaterialState>, forceAll = false) => {
      setMaterial((prev) => {
        const next = { ...prev, ...patch };
        const rt = runtimeRef.current;
        if (!rt) return next;
        rt.modelRoot.traverse((obj) => {
          const m = obj as import('three').Mesh;
          if (!m.isMesh) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if ('wireframe' in mat && typeof patch.wireframe === 'boolean') {
              (mat as import('three').MeshStandardMaterial).wireframe = next.wireframe;
            }
            if ((forceAll || !hasCustomImported) && mat instanceof rt.THREE.MeshStandardMaterial) {
              if (patch.color !== undefined) mat.color.set(next.color);
              if (patch.metalness !== undefined) mat.metalness = next.metalness;
              if (patch.roughness !== undefined) mat.roughness = next.roughness;
              if (patch.emissive !== undefined) mat.emissive.set(next.emissive);
              if (patch.emissiveIntensity !== undefined) {
                mat.emissiveIntensity = next.emissiveIntensity;
              }
            }
            mat.needsUpdate = true;
          }
        });
        rt.requestRender();
        return next;
      });
    },
    [hasCustomImported]
  );

  const frameCameraToObject = useCallback(
    (targetObj: import('three').Object3D, yawFactor = 0.28, pitchFactor = 0.22) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      const box = new rt.THREE.Box3().setFromObject(targetObj);
      if (box.isEmpty()) return;
      const size = box.getSize(new rt.THREE.Vector3());
      const center = box.getCenter(new rt.THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.5);
      const fovRad = rt.THREE.MathUtils.degToRad(rt.camera.fov);
      const aspect = Math.max(0.5, rt.camera.aspect || 1.2);
      const fitHeightDist = maxDim / (2 * Math.tan(fovRad / 2));
      const fitWidthDist = (size.x / aspect) / (2 * Math.tan(fovRad / 2));
      const dist = Math.max(2.1, Math.max(fitHeightDist, fitWidthDist) * 1.48);
      rt.camera.position.set(
        center.x + dist * yawFactor,
        Math.max(0.55, center.y + dist * pitchFactor),
        center.z + dist
      );
      rt.controls.target.copy(center);
      rt.controls.update();
    },
    []
  );

  // Build / rebuild Full-Color Image-to-3D from the current offscreen canvas
  const buildFromSourceCanvas = useCallback(
    async (
      canvas: HTMLCanvasElement,
      sourceName: string,
      opts?: Partial<{
        mode: Image3DMode;
        resolution: number;
        depth: number;
        baseThickness: number;
        smoothing: number;
        invert: boolean;
        alphaThreshold: number;
        autoCutout: boolean;
        microDetail: number;
        depthMap: Float32Array;
        depthMapWidth: number;
        depthMapHeight: number;
      }>,
      silent = false
    ) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      const mode = opts?.mode ?? imgMode;
      const resolution = opts?.resolution ?? imgResolution;
      const depth = opts?.depth ?? imgDepth;
      const baseThickness = opts?.baseThickness ?? imgBaseThickness;
      const smoothing = opts?.smoothing ?? imgSmoothing;
      const invert = opts?.invert ?? imgInvert;
      const alphaThreshold = opts?.alphaThreshold ?? imgAlphaCutoff;
      const autoCutout = opts?.autoCutout ?? imgAutoCutout;
      const microDetail = opts?.microDetail ?? imgMicroDetail;
      const activeDepth = opts?.depthMap
        ? {
            data: opts.depthMap,
            width: opts.depthMapWidth ?? canvas.width,
            height: opts.depthMapHeight ?? canvas.height,
          }
        : sourceDepthMapRef.current;

      setBusy(true);
      try {
        const obj3d = await buildImage3DObject(rt.THREE, canvas, {
          mode,
          resolution,
          depth,
          baseThickness,
          smoothing,
          invert,
          alphaThreshold,
          autoCutout,
          microDetail,
          depthMap: activeDepth?.data,
          depthMapWidth: activeDepth?.width,
          depthMapHeight: activeDepth?.height,
          wireframe: material.wireframe,
        });
        clearModelRoot();
        groundAndCenterObject(rt.THREE, obj3d, 2.35);
        rt.modelRoot.add(obj3d);
        setTransform({ ...DEFAULT_TRANSFORM, posY: 0.14 });
        setMaterialPreset('original');
        setHasCustomImported(true);
        setModelName(replaceFileExt(sourceName, 'glb'));
        syncStats();
        frameCameraToObject(rt.modelRoot, 0.34, 0.22);
        rt.requestRender();
        if (!silent) {
          setBurstKey((k) => k + 1);
          onRecordSavings?.(1, 1, true);
          onNotify(
            'success',
            fmt(s3d.toastImgConverted, { mode: localizedImgModeName(mode), name: sourceName })
          );
        }
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastImgErr);
      } finally {
        setBusy(false);
      }
    },
    [
      clearModelRoot,
      frameCameraToObject,
      imgAlphaCutoff,
      imgAutoCutout,
      imgBaseThickness,
      imgDepth,
      imgInvert,
      imgMicroDetail,
      imgMode,
      imgResolution,
      imgSmoothing,
      localizedImgModeName,
      material.wireframe,
      onNotify,
      s3d.toastImgConverted,
      s3d.toastImgErr,
      syncStats,
    ]
  );

  // Schedule smooth throttled live rebuild when Image-to-3D sliders move
  const scheduleImageRebuild = useCallback(
    (nextOpts: Partial<{
      mode: Image3DMode;
      resolution: number;
      depth: number;
      baseThickness: number;
      smoothing: number;
      invert: boolean;
      alphaThreshold: number;
      autoCutout: boolean;
      microDetail: number;
    }>) => {
      const canvas = sourceImageCanvasRef.current;
      if (!canvas) return;
      if (rebuildTimerRef.current) window.clearTimeout(rebuildTimerRef.current);
      rebuildTimerRef.current = window.setTimeout(() => {
        void buildFromSourceCanvas(canvas, sourceImageNameRef.current, nextOpts, true);
      }, 90);
    },
    [buildFromSourceCanvas]
  );

  const handleLoadImageFor3D = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const url = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(s3d.toastImgErr));
          el.src = url;
        });
        URL.revokeObjectURL(url);

        const maxSrc = 512;
        const scale = Math.min(1, maxSrc / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        let canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error(s3d.toastImgErr);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Mandatory auto-cutout via briaai/RMBG-1.4 when uploaded photo lacks transparency
        let cutoutDone = false;
        const initialRgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        if (imgAutoCutout && !hasSignificantTransparency(initialRgba, 128)) {
          try {
            setAiProgress({ pct: 8, label: aiCopy.studio3dAutoCutoutMsg });
            onNotify('info', aiCopy.studio3dAutoCutoutMsg);
            const { removeBackgroundWithAI } = await import('../lib/bgRemoval');
            const aiResult = await removeBackgroundWithAI(
              file,
              (pct, label) => setAiProgress({ pct: Math.min(95, pct), label }),
              'briaai/RMBG-1.4'
            );
            const bitmap = await createImageBitmap(aiResult.blob);
            const cutCanvas = document.createElement('canvas');
            cutCanvas.width = Math.max(1, Math.round(bitmap.width * Math.min(1, maxSrc / Math.max(bitmap.width, bitmap.height))));
            cutCanvas.height = Math.max(1, Math.round(bitmap.height * Math.min(1, maxSrc / Math.max(bitmap.width, bitmap.height))));
            const cutCtx = cutCanvas.getContext('2d');
            if (cutCtx) {
              cutCtx.drawImage(bitmap, 0, 0, cutCanvas.width, cutCanvas.height);
              canvas = cutCanvas;
              cutoutDone = true;
            }
            bitmap.close();
            URL.revokeObjectURL(aiResult.url);
          } catch {
            // Offline or WASM memory constrained — gracefully fall back to border flood cutout
          } finally {
            setAiProgress(null);
          }
        }

        sourceImageCanvasRef.current = canvas;
        sourceImageFileRef.current = file;
        sourceImageNameRef.current = file.name;
        sourceDepthMapRef.current = null;
        setHasSourceImage(true);
        setActiveTab('image3d');
        await buildFromSourceCanvas(canvas, file.name, cutoutDone ? { autoCutout: false } : undefined);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastImgErr);
        setBusy(false);
        setAiProgress(null);
      }
    },
    [aiCopy.studio3dAutoCutoutMsg, buildFromSourceCanvas, imgAutoCutout, onNotify, s3d.toastImgErr]
  );

  const handleRunNeuralSubjectCutout = useCallback(async () => {
    const canvas = sourceImageCanvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setAiProgress({ pct: 6, label: 'Caching AI Cutout Model locally...' });
    let cutCanvas = canvas;
    let cutoutSucceeded = false;
    try {
      let srcFile = sourceImageFileRef.current;
      if (!srcFile) {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) throw new Error(sx.toastAiCutoutFallback);
        srcFile = new File([blob], sourceImageNameRef.current, { type: 'image/png' });
      }
      const { removeBackgroundWithAI } = await import('../lib/bgRemoval');
      const result = await removeBackgroundWithAI(
        srcFile,
        (pct, label) => setAiProgress({ pct: Math.round(pct * 0.5), label }),
        'briaai/RMBG-1.4'
      );
      const bitmap = await createImageBitmap(result.blob);
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = bitmap.width;
      nextCanvas.height = bitmap.height;
      const ctx = nextCanvas.getContext('2d');
      if (ctx) ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      URL.revokeObjectURL(result.url);

      sourceImageCanvasRef.current = nextCanvas;
      cutCanvas = nextCanvas;
      cutoutSucceeded = true;
    } catch {
      onNotify('info', sx.toastAiCutoutFallback);
    }

    // Step 2: Run local Depth-Anything neural depth estimation for true 3D relief volume
    let neuralDepth: { data: Float32Array; width: number; height: number } | undefined;
    try {
      setAiProgress({ pct: 52, label: 'Caching AI Depth Model locally...' });
      const { estimateNeuralDepthFromCanvas } = await import('../lib/neuralDepth3d');
      const depthRes = await estimateNeuralDepthFromCanvas(cutCanvas, (pct, label) =>
        setAiProgress({ pct: Math.min(98, 50 + Math.round(pct * 0.48)), label })
      );
      neuralDepth = {
        data: depthRes.depthMap,
        width: depthRes.width,
        height: depthRes.height,
      };
      sourceDepthMapRef.current = neuralDepth;
    } catch {
      sourceDepthMapRef.current = null;
    }

    try {
      setAiProgress({ pct: 99, label: 'Building 3D solid mesh…' });
      await buildFromSourceCanvas(cutCanvas, sourceImageNameRef.current, {
        mode: 'volumetric',
        autoCutout: !cutoutSucceeded,
        alphaThreshold: 128,
        depthMap: neuralDepth?.data,
        depthMapWidth: neuralDepth?.width,
        depthMapHeight: neuralDepth?.height,
      });
      if (cutoutSucceeded || neuralDepth) {
        onNotify(
          'success',
          neuralDepth
            ? 'AI Cutout + Neural Depth 3D mesh ready!'
            : sx.toastAiCutoutDone
        );
      }
    } finally {
      setAiProgress(null);
      setBusy(false);
    }
  }, [buildFromSourceCanvas, onNotify, sx.toastAiCutoutDone, sx.toastAiCutoutFallback]);

  const isolateCanvasForCloud3D = useCallback(
    async (srcCanvas: HTMLCanvasElement, sourceFile: File | null, sourceName: string): Promise<Blob | null> => {
      let subjectCanvas = srcCanvas;
      try {
        const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          const rgba = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data;
          if (!hasSignificantTransparency(rgba, 128)) {
            setAiProgress({ pct: 12, label: '1/3 Isolating Subject (RMBG-1.4)…' });
            let inputFile = sourceFile;
            if (!inputFile) {
              const rawBlob = await new Promise<Blob | null>((res) => srcCanvas.toBlob(res, 'image/png'));
              if (rawBlob) {
                inputFile = new File([rawBlob], sourceName, { type: 'image/png' });
              }
            }
            if (inputFile) {
              const { removeBackgroundWithAI } = await import('../lib/bgRemoval');
              const cutRes = await removeBackgroundWithAI(
                inputFile,
                (pct) => setAiProgress({ pct: Math.min(34, 12 + Math.round(pct * 0.22)), label: '1/3 Isolating Subject (RMBG-1.4)…' }),
                'briaai/RMBG-1.4'
              );
              const bmp = await createImageBitmap(cutRes.blob);
              const isoCanvas = document.createElement('canvas');
              isoCanvas.width = bmp.width;
              isoCanvas.height = bmp.height;
              const isoCtx = isoCanvas.getContext('2d');
              if (isoCtx) {
                isoCtx.drawImage(bmp, 0, 0);
                subjectCanvas = isoCanvas;
              }
              bmp.close();
              URL.revokeObjectURL(cutRes.url);
            }
          }
        }
      } catch {
        // Proceed with original canvas if local cutout cannot run in this environment
      }

      // Composite isolated subject centered onto neutral white studio backdrop for TripoSR/TRELLIS/Hunyuan3D-2
      const out = document.createElement('canvas');
      out.width = 512;
      out.height = 512;
      const oCtx = out.getContext('2d');
      if (!oCtx) return null;
      oCtx.fillStyle = '#FFFFFF';
      oCtx.fillRect(0, 0, 512, 512);
      const scale = Math.min(440 / Math.max(1, subjectCanvas.width), 440 / Math.max(1, subjectCanvas.height));
      const dw = subjectCanvas.width * scale;
      const dh = subjectCanvas.height * scale;
      oCtx.drawImage(subjectCanvas, (512 - dw) / 2, (512 - dh) / 2, dw, dh);
      return new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
    },
    []
  );

  const handleGenerateFromCurrentImage = useCallback(async (forceCloud = false) => {
    const canvas = sourceImageCanvasRef.current;
    if (!canvas) {
      imageInputRef.current?.click();
      return;
    }
    setCloudFallbackBanner(null);
    if (aiCloudBoost || forceCloud) {
      setBusy(true);
      setAiProgress({ pct: 8, label: '1/3 Isolating Subject…' });
      try {
        const preparedBlob = await isolateCanvasForCloud3D(
          canvas,
          sourceImageFileRef.current,
          sourceImageNameRef.current
        );
        if (preparedBlob) {
          const cloud = await tryFreeCloudImageTo3D(preparedBlob, sourceImageNameRef.current, {
            timeoutMs: 22000,
            onProgress: (pct, label) => setAiProgress({ pct, label }),
          });
          if (cloud) {
            setAiProgress({ pct: 94, label: '3/3 Loading PBR .GLB…' });
            const file = new File([cloud.blob], cloud.filename, {
              type: cloud.ext === 'obj' ? 'model/obj' : 'model/gltf-binary',
            });
            await loadModelFileRef.current?.(file);
            onNotify('success', fmt(sx.toastCloudSuccess, { space: cloud.spaceId }));
            setAiProgress(null);
            setBusy(false);
            return;
          }
        }
        setCloudFallbackBanner({
          kind: 'image',
          message: 'Public GPU queue busy / Offline — generated local 3D mesh, click Retry Cloud 3D anytime.',
        });
      } catch {
        setCloudFallbackBanner({
          kind: 'image',
          message: 'Public GPU queue busy / Offline — generated local 3D mesh, click Retry Cloud 3D anytime.',
        });
      } finally {
        setAiProgress(null);
        setBusy(false);
      }
    }
    await buildFromSourceCanvas(canvas, sourceImageNameRef.current);
  }, [
    aiCloudBoost,
    buildFromSourceCanvas,
    isolateCanvasForCloud3D,
    onNotify,
    sx.toastCloudSuccess,
  ]);

  const handleTestSampleColorfulLogo = useCallback(async () => {
    const logoCanvas = createSampleColorfulLogoCanvas();
    sourceImageCanvasRef.current = logoCanvas;
    sourceImageFileRef.current = null;
    sourceImageNameRef.current = 'sample-colorful-logo.png';
    sourceDepthMapRef.current = null;
    setHasSourceImage(true);
    setActiveTab('image3d');
    await buildFromSourceCanvas(logoCanvas, 'sample-colorful-logo.png');
  }, [buildFromSourceCanvas]);

  const handleSwitchImgMode = useCallback(
    (nextMode: Image3DMode) => {
      const nextRes = DEFAULT_RES_FOR_MODE[nextMode];
      setImgMode(nextMode);
      setImgResolution(nextRes);
      if (sourceImageCanvasRef.current) {
        void buildFromSourceCanvas(
          sourceImageCanvasRef.current,
          sourceImageNameRef.current,
          { mode: nextMode, resolution: nextRes }
        );
      }
    },
    [buildFromSourceCanvas]
  );

  // Mode A: Smart Prompt-to-3D Procedural Object Assembler
  const handleBuildProceduralObject = useCallback(
    (promptOverride?: string, append = false) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      const prompt = (promptOverride ?? objPrompt).trim();
      if (!prompt) return;
      setBusy(true);
      try {
        const bp = parsePromptToBlueprint(prompt);
        const built = buildProceduralObject(rt.THREE, bp, { isSoftwareGl: rt.isSoftwareGl });
        if (!append) {
          clearModelRoot();
          groundAndCenterObject(rt.THREE, built, 2.55);
          rt.modelRoot.add(built);
          setTransform(DEFAULT_TRANSFORM);
          setMaterialPreset('original');
          setModelName(`${bp.kind}-3d.glb`);
          const fitBox = new rt.THREE.Box3().setFromObject(rt.modelRoot);
          const fitCenter = fitBox.getCenter(new rt.THREE.Vector3());
          rt.camera.position.set(2.35, Math.max(1.45, fitCenter.y + 1.05), 3.65);
          rt.controls.target.copy(fitCenter);
          rt.controls.update();
        } else {
          groundAndCenterObject(rt.THREE, built, 1.75);
          built.position.x += 1.65;
          rt.modelRoot.add(built);
        }
        setHasCustomImported(true);
        syncStats();
        rt.requestRender();
        setBurstKey((k) => k + 1);
        onRecordSavings?.(1, 1, true);
        onNotify('success', fmt(sx.toastObjBuilt, { label: bp.label }));
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastTextErr);
      } finally {
        setBusy(false);
      }
    },
    [clearModelRoot, objPrompt, onNotify, s3d.toastTextErr, sx.toastObjBuilt, syncStats]
  );

  // True Text-to-3D: Prompt -> FLUX.1-schnell/SDXL-Turbo Concept Image -> RMBG-1.4 -> TripoSR/TRELLIS/Hunyuan3D-2 .GLB
  const handleGenerateText3DCloud = useCallback(
    async (promptOverride?: string) => {
      const prompt = (promptOverride ?? objPrompt).trim();
      if (!prompt) return;
      setCloudFallbackBanner(null);
      setBusy(true);
      setAiProgress({ pct: 6, label: '1/3 Generating concept image on free GPU…' });
      try {
        const concept = await tryFreeCloudTextToImage(prompt, {
          timeoutMs: 20000,
          onProgress: (pct, label) => setAiProgress({ pct, label }),
        });
        if (concept) {
          const bmp = await createImageBitmap(concept.blob);
          const conceptCanvas = document.createElement('canvas');
          conceptCanvas.width = bmp.width;
          conceptCanvas.height = bmp.height;
          const cCtx = conceptCanvas.getContext('2d');
          if (cCtx) cCtx.drawImage(bmp, 0, 0);
          bmp.close();

          const conceptFile = new File([concept.blob], `${prompt.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'concept'}.png`, {
            type: concept.mimeType,
          });
          sourceImageCanvasRef.current = conceptCanvas;
          sourceImageFileRef.current = conceptFile;
          sourceImageNameRef.current = conceptFile.name;
          setHasSourceImage(true);

          const preparedBlob = await isolateCanvasForCloud3D(conceptCanvas, conceptFile, conceptFile.name);
          if (preparedBlob) {
            const cloud = await tryFreeCloudImageTo3D(preparedBlob, conceptFile.name, {
              timeoutMs: 24000,
              onProgress: (pct, label) => setAiProgress({ pct, label }),
            });
            if (cloud) {
              setAiProgress({ pct: 95, label: '3/3 Loading PBR .GLB…' });
              const glbFile = new File([cloud.blob], cloud.filename, {
                type: cloud.ext === 'obj' ? 'model/obj' : 'model/gltf-binary',
              });
              await loadModelFileRef.current?.(glbFile);
              onNotify('success', fmt(sx.toastCloudSuccess, { space: `${concept.spaceId} → ${cloud.spaceId}` }));
              setAiProgress(null);
              setBusy(false);
              return;
            }
          }
        }
        setCloudFallbackBanner({
          kind: 'text',
          message: 'Public GPU queue busy / Offline — generated local 3D mesh, click Retry Cloud 3D anytime.',
        });
        setAiProgress(null);
        setBusy(false);
        handleBuildProceduralObject(prompt, false);
      } catch {
        setCloudFallbackBanner({
          kind: 'text',
          message: 'Public GPU queue busy / Offline — generated local 3D mesh, click Retry Cloud 3D anytime.',
        });
        setAiProgress(null);
        setBusy(false);
        handleBuildProceduralObject(prompt, false);
      }
    },
    [
      handleBuildProceduralObject,
      isolateCanvasForCloud3D,
      objPrompt,
      onNotify,
      sx.toastCloudSuccess,
    ]
  );

  const handleLoadFontFile = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        customFontBufferRef.current = buf;
        setCustomFontName(file.name);
        onNotify('success', fmt(sx.toastFontLoaded, { name: file.name }));
      } catch {
        onNotify('error', sx.toastFontErr);
      }
    },
    [onNotify, sx.toastFontErr, sx.toastFontLoaded]
  );

  // Mode B: Vector 3D Typography (opentype.js with uploaded or cached Poppins-Bold .TTF + smooth bevels)
  const handleGenerateText3D = useCallback(
    async (append = false) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      if (!textValue.trim()) {
        onNotify('error', s3d.textEmptyError);
        return;
      }
      setBusy(true);
      try {
        let fontBuffer = customFontBufferRef.current;
        if (!fontBuffer) {
          try {
            fontBuffer = await loadDefaultTtfFontBuffer();
          } catch {
            fontBuffer = null;
          }
        }

        const textObj = fontBuffer
          ? await buildOpentypeVectorText3D(rt.THREE, {
              fontBuffer,
              text: textValue,
              preset: textPreset,
              frontColor: textFrontColor,
              sideColor: textSideColor,
              depth: textDepth,
              bevelThickness: textBevelThick,
              bevelSize: textBevelSize,
              letterSpacing: textSpacing,
              curvedArc: textCurvedArc || textPreset === 'arc',
              wireframe: material.wireframe,
            })
          : buildText3DObject(rt.THREE, {
              text: textValue,
              font: textFont,
              preset: textPreset,
              frontColor: textFrontColor,
              sideColor: textSideColor,
              depth: textDepth,
              bevelThickness: textBevelThick,
              bevelSize: textBevelSize,
              letterSpacing: textSpacing,
              curvedArc: textCurvedArc || textPreset === 'arc',
              wireframe: material.wireframe,
            });
        if (!append) {
          clearModelRoot();
          groundAndCenterObject(rt.THREE, textObj, 2.75);
          textObj.position.y += 0.35;
          rt.modelRoot.add(textObj);
          setTransform(DEFAULT_TRANSFORM);
          setMaterialPreset('original');
          setModelName(`${textValue.trim().slice(0, 14).replace(/[^a-zA-Z0-9_-]/g, '_') || 'text3d'}.glb`);
          frameCameraToObject(rt.modelRoot, 0.22, 0.16);
        } else {
          groundAndCenterObject(rt.THREE, textObj, 2.1);
          textObj.position.z += 1.05;
          rt.modelRoot.add(textObj);
          frameCameraToObject(rt.modelRoot, 0.28, 0.2);
        }
        setHasCustomImported(true);
        syncStats();
        rt.requestRender();
        setBurstKey((k) => k + 1);
        onRecordSavings?.(1, 1, true);
        onNotify('success', fmt(s3d.toastTextGenerated, { text: textValue.trim() }));
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastTextErr);
      } finally {
        setBusy(false);
      }
    },
    [
      clearModelRoot,
      frameCameraToObject,
      material.wireframe,
      onNotify,
      s3d.textEmptyError,
      s3d.toastTextErr,
      s3d.toastTextGenerated,
      syncStats,
      textBevelSize,
      textBevelThick,
      textCurvedArc,
      textDepth,
      textFont,
      textFrontColor,
      textPreset,
      textSideColor,
      textSpacing,
      textValue,
    ]
  );

  const handleApplyTextPreset = (preset: Text3DPresetId) => {
    setTextPreset(preset);
    if (preset === 'two-tone') {
      setTextFrontColor('#22D3EE');
      setTextSideColor('#1E293B');
      setTextCurvedArc(false);
    } else if (preset === 'neon') {
      setTextFrontColor('#F472B6');
      setTextSideColor('#1E1B4B');
      setTextCurvedArc(false);
    } else if (preset === 'gold') {
      setTextFrontColor('#FBBF24');
      setTextSideColor('#B45309');
      setTextCurvedArc(false);
    } else if (preset === 'arc') {
      setTextFrontColor('#38BDF8');
      setTextSideColor('#0F172A');
      setTextCurvedArc(true);
    }
  };

  // Add primitive
  const handleAddPrimitive = useCallback(
    (kind: PrimitiveKind) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      clearModelRoot();
      const mesh = createPrimitiveMesh(rt.THREE, kind, material);
      groundAndCenterObject(rt.THREE, mesh, 1.9);
      rt.modelRoot.add(mesh);
      setTransform(DEFAULT_TRANSFORM);
      setMaterialPreset('original');
      setHasCustomImported(false);
      setModelName(`${kind}-model.glb`);
      syncStats();
      rt.requestRender();
      onNotify('info', fmt(s3d.toastAddedPrim, { name: localizedPrimLabel(kind) }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clearModelRoot, material, onNotify, s3d.toastAddedPrim, syncStats]
  );

  // Load dropped/picked 3D model (.glb, .gltf, .obj, .stl)
  const handleLoadModelFile = useCallback(
    async (file: File) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      const ext = get3DFileExtension(file.name);
      if (!ext) {
        onNotify('error', s3d.toastUnsupported);
        return;
      }
      setBusy(true);
      try {
        const buffer = await file.arrayBuffer();
        const { THREE } = rt;
        let loadedRoot: import('three').Object3D;

        if (ext === 'glb' || ext === 'gltf') {
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const loader = new GLTFLoader();
          const gltf = await new Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF>(
            (resolve, reject) => {
              loader.parse(buffer, '', resolve, reject);
            }
          );
          loadedRoot = gltf.scene;
        } else if (ext === 'obj') {
          const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
          const text = new TextDecoder().decode(buffer);
          const obj = new OBJLoader().parse(text);
          obj.traverse((child) => {
            const m = child as import('three').Mesh;
            if (m.isMesh && !m.material) {
              m.material = new THREE.MeshStandardMaterial({
                color: material.color,
                metalness: material.metalness,
                roughness: material.roughness,
              });
            }
          });
          loadedRoot = obj;
        } else {
          const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
          const geo = new STLLoader().parse(buffer);
          geo.computeVertexNormals();
          const mat = new THREE.MeshStandardMaterial({
            color: material.color,
            metalness: material.metalness,
            roughness: material.roughness,
            wireframe: material.wireframe,
          });
          loadedRoot = new THREE.Mesh(geo, mat);
        }

        loadedRoot.traverse((child) => {
          const m = child as import('three').Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });

        clearModelRoot();
        groundAndCenterObject(THREE, loadedRoot, 2.2);
        rt.modelRoot.add(loadedRoot);
        setTransform(DEFAULT_TRANSFORM);
        setMaterialPreset('original');
        setHasCustomImported(true);
        setModelName(file.name);
        syncStats();
        rt.requestRender();

        if (onSaveToVault) {
          void onSaveToVault({
            file,
            name: file.name,
            role: 'original',
            toolUsed: s3d.navTitle,
          });
        }
        onNotify('success', fmt(s3d.toastLoadedModel, { name: file.name, size: formatBytes(file.size) }));
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastParseErr);
      } finally {
        setBusy(false);
      }
    },
    [clearModelRoot, material, onNotify, onSaveToVault, s3d.navTitle, s3d.toastLoadedModel, s3d.toastParseErr, s3d.toastUnsupported, syncStats]
  );
  loadModelFileRef.current = handleLoadModelFile;

  useEffect(() => {
    if (!ready || !initialFile || initialFile.token === lastInitialTokenRef.current) return;
    lastInitialTokenRef.current = initialFile.token;
    if (
      initialFile.file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(initialFile.file.name)
    ) {
      void handleLoadImageFor3D(initialFile.file);
    } else {
      void handleLoadModelFile(initialFile.file);
    }
  }, [handleLoadImageFor3D, handleLoadModelFile, initialFile, ready]);

  const handleResetCamera = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.camera.position.set(3.2, 2.2, 4.0);
    rt.controls.target.set(0, 1.0, 0);
    rt.controls.update();
    rt.requestRender();
  }, []);

  const saveExportedBlob = useCallback(
    async (blob: Blob, filename: string) => {
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setBurstKey((k) => k + 1);
      onRecordSavings?.(blob.size, blob.size, true);
      if (onSaveToVault) {
        await onSaveToVault({
          file: blob,
          name: filename,
          role: 'enhanced',
          toolUsed: s3d.navTitle,
        });
      }
      onNotify('success', fmt(s3d.toastExported, { name: filename, size: formatBytes(blob.size) }));
    },
    [onNotify, onRecordSavings, onSaveToVault, s3d.navTitle, s3d.toastExported]
  );

  const handleExportGlb = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt || rt.modelRoot.children.length === 0) return;
    setBusy(true);
    const { clone, cleanup } = prepareExportableSceneClone(rt.THREE, rt.modelRoot);
    try {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const result = await new GLTFExporter().parseAsync(clone, { binary: true });
      const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
      await saveExportedBlob(blob, replaceFileExt(modelName, 'glb'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'GLB export failed.');
    } finally {
      cleanup();
      setBusy(false);
    }
  }, [modelName, onNotify, saveExportedBlob]);

  const handleExportObj = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt || rt.modelRoot.children.length === 0) return;
    setBusy(true);
    const { clone, cleanup } = prepareExportableSceneClone(rt.THREE, rt.modelRoot);
    try {
      const { OBJExporter } = await import('three/examples/jsm/exporters/OBJExporter.js');
      const text = new OBJExporter().parse(clone);
      const blob = new Blob([text], { type: 'model/obj' });
      await saveExportedBlob(blob, replaceFileExt(modelName, 'obj'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'OBJ export failed.');
    } finally {
      cleanup();
      setBusy(false);
    }
  }, [modelName, onNotify, saveExportedBlob]);

  const handleExportStl = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt || rt.modelRoot.children.length === 0) return;
    setBusy(true);
    const { clone, cleanup } = prepareExportableSceneClone(rt.THREE, rt.modelRoot);
    try {
      const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js');
      const result = new STLExporter().parse(clone, { binary: true });
      const blob = new Blob([new Uint8Array(result.buffer, result.byteOffset, result.byteLength)], {
        type: 'model/stl',
      });
      await saveExportedBlob(blob, replaceFileExt(modelName, 'stl'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'STL export failed.');
    } finally {
      cleanup();
      setBusy(false);
    }
  }, [modelName, onNotify, saveExportedBlob]);

  const handleExportSnapshot = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt) return;
    setBusy(true);
    const prevBg = rt.scene.background;
    const prevFog = rt.scene.fog;
    const prevGrid = rt.grid.visible;
    const prevShadow = rt.shadowPlane.visible;
    const prevGizmo = rt.gizmoHelper.visible;
    try {
      rt.scene.background = null;
      rt.scene.fog = null;
      rt.grid.visible = false;
      rt.shadowPlane.visible = false;
      rt.gizmoHelper.visible = false;
      rt.renderer.setClearColor(0x000000, 0);
      rt.renderer.render(rt.scene, rt.camera);
      const blob = await new Promise<Blob | null>((resolve) =>
        rt.renderer.domElement.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('PNG snapshot failed.');
      const pngName = replaceFileExt(modelName, 'png');
      setLastPngExport({ blob, filename: pngName });
      await saveExportedBlob(blob, pngName);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PNG snapshot failed.');
    } finally {
      rt.scene.background = prevBg;
      rt.scene.fog = prevFog;
      rt.grid.visible = prevGrid;
      rt.shadowPlane.visible = prevShadow;
      rt.gizmoHelper.visible = prevGizmo;
      rt.requestRender();
      setBusy(false);
    }
  }, [modelName, onNotify, saveExportedBlob]);

  const handleRecordTurntableWebm = useCallback(async () => {
    const rt = runtimeRef.current;
    if (!rt || rt.modelRoot.children.length === 0) return;
    const canvas = rt.renderer.domElement as HTMLCanvasElement & {
      captureStream?: (fps?: number) => MediaStream;
    };
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      onNotify('error', sx.toastWebmUnsupported);
      return;
    }

    const mimeCandidates = ['video/webm;codecs=vp8', 'video/webm', 'video/webm;codecs=vp9'];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    setBusy(true);
    setRecordingWebm(true);
    recordingRef.current = true;
    const prevGizmoVis = rt.gizmoHelper.visible;
    const startRotY = rt.modelRoot.rotation.y;
    rt.gizmoHelper.visible = false;

    let stream: MediaStream | null = null;
    try {
      rt.controls.update();
      rt.renderer.render(rt.scene, rt.camera);
      stream = canvas.captureStream(30);
      const videoTrack = stream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined
      );
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(100);
      const totalFrames = 60;
      const frameIntervalMs = 28;
      for (let i = 0; i <= totalFrames; i++) {
        rt.modelRoot.rotation.y = startRotY + (i / totalFrames) * Math.PI * 2;
        rt.controls.update();
        rt.renderer.render(rt.scene, rt.camera);
        videoTrack?.requestFrame?.();
        await new Promise<void>((r) =>
          window.requestAnimationFrame(() => window.setTimeout(r, frameIntervalMs))
        );
      }

      if (recorder.state === 'recording') {
        try {
          recorder.requestData();
        } catch {
          // Some browsers flush automatically on stop()
        }
        await new Promise<void>((r) => window.setTimeout(r, 80));
        recorder.stop();
      }
      await stopped;

      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      if (blob.size === 0) {
        throw new Error(sx.toastWebmUnsupported);
      }
      const webmName = replaceFileExt(modelName, 'webm');
      const url = URL.createObjectURL(blob);
      triggerDownload(url, webmName);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setBurstKey((k) => k + 1);
      onRecordSavings?.(blob.size, blob.size, true);
      if (onSaveToVault) {
        await onSaveToVault({
          file: blob,
          name: webmName,
          role: 'enhanced',
          toolUsed: s3d.navTitle,
        });
      }
      onNotify('success', fmt(sx.toastWebmExported, { name: webmName, size: formatBytes(blob.size) }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : sx.toastWebmUnsupported);
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      rt.modelRoot.rotation.y = startRotY;
      rt.gizmoHelper.visible = prevGizmoVis;
      recordingRef.current = false;
      setRecordingWebm(false);
      setBusy(false);
      rt.requestRender();
    }
  }, [
    modelName,
    onNotify,
    onRecordSavings,
    onSaveToVault,
    s3d.navTitle,
    sx.toastWebmExported,
    sx.toastWebmUnsupported,
  ]);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped) return;
    if (is3DModelFile(dropped)) {
      void handleLoadModelFile(dropped);
    } else if (dropped.type.startsWith('image/')) {
      void handleLoadImageFor3D(dropped);
    } else {
      onNotify('error', s3d.toastDropErr);
    }
  };

  const resRange =
    imgMode === 'voxel'
      ? { min: 14, max: 48, step: 2 }
      : imgMode === 'cutout'
        ? { min: 24, max: 88, step: 4 }
        : imgMode === 'emblem'
          ? { min: 96, max: 224, step: 8 }
          : imgMode === 'volumetric'
            ? { min: 64, max: 168, step: 8 }
            : { min: 48, max: 200, step: 8 };

  return (
    <main className="pb-mobile-nav-safe relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <input
        ref={modelInputRef}
        type="file"
        accept=".glb,.gltf,.obj,.stl,model/gltf-binary,model/gltf+json"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadModelFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,.png,.jpg,.jpeg,.webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadImageFor3D(f);
          e.target.value = '';
        }}
      />
      <input
        ref={fontInputRef}
        type="file"
        accept=".ttf,.otf,.woff"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadFontFile(f);
          e.target.value = '';
        }}
      />

      {/* Left: Isolated WebGL Viewport (zero backdrop-blur over WebGL) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className="relative flex w-full shrink-0 flex-col bg-[#090D16] lg:h-full lg:flex-1"
      >
        <div className="relative h-[300px] w-full sm:h-[380px] lg:h-full lg:flex-1">
          <div ref={mountRef} className="h-full w-full" />

          {!ready && !initError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#090D16] text-[#98A2B3]">
              <Loader2 className="h-6 w-6 animate-spin text-[#06B6D4]" aria-hidden="true" />
              <span className="text-[12.5px]">{s3d.loadingEngine}</span>
            </div>
          )}

          {initError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#090D16] p-6 text-center">
              <Box className="h-8 w-8 text-amber-400" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-[#EEF0F4]">{s3d.webglUnavailable}</p>
              <p className="max-w-xs text-[12px] text-[#98A2B3]">{initError}</p>
            </div>
          )}

          {isDragOver && (
            <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#06B6D4] bg-[#090D16]/85">
              <div className="text-center">
                <p className="text-[15px] font-semibold text-[#EEF0F4]">{s3d.dropOverlayTitle}</p>
                <p className="mt-1 text-[12px] text-[#94A3B8]">{s3d.dropOverlaySub}</p>
              </div>
            </div>
          )}

          {aiProgress && (
            <div className="pointer-events-none absolute left-1/2 top-14 z-20 flex w-[min(340px,88%)] -translate-x-1/2 flex-col gap-1.5 rounded-xl border border-cyan-400/40 bg-[#090D16]/95 px-3.5 py-2.5 shadow-xl">
              <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-cyan-200">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  <span className="truncate">{aiProgress.label}</span>
                </span>
                <span className="font-mono-num shrink-0">{aiProgress.pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${aiProgress.pct}%` }}
                />
              </div>
            </div>
          )}

          {!aiProgress && cloudFallbackBanner && (
            <div
              role="status"
              data-testid="cloud-fallback-banner"
              className="absolute left-1/2 top-14 z-20 flex w-[min(460px,92%)] -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-[#12100B]/95 px-3.5 py-2 text-[11.5px] text-amber-100 shadow-xl"
            >
              <span className="min-w-0 flex-1 leading-snug">{cloudFallbackBanner.message}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (cloudFallbackBanner.kind === 'text') {
                      void handleGenerateText3DCloud();
                    } else {
                      void handleGenerateFromCurrentImage(true);
                    }
                  }}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-400/25"
                >
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                  Retry Cloud 3D
                </button>
                <button
                  type="button"
                  aria-label="Dismiss banner"
                  onClick={() => setCloudFallbackBanner(null)}
                  className="rounded-md px-1.5 py-0.5 text-[12px] text-amber-200/70 hover:text-amber-100"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Minimal Top Spec & Interactive Gizmo Overlay */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
            <div
              className="rounded-lg border px-2.5 py-1.5 text-[11px]"
              style={{
                backgroundColor: 'rgba(9, 13, 22, 0.86)',
                borderColor: 'rgba(255, 255, 255, 0.12)',
                color: '#E2E8F0',
              }}
            >
              <div className="font-semibold leading-none">{modelName}</div>
              <div className="font-mono-num mt-1 text-[10.5px] text-[#94A3B8]">
                {formatCountCompact(stats.vertices)} {s3d.vertsLabel} ·{' '}
                {formatCountCompact(stats.triangles)} {s3d.trisLabel}
                {stats.width > 0 ? ` · ${stats.width}×${stats.height}×${stats.depth}` : ''}
              </div>
            </div>

            <div
              className="pointer-events-auto hidden items-center gap-1 rounded-xl border p-1 lg:flex"
              style={{
                backgroundColor: 'rgba(9, 13, 22, 0.88)',
                borderColor: 'rgba(255, 255, 255, 0.12)',
              }}
              aria-label={sx.gizmoLabel}
            >
              {(
                [
                  { id: 'translate', label: `${sx.gizmoMove} W`, icon: Move },
                  { id: 'rotate', label: `${sx.gizmoRotate} E`, icon: RotateCw },
                  { id: 'scale', label: `${sx.gizmoScale} R`, icon: Maximize2 },
                  { id: 'off', label: sx.gizmoOff, icon: null },
                ] as const
              ).map((tool) => {
                const Icon = tool.icon;
                const active = gizmoMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setGizmoMode(tool.id)}
                    aria-pressed={active}
                    className={`touch-manipulation inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                      active ? 'bg-[#06B6D4]/25 text-[#67E8F9]' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Viewport Controls Bar: docked below canvas on mobile, floating at bottom corners on desktop */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#090D16] px-3 py-2 lg:absolute lg:inset-x-3 lg:bottom-3 lg:border-t-0 lg:bg-transparent lg:p-0">
          <div
            className="flex flex-wrap items-center gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: 'rgba(9, 13, 22, 0.88)',
              borderColor: 'rgba(255, 255, 255, 0.12)',
            }}
          >
            {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setLightingId(id)}
                className={`touch-manipulation inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
                  lightingId === id
                    ? 'bg-[#06B6D4]/25 text-[#67E8F9]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Sun className="h-3 w-3" aria-hidden="true" />
                <span>{localizedLightLabel(id)}</span>
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-1 rounded-xl border p-1 lg:hidden"
            style={{
              backgroundColor: 'rgba(9, 13, 22, 0.88)',
              borderColor: 'rgba(255, 255, 255, 0.12)',
            }}
            aria-label={sx.gizmoLabel}
          >
            {(
              [
                { id: 'translate', label: sx.gizmoMove, icon: Move },
                { id: 'rotate', label: sx.gizmoRotate, icon: RotateCw },
                { id: 'scale', label: sx.gizmoScale, icon: Maximize2 },
                { id: 'off', label: sx.gizmoOff, icon: null },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const active = gizmoMode === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setGizmoMode(tool.id)}
                  aria-pressed={active}
                  className={`touch-manipulation inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                    active ? 'bg-[#06B6D4]/25 text-[#67E8F9]' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: 'rgba(9, 13, 22, 0.88)',
              borderColor: 'rgba(255, 255, 255, 0.12)',
            }}
          >
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title={s3d.tipGrid}
              aria-label={s3d.tipGrid}
              aria-pressed={showGrid}
              className={`touch-manipulation inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                showGrid ? 'bg-[#06B6D4]/20 text-[#67E8F9]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Grid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyMaterialPatch({ wireframe: !material.wireframe }, true)}
              title={s3d.tipWireframe}
              aria-label={s3d.tipWireframe}
              aria-pressed={material.wireframe}
              className={`touch-manipulation inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                material.wireframe ? 'bg-[#06B6D4]/20 text-[#67E8F9]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAutoSpin((v) => !v)}
              title={s3d.tipSpin}
              aria-label={s3d.tipSpin}
              aria-pressed={autoSpin}
              className={`touch-manipulation inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                autoSpin ? 'bg-[#06B6D4]/20 text-[#67E8F9]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleResetCamera}
              title={s3d.tipResetCam}
              aria-label={s3d.tipResetCam}
              className="touch-manipulation inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Studio Controls Rail (4 clean localized tabs) */}
      <aside className="dp-sidebar relative flex w-full shrink-0 flex-col border-t lg:h-full lg:w-[348px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <ConfettiBurst triggerKey={burstKey} />
        <div
          className="border-b p-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1
                className="font-display truncate text-[15px] font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {s3d.navTitle}
              </h1>
              <p className="text-[10.5px] leading-tight" style={{ color: 'var(--text-secondary)' }}>
                {s3d.subtitle}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <CopyToolLinkButton tool="3d-studio" compact onNotify={onNotify} />
              <button
                type="button"
                onClick={loadSampleSculpture}
                className="dp-surface-btn touch-manipulation inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold"
                style={{ color: 'var(--accent-text)' }}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {s3d.trySample}
              </button>
            </div>
          </div>

          <div
            role="tablist"
            className="grid grid-cols-4 gap-1 rounded-lg p-1"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            {(
              [
                { id: 'scene', label: s3d.tabScene },
                { id: 'image3d', label: s3d.tabImage3d },
                { id: 'text3d', label: s3d.tabText3d },
                { id: 'export', label: s3d.tabExport },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`touch-manipulation min-h-[36px] truncate rounded-md px-1 text-[11.5px] font-semibold transition-colors ${
                  activeTab === tab.id ? 'dp-accent-soft-row' : ''
                }`}
                style={{
                  color: activeTab === tab.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 p-3.5">
          {activeTab === 'scene' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy || !ready}
                  onClick={() => modelInputRef.current?.click()}
                  className="dp-accent-btn touch-manipulation inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[12px] font-semibold disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{s3d.import3d}</span>
                </button>
                <button
                  type="button"
                  disabled={busy || !ready}
                  onClick={() => setActiveTab('image3d')}
                  className="dp-surface-btn touch-manipulation inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[12px] font-semibold disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{s3d.tabImage3d}</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  {s3d.addPrimitive}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRIMITIVE_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!ready}
                      onClick={() => handleAddPrimitive(p.id)}
                      className="dp-surface-btn touch-manipulation inline-flex min-h-[38px] items-center justify-center rounded-lg border px-1.5 text-[11px] font-medium disabled:opacity-45"
                    >
                      {localizedPrimLabel(p.id)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transform Sliders */}
              <div
                className="space-y-2 rounded-xl border p-3"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <Move className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                    {s3d.transform}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTransform(DEFAULT_TRANSFORM)}
                    className="text-[11px] hover:underline"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {s3d.reset}
                  </button>
                </div>
                {(
                  [
                    { key: 'scale', label: s3d.scale, min: 0.3, max: 2.5, step: 0.05 },
                    { key: 'posY', label: s3d.liftY, min: -1, max: 2, step: 0.05 },
                    { key: 'rotX', label: s3d.tiltX, min: -180, max: 180, step: 5 },
                    { key: 'rotY', label: s3d.turnY, min: -180, max: 180, step: 5 },
                    { key: 'rotZ', label: s3d.rollZ, min: -180, max: 180, step: 5 },
                  ] as const
                ).map((ctrl) => (
                  <label key={ctrl.key} className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{ctrl.label}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {transform[ctrl.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={transform[ctrl.key]}
                      onChange={(e) =>
                        setTransform((prev) => ({
                          ...prev,
                          [ctrl.key]: Number(e.target.value),
                        }))
                      }
                      className="dp-slider w-full"
                    />
                  </label>
                ))}
              </div>

              {/* Compact PBR Material Controls + 6 Studio Material Finish Presets */}
              <div
                className="space-y-2.5 rounded-xl border p-3"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  {s3d.materialTitle}
                </div>
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                    {sx.matPresetLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'original', label: sx.matOriginal },
                        { id: 'brushed-gold', label: sx.matGold },
                        { id: 'liquid-chrome', label: sx.matChrome },
                        { id: 'frosted-glass', label: sx.matGlass },
                        { id: 'cyber-neon', label: sx.matNeon },
                        { id: 'clay', label: sx.matClay },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={!ready || stats.meshes === 0}
                        onClick={() => applyMaterialPreset(preset.id)}
                        className={`dp-surface-btn touch-manipulation min-h-[34px] truncate rounded-lg border px-2 text-[11px] font-medium disabled:opacity-45 ${
                          materialPreset === preset.id ? 'dp-accent-soft-row' : ''
                        }`}
                        style={
                          materialPreset === preset.id
                            ? { borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }
                            : undefined
                        }
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.baseColor}</span>
                    <input
                      type="color"
                      value={material.color}
                      onChange={(e) => applyMaterialPatch({ color: e.target.value }, true)}
                      className="h-8 w-full cursor-pointer rounded-lg border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.emissiveGlow}</span>
                    <input
                      type="color"
                      value={material.emissive}
                      onChange={(e) => applyMaterialPatch({ emissive: e.target.value }, true)}
                      className="h-8 w-full cursor-pointer rounded-lg border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                  </label>
                </div>
                {(
                  [
                    { key: 'metalness', label: s3d.metalness, min: 0, max: 1, step: 0.02 },
                    { key: 'roughness', label: s3d.roughness, min: 0, max: 1, step: 0.02 },
                    { key: 'emissiveIntensity', label: s3d.glowStrength, min: 0, max: 2, step: 0.05 },
                  ] as const
                ).map((ctrl) => (
                  <label key={ctrl.key} className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{ctrl.label}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {material[ctrl.key].toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={material[ctrl.key]}
                      onChange={(e) =>
                        applyMaterialPatch({ [ctrl.key]: Number(e.target.value) }, true)
                      }
                      className="dp-slider w-full"
                    />
                  </label>
                ))}
                <div className="flex gap-1.5 pt-0.5">
                  {[
                    { name: s3d.swatchCyan, color: '#06B6D4', m: 0.78, r: 0.2, e: '#0891B2', ei: 0.25 },
                    { name: s3d.swatchGold, color: '#F59E0B', m: 0.94, r: 0.18, e: '#000000', ei: 0 },
                    { name: s3d.swatchMatte, color: '#E2E8F0', m: 0.05, r: 0.85, e: '#000000', ei: 0 },
                    { name: s3d.swatchIndigo, color: '#6366F1', m: 0.65, r: 0.26, e: '#4F46E5', ei: 0.4 },
                  ].map((swatch) => (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() =>
                        applyMaterialPatch(
                          {
                            color: swatch.color,
                            metalness: swatch.m,
                            roughness: swatch.r,
                            emissive: swatch.e,
                            emissiveIntensity: swatch.ei,
                          },
                          true
                        )
                      }
                      className="dp-surface-btn flex-1 rounded-lg border py-1.5 text-[10.5px] font-medium"
                    >
                      {swatch.name}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'image3d' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || !ready}
                  onClick={() => imageInputRef.current?.click()}
                  className="dp-accent-btn touch-manipulation inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-3 text-[12.5px] font-semibold disabled:opacity-50"
                >
                  <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{s3d.imgUploadBtn}</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !ready}
                    onClick={() => void handleTestSampleColorfulLogo()}
                    className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold disabled:opacity-50"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{s3d.trySample}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !ready || !hasSourceImage}
                    onClick={() => void handleGenerateFromCurrentImage()}
                    className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold disabled:opacity-45"
                  >
                    <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{sx.imgGenerateBtn}</span>
                  </button>
                </div>
              </div>

              {/* 5 Generation Modes (3D Relief Emblem default!) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  {s3d.imgModeLabel}
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                  {(
                    [
                      { id: 'emblem', label: aiCopy.studio3dEmblemMode, full: true },
                      { id: 'volumetric', label: aiCopy.studio3dPillowMode, full: false },
                      { id: 'relief', label: s3d.imgModeRelief, full: false },
                      { id: 'cutout', label: s3d.imgModeCutout, full: false },
                      { id: 'voxel', label: s3d.imgModeVoxel, full: false },
                    ] as const
                  ).map((modeOpt) => (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => handleSwitchImgMode(modeOpt.id)}
                      className={`touch-manipulation min-h-[34px] rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                        modeOpt.full ? 'col-span-2' : ''
                      } ${imgMode === modeOpt.id ? 'dp-accent-soft-row' : ''}`}
                      style={{
                        color: imgMode === modeOpt.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {modeOpt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10.5px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {imgMode === 'emblem'
                    ? aiCopy.studio3dEmblemDesc
                    : imgMode === 'volumetric'
                      ? aiCopy.studio3dPillowDesc
                      : imgMode === 'relief'
                        ? s3d.imgModeReliefDesc
                        : imgMode === 'cutout'
                          ? s3d.imgModeCutoutDesc
                          : s3d.imgModeVoxelDesc}
                </p>
              </div>

              {/* Zero-Key Cutout & Optional Free Cloud Boost */}
              <div
                className="space-y-2 rounded-xl border p-2.5"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <label className="flex cursor-pointer items-center justify-between text-[11.5px]" style={{ color: 'var(--text-primary)' }}>
                  <span>{sx.imgAutoCutout}</span>
                  <input
                    type="checkbox"
                    checked={imgAutoCutout}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setImgAutoCutout(val);
                      scheduleImageRebuild({ autoCutout: val });
                    }}
                  />
                </label>

                <button
                  type="button"
                  disabled={busy || !ready || !hasSourceImage}
                  onClick={() => void handleRunNeuralSubjectCutout()}
                  className="dp-surface-btn touch-manipulation inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium disabled:opacity-45"
                >
                  <Scissors className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{sx.imgAiCutoutBtn}</span>
                </button>

                <div className="border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                    <span className="inline-flex items-center gap-1.5">
                      <Cloud className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                      <span>{sx.imgAiCloudBoost}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={aiCloudBoost}
                      onChange={(e) => setAiCloudBoost(e.target.checked)}
                    />
                  </label>
                  <p className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {sx.imgAiCloudHint}
                  </p>
                </div>
              </div>

              {!hasSourceImage && (
                <div
                  className="rounded-xl border border-dashed p-2.5 text-center text-[11px] leading-relaxed"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  {s3d.imgEmptyHint}
                </div>
              )}

              {/* Live Sliders */}
              <div
                className="space-y-2 rounded-xl border p-2.5"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.imgResolution}</span>
                    <span className="font-mono-num" style={{ color: 'var(--accent-text)' }}>
                      {imgResolution}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={resRange.min}
                    max={resRange.max}
                    step={resRange.step}
                    value={imgResolution}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setImgResolution(v);
                      scheduleImageRebuild({ resolution: v });
                    }}
                    className="dp-slider w-full"
                  />
                </label>

                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {imgMode === 'volumetric' ? sx.imgInflation : s3d.imgDepth}
                    </span>
                    <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {imgDepth.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.2}
                    step={0.05}
                    value={imgDepth}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setImgDepth(v);
                      scheduleImageRebuild({ depth: v });
                    }}
                    className="dp-slider w-full"
                  />
                </label>

                {imgMode === 'volumetric' ? (
                  <label className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{sx.imgMicroDetail}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {imgMicroDetail.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.38}
                      step={0.02}
                      value={imgMicroDetail}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setImgMicroDetail(v);
                        scheduleImageRebuild({ microDetail: v });
                      }}
                      className="dp-slider w-full"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{s3d.imgBaseThickness}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {imgBaseThickness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={0.55}
                      step={0.02}
                      value={imgBaseThickness}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setImgBaseThickness(v);
                        scheduleImageRebuild({ baseThickness: v });
                      }}
                      className="dp-slider w-full"
                    />
                  </label>
                )}

                {imgMode !== 'voxel' && (
                  <label className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{s3d.imgSmoothing}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {imgSmoothing}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={1}
                      value={imgSmoothing}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setImgSmoothing(v);
                        scheduleImageRebuild({ smoothing: v });
                      }}
                      className="dp-slider w-full"
                    />
                  </label>
                )}

                {imgMode !== 'relief' && (
                  <label className="block space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>{s3d.imgAlphaCutoff}</span>
                      <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                        {imgAlphaCutoff}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={240}
                      step={8}
                      value={imgAlphaCutoff}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setImgAlphaCutoff(v);
                        scheduleImageRebuild({ alphaThreshold: v });
                      }}
                      className="dp-slider w-full"
                    />
                  </label>
                )}

                <label
                  className="flex cursor-pointer items-center justify-between pt-0.5 text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{s3d.imgInvertDepth}</span>
                  <input
                    type="checkbox"
                    checked={imgInvert}
                    onChange={(e) => {
                      const inv = e.target.checked;
                      setImgInvert(inv);
                      scheduleImageRebuild({ invert: inv });
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'text3d' && (
            <div className="space-y-3">
              {/* Dual Mode Toggle: Mode A (Smart 3D Object) vs Mode B (Vector Typography) */}
              <div className="grid grid-cols-2 gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                <button
                  type="button"
                  onClick={() => setTextSubMode('object')}
                  className={`touch-manipulation min-h-[34px] rounded-md px-2 text-[11.5px] font-semibold transition-colors ${
                    textSubMode === 'object' ? 'dp-accent-soft-row' : ''
                  }`}
                  style={{
                    color: textSubMode === 'object' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {sx.textModeObject}
                </button>
                <button
                  type="button"
                  onClick={() => setTextSubMode('type')}
                  className={`touch-manipulation min-h-[34px] rounded-md px-2 text-[11.5px] font-semibold transition-colors ${
                    textSubMode === 'type' ? 'dp-accent-soft-row' : ''
                  }`}
                  style={{
                    color: textSubMode === 'type' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {sx.textModeType}
                </button>
              </div>

              {textSubMode === 'object' ? (
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <Wand2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                      {sx.objPromptLabel}
                    </span>
                    <input
                      type="text"
                      maxLength={80}
                      value={objPrompt}
                      placeholder={sx.objPromptPlaceholder}
                      onChange={(e) => setObjPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleBuildProceduralObject(undefined, false);
                      }}
                      className="h-10 w-full rounded-xl border px-3 text-[13px] font-medium focus:outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {sx.objHint}
                    </p>
                  </label>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      {sx.objQuickIdeas}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {QUICK_OBJECT_PROMPTS.map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => {
                            setObjPrompt(item.prompt);
                            handleBuildProceduralObject(item.prompt, false);
                          }}
                          className="dp-surface-btn touch-manipulation min-h-[34px] truncate rounded-lg border px-2 text-left text-[11px] font-medium capitalize"
                        >
                          {item.prompt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy || !ready}
                      onClick={() => void handleGenerateText3DCloud()}
                      className="dp-accent-btn touch-manipulation inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold disabled:opacity-50"
                    >
                      <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Generate 360° .GLB (Free GPU)</span>
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={busy || !ready}
                        onClick={() => handleBuildProceduralObject(undefined, false)}
                        className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-medium disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Instant Local</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || !ready}
                        onClick={() => handleBuildProceduralObject(undefined, true)}
                        className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-medium disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Add to Scene</span>
                      </button>
                    </div>
                    <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                      Zero-key pipeline: FLUX / SDXL-Turbo → RMBG-1.4 → TripoSR / TRELLIS / Hunyuan3D-2 with instant offline fallback.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <Type className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                      {s3d.textInputLabel}
                    </span>
                    <input
                      type="text"
                      maxLength={18}
                      value={textValue}
                      placeholder={s3d.textPlaceholder}
                      onChange={(e) => setTextValue(e.target.value)}
                      className="h-10 w-full rounded-xl border px-3 text-[13.5px] font-semibold focus:outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </label>

                  {/* Optional Local Vector Font Upload via opentype.js */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                        {sx.fontUploadLabel}
                      </span>
                      {customFontName && (
                        <button
                          type="button"
                          onClick={() => {
                            customFontBufferRef.current = null;
                            setCustomFontName(null);
                          }}
                          className="text-[10px] font-medium underline"
                          style={{ color: 'var(--accent-text)' }}
                        >
                          {sx.fontClearBtn}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => fontInputRef.current?.click()}
                      className="dp-surface-btn touch-manipulation inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium"
                    >
                      <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {customFontName ? fmt(sx.fontLoadedHint, { name: customFontName }) : sx.fontUploadBtn}
                      </span>
                    </button>
                  </div>

              {/* Font Style Picker */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  {s3d.textFontLabel}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'sans', label: s3d.fontSans },
                      { id: 'slab', label: s3d.fontSlab },
                      { id: 'mono', label: s3d.fontMono },
                      { id: 'italic', label: s3d.fontItalic },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTextFont(f.id)}
                      className={`dp-surface-btn touch-manipulation min-h-[34px] rounded-lg border px-2 text-[11px] font-medium ${
                        textFont === f.id ? 'dp-accent-soft-row' : ''
                      }`}
                      style={
                        textFont === f.id
                          ? { borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }
                          : undefined
                      }
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Style Presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  {s3d.textPresetLabel}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'two-tone', label: s3d.presetTwoTone },
                      { id: 'neon', label: s3d.presetNeon },
                      { id: 'gold', label: s3d.presetGold },
                      { id: 'arc', label: s3d.presetArc },
                    ] as const
                  ).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => handleApplyTextPreset(pr.id)}
                      className={`dp-surface-btn touch-manipulation min-h-[34px] rounded-lg border px-2 text-[11px] font-medium ${
                        textPreset === pr.id ? 'dp-accent-soft-row' : ''
                      }`}
                      style={
                        textPreset === pr.id
                          ? { borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }
                          : undefined
                      }
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Two-Tone Colors + Sliders */}
              <div
                className="space-y-2.5 rounded-xl border p-3"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textFrontColor}</span>
                    <input
                      type="color"
                      value={textFrontColor}
                      onChange={(e) => setTextFrontColor(e.target.value)}
                      className="h-8 w-full cursor-pointer rounded-lg border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textSideColor}</span>
                    <input
                      type="color"
                      value={textSideColor}
                      onChange={(e) => setTextSideColor(e.target.value)}
                      className="h-8 w-full cursor-pointer rounded-lg border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textDepth}</span>
                    <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {textDepth.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.08}
                    max={0.85}
                    step={0.02}
                    value={textDepth}
                    onChange={(e) => setTextDepth(Number(e.target.value))}
                    className="dp-slider w-full"
                  />
                </label>

                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textBevelThick}</span>
                    <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {textBevelThick.toFixed(3)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.12}
                    step={0.005}
                    value={textBevelThick}
                    onChange={(e) => setTextBevelThick(Number(e.target.value))}
                    className="dp-slider w-full"
                  />
                </label>

                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textBevelSize}</span>
                    <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {textBevelSize.toFixed(3)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.08}
                    step={0.005}
                    value={textBevelSize}
                    onChange={(e) => setTextBevelSize(Number(e.target.value))}
                    className="dp-slider w-full"
                  />
                </label>

                <label className="block space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>{s3d.textSpacing}</span>
                    <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                      {textSpacing.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.1}
                    max={1.4}
                    step={0.05}
                    value={textSpacing}
                    onChange={(e) => setTextSpacing(Number(e.target.value))}
                    className="dp-slider w-full"
                  />
                </label>

                <label
                  className="flex cursor-pointer items-center justify-between pt-0.5 text-[11.5px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{s3d.textCurvedArc}</span>
                  <input
                    type="checkbox"
                    checked={textCurvedArc}
                    onChange={(e) => setTextCurvedArc(e.target.checked)}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={busy || !ready}
                  onClick={() => void handleGenerateText3D(false)}
                  className="dp-accent-btn touch-manipulation inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{s3d.textBuildBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={busy || !ready}
                  onClick={() => void handleGenerateText3D(true)}
                  className="dp-surface-btn touch-manipulation inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border text-[12px] font-medium disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{s3d.textAddBtn}</span>
                </button>
              </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-2.5">
              <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {s3d.exportDesc}
              </p>
              <button
                type="button"
                disabled={busy || !ready || stats.meshes === 0}
                onClick={() => void handleExportGlb()}
                className="dp-accent-btn touch-manipulation inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-[12.5px] font-semibold disabled:opacity-45"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {s3d.exportGlb}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy || !ready || stats.meshes === 0}
                  onClick={() => void handleExportObj()}
                  className="dp-surface-btn touch-manipulation inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-[12px] font-medium disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {s3d.exportObj}
                </button>
                <button
                  type="button"
                  disabled={busy || !ready || stats.meshes === 0}
                  onClick={() => void handleExportStl()}
                  className="dp-surface-btn touch-manipulation inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-[12px] font-medium disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {s3d.exportStl}
                </button>
              </div>
              <button
                type="button"
                disabled={busy || !ready}
                onClick={() => void handleExportSnapshot()}
                className="dp-surface-btn touch-manipulation inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border text-[12px] font-medium disabled:opacity-45"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                {s3d.exportPng}
              </button>
              <button
                type="button"
                disabled={busy || !ready || stats.meshes === 0}
                onClick={() => void handleRecordTurntableWebm()}
                className="dp-surface-btn touch-manipulation inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border px-2 text-[12px] font-semibold disabled:opacity-45"
                style={{ color: 'var(--accent-text)' }}
              >
                {recordingWebm ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="truncate">
                  {recordingWebm ? sx.recordingWebm : sx.exportWebm}
                </span>
              </button>

              {lastPngExport && onSendTo && (
                <div className="flex justify-end pt-1">
                  <SendToMenu
                    file={lastPngExport.blob}
                    filename={lastPngExport.filename}
                    mimeType="image/png"
                    excludeTool="studio3d"
                    locale={locale}
                    onSendTo={onSendTo}
                  />
                </div>
              )}

              <div
                className="mt-3 flex items-center justify-between border-t pt-3"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {stats.meshes} {stats.meshes === 1 ? s3d.meshOne : s3d.meshMany} ·{' '}
                  {formatCountCompact(stats.triangles)} {s3d.trisLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearModelRoot();
                    setHasCustomImported(false);
                    sourceImageCanvasRef.current = null;
                    setHasSourceImage(false);
                    syncStats();
                    runtimeRef.current?.requestRender();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#F87171] hover:underline"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  {s3d.clearScene}
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
}
