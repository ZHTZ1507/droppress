import type { SupportedLocale } from './i18nTypes';

export interface PolishStrings {
  updateAvailable: string;
  updateRefresh: string;
  installAppBtn: string;
  errorTitle: string;
  errorSubtitle: string;
  errorReloadBtn: string;
  errorTryAgainBtn: string;
  errorDetailsLabel: string;
  largeFileTitle: string;
  largeFileBodySingle: string;
  largeFileBodyMulti: string;
  largeFileDismiss: string;
  shareLinkBtn: string;
  shareLinkCopied: string;
  shareLinkToast: string;
  reportBugBtn: string;
  shortcutCommand: string;
  shortcutCheatSheet: string;
  shortcutsFooterHint: string;
}

export const POLISH_LOCALES: Record<SupportedLocale, PolishStrings> = {
  en: {
    updateAvailable: 'New update available',
    updateRefresh: 'Refresh',
    installAppBtn: 'Install App',
    errorTitle: 'Something unexpected happened',
    errorSubtitle:
      'DropPress protected your workspace from a bad file or rendering error. Your saved Vault files are safe on this device.',
    errorReloadBtn: 'Reload Workspace',
    errorTryAgainBtn: 'Try Recovering',
    errorDetailsLabel: 'Technical details',
    largeFileTitle: 'Large file detected (>250 MB)',
    largeFileBodySingle:
      '{name} ({size}) will be processed in device memory. For smoother speed, close extra tabs or trim the clip first.',
    largeFileBodyMulti:
      '{n} files exceed 250 MB (largest: {name}, {size}). Local browser processing uses device RAM — consider processing one at a time.',
    largeFileDismiss: 'Dismiss warning',
    shareLinkBtn: 'Share Link',
    shareLinkCopied: 'Copied!',
    shareLinkToast: 'Copied! https://droppress.vercel.app',
    reportBugBtn: 'Report Bug / Request Feature',
    shortcutCommand: 'Open quick command bar',
    shortcutCheatSheet: 'Show keyboard shortcuts',
    shortcutsFooterHint: 'Press ? anytime to toggle this cheat sheet',
  },
  tl: {
    updateAvailable: 'May bagong update',
    updateRefresh: 'I-refresh',
    installAppBtn: 'I-install ang App',
    errorTitle: 'May hindi inaasahang error',
    errorSubtitle:
      'Pinrotektahan ng DropPress ang iyong workspace. Ligtas pa rin ang mga naka-save mong file sa Vault sa device na ito.',
    errorReloadBtn: 'I-reload ang Workspace',
    errorTryAgainBtn: 'Subukang Ibalik',
    errorDetailsLabel: 'Teknikal na detalye',
    largeFileTitle: 'Malaking file ang nakita (>250 MB)',
    largeFileBodySingle:
      'Ang {name} ({size}) ay ipoproseso sa memory ng device. Para mas mabilis, isara ang ibang tab o i-trim muna ang clip.',
    largeFileBodyMulti:
      '{n} file ang lampas sa 250 MB (pinakamalaki: {name}, {size}). Gumagamit ng RAM ang lokal na pagproseso — isa-isa muna kung maaari.',
    largeFileDismiss: 'Isara ang babala',
    shareLinkBtn: 'Ibahagi ang Link',
    shareLinkCopied: 'Nakopya!',
    shareLinkToast: 'Nakopya! https://droppress.vercel.app',
    reportBugBtn: 'Mag-ulat ng Bug / Mag-request',
    shortcutCommand: 'Buksan ang quick command bar',
    shortcutCheatSheet: 'Ipakita ang keyboard shortcuts',
    shortcutsFooterHint: 'Pindutin ang ? anumang oras para buksan o isara ito',
  },
  zh: {
    updateAvailable: '发现新版本',
    updateRefresh: '立即刷新',
    installAppBtn: '安装应用',
    errorTitle: '工作区遇到意外错误',
    errorSubtitle: 'DropPress 已安全拦截此次文件或渲染异常。您保存在保险库中的本地文件完好无损。',
    errorReloadBtn: '重新加载工作区',
    errorTryAgainBtn: '尝试恢复',
    errorDetailsLabel: '技术详情',
    largeFileTitle: '检测到大文件（>250 MB）',
    largeFileBodySingle:
      '{name}（{size}）将在设备内存中本地处理。为保证流畅度，建议先关闭多余标签页或裁剪片段。',
    largeFileBodyMulti:
      '有 {n} 个文件超过 250 MB（最大：{name}，{size}）。浏览器本地处理会占用内存，建议逐个处理。',
    largeFileDismiss: '关闭提示',
    shareLinkBtn: '分享链接',
    shareLinkCopied: '已复制！',
    shareLinkToast: '已复制！https://droppress.vercel.app',
    reportBugBtn: '反馈 Bug / 功能建议',
    shortcutCommand: '打开快捷命令栏',
    shortcutCheatSheet: '显示快捷键速查表',
    shortcutsFooterHint: '随时按 ? 键打开或关闭此提示',
  },
  es: {
    updateAvailable: 'Nueva actualización disponible',
    updateRefresh: 'Actualizar',
    installAppBtn: 'Instalar App',
    errorTitle: 'Ocurrió un error inesperado',
    errorSubtitle:
      'DropPress protegió tu espacio de trabajo ante un archivo o error de renderizado. Tus archivos del Vault siguen seguros.',
    errorReloadBtn: 'Recargar espacio',
    errorTryAgainBtn: 'Intentar recuperar',
    errorDetailsLabel: 'Detalles técnicos',
    largeFileTitle: 'Archivo grande detectado (>250 MB)',
    largeFileBodySingle:
      '{name} ({size}) se procesará en la memoria del dispositivo. Para mayor fluidez, cierra pestañas extra o recorta el clip.',
    largeFileBodyMulti:
      '{n} archivos superan los 250 MB (mayor: {name}, {size}). El procesamiento local usa RAM; procesa uno a la vez si es posible.',
    largeFileDismiss: 'Ocultar aviso',
    shareLinkBtn: 'Compartir enlace',
    shareLinkCopied: '¡Copiado!',
    shareLinkToast: '¡Copiado! https://droppress.vercel.app',
    reportBugBtn: 'Reportar error / Sugerencia',
    shortcutCommand: 'Abrir barra de comandos rápida',
    shortcutCheatSheet: 'Mostrar atajos de teclado',
    shortcutsFooterHint: 'Pulsa ? en cualquier momento para abrir esta guía',
  },
  ja: {
    updateAvailable: '新しいアップデートがあります',
    updateRefresh: '更新する',
    installAppBtn: 'アプリをインストール',
    errorTitle: '予期しないエラーが発生しました',
    errorSubtitle:
      '不正なファイルや描画エラーからワークスペースを保護しました。Vault に保存されたローカルファイルは安全です。',
    errorReloadBtn: 'ワークスペースを再読み込み',
    errorTryAgainBtn: '復元を試みる',
    errorDetailsLabel: '技術的な詳細',
    largeFileTitle: '大容量ファイルを検出 (>250 MB)',
    largeFileBodySingle:
      '{name}（{size}）はデバイスメモリ内で処理されます。快適に動作させるため、不要なタブを閉じるか先にトリミングしてください。',
    largeFileBodyMulti:
      '{n} 件のファイルが 250 MB を超えています（最大: {name}、{size}）。ブラウザ処理は RAM を消費するため、1件ずつの処理を推奨します。',
    largeFileDismiss: '警告を閉じる',
    shareLinkBtn: 'リンクを共有',
    shareLinkCopied: 'コピーしました！',
    shareLinkToast: 'コピーしました！https://droppress.vercel.app',
    reportBugBtn: 'バグ報告 / 機能リクエスト',
    shortcutCommand: 'クイックコマンドバーを開く',
    shortcutCheatSheet: 'キーボードショートカットを表示',
    shortcutsFooterHint: 'いつでも ? キーでこの一覧を切り替えられます',
  },
  ko: {
    updateAvailable: '새 업데이트가 있습니다',
    updateRefresh: '새로고침',
    installAppBtn: '앱 설치',
    errorTitle: '예기치 않은 오류가 발생했습니다',
    errorSubtitle:
      '손상된 파일이나 렌더링 오류로부터 작업 공간을 보호했습니다. 보관함에 저장된 로컬 파일은 안전합니다.',
    errorReloadBtn: '작업 공간 다시 불러오기',
    errorTryAgainBtn: '복구 시도',
    errorDetailsLabel: '기술 세부 정보',
    largeFileTitle: '대용량 파일 감지 (>250 MB)',
    largeFileBodySingle:
      '{name} ({size}) 파일은 기기 메모리에서 처리됩니다. 원활한 속도를 위해 다른 탭을 닫거나 먼저 클립을 자르세요.',
    largeFileBodyMulti:
      '{n}개 파일이 250 MB를 초과합니다 (최대: {name}, {size}). 로컬 브라우저 처리는 RAM을 사용하므로 하나씩 처리하는 것을 권장합니다.',
    largeFileDismiss: '경고 닫기',
    shareLinkBtn: '링크 공유',
    shareLinkCopied: '복사됨!',
    shareLinkToast: '복사됨! https://droppress.vercel.app',
    reportBugBtn: '버그 신고 / 기능 요청',
    shortcutCommand: '빠른 명령 창 열기',
    shortcutCheatSheet: '키보드 단축키 보기',
    shortcutsFooterHint: '언제든 ? 키를 눌러 이 창을 열고 닫을 수 있습니다',
  },
  fr: {
    updateAvailable: 'Nouvelle mise à jour disponible',
    updateRefresh: 'Actualiser',
    installAppBtn: 'Installer l’app',
    errorTitle: 'Une erreur inattendue est survenue',
    errorSubtitle:
      'DropPress a protégé votre espace de travail. Vos fichiers enregistrés dans le Vault restent en sécurité sur cet appareil.',
    errorReloadBtn: 'Recharger l’espace',
    errorTryAgainBtn: 'Tenter une récupération',
    errorDetailsLabel: 'Détails techniques',
    largeFileTitle: 'Fichier volumineux détecté (>250 Mo)',
    largeFileBodySingle:
      '{name} ({size}) sera traité en mémoire locale. Fermez les onglets inutiles ou découpez le clip pour plus de fluidité.',
    largeFileBodyMulti:
      '{n} fichiers dépassent 250 Mo (plus grand : {name}, {size}). Le traitement local utilise la RAM — traitez-les un par un.',
    largeFileDismiss: 'Masquer l’avertissement',
    shareLinkBtn: 'Partager le lien',
    shareLinkCopied: 'Copié !',
    shareLinkToast: 'Copié ! https://droppress.vercel.app',
    reportBugBtn: 'Signaler un bug / Suggérer',
    shortcutCommand: 'Ouvrir la barre de commandes',
    shortcutCheatSheet: 'Afficher les raccourcis clavier',
    shortcutsFooterHint: 'Appuyez sur ? à tout moment pour afficher cette aide',
  },
  de: {
    updateAvailable: 'Neues Update verfügbar',
    updateRefresh: 'Aktualisieren',
    installAppBtn: 'App installieren',
    errorTitle: 'Ein unerwarteter Fehler ist aufgetreten',
    errorSubtitle:
      'DropPress hat deinen Arbeitsbereich vor einer fehlerhaften Datei geschützt. Deine Vault-Dateien sind lokal sicher gespeichert.',
    errorReloadBtn: 'Workspace neu laden',
    errorTryAgainBtn: 'Wiederherstellen',
    errorDetailsLabel: 'Technische Details',
    largeFileTitle: 'Große Datei erkannt (>250 MB)',
    largeFileBodySingle:
      '{name} ({size}) wird im Gerätespeicher verarbeitet. Schließe für bessere Leistung unnötige Tabs oder kürze den Clip zuerst.',
    largeFileBodyMulti:
      '{n} Dateien überschreiten 250 MB (größte: {name}, {size}). Lokale Verarbeitung nutzt RAM — am besten einzeln verarbeiten.',
    largeFileDismiss: 'Hinweis schließen',
    shareLinkBtn: 'Link teilen',
    shareLinkCopied: 'Kopiert!',
    shareLinkToast: 'Kopiert! https://droppress.vercel.app',
    reportBugBtn: 'Fehler melden / Wunsch',
    shortcutCommand: 'Schnellbefehlsleiste öffnen',
    shortcutCheatSheet: 'Tastenkürzel anzeigen',
    shortcutsFooterHint: 'Drücke jederzeit ?, um diese Übersicht umzuschalten',
  },
};
