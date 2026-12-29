export type SupportedLocale = 'en' | 'tl' | 'zh' | 'es' | 'ja' | 'ko' | 'fr' | 'de';
export type LocalePreference = 'auto' | SupportedLocale;

export const LOCALE_STORAGE_KEY = 'droppress.locale.v1';

export const LOCALE_META: Record<SupportedLocale, { label: string; nativeLabel: string }> = {
  en: { label: 'English', nativeLabel: 'English' },
  tl: { label: 'Tagalog', nativeLabel: 'Tagalog / Filipino' },
  zh: { label: 'Chinese', nativeLabel: '简体中文' },
  es: { label: 'Spanish', nativeLabel: 'Español' },
  ja: { label: 'Japanese', nativeLabel: '日本語' },
  ko: { label: 'Korean', nativeLabel: '한국어' },
  fr: { label: 'French', nativeLabel: 'Français' },
  de: { label: 'German', nativeLabel: 'Deutsch' },
};

export interface Translations {
  // Nav & chrome
  navMedia: string;
  navPhoto: string;
  navDesign: string;
  navWorkspace: string;
  navAudio: string;
  navMath: string;
  navForms: string;
  navPdf: string;
  navText: string;
  navCode: string;
  navUtils: string;
  navPresets: string;
  navShortcuts: string;
  unlockPro: string;
  proActive: string;
  localOnly: string;
  offlineReady: string;
  freeVsPro: string;
  installApp: string;
  installTitle: string;
  installIosStep1: string;
  installIosShare: string;
  installIosStep2: string;
  installIosHome: string;
  installIosStep3: string;
  langAuto: string;
  dismissMessage: string;
  ariaPrimaryNav: string;
  ariaUtilityTools: string;
  ariaLanguage: string;

  // Empty dropzone
  heroTitle: string;
  heroTitleActive: string;
  heroSubtitle: string;
  chooseFiles: string;
  mergePdfs: string;
  pasteHint: string;
  privacyLine: string;
  targetPreset: string;

  // Queue & actions
  addFiles: string;
  clear: string;
  save: string;
  saveOutput: string;
  compare: string;
  processFile: string;
  processFiles: string;
  mergeNPdfs: string;
  stopProcessing: string;
  downloadZip: string;
  downloadZipCount: string;
  fileOne: string;
  fileMany: string;
  totalSize: string;
  pageOne: string;
  pageMany: string;
  detectedSuffix: string;
  kindImage: string;
  kindPdf: string;
  kindVideo: string;
  kindGif: string;
  kindUnsupported: string;

  // Inspector panel
  inspectorImage: string;
  inspectorPdf: string;
  inspectorVideo: string;
  outputFormat: string;
  avifFallbackHint: string;
  quality: string;
  maxDimension: string;
  origDim: string;
  maxFileSizeMb: string;
  customPro: string;
  optionalPlaceholder: string;
  stripExifTitle: string;
  stripExifDesc: string;
  stripExifDetectedOne: string;
  stripExifDetectedMany: string;
  bgRemovalTitle: string;
  solidColor: string;
  aiCutout: string;
  pdfOperation: string;
  pdfModeOptimize: string;
  pdfModeMerge: string;
  pdfModeSplit: string;
  pdfModeBurst: string;
  pageRange: string;
  pageRangePlaceholder: string;
  pageRangeHelp: string;
  pdfMergeNeedTwo: string;
  pdfMergeFreeLimit: string;
  pdfMergeReady: string;
  stripPdfMeta: string;
  stripPdfMetaDesc: string;
  targetSizeMb: string;
  resolutionCap: string;
  autoOption: string;
  muteAudio: string;
  muteAudioDesc: string;
  twoPassPlan: string;
  pass1Budget: string;
  pass2Encode: string;
  sourceAlreadyFits: string;
  warnVeryTight: string;
  warnHeavyComp: string;
  extractKeyframe: string;
  unlockUnlimitedMerge: string;

  // Built-in preset descriptions
  presetDiscord10Desc: string;
  presetDiscord25Desc: string;
  presetEmail20Desc: string;
  presetWebp80Desc: string;
  presetAvif65Desc: string;
  presetCleanJpegName: string;
  presetCleanJpegDesc: string;

  // Tool titles & subtitles
  mediaTitle: string;
  mediaSub: string;
  pdfTitle: string;
  pdfSub: string;
  textTitle: string;
  textSub: string;
  codeTitle: string;
  codeSub: string;
  utilsTitle: string;
  utilsSub: string;

  // Common tool labels
  proBadge: string;
  unlockWithPro: string;
  unlock: string;
  copy: string;
  copied: string;
  download: string;
  apply: string;
  reset: string;
  removeBgSolid: string;
  removeBgAi: string;
  rotatePages: string;
  pdfEditor: string;
  addWatermark: string;
  addTextAnnotation: string;
  addSignature: string;
  wordCount: string;
  charCount: string;
  readTime: string;
  detectedLang: string;
  enhanceText: string;
  formatCode: string;
  minifyCode: string;
  autoFixCode: string;
  diffChecker: string;
  converter: string;
  qrGenerator: string;
  passwordGen: string;
  hashVerifier: string;
  batchQr: string;
  generate: string;
  verify: string;

  // PDF Toolkit
  pdfSplitRangeTab: string;
  pdfQueuedSummary: string;
  pdfFreeLimitHint: string;
  pdfAddPdfs: string;
  pdfChooseToMerge: string;
  pdfSelectPdf: string;
  pdfExtractPages: string;
  pdfDocLoaded: string;
  pdfLoadToExtract: string;
  pdfOpenToEdit: string;
  pdfOpenToEditSub: string;
  pdfRotateAll: string;
  pdfReplace: string;
  pdfWatermarkPlaceholder: string;
  pdfAnnotationPlaceholder: string;
  pdfPageShort: string;
  pdfUseDrawing: string;
  pdfUploadPng: string;
  pdfStampReady: string;
  pdfFlattenCompress: string;
  pdfExporting: string;
  pdfExportEdited: string;
  pdfKeepOnePage: string;
  pdfNeedTwoToMerge: string;
  pdfLoadedToast: string;
  pdfSigReadyToast: string;
  pdfMergedToast: string;
  pdfSplitSavedToast: string;

  // Text Enhancer
  textPlaceholder: string;
  caseAndWhitespace: string;
  caseTitle: string;
  caseSentence: string;
  cleanWhitespace: string;
  findAndReplace: string;
  regexPatternPlaceholder: string;
  replaceWithPlaceholder: string;
  offlineNlpSuffix: string;
  enhancePolish: string;
  enhanceConcise: string;
  enhanceProfessional: string;
  enhanceSummarize: string;
  enhanceBullets: string;
  langNoText: string;
  langEnglish: string;
  langEnglishDefault: string;
  langTagalog: string;
  langChinese: string;
  langSpanish: string;
  langJapanese: string;
  langKorean: string;
  langFrench: string;
  langGerman: string;
  textCleanedToast: string;
  textReplacedToast: string;
  textEnhancedToast: string;
  textInvalidRegex: string;

  // Code Studio
  codeFormatTab: string;
  codeEncodeTab: string;
  codeDiffProNotice: string;
  codeBase64Enc: string;
  codeBase64Dec: string;
  codeUrlEnc: string;
  codeUrlDec: string;
  codeDecodeJwt: string;
  codeOutputPlaceholder: string;
  codeAutoRepaired: string;
  codeRepairedToast: string;
  codeRepairFailed: string;
  codeSuccess: string;
  codeDecodeErr: string;
  codeConvertedLocally: string;
  codeConvertFailed: string;
  codeOrigSnippet: string;
  codeModSnippet: string;

  // Quick Utils
  qrUrlOrText: string;
  qrForeground: string;
  qrBackground: string;
  qrAddLogo: string;
  qrExportCsvZip: string;
  pwStrongTitle: string;
  pwLength: string;
  pwSymbols: string;
  pwGenerateBtn: string;
  uuidGenerateBtn: string;
  hashProNotice: string;
  hashChooseFile: string;
  hashCompareLabel: string;
  hashComparePlaceholder: string;
  hashMatchOk: string;
  hashMatchFail: string;
  hashComputedToast: string;
  qrNoValidRows: string;
  qrBatchGeneratedToast: string;

  // Modals: Pro, Compare, Presets, Shortcuts
  proModalTitleFree: string;
  proModalTitleActive: string;
  proModalSubFree: string;
  proModalSubActive: string;
  proVerifiedUnlocked: string;
  proSignatureValid: string;
  proEmailLabel: string;
  proOrderIdLabel: string;
  proIssuedDateLabel: string;
  proVerificationLabel: string;
  proVerificationValue: string;
  proRemoveLicense: string;
  proColCapability: string;
  proColFree: string;
  proColPro: string;
  proEnterKeyLabel: string;
  proVerifyHint: string;
  proVerifying: string;
  proVerifyUnlockBtn: string;
  proEmptyKeyError: string;
  proVerifyFailed: string;
  proFeatImg: string;
  proFeatImgFree: string;
  proFeatImgPro: string;
  proFeatZip: string;
  proFeatZipPro: string;
  proFeatPdfMerge: string;
  proFeatPdfMergeFree: string;
  proFeatPdfMergePro: string;
  proFeatPdfSplit: string;
  proFeatPdfSplitFree: string;
  proFeatPdfSplitPro: string;
  proFeatVideo: string;
  proFeatVideoFree: string;
  proFeatVideoPro: string;
  proFeatExif: string;
  proFeatExifFree: string;
  proFeatExifPro: string;
  proFeatPresets: string;
  proFeatPresetsFree: string;
  proFeatPresetsPro: string;
  proFeatSuite: string;
  proFeatSuiteFree: string;
  proFeatSuitePro: string;

  paywallHeadline: string;
  paywallSub: string;
  paywallFeat1Title: string;
  paywallFeat1Desc: string;
  paywallFeat2Title: string;
  paywallFeat2Desc: string;
  paywallFeat3Title: string;
  paywallFeat3Desc: string;
  paywallFeat4Title: string;
  paywallFeat4Desc: string;
  paywallBestValue: string;
  paywallLifetimeTitle: string;
  paywallLifetimeSub: string;
  paywallLifetimeUnit: string;
  paywallMonthlyTitle: string;
  paywallMonthlySub: string;
  paywallMonthlyUnit: string;
  paywallCtaLifetime: string;
  paywallCtaMonthly: string;
  paywallTrustLine: string;
  paywallAlreadyPurchased: string;
  paywallActivateBtn: string;
  paywallAriaPlans: string;

  compareOriginal: string;
  compareOutput: string;

  presetsSaveCurrent: string;
  presetsNamePlaceholder: string;
  presetsCatImage: string;
  presetsCatVideo: string;
  presetsCatBoth: string;
  presetsSavedHeading: string;
  presetsBuiltInHeading: string;
  presetsNameRequired: string;
  presetsSaveError: string;
  presetsSummaryLine: string;
  presetsStripExifTag: string;

  shortcutsTitle: string;
  shortcutPaste: string;
  shortcutProcess: string;
  shortcutOpen: string;
  shortcutPro: string;
  shortcutEsc: string;

  // App toasts & errors
  toastUnsupported: string;
  toastUnsupportedFlagged: string;
  toastAppliedPreset: string;
  toastBundledZip: string;
  toastZipFailed: string;
  toastSavedKeyframe: string;
  toastKeyframeFailed: string;
  toastSolidBgErased: string;
  toastBgEraseFailed: string;
  toastAiInit: string;
  toastAiSaved: string;
  toastAiUnavailable: string;
  toastAiFailed: string;
  toastCanceled: string;
  toastMergedPdfs: string;
  toastMergeFailed: string;
  toastFreeSingleFile: string;
  toastProcessingFailed: string;
  toastFinishedFiles: string;
  toastPastedFiles: string;
  toastProUnlocked: string;
  toastLicenseRemoved: string;
  toastSavedPreset: string;

  // Video & GIF Shrinker mode
  navVideo: string;
  videoTitle: string;
  videoSub: string;
  videoDropPrompt: string;
  videoDropSub: string;
  videoTrimTitle: string;
  videoTrimStart: string;
  videoTrimEnd: string;
  videoClipDuration: string;
  videoShrinkBtn: string;
  videoShrinking: string;
  videoTargetCustom: string;
  videoFpsCap: string;
  videoSaveFrame: string;
  videoReadyToast: string;
  videoReplaceFile: string;

  // Command Palette (Ctrl+K / Cmd+K)
  cmdPlaceholder: string;
  cmdOpenPalette: string;
  cmdEmpty: string;
  cmdGroupModes: string;
  cmdGroupPresets: string;
  cmdGroupActions: string;
  cmdActionFiles: string;
  cmdActionExif: string;
  cmdActionPro: string;
  cmdActionPresets: string;
  cmdActionShortcuts: string;
  cmdNavHint: string;
  cmdSelectHint: string;

  // Loupe comparison & anti-sharing license seats
  compareLoupe: string;
  compareSplit: string;
  compareLoupeHint: string;
  proDeviceUsageLabel: string;
  proDeviceNameLabel: string;
  proLemonCached: string;
  proDeactivateHint: string;

  // Toolbox & Web Directory
  navToolbox: string;
  toolboxTitle: string;
  toolboxSub: string;
  toolboxSearchPlaceholder: string;
  toolboxAllTab: string;
  toolboxCatFiles: string;
  toolboxCatDesign: string;
  toolboxCatDocs: string;
  toolboxCatAi: string;
  toolboxCatOps: string;
  toolboxCatDirectories: string;
  toolboxPinnedHeading: string;
  toolboxPinLimitFree: string;
  toolboxNoPins: string;
  toolboxPinAction: string;
  toolboxUnpinAction: string;
  toolboxPinLimitToast: string;
  toolboxOpenTool: string;
  toolboxEmptySearch: string;
  toolboxStacksHeading: string;
  toolboxLaunchStack: string;
  toolboxNewStack: string;
  toolboxAddCustom: string;
  toolboxExportJson: string;
  toolboxImportJson: string;
  toolboxCustomName: string;
  toolboxCustomUrl: string;
  toolboxCustomDesc: string;
  toolboxCustomTags: string;
  toolboxCustomCategory: string;
  toolboxSaveTool: string;
  toolboxInvalidUrl: string;
  toolboxStackName: string;
  toolboxStackPick: string;
  toolboxSaveStack: string;
  toolboxLaunchedToast: string;
  toolboxExportedToast: string;
  toolboxImportedToast: string;
  toolboxImportFailed: string;
  toolboxCustomAddedToast: string;
  toolboxStackSavedToast: string;
  toolboxPopupHint: string;

  // Smart Next Step chips
  nextStepsLabel: string;
  nextEditCapcut: string;
  nextRemoveUnscreen: string;
  nextSendWeTransfer: string;
  nextDesignCanva: string;
  nextCleanRemoveBg: string;
  nextSaveDrive: string;
  nextOrganizeNotion: string;
  nextStoreDropbox: string;

  // Open Public Beta mode
  betaPill: string;
  betaFooterLink: string;
  betaBadge: string;
  betaModalTitle: string;
  betaModalDesc: string;
  betaAllUnlocked: string;
  betaFeedbackBtn: string;
  betaSupporterToggle: string;
  betaTrustLine: string;
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}
