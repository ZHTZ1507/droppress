import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AllToolsView } from './components/AllToolsView';
import { BgRemovalStudioModal } from './components/BgRemovalStudioModal';
import { CommandPalette } from './components/CommandPalette';
import { CompareModal } from './components/CompareModal';
import { DropzoneEmpty, type QuickStartTask } from './components/DropzoneEmpty';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FileQueue } from './components/FileQueue';
import { FloatingAiCopilot } from './components/FloatingAiCopilot';
import { FloatingScratchpad } from './components/FloatingScratchpad';
import { FooterBar } from './components/FooterBar';
import { Header } from './components/Header';
import { HowItWorksModal, type TourStep } from './components/HowItWorksModal';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { OnboardingSpotlight } from './components/OnboardingSpotlight';
import { PresetsModal } from './components/PresetsModal';
import { PrivacyModal } from './components/PrivacyModal';
import { ProModal } from './components/ProModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar, type ToolModule } from './components/Sidebar';
import { ToolStepHeader } from './components/ToolStepHeader';
import { VaultDrawer } from './components/VaultDrawer';
import { copyTextSafely } from './lib/appLinks';
import { inspectFileMetadata } from './lib/exifParser';
import { detectFileKind, formatBytes } from './lib/format';
import {
  TRANSLATIONS,
  fmt,
  getPresetDisplay,
  loadLocalePreference,
  resolveLocale,
  saveLocalePreference,
  type LocalePreference,
} from './lib/i18n';
import { probeImageDimensions, processImageFile } from './lib/imageProcessor';
import {
  clearStoredLicenseKey,
  deactivateLicenseKey,
  loadCachedLicense,
  loadStoredLicenseKey,
  saveCachedLicense,
  verifyLicenseKey,
} from './lib/license';
import { IS_PUBLIC_BETA } from './lib/licenseConfig';
import { decodeShortLinkToken, incrementShortLinkClick } from './lib/linkCodec';
import {
  getCanonicalToolSlug,
  getToolPageTitle,
  parseToolDeepLink,
} from './lib/toolDeepLink';
import { mergePdfFiles, optimizeSinglePdf, probePdfPageCount } from './lib/pdfProcessor';
import {
  DEFAULT_PRESETS,
  loadCustomPresets,
  saveCustomPresets,
  validateCustomPreset,
} from './lib/presets';
import {
  accumulateRetentionStats,
  isCelebrationSavings,
  isSpotlightDismissed,
  loadPinnedTools,
  loadRetentionStats,
  loadSoundEnabled,
  savePinnedTools,
  saveRetentionStats,
  saveSoundEnabled,
  setSpotlightDismissed,
  togglePinnedTool,
  type RetentionStats,
} from './lib/retentionStats';
import {
  BROKEN_JSON_SAMPLE,
  createSamplePdfFile,
  createSamplePhotoFile,
  createSampleVideoFile,
} from './lib/sampleFiles';
import { detectLargeFiles, isShortcutsCheatSheetKey, type LargeFileReport } from './lib/fileGuardrails';
import { AI_HUB_LOCALES } from './lib/aiHubLocales';
import { POLISH_LOCALES } from './lib/polishLocales';
import type { QuickRecipe } from './lib/shareCard';
import { routeDroppedFiles } from './lib/smartRouter';
import { playCompleteChime, playDropPop } from './lib/soundFx';
import { STUDIO3D_LOCALES } from './lib/studio3dLocales';
import { STUDIO_TRANSLATIONS } from './lib/studioI18n';
import { getEngineCopy, resolveBatchConcurrency, runWithConcurrency } from './lib/batchPool';
import { activateWaitingServiceWorker, registerAppServiceWorker } from './lib/swRegister';
import { UX_LOCALES } from './lib/uxLocales';
import {
  applyTheme,
  loadThemePreference,
  saveThemePreference,
  type ThemeId,
} from './lib/themes';
import type {
  DropItem,
  ImageSettings,
  PdfSettings,
  Preset,
  ProcessedOutput,
  VerifiedLicense,
  VideoSettings,
} from './lib/types';
import {
  batchRenameVaultEntries,
  clearVault,
  deleteVaultEntry,
  listVaultEntries,
  renameVaultEntry,
  saveVaultFile,
  type SaveVaultFileInput,
} from './lib/vaultDb';
import type { VaultRecord } from './lib/vaultModel';
import { extractVideoPosterFrame, probeVideoMetadata, shrinkVideoFile } from './lib/videoProcessor';
import { exportBatchAsZip, triggerDownload } from './lib/zipExporter';

// Lazy-loaded tool modules so initial app load remains instant
const PhotoStudioView = lazy(() =>
  import('./components/PhotoStudioView').then((m) => ({ default: m.PhotoStudioView }))
);
const VideoShrinkerView = lazy(() =>
  import('./components/VideoShrinkerView').then((m) => ({ default: m.VideoShrinkerView }))
);
const DesignStudioView = lazy(() =>
  import('./components/DesignStudioView').then((m) => ({ default: m.DesignStudioView }))
);
const WorkspaceView = lazy(() =>
  import('./components/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const AudioStudioView = lazy(() =>
  import('./components/AudioStudioView').then((m) => ({ default: m.AudioStudioView }))
);
const MathDataView = lazy(() =>
  import('./components/MathDataView').then((m) => ({ default: m.MathDataView }))
);
const FormBuilderView = lazy(() =>
  import('./components/FormBuilderView').then((m) => ({ default: m.FormBuilderView }))
);
const PdfToolkitView = lazy(() =>
  import('./components/PdfToolkitView').then((m) => ({ default: m.PdfToolkitView }))
);
const TextEnhancerView = lazy(() =>
  import('./components/TextEnhancerView').then((m) => ({ default: m.TextEnhancerView }))
);
const CodeStudioView = lazy(() =>
  import('./components/CodeStudioView').then((m) => ({ default: m.CodeStudioView }))
);
const QuickUtilsView = lazy(() =>
  import('./components/QuickUtilsView').then((m) => ({ default: m.QuickUtilsView }))
);
const Studio3DView = lazy(() =>
  import('./components/Studio3DView').then((m) => ({ default: m.Studio3DView }))
);
const AiStudioView = lazy(() =>
  import('./components/AiStudioView').then((m) => ({ default: m.AiStudioView }))
);
const PromoVideoModal = lazy(() =>
  import('./components/PromoVideoModal').then((m) => ({ default: m.PromoVideoModal }))
);

interface ToastState {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  format: 'image/webp',
  quality: 82,
  maxDimension: 1920,
  stripMetadata: false,
  targetSizeMb: null,
};

const DEFAULT_PDF_SETTINGS: PdfSettings = {
  mode: 'optimize',
  splitRange: '1-2',
  stripMetadata: false,
};

const DEFAULT_VIDEO_SETTINGS: VideoSettings = {
  targetSizeMb: 9.6,
  audioKbps: 96,
  maxHeight: 720,
  fps: 30,
  muteAudio: false,
};

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function revokeItemUrls(item: DropItem): void {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (item.output?.url) URL.revokeObjectURL(item.output.url);
}

export default function App() {
  const initialDeepLink = useMemo(
    () => (typeof window !== 'undefined' ? parseToolDeepLink(window.location.search) : null),
    []
  );
  const [activeTool, setActiveTool] = useState<ToolModule>(initialDeepLink?.tool ?? 'media');
  const [localePref, setLocalePref] = useState<LocalePreference>(() => loadLocalePreference());
  const resolvedLocale = useMemo(() => resolveLocale(localePref), [localePref]);
  const t = TRANSLATIONS[resolvedLocale];
  const s = STUDIO_TRANSLATIONS[resolvedLocale];
  const u = UX_LOCALES[resolvedLocale];
  const p = POLISH_LOCALES[resolvedLocale];

  const [items, setItems] = useState<DropItem[]>([]);
  const [mediaQuickMode, setMediaQuickMode] = useState<'bg' | 'photos' | null>(() =>
    initialDeepLink?.slug === 'bg-remove' ? 'bg' : null
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>(initialDeepLink?.inspectorTab ?? 'image');
  const [isDragActive, setIsDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [bgAiProgress, setBgAiProgress] = useState<{ pct: number; label: string } | null>(null);

  const [imageSettings, setImageSettings] = useState<ImageSettings>(DEFAULT_IMAGE_SETTINGS);
  const [pdfSettings, setPdfSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const [videoSettings, setVideoSettings] = useState<VideoSettings>(DEFAULT_VIDEO_SETTINGS);

  const [customPresets, setCustomPresets] = useState<Preset[]>(() => loadCustomPresets());
  const [activePresetId, setActivePresetId] = useState<string | null>('discord-10');

  const [themeId, setThemeId] = useState<ThemeId>(() => loadThemePreference());
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState<TourStep>(0);
  const [codeSample, setCodeSample] = useState<{ code: string; token: number } | null>(null);
  const [videoSeed, setVideoSeed] = useState<{ file: File; token: number } | null>(null);
  const [pdfSeed, setPdfSeed] = useState<{ file: File; token: number } | null>(null);
  const [pdfMergeSeed, setPdfMergeSeed] = useState<{ files: File[]; token: number } | null>(null);
  const [audioSeed, setAudioSeed] = useState<{ file: File; token: number } | null>(null);
  const [textSeed, setTextSeed] = useState<{ file: File; token: number } | null>(null);
  const [studio3dSeed, setStudio3dSeed] = useState<{ file: File; token: number } | null>(null);
  const [photoSeed, setPhotoSeed] = useState<{ file: File; token: number } | null>(null);
  const [designSeed, setDesignSeed] = useState<{ file: File; token: number } | null>(null);
  const [license, setLicense] = useState<VerifiedLicense | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [promoModalOpen, setPromoModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('promo') === '1';
  });
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [presetsModalOpen, setPresetsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [toolResetKey, setToolResetKey] = useState(0);
  const [compareItem, setCompareItem] = useState<DropItem | null>(null);
  const [cutoutStudioItem, setCutoutStudioItem] = useState<DropItem | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [swUpdateReg, setSwUpdateReg] = useState<ServiceWorkerRegistration | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [largeFileWarning, setLargeFileWarning] = useState<LargeFileReport | null>(null);
  const [vaultEntries, setVaultEntries] = useState<VaultRecord[]>([]);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [loadingSample, setLoadingSample] = useState<'photo' | 'video' | 'pdf' | null>(null);
  const [airplaneMode, setAirplaneMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState<boolean>(() => !isSpotlightDismissed());
  const [pinnedTools, setPinnedTools] = useState<ToolModule[]>(() => loadPinnedTools());
  const [retentionStats, setRetentionStats] = useState<RetentionStats>(() => loadRetentionStats());
  const [resolvedShortLink, setResolvedShortLink] = useState<{
    id: string;
    url: string;
    label?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const itemsRef = useRef<DropItem[]>(items);
  const savedOriginalsRef = useRef<WeakMap<Blob, VaultRecord>>(new WeakMap());
  const itemVaultIdRef = useRef<Map<string, string>>(new Map());

  itemsRef.current = items;

  const isMac = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
  }, []);

  const isPro = IS_PUBLIC_BETA || Boolean(license);
  const allPresets = useMemo(() => [...DEFAULT_PRESETS, ...customPresets], [customPresets]);

  const showToast = useCallback((tone: ToastState['tone'], message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), tone, message });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    const onToastEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tone?: ToastState['tone']; message?: string }>).detail;
      if (detail?.message) {
        showToast(detail.tone ?? 'success', detail.message);
      }
    };
    window.addEventListener('droppress:toast', onToastEvent);
    return () => window.removeEventListener('droppress:toast', onToastEvent);
  }, [showToast]);

  const hasMountedToolSyncRef = useRef(false);
  useEffect(() => {
    const hasExplicitTool =
      activeTool !== 'media' ||
      mediaQuickMode === 'bg' ||
      Boolean(initialDeepLink?.slug);

    if (typeof document !== 'undefined') {
      document.title = getToolPageTitle(activeTool, hasExplicitTool);
    }

    if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
      return;
    }

    if (!hasMountedToolSyncRef.current) {
      hasMountedToolSyncRef.current = true;
      if (!initialDeepLink) return;
    }

    const params = new URLSearchParams(window.location.search);
    if (activeTool === 'media' && mediaQuickMode !== 'bg') {
      params.delete('tool');
    } else {
      params.set('tool', getCanonicalToolSlug(activeTool));
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [activeTool, initialDeepLink, mediaQuickMode]);

  const handleChangeLocale = useCallback((pref: LocalePreference) => {
    setLocalePref(pref);
    saveLocalePreference(pref);
  }, []);

  const handleSelectTheme = useCallback((next: ThemeId) => {
    setThemeId(next);
    saveThemePreference(next);
    applyTheme(next);
  }, []);

  useEffect(() => {
    applyTheme(themeId);
  }, [themeId]);

  useEffect(() => {
    document.documentElement.lang = resolvedLocale;
  }, [resolvedLocale]);

  // Decode self-contained #r=<token> short links and #privacy modal hash locally
  useEffect(() => {
    const checkHash = () => {
      const hash = window.location.hash;
      if (hash === '#privacy') {
        setPrivacyOpen(true);
        return;
      }
      if (!hash.startsWith('#r=')) return;
      const decoded = decodeShortLinkToken(hash);
      if (decoded) {
        incrementShortLinkClick(decoded.id);
        setResolvedShortLink(decoded);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Restore cached Lemon Squeezy activation or re-verify persisted offline ECDSA key on boot
  useEffect(() => {
    const cached = loadCachedLicense();
    if (cached && cached.activation?.provider === 'lemonsqueezy') {
      setLicense(cached);
      return;
    }
    const stored = loadStoredLicenseKey();
    if (!stored) return;
    verifyLicenseKey(stored).then((res) => {
      if (res.ok && res.license) {
        setLicense(res.license);
      } else {
        clearStoredLicenseKey();
      }
    });
  }, []);

  // Load persisted Local Vault entries from IndexedDB on boot
  useEffect(() => {
    void listVaultEntries()
      .then((entries) => setVaultEntries(entries))
      .catch(() => {});
  }, []);

  const offlineReadyMsgRef = useRef<string>(getEngineCopy(resolvedLocale).offlineReadyToast);
  offlineReadyMsgRef.current = getEngineCopy(resolvedLocale).offlineReadyToast;

  // Register auto-updating PWA Service Worker and listen for deployed updates
  useEffect(() => {
    return registerAppServiceWorker({
      onUpdateAvailable: (registration) => {
        setSwUpdateReg(registration);
      },
      onOfflineReady: () => {
        showToast('success', offlineReadyMsgRef.current);
      },
    });
  }, [showToast]);

  // Revoke any remaining blob object URLs on unmount to keep memory footprint lean
  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.output?.url) URL.revokeObjectURL(item.output.url);
      }
    };
  }, []);

  // Global cursor-tracking ambient spotlight (fine-pointer desktop devices only)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: fine)').matches) {
      return;
    }
    let rafId = 0;
    let nextX = Math.round(window.innerWidth * 0.5);
    let nextY = Math.round(window.innerHeight * 0.35);

    const flush = () => {
      rafId = 0;
      document.documentElement.style.setProperty('--mouse-x', `${nextX}px`);
      document.documentElement.style.setProperty('--mouse-y', `${nextY}px`);
    };

    const onMove = (e: MouseEvent) => {
      nextX = Math.round(e.clientX);
      nextY = Math.round(e.clientY);
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    flush();
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSaveToVault = useCallback(
    async (input: SaveVaultFileInput): Promise<VaultRecord | undefined> => {
      if (input.role === 'original') {
        const existing = savedOriginalsRef.current.get(input.file);
        if (existing) return existing;
      }
      try {
        const record = await saveVaultFile(input);
        if (input.role === 'original') {
          savedOriginalsRef.current.set(input.file, record);
        }
        setVaultEntries((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
        return record;
      } catch {
        return undefined;
      }
    },
    []
  );

  const handleRenameVaultEntry = useCallback(async (id: string, nextName: string) => {
    const updated = await renameVaultEntry(id, nextName);
    if (updated) {
      setVaultEntries((prev) => prev.map((r) => (r.id === id ? updated : r)));
    }
  }, []);

  const handleBatchRenameVault = useCallback(
    async (updates: { id: string; nextName: string }[]) => {
      const changed = await batchRenameVaultEntries(updates);
      if (changed.length > 0) {
        const byId = new Map(changed.map((rec) => [rec.id, rec]));
        setVaultEntries((prev) => prev.map((r) => byId.get(r.id) ?? r));
      }
    },
    []
  );

  const handleDeleteVaultEntry = useCallback(async (id: string) => {
    await deleteVaultEntry(id);
    setVaultEntries((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleClearVault = useCallback(async () => {
    await clearVault();
    savedOriginalsRef.current = new WeakMap();
    itemVaultIdRef.current.clear();
    setVaultEntries([]);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      if (next) playCompleteChime(false, true);
      return next;
    });
  }, []);

  const handleTogglePinTool = useCallback((tool: ToolModule) => {
    setPinnedTools((prev) => {
      const next = togglePinnedTool(prev, tool);
      savePinnedTools(next);
      return next;
    });
  }, []);

  const handleDismissSpotlight = useCallback(() => {
    setSpotlightDismissed(true);
    setSpotlightOpen(false);
  }, []);

  const recordLocalProcessing = useCallback(
    (originalBytes: number, outputBytes: number, forceCelebrate = false) => {
      setRetentionStats((prev) => {
        const next = accumulateRetentionStats(prev, originalBytes, outputBytes, 1);
        saveRetentionStats(next);
        return next;
      });
      playCompleteChime(forceCelebrate || isCelebrationSavings(originalBytes, outputBytes), soundEnabled);
    },
    [soundEnabled]
  );

  const handleOpenPrivacy = useCallback(() => {
    setPrivacyOpen(true);
    if (window.location.hash !== '#privacy') {
      window.history.replaceState(null, '', '#privacy');
    }
  }, []);

  const handleClosePrivacy = useCallback(() => {
    setPrivacyOpen(false);
    if (window.location.hash === '#privacy') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const handleClearAllLocalData = useCallback(async () => {
    await handleClearVault();
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('droppress.') && key !== 'droppress.license.v1') {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage quota or sandbox errors
    }
    setCustomPresets([]);
    setPinnedTools([]);
    setRetentionStats({ bytesSaved: 0, filesProcessed: 0 });
    showToast('success', 'All local vault files, presets, and workspace data cleared.');
  }, [handleClearVault, showToast]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach(revokeItemUrls);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      const list = Array.from(incoming).filter((f) => f && f.size >= 0);
      if (list.length === 0) return;

      playDropPop(soundEnabled);
      setMediaQuickMode(null);

      // Memory guardrail: warn non-blockingly when dropped files exceed 250 MB
      const largeReport = detectLargeFiles(list);
      if (largeReport.count > 0) {
        setLargeFileWarning(largeReport);
      }

      // Smart Auto-Router: detect file type and immediately jump to matching studio tool
      const decision = routeDroppedFiles(list);
      const token = Date.now();

      if (decision.targetTool === 'studio3d' && list.length === 1) {
        setStudio3dSeed({ file: list[0], token });
        setActiveTool('studio3d');
        showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
        return;
      }

      if (decision.targetTool === 'video' && list.length === 1) {
        setVideoSeed({ file: list[0], token });
        setActiveTool('video');
        showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
        return;
      }

      if (decision.targetTool === 'pdf') {
        if (decision.pdfSubMode === 'merge' && list.length >= 2) {
          setPdfMergeSeed({ files: list, token });
        } else {
          setPdfSeed({ file: list[0], token });
        }
        setActiveTool('pdf');
        showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
        return;
      }

      if (decision.targetTool === 'audio') {
        setAudioSeed({ file: list[0], token });
        setActiveTool('audio');
        showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
        return;
      }

      if (decision.targetTool === 'text') {
        setTextSeed({ file: list[0], token });
        setActiveTool('text');
        showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
        return;
      }

      if (decision.targetTool === 'code') {
        void list[0]
          .text()
          .then((content) => {
            setCodeSample({ code: content, token: Date.now() });
            setActiveTool('code');
            showToast('info', fmt(u.smartRoutedToast, { name: list[0].name }));
          })
          .catch(() => {});
        return;
      }

      // Images or mixed batches land in the Media Compressor & Background Eraser workspace
      setActiveTool('media');

      const added: DropItem[] = list.map((file) => {
        const kind = detectFileKind(file);
        const previewUrl = kind === 'image' || kind === 'gif' ? URL.createObjectURL(file) : '';
        return {
          id: makeId(),
          file,
          kind,
          previewUrl,
          status: kind === 'unsupported' ? 'error' : 'ready',
          progress: 0,
          mediaInfo: {},
          error: kind === 'unsupported' ? t.toastUnsupported : undefined,
        };
      });

      setItems((prev) => [...prev, ...added]);

      const firstValid = added.find((a) => a.kind !== 'unsupported');
      if (firstValid) {
        setSelectedId(firstValid.id);
        if (firstValid.kind === 'pdf') {
          setActiveTab('pdf');
          const totalPdfs =
            itemsRef.current.filter((i) => i.kind === 'pdf').length +
            added.filter((i) => i.kind === 'pdf').length;
          if (totalPdfs >= 2) {
            setPdfSettings((prev) => ({ ...prev, mode: 'merge' }));
          }
        } else if (firstValid.kind === 'video') {
          setActiveTab('video');
        } else {
          setActiveTab('image');
        }
      }

      const unsupportedCount = added.filter((a) => a.kind === 'unsupported').length;
      if (unsupportedCount > 0) {
        showToast('error', fmt(t.toastUnsupportedFlagged, { n: unsupportedCount }));
      }

      added.forEach(async (item) => {
        if (item.kind !== 'unsupported') {
          const toolLabel =
            item.kind === 'pdf'
              ? t.navPdf
              : item.kind === 'video'
                ? t.navVideo
                : t.navMedia;
          void handleSaveToVault({
            file: item.file,
            name: item.file.name,
            role: 'original',
            toolUsed: toolLabel,
          }).then((rec) => {
            if (rec) itemVaultIdRef.current.set(item.id, rec.id);
          });
        }
        if (item.kind === 'image' || item.kind === 'gif') {
          const [dims, metadata] = await Promise.all([
            probeImageDimensions(item.file),
            inspectFileMetadata(item.file),
          ]);
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id
                ? { ...row, mediaInfo: { ...row.mediaInfo, ...dims, metadata } }
                : row
            )
          );
        } else if (item.kind === 'pdf') {
          const pageCount = await probePdfPageCount(item.file);
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id ? { ...row, mediaInfo: { ...row.mediaInfo, pageCount } } : row
            )
          );
        } else if (item.kind === 'video') {
          const meta = await probeVideoMetadata(item.file);
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id ? { ...row, mediaInfo: { ...row.mediaInfo, ...meta } } : row
            )
          );
        }
      });
    },
    [handleSaveToVault, showToast, soundEnabled, t.navMedia, t.navPdf, t.navVideo, t.toastUnsupported, t.toastUnsupportedFlagged, u.smartRoutedToast]
  );

  const handleSendToTool = useCallback(
    async (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => {
      const token = Date.now();
      if (action === 'ocr-text') {
        showToast('info', 'Running local OCR text extraction...');
        try {
          const { extractTextFromImageFile } = await import('./lib/ocrEngine');
          const extracted = await extractTextFromImageFile(payloadFile);
          const safeText = extracted || 'No readable text detected in this image.';
          const txtFile = new File([safeText], 'ocr-extracted.txt', { type: 'text/plain' });
          setTextSeed({ file: txtFile, token: Date.now() });
          setActiveTool('text');
          setVaultOpen(false);
          showToast('success', extracted ? 'Extracted text opened in Text Polisher.' : 'No text detected in image.');
        } catch (err) {
          showToast('error', err instanceof Error ? err.message : 'Local OCR failed.');
        }
        return;
      }

      if (targetTool === 'media') {
        addFiles([payloadFile]);
      } else if (targetTool === 'photo') {
        setPhotoSeed({ file: payloadFile, token });
      } else if (targetTool === 'design') {
        setDesignSeed({ file: payloadFile, token });
      } else if (targetTool === 'studio3d') {
        setStudio3dSeed({ file: payloadFile, token });
      } else if (targetTool === 'pdf') {
        setPdfSeed({ file: payloadFile, token });
      } else if (targetTool === 'video') {
        setVideoSeed({ file: payloadFile, token });
      } else if (targetTool === 'audio') {
        setAudioSeed({ file: payloadFile, token });
      } else if (targetTool === 'text') {
        setTextSeed({ file: payloadFile, token });
      } else if (targetTool === 'code') {
        try {
          const code = await payloadFile.text();
          setCodeSample({ code, token });
        } catch {
          // ignore read error
        }
      }

      setActiveTool(targetTool);
      setVaultOpen(false);
      showToast('info', fmt(u.smartRoutedToast, { name: payloadFile.name }));
    },
    [addFiles, showToast, u.smartRoutedToast]
  );

  const handleResumeVaultEntry = useCallback(
    (entry: VaultRecord) => {
      const file = new File([entry.blob], entry.name, { type: entry.mimeType || entry.blob.type });
      const targetTool: ToolModule =
        entry.kind === 'video'
          ? 'video'
          : entry.kind === 'pdf'
            ? 'pdf'
            : entry.kind === 'audio'
              ? 'audio'
              : entry.kind === 'text'
                ? 'text'
                : entry.kind === 'code'
                  ? 'code'
                  : 'photo';
      void handleSendToTool(targetTool, file, 'route');
    },
    [handleSendToTool]
  );

  const handleOpenPicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleOpenTour = useCallback((step: TourStep = 0) => {
    setTourStep(step);
    setTourOpen(true);
  }, []);

  const handleTrySamplePhoto = useCallback(async () => {
    setLoadingSample('photo');
    try {
      const sample = await createSamplePhotoFile();
      addFiles([sample]);
      showToast('success', `${sample.name} (${formatBytes(sample.size)})`);
    } catch {
      showToast('error', s.toastSamplePhotoErr);
    } finally {
      setLoadingSample(null);
    }
  }, [addFiles, s.toastSamplePhotoErr, showToast]);

  const handleTrySamplePdf = useCallback(async () => {
    setLoadingSample('pdf');
    try {
      const sample = await createSamplePdfFile();
      addFiles([sample]);
      showToast('success', s.toastSamplePdfOk);
    } catch {
      showToast('error', s.toastSamplePdfErr);
    } finally {
      setLoadingSample(null);
    }
  }, [addFiles, s.toastSamplePdfErr, s.toastSamplePdfOk, showToast]);

  const handleTrySampleVideo = useCallback(async () => {
    setLoadingSample('video');
    try {
      const sample = await createSampleVideoFile();
      setVideoSeed({ file: sample, token: Date.now() });
      setActiveTool('video');
      showToast('success', `${sample.name} (${formatBytes(sample.size)})`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : t.toastProcessingFailed);
    } finally {
      setLoadingSample(null);
    }
  }, [showToast, t.toastProcessingFailed]);

  const handleTryBrokenJson = useCallback(() => {
    setCodeSample({ code: BROKEN_JSON_SAMPLE, token: Date.now() });
    setActiveTool('code');
    showToast('info', s.toastSampleJsonInfo);
  }, [s.toastSampleJsonInfo, showToast]);

  const handleQuickStart = useCallback((task: QuickStartTask) => {
    if (task === 'video') {
      setMediaQuickMode(null);
      setActiveTool('video');
    } else if (task === 'pdf') {
      setMediaQuickMode(null);
      setActiveTool('pdf');
    } else if (task === 'studio') {
      setMediaQuickMode(null);
      setActiveTool('photo');
    } else if (task === 'all-tools') {
      setMediaQuickMode(null);
      setActiveTool('all-tools');
    } else if (task === 'bg') {
      setMediaQuickMode('bg');
      setActiveTool('media');
    } else if (task === 'photos') {
      setMediaQuickMode('photos');
      setActiveTool('media');
    }
  }, []);

  const handleRunRecipe = useCallback(
    (recipeId: QuickRecipe['id']) => {
      if (recipeId === 'discord-clean') {
        setActivePresetId('discord-10');
        setVideoSettings((prev) => ({
          ...prev,
          targetSizeMb: 9.6,
          maxHeight: 720,
          muteAudio: false,
        }));
        setActiveTool('video');
        showToast('info', 'Recipe ready: drop a video for 9.6 MB 720p Discord export.');
      } else if (recipeId === 'social-photo') {
        setActivePresetId(null);
        setImageSettings((prev) => ({
          ...prev,
          format: 'image/webp',
          quality: 86,
          maxDimension: 1920,
          stripMetadata: true,
        }));
        setMediaQuickMode('bg');
        setActiveTool('media');
        showToast('info', 'Recipe ready: EXIF/GPS scrub + 1920px WebP cutout.');
      } else if (recipeId === 'safe-pdf') {
        setPdfSettings((prev) => ({
          ...prev,
          mode: 'merge',
          stripMetadata: true,
        }));
        setActiveTool('pdf');
        showToast('info', 'Recipe ready: merge PDFs with metadata stripping & watermark.');
      } else if (recipeId === 'webp-favicon') {
        setActivePresetId(null);
        setImageSettings((prev) => ({
          ...prev,
          format: 'image/webp',
          quality: 80,
          maxDimension: 1280,
          stripMetadata: true,
        }));
        setMediaQuickMode('photos');
        setActiveTool('media');
        showToast('info', 'Recipe ready: WebP 80% quality + 1280px cap.');
      }
    },
    [showToast]
  );

  const handleSelectPreset = useCallback(
    (preset: Preset) => {
      setActivePresetId(preset.id);
      if (preset.image) setImageSettings((prev) => ({ ...prev, ...preset.image }));
      if (preset.video) setVideoSettings((prev) => ({ ...prev, ...preset.video }));
      const display = getPresetDisplay(preset, t);
      showToast('info', fmt(t.toastAppliedPreset, { name: display.name }));
    },
    [showToast, t]
  );

  const handleImageSettingsChange = useCallback((patch: Partial<ImageSettings>) => {
    setActivePresetId(null);
    setImageSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleVideoSettingsChange = useCallback((patch: Partial<VideoSettings>) => {
    setActivePresetId(null);
    setVideoSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handlePdfSettingsChange = useCallback((patch: Partial<PdfSettings>) => {
    setPdfSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRemoveItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target) revokeItemUrls(target);
        const next = prev.filter((i) => i.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    },
    [selectedId]
  );

  const handleClearAll = useCallback(() => {
    abortRef.current?.abort();
    setItems((prev) => {
      prev.forEach(revokeItemUrls);
      return [];
    });
    setMediaQuickMode(null);
    setSelectedId(null);
    setCompareItem(null);
  }, []);

  const handleMoveItem = useCallback((fromIdx: number, toIdx: number) => {
    setItems((prev) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length || fromIdx === toIdx) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  }, []);

  const handleDownloadItem = useCallback((item: DropItem) => {
    if (!item.output) return;
    triggerDownload(item.output.url, item.output.filename);
  }, []);

  const handleExportZip = useCallback(async () => {
    if (!isPro) {
      setProModalOpen(true);
      return;
    }
    try {
      const archive = await exportBatchAsZip(itemsRef.current);
      triggerDownload(archive.url, archive.filename);
      window.setTimeout(() => URL.revokeObjectURL(archive.url), 10000);
      showToast('success', fmt(t.toastBundledZip, { name: archive.filename, size: formatBytes(archive.size) }));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : t.toastZipFailed);
    }
  }, [isPro, showToast, t.toastBundledZip, t.toastZipFailed]);

  const handleExtractPoster = useCallback(
    async (item: DropItem) => {
      try {
        const poster = await extractVideoPosterFrame(item.file);
        triggerDownload(poster.url, poster.filename);
        window.setTimeout(() => URL.revokeObjectURL(poster.url), 10000);
        showToast('success', fmt(t.toastSavedKeyframe, { name: poster.filename, size: formatBytes(poster.size) }));
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : t.toastKeyframeFailed);
      }
    },
    [showToast, t.toastKeyframeFailed, t.toastSavedKeyframe]
  );

  // Lazy-loaded Free Solid-Color Background Eraser
  const handleEraseSolidBg = useCallback(
    async (item: DropItem, hex: string, tolerance: number) => {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, status: 'processing', progress: 30 } : row))
      );
      try {
        const { eraseSolidColorBackground } = await import('./lib/bgRemoval');
        const result = await eraseSolidColorBackground(item.file, {
          targetHex: hex,
          tolerance,
          sampleCorners: true,
        });
        setItems((prev) =>
          prev.map((row) => {
            if (row.id !== item.id) return row;
            if (row.output?.url) URL.revokeObjectURL(row.output.url);
            return { ...row, status: 'done', progress: 100, output: result, error: undefined };
          })
        );
        recordLocalProcessing(item.file.size, result.size, isCelebrationSavings(item.file.size, result.size));
        void handleSaveToVault({
          file: result.blob,
          name: result.filename,
          role: 'enhanced',
          toolUsed: u.cardBgTitle,
          originalSize: item.file.size,
          pairedId: itemVaultIdRef.current.get(item.id),
        });
        showToast('success', t.toastSolidBgErased);
      } catch (err) {
        const msg = err instanceof Error ? err.message : t.toastBgEraseFailed;
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'error', progress: 0, error: msg } : row))
        );
        showToast('error', msg);
      }
    },
    [handleSaveToVault, recordLocalProcessing, showToast, t.toastBgEraseFailed, t.toastSolidBgErased, u.cardBgTitle]
  );

  // Lazy-loaded Pro AI Background Removal (ONNX/WASM) with progress bar
  const handleRemoveAiBg = useCallback(
    async (item: DropItem) => {
      if (!isPro) {
        setProModalOpen(true);
        return;
      }
      setBgAiProgress({ pct: 5, label: t.toastAiInit });
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, status: 'processing', progress: 5 } : row))
      );
      try {
        const { removeBackgroundWithAI } = await import('./lib/bgRemoval');
        const result = await removeBackgroundWithAI(item.file, (pct, label) => {
          setBgAiProgress({ pct, label });
          setItems((prev) =>
            prev.map((row) => (row.id === item.id ? { ...row, progress: pct } : row))
          );
        });
        setItems((prev) =>
          prev.map((row) => {
            if (row.id !== item.id) return row;
            if (row.output?.url) URL.revokeObjectURL(row.output.url);
            return { ...row, status: 'done', progress: 100, output: result, error: undefined };
          })
        );
        recordLocalProcessing(item.file.size, result.size, true);
        void handleSaveToVault({
          file: result.blob,
          name: result.filename,
          role: 'enhanced',
          toolUsed: u.cardBgTitle,
          originalSize: item.file.size,
          pairedId: itemVaultIdRef.current.get(item.id),
        });
        showToast('success', t.toastAiSaved);
      } catch (err) {
        const msg =
          err instanceof Error ? `${t.toastAiUnavailable} (${err.message})` : t.toastAiFailed;
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'error', progress: 0, error: msg } : row))
        );
        showToast('error', t.toastAiFailed);
      } finally {
        setBgAiProgress(null);
      }
    },
    [handleSaveToVault, isPro, recordLocalProcessing, showToast, t.toastAiFailed, t.toastAiInit, t.toastAiSaved, t.toastAiUnavailable, u.cardBgTitle]
  );

  const handleCancelProcessing = useCallback(() => {
    abortRef.current?.abort();
    setIsProcessing(false);
    showToast('info', t.toastCanceled);
  }, [showToast, t.toastCanceled]);

  const handleProcessAll = useCallback(async () => {
    const queue = itemsRef.current;
    if (queue.length === 0 || isProcessing) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsProcessing(true);

    try {
      const pdfItems = queue.filter((i) => i.kind === 'pdf');
      if (activeTab === 'pdf' && pdfSettings.mode === 'merge' && pdfItems.length >= 2) {
        if (!isPro && pdfItems.length > 3) {
          setProModalOpen(true);
          return;
        }
        setItems((prev) =>
          prev.map((row) =>
            row.kind === 'pdf' ? { ...row, status: 'processing', progress: 15, error: undefined } : row
          )
        );
        try {
          const mergedOutput = await mergePdfFiles(
            pdfItems.map((i) => i.file),
            isPro && pdfSettings.stripMetadata,
            (pct) => {
              setItems((prev) =>
                prev.map((row) => (row.kind === 'pdf' ? { ...row, progress: pct } : row))
              );
            }
          );
          const firstPdfId = pdfItems[0].id;
          setItems((prev) =>
            prev.map((row) => {
              if (row.id === firstPdfId) {
                if (row.output?.url) URL.revokeObjectURL(row.output.url);
                return { ...row, status: 'done', progress: 100, output: mergedOutput, error: undefined };
              }
              if (row.kind === 'pdf') return { ...row, status: 'done', progress: 100, error: undefined };
              return row;
            })
          );
          triggerDownload(mergedOutput.url, mergedOutput.filename);
          const totalPdfOrig = pdfItems.reduce((sum, p) => sum + p.file.size, 0);
          recordLocalProcessing(totalPdfOrig, mergedOutput.size, isCelebrationSavings(totalPdfOrig, mergedOutput.size));
          void handleSaveToVault({
            file: mergedOutput.blob,
            name: mergedOutput.filename,
            role: 'enhanced',
            toolUsed: t.navPdf,
            originalSize: totalPdfOrig,
          });
          showToast(
            'success',
            fmt(t.toastMergedPdfs, {
              n: pdfItems.length,
              name: mergedOutput.filename,
              size: formatBytes(mergedOutput.size),
            })
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : t.toastMergeFailed;
          setItems((prev) =>
            prev.map((row) =>
              row.kind === 'pdf' ? { ...row, status: 'error', progress: 0, error: message } : row
            )
          );
          showToast('error', message);
        }
        return;
      }

      const processable = queue.filter((i) => i.kind !== 'unsupported');
      const targets = isPro ? processable : processable.slice(0, 1);

      if (!isPro && processable.length > 1) {
        showToast('info', t.toastFreeSingleFile);
      }

      let successCount = 0;
      let startedCount = 0;
      const concurrency = resolveBatchConcurrency(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
        typeof window !== 'undefined' ? window.innerWidth : 1280,
        typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4
      );
      setBatchProgress({ current: 1, total: targets.length });

      await runWithConcurrency(
        targets,
        concurrency,
        async (item, batchIdx) => {
          if (controller.signal.aborted) return;

          startedCount++;
          const displayCurrent = Math.min(targets.length, startedCount);
          setBatchProgress({ current: displayCurrent, total: targets.length });

          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id ? { ...row, status: 'processing', progress: 5, error: undefined } : row
            )
          );

          try {
            let result: ProcessedOutput;
            const onProgress = (pct: number) => {
              setItems((prev) =>
                prev.map((row) => (row.id === item.id ? { ...row, progress: pct } : row))
              );
            };

            if (item.kind === 'image' || item.kind === 'gif') {
              result = await processImageFile(
                item.file,
                {
                  ...imageSettings,
                  stripMetadata: isPro ? imageSettings.stripMetadata : false,
                  targetSizeMb: isPro ? imageSettings.targetSizeMb : null,
                },
                onProgress,
                batchIdx
              );
            } else if (item.kind === 'pdf') {
              result = await optimizeSinglePdf(
                item.file,
                {
                  ...pdfSettings,
                  mode: !isPro && pdfSettings.mode === 'burst-zip' ? 'optimize' : pdfSettings.mode,
                  stripMetadata: isPro ? pdfSettings.stripMetadata : false,
                },
                onProgress
              );
            } else if (item.kind === 'video') {
              result = await shrinkVideoFile(item.file, videoSettings, onProgress, controller.signal);
            } else {
              return;
            }

            setItems((prev) =>
              prev.map((row) => {
                if (row.id !== item.id) return row;
                if (row.output?.url) URL.revokeObjectURL(row.output.url);
                return { ...row, status: 'done', progress: 100, output: result, error: undefined };
              })
            );
            recordLocalProcessing(item.file.size, result.size, isCelebrationSavings(item.file.size, result.size));
            void handleSaveToVault({
              file: result.blob,
              name: result.filename,
              role: 'enhanced',
              toolUsed:
                item.kind === 'pdf'
                  ? t.navPdf
                  : item.kind === 'video'
                    ? t.navVideo
                    : t.navMedia,
              originalSize: item.file.size,
              pairedId: itemVaultIdRef.current.get(item.id),
            });
            successCount++;
          } catch (err) {
            const message = err instanceof Error ? err.message : t.toastProcessingFailed;
            setItems((prev) =>
              prev.map((row) =>
                row.id === item.id ? { ...row, status: 'error', progress: 0, error: message } : row
              )
            );
            showToast('error', message);
          }
        },
        controller.signal
      );

      if (successCount > 0 && !controller.signal.aborted) {
        showToast('success', fmt(t.toastFinishedFiles, { n: successCount }));
      }
    } finally {
      setBatchProgress(null);
      setIsProcessing(false);
      abortRef.current = null;
    }
  }, [activeTab, handleSaveToVault, imageSettings, isPro, isProcessing, pdfSettings, recordLocalProcessing, showToast, t, videoSettings]);

  // Global drag-and-drop listeners
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current++;
      setIsDragActive(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDragActive(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragActive(false);
      if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [addFiles]);

  // Global clipboard paste handler (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable);
      if (isTyping) return;

      const files = Array.from(e.clipboardData?.items || [])
        .filter((it) => it.kind === 'file')
        .map((it) => it.getAsFile())
        .filter((f): f is File => Boolean(f));

      if (files.length > 0) {
        e.preventDefault();
        addFiles(files);
        showToast('info', fmt(t.toastPastedFiles, { n: files.length }));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles, showToast, t.toastPastedFiles]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setScratchpadOpen((prev) => !prev);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        setCommandOpen(false);
        setScratchpadOpen(false);
        setCopilotOpen(false);
        setTourOpen(false);
        setProModalOpen(false);
        handleClosePrivacy();
        setPresetsModalOpen(false);
        setShortcutsModalOpen(false);
        setCompareItem(null);
        setIsDragActive(false);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        if (
          activeTool === 'media' &&
          !commandOpen &&
          !proModalOpen &&
          !presetsModalOpen &&
          !shortcutsModalOpen &&
          itemsRef.current.length > 0
        ) {
          e.preventDefault();
          handleProcessAll();
        }
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable);
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (isShortcutsCheatSheetKey({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, isTyping: Boolean(isTyping) })) {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenPicker();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setProModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, commandOpen, handleClosePrivacy, handleOpenPicker, handleProcessAll, presetsModalOpen, proModalOpen, shortcutsModalOpen]);

  const handleActivateLicense = useCallback(
    (verified: VerifiedLicense) => {
      setLicense(verified);
      saveCachedLicense(verified);
      showToast('success', t.toastProUnlocked);
    },
    [showToast, t.toastProUnlocked]
  );

  const handleDeactivateLicense = useCallback(() => {
    const prev = license;
    setLicense(null);
    void deactivateLicenseKey(prev);
    showToast('info', t.toastLicenseRemoved);
  }, [license, showToast, t.toastLicenseRemoved]);

  const handleSaveCustomPreset = useCallback(
    (name: string, category: 'all' | 'image' | 'video') => {
      const created = validateCustomPreset({
        name,
        category,
        description:
          category === 'video'
            ? `${videoSettings.targetSizeMb} MB · ${videoSettings.maxHeight || t.autoOption}p`
            : `${imageSettings.format.split('/')[1].toUpperCase()} ${imageSettings.quality}%${imageSettings.stripMetadata ? t.presetsStripExifTag : ''}`,
        image: category === 'video' ? undefined : { ...imageSettings },
        video: category === 'image' ? undefined : { ...videoSettings },
      });
      setCustomPresets((prev) => {
        const next = [created, ...prev];
        saveCustomPresets(next);
        return next;
      });
      setActivePresetId(created.id);
      showToast('success', fmt(t.toastSavedPreset, { name: created.name }));
    },
    [imageSettings, showToast, t.autoOption, t.presetsStripExifTag, t.toastSavedPreset, videoSettings]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      setCustomPresets((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveCustomPresets(next);
        return next;
      });
      if (activePresetId === id) setActivePresetId(null);
    },
    [activePresetId]
  );

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const activeToolTitle = useMemo(() => {
    const titles: Record<ToolModule, string> = {
      media: t.navMedia,
      'all-tools': u.allToolsTitle,
      video: t.navVideo,
      pdf: t.navPdf,
      photo: t.navPhoto,
      design: t.navDesign,
      workspace: t.navWorkspace,
      audio: t.navAudio,
      math: t.navMath,
      forms: t.navForms,
      text: t.navText,
      code: t.navCode,
      utils: t.navUtils,
      studio3d: STUDIO3D_LOCALES[resolvedLocale].navTitle,
      'ai-studio': AI_HUB_LOCALES[resolvedLocale].navTitle,
    };
    return titles[activeTool] ?? 'DropPress';
  }, [activeTool, resolvedLocale, t, u.allToolsTitle]);

  const lazyFallback = (
    <div className="flex flex-1 items-center justify-center bg-transparent text-[#8B95A7]">
      <Loader2 className="h-5 w-5 animate-spin text-[#60A5FA]" aria-hidden="true" />
    </div>
  );

  return (
    <div className="dp-min-h-viewport lg:dp-h-viewport relative flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-transparent text-[#EEF0F4] lg:h-screen lg:w-screen lg:overflow-hidden">
      <div aria-hidden="true" className="dp-cursor-ambient" />
      <input
        id="droppress-file-input"
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*,application/pdf,.pdf,application/json,.json,text/*,.avif,.webp,.heic,.heif,.mov,.mp4,.m4v,.mkv,.webm,.csv,.md,.txt,.glb,.gltf,.obj,.stl"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = '';
        }}
        className="sr-only"
      />

      <Header
        activeToolTitle={activeToolTitle}
        vaultCount={vaultEntries.length}
        themeId={themeId}
        localePref={localePref}
        resolvedLocale={resolvedLocale}
        isMac={isMac}
        t={t}
        airplaneMode={airplaneMode}
        soundEnabled={soundEnabled}
        scratchpadOpen={scratchpadOpen}
        onToggleAirplaneMode={() => setAirplaneMode((v) => !v)}
        onToggleSound={handleToggleSound}
        onToggleScratchpad={() => setScratchpadOpen((v) => !v)}
        onSelectTheme={handleSelectTheme}
        onChangeLocale={handleChangeLocale}
        onResetToDropzone={() => {
          setMediaQuickMode(null);
          setActiveTool('media');
          if (items.length > 0) handleClearAll();
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenVault={() => setVaultOpen((v) => !v)}
      />

      {largeFileWarning && largeFileWarning.maxFile && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/35 bg-amber-500/12 px-4 py-2 text-[12px]"
          style={{ color: 'var(--text-primary)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
              {p.largeFileTitle}:
            </span>
            <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
              {largeFileWarning.count === 1
                ? fmt(p.largeFileBodySingle, {
                    name: largeFileWarning.maxFile.name,
                    size: formatBytes(largeFileWarning.maxFile.size),
                  })
                : fmt(p.largeFileBodyMulti, {
                    n: largeFileWarning.count,
                    name: largeFileWarning.maxFile.name,
                    size: formatBytes(largeFileWarning.maxFile.size),
                  })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLargeFileWarning(null)}
            aria-label={p.largeFileDismiss}
            className="dp-hover-row inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {resolvedShortLink && (
        <div
          role="region"
          aria-label={s.shortLinkResolved}
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[12px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <span className="font-semibold">{s.shortLinkResolved}</span>
            {resolvedShortLink.label && (
              <span className="rounded px-1.5 py-0.5 text-[11px] font-medium" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                {resolvedShortLink.label}
              </span>
            )}
            <span className="truncate font-mono-num" style={{ color: 'var(--text-secondary)' }}>
              {resolvedShortLink.url}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={resolvedShortLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="dp-accent-btn inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold"
            >
              {s.shortLinkOpenTarget}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => {
                void copyTextSafely(resolvedShortLink.url);
                showToast('success', s.shortLinkCopiedUrl);
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11.5px] font-medium"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              {t.copy}
            </button>
            <button
              type="button"
              onClick={() => {
                setResolvedShortLink(null);
                if (window.location.hash.startsWith('#r=')) {
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                }
              }}
              aria-label={s.shortLinkDismissAria}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:opacity-80"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-visible lg:flex-row lg:overflow-hidden">
        <Sidebar
          activeTool={activeTool}
          locale={resolvedLocale}
          t={t}
          onSelectTool={(tool) => {
            setMediaQuickMode(null);
            setActiveTool(tool);
          }}
        />

        <div key={activeTool} className="dp-view-enter flex min-h-0 flex-1 overflow-visible lg:overflow-hidden">
          {activeTool === 'media' &&
            (items.length === 0 ? (
              mediaQuickMode ? (
                <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 pb-20 sm:px-8 lg:pb-8">
                  <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
                    <ToolStepHeader
                      title={mediaQuickMode === 'bg' ? u.cardBgTitle : u.cardPhotosTitle}
                      subtitle={mediaQuickMode === 'bg' ? u.bgQuickHelper : u.cardPhotosDesc}
                      locale={resolvedLocale}
                      activeStep={1}
                      onTrySample={() => void handleTrySamplePhoto()}
                      onReset={() => setMediaQuickMode(null)}
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={handleOpenPicker}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenPicker();
                        }
                      }}
                      className="dp-dropzone-card flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center"
                    >
                      <p className="font-display text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {u.homeHeroTitle}
                      </p>
                      <p className="mt-1.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                        {mediaQuickMode === 'bg' ? u.cardBgDesc : u.cardPhotosDesc}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenPicker();
                          }}
                          className="dp-accent-btn inline-flex min-h-[44px] items-center rounded-xl px-5 text-[13.5px] font-semibold"
                        >
                          {u.homeDropAction}
                        </button>
                      </div>
                    </div>
                  </div>
                </main>
              ) : (
                <DropzoneEmpty
                  isDragActive={isDragActive}
                  isMac={isMac}
                  locale={resolvedLocale}
                  t={t}
                  loadingSample={loadingSample}
                  airplaneMode={airplaneMode}
                  retentionStats={retentionStats}
                  pinnedTools={pinnedTools}
                  latestVaultEntry={vaultEntries[0] ?? null}
                  onToggleAirplaneMode={() => setAirplaneMode((v) => !v)}
                  onTogglePinTool={handleTogglePinTool}
                  onSelectPinnedTool={(tool) => {
                    setMediaQuickMode(null);
                    setActiveTool(tool);
                  }}
                  onResumeVaultEntry={handleResumeVaultEntry}
                  onOpenPicker={handleOpenPicker}
                  onQuickStart={handleQuickStart}
                  onRunRecipe={handleRunRecipe}
                  onTrySamplePhoto={() => void handleTrySamplePhoto()}
                  onTrySampleVideo={() => void handleTrySampleVideo()}
                  onTrySamplePdf={() => void handleTrySamplePdf()}
                />
              )
            ) : (
              <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden pb-16 lg:flex-row lg:pb-0">
                <FileQueue
                  items={items}
                  isPro={isPro}
                  selectedId={selectedItem?.id ?? null}
                  locale={resolvedLocale}
                  t={t}
                  onSelect={(id) => {
                    setSelectedId(id);
                    const found = items.find((i) => i.id === id);
                    if (found?.kind === 'pdf') setActiveTab('pdf');
                    else if (found?.kind === 'video') setActiveTab('video');
                    else if (found?.kind === 'image' || found?.kind === 'gif') setActiveTab('image');
                  }}
                  onRemove={handleRemoveItem}
                  onMove={handleMoveItem}
                  onAddMore={handleOpenPicker}
                  onClearAll={handleClearAll}
                  onDownloadItem={handleDownloadItem}
                  onCompareItem={(item) => setCompareItem(item)}
                  onRequestProForReorder={() => setProModalOpen(true)}
                  onOpenStudio={(tool) => setActiveTool(tool)}
                  onSendTo={handleSendToTool}
                  onNotify={showToast}
                  batchProgress={batchProgress}
                  onExportZip={handleExportZip}
                />
                <InspectorPanel
                  activeTab={activeTab}
                  onChangeTab={setActiveTab}
                  items={items}
                  selectedItem={selectedItem}
                  presets={allPresets}
                  activePresetId={activePresetId}
                  isPro={isPro}
                  isProcessing={isProcessing}
                  isMac={isMac}
                  locale={resolvedLocale}
                  t={t}
                  imageSettings={imageSettings}
                  pdfSettings={pdfSettings}
                  videoSettings={videoSettings}
                  onImageSettingsChange={handleImageSettingsChange}
                  onPdfSettingsChange={handlePdfSettingsChange}
                  onVideoSettingsChange={handleVideoSettingsChange}
                  onSelectPreset={handleSelectPreset}
                  onProcessAll={handleProcessAll}
                  onCancelProcessing={handleCancelProcessing}
                  onClearAll={handleClearAll}
                  onDownloadItem={handleDownloadItem}
                  onExportZip={handleExportZip}
                  onExtractPoster={handleExtractPoster}
                  onEraseSolidBg={handleEraseSolidBg}
                  onRemoveAiBg={handleRemoveAiBg}
                  onOpenCutoutStudio={(item) => setCutoutStudioItem(item)}
                  bgAiProgress={bgAiProgress}
                  onOpenSavePreset={() => setPresetsModalOpen(true)}
                  onOpenProModal={() => setProModalOpen(true)}
                  onSendTo={handleSendToTool}
                  onNotify={showToast}
                />
              </main>
            ))}

          {activeTool === 'all-tools' && (
            <AllToolsView
              locale={resolvedLocale}
              t={t}
              pinnedTools={pinnedTools}
              onTogglePinTool={handleTogglePinTool}
              onSelectTool={(tool) => {
                setMediaQuickMode(null);
                setActiveTool(tool);
              }}
            />
          )}

          {activeTool === 'photo' && (
            <ErrorBoundary
              key={`photo-${toolResetKey}`}
              variant="tool"
              title="Photo Studio Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <PhotoStudioView
                  locale={resolvedLocale}
                  initialFile={photoSeed}
                  onNotify={showToast}
                  onSaveToVault={handleSaveToVault}
                  onSendTo={handleSendToTool}
                  onOpenTextWithOcr={(ocrContent) => {
                    const txtFile = new File([ocrContent], 'ocr-extracted.txt', {
                      type: 'text/plain',
                    });
                    setTextSeed({ file: txtFile, token: Date.now() });
                    setActiveTool('text');
                  }}
                  onRecordSavings={recordLocalProcessing}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'video' && (
            <ErrorBoundary
              key={`video-${toolResetKey}`}
              variant="tool"
              title="Video Studio Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <VideoShrinkerView
                  locale={resolvedLocale}
                  initialFile={videoSeed}
                  isPro={isPro}
                  t={t}
                  onOpenProModal={() => setProModalOpen(true)}
                  onNotify={showToast}
                  onOpenPhotoBundle={() => setActiveTool('photo')}
                  onSaveToVault={handleSaveToVault}
                  onSendTo={handleSendToTool}
                  onRecordSavings={recordLocalProcessing}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'design' && (
            <ErrorBoundary
              key={`design-${toolResetKey}`}
              variant="tool"
              title="Design Studio Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <DesignStudioView
                  locale={resolvedLocale}
                  initialFile={designSeed}
                  onNotify={showToast}
                  onSaveToVault={handleSaveToVault}
                  onSendTo={handleSendToTool}
                  onRecordSavings={recordLocalProcessing}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'studio3d' && (
            <ErrorBoundary
              key={`3d-${toolResetKey}`}
              variant="tool"
              title="3D Studio Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <Studio3DView
                  locale={resolvedLocale}
                  initialFile={studio3dSeed}
                  onNotify={showToast}
                  onSaveToVault={handleSaveToVault}
                  onSendTo={handleSendToTool}
                  onRecordSavings={recordLocalProcessing}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'ai-studio' && (
            <ErrorBoundary
              key={`ai-${toolResetKey}`}
              variant="tool"
              title={AI_HUB_LOCALES[resolvedLocale].navTitle}
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <AiStudioView
                  locale={resolvedLocale}
                  activeToolContext={activeToolTitle}
                  onNavigateTool={setActiveTool}
                  onSendTranscriptToText={(txt) => {
                    const file = new File([txt], 'transcript.txt', { type: 'text/plain' });
                    setTextSeed({ file, token: Date.now() });
                    setActiveTool('text');
                  }}
                  onSaveToVault={handleSaveToVault}
                  onNotify={showToast}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'workspace' && (
            <Suspense fallback={lazyFallback}>
              <WorkspaceView locale={resolvedLocale} onNotify={showToast} />
            </Suspense>
          )}

          {activeTool === 'audio' && (
            <ErrorBoundary
              key={`audio-${toolResetKey}`}
              variant="tool"
              title="Audio Studio Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <AudioStudioView
                  locale={resolvedLocale}
                  initialFile={audioSeed}
                  onNotify={showToast}
                  onSaveToVault={handleSaveToVault}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'pdf' && (
            <ErrorBoundary
              key={`pdf-${toolResetKey}`}
              variant="tool"
              title="PDF Toolkit Recovery"
              onReset={() => setToolResetKey((k) => k + 1)}
            >
              <Suspense fallback={lazyFallback}>
                <PdfToolkitView
                  locale={resolvedLocale}
                  initialFile={pdfSeed}
                  initialMergeFiles={pdfMergeSeed}
                  isPro={isPro}
                  t={t}
                  onOpenProModal={() => setProModalOpen(true)}
                  onNotify={showToast}
                  onSaveToVault={handleSaveToVault}
                  onSendTo={handleSendToTool}
                  onRecordSavings={recordLocalProcessing}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTool === 'text' && (
            <Suspense fallback={lazyFallback}>
              <TextEnhancerView
                locale={resolvedLocale}
                initialFile={textSeed}
                isPro={isPro}
                t={t}
                onOpenProModal={() => setProModalOpen(true)}
                onNotify={showToast}
                onSaveToVault={handleSaveToVault}
              />
            </Suspense>
          )}

          {activeTool === 'math' && (
            <Suspense fallback={lazyFallback}>
              <MathDataView locale={resolvedLocale} onNotify={showToast} />
            </Suspense>
          )}

          {activeTool === 'forms' && (
            <Suspense fallback={lazyFallback}>
              <FormBuilderView locale={resolvedLocale} onNotify={showToast} />
            </Suspense>
          )}

          {activeTool === 'code' && (
            <Suspense fallback={lazyFallback}>
              <CodeStudioView
                locale={resolvedLocale}
                isPro={isPro}
                initialSnippet={codeSample}
                t={t}
                onOpenProModal={() => setProModalOpen(true)}
                onNotify={showToast}
                onSaveToVault={handleSaveToVault}
              />
            </Suspense>
          )}

          {activeTool === 'utils' && (
            <Suspense fallback={lazyFallback}>
              <QuickUtilsView
                locale={resolvedLocale}
                isPro={isPro}
                t={t}
                onOpenProModal={() => setProModalOpen(true)}
                onNotify={showToast}
              />
            </Suspense>
          )}
        </div>
      </div>

      {/* Global drag-over overlay */}
      {isDragActive && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#0B0D10]/80 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-[#3B82F6] bg-[#12151A] px-10 py-8 text-center">
            <p className="font-display text-[20px] font-semibold text-[#EEF0F4]">
              {t.heroTitleActive}
            </p>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{t.privacyLine}</p>
          </div>
        </div>
      )}

      <FooterBar
        locale={resolvedLocale}
        t={t}
        airplaneMode={airplaneMode}
        retentionStats={retentionStats}
        onToggleAirplaneMode={() => setAirplaneMode((v) => !v)}
        onOpenPresets={() => setPresetsModalOpen(true)}
        onOpenProModal={() => setProModalOpen(true)}
        onOpenPrivacy={handleOpenPrivacy}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onNotify={showToast}
      />

      <VaultDrawer
        isOpen={vaultOpen}
        entries={vaultEntries}
        locale={resolvedLocale}
        onClose={() => setVaultOpen(false)}
        onRename={handleRenameVaultEntry}
        onBatchRename={handleBatchRenameVault}
        onSendTo={handleSendToTool}
        onDelete={handleDeleteVaultEntry}
        onClearAll={handleClearVault}
        onNotify={showToast}
      />

      <PrivacyModal
        isOpen={privacyOpen}
        locale={resolvedLocale}
        vaultCount={vaultEntries.length}
        onClose={handleClosePrivacy}
        onClearAllLocalData={handleClearAllLocalData}
      />

      <ProModal
        isOpen={proModalOpen}
        license={license}
        locale={resolvedLocale}
        t={t}
        onClose={() => setProModalOpen(false)}
        onOpenPrivacy={() => {
          setProModalOpen(false);
          handleOpenPrivacy();
        }}
        onOpenPromoStudio={() => {
          setProModalOpen(false);
          setPromoModalOpen(true);
        }}
        onActivate={handleActivateLicense}
        onDeactivate={handleDeactivateLicense}
        onNotify={showToast}
      />

      {promoModalOpen && (
        <Suspense fallback={null}>
          <PromoVideoModal
            isOpen={promoModalOpen}
            onClose={() => setPromoModalOpen(false)}
            onNotify={showToast}
          />
        </Suspense>
      )}

      <CompareModal
        item={compareItem}
        t={t}
        onClose={() => setCompareItem(null)}
        onDownload={handleDownloadItem}
      />

      <BgRemovalStudioModal
        file={cutoutStudioItem?.file ?? null}
        locale={resolvedLocale}
        onClose={() => setCutoutStudioItem(null)}
        onApplyOutput={(output) => {
          const target = cutoutStudioItem;
          if (!target) return;
          setItems((prev) =>
            prev.map((row) => {
              if (row.id !== target.id) return row;
              if (row.output?.url) URL.revokeObjectURL(row.output.url);
              return { ...row, status: 'done', progress: 100, output, error: undefined };
            })
          );
          void handleSaveToVault({
            file: output.blob,
            name: output.filename,
            role: 'enhanced',
            toolUsed: u.cardBgTitle,
            originalSize: target.file.size,
            pairedId: itemVaultIdRef.current.get(target.id),
          });
          showToast('success', `${output.filename} (${formatBytes(output.size)})`);
        }}
        onSendTo={handleSendToTool}
        onRecordSavings={recordLocalProcessing}
        onNotify={showToast}
      />

      <PresetsModal
        isOpen={presetsModalOpen}
        isPro={isPro}
        presets={allPresets}
        customPresets={customPresets}
        currentImageSettings={imageSettings}
        currentVideoSettings={videoSettings}
        t={t}
        onClose={() => setPresetsModalOpen(false)}
        onApplyPreset={handleSelectPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        onDeleteCustomPreset={handleDeleteCustomPreset}
        onOpenProModal={() => setProModalOpen(true)}
      />

      <ShortcutsModal
        isOpen={shortcutsModalOpen}
        isMac={isMac}
        locale={resolvedLocale}
        t={t}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <HowItWorksModal
        isOpen={tourOpen}
        initialStep={tourStep}
        isMac={isMac}
        locale={resolvedLocale}
        onClose={() => setTourOpen(false)}
        onTrySamplePhoto={() => void handleTrySamplePhoto()}
        onTrySamplePdf={() => void handleTrySamplePdf()}
        onTryBrokenJson={handleTryBrokenJson}
      />

      <CommandPalette
        isOpen={commandOpen}
        isMac={isMac}
        isPro={isPro}
        themeId={themeId}
        locale={resolvedLocale}
        presets={allPresets}
        t={t}
        airplaneMode={airplaneMode}
        soundEnabled={soundEnabled}
        onToggleScratchpad={() => setScratchpadOpen((v) => !v)}
        onToggleAirplaneMode={() => setAirplaneMode((v) => !v)}
        onToggleSound={handleToggleSound}
        onClose={() => setCommandOpen(false)}
        onSelectTheme={handleSelectTheme}
        onSelectTool={setActiveTool}
        onSelectPreset={handleSelectPreset}
        onOpenPicker={handleOpenPicker}
        onOpenTour={() => handleOpenTour(0)}
        onToggleStripExif={() => {
          if (!isPro) {
            setProModalOpen(true);
            return;
          }
          setImageSettings((prev) => ({ ...prev, stripMetadata: !prev.stripMetadata }));
          setActiveTool('media');
        }}
        onOpenPresets={() => setPresetsModalOpen(true)}
        onOpenPrivacy={handleOpenPrivacy}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onOpenProModal={() => setProModalOpen(true)}
      />

      <FloatingScratchpad
        isOpen={scratchpadOpen}
        locale={resolvedLocale}
        onClose={() => setScratchpadOpen(false)}
      />

      <FloatingAiCopilot
        isOpen={copilotOpen}
        hideToggle={activeTool === 'ai-studio'}
        locale={resolvedLocale}
        activeToolTitle={activeToolTitle}
        onToggle={() => setCopilotOpen((v) => !v)}
        onNavigateTool={setActiveTool}
        onNotify={showToast}
      />

      <OnboardingSpotlight
        isOpen={spotlightOpen}
        locale={resolvedLocale}
        onDismiss={handleDismissSpotlight}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#171B22] px-4 py-2.5 text-[13px] text-[#EEF0F4] shadow-xl sm:left-5 sm:translate-x-0 lg:bottom-14"
        >
          {toast.tone === 'success' && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
          )}
          {toast.tone === 'info' && (
            <Info className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
          )}
          {toast.tone === 'error' && (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />
          )}
          <span className="truncate">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t.dismissMessage}
            className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded text-[#7D8798] hover:text-[#EEF0F4]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      {swUpdateReg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 z-50 flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[12.5px] shadow-2xl backdrop-blur-xl lg:bottom-12"
          style={{
            borderColor: 'var(--accent-border)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <RefreshCw className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          <span className="font-medium">{p.updateAvailable}</span>
          <button
            type="button"
            onClick={() => activateWaitingServiceWorker(swUpdateReg)}
            className="dp-accent-btn inline-flex h-7 items-center rounded-lg px-3 text-[12px] font-semibold"
          >
            {p.updateRefresh}
          </button>
          <button
            type="button"
            onClick={() => setSwUpdateReg(null)}
            aria-label={t.dismissMessage}
            className="dp-hover-row inline-flex h-6 w-6 items-center justify-center rounded"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
