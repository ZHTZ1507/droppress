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
  trustLocal: '0 Bytes Nai-upload · Aktibo ang Lokal na Sandbox',
  trustOffline: 'Handa sa Offline · Gumagana Kahit Walang Wi-Fi',
  testAirplane: 'Subukan ang Airplane Mode',
  airplaneActive: 'Naka-on ang Airplane Mode',
  soundOn: 'Tunog Naka-on',
  soundOff: 'Tunog Naka-off',
  scratchpadBtn: 'Talaan (Alt+N)',
  scratchpadTitle: 'Talaan at Mabilisang Math',
  scratchpadSubtitle: 'Lokal na naka-save · Mag-type ng 1920 * 0.75',
  scratchpadPlaceholder: 'Mga tala o mabilisang math...\nLapad ng canvas: 1920 * 0.75\nAspect ratio: 16 / 9',
  liveResults: 'Mga Sagot',
  noMathYet: 'Mag-type ng expression tulad ng 1920 * 0.75 upang kalkulahin agad.',
  copyAnswer: 'Kopyahin',
  clearNotes: 'Burahin',
  savedStats: (mbText, filesCount) => `Nakatipid ng ${mbText} sa ${filesCount} file nang lokal`,
  pinnedTools: 'Mga Naka-pin na Tool',
  pinTool: 'I-pin sa home bar',
  unpinTool: 'I-unpin ang tool',
  resumeLastFile: 'Ipagpatuloy ang Huling File',
  openInStudio: 'Ipagpatuloy',
  continueEditingIn: 'Ipagpatuloy sa',
  ocrButton: 'Kopyahin ang Teksto sa Larawan (OCR)',
  ocrRunning: 'Binabasa ang teksto nang lokal...',
  ocrResultLabel: 'Nakuhang Teksto (Lokal na OCR)',
  ocrCopyText: 'Kopyahin ang Teksto',
  ocrSendToText: 'Buksan sa Text Polisher',
  ocrEmpty: 'Walang nabasang teksto sa larawang ito.',
  eyedropperBtn: 'Tagapili ng Kulay',
  eyedropperFallbackHint: 'I-click kahit saan sa larawan upang pumili ng kulay',
  dominantPalette: 'Paleta',
  copiedHex: 'Nakopya',
  batchRenameBtn: 'Palitan ang Pangalan',
  batchRenameTitle: 'Maramihang Pagpalit ng Pangalan',
  patternLabel: 'Huwarang Pangalan',
  prefixLabel: 'Unlapi',
  suffixLabel: 'Hulapi',
  slugifyLabel: 'Gawing slug',
  appendDateLabel: 'Idagdag ang petsa',
  previewLabel: 'Silip',
  applyRename: 'Ilapat sa mga Nalaan',
  spotlightSteps: [
    {
      title: '1. Mag-drop o Ctrl+V ng kahit anong file',
      body: 'Mag-drop ng larawan, video, audio, PDF, o 3D model. Lahat ay tumatakbo sa browser mo nang walang upload.',
    },
    {
      title: '2. Pindutin ang Ctrl+K para sa mabilisang tool',
      body: 'Lumipat sa AI Cutout, Photo Studio, 3D Studio, Video Shrinker, PDF Toolkit, o Alt+N Talaan anumang oras.',
    },
    {
      title: '3. Ligtas sa Aking Vault kahit offline',
      body: 'Nananatiling naka-encrypt sa device na ito ang iyong mga export para maipagpatuloy o mapalitan ng pangalan.',
    },
  ],
  spotlightSkip: 'Laktawan',
  spotlightBack: 'Bumalik',
  spotlightNext: 'Susunod',
  spotlightDone: 'Nakuha ko',
};

const ZH: PowerLocaleCopy = {
  trustLocal: '0 字节上传 · 本地沙盒运行中',
  trustOffline: '离线就绪 · 无需 Wi-Fi 即可使用',
  testAirplane: '测试飞行模式',
  airplaneActive: '飞行模式已开启',
  soundOn: '音效开',
  soundOff: '音效关',
  scratchpadBtn: '便签计算 (Alt+N)',
  scratchpadTitle: '随手便签与即时计算',
  scratchpadSubtitle: '本地自动保存 · 输入如 1920 * 0.75 立即出结果',
  scratchpadPlaceholder: '输入笔记或快速算式...\n画布宽度: 1920 * 0.75\n宽高比: 16 / 9',
  liveResults: '实时计算结果',
  noMathYet: '输入类似 1920 * 0.75 的表达式即可实时计算。',
  copyAnswer: '复制',
  clearNotes: '清空',
  savedStats: (mbText, filesCount) => `已在本地为 ${filesCount} 个文件节省 ${mbText}`,
  pinnedTools: '置顶工具',
  pinTool: '固定到主页栏',
  unpinTool: '取消固定',
  resumeLastFile: '继续编辑最近文件',
  openInStudio: '继续',
  continueEditingIn: '继续发送至',
  ocrButton: '识别图片文字 (OCR)',
  ocrRunning: '正在本地识别文字...',
  ocrResultLabel: '识别结果 (本地 OCR)',
  ocrCopyText: '复制文字',
  ocrSendToText: '发送至文本润色',
  ocrEmpty: '此图片中未检测到可读文字。',
  eyedropperBtn: '取色器',
  eyedropperFallbackHint: '点击图片任意位置即可取色',
  dominantPalette: '主色调',
  copiedHex: '已复制',
  batchRenameBtn: '批量重命名',
  batchRenameTitle: '批量重命名与模板',
  patternLabel: '命名模板',
  prefixLabel: '前缀',
  suffixLabel: '后缀',
  slugifyLabel: '转为 Slug',
  appendDateLabel: '附加日期',
  previewLabel: '预览',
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
  trustLocal: '0 Bytes Subidos · Sandbox Local Activo',
  trustOffline: 'Modo Sin Conexión · Funciona Sin Wi-Fi',
  testAirplane: 'Probar Modo Avión',
  airplaneActive: 'Modo Avión Activo',
  soundOn: 'Sonido Activado',
  soundOff: 'Sonido Desactivado',
  scratchpadBtn: 'Bloc (Alt+N)',
  scratchpadTitle: 'Bloc de Notas y Cálculo Rápido',
  scratchpadSubtitle: 'Guardado local automático · Ej: 1920 * 0.75',
  scratchpadPlaceholder: 'Notas o cálculo rápido...\nAncho del lienzo: 1920 * 0.75\nRelación de aspecto: 16 / 9',
  liveResults: 'Resultados',
  noMathYet: 'Escribe una expresión como 1920 * 0.75 para calcular al instante.',
  copyAnswer: 'Copiar',
  clearNotes: 'Limpiar',
  savedStats: (mbText, filesCount) =>
    `Ahorrado ${mbText} en ${filesCount} ${filesCount === 1 ? 'archivo' : 'archivos'} localmente`,
  pinnedTools: 'Herramientas Fijadas',
  pinTool: 'Fijar en barra principal',
  unpinTool: 'Desfijar herramienta',
  resumeLastFile: 'Reanudar Último Archivo',
  openInStudio: 'Reanudar',
  continueEditingIn: 'Seguir Editando en',
  ocrButton: 'Copiar Texto de Imagen (OCR)',
  ocrRunning: 'Leyendo texto localmente...',
  ocrResultLabel: 'Texto Extraído (OCR Local)',
  ocrCopyText: 'Copiar Texto',
  ocrSendToText: 'Abrir en Pulidor de Texto',
  ocrEmpty: 'No se detectó texto legible en esta imagen.',
  eyedropperBtn: 'Cuentagotas',
  eyedropperFallbackHint: 'Haz clic en la imagen para elegir un color',
  dominantPalette: 'Paleta',
  copiedHex: 'Copiado',
  batchRenameBtn: 'Renombrado Lote',
  batchRenameTitle: 'Renombrado por Patrón',
  patternLabel: 'Patrón',
  prefixLabel: 'Prefijo',
  suffixLabel: 'Sufijo',
  slugifyLabel: 'Convertir a slug',
  appendDateLabel: 'Añadir fecha',
  previewLabel: 'Vista previa',
  applyRename: 'Aplicar a Filtrados',
  spotlightSteps: [
    {
      title: '1. Suelta o pega (Ctrl+V) cualquier archivo',
      body: 'Admite imágenes, vídeos, audio, PDFs o modelos 3D. Todo funciona en tu navegador sin subir nada.',
    },
    {
      title: '2. Pulsa Ctrl+K para herramientas rápidas',
      body: 'Salta a Recorte IA, Estudio de Fotos, Estudio 3D, Compresor de Vídeo, PDF o Bloc Alt+N al instante.',
    },
    {
      title: '3. Todo se guarda en Mi Bóveda offline',
      body: 'Tus exportaciones quedan cifradas en este dispositivo para reanudar, renombrar o encadenar herramientas.',
    },
  ],
  spotlightSkip: 'Saltar',
  spotlightBack: 'Atrás',
  spotlightNext: 'Siguiente',
  spotlightDone: 'Entendido',
};

const JA: PowerLocaleCopy = {
  trustLocal: '0 バイト送信 · ローカルサンドボックス稼働中',
  trustOffline: 'オフライン対応 · Wi-Fi なしで動作',
  testAirplane: '機内モードを試す',
  airplaneActive: '機内モード ON',
  soundOn: '効果音 ON',
  soundOff: '効果音 OFF',
  scratchpadBtn: 'メモ電卓 (Alt+N)',
  scratchpadTitle: 'メモ帳 & クイック計算',
  scratchpadSubtitle: 'ローカル自動保存 · 例: 1920 * 0.75',
  scratchpadPlaceholder: 'メモや計算式を入力...\nキャンバス幅: 1920 * 0.75\nアスペクト比: 16 / 9',
  liveResults: '計算結果',
  noMathYet: '1920 * 0.75 のような式を入力すると即座に計算します。',
  copyAnswer: 'コピー',
  clearNotes: 'クリア',
  savedStats: (mbText, filesCount) => `ローカルで ${filesCount} 件・${mbText} を節約`,
  pinnedTools: 'ピン留めツール',
  pinTool: 'ホームバーにピン留め',
  unpinTool: 'ピン留め解除',
  resumeLastFile: '前回のファイルを再開',
  openInStudio: '再開',
  continueEditingIn: '別のツールで続ける',
  ocrButton: '画像から文字抽出 (OCR)',
  ocrRunning: 'ローカルで文字を読み取り中...',
  ocrResultLabel: '抽出されたテキスト (ローカルOCR)',
  ocrCopyText: 'テキストをコピー',
  ocrSendToText: 'テキスト整形へ送る',
  ocrEmpty: '読み取れるテキストが検出されませんでした。',
  eyedropperBtn: 'スポイト',
  eyedropperFallbackHint: '画像の任意の位置をクリックして色を取得',
  dominantPalette: 'パレット',
  copiedHex: 'コピー済み',
  batchRenameBtn: '一括リネーム',
  batchRenameTitle: '一括リネーム規則',
  patternLabel: 'パターン',
  prefixLabel: '接頭辞',
  suffixLabel: '接尾辞',
  slugifyLabel: 'スラッグ化',
  appendDateLabel: '日付を追加',
  previewLabel: 'プレビュー',
  applyRename: '絞り込み結果に適用',
  spotlightSteps: [
    {
      title: '1. ファイルをドロップまたは Ctrl+V',
      body: '画像・動画・音声・PDF・3Dモデルに対応。アップロードゼロでブラウザ内完結します。',
    },
    {
      title: '2. Ctrl+K でツールを即座に切替',
      body: 'AI切り抜き、写真スタジオ、3Dスタジオ、動画圧縮、PDF、Alt+Nメモ電卓へすぐ移動できます。',
    },
    {
      title: '3. オフラインでもマイ保管庫に保存',
      body: '処理済みファイルは端末内に暗号化保存され、いつでも再開・一括リネーム・連携できます。',
    },
  ],
  spotlightSkip: 'スキップ',
  spotlightBack: '戻る',
  spotlightNext: '次へ',
  spotlightDone: '完了',
};

const KO: PowerLocaleCopy = {
  trustLocal: '업로드 0바이트 · 로컬 샌드박스 활성',
  trustOffline: '오프라인 준비 · Wi-Fi 없이 작동',
  testAirplane: '비행기 모드 테스트',
  airplaneActive: '비행기 모드 켜짐',
  soundOn: '소리 켜기',
  soundOff: '소리 끄기',
  scratchpadBtn: '메모장 (Alt+N)',
  scratchpadTitle: '메모장 & 빠른 계산',
  scratchpadSubtitle: '로컬 자동 저장 · 예: 1920 * 0.75',
  scratchpadPlaceholder: '메모나 빠른 계산 입력...\n캔버스 너비: 1920 * 0.75\n화면 비율: 16 / 9',
  liveResults: '실시간 결과',
  noMathYet: '1920 * 0.75 같은 식을 입력하면 즉시 계산합니다.',
  copyAnswer: '복사',
  clearNotes: '지우기',
  savedStats: (mbText, filesCount) => `로컬에서 ${filesCount}개 파일 · ${mbText} 절약`,
  pinnedTools: '고정된 도구',
  pinTool: '홈 바에 고정',
  unpinTool: '고정 해제',
  resumeLastFile: '마지막 파일 이어하기',
  openInStudio: '이어하기',
  continueEditingIn: '다른 도구로 이어하기',
  ocrButton: '이미지 텍스트 추출 (OCR)',
  ocrRunning: '로컬에서 텍스트 읽는 중...',
  ocrResultLabel: '추출된 텍스트 (로컬 OCR)',
  ocrCopyText: '텍스트 복사',
  ocrSendToText: '텍스트 다듬기로 보내기',
  ocrEmpty: '이 이미지에서 읽을 수 있는 텍스트가 없습니다.',
  eyedropperBtn: '스포이드',
  eyedropperFallbackHint: '이미지 아무 곳이나 클릭해 색상을 추출하세요',
  dominantPalette: '팔레트',
  copiedHex: '복사됨',
  batchRenameBtn: '일괄 이름 변경',
  batchRenameTitle: '일괄 이름 변경 패턴',
  patternLabel: '패턴',
  prefixLabel: '접두사',
  suffixLabel: '접미사',
  slugifyLabel: '슬러그 변환',
  appendDateLabel: '날짜 추가',
  previewLabel: '미리보기',
  applyRename: '필터 항목에 적용',
  spotlightSteps: [
    {
      title: '1. 파일 드롭 또는 Ctrl+V 붙여넣기',
      body: '이미지, 동영상, 오디오, PDF, 3D 모델을 지원합니다. 업로드 없이 브라우저에서 즉시 처리됩니다.',
    },
    {
      title: '2. Ctrl+K로 빠른 도구 전환',
      body: 'AI 배경제거, 포토 스튜디오, 3D 스튜디오, 영상 압축, PDF, Alt+N 메모장으로 바로 이동하세요.',
    },
    {
      title: '3. 오프라인 내 보관함에 안전 저장',
      body: '처리된 파일이 이 기기에 암호화 저장되어 언제든 이어하기와 일괄 이름 변경이 가능합니다.',
    },
  ],
  spotlightSkip: '건너뛰기',
  spotlightBack: '이전',
  spotlightNext: '다음',
  spotlightDone: '확인',
};

const FR: PowerLocaleCopy = {
  trustLocal: '0 Octet Envoyé · Sandbox Local Actif',
  trustOffline: 'Mode Hors Ligne · Fonctionne Sans Wi-Fi',
  testAirplane: 'Tester Mode Avion',
  airplaneActive: 'Mode Avion Actif',
  soundOn: 'Son Activé',
  soundOff: 'Son Coupé',
  scratchpadBtn: 'Bloc-notes (Alt+N)',
  scratchpadTitle: 'Bloc-notes & Calcul Rapide',
  scratchpadSubtitle: 'Sauvegarde locale · Ex : 1920 * 0.75',
  scratchpadPlaceholder: 'Notes ou calcul rapide...\nLargeur canevas : 1920 * 0.75\nRatio : 16 / 9',
  liveResults: 'Résultats',
  noMathYet: 'Saisissez une expression comme 1920 * 0.75 pour calculer aussitôt.',
  copyAnswer: 'Copier',
  clearNotes: 'Effacer',
  savedStats: (mbText, filesCount) =>
    `${mbText} économisés sur ${filesCount} ${filesCount === 1 ? 'fichier' : 'fichiers'} en local`,
  pinnedTools: 'Outils Épinglés',
  pinTool: 'Épingler à la barre',
  unpinTool: 'Désépingler',
  resumeLastFile: 'Reprendre le Dernier Fichier',
  openInStudio: 'Reprendre',
  continueEditingIn: 'Continuer dans',
  ocrButton: 'Extraire le Texte (OCR)',
  ocrRunning: 'Lecture locale du texte...',
  ocrResultLabel: 'Texte Extrait (OCR Local)',
  ocrCopyText: 'Copier le Texte',
  ocrSendToText: 'Ouvrir dans Texte',
  ocrEmpty: 'Aucun texte lisible détecté dans cette image.',
  eyedropperBtn: 'Pipette',
  eyedropperFallbackHint: 'Cliquez sur l’image pour prélever une couleur',
  dominantPalette: 'Palette',
  copiedHex: 'Copié',
  batchRenameBtn: 'Renommer en Lot',
  batchRenameTitle: 'Renommage par Motif',
  patternLabel: 'Motif',
  prefixLabel: 'Préfixe',
  suffixLabel: 'Suffixe',
  slugifyLabel: 'Format slug',
  appendDateLabel: 'Ajouter la date',
  previewLabel: 'Aperçu',
  applyRename: 'Appliquer aux Filtrés',
  spotlightSteps: [
    {
      title: '1. Déposez ou collez (Ctrl+V) un fichier',
      body: 'Images, vidéos, audio, PDF ou modèles 3D : tout fonctionne dans votre navigateur sans envoi.',
    },
    {
      title: '2. Appuyez sur Ctrl+K pour vos outils',
      body: 'Passez instantanément à Détourage IA, Studio Photo, Studio 3D, Vidéo, PDF ou Bloc-notes Alt+N.',
    },
    {
      title: '3. Tout est sauvegardé dans Mon Coffre',
      body: 'Vos exports restent chiffrés sur cet appareil pour reprendre, renommer en lot ou enchaîner les outils.',
    },
  ],
  spotlightSkip: 'Passer',
  spotlightBack: 'Retour',
  spotlightNext: 'Suivant',
  spotlightDone: 'Compris',
};

const DE: PowerLocaleCopy = {
  trustLocal: '0 Bytes Hochgeladen · Lokale Sandbox Aktiv',
  trustOffline: 'Offline Bereit · Funktioniert Ohne WLAN',
  testAirplane: 'Flugmodus Testen',
  airplaneActive: 'Flugmodus Aktiv',
  soundOn: 'Ton An',
  soundOff: 'Ton Aus',
  scratchpadBtn: 'Notizblock (Alt+N)',
  scratchpadTitle: 'Notizblock & Schnellrechner',
  scratchpadSubtitle: 'Lokal gespeichert · Z.B. 1920 * 0.75',
  scratchpadPlaceholder: 'Notizen oder Schnellrechnung...\nLeinwandbreite: 1920 * 0.75\nSeitenverhältnis: 16 / 9',
  liveResults: 'Ergebnisse',
  noMathYet: 'Gib einen Ausdruck wie 1920 * 0.75 ein, um sofort zu rechnen.',
  copyAnswer: 'Kopieren',
  clearNotes: 'Leeren',
  savedStats: (mbText, filesCount) =>
    `Lokal ${mbText} bei ${filesCount} ${filesCount === 1 ? 'Datei' : 'Dateien'} gespart`,
  pinnedTools: 'Angepinnte Tools',
  pinTool: 'An Startleiste anpinnen',
  unpinTool: 'Lösen',
  resumeLastFile: 'Letzte Datei Fortsetzen',
  openInStudio: 'Fortsetzen',
  continueEditingIn: 'Weiterbearbeiten in',
  ocrButton: 'Text aus Bild kopieren (OCR)',
  ocrRunning: 'Lese Text lokal...',
  ocrResultLabel: 'Extrahierter Text (Lokales OCR)',
  ocrCopyText: 'Text kopieren',
  ocrSendToText: 'Im Text-Studio öffnen',
  ocrEmpty: 'Kein lesbarer Text in diesem Bild erkannt.',
  eyedropperBtn: 'Pipette',
  eyedropperFallbackHint: 'Klicke ins Bild, um eine Farbe aufzunehmen',
  dominantPalette: 'Palette',
  copiedHex: 'Kopiert',
  batchRenameBtn: 'Stapel-Umbenennen',
  batchRenameTitle: 'Stapel-Umbenennung',
  patternLabel: 'Muster',
  prefixLabel: 'Präfix',
  suffixLabel: 'Suffix',
  slugifyLabel: 'Slug-Format',
  appendDateLabel: 'Datum anhängen',
  previewLabel: 'Vorschau',
  applyRename: 'Auf Gefilterte anwenden',
  spotlightSteps: [
    {
      title: '1. Datei ablegen oder mit Strg+V einfügen',
      body: 'Bilder, Videos, Audio, PDFs oder 3D-Modelle – alles läuft lokal im Browser ohne Upload.',
    },
    {
      title: '2. Strg+K für sofortige Tools',
      body: 'Wechsle jederzeit zu KI-Freisteller, Fotostudio, 3D-Studio, Video-Kompressor, PDF oder Notizblock.',
    },
    {
      title: '3. Offline in Mein Tresor gespeichert',
      body: 'Alle Exporte bleiben verschlüsselt auf diesem Gerät – bereit zum Fortsetzen oder Umbenennen.',
    },
  ],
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
