import { AlertCircle, CheckCircle2, Copy, ExternalLink, Info, Link2, Loader2, X } from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CommandPalette } from './components/CommandPalette';
import { CompareModal } from './components/CompareModal';
import { DropzoneEmpty } from './components/DropzoneEmpty';
import { FileQueue } from './components/FileQueue';
import { FooterBar } from './components/FooterBar';
import { Header } from './components/Header';
import { HowItWorksModal, type TourStep } from './components/HowItWorksModal';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { PresetsModal } from './components/PresetsModal';
import { ProModal } from './components/ProModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar, type ToolModule } from './components/Sidebar';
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
import { mergePdfFiles, optimizeSinglePdf, probePdfPageCount } from './lib/pdfProcessor';
import {
  DEFAULT_PRESETS,
  loadCustomPresets,
  saveCustomPresets,
  validateCustomPreset,
} from './lib/presets';
import {
  BROKEN_JSON_SAMPLE,
  createSamplePdfFile,
  createSamplePhotoFile,
} from './lib/sampleFiles';
import { STUDIO_TRANSLATIONS } from './lib/studioI18n';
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
  const [activeTool, setActiveTool] = useState<ToolModule>('media');
  const [localePref, setLocalePref] = useState<LocalePreference>(() => loadLocalePreference());
  const resolvedLocale = useMemo(() => resolveLocale(localePref), [localePref]);
  const t = TRANSLATIONS[resolvedLocale];
  const s = STUDIO_TRANSLATIONS[resolvedLocale];

  const [items, setItems] = useState<DropItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>('image');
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
  const [license, setLicense] = useState<VerifiedLicense | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [presetsModalOpen, setPresetsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [compareItem, setCompareItem] = useState<DropItem | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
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

  // Decode self-contained #r=<token> short links locally and record click count
  useEffect(() => {
    const checkHash = () => {
      const hash = window.location.hash;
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

      // Jump straight to Media Studio when dropping files anywhere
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
    [showToast, t.toastUnsupported, t.toastUnsupportedFlagged]
  );

  const handleOpenPicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleOpenTour = useCallback((step: TourStep = 0) => {
    setTourStep(step);
    setTourOpen(true);
  }, []);

  const handleTrySamplePhoto = useCallback(async () => {
    try {
      const sample = await createSamplePhotoFile();
      addFiles([sample]);
      showToast('success', s.toastSamplePhotoOk);
    } catch {
      showToast('error', s.toastSamplePhotoErr);
    }
  }, [addFiles, s.toastSamplePhotoErr, s.toastSamplePhotoOk, showToast]);

  const handleTrySamplePdf = useCallback(async () => {
    try {
      const sample = await createSamplePdfFile();
      addFiles([sample]);
      showToast('success', s.toastSamplePdfOk);
    } catch {
      showToast('error', s.toastSamplePdfErr);
    }
  }, [addFiles, s.toastSamplePdfErr, s.toastSamplePdfOk, showToast]);

  const handleTryBrokenJson = useCallback(() => {
    setCodeSample({ code: BROKEN_JSON_SAMPLE, token: Date.now() });
    setActiveTool('code');
    showToast('info', s.toastSampleJsonInfo);
  }, [s.toastSampleJsonInfo, showToast]);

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
        showToast('success', t.toastSolidBgErased);
      } catch (err) {
        const msg = err instanceof Error ? err.message : t.toastBgEraseFailed;
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'error', progress: 0, error: msg } : row))
        );
        showToast('error', msg);
      }
    },
    [showToast, t.toastBgEraseFailed, t.toastSolidBgErased]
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
    [isPro, showToast, t.toastAiFailed, t.toastAiInit, t.toastAiSaved, t.toastAiUnavailable]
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
      for (const item of targets) {
        if (controller.signal.aborted) break;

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
              onProgress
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
            continue;
          }

          setItems((prev) =>
            prev.map((row) => {
              if (row.id !== item.id) return row;
              if (row.output?.url) URL.revokeObjectURL(row.output.url);
              return { ...row, status: 'done', progress: 100, output: result, error: undefined };
            })
          );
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
      }

      if (successCount > 0 && !controller.signal.aborted) {
        showToast('success', fmt(t.toastFinishedFiles, { n: successCount }));
      }
    } finally {
      setIsProcessing(false);
      abortRef.current = null;
    }
  }, [activeTab, imageSettings, isPro, isProcessing, pdfSettings, showToast, t, videoSettings]);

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

      if (e.key === 'Escape') {
        setCommandOpen(false);
        setTourOpen(false);
        setProModalOpen(false);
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

      if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenPicker();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setProModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, commandOpen, handleOpenPicker, handleProcessAll, presetsModalOpen, proModalOpen, shortcutsModalOpen]);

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

  const lazyFallback = (
    <div className="flex flex-1 items-center justify-center bg-transparent text-[#8B95A7]">
      <Loader2 className="h-5 w-5 animate-spin text-[#60A5FA]" aria-hidden="true" />
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-[#EEF0F4]">
      <input
        id="droppress-file-input"
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,application/pdf,.avif,.webp,.heic,.mov,.mkv,.webm"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = '';
        }}
        className="sr-only"
      />

      <Header
        license={license}
        themeId={themeId}
        localePref={localePref}
        resolvedLocale={resolvedLocale}
        isMac={isMac}
        t={t}
        onSelectTheme={handleSelectTheme}
        onChangeLocale={handleChangeLocale}
        onResetToDropzone={() => {
          setActiveTool('media');
          if (items.length > 0) handleClearAll();
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenTour={() => handleOpenTour(0)}
        onOpenPresets={() => setPresetsModalOpen(true)}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onOpenProModal={() => setProModalOpen(true)}
      />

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
                void navigator.clipboard.writeText(resolvedShortLink.url);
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

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Sidebar activeTool={activeTool} t={t} onSelectTool={setActiveTool} />

        {activeTool === 'media' &&
          (items.length === 0 ? (
            <DropzoneEmpty
              presets={allPresets}
              activePresetId={activePresetId}
              isPro={isPro}
              isDragActive={isDragActive}
              isMac={isMac}
              locale={resolvedLocale}
              t={t}
              onSelectPreset={handleSelectPreset}
              onOpenPicker={handleOpenPicker}
              onOpenPdfTool={() => setActiveTool('pdf')}
              onOpenProModal={() => setProModalOpen(true)}
              onOpenTour={handleOpenTour}
              onTrySamplePhoto={() => void handleTrySamplePhoto()}
              onTrySamplePdf={() => void handleTrySamplePdf()}
              onTryBrokenJson={handleTryBrokenJson}
            />
          ) : (
            <main className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
              <FileQueue
                items={items}
                isPro={isPro}
                selectedId={selectedItem?.id ?? null}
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
                onExportZip={handleExportZip}
                onExtractPoster={handleExtractPoster}
                onEraseSolidBg={handleEraseSolidBg}
                onRemoveAiBg={handleRemoveAiBg}
                bgAiProgress={bgAiProgress}
                onOpenSavePreset={() => setPresetsModalOpen(true)}
                onOpenProModal={() => setProModalOpen(true)}
              />
            </main>
          ))}

        {activeTool === 'photo' && (
          <Suspense fallback={lazyFallback}>
            <PhotoStudioView locale={resolvedLocale} onNotify={showToast} />
          </Suspense>
        )}

        {activeTool === 'video' && (
          <Suspense fallback={lazyFallback}>
            <VideoShrinkerView
              locale={resolvedLocale}
              isPro={isPro}
              t={t}
              onOpenProModal={() => setProModalOpen(true)}
              onNotify={showToast}
              onOpenPhotoBundle={() => setActiveTool('photo')}
            />
          </Suspense>
        )}

        {activeTool === 'design' && (
          <Suspense fallback={lazyFallback}>
            <DesignStudioView locale={resolvedLocale} onNotify={showToast} />
          </Suspense>
        )}

        {activeTool === 'workspace' && (
          <Suspense fallback={lazyFallback}>
            <WorkspaceView locale={resolvedLocale} onNotify={showToast} />
          </Suspense>
        )}

        {activeTool === 'audio' && (
          <Suspense fallback={lazyFallback}>
            <AudioStudioView locale={resolvedLocale} onNotify={showToast} />
          </Suspense>
        )}

        {activeTool === 'pdf' && (
          <Suspense fallback={lazyFallback}>
            <PdfToolkitView
              isPro={isPro}
              t={t}
              onOpenProModal={() => setProModalOpen(true)}
              onNotify={showToast}
            />
          </Suspense>
        )}

        {activeTool === 'text' && (
          <Suspense fallback={lazyFallback}>
            <TextEnhancerView
              locale={resolvedLocale}
              isPro={isPro}
              t={t}
              onOpenProModal={() => setProModalOpen(true)}
              onNotify={showToast}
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
              isPro={isPro}
              initialSnippet={codeSample}
              t={t}
              onOpenProModal={() => setProModalOpen(true)}
              onNotify={showToast}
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

      {/* Global drag-over overlay */}
      {isDragActive && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#0B0D10]/80 backdrop-blur-xs">
          <div className="rounded-2xl border-2 border-dashed border-[#3B82F6] bg-[#12151A] px-10 py-8 text-center">
            <p className="font-display text-[20px] font-semibold text-[#EEF0F4]">
              {t.heroTitleActive}
            </p>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{t.privacyLine}</p>
          </div>
        </div>
      )}

      <FooterBar
        t={t}
        onOpenProModal={() => setProModalOpen(true)}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
      />

      <ProModal
        isOpen={proModalOpen}
        license={license}
        t={t}
        onClose={() => setProModalOpen(false)}
        onActivate={handleActivateLicense}
        onDeactivate={handleDeactivateLicense}
      />

      <CompareModal
        item={compareItem}
        t={t}
        onClose={() => setCompareItem(null)}
        onDownload={handleDownloadItem}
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
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onOpenProModal={() => setProModalOpen(true)}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-14 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#171B22] px-4 py-2.5 text-[13px] text-[#EEF0F4] shadow-xl sm:left-5 sm:translate-x-0"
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
    </div>
  );
}
