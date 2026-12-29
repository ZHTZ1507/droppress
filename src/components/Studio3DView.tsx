import {
  Box,
  Camera,
  Cloud,
  Download,
  Grid,
  ImagePlus,
  Layers,
  Loader2,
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
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { STUDIO3D_EXTRA_LOCALES } from '../lib/studio3dExtraLocales';
import {
  parsePromptToBlueprint,
  QUICK_OBJECT_PROMPTS,
} from '../lib/proceduralAssembler';
import { buildProceduralObject } from '../lib/proceduralBuilders';
import { tryFreeCloudImageTo3D } from '../lib/aiCloud3dBridge';
import { buildOpentypeVectorText3D } from '../lib/vectorText3d';
import {
  DEFAULT_MATERIAL,
  DEFAULT_TRANSFORM,
  LIGHTING_PRESETS,
  PRIMITIVE_OPTIONS,
  computeAutoFitScale,
  formatCountCompact,
  get3DFileExtension,
  is3DModelFile,
  replaceFileExt,
  type LightingPresetId,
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

interface Studio3DViewProps {
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<unknown>;
}

interface ThreeRuntime {
  THREE: typeof import('three');
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  renderer: import('three').WebGLRenderer;
  controls: import('three/examples/jsm/controls/OrbitControls.js').OrbitControls;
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
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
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

function createSamplePrismSculpture(THREE: typeof import('three')): import('three').Group {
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
  const crystalMat = new THREE.MeshPhysicalMaterial({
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
}: Studio3DViewProps) {
  const s3d = STUDIO3D_LOCALES[locale];
  const sx = STUDIO3D_EXTRA_LOCALES[locale];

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
  const customFontBufferRef = useRef<ArrayBuffer | null>(null);
  const rebuildTimerRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [activeTab, setActiveTab] = useState<'scene' | 'image3d' | 'text3d' | 'export'>('scene');

  const [lightingId, setLightingId] = useState<LightingPresetId>('obsidian-rim');
  const [showGrid, setShowGrid] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);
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

  // Full-Color 360° Volumetric Image-to-3D controls
  const [imgMode, setImgMode] = useState<Image3DMode>('volumetric');
  const [imgResolution, setImgResolution] = useState<number>(DEFAULT_RES_FOR_MODE.volumetric);
  const [imgDepth, setImgDepth] = useState<number>(0.62);
  const [imgBaseThickness, setImgBaseThickness] = useState<number>(0.18);
  const [imgMicroDetail, setImgMicroDetail] = useState<number>(0.14);
  const [imgSmoothing, setImgSmoothing] = useState<number>(1);
  const [imgInvert, setImgInvert] = useState<boolean>(false);
  const [imgAlphaCutoff, setImgAlphaCutoff] = useState<number>(110);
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
  const [textDepth, setTextDepth] = useState(0.28);
  const [textBevelThick, setTextBevelThick] = useState(0.045);
  const [textBevelSize, setTextBevelSize] = useState(0.025);
  const [textSpacing, setTextSpacing] = useState(0.35);
  const [textCurvedArc, setTextCurvedArc] = useState(false);

  spinRef.current = autoSpin;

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
      if (mode === 'volumetric') return sx.imgModeVolumetric;
      if (mode === 'cutout') return s3d.imgModeCutout;
      if (mode === 'voxel') return s3d.imgModeVoxel;
      return s3d.imgModeRelief;
    },
    [s3d.imgModeCutout, s3d.imgModeRelief, s3d.imgModeVoxel, sx.imgModeVolumetric]
  );

  const syncStats = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    setStats(computeStats(rt.THREE, rt.modelRoot));
  }, []);

  const clearModelRoot = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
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
    const sculpture = createSamplePrismSculpture(rt.THREE);
    rt.modelRoot.add(sculpture);
    setTransform(DEFAULT_TRANSFORM);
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
        const [THREE, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
          import('three'),
          import('three/examples/jsm/controls/OrbitControls.js'),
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

        const afterDraw = (cb: () => void) => {
          if (disposed) return;
          const gl = renderer.getContext() as WebGL2RenderingContext;
          if (!gl?.fenceSync) {
            frameId = window.setTimeout(cb, 80);
            return;
          }
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 8);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 8);
        };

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
            if (isSoftwareGl) afterDraw(done);
            else done();
          });
        };

        const onControlsChange = () => requestRender();
        controls.addEventListener('change', onControlsChange);
        cleanupFns.push(() => controls.removeEventListener('change', onControlsChange));

        const rt: ThreeRuntime = {
          THREE,
          scene,
          camera,
          renderer,
          controls,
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

        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry || disposed) return;
          const w = Math.max(Math.round(entry.contentRect.width), 100);
          const h = Math.max(Math.round(entry.contentRect.height), 100);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        });
        resizeObserver.observe(container);

        applyLightingPreset('obsidian-rim');
        const initialSculpture = createSamplePrismSculpture(THREE);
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
          if (!isSoftwareGl && spinRef.current && modelRoot.children.length > 0) {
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
    const rt = runtimeRef.current;
    if (!rt) return;
    const deg = rt.THREE.MathUtils.degToRad;
    rt.modelRoot.position.set(transform.posX, transform.posY, transform.posZ);
    rt.modelRoot.rotation.set(deg(transform.rotX), deg(transform.rotY), deg(transform.rotZ));
    rt.modelRoot.scale.setScalar(transform.scale);
    rt.requestRender();
  }, [transform]);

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
          wireframe: material.wireframe,
        });
        clearModelRoot();
        groundAndCenterObject(rt.THREE, obj3d, 2.35);
        rt.modelRoot.add(obj3d);
        setTransform({ ...DEFAULT_TRANSFORM, posY: 0.14 });
        setHasCustomImported(true);
        setModelName(replaceFileExt(sourceName, 'glb'));
        syncStats();
        // Frame camera cleanly at a slight 3/4 angle so rounded 360° volume reads instantly
        rt.camera.position.set(1.65, 1.55, 4.15);
        rt.controls.target.set(0, 1.25, 0);
        rt.controls.update();
        rt.requestRender();
        if (!silent) {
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
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error(s3d.toastImgErr);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        sourceImageCanvasRef.current = canvas;
        sourceImageFileRef.current = file;
        sourceImageNameRef.current = file.name;
        setHasSourceImage(true);
        setActiveTab('image3d');
        await buildFromSourceCanvas(canvas, file.name);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastImgErr);
        setBusy(false);
      }
    },
    [buildFromSourceCanvas, onNotify, s3d.toastImgErr]
  );

  const handleRunNeuralSubjectCutout = useCallback(async () => {
    const canvas = sourceImageCanvasRef.current;
    if (!canvas) return;
    setBusy(true);
    try {
      let srcFile = sourceImageFileRef.current;
      if (!srcFile) {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) throw new Error(sx.toastAiCutoutFallback);
        srcFile = new File([blob], sourceImageNameRef.current, { type: 'image/png' });
      }
      const { removeBackgroundWithAI } = await import('../lib/bgRemoval');
      const result = await removeBackgroundWithAI(srcFile, undefined, 'isnet_quint8');
      const bitmap = await createImageBitmap(result.blob);
      const cutCanvas = document.createElement('canvas');
      cutCanvas.width = bitmap.width;
      cutCanvas.height = bitmap.height;
      const ctx = cutCanvas.getContext('2d');
      if (ctx) ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      URL.revokeObjectURL(result.url);

      sourceImageCanvasRef.current = cutCanvas;
      onNotify('info', sx.toastAiCutoutDone);
      await buildFromSourceCanvas(cutCanvas, sourceImageNameRef.current, { mode: 'volumetric' });
    } catch {
      onNotify('info', sx.toastAiCutoutFallback);
      await buildFromSourceCanvas(canvas, sourceImageNameRef.current, {
        mode: 'volumetric',
        autoCutout: true,
      });
    } finally {
      setBusy(false);
    }
  }, [buildFromSourceCanvas, onNotify, sx.toastAiCutoutDone, sx.toastAiCutoutFallback]);

  const handleGenerateFromCurrentImage = useCallback(async () => {
    const canvas = sourceImageCanvasRef.current;
    if (!canvas) {
      imageInputRef.current?.click();
      return;
    }
    if (aiCloudBoost) {
      setBusy(true);
      onNotify('info', sx.toastCloudLoading);
      try {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (blob) {
          const cloud = await tryFreeCloudImageTo3D(blob, sourceImageNameRef.current);
          if (cloud) {
            const file = new File([cloud.blob], cloud.filename, {
              type: cloud.ext === 'obj' ? 'model/obj' : 'model/gltf-binary',
            });
            await handleLoadModelFile(file);
            onNotify('success', fmt(sx.toastCloudSuccess, { space: cloud.spaceId }));
            setBusy(false);
            return;
          }
        }
        onNotify('info', sx.toastCloudFallback);
      } catch {
        onNotify('info', sx.toastCloudFallback);
      } finally {
        setBusy(false);
      }
    }
    await buildFromSourceCanvas(canvas, sourceImageNameRef.current);
  }, [
    aiCloudBoost,
    buildFromSourceCanvas,
    onNotify,
    sx.toastCloudFallback,
    sx.toastCloudLoading,
    sx.toastCloudSuccess,
  ]);

  const handleTestSampleColorfulLogo = useCallback(async () => {
    const logoCanvas = createSampleColorfulLogoCanvas();
    sourceImageCanvasRef.current = logoCanvas;
    sourceImageFileRef.current = null;
    sourceImageNameRef.current = 'sample-colorful-logo.png';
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
        const built = buildProceduralObject(rt.THREE, bp);
        if (!append) {
          clearModelRoot();
          groundAndCenterObject(rt.THREE, built, 2.55);
          rt.modelRoot.add(built);
          setTransform(DEFAULT_TRANSFORM);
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
        onNotify('success', fmt(sx.toastObjBuilt, { label: bp.label }));
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastTextErr);
      } finally {
        setBusy(false);
      }
    },
    [clearModelRoot, objPrompt, onNotify, s3d.toastTextErr, sx.toastObjBuilt, syncStats]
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

  // Mode B: Offline Vector 3D Typography (opentype.js for custom .TTF/.OTF + smooth bevels)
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
        const textObj = customFontBufferRef.current
          ? await buildOpentypeVectorText3D(rt.THREE, {
              fontBuffer: customFontBufferRef.current,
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
          setModelName(`${textValue.trim().slice(0, 14).replace(/[^a-zA-Z0-9_-]/g, '_') || 'text3d'}.glb`);
          rt.camera.position.set(0.95, 1.35, 4.05);
          rt.controls.target.set(0, 0.85, 0);
          rt.controls.update();
        } else {
          groundAndCenterObject(rt.THREE, textObj, 2.1);
          textObj.position.z += 1.05;
          rt.modelRoot.add(textObj);
        }
        setHasCustomImported(true);
        syncStats();
        rt.requestRender();
        onNotify('success', fmt(s3d.toastTextGenerated, { text: textValue.trim() }));
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : s3d.toastTextErr);
      } finally {
        setBusy(false);
      }
    },
    [
      clearModelRoot,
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

  useEffect(() => {
    if (!ready || !initialFile || initialFile.token === lastInitialTokenRef.current) return;
    lastInitialTokenRef.current = initialFile.token;
    void handleLoadModelFile(initialFile.file);
  }, [handleLoadModelFile, initialFile, ready]);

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
    [onNotify, onSaveToVault, s3d.navTitle, s3d.toastExported]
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
    try {
      rt.scene.background = null;
      rt.scene.fog = null;
      rt.grid.visible = false;
      rt.shadowPlane.visible = false;
      rt.renderer.setClearColor(0x000000, 0);
      rt.renderer.render(rt.scene, rt.camera);
      const blob = await new Promise<Blob | null>((resolve) =>
        rt.renderer.domElement.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('PNG snapshot failed.');
      await saveExportedBlob(blob, replaceFileExt(modelName, 'png'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PNG snapshot failed.');
    } finally {
      rt.scene.background = prevBg;
      rt.scene.fog = prevFog;
      rt.grid.visible = prevGrid;
      rt.shadowPlane.visible = prevShadow;
      rt.requestRender();
      setBusy(false);
    }
  }, [modelName, onNotify, saveExportedBlob]);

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

          {/* Minimal Top-Left Spec Overlay */}
          <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2">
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
      <aside className="dp-sidebar flex w-full shrink-0 flex-col border-t lg:h-full lg:w-[348px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div
          className="border-b p-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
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
            <button
              type="button"
              onClick={loadSampleSculpture}
              className="dp-surface-btn touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
              style={{ color: 'var(--accent-text)' }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {s3d.trySample}
            </button>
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

              {/* Compact PBR Material Controls */}
              <div
                className="space-y-2.5 rounded-xl border p-3"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  {s3d.materialTitle}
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

              {/* 4 Generation Modes (360° Volumetric default!) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  {s3d.imgModeLabel}
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                  {(
                    [
                      { id: 'volumetric', label: sx.imgModeVolumetric },
                      { id: 'relief', label: s3d.imgModeRelief },
                      { id: 'cutout', label: s3d.imgModeCutout },
                      { id: 'voxel', label: s3d.imgModeVoxel },
                    ] as const
                  ).map((modeOpt) => (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => handleSwitchImgMode(modeOpt.id)}
                      className={`touch-manipulation min-h-[34px] rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                        imgMode === modeOpt.id ? 'dp-accent-soft-row' : ''
                      }`}
                      style={{
                        color: imgMode === modeOpt.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {modeOpt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10.5px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {imgMode === 'volumetric'
                    ? sx.imgModeVolumetricDesc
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
                      onClick={() => handleBuildProceduralObject(undefined, false)}
                      className="dp-accent-btn touch-manipulation inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{sx.objGenerateBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || !ready}
                      onClick={() => handleBuildProceduralObject(undefined, true)}
                      className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border text-[12px] font-medium disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{sx.objAddBtn}</span>
                    </button>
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
