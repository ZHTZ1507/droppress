import type { SupportedLocale } from './i18nTypes';

export interface UxTranslations {
  // Home Dropzone + Top 6 Quick-Start Cards
  homeHeroTitle: string;
  homeHeroActive: string;
  homeHeroSub: string;
  homeDropAction: string;
  homeOrPickTask: string;
  popularTasksHeading: string;

  cardVideoTitle: string;
  cardVideoDesc: string;
  cardBgTitle: string;
  cardBgDesc: string;
  cardPhotosTitle: string;
  cardPhotosDesc: string;
  cardPdfTitle: string;
  cardPdfDesc: string;
  cardStudioTitle: string;
  cardStudioDesc: string;
  cardAllTitle: string;
  cardAllDesc: string;

  // 3-Step Visual Progress Bar & Shared Tool Controls
  step1Add: string;
  step2Customize: string;
  step3Save: string;
  advancedOptions: string;
  trySample: string;
  startOver: string;
  downloadResult: string;
  savedBannerTemplate: string;
  smartRoutedToast: string;

  // All Tools Launcher View & Mobile Bottom Nav
  allToolsTitle: string;
  allToolsSub: string;
  openToolBtn: string;
  mobileHome: string;
  mobileVideo: string;
  mobilePdf: string;
  mobileStudio: string;
  mobileAll: string;

  // Plain-English tool headings / beginner helper labels
  bgQuickHelper: string;
  photoSimpleHint: string;
  codeSimpleHint: string;
  textSimpleHint: string;
  audioSimpleHint: string;
  mathSimpleHint: string;
  formSimpleHint: string;
  utilsSimpleHint: string;
}

export const UX_LOCALES: Record<SupportedLocale, UxTranslations> = {
  en: {
    homeHeroTitle: 'Drop, paste (Ctrl+V), or pick a task — 100% offline on your device',
    homeHeroActive: 'Release to open your file',
    homeHeroSub: 'Photos, videos, PDFs, audio, or notes — works instantly with zero uploads.',
    homeDropAction: 'Choose a file from device',
    homeOrPickTask: 'or start with a popular task below',
    popularTasksHeading: 'Most Popular',

    cardVideoTitle: 'Shrink Video for Discord / Email',
    cardVideoDesc: 'Make videos under 10MB or 25MB fast',
    cardBgTitle: 'Remove Image Background',
    cardBgDesc: 'Erase photo backgrounds locally in 1 click',
    cardPhotosTitle: 'Convert & Compress Photos',
    cardPhotosDesc: 'WebP, PNG, JPG + remove GPS location data',
    cardPdfTitle: 'Merge & Edit PDFs',
    cardPdfDesc: 'Combine, split, rotate, or watermark PDFs',
    cardStudioTitle: 'Photo & Graphic Studio',
    cardStudioDesc: 'Crop, add text, filters, or social templates',
    cardAllTitle: 'All Tools & Daily Utilities',
    cardAllDesc: 'Notes, Kanban, Math, QR, Currency & Code',

    step1Add: '1. Add File',
    step2Customize: '2. Customize',
    step3Save: '3. Save & Download',
    advancedOptions: 'Advanced Options',
    trySample: 'Try a Sample',
    startOver: 'Reset / Start Over',
    downloadResult: 'Download Result',
    savedBannerTemplate: 'Saved! Reduced from {before} → {after} ({pct}% smaller)',
    smartRoutedToast: 'Opened matching tool for {name}',

    allToolsTitle: 'All Tools & Daily Utilities',
    allToolsSub: 'Every tool runs locally on your device with no accounts or uploads.',
    openToolBtn: 'Open',
    mobileHome: 'Home',
    mobileVideo: 'Video',
    mobilePdf: 'PDF',
    mobileStudio: 'Studio',
    mobileAll: 'All Tools',

    bgQuickHelper: 'Want to erase a background cleanly? Load any photo or try our sample.',
    photoSimpleHint: 'Pick an image or add text, then export your finished picture.',
    codeSimpleHint: 'Paste text or data to format, clean up, or auto-fix in 1 click.',
    textSimpleHint: 'Paste or load a text file to polish wording and fix typos.',
    audioSimpleHint: 'Drop an audio clip or record locally to preview and summarize notes.',
    mathSimpleHint: 'Type any calculation, unit conversion, or currency check below.',
    formSimpleHint: 'Create a simple poll or form and collect answers on this device.',
    utilsSimpleHint: 'Pick a quick utility: QR code, password maker, or shareable link.',
  },
  tl: {
    homeHeroTitle: 'Mag-drop, mag-paste (Ctrl+V), o pumili ng gawain — 100% offline sa iyong device',
    homeHeroActive: 'Bitawan para buksan ang iyong file',
    homeHeroSub: 'Mga larawan, video, PDF, audio, o tala — gumagana agad nang walang upload.',
    homeDropAction: 'Pumili ng file sa device',
    homeOrPickTask: 'o pumili ng sikat na gawain sa ibaba',
    popularTasksHeading: 'Pinakasikat na Gawain',

    cardVideoTitle: 'Paliitin ang Video para sa Discord / Email',
    cardVideoDesc: 'Gawing mas maliit sa 10MB o 25MB nang mabilis',
    cardBgTitle: 'Alisin ang Background ng Larawan',
    cardBgDesc: 'Burahin ang background sa 1 click lang nang lokal',
    cardPhotosTitle: 'I-convert at Paliitin ang mga Larawan',
    cardPhotosDesc: 'WebP, PNG, JPG + alisin ang lokasyon sa larawan',
    cardPdfTitle: 'Pagsamahin at I-edit ang PDF',
    cardPdfDesc: 'Mag-combine, mag-split, mag-ikot, o maglagay ng watermark',
    cardStudioTitle: 'Studio ng Larawan at Disenyo',
    cardStudioDesc: 'Mag-crop, magdagdag ng text, filter, o social template',
    cardAllTitle: 'Lahat ng Tool at Pang-araw-araw na Gamit',
    cardAllDesc: 'Notes, Kanban, Math, QR, Palitan ng Pera at Code',

    step1Add: '1. Magdagdag ng File',
    step2Customize: '2. Ayusin',
    step3Save: '3. I-save at I-download',
    advancedOptions: 'Mga Advanced na Opsyon',
    trySample: 'Subukan ang Sample',
    startOver: 'Ulitin / I-reset',
    downloadResult: 'I-download ang Resulta',
    savedBannerTemplate: 'Nai-save! Napaliit mula {before} → {after} ({pct}% mas maliit)',
    smartRoutedToast: 'Binuksan ang tamang tool para sa {name}',

    allToolsTitle: 'Lahat ng Tool at Pang-araw-araw na Gamit',
    allToolsSub: 'Lahat ng tool ay gumagana nang lokal sa iyong device nang walang account.',
    openToolBtn: 'Buksan',
    mobileHome: 'Home',
    mobileVideo: 'Video',
    mobilePdf: 'PDF',
    mobileStudio: 'Studio',
    mobileAll: 'Lahat',

    bgQuickHelper: 'Magbura ng background? Mag-load ng larawan o subukan ang sample.',
    photoSimpleHint: 'Pumili ng larawan o maglagay ng text, pagkatapos ay i-save.',
    codeSimpleHint: 'Mag-paste ng data para ayusin o linisin sa 1 click.',
    textSimpleHint: 'Mag-paste o magbukas ng text para linisin at ayusin ang ispeling.',
    audioSimpleHint: 'Mag-drop ng audio o mag-record nang lokal para sa buod ng tala.',
    mathSimpleHint: 'Mag-type ng kalkulasyon, sukat, o palitan ng pera sa ibaba.',
    formSimpleHint: 'Gumawa ng simpleng form at tingnan ang mga sagot sa device.',
    utilsSimpleHint: 'Pumili ng mabilis na gamit: QR code, password, o maikling link.',
  },
  zh: {
    homeHeroTitle: '拖入、粘贴 (Ctrl+V) 或选择任务 — 100% 在本机离线运行',
    homeHeroActive: '松开即可打开文件',
    homeHeroSub: '照片、视频、PDF、音频或文本 — 无需上传，在本机即刻完成。',
    homeDropAction: '从设备选择文件',
    homeOrPickTask: '或直接点击下方常用功能',
    popularTasksHeading: '最受欢迎',

    cardVideoTitle: '压缩视频发 Discord / 邮件',
    cardVideoDesc: '快速把视频压到 10MB 或 25MB 以内',
    cardBgTitle: '一键抠除图片背景',
    cardBgDesc: '纯本地 1 键抹除照片背景，无需上传',
    cardPhotosTitle: '转换与压缩照片',
    cardPhotosDesc: 'WebP / PNG / JPG 互转 + 清除隐私定位信息',
    cardPdfTitle: '合并与编辑 PDF',
    cardPdfDesc: '轻松合并、拆分、旋转或添加水印',
    cardStudioTitle: '修图与海报设计工作室',
    cardStudioDesc: '裁剪、加文字、滤镜调色与社交封面模板',
    cardAllTitle: '全部工具与日常效率箱',
    cardAllDesc: '笔记、看板、计算、二维码、汇率与代码工具',

    step1Add: '1. 添加文件',
    step2Customize: '2. 调整选项',
    step3Save: '3. 保存下载',
    advancedOptions: '高级选项',
    trySample: '加载示例文件',
    startOver: '重置 / 重新开始',
    downloadResult: '下载结果',
    savedBannerTemplate: '已保存！体积从 {before} 缩小至 {after}（减小 {pct}%）',
    smartRoutedToast: '已为 {name} 自动打开对应工具',

    allToolsTitle: '全部工具与日常效率箱',
    allToolsSub: '所有工具均在您的设备上纯本地运行，无需注册、零上传。',
    openToolBtn: '打开',
    mobileHome: '首页',
    mobileVideo: '视频',
    mobilePdf: 'PDF',
    mobileStudio: '工作室',
    mobileAll: '全部',

    bgQuickHelper: '想干净地去掉背景？拖入任意照片或点一下加载示例图片。',
    photoSimpleHint: '添加图片或文字图层，调整后直接导出高清成图。',
    codeSimpleHint: '粘贴数据或代码，一键排版美化或自动修复常见错误。',
    textSimpleHint: '粘贴或导入文稿，一键润色排版并检查拼写问题。',
    audioSimpleHint: '拖入音频或本地麦克风录音，查看波形并整理纪要。',
    mathSimpleHint: '在下方输入数学公式、单位换算或实时汇率对比。',
    formSimpleHint: '快速创建轻量问卷或表单，在本地统计结果。',
    utilsSimpleHint: '常用小工具：二维码制作、强密码生成或可分享短链接。',
  },
  es: {
    homeHeroTitle: 'Suelta, pega (Ctrl+V) o elige una tarea — 100% sin conexión en tu dispositivo',
    homeHeroActive: 'Suelta para abrir tu archivo',
    homeHeroSub: 'Fotos, videos, PDFs, audio o notas — funciona al instante sin subir nada.',
    homeDropAction: 'Elegir archivo del dispositivo',
    homeOrPickTask: 'o empieza con una tarea popular',
    popularTasksHeading: 'Más Populares',

    cardVideoTitle: 'Reducir Video para Discord / Email',
    cardVideoDesc: 'Comprime videos a menos de 10 MB o 25 MB rápido',
    cardBgTitle: 'Quitar Fondo de Imagen',
    cardBgDesc: 'Borra fondos de fotos localmente en 1 clic',
    cardPhotosTitle: 'Convertir y Comprimir Fotos',
    cardPhotosDesc: 'WebP, PNG, JPG + quitar datos de ubicación GPS',
    cardPdfTitle: 'Unir y Editar PDFs',
    cardPdfDesc: 'Combina, divide, gira o pon marcas de agua',
    cardStudioTitle: 'Estudio de Foto y Diseño',
    cardStudioDesc: 'Recorta, añade texto, filtros o plantillas sociales',
    cardAllTitle: 'Todas las Herramientas y Utilidades',
    cardAllDesc: 'Notas, Kanban, Mates, QR, Divisas y Código',

    step1Add: '1. Añadir Archivo',
    step2Customize: '2. Personalizar',
    step3Save: '3. Guardar y Descargar',
    advancedOptions: 'Opciones Avanzadas',
    trySample: 'Probar Ejemplo',
    startOver: 'Reiniciar / Empezar de Nuevo',
    downloadResult: 'Descargar Resultado',
    savedBannerTemplate: '¡Guardado! Reducido de {before} → {after} ({pct}% menos)',
    smartRoutedToast: 'Herramienta abierta para {name}',

    allToolsTitle: 'Todas las Herramientas y Utilidades',
    allToolsSub: 'Todo funciona localmente en tu dispositivo, sin cuentas ni subidas.',
    openToolBtn: 'Abrir',
    mobileHome: 'Inicio',
    mobileVideo: 'Video',
    mobilePdf: 'PDF',
    mobileStudio: 'Estudio',
    mobileAll: 'Todo',

    bgQuickHelper: '¿Quieres borrar un fondo? Carga una foto o prueba nuestro ejemplo.',
    photoSimpleHint: 'Elige una imagen o añade texto y guarda tu resultado.',
    codeSimpleHint: 'Pega texto o datos para ordenarlos o corregir errores en 1 clic.',
    textSimpleHint: 'Pega o abre un texto para mejorarlo y corregir faltas.',
    audioSimpleHint: 'Suelta un audio o graba aquí mismo para resumir tus notas.',
    mathSimpleHint: 'Escribe cualquier cálculo, conversión de unidad o cambio de divisa.',
    formSimpleHint: 'Crea un formulario sencillo y guarda respuestas en tu equipo.',
    utilsSimpleHint: 'Elige una utilidad: código QR, contraseña segura o enlace corto.',
  },
  ja: {
    homeHeroTitle: 'ドロップ、貼り付け (Ctrl+V)、または作業を選択 — デバイス上で 100% オフライン完結',
    homeHeroActive: 'ドロップしてファイルを開く',
    homeHeroSub: '写真・動画・PDF・音声・メモをアップロードなしで即座に処理します。',
    homeDropAction: '端末からファイルを選択',
    homeOrPickTask: 'またはよく使う作業から選ぶ',
    popularTasksHeading: '人気の作業',

    cardVideoTitle: 'Discord / メール用に動画を縮小',
    cardVideoDesc: '10MB や 25MB 以下に素早くサイズダウン',
    cardBgTitle: '画像の背景を削除',
    cardBgDesc: '写真の背景をワンクリックでローカル消去',
    cardPhotosTitle: '写真の変換・圧縮',
    cardPhotosDesc: 'WebP / PNG / JPG 変換＋位置情報の消去',
    cardPdfTitle: 'PDF の結合と編集',
    cardPdfDesc: '結合・分割・回転・透かし入れをオフラインで',
    cardStudioTitle: '写真＆グラフィックスタジオ',
    cardStudioDesc: '切り抜き・文字入れ・フィルター・SNS テンプレート',
    cardAllTitle: 'すべてのツールと便利機能',
    cardAllDesc: 'メモ・カンバン・計算・QR・為替・コードツール',

    step1Add: '1. ファイル追加',
    step2Customize: '2. カスタマイズ',
    step3Save: '3. 保存・ダウンロード',
    advancedOptions: '詳細設定',
    trySample: 'サンプルを試す',
    startOver: 'リセット / やり直す',
    downloadResult: '結果をダウンロード',
    savedBannerTemplate: '完了！ {before} → {after} に縮小しました（{pct}% 削減）',
    smartRoutedToast: '{name} に最適なツールを開きました',

    allToolsTitle: 'すべてのツールと便利機能',
    allToolsSub: 'すべての機能がアカウント不要・送信ゼロで端末内だけで動作します。',
    openToolBtn: '開く',
    mobileHome: 'ホーム',
    mobileVideo: '動画',
    mobilePdf: 'PDF',
    mobileStudio: 'スタジオ',
    mobileAll: 'すべて',

    bgQuickHelper: '背景をきれいに消したいときは、写真を読み込むかサンプルをお試しください。',
    photoSimpleHint: '画像やテキストを追加して、そのまま画像として書き出せます。',
    codeSimpleHint: 'データやコードを貼り付けて、ワンクリックで整形・自動修復できます。',
    textSimpleHint: '文章を貼り付けて読みやすく整えたり、誤字を直したりできます。',
    audioSimpleHint: '音声ファイルを読むかマイク録音して、メモを素早く整理できます。',
    mathSimpleHint: '数式計算、単位換算、通貨レート比較をすぐに行えます。',
    formSimpleHint: 'シンプルなアンケートを作って端末内に回答を集計できます。',
    utilsSimpleHint: 'QR コード、パスワード生成、共有用短縮リンクをすぐ作成できます。',
  },
  ko: {
    homeHeroTitle: '파일을 놓거나 붙여넣기(Ctrl+V), 또는 작업을 선택하세요 — 기기에서 100% 오프라인 작동',
    homeHeroActive: '놓아서 파일 열기',
    homeHeroSub: '사진, 동영상, PDF, 오디오, 메모 — 업로드 없이 기기에서 바로 처리됩니다.',
    homeDropAction: '기기에서 파일 선택',
    homeOrPickTask: '또는 아래 인기 작업 바로 시작하기',
    popularTasksHeading: '가장 많이 쓰는 기능',

    cardVideoTitle: 'Discord / 이메일용 동영상 줄이기',
    cardVideoDesc: '10MB 또는 25MB 이하로 빠르게 용량 축소',
    cardBgTitle: '이미지 배경 제거',
    cardBgDesc: '클릭 한 번으로 로컬에서 사진 배경 지우기',
    cardPhotosTitle: '사진 변환 및 압축',
    cardPhotosDesc: 'WebP, PNG, JPG 변환 + 위치 정보 삭제',
    cardPdfTitle: 'PDF 합치기 및 편집',
    cardPdfDesc: 'PDF 병합, 분할, 회전, 워터마크 추가',
    cardStudioTitle: '사진 & 그래픽 스튜디오',
    cardStudioDesc: '자르기, 텍스트 추가, 필터, SNS 템플릿',
    cardAllTitle: '모든 도구 & 일상 유틸리티',
    cardAllDesc: '노트, 칸반, 계산, QR, 환율 및 코드 도구',

    step1Add: '1. 파일 추가',
    step2Customize: '2. 맞춤 설정',
    step3Save: '3. 저장 및 다운로드',
    advancedOptions: '고급 옵션',
    trySample: '샘플로 테스트',
    startOver: '초기화 / 처음부터',
    downloadResult: '결과 다운로드',
    savedBannerTemplate: '저장 완료! {before} → {after} ({pct}% 더 작아짐)',
    smartRoutedToast: '{name}에 맞는 도구를 열었습니다',

    allToolsTitle: '모든 도구 & 일상 유틸리티',
    allToolsSub: '모든 도구는 계정이나 서버 업로드 없이 내 기기에서 안전하게 실행됩니다.',
    openToolBtn: '열기',
    mobileHome: '홈',
    mobileVideo: '비디오',
    mobilePdf: 'PDF',
    mobileStudio: '스튜디오',
    mobileAll: '전체',

    bgQuickHelper: '사진 배경을 깔끔하게 지워보려면 사진을 불러오거나 샘플을 눌러보세요.',
    photoSimpleHint: '사진이나 텍스트를 추가한 뒤 완성된 이미지를 저장하세요.',
    codeSimpleHint: '데이터나 텍스트를 붙여넣고 클릭 한 번으로 깔끔하게 정리하세요.',
    textSimpleHint: '글을 붙여넣거나 파일을 열어 문장을 다듬고 오탈자를 교정하세요.',
    audioSimpleHint: '오디오 파일을 넣거나 녹음해서 메모 요약을 확인해 보세요.',
    mathSimpleHint: '수식 계산, 단위 변환, 환율 비교를 아래에서 바로 해보세요.',
    formSimpleHint: '간단한 설문 폼을 만들고 내 기기에 응답을 저장하세요.',
    utilsSimpleHint: 'QR 코드, 강력한 비밀번호, 공유 링크를 바로 만들어 보세요.',
  },
  fr: {
    homeHeroTitle: 'Déposez, collez (Ctrl+V) ou choisissez une tâche — 100 % hors ligne sur votre appareil',
    homeHeroActive: 'Relâchez pour ouvrir le fichier',
    homeHeroSub: 'Photos, vidéos, PDF, audio ou notes — tout fonctionne sans aucun envoi.',
    homeDropAction: 'Choisir un fichier sur l’appareil',
    homeOrPickTask: 'ou lancez une tâche populaire ci-dessous',
    popularTasksHeading: 'Les Plus Populaires',

    cardVideoTitle: 'Réduire une Vidéo pour Discord / E-mail',
    cardVideoDesc: 'Passez sous 10 Mo ou 25 Mo en quelques instants',
    cardBgTitle: 'Supprimer le Fond d’une Image',
    cardBgDesc: 'Effacez l’arrière-plan en local en 1 clic',
    cardPhotosTitle: 'Convertir & Compresser des Photos',
    cardPhotosDesc: 'WebP, PNG, JPG + effacer les données de lieu',
    cardPdfTitle: 'Fusionner & Éditer des PDF',
    cardPdfDesc: 'Combiner, diviser, pivoter ou filigraner vos PDF',
    cardStudioTitle: 'Studio Photo & Graphisme',
    cardStudioDesc: 'Recadrer, ajouter du texte, filtres ou modèles sociaux',
    cardAllTitle: 'Tous les Outils & Utilitaires',
    cardAllDesc: 'Notes, Kanban, Maths, QR, Devises & Code',

    step1Add: '1. Ajouter',
    step2Customize: '2. Ajuster',
    step3Save: '3. Enregistrer',
    advancedOptions: 'Options Avancées',
    trySample: 'Essayer un Exemple',
    startOver: 'Réinitialiser / Recommencer',
    downloadResult: 'Télécharger le Résultat',
    savedBannerTemplate: 'Enregistré ! Réduit de {before} → {after} ({pct} % plus léger)',
    smartRoutedToast: 'Outil adapté ouvert pour {name}',

    allToolsTitle: 'Tous les Outils & Utilitaires',
    allToolsSub: 'Chaque outil fonctionne sur votre appareil sans compte ni envoi cloud.',
    openToolBtn: 'Ouvrir',
    mobileHome: 'Accueil',
    mobileVideo: 'Vidéo',
    mobilePdf: 'PDF',
    mobileStudio: 'Studio',
    mobileAll: 'Tout',

    bgQuickHelper: 'Envie d’effacer un fond proprement ? Chargez une photo ou testez l’exemple.',
    photoSimpleHint: 'Ajoutez une image ou du texte, puis exportez votre création.',
    codeSimpleHint: 'Collez du texte ou des données pour les nettoyer ou réparer en 1 clic.',
    textSimpleHint: 'Collez un texte pour améliorer le style et corriger les fautes.',
    audioSimpleHint: 'Déposez un audio ou enregistrez en local pour résumer vos notes.',
    mathSimpleHint: 'Saisissez un calcul, une conversion d’unité ou de devise ci-dessous.',
    formSimpleHint: 'Créez un formulaire simple et gardez les réponses sur cet appareil.',
    utilsSimpleHint: 'Choisissez un utilitaire : QR code, mot de passe ou lien court.',
  },
  de: {
    homeHeroTitle: 'Ablegen, einfügen (Strg+V) oder Aufgabe wählen — 100 % offline auf deinem Gerät',
    homeHeroActive: 'Loslassen zum Öffnen',
    homeHeroSub: 'Fotos, Videos, PDFs, Audio oder Notizen — läuft sofort ohne Cloud-Uploads.',
    homeDropAction: 'Datei vom Gerät wählen',
    homeOrPickTask: 'oder unten eine beliebte Aufgabe wählen',
    popularTasksHeading: 'Am Beliebtesten',

    cardVideoTitle: 'Video für Discord / E-Mail verkleinern',
    cardVideoDesc: 'Schnell unter 10 MB oder 25 MB schrumpfen',
    cardBgTitle: 'Bildhintergrund entfernen',
    cardBgDesc: 'Hintergründe lokal mit nur 1 Klick radieren',
    cardPhotosTitle: 'Fotos umwandeln & komprimieren',
    cardPhotosDesc: 'WebP, PNG, JPG + private Standortdaten löschen',
    cardPdfTitle: 'PDFs verbinden & bearbeiten',
    cardPdfDesc: 'Zusammenfügen, teilen, drehen oder Wasserzeichen setzen',
    cardStudioTitle: 'Foto- & Grafikstudio',
    cardStudioDesc: 'Zuschneiden, Text, Filter oder Social-Vorlagen nutzen',
    cardAllTitle: 'Alle Werkzeuge & Alltagshelfer',
    cardAllDesc: 'Notizen, Kanban, Mathe, QR, Währungen & Code',

    step1Add: '1. Datei wählen',
    step2Customize: '2. Anpassen',
    step3Save: '3. Speichern',
    advancedOptions: 'Erweiterte Optionen',
    trySample: 'Beispiel laden',
    startOver: 'Zurücksetzen / Neu starten',
    downloadResult: 'Ergebnis herunterladen',
    savedBannerTemplate: 'Gespeichert! Von {before} → {after} verkleinert ({pct} % kleiner)',
    smartRoutedToast: 'Passendes Werkzeug für {name} geöffnet',

    allToolsTitle: 'Alle Werkzeuge & Alltagshelfer',
    allToolsSub: 'Jedes Werkzeug läuft lokal auf deinem Gerät — ohne Konto und ohne Upload.',
    openToolBtn: 'Öffnen',
    mobileHome: 'Start',
    mobileVideo: 'Video',
    mobilePdf: 'PDF',
    mobileStudio: 'Studio',
    mobileAll: 'Alle',

    bgQuickHelper: 'Hintergrund sauber entfernen? Foto laden oder unser Beispiel testen.',
    photoSimpleHint: 'Bild oder Text hinzufügen und das fertige Bild direkt exportieren.',
    codeSimpleHint: 'Daten oder Text einfügen und mit 1 Klick sauber formatieren oder reparieren.',
    textSimpleHint: 'Text einfügen oder laden, um Stil zu verbessern und Tippfehler zu beheben.',
    audioSimpleHint: 'Audiodatei ablegen oder lokal aufnehmen, um Notizen zusammenzufassen.',
    mathSimpleHint: 'Rechenaufgabe, Einheitenumrechnung oder Währungskurs direkt prüfen.',
    formSimpleHint: 'Einfache Umfrage erstellen und Antworten lokal auf diesem Gerät sammeln.',
    utilsSimpleHint: 'Schnellhelfer wählen: QR-Code, sicheres Passwort oder Kurzlink.',
  },
};
