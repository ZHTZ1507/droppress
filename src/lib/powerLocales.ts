import type { SupportedLocale } from './i18n';

export interface PowerLocaleCopy {
  trustLocal: string;
  trustOffline: string;
  testAirplane: string;
  airplaneActive: string;
  soundOn: string;
  soundOff: string;
  scratchpadBtn: string;
  scratchpadTitle: string;
  scratchpadSubtitle: string;
  scratchpadPlaceholder: string;
  liveResults: string;
  noMathYet: string;
  copyAnswer: string;
  clearNotes: string;
  savedStats: (mbText: string, filesCount: number) => string;
  pinnedTools: string;
  pinTool: string;
  unpinTool: string;
  resumeLastFile: string;
  openInStudio: string;
  continueEditingIn: string;
  ocrButton: string;
  ocrRunning: string;
  ocrResultLabel: string;
  ocrCopyText: string;
  ocrSendToText: string;
  ocrEmpty: string;
  eyedropperBtn: string;
  eyedropperFallbackHint: string;
  dominantPalette: string;
  copiedHex: string;
  batchRenameBtn: string;
  batchRenameTitle: string;
  patternLabel: string;
  prefixLabel: string;
  suffixLabel: string;
  slugifyLabel: string;
  appendDateLabel: string;
  previewLabel: string;
  applyRename: string;
  spotlightSteps: [
    { title: string; body: string },
    { title: string; body: string },
    { title: string; body: string }
  ];
  spotlightSkip: string;
  spotlightBack: string;
  spotlightNext: string;
  spotlightDone: string;
}

const EN: PowerLocaleCopy = {
  trustLocal: '0 Bytes Uploaded · Local Sandbox Active',
  trustOffline: 'Offline Mode Ready · Works Without Wi-Fi',
  testAirplane: 'Test Airplane Mode',
  airplaneActive: 'Airplane Mode On',
  soundOn: 'Sound On',
  soundOff: 'Sound Off',
  scratchpadBtn: 'Scratchpad (Alt+N)',
  scratchpadTitle: 'Scratchpad & Instant Math',
  scratchpadSubtitle: 'Auto-saved locally · Type expressions like 1920 * 0.75',
  scratchpadPlaceholder: 'Notes or quick math...\nCanvas width: 1920 * 0.75\nAspect ratio: 16 / 9',
  liveResults: 'Live Answers',
  noMathYet: 'Type an expression like 1920 * 0.75 to calculate instantly.',
  copyAnswer: 'Copy',
  clearNotes: 'Clear',
  savedStats: (mbText, filesCount) =>
    `Saved ${mbText} across ${filesCount} ${filesCount === 1 ? 'file' : 'files'} locally`,
  pinnedTools: 'Pinned Tools',
  pinTool: 'Pin to home bar',
  unpinTool: 'Unpin tool',
  resumeLastFile: 'Resume Last File',
  openInStudio: 'Resume',
  continueEditingIn: 'Continue Editing In',
  ocrButton: 'Copy Text from Image (OCR)',
  ocrRunning: 'Reading text locally...',
  ocrResultLabel: 'Extracted Text (Local OCR)',
  ocrCopyText: 'Copy Text',
  ocrSendToText: 'Open in Text Polisher',
  ocrEmpty: 'No readable text detected in this image.',
  eyedropperBtn: 'Eyedropper',
  eyedropperFallbackHint: 'Click anywhere on the image to pick a color',
  dominantPalette: 'Palette',
  copiedHex: 'Copied',
  batchRenameBtn: 'Batch Rename',
  batchRenameTitle: 'Batch Rename & Pattern',
  patternLabel: 'Pattern',
  prefixLabel: 'Prefix',
  suffixLabel: 'Suffix',
  slugifyLabel: 'Slugify',
  appendDateLabel: 'Append date',
  previewLabel: 'Preview',
  applyRename: 'Apply to Filtered',
  spotlightSteps: [
    {
      title: '1. Drop or Ctrl+V any file',
      body: 'Drop images, videos, audio, PDFs, or 3D models. Everything runs inside your browser with zero uploads.',
    },
    {
      title: '2. Press Ctrl+K for instant tools',
      body: 'Jump between AI Cutout, Photo Studio, 3D Studio, Video Shrinker, PDF Toolkit, or Alt+N Scratchpad anytime.',
    },
    {
      title: '3. Everything saves in My Vault offline',
      body: 'Your processed exports stay encrypted on this device so you can resume, batch-rename, or chain tools anytime.',
    },
  ],
  spotlightSkip: 'Skip',
  spotlightBack: 'Back',
  spotlightNext: 'Next',
  spotlightDone: 'Got it',
};

const TL: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 Bytes Nai-upload · Aktibo ang Lokal na Sandbox',
  trustOffline: 'Handa sa Offline · Gumagana Kahit Walang Wi-Fi',
  testAirplane: 'Subukan ang Airplane Mode',
  airplaneActive: 'Naka-on ang Airplane Mode',
  soundOn: 'Tunog On',
  soundOff: 'Tunog Off',
  scratchpadBtn: 'Scratchpad (Alt+N)',
  scratchpadTitle: 'Scratchpad at Mabilisang Math',
  scratchpadSubtitle: 'Lokal na naka-save · Mag-type ng 1920 * 0.75',
  liveResults: 'Mga Sagot',
  noMathYet: 'Mag-type ng expression tulad ng 1920 * 0.75.',
  copyAnswer: 'Kopyahin',
  clearNotes: 'Burahin',
  savedStats: (mbText, filesCount) => `Nakatipid ng ${mbText} sa ${filesCount} file nang lokal`,
  pinnedTools: 'Mga Naka-pin na Tool',
  resumeLastFile: 'Ipagpatuloy ang Huling File',
  continueEditingIn: 'Ipagpatuloy sa',
  ocrButton: 'Kopyahin ang Teksto sa Larawan (OCR)',
  ocrSendToText: 'Buksan sa Text Polisher',
  batchRenameBtn: 'Batch Rename',
  batchRenameTitle: 'Batch Rename at Pattern',
  applyRename: 'Ilapat sa Filtered',
  spotlightSkip: 'Laktawan',
  spotlightBack: 'Bumalik',
  spotlightNext: 'Susunod',
  spotlightDone: 'Nakuha ko',
};

const ZH: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 字节上传 · 本地沙盒运行中',
  trustOffline: '离线就绪 · 无需 Wi-Fi 即可使用',
  testAirplane: '测试飞行模式',
  airplaneActive: '飞行模式已开启',
  soundOn: '音效开',
  soundOff: '音效关',
  scratchpadBtn: '便签计算 (Alt+N)',
  scratchpadTitle: '随手便签与即时计算',
  scratchpadSubtitle: '本地自动保存 · 输入如 1920 * 0.75 立即出结果',
  liveResults: '实时计算结果',
  noMathYet: '输入类似 1920 * 0.75 的表达式即可实时计算。',
  copyAnswer: '复制',
  clearNotes: '清空',
  savedStats: (mbText, filesCount) => `已在本地为 ${filesCount} 个文件节省 ${mbText}`,
  pinnedTools: '置顶工具',
  resumeLastFile: '继续编辑最近文件',
  continueEditingIn: '继续发送至',
  ocrButton: '识别图片文字 (OCR)',
  ocrRunning: '正在本地识别文字...',
  ocrResultLabel: '识别结果 (本地 OCR)',
  ocrCopyText: '复制文字',
  ocrSendToText: '发送至文本润色',
  eyedropperBtn: '取色器',
  dominantPalette: '主色调',
  copiedHex: '已复制',
  batchRenameBtn: '批量重命名',
  batchRenameTitle: '批量重命名与模板',
  applyRename: '应用到当前筛选',
  spotlightSteps: [
    {
      title: '1. 拖放或 Ctrl+V 粘贴任意文件',
      body: '支持图片、视频、音频、PDF 与 3D 模型。全程 100% 浏览器本地处理，零上传。',
    },
    {
      title: '2. 按 Ctrl+K 快速切换工具',
      body: '随时直达 AI 抠图、修图工作室、3D 工作室、视频压缩、PDF 工具或 Alt+N 便签。',
    },
    {
      title: '3. 结果离线保存在「我的保险库」',
      body: '所有导出文件都安全保存在当前设备，随时继续编辑、批量重命名或串联工具。',
    },
  ],
  spotlightSkip: '跳过',
  spotlightBack: '上一步',
  spotlightNext: '下一步',
  spotlightDone: '开始使用',
};

const ES: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 Bytes Subidos · Sandbox Local Activo',
  trustOffline: 'Modo Sin Conexión · Funciona Sin Wi-Fi',
  testAirplane: 'Probar Modo Avión',
  airplaneActive: 'Modo Avión Activo',
  soundOn: 'Sonido On',
  soundOff: 'Sonido Off',
  scratchpadBtn: 'Bloc (Alt+N)',
  scratchpadTitle: 'Bloc de Notas y Cálculo Rápido',
  scratchpadSubtitle: 'Guardado local automático · Ej: 1920 * 0.75',
  liveResults: 'Resultados',
  copyAnswer: 'Copiar',
  clearNotes: 'Limpiar',
  savedStats: (mbText, filesCount) => `Ahorrado ${mbText} en ${filesCount} archivos localmente`,
  pinnedTools: 'Herramientas Fijadas',
  resumeLastFile: 'Reanudar Último Archivo',
  continueEditingIn: 'Seguir Editando en',
  ocrButton: 'Copiar Texto de Imagen (OCR)',
  ocrSendToText: 'Abrir en Pulidor de Texto',
  eyedropperBtn: 'Cuentagotas',
  dominantPalette: 'Paleta',
  batchRenameBtn: 'Renombrado Lote',
  batchRenameTitle: 'Renombrado por Patrón',
  applyRename: 'Aplicar a Filtrados',
  spotlightSkip: 'Saltar',
  spotlightBack: 'Atrás',
  spotlightNext: 'Siguiente',
  spotlightDone: 'Entendido',
};

const JA: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 バイト送信 · ローカルサンドボックス稼働中',
  trustOffline: 'オフライン対応 · Wi-Fi なしで動作',
  testAirplane: '機内モードを試す',
  airplaneActive: '機内モード ON',
  soundOn: '効果音 ON',
  soundOff: '効果音 OFF',
  scratchpadBtn: 'メモ電卓 (Alt+N)',
  scratchpadTitle: 'メモ帳 & クイック計算',
  scratchpadSubtitle: 'ローカル自動保存 · 例: 1920 * 0.75',
  liveResults: '計算結果',
  copyAnswer: 'コピー',
  clearNotes: 'クリア',
  savedStats: (mbText, filesCount) => `ローカルで ${filesCount} 件・${mbText} を節約`,
  pinnedTools: 'ピン留めツール',
  resumeLastFile: '前回のファイルを再開',
  continueEditingIn: '別のツールで続ける',
  ocrButton: '画像から文字抽出 (OCR)',
  ocrSendToText: 'テキスト整形へ送る',
  eyedropperBtn: 'スポイト',
  dominantPalette: 'パレット',
  batchRenameBtn: '一括リネーム',
  batchRenameTitle: '一括リネーム規則',
  applyRename: '絞り込み結果に適用',
  spotlightSkip: 'スキップ',
  spotlightBack: '戻る',
  spotlightNext: '次へ',
  spotlightDone: '完了',
};

const KO: PowerLocaleCopy = {
  ...EN,
  trustLocal: '업로드 0바이트 · 로컬 샌드박스 활성',
  trustOffline: '오프라인 준비 · Wi-Fi 없이 작동',
  testAirplane: '비행기 모드 테스트',
  airplaneActive: '비행기 모드 켜짐',
  soundOn: '소리 켜기',
  soundOff: '소리 끄기',
  scratchpadBtn: '메모장 (Alt+N)',
  scratchpadTitle: '메모장 & 빠른 계산',
  scratchpadSubtitle: '로컬 자동 저장 · 예: 1920 * 0.75',
  liveResults: '실시간 결과',
  copyAnswer: '복사',
  clearNotes: '지우기',
  savedStats: (mbText, filesCount) => `로컬에서 ${filesCount}개 파일 · ${mbText} 절약`,
  pinnedTools: '고정된 도구',
  resumeLastFile: '마지막 파일 이어하기',
  continueEditingIn: '다른 도구로 이어하기',
  ocrButton: '이미지 텍스트 추출 (OCR)',
  ocrSendToText: '텍스트 다듬기로 보내기',
  eyedropperBtn: '스포이드',
  dominantPalette: '팔레트',
  batchRenameBtn: '일괄 이름 변경',
  batchRenameTitle: '일괄 이름 변경 패턴',
  applyRename: '필터 항목에 적용',
  spotlightSkip: '건너뛰기',
  spotlightBack: '이전',
  spotlightNext: '다음',
  spotlightDone: '확인',
};

const FR: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 Octet Envoyé · Sandbox Local Actif',
  trustOffline: 'Mode Hors Ligne · Fonctionne Sans Wi-Fi',
  testAirplane: 'Tester Mode Avion',
  airplaneActive: 'Mode Avion Actif',
  soundOn: 'Son Activé',
  soundOff: 'Son Coupé',
  scratchpadBtn: 'Bloc-notes (Alt+N)',
  scratchpadTitle: 'Bloc-notes & Calcul Rapide',
  scratchpadSubtitle: 'Sauvegarde locale · Ex : 1920 * 0.75',
  liveResults: 'Résultats',
  copyAnswer: 'Copier',
  clearNotes: 'Effacer',
  savedStats: (mbText, filesCount) => `${mbText} économisés sur ${filesCount} fichiers en local`,
  pinnedTools: 'Outils Épinglés',
  resumeLastFile: 'Reprendre le Dernier Fichier',
  continueEditingIn: 'Continuer dans',
  ocrButton: 'Extraire le Texte (OCR)',
  ocrSendToText: 'Ouvrir dans Texte',
  eyedropperBtn: 'Pipette',
  dominantPalette: 'Palette',
  batchRenameBtn: 'Renommer en Lot',
  batchRenameTitle: 'Renommage par Motif',
  applyRename: 'Appliquer aux Filtrés',
  spotlightSkip: 'Passer',
  spotlightBack: 'Retour',
  spotlightNext: 'Suivant',
  spotlightDone: 'Compris',
};

const DE: PowerLocaleCopy = {
  ...EN,
  trustLocal: '0 Bytes Hochgeladen · Lokale Sandbox Aktiv',
  trustOffline: 'Offline Bereit · Funktioniert Ohne WLAN',
  testAirplane: 'Flugmodus Testen',
  airplaneActive: 'Flugmodus Aktiv',
  soundOn: 'Ton An',
  soundOff: 'Ton Aus',
  scratchpadBtn: 'Notizblock (Alt+N)',
  scratchpadTitle: 'Notizblock & Schnellrechner',
  scratchpadSubtitle: 'Lokal gespeichert · Z.B. 1920 * 0.75',
  liveResults: 'Ergebnisse',
  copyAnswer: 'Kopieren',
  clearNotes: 'Leeren',
  savedStats: (mbText, filesCount) => `Lokal ${mbText} bei ${filesCount} Dateien gespart`,
  pinnedTools: 'Angepinnte Tools',
  resumeLastFile: 'Letzte Datei Fortsetzen',
  continueEditingIn: 'Weiterbearbeiten in',
  ocrButton: 'Text aus Bild kopieren (OCR)',
  ocrSendToText: 'Im Text-Studio öffnen',
  eyedropperBtn: 'Pipette',
  dominantPalette: 'Palette',
  batchRenameBtn: 'Stapel-Umbenennen',
  batchRenameTitle: 'Stapel-Umbenennung',
  applyRename: 'Auf Gefilterte anwenden',
  spotlightSkip: 'Überspringen',
  spotlightBack: 'Zurück',
  spotlightNext: 'Weiter',
  spotlightDone: 'Verstanden',
};

const POWER_LOCALES: Record<SupportedLocale, PowerLocaleCopy> = {
  en: EN,
  tl: TL,
  zh: ZH,
  es: ES,
  ja: JA,
  ko: KO,
  fr: FR,
  de: DE,
};

export function getPowerCopy(locale: SupportedLocale): PowerLocaleCopy {
  return POWER_LOCALES[locale] || EN;
}
