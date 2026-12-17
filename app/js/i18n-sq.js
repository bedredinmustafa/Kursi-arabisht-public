/**
 * Kursi Arabisht — Tekstet e Ndërfaqes (Rreptësisht vetëm Shqip)
 * ---------------------------------------------------------------------------
 * Asnjë fjalë në anglisht nuk lejohet në ndërfaqen e përdoruesit.
 */

export const SQ = {
  appTitle: "Kursi Arabisht — Kartelat",
  headerTitle: "KARTELAT • ARABISHT – SHQIP",

  // Navigimi kryesor (3 skeda të pastra)
  navHome: "Kryefaqja",
  navStudy: "Studim",
  navDictionary: "Fjalori",
  navProgress: "Progresi",
  btnBack: "Mbrapa",
  btnBackToHub: "Kthehu te Kryefaqja",
  btnBackToProgress: "Kthehu te Progresi",

  // Tema
  themeDarkLabel: "Kalo në pamjen e ndritshme",
  themeLightLabel: "Kalo në pamjen e errët",

  // Hyrja dhe regjistrimi
  authBrandSubtitle: "Kartela mësimore të ilustruara",
  tabLogin: "Hyr",
  tabSignup: "Regjistrohu",
  fieldEmail: "Adresa e emailit",
  placeholderEmail: "emri@shembull.com",
  fieldPassword: "Fjalëkalimi",
  placeholderPassword: "Të paktën 6 karaktere",
  fieldPasswordConfirm: "Konfirmo fjalëkalimin",
  placeholderPasswordConfirm: "Shkruaj fjalëkalimin përsëri",
  fieldClassCode: "Kodi i klasës",
  placeholderClassCode: "Shkruaj kodin nga mësuesi",
  btnLogin: "Hyr në llogari",
  btnSignup: "Krijo llogarinë",
  btnForgotPassword: "Harrove fjalëkalimin?",
  btnBackToLogin: "Kthehu te hyrja",
  authPreviewLink: "Shiko një shembull kartele",
  authPreviewTitle: "Shembull kartele",
  authPreviewPrompt: "Çfarë do të thotë kjo fjalë?",
  authPreviewFlip: "Shfaq përgjigjen ↻",
  authPreviewFlipBack: "Shiko anën arabisht ↻",
  authPreviewClose: "Mbyll",
  forgotTitle: "Rivendos fjalëkalimin",
  forgotDesc: "Shkruaj adresën e emailit dhe do të të dërgojmë lidhjen për ndërrimin e fjalëkalimit.",
  btnSendReset: "Dërgo lidhjen e rivendosjes",
  resetSentMsg: "Nëse kjo adresë ekziston, lidhja për rivendosjen e fjalëkalimit u dërgua në emailin tënd. Kontrollo edhe dosjen e postës së padëshiruar.",
  signupSuccessTitle: "Kontrollo emailin tënd",
  signupSuccessMsg: "Të dërguam një email konfirmimi. Kliko lidhjen në email për të aktivizuar llogarinë dhe më pas hyr këtu.",
  btnResendConfirmation: "Ridërgo emailin e konfirmimit",
  resendSentMsg: "Emaili i konfirmimit u ridërgua me sukses.",
  recoveryTitle: "Vendos fjalëkalimin e ri",
  recoveryDesc: "Zgjidh një fjalëkalim të ri për llogarinë tënde.",
  btnSaveNewPassword: "Ruaj fjalëkalimin e ri",
  recoverySuccessMsg: "Fjalëkalimi u ndryshua me sukses. Tani mund të vazhdosh studimin.",
  btnLogout: "Dil",

  // Konfigurimi
  setupRequiredTitle: "Aplikacioni pret konfigurimin",
  setupRequiredBody: "Për të aktivizuar llogaritë dhe sinkronizimin në pajisje të ndryshme, vendosni të dhënat e Supabase te skedari config.js sipas udhëzuesit në shqip.",
  btnOpenLocalPreview: "Hap parashikimin lokal (provë)",
  demoBannerText: "Modaliteti provë lokal (progresi ruhet vetëm në këtë pajisje)",

  // Profilet e nxënësve & Kopshti Familjar
  profilesTitle: "Kush po studion sot?",
  profilesSubtitle: "Zgjidh profilin tënd ose shto një nxënës tjetër në këtë llogari.",
  profilesFirstTitle: "Krijo profilin e parë të nxënësit",
  profilesFirstSubtitle: "Çdo profil ruan veçmas progresin e fjalëve dhe serinë e studimit.",
  btnAddProfile: "Shto profil",
  btnSwitchProfile: "Ndërro profilin",
  btnEditProfile: "Ndrysho",
  btnDeleteProfile: "Fshi",
  profileNameLabel: "Emri i nxënësit",
  profileNamePlaceholder: "p.sh. Arta, Beni, Familja...",
  profileColorLabel: "Ngjyra dalluese",
  btnSaveProfile: "Ruaj profilin",
  btnCancel: "Anulo",
  profileDeleteConfirm: "A je i sigurt që dëshiron të fshish këtë profil? I gjithë progresi i këtij profili do të fshihet përgjithmonë.",
  profileLimitReached: "Ke arritur kufirin prej 6 profilesh për këtë llogari.",
  profileStatsSummary: (learned, due) => `${learned} të mësuara • ${due} për përsëritje`,
  familyGardenTitle: "Dega e Familjes",
  familyGardenEmpty: "Filloni një sesion këtë javë për të çelur gjethen e parë.",
  familyGardenSummary: (reviews, days) =>
    `Këtë javë familja juaj përsëriti ${reviews} fjalë në ${days === 1 ? "1 ditë" : `${days} ditë`}`,
  familyStripShort: (days, reviews) =>
    days > 0
      ? `Familja këtë javë: ${days}/7 ditë · ${reviews} përsëritje`
      : "Familja këtë javë: 0/7 ditë",
  homeProfileGreeting: (name) => `Përshëndetje, ${name}`,

  // Ligjërata e javës & Qendra Kryefaqja
  weeklyBadge: "Këtë javë në klasë",
  weeklyProgress: (learned, total) => `${learned} nga ${total} fjalë të mësuara`,
  btnStartWeekly: "Fillo ligjëratën e javës",
  btnStartWeeklyShort: "Fillo",
  btnStartWithCount: (n) => (n === 1 ? "Fillo me 1 kartelë" : `Fillo me ${n} kartela`),
  btnPracticeWithCount: (n) => (n === 1 ? "Ushtro 1 kartelë" : `Ushtro ${n} kartela`),
  btnWarmupAudio: "Dëgjo",
  btnWarmupAudioTitle: "Dëgjo ligjëratën e javës me zë",
  dailyHeroEyebrow: "KARTELA • PËRSËRITJA E DITËS",
  dailyHeroTitle: "Përsëritja e ditës",
  dailyHeroSub: (due, fresh, sessionCount) => {
    if (due > 0 && fresh > 0) return `${due} për përsëritje • +${fresh} të reja`;
    if (due > 0) return due === 1 ? "1 kartelë për përsëritje" : `${due} kartela për përsëritje`;
    if (fresh > 0) {
      if (sessionCount && sessionCount < fresh) {
        return `Sesioni i radhës: ${sessionCount} kartela (nga ${fresh} të reja)`;
      }
      return fresh === 1 ? "1 fjalë e re për të mësuar" : `${fresh} fjalë të reja për të mësuar`;
    }
    return "Të gjitha kartelat për sot u kryen";
  },
  dailyHeroEmptyFilterTitle: "Asnjë fjalë me këtë filtër",
  dailyHeroEmptyFilterSub: (filterName) => `Filtri “${filterName}” nuk ka ende fjalë.`,
  btnClearFilterAndStart: (n) =>
    n > 0
      ? `Hiq filtrin dhe fillo ${n === 1 ? "1 kartelë" : `${n} kartela`}`
      : "Pastro filtrat",
  dueQuietStrip: (n) =>
    n === 1 ? "Ke edhe 1 kartelë të skaduar për përsëritje" : `Ke edhe ${n} kartela të skaduara për përsëritje`,
  nextReviewHeading: "Përsëritja e radhës",
  nextReviewLine: (whenLabel, count) =>
    `${whenLabel} · ${count === 1 ? "1 fjalë" : `${count} fjalë`}`,
  desktopStudiedToday: (leximi, shqip) => `Sot ushtrove ${leximi} · ${shqip}`,
  desktopNoReviewsYet: "Orari i përsëritjes krijohet automatikisht sapo të vlerësosh fjalën e parë.",
  desktopOtherCardsTitle: "Kartela të tjera",
  desktopOtherCardsSub: (n) =>
    n === 1 ? "1 fjalë e re në fjalor" : `${n} fjalë të reja në fjalor`,
  desktopRailScope: "Fokusi i sesionit",
  desktopRailNoteTitle: "Shënim personal",
  desktopRailShortcutsTitle: "Shkurtore tastiere",
  keySpace: "Hapësirë",
  keyFlip: "Rrotullo",
  keyAudio: "Dëgjo",
  keySlow: "0.75× Ngadalë",
  dailyHeroDoneTitle: "Përsëritja e ditës u krye",
  dailyHeroDoneSub: "Ushtro fjalët me qetësi pa ndryshuar orarin",
  dailyHeroCta: "Fillo kartelat",
  dailyHeroCtaFree: "Ushtro të gjitha",
  hubModesHeading: "Mënyra të tjera ushtrimi",
  modeListeningSub: "Ushtrim vetëm me zë",
  modeQuizSub: "Zgjedhje me 4 opsione",
  modeMatchSub: "Lidh fjalët me qetësi",
  modeCommuteSub: "Për ecje dhe rrugë",
  filterScopeAll: "Të gjitha fjalët",
  filterSheetTitle: "Filtro fjalët",
  filterQuickTitle: "Zgjedhje të shpejta",
  filterCurriculumTitle: "Njësitë dhe ligjëratat",
  filterCategoryTitle: "Kategoria",
  filterAllInUnit: "Të gjitha në këtë njësi",
  filterApplyBtn: (n) => (n === 1 ? "Zbato (1 fjalë)" : `Zbato (${n} fjalë)`),
  wordCountShort: (n) => (n === 1 ? "1 fjalë" : `${n} fjalë`),
  shuffledTag: "Përzier",
  badgeNewest: "E re",

  // Statistikat
  statDueLabel: "Për përsëritje",
  statLearnedLabel: "Fjalë të mësuara",
  statStreakLabel: "Seria e studimit",
  streakDays: (n) => (n === 1 ? "1 ditë" : `${n} ditë`),
  newWordsHint: (n) => `+${n} të reja`,

  // Modalitetet e studimit
  modeCards: "Kartela",
  modeQuiz: "Kuiz",
  modeListening: "Dëgjim",
  modeMatch: "Çiftet",
  btnCommute: "Dëgjo & Përsërit",

  // Filtrat
  filterAllUnits: "Të gjitha njësitë",
  filterAllLectures: "Të gjitha ligjëratat",
  filterAllCategories: "Të gjitha kategoritë",
  filterSmartAll: "Të gjitha fjalët",
  filterSmartStarred: "★ Të ruajturat",
  filterSmartHard: "Fjalët e vështira",
  btnShuffle: "Përziej",
  btnFiltersToggle: "Filtrat",

  // Cilësimet e studimit (Popover)
  settingsLabel: "Cilësimet e studimit",
  settingTashkeel: "Zanoret (تَشْكِيل)",
  tashkeelFull: "Të plota",
  tashkeelNone: "Pa zanore",
  settingLeximi: "Shqiptimi (Leximi)",
  leximiAlways: "Gjithmonë",
  leximiPeek: "Prek për ta parë",
  leximiHidden: "Fshehur",
  settingDirection: "Drejtimi i kartelës",
  dirArToSq: "Arabisht → Shqip",
  dirSqToAr: "Shqip → Arabisht",
  settingAutoAudio: "Luaj zërin automatikisht",
  btnYes: "Po",
  btnNo: "Jo",

  // Audio & Kaligrafia & Shënimi
  btnPlayAudio: "Dëgjo",
  btnPlayAudioLabel: "Dëgjo shqiptimin",
  btnPlaySlow: "0.75× Ngadalë",
  btnMuteToggle: "Zëri automatik",
  btnStarAdd: "Ruaj fjalën",
  btnStarRemove: "Hiq nga të ruajturat",
  btnTraceOpen: "Shkruaj",
  traceTitle: "Fletorja e kaligrafisë",
  traceHideGuide: "Fshih udhëzuesin",
  traceShowGuide: "Shfaq udhëzuesin",
  traceClear: "Pastro",
  traceClose: "Mbyll",
  notePlaceholder: "Shto shënimin tënd personal...",
  noteSaved: "Shënimi u ruajt",
  leximiPeekHint: "Prek për të parë shqiptimin",
  listeningFrontPrompt: "Dëgjo fjalën dhe kujto kuptimin",
  freePracticeBadge: "Ushtrim i lirë • Nuk ndryshon orarin e përsëritjes",

  // Kartela & Zhbëj & Paneli i fokusit
  cardTapHint: "Prek kartelën ↻",
  btnRevealAnswer: "Shfaq përgjigjen ↻",
  btnRepeat: "Përsërit",
  btnKnow: "E di",
  btnUndo: "Zhbëj",
  btnUndoLastRating: "Zhbëj vlerësimin e fundit",
  btnToolsTitle: "Shkruaj dhe shënim",
  toolsTabTrace: "Shkruaj",
  toolsTabNote: "Shënim",
  noteCardHint: "Shënim personal",
  noteHelperText: "Shkruaj një lidhje apo kujtesë të shkurtër për këtë fjalë. Ruhet automatikisht.",
  matchProgressText: (done, total) => `${done} / ${total} çifte të lidhura`,
  toastKnown: (intervalText) => `E di! Përsëritja e radhës: ${intervalText}`,
  toastKnownFree: "E di! (Ushtrim i lirë)",
  toastRepeat: "Do të shfaqet sërish në këtë sesion",
  toastUndone: "Veprimi i fundit u zhbë",
  toastPendingSync: "U ruajt lokalisht — do të sinkronizohet sapo të kthehet interneti",
  toastSyncFlushed: "Progresi i ruajtur lokalisht u sinkronizua me sukses",
  keyboardHint: "Hapësirë: rrotullo • ← Përsërit • → E di • R: zëri • Z: zhbëj • Esc: mbrapa",
  offlineCopyNotice: "Po përdoret kopja e fundit e ruajtur e fjalorit.",

  // Skeda Progresi & Pema ime
  progressOverallTitle: "Zotërimi i fjalorit",
  treeTitle: "Pema ime",
  treeSubtitle: (practised, mastered) =>
    `${practised === 1 ? "1 fjalë e ushtruar" : `${practised} fjalë të ushtruara`} · ${mastered} të zotëruara`,
  treeFirstWordHint: "Filloni sesionin e parë për të çelur gjethen e parë në pemën tuaj.",
  treeLegendBud: "Të nisura",
  treeLegendLearning: "Në mësim",
  treeLegendMastered: "Të zotëruara",
  treeLegendNew: "Të reja",
  btnViewBranches: "Shiko degët",
  progressLecturesTitle: "Përvetësimi sipas ligjëratave",
  progressSmartTitle: "Ushtrime të shpejta",
  progressStarredTitle: "Të ruajturat",
  progressHardTitle: "Fjalët e vështira",
  streakGraceNote: "Përfshin 1 ditë pushimi në javë",
  btnPracticeShort: "Ushtro",
  btnReviewDueCount: (n) => (n === 1 ? "Përsërit 1" : `Përsërit ${n}`),
  btnLearnNewCount: (n) => (n === 1 ? "Mëso 1" : `Mëso ${n}`),
  btnLogoutAccount: "Dil nga llogaria",

  // Kuiz & Lidh Çiftet
  quizPrompt: "Zgjidh përkthimin e saktë",
  quizListeningPrompt: "Dëgjo dhe zgjidh kuptimin e saktë",
  quizNext: "Pyetja tjetër →",
  quizCorrectMsg: "Saktë!",
  quizWrongHeading: "Përgjigjja e saktë",
  quizWrongRetryNote: "Do ta provosh sërish në fund.",
  quizWrongMsg: (ans) => `Përgjigjja e saktë: ${ans}`,
  quizDoneTitle: "Kuizi u përfundua!",
  quizRetryDoneTitle: "Rishikimi u përfundua!",
  quizScoreText: (ok, total) => `${ok} nga ${total} përgjigje të sakta në herën e parë`,
  quizRetryRecoveredText: (ok, total) => `Në rishikim: ${ok} nga ${total} të sakta`,
  btnRetryMissedQuiz: (n) => (n === 1 ? "Përsërit 1 fjalë të gabuar" : `Përsërit ${n} fjalët e gabuara`),
  btnNewQuiz: "Kuiz i ri",
  matchTitle: "Lidh fjalët me kuptimin e tyre",
  matchSubtitle: "Prek një fjalë arabisht dhe pastaj përkthimin e saj në shqip.",
  matchRoundDone: "Të gjitha çiftet u lidhën me sukses!",
  btnNextMatch: "Raundi tjetër",
  notEnoughWordsQuiz: "Duhen të paktën 4 fjalë me këta filtra për kuizin.",

  // Dëgjo & Përsërit (Commute)
  commuteTitle: "Dëgjo & Përsërit",
  commuteSubtitle: "Dëgjo fjalën, përsërite me zë gjatë pauzës, pastaj dëgjoje përsëri.",
  commutePhasePrompt: "Thuaje me zë në arabisht...",
  commutePhaseSpeak: "Dëgjo dhe përsërit...",
  commuteStart: "Fillo dëgjimin",
  commutePause: "Pauzë",
  commuteResume: "Vazhdo",
  commuteStop: "Mbyll",

  // Fjalori (Kërkimi & Printimi)
  dictSearchPlaceholder: "Kërko shqip, arabisht ose lexim (p.sh. dars, mësim)...",
  dictCount: (shown, total) => `${shown} nga ${total} fjalë`,
  dictEmpty: "Nuk u gjet asnjë fjalë me këtë kërkim.",
  dictEmptyFilterTitle: (filterLabel) => `Asnjë rezultat te ${filterLabel.toLowerCase()}`,
  dictEmptyFoundOutside: (query, count) =>
    `“${query}” gjendet në fjalor (${count === 1 ? "1 rezultat" : `${count} rezultate`} jashtë këtij filtri).`,
  btnDictShowInAll: "Shfaq rezultatin në fjalor",
  btnDictClearAll: "Pastro kërkimin dhe filtrat",
  dictSearchTip: "Këshillë: Mund të kërkosh edhe me shqiptim (p.sh. “dars” ose “mësim”).",
  btnPrintLecture: "Printo fletën",
  dictFilterAll: "Të gjitha",
  dictFilterStarred: "★ Të ruajturat",
  dictFilterHard: "Të vështira",
  dictFilterCognates: "✦ Lidhje me shqipen",
  dictFilterLearned: "Të mësuara",
  dictFilterNew: "Të reja",
  masteryNew: "E re",
  masteryLearning: "Në mësim",
  masteryMastered: "E zotëruar",

  // Gjendjet e sesionit
  emptyFilterTitle: "Këtu nuk ka ende fjalë.",
  emptyFilterSub: (filterName) =>
    `Filtri “${filterName}” është aktiv. Mund të ushtrohesh me fjalë të tjera.`,
  btnChangeFilters: "Ndrysho filtrat",
  emptyQueueTitle: "Të gjitha kartelat për sot u kryen!",
  emptyQueueSubtitle: "Nuk ka kartela të tjera për përsëritje me këta filtra tani.",
  emptyQueueNextReview: (whenLabel, count) =>
    `Përsëritja e radhës: ${whenLabel} (${count === 1 ? "1 fjalë" : `${count} fjalë`}).`,
  sessionDoneTitle: "Sesioni u përfundua!",
  sessionDoneFirstLeaf: "Gjethja e sotme u ndez!",
  sessionDoneSubtitle: (count) =>
    count === 1 ? "Sot kujtove 1 fjalë. Progresi u ruajt." : `Punë e shkëlqyer! U kryen ${count} fjalë dhe progresi u ruajt.`,
  sessionStatKnown: "E di (të kujtuara)",
  sessionStatRepeat: "Përsërit (për rishikim)",
  sessionShowAllWords: (n) => `Shiko të gjitha (${n})`,
  sessionHideAllWords: "Mbyll listën",
  btnRepeatDifficult: "Përsërit fjalët e vështira",
  btnContinueNew: (n) => `Vazhdo me ${n} fjalë të reja`,
  btnRestartAll: "Ushtro përsëri (pa ndryshuar orarin)",
  btnResetFilters: "Pastro filtrat",

  // Validimet e formularëve
  errEmailRequired: "Shkruaj një adresë emaili të vlefshme.",
  errPasswordShort: "Fjalëkalimi duhet të ketë të paktën 6 karaktere.",
  errPasswordMismatch: "Fjalëkalimet nuk përputhen. Provo përsëri.",
  errClassCodeRequired: "Shkruaj kodin e klasës.",
  errProfileNameRequired: "Shkruaj emrin e profilit.",
  errGeneric: "Ndodhi një gabim i papritur. Provo përsëri pas pak.",
  errOffline: "Nuk ka lidhje me internetin. Kontrollo rrjetin dhe provo përsëri.",
};

export function translateAuthError(error) {
  const raw = String(error?.message ?? error ?? "").trim();
  const lower = raw.toLowerCase();

  if (!raw) return SQ.errGeneric;

  if (lower.includes("kodi i klasës") || lower.includes("maksimumi 6 profile")) {
    return raw;
  }

  if (lower.includes("invalid login credentials")) {
    return "Emaili ose fjalëkalimi nuk është i saktë.";
  }
  if (lower.includes("email not confirmed")) {
    return "Emaili nuk është konfirmuar ende. Kontrollo kutinë e emailit dhe kliko lidhjen e konfirmimit.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Ekziston tashmë një llogari me këtë adresë emaili. Provo të hysh.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak password")) {
    return "Fjalëkalimi duhet të ketë të paktën 6 karaktere.";
  }
  if (lower.includes("unable to validate email address") || lower.includes("invalid email")) {
    return "Adresa e emailit nuk është e vlefshme.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "Ke bërë shumë kërkesa brenda një kohe të shkurtër. Prit pak dhe provo përsëri.";
  }
  if (lower.includes("new password should be different")) {
    return "Fjalëkalimi i ri duhet të jetë i ndryshëm nga fjalëkalimi i mëparshëm.";
  }
  if (lower.includes("auth session missing") || lower.includes("expired")) {
    return "Lidhja ka skaduar. Kërko një lidhje të re.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return SQ.errOffline;
  }
  if (lower.includes("signup is disabled")) {
    return "Regjistrimi i llogarive të reja është çaktivizuar përkohësisht.";
  }

  return SQ.errGeneric;
}
