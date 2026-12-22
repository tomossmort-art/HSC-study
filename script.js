// ===== SAFE STORAGE HELPER =====
function safeLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

if (typeof pdfjsLib !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// ===== STORAGE KEYS (Preserves all existing user data) =====
const STORAGE_KEY = "essay_memoriser_srs_v2";
const SUBJECTS_KEY = "essay_memoriser_subjects_v1";
const SETS_KEY = "essay_memoriser_sets_v1";
const SUBSETS_KEY = "essay_memoriser_subsets_v1";
const HSC_KEY = "essay_memoriser_hsc_v1";
const HISTORY_KEY = "essay_memoriser_history_v1";
const NB_LINKS_KEY = "essay_memoriser_nb_links_v1";
const SYLLABUS_KEY = "essay_memoriser_syllabus_v1";
const MISTAKES_KEY = "essay_memoriser_mistakes_v1";
const THEME_KEY = "essay_memoriser_theme_v1";
const API_KEY_STORAGE = "essay_memoriser_gemini_key";
const API_MODEL_STORAGE = "essay_memoriser_gemini_model";
const DEFAULT_MODEL = "gemini-2.5-flash";

const DEFAULT_SUBJECTS = [
  "English Advanced",
  "Economics",
  "Legal Studies",
  "Geography",
  "Advanced Maths",
];

const NESA_VERB_GUIDES = {
  Explain: "Relate cause and effect; make the relationships between things evident; provide why and/or how.",
  Analyse: "Identify components and the relationship between them; draw out and relate implications.",
  Assess: "Make a judgement of value, quality, outcomes, results, or size.",
  Evaluate: "Make a judgement based on criteria; determine the value of.",
  "To what extent": "Establish a clear thesis judging the degree/limit of impact, supported by balanced evidence.",
  Discuss: "Identify issues and provide points for and/or against.",
  "Compare and contrast": "Show how things are similar AND different.",
};

let subjects = safeLoad(SUBJECTS_KEY, [...DEFAULT_SUBJECTS]);
if (!Array.isArray(subjects)) subjects = [...DEFAULT_SUBJECTS];

let subjectSets = safeLoad(SETS_KEY, {});
if (typeof subjectSets !== "object" || subjectSets === null) subjectSets = {};

let subjectSubSets = safeLoad(SUBSETS_KEY, {});
if (typeof subjectSubSets !== "object" || subjectSubSets === null) subjectSubSets = {};

let decks = safeLoad(STORAGE_KEY, []).map((d) => ({
  ...d,
  subject: d.subject || "General",
  set: d.set || "Uncategorised",
  subSet: d.subSet || "",
}));

let hscQuestions = safeLoad(HSC_KEY, []).map((h) => ({
  ...h,
  set: h.set || "Uncategorised",
  subSet: h.subSet || "",
  type: h.type || "short",
}));

let reviewHistory = safeLoad(HISTORY_KEY, []);
if (!Array.isArray(reviewHistory)) reviewHistory = [];

let notebookLinks = safeLoad(NB_LINKS_KEY, {});
if (typeof notebookLinks !== "object" || notebookLinks === null) notebookLinks = {};

let syllabusDots = safeLoad(SYLLABUS_KEY, []);
if (!Array.isArray(syllabusDots)) syllabusDots = [];

let mistakeLog = safeLoad(MISTAKES_KEY, []);
if (!Array.isArray(mistakeLog)) mistakeLog = [];

let activeTheme = localStorage.getItem(THEME_KEY) || "harness-dark";
document.documentElement.setAttribute("data-theme", activeTheme);

// UI State
let activeSubject = subjects[0] || "Economics";
let activeSetFilter = "All";
let activeSubSetFilter = "All";
let activeSubTab = "essays";
let openHscSetName = null;
let drillMissedOnly = false;
let missedMcqIds = new Set();
let editingDeckId = null;

// Focus Timer State
let focusRemaining = 1500;
let focusInterval = null;

// Essay Study State
let activeDeckId = null;
let studyQueue = [];
let currentCard = null;
let clozeSubMode = "all";
let currentClozeItems = [];
let activeClozeIdx = 0;
let originalBlocks = [];
let bankBlocks = [];
let selectedBlocks = [];
let vanishLevel = 25;
let vanishMaskIndices = new Set();
let currentAdaptPrompt = "";
const activeTimers = {};

// ===== DOM ELEMENTS =====
const views = {
  home: document.getElementById("homeView"),
  tracker: document.getElementById("trackerView"),
  subject: document.getElementById("subjectView"),
  editor: document.getElementById("editorView"),
  study: document.getElementById("studyView"),
};

const sidebar = document.getElementById("sidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const openSidebarBtn = document.getElementById("openSidebarBtn");
const closeSidebarBtn = document.getElementById("closeSidebarBtn");
const sidebarSubjectsList = document.getElementById("sidebarSubjectsList");
const sidebarDueBadge = document.getElementById("sidebarDueBadge");
const aiStatusDot = document.getElementById("aiStatusDot");
const aiStatusText = document.getElementById("aiStatusText");
const topbarBreadcrumb = document.getElementById("topbarBreadcrumb");
const topStreakStat = document.getElementById("topStreakStat");
const topDueStat = document.getElementById("topDueStat");

// Focus Timer
const focusPresetSelect = document.getElementById("focusPresetSelect");
const focusTimerDisplay = document.getElementById("focusTimerDisplay");
const focusTimerToggleBtn = document.getElementById("focusTimerToggleBtn");
const focusTimerResetBtn = document.getElementById("focusTimerResetBtn");

const homeBrandBtn = document.getElementById("homeBrandBtn");
const navHomeBtn = document.getElementById("navHomeBtn");
const navTrackerBtn = document.getElementById("navTrackerBtn");
const navSettingsBtn = document.getElementById("navSettingsBtn");
const navAddSubjectBtn = document.getElementById("navAddSubjectBtn");
const heroAddSubjectBtn = document.getElementById("heroAddSubjectBtn");

// Settings
const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const apiKeyInput = document.getElementById("apiKeyInput");
const apiModelInput = document.getElementById("apiModelInput");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const clearApiKeyBtn = document.getElementById("clearApiKeyBtn");
const exportBackupBtn = document.getElementById("exportBackupBtn");
const importBackupInput = document.getElementById("importBackupInput");
const settingsStatus = document.getElementById("settingsStatus");

// Home
const subjectPillarsGrid = document.getElementById("subjectPillarsGrid");
const totalDueStat = document.getElementById("totalDueStat");
const homeRetentionStat = document.getElementById("homeRetentionStat");
const homeStreakStat = document.getElementById("homeStreakStat");
const homeMistakesStat = document.getElementById("homeMistakesStat");

// Tracker
const backFromTrackerBtn = document.getElementById("backFromTrackerBtn");
const trackerRetentionVal = document.getElementById("trackerRetentionVal");
const trackerStreakVal = document.getElementById("trackerStreakVal");
const trackerMasteredVal = document.getElementById("trackerMasteredVal");
const trackerTotalReviewsVal = document.getElementById("trackerTotalReviewsVal");
const trackerSubjectFilter = document.getElementById("trackerSubjectFilter");
const trackerScheduleList = document.getElementById("trackerScheduleList");

// Subject Workspace
const subjectWorkspaceTitle = document.getElementById("subjectWorkspaceTitle");
const renameSubjectBtn = document.getElementById("renameSubjectBtn");
const deleteSubjectBtn = document.getElementById("deleteSubjectBtn");
const backToPillarsBtn = document.getElementById("backToPillarsBtn");
const openNotebookBtn = document.getElementById("openNotebookBtn");
const setNotebookUrlBtn = document.getElementById("setNotebookUrlBtn");
const setFilterBar = document.getElementById("setFilterBar");
const addSetBtn = document.getElementById("addSetBtn");
const subEssayCount = document.getElementById("subEssayCount");
const subHscCount = document.getElementById("subHscCount");
const subMistakeCount = document.getElementById("subMistakeCount");
const subjectStatusBanner = document.getElementById("subjectStatusBanner");
const newEssayInSubjectBtn = document.getElementById("newEssayInSubjectBtn");
const subjectEssaysContainer = document.getElementById("subjectEssaysContainer");

// Syllabus & Mistake Log
const syllabusDotInput = document.getElementById("syllabusDotInput");
const addSyllabusDotBtn = document.getElementById("addSyllabusDotBtn");
const syllabusList = document.getElementById("syllabusList");
const mistakeInput = document.getElementById("mistakeInput");
const addMistakeBtn = document.getElementById("addMistakeBtn");
const mistakesList = document.getElementById("mistakesList");

// Bottom Sub-set Picker
const bottomSubSetBar = document.getElementById("bottomSubSetBar");
const bottomSubSetLabel = document.getElementById("bottomSubSetLabel");
const subSetFilterBar = document.getElementById("subSetFilterBar");
const addSubSetBtn = document.getElementById("addSubSetBtn");

// Practice Generator & Sets
const hscGeneratorBox = document.getElementById("hscGeneratorBox");
const genType = document.getElementById("genType");
const genSetName = document.getElementById("genSetName");
const genSubSetName = document.getElementById("genSubSetName");
const genMarkRangeWrap = document.getElementById("genMarkRangeWrap");
const genMarkRange = document.getElementById("genMarkRange");
const genVerbWrap = document.getElementById("genVerbWrap");
const genVerb = document.getElementById("genVerb");
const genDifficulty = document.getElementById("genDifficulty");
const genCount = document.getElementById("genCount");
const genStimulusWrap = document.getElementById("genStimulusWrap");
const genStimulus = document.getElementById("genStimulus");
const genFocus = document.getElementById("genFocus");
const genContextFile = document.getElementById("genContextFile");
const genContextNotes = document.getElementById("genContextNotes");
const generateHscBtn = document.getElementById("generateHscBtn");
const hscSetsOverview = document.getElementById("hscSetsOverview");
const hscSetsGrid = document.getElementById("hscSetsGrid");
const hscActiveSetView = document.getElementById("hscActiveSetView");
const backToHscSetsBtn = document.getElementById("backToHscSetsBtn");
const activeHscSetTitle = document.getElementById("activeHscSetTitle");
const activeHscSetScore = document.getElementById("activeHscSetScore");
const drillMissedMcqBtn = document.getElementById("drillMissedMcqBtn");
const renameActiveHscSetBtn = document.getElementById("renameActiveHscSetBtn");
const resetMcqSetBtn = document.getElementById("resetMcqSetBtn");
const hscActiveQuestionsList = document.getElementById("hscActiveQuestionsList");

// Essay Editor
const editorHeading = document.getElementById("editorHeading");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const essayTitleInput = document.getElementById("essayTitle");
const essaySubjectSelect = document.getElementById("essaySubjectSelect");
const essaySetSelect = document.getElementById("essaySetSelect");
const addSetEditorBtn = document.getElementById("addSetEditorBtn");
const essaySubSetSelect = document.getElementById("essaySubSetSelect");
const addSubSetEditorBtn = document.getElementById("addSubSetEditorBtn");
const essayInput = document.getElementById("essayInput");
const editorWordCount = document.getElementById("editorWordCount");
const markClozeBtn = document.getElementById("markClozeBtn");
const autoClozeBtn = document.getElementById("autoClozeBtn");
const clearClozeTagsBtn = document.getElementById("clearClozeTagsBtn");
const saveEssayBtn = document.getElementById("saveEssayBtn");
const saveStatus = document.getElementById("saveStatus");

// Essay Study
const studyDeckSubject = document.getElementById("studyDeckSubject");
const studyDeckSet = document.getElementById("studyDeckSet");
const studyDeckTitle = document.getElementById("studyDeckTitle");
const studyProgress = document.getElementById("studyProgress");
const exitStudyBtn = document.getElementById("exitStudyBtn");
const flashcardBox = document.getElementById("flashcardBox");
const sessionCompleteBox = document.getElementById("sessionCompleteBox");
const backToSubjectCompleteBtn = document.getElementById("backToSubjectCompleteBtn");
const goToTrackerCompleteBtn = document.getElementById("goToTrackerCompleteBtn");
const studyAllAgainBtn = document.getElementById("studyAllAgainBtn");
const cardParaLabel = document.getElementById("cardParaLabel");

const clozeAllModeBtn = document.getElementById("clozeAllModeBtn");
const clozeOneModeBtn = document.getElementById("clozeOneModeBtn");
const oneByOneNav = document.getElementById("oneByOneNav");
const prevBlankBtn = document.getElementById("prevBlankBtn");
const nextBlankBtn = document.getElementById("nextBlankBtn");
const blankCounter = document.getElementById("blankCounter");
const clozeFeedbackBanner = document.getElementById("clozeFeedbackBanner");
const clozeDisplay = document.getElementById("clozeDisplay");
const checkClozeBtn = document.getElementById("checkClozeBtn");
const revealClozeBtn = document.getElementById("revealClozeBtn");
const resetClozeBtn = document.getElementById("resetClozeBtn");
const lenientModeCheckbox = document.getElementById("lenientMode");

const chunkSizeSelect = document.getElementById("chunkSizeSelect");
const checkRebuildBtn = document.getElementById("checkRebuildBtn");
const hintBlockBtn = document.getElementById("hintBlockBtn");
const resetRebuildBtn = document.getElementById("resetRebuildBtn");
const answerZone = document.getElementById("answerZone");
const bankZone = document.getElementById("bankZone");
const rebuildFeedback = document.getElementById("rebuildFeedback");

const initialsDisplay = document.getElementById("initialsDisplay");
const initialsRevealAllBtn = document.getElementById("initialsRevealAllBtn");
const initialsHideAllBtn = document.getElementById("initialsHideAllBtn");

const vanishDisplay = document.getElementById("vanishDisplay");
const vanishReshuffleBtn = document.getElementById("vanishReshuffleBtn");
const blindTypeInput = document.getElementById("blindTypeInput");
const checkBlindTypeBtn = document.getElementById("checkBlindTypeBtn");
const clearBlindTypeBtn = document.getElementById("clearBlindTypeBtn");
const blindTypeResult = document.getElementById("blindTypeResult");

const generateAdaptPromptBtn = document.getElementById("generateAdaptPromptBtn");
const adaptPromptText = document.getElementById("adaptPromptText");
const adaptResponseInput = document.getElementById("adaptResponseInput");
const gradeAdaptBtn = document.getElementById("gradeAdaptBtn");
const peekOriginalAdaptBtn = document.getElementById("peekOriginalAdaptBtn");
const adaptOriginalBox = document.getElementById("adaptOriginalBox");
const adaptFeedbackBox = document.getElementById("adaptFeedbackBox");

const timeHard = document.getElementById("timeHard");
const timeGood = document.getElementById("timeGood");
const timeEasy = document.getElementById("timeEasy");

// ===== HELPERS =====
function getSetsForSubject(subj) {
  if (!Array.isArray(subjectSets[subj])) subjectSets[subj] = [];
  return subjectSets[subj];
}

function ensureSetExists(subj, setName) {
  const clean = (setName || "Uncategorised").trim() || "Uncategorised";
  const list = getSetsForSubject(subj);
  if (!list.includes(clean)) list.push(clean);
  return clean;
}

function subSetKey(subj, setName) {
  return `${subj}::${setName}`;
}

function getSubSetsForSet(subj, setName) {
  const key = subSetKey(subj, setName);
  if (!Array.isArray(subjectSubSets[key])) subjectSubSets[key] = [];
  return subjectSubSets[key];
}

function ensureSubSetExists(subj, setName, subName) {
  const clean = (subName || "").trim();
  if (!clean || clean === "All") return "";
  const list = getSubSetsForSet(subj, setName);
  if (!list.includes(clean)) list.push(clean);
  return clean;
}

function populateSubSetSelect(selectEl, subj, setName, selectedVal) {
  const list = getSubSetsForSet(subj, setName);
  selectEl.innerHTML = `<option value="">-- No Sub-set --</option>`;
  list.forEach((sub) => {
    const opt = document.createElement("option");
    opt.value = sub;
    opt.textContent = sub;
    if (sub === selectedVal) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

function saveAll() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
  localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
  localStorage.setItem(SETS_KEY, JSON.stringify(subjectSets));
  localStorage.setItem(SUBSETS_KEY, JSON.stringify(subjectSubSets));
  localStorage.setItem(HSC_KEY, JSON.stringify(hscQuestions));
  localStorage.setItem(HISTORY_KEY, JSON.stringify(reviewHistory));
  localStorage.setItem(NB_LINKS_KEY, JSON.stringify(notebookLinks));
  localStorage.setItem(SYLLABUS_KEY, JSON.stringify(syllabusDots));
  localStorage.setItem(MISTAKES_KEY, JSON.stringify(mistakeLog));
}

function clearAllTimers() {
  Object.keys(activeTimers).forEach((k) => {
    clearInterval(activeTimers[k]);
    delete activeTimers[k];
  });
}

function closeMobileSidebar() {
  sidebar.classList.remove("open");
  sidebarBackdrop.classList.add("hidden");
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeText(str, lenient) {
  let clean = str.trim().replace(/\s+/g, " ");
  if (lenient) clean = clean.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, "");
  return clean;
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatInterval(days) {
  if (days < 1) return `${Math.round(days * 24)}h`;
  return `${Math.round(days)}d`;
}

function formatDueCountdown(dueMs) {
  const diff = dueMs - Date.now();
  if (diff <= 0) return "Due Now";
  const hrs = diff / 3600000;
  if (hrs < 24) return `In ${Math.max(1, Math.round(hrs))}h`;
  const days = Math.round(hrs / 24);
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function formatClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function setBanner(el, type, htmlContent) {
  if (!htmlContent) {
    el.className = "feedback-banner hidden";
    el.innerHTML = "";
    return;
  }
  el.className = `feedback-banner ${type}`;
  el.innerHTML = htmlContent;
}

function groupBySet(items) {
  const map = {};
  items.forEach((item) => {
    const s = item.set || "Uncategorised";
    if (!map[s]) map[s] = [];
    map[s].push(item);
  });
  return map;
}

// ===== GLOBAL FOCUS / EXAM TIMER =====
function updateFocusDisplay() {
  focusTimerDisplay.textContent = formatClock(focusRemaining);
}

focusPresetSelect.addEventListener("change", () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusRemaining = parseInt(focusPresetSelect.value, 10);
  focusTimerToggleBtn.textContent = "Start";
  updateFocusDisplay();
});

focusTimerToggleBtn.addEventListener("click", () => {
  if (focusInterval) {
    clearInterval(focusInterval);
    focusInterval = null;
    focusTimerToggleBtn.textContent = "Resume";
  } else {
    focusTimerToggleBtn.textContent = "Pause";
    focusInterval = setInterval(() => {
      if (focusRemaining > 0) {
        focusRemaining--;
        updateFocusDisplay();
      } else {
        clearInterval(focusInterval);
        focusInterval = null;
        focusTimerToggleBtn.textContent = "Done";
      }
    }, 1000);
  }
});

focusTimerResetBtn.addEventListener("click", () => {
  clearInterval(focusInterval);
  focusInterval = null;
  focusRemaining = parseInt(focusPresetSelect.value, 10);
  focusTimerToggleBtn.textContent = "Start";
  updateFocusDisplay();
});

// ===== CHROME & NAVIGATION =====
function updateChrome() {
  const now = Date.now();
  let totalDue = 0;
  decks.forEach((d) => { totalDue += d.cards.filter((c) => c.due <= now).length; });
  const streak = getStudyStreak();

  topDueStat.textContent = `${totalDue} due`;
  topStreakStat.textContent = `${streak}d streak`;

  if (totalDue > 0) {
    sidebarDueBadge.textContent = totalDue;
    sidebarDueBadge.classList.remove("hidden");
  } else {
    sidebarDueBadge.classList.add("hidden");
  }

  const hasKey = Boolean(localStorage.getItem(API_KEY_STORAGE));
  aiStatusDot.className = `status-dot ${hasKey ? "online" : "offline"}`;
  aiStatusText.textContent = hasKey ? "AI Ready • Settings" : "Settings & Themes";

  sidebarSubjectsList.innerHTML = "";
  const inSubject = views.subject.classList.contains("active");
  subjects.forEach((subj) => {
    const btn = document.createElement("button");
    btn.className = `side-subject-btn ${inSubject && activeSubject === subj ? "active" : ""}`;
    btn.innerHTML = `<span class="side-subject-name">${escapeHTML(subj)}</span>`;
    btn.addEventListener("click", () => {
      activeSubject = subj;
      activeSetFilter = "All";
      activeSubSetFilter = "All";
      openHscSetName = null;
      setBanner(subjectStatusBanner, "", "");
      closeMobileSidebar();
      showView("subject");
    });
    sidebarSubjectsList.appendChild(btn);
  });

  navHomeBtn.classList.toggle("active", views.home.classList.contains("active"));
  navTrackerBtn.classList.toggle("active", views.tracker.classList.contains("active"));
}

function showView(name) {
  clearAllTimers();
  document.body.style.overflow = "";
  Object.values(views).forEach((v) => v.classList.remove("active"));
  views[name].classList.add("active");

  if (name === "home") {
    topbarBreadcrumb.textContent = "I. Overview";
    renderHome();
  } else if (name === "tracker") {
    topbarBreadcrumb.textContent = "II. Revision Tracker";
    renderTracker();
  } else if (name === "subject") {
    topbarBreadcrumb.textContent = `Subjects / ${activeSubject}`;
    renderSubjectWorkspace();
  } else if (name === "editor") {
    topbarBreadcrumb.textContent = `${activeSubject} / Essay Editor`;
  } else if (name === "study") {
    topbarBreadcrumb.textContent = `${activeSubject} / Study Session`;
  }

  updateChrome();
  renderBottomSubSetBar();
}

// ===== NOTEBOOKLM COMPANION BRIDGE =====
function updateNotebookBridgeUI() {
  const url = notebookLinks[activeSubject];
  openNotebookBtn.textContent = url ? "Open Linked Notebook ↗" : "Open NotebookLM ↗";
}

openNotebookBtn.addEventListener("click", () => {
  const url = notebookLinks[activeSubject] || "https://notebooklm.google.com/";
  window.open(url, "_blank", "noopener,noreferrer");
});

setNotebookUrlBtn.addEventListener("click", () => {
  const current = notebookLinks[activeSubject] || "https://notebooklm.google.com/";
  const next = prompt(`Paste your NotebookLM URL for ${activeSubject}:`, current);
  if (next === null) return;
  const trimmed = next.trim();
  if (!trimmed) delete notebookLinks[activeSubject];
  else notebookLinks[activeSubject] = trimmed;
  saveAll();
  updateNotebookBridgeUI();
  setBanner(subjectStatusBanner, "success", `Saved NotebookLM link for ${escapeHTML(activeSubject)}.`);
});

document.querySelectorAll(".nb-prompt-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.dataset.prompt;
    let promptText = "";
    if (kind === "evidence") {
      promptText = `Extract every Band 6-worthy statistic, quote, case study, or piece of legislation from my ${activeSubject} sources. Format each as: Evidence -> Syllabus Dot-Point it proves -> 1-sentence analytical link.`;
    } else if (kind === "mcq_notes") {
      promptText = `Summarise the most testable concepts in my ${activeSubject} sources as crisp "Term: Concise Band 6 explanation" lines so I can paste them into my HSC MCQ & Short Answer generator.`;
    } else if (kind === "gaps") {
      promptText = `Audit my ${activeSubject} sources against the NSW HSC syllabus. List the top 5 high-risk exam topics where my notes lack specific examples, statistics, or evaluative depth.`;
    }
    navigator.clipboard?.writeText(promptText);
    setBanner(subjectStatusBanner, "info", `Copied NotebookLM prompt for <strong>${escapeHTML(activeSubject)}</strong> — paste it directly into your notebook.`);
  });
});

// ===== SYLLABUS DOT-POINT TRACKER & MISTAKE BANK =====
const STATUS_CYCLE = ["red", "amber", "green"];
const STATUS_LABELS = { red: "Weak", amber: "Developing", green: "Band 6" };

function renderSyllabusAndMistakes() {
  const subjDots = syllabusDots.filter((d) => d.subject === activeSubject);
  const subjMistakes = mistakeLog.filter((m) => m.subject === activeSubject);
  subMistakeCount.textContent = subjMistakes.length;

  // Syllabus
  syllabusList.innerHTML = "";
  if (subjDots.length === 0) {
    syllabusList.innerHTML = `<div class="empty-state" style="padding:20px;">Add NESA syllabus dot-points above to track Band 6 readiness.</div>`;
  } else {
    subjDots.forEach((dot) => {
      const row = document.createElement("div");
      row.className = "syllabus-row";
      row.innerHTML = `
        <button class="syllabus-status-btn ${dot.status}">${STATUS_LABELS[dot.status] || "Weak"}</button>
        <span style="flex:1; color:var(--text);">${escapeHTML(dot.text)}</span>
        <div class="btn-group">
          <button class="btn ghost btn-sm drill-dot-btn" title="Generate HSC questions on this dot-point">Drill</button>
          <button class="icon-circle-btn danger-icon del-dot-btn" title="Remove">&times;</button>
        </div>
      `;
      row.querySelector(".syllabus-status-btn").addEventListener("click", () => {
        const idx = STATUS_CYCLE.indexOf(dot.status);
        dot.status = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
        saveAll();
        renderSyllabusAndMistakes();
      });
      row.querySelector(".drill-dot-btn").addEventListener("click", () => {
        genFocus.value = dot.text;
        genSetName.value = dot.text.slice(0, 36);
        switchSubTab("practice");
        renderSubjectWorkspace();
        setBanner(subjectStatusBanner, "info", `Loaded "${escapeHTML(dot.text)}" into the HSC Practice Generator.`);
      });
      row.querySelector(".del-dot-btn").addEventListener("click", () => {
        syllabusDots = syllabusDots.filter((x) => x.id !== dot.id);
        saveAll();
        renderSyllabusAndMistakes();
      });
      syllabusList.appendChild(row);
    });
  }

  // Mistakes
  mistakesList.innerHTML = "";
  if (subjMistakes.length === 0) {
    mistakesList.innerHTML = `<div class="empty-state" style="padding:20px;">No logged mistakes for ${escapeHTML(activeSubject)}. Wrong MCQs will appear here automatically.</div>`;
  } else {
    subjMistakes.forEach((m) => {
      const row = document.createElement("div");
      row.className = "mistake-row";
      row.innerHTML = `
        <div class="mistake-text">
          ${escapeHTML(m.text)}
          <span class="mistake-meta">${escapeHTML(m.source || "Manual")} &bull; ${new Date(m.ts).toLocaleDateString()}</span>
        </div>
        <button class="btn ghost btn-sm resolve-mistake-btn">Resolved</button>
      `;
      row.querySelector(".resolve-mistake-btn").addEventListener("click", () => {
        mistakeLog = mistakeLog.filter((x) => x.id !== m.id);
        saveAll();
        renderSyllabusAndMistakes();
      });
      mistakesList.appendChild(row);
    });
  }
}

addSyllabusDotBtn.addEventListener("click", () => {
  const text = syllabusDotInput.value.trim();
  if (!text) return;
  syllabusDots.unshift({ id: `dot_${Date.now()}`, subject: activeSubject, text, status: "red" });
  syllabusDotInput.value = "";
  saveAll();
  renderSyllabusAndMistakes();
});
syllabusDotInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addSyllabusDotBtn.click(); });

addMistakeBtn.addEventListener("click", () => {
  const text = mistakeInput.value.trim();
  if (!text) return;
  mistakeLog.unshift({ id: `err_${Date.now()}`, subject: activeSubject, text, source: "Manual Note", ts: Date.now() });
  mistakeInput.value = "";
  saveAll();
  renderSyllabusAndMistakes();
});
mistakeInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addMistakeBtn.click(); });

function logAutoMistake(subject, text, source) {
  const exists = mistakeLog.some((m) => m.subject === subject && m.text === text);
  if (exists) return;
  mistakeLog.unshift({ id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, subject, text, source, ts: Date.now() });
  saveAll();
}

// ===== GEMINI API HELPERS =====
function getApiModel() {
  const saved = localStorage.getItem(API_MODEL_STORAGE);
  if (!saved || saved === "gemini-3.5-flash-lite") return DEFAULT_MODEL;
  return saved;
}

async function callGeminiText(promptText) {
  const apiKey = localStorage.getItem(API_KEY_STORAGE);
  if (!apiKey) throw new Error("NO_KEY");
  const model = getApiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] }),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function callGeminiJSON(promptText) {
  const apiKey = localStorage.getItem(API_KEY_STORAGE);
  if (!apiKey) return null;
  const model = getApiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text || "[]");
}

// ===== FLOATING BOTTOM SUB-SET BAR =====
function renderBottomSubSetBar() {
  const currentSet = openHscSetName || (activeSetFilter !== "All" ? activeSetFilter : null);
  const inSubjectView = views.subject.classList.contains("active");
  if (!inSubjectView || !currentSet || activeSubTab === "syllabus") {
    bottomSubSetBar.classList.add("hidden");
    document.body.classList.remove("has-bottom-dock");
    return;
  }
  bottomSubSetBar.classList.remove("hidden");
  document.body.classList.add("has-bottom-dock");
  bottomSubSetLabel.textContent = `${currentSet} Sub-sets`;

  const subNames = new Set(getSubSetsForSet(activeSubject, currentSet));
  decks
    .filter((d) => d.subject === activeSubject && (d.set || "Uncategorised") === currentSet && d.subSet)
    .forEach((d) => subNames.add(d.subSet));
  hscQuestions
    .filter((h) => h.subject === activeSubject && (h.set || "Uncategorised") === currentSet && h.subSet)
    .forEach((h) => subNames.add(h.subSet));

  subSetFilterBar.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.className = `set-pill ${activeSubSetFilter === "All" ? "active" : ""}`;
  allBtn.textContent = "All";
  allBtn.addEventListener("click", () => { activeSubSetFilter = "All"; renderSubjectWorkspace(); });
  subSetFilterBar.appendChild(allBtn);

  Array.from(subNames).forEach((subName) => {
    const pill = document.createElement("button");
    pill.className = `set-pill ${activeSubSetFilter === subName ? "active" : ""}`;
    pill.innerHTML = `
      <span>${escapeHTML(subName)}</span>
      <span class="set-pill-act ren" title="Rename sub-set">&#9998;</span>
      <span class="set-pill-act del" title="Delete sub-set">&times;</span>
    `;
    pill.addEventListener("click", (e) => {
      if (e.target.classList.contains("ren")) {
        e.stopPropagation();
        const next = prompt(`Rename sub-set "${subName}" to:`, subName);
        if (!next || !next.trim() || next.trim() === subName) return;
        const trimmed = next.trim();
        const list = getSubSetsForSet(activeSubject, currentSet);
        const idx = list.indexOf(subName);
        if (idx !== -1) list[idx] = trimmed;
        else list.push(trimmed);
        decks.forEach((d) => { if (d.subject === activeSubject && d.set === currentSet && d.subSet === subName) d.subSet = trimmed; });
        hscQuestions.forEach((h) => { if (h.subject === activeSubject && h.set === currentSet && h.subSet === subName) h.subSet = trimmed; });
        if (activeSubSetFilter === subName) activeSubSetFilter = trimmed;
        saveAll();
        renderSubjectWorkspace();
        return;
      }
      if (e.target.classList.contains("del")) {
        e.stopPropagation();
        if (!confirm(`Remove sub-set "${subName}"? Items inside will stay in "${currentSet}".`)) return;
        subjectSubSets[subSetKey(activeSubject, currentSet)] = getSubSetsForSet(activeSubject, currentSet).filter((s) => s !== subName);
        decks.forEach((d) => { if (d.subject === activeSubject && d.set === currentSet && d.subSet === subName) d.subSet = ""; });
        hscQuestions.forEach((h) => { if (h.subject === activeSubject && h.set === currentSet && h.subSet === subName) h.subSet = ""; });
        if (activeSubSetFilter === subName) activeSubSetFilter = "All";
        saveAll();
        renderSubjectWorkspace();
        return;
      }
      activeSubSetFilter = subName;
      renderSubjectWorkspace();
    });
    subSetFilterBar.appendChild(pill);
  });
}

addSubSetBtn.addEventListener("click", () => {
  const currentSet = openHscSetName || (activeSetFilter !== "All" ? activeSetFilter : null);
  if (!currentSet) return;
  const name = prompt(`Enter a new Sub-set name inside "${currentSet}":`);
  if (!name || !name.trim()) return;
  const clean = ensureSubSetExists(activeSubject, currentSet, name);
  activeSubSetFilter = clean;
  saveAll();
  renderSubjectWorkspace();
});

// ===== GENERATOR TYPE TOGGLE =====
function updateGenTypeUI() {
  const isMcq = genType.value === "mcq";
  genMarkRangeWrap.classList.toggle("hidden", isMcq);
  genVerbWrap.classList.toggle("hidden", isMcq);
  genStimulusWrap.classList.toggle("hidden", isMcq);
  if (isMcq && parseInt(genCount.value, 10) < 6) genCount.value = "10";
}
genType.addEventListener("change", updateGenTypeUI);
updateGenTypeUI();

// ===== RETENTION & STREAK ANALYTICS =====
function getOverallRetention() {
  if (reviewHistory.length === 0) return null;
  const passed = reviewHistory.filter((r) => r.rating !== "again").length;
  return Math.round((passed / reviewHistory.length) * 100);
}

function getDeckRetention(deckId) {
  const logs = reviewHistory.filter((r) => r.deckId === deckId);
  if (logs.length === 0) return null;
  const passed = logs.filter((r) => r.rating !== "again").length;
  return Math.round((passed / logs.length) * 100);
}

function getDeckMastery(deck) {
  if (!deck.cards || deck.cards.length === 0) return 0;
  const totalScore = deck.cards.reduce((sum, c) => sum + Math.min(1, (c.interval || 0) / 7), 0);
  return Math.round((totalScore / deck.cards.length) * 100);
}

function getDeckNextDue(deck) {
  if (!deck.cards || deck.cards.length === 0) return Date.now();
  return Math.min(...deck.cards.map((c) => c.due || Date.now()));
}

function getStudyStreak() {
  if (reviewHistory.length === 0) return 0;
  const daySet = new Set(reviewHistory.map((r) => new Date(r.ts).toISOString().slice(0, 10)));
  let streak = 0;
  const d = new Date();
  if (!daySet.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (daySet.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// ===== REVISION TRACKER VIEW =====
function renderTracker() {
  const ret = getOverallRetention();
  const streak = getStudyStreak();
  let totalParas = 0;
  let masteredParas = 0;
  decks.forEach((d) => {
    totalParas += d.cards.length;
    masteredParas += d.cards.filter((c) => (c.interval || 0) >= 7).length;
  });

  trackerRetentionVal.textContent = ret !== null ? `${ret}%` : "--%";
  trackerStreakVal.textContent = `${streak} day${streak === 1 ? "" : "s"}`;
  trackerMasteredVal.textContent = `${masteredParas} / ${totalParas}`;
  trackerTotalReviewsVal.textContent = reviewHistory.length;

  const currentFilter = trackerSubjectFilter.value || "All";
  trackerSubjectFilter.innerHTML = `<option value="All">All Subjects</option>`;
  subjects.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    if (s === currentFilter) opt.selected = true;
    trackerSubjectFilter.appendChild(opt);
  });

  const filtered = decks
    .filter((d) => currentFilter === "All" || d.subject === currentFilter)
    .sort((a, b) => getDeckNextDue(a) - getDeckNextDue(b));

  if (filtered.length === 0) {
    trackerScheduleList.innerHTML = `<div class="empty-state">No essays to track yet. Add an essay inside any subject to start scheduling revisions.</div>`;
    return;
  }

  trackerScheduleList.innerHTML = "";
  const now = Date.now();
  filtered.forEach((deck) => {
    const nextDue = getDeckNextDue(deck);
    const dueCount = deck.cards.filter((c) => c.due <= now).length;
    const mastery = getDeckMastery(deck);
    const deckRet = getDeckRetention(deck.id);
    const isDue = dueCount > 0;

    const row = document.createElement("div");
    row.className = `tracker-row ${isDue ? "due-now" : ""}`;
    row.innerHTML = `
      <div style="flex:1; min-width:240px;">
        <div class="title-cluster" style="margin-bottom:4px;">
          <span class="tag-pill">${escapeHTML(deck.subject)}</span>
          <span class="tag-pill muted">${escapeHTML(deck.set || "Uncategorised")}</span>
          <strong style="font-size:0.96rem;">${escapeHTML(deck.title)}</strong>
        </div>
        <div class="deck-meta">
          <span class="due-tag ${isDue ? "" : "clear"}">${
            isDue ? `${dueCount} paragraph${dueCount === 1 ? "" : "s"} due now` : `Next revision: ${formatDueCountdown(nextDue)}`
          }</span>
          <span>&bull;</span>
          <span>Mastery: <strong>${mastery}%</strong></span>
          <span>&bull;</span>
          <span>Retention: <strong>${deckRet !== null ? `${deckRet}%` : "No reviews yet"}</strong></span>
        </div>
        <div class="mastery-bar-wrap">
          <div class="mastery-bar-fill" style="width:${mastery}%;"></div>
        </div>
      </div>
      <button class="btn ${isDue ? "primary" : "secondary"} btn-sm revise-now-btn">
        ${isDue ? `Revise Due (${dueCount})` : "Practice Early"}
      </button>
    `;
    row.querySelector(".revise-now-btn").addEventListener("click", () => {
      activeSubject = deck.subject;
      startStudy(deck.id, isDue);
    });
    trackerScheduleList.appendChild(row);
  });
}
trackerSubjectFilter.addEventListener("change", renderTracker);

// ===== RENAME & DELETE SUBJECTS / SETS =====
function renameSubject(oldName) {
  const next = prompt(`Rename subject "${oldName}" to:`, oldName);
  if (!next) return;
  const trimmed = next.trim();
  if (!trimmed || trimmed === oldName) return;
  if (subjects.includes(trimmed)) { alert("A subject with that name already exists."); return; }
  subjects = subjects.map((s) => (s === oldName ? trimmed : s));
  subjectSets[trimmed] = subjectSets[oldName] || [];
  delete subjectSets[oldName];
  if (notebookLinks[oldName]) { notebookLinks[trimmed] = notebookLinks[oldName]; delete notebookLinks[oldName]; }
  Object.keys(subjectSubSets).forEach((k) => {
    if (k.startsWith(`${oldName}::`)) {
      subjectSubSets[subSetKey(trimmed, k.slice(oldName.length + 2))] = subjectSubSets[k];
      delete subjectSubSets[k];
    }
  });
  decks.forEach((d) => { if (d.subject === oldName) d.subject = trimmed; });
  hscQuestions.forEach((h) => { if (h.subject === oldName) h.subject = trimmed; });
  syllabusDots.forEach((d) => { if (d.subject === oldName) d.subject = trimmed; });
  mistakeLog.forEach((m) => { if (m.subject === oldName) m.subject = trimmed; });
  if (activeSubject === oldName) activeSubject = trimmed;
  saveAll();
  if (views.subject.classList.contains("active")) showView("subject");
  else showView("home");
}

function deleteSubject(subj) {
  if (!confirm(`Delete "${subj}" and all of its essays, practice sets, and logs?`)) return;
  subjects = subjects.filter((s) => s !== subj);
  delete subjectSets[subj];
  delete notebookLinks[subj];
  Object.keys(subjectSubSets).forEach((k) => { if (k.startsWith(`${subj}::`)) delete subjectSubSets[k]; });
  decks = decks.filter((d) => d.subject !== subj);
  hscQuestions = hscQuestions.filter((h) => h.subject !== subj);
  syllabusDots = syllabusDots.filter((d) => d.subject !== subj);
  mistakeLog = mistakeLog.filter((m) => m.subject !== subj);
  if (activeSubject === subj) { activeSubject = subjects[0] || ""; activeSetFilter = "All"; activeSubSetFilter = "All"; }
  saveAll();
  showView("home");
}

function renameSet(subj, oldSetName) {
  const next = prompt(`Rename set "${oldSetName}" to:`, oldSetName);
  if (!next) return;
  const trimmed = next.trim();
  if (!trimmed || trimmed === oldSetName) return;
  const list = getSetsForSubject(subj);
  const idx = list.indexOf(oldSetName);
  if (idx !== -1) list[idx] = trimmed;
  else if (!list.includes(trimmed)) list.push(trimmed);
  const oldKey = subSetKey(subj, oldSetName);
  if (subjectSubSets[oldKey]) {
    subjectSubSets[subSetKey(subj, trimmed)] = subjectSubSets[oldKey];
    delete subjectSubSets[oldKey];
  }
  decks.forEach((d) => { if (d.subject === subj && d.set === oldSetName) d.set = trimmed; });
  hscQuestions.forEach((h) => { if (h.subject === subj && h.set === oldSetName) h.set = trimmed; });
  if (activeSetFilter === oldSetName) activeSetFilter = trimmed;
  if (openHscSetName === oldSetName) openHscSetName = trimmed;
  saveAll();
  renderSubjectWorkspace();
}

function deleteSet(subj, setName) {
  if (!confirm(`Remove set "${setName}"? (Items inside will move to "Uncategorised".)`)) return;
  subjectSets[subj] = getSetsForSubject(subj).filter((s) => s !== setName);
  delete subjectSubSets[subSetKey(subj, setName)];
  decks.forEach((d) => { if (d.subject === subj && d.set === setName) { d.set = "Uncategorised"; d.subSet = ""; } });
  hscQuestions.forEach((h) => { if (h.subject === subj && h.set === setName) { h.set = "Uncategorised"; h.subSet = ""; } });
  if (activeSetFilter === setName) { activeSetFilter = "All"; activeSubSetFilter = "All"; }
  if (openHscSetName === setName) { openHscSetName = null; activeSubSetFilter = "All"; }
  saveAll();
  renderSubjectWorkspace();
}

renameSubjectBtn.addEventListener("click", () => renameSubject(activeSubject));
deleteSubjectBtn.addEventListener("click", () => { if (activeSubject) deleteSubject(activeSubject); });

// ===== SETTINGS, THEMES & BACKUP =====
function updateThemeButtons() {
  document.querySelectorAll(".theme-opt-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeVal === activeTheme);
  });
}

document.querySelectorAll(".theme-opt-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTheme = btn.dataset.themeVal;
    document.documentElement.setAttribute("data-theme", activeTheme);
    localStorage.setItem(THEME_KEY, activeTheme);
    updateThemeButtons();
  });
});

navSettingsBtn.addEventListener("click", () => {
  apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";
  apiModelInput.value = getApiModel();
  settingsStatus.textContent = "";
  updateThemeButtons();
  settingsModal.classList.remove("hidden");
  closeMobileSidebar();
});

closeSettingsBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));

saveSettingsBtn.addEventListener("click", () => {
  localStorage.setItem(API_KEY_STORAGE, apiKeyInput.value.trim());
  localStorage.setItem(API_MODEL_STORAGE, apiModelInput.value.trim() || DEFAULT_MODEL);
  settingsStatus.textContent = "Settings saved.";
  settingsStatus.style.color = "var(--success)";
  updateChrome();
  setTimeout(() => settingsModal.classList.add("hidden"), 600);
});

clearApiKeyBtn.addEventListener("click", () => {
  localStorage.removeItem(API_KEY_STORAGE);
  apiKeyInput.value = "";
  settingsStatus.textContent = "API key removed. Offline mode active.";
  settingsStatus.style.color = "var(--muted)";
  updateChrome();
});

exportBackupBtn.addEventListener("click", () => {
  const payload = { subjects, subjectSets, subjectSubSets, decks, hscQuestions, reviewHistory, notebookLinks, syllabusDots, mistakeLog };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hsc-harness-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  settingsStatus.textContent = "Backup exported.";
  settingsStatus.style.color = "var(--success)";
});

importBackupInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (Array.isArray(data.subjects)) subjects = data.subjects;
      if (data.subjectSets) subjectSets = data.subjectSets;
      if (data.subjectSubSets) subjectSubSets = data.subjectSubSets;
      if (Array.isArray(data.decks)) decks = data.decks;
      if (Array.isArray(data.hscQuestions)) hscQuestions = data.hscQuestions;
      if (Array.isArray(data.reviewHistory)) reviewHistory = data.reviewHistory;
      if (data.notebookLinks) notebookLinks = data.notebookLinks;
      if (Array.isArray(data.syllabusDots)) syllabusDots = data.syllabusDots;
      if (Array.isArray(data.mistakeLog)) mistakeLog = data.mistakeLog;
      saveAll();
      settingsStatus.textContent = "Backup restored.";
      settingsStatus.style.color = "var(--success)";
      showView("home");
    } catch (err) {
      settingsStatus.textContent = "Invalid backup file.";
      settingsStatus.style.color = "var(--danger)";
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});

// ===== HOME PAGE =====
function renderHome() {
  const now = Date.now();
  let totalDue = 0;
  decks.forEach((d) => { totalDue += d.cards.filter((c) => c.due <= now).length; });
  const ret = getOverallRetention();
  const streak = getStudyStreak();

  totalDueStat.textContent = totalDue;
  homeRetentionStat.textContent = ret !== null ? `${ret}%` : "--%";
  homeStreakStat.textContent = `${streak}d`;
  homeMistakesStat.textContent = mistakeLog.length;

  subjectPillarsGrid.innerHTML = "";
  if (subjects.length === 0) {
    subjectPillarsGrid.innerHTML = `<div class="empty-state">No subjects yet. Click <strong>+ Add Subject</strong> to create your first pillar.</div>`;
    return;
  }

  subjects.forEach((subj) => {
    const subjDecks = decks.filter((d) => d.subject === subj);
    const subjHsc = hscQuestions.filter((h) => h.subject === subj);
    const subjMistakes = mistakeLog.filter((m) => m.subject === subj).length;
    const setCount = getSetsForSubject(subj).length;
    let dueCount = 0;
    subjDecks.forEach((d) => { dueCount += d.cards.filter((c) => c.due <= now).length; });

    const card = document.createElement("div");
    card.className = "pillar-card";
    card.innerHTML = `
      <div class="pillar-top">
        <div class="pillar-name">${escapeHTML(subj)}</div>
        <div class="pillar-right-badges">
          <span class="pillar-due-badge ${dueCount === 0 ? "clear" : ""}">${dueCount} due</span>
          <button class="icon-circle-btn rename-subj-btn" title="Rename ${escapeHTML(subj)}">&#9998;</button>
          <button class="icon-circle-btn danger-icon del-subj-btn" title="Delete ${escapeHTML(subj)}">&times;</button>
        </div>
      </div>
      <div class="pillar-stats">
        <div class="pillar-stat-box">
          <span class="pillar-stat-val">${subjDecks.length}</span>
          <span class="pillar-stat-lbl">Essays</span>
        </div>
        <div class="pillar-stat-box">
          <span class="pillar-stat-val">${subjHsc.length}</span>
          <span class="pillar-stat-lbl">Questions</span>
        </div>
        <div class="pillar-stat-box">
          <span class="pillar-stat-val">${subjMistakes}</span>
          <span class="pillar-stat-lbl">Mistakes</span>
        </div>
      </div>
      <div class="pillar-footer">
        <span>${setCount} Set${setCount === 1 ? "" : "s"} &bull; Open Workspace</span>
        <span>&rarr;</span>
      </div>
    `;

    card.querySelector(".rename-subj-btn").addEventListener("click", (e) => { e.stopPropagation(); renameSubject(subj); });
    card.querySelector(".del-subj-btn").addEventListener("click", (e) => { e.stopPropagation(); deleteSubject(subj); });
    card.addEventListener("click", () => {
      activeSubject = subj;
      activeSetFilter = "All";
      activeSubSetFilter = "All";
      activeSubTab = "essays";
      openHscSetName = null;
      setBanner(subjectStatusBanner, "", "");
      showView("subject");
    });

    subjectPillarsGrid.appendChild(card);
  });
}

function promptAddSubject() {
  const name = prompt("Enter a new subject name (e.g. Modern History, Chemistry):");
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  if (!subjects.includes(trimmed)) {
    subjects.push(trimmed);
    getSetsForSubject(trimmed);
    saveAll();
  }
  activeSubject = trimmed;
  activeSetFilter = "All";
  activeSubSetFilter = "All";
  openHscSetName = null;
  closeMobileSidebar();
  showView("subject");
}
navAddSubjectBtn.addEventListener("click", promptAddSubject);
heroAddSubjectBtn.addEventListener("click", promptAddSubject);

// ===== SUBJECT WORKSPACE =====
function switchSubTab(tabName) {
  activeSubTab = tabName;
  document.querySelectorAll(".hub-tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.subtab === tabName));
  document.getElementById("subTabEssays").classList.toggle("active", tabName === "essays");
  document.getElementById("subTabPractice").classList.toggle("active", tabName === "practice");
  document.getElementById("subTabSyllabus").classList.toggle("active", tabName === "syllabus");
}

document.querySelectorAll(".hub-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    openHscSetName = null;
    drillMissedOnly = false;
    activeSubSetFilter = "All";
    switchSubTab(btn.dataset.subtab);
    renderSubjectWorkspace();
  });
});

function renderSetBar() {
  const setNames = new Set(getSetsForSubject(activeSubject));
  decks.filter((d) => d.subject === activeSubject).forEach((d) => setNames.add(d.set || "Uncategorised"));
  hscQuestions.filter((h) => h.subject === activeSubject).forEach((h) => setNames.add(h.set || "Uncategorised"));

  setFilterBar.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.className = `set-pill ${activeSetFilter === "All" ? "active" : ""}`;
  allBtn.textContent = "All Sets";
  allBtn.addEventListener("click", () => {
    activeSetFilter = "All";
    activeSubSetFilter = "All";
    openHscSetName = null;
    renderSubjectWorkspace();
  });
  setFilterBar.appendChild(allBtn);

  Array.from(setNames).forEach((setName) => {
    const pill = document.createElement("button");
    pill.className = `set-pill ${activeSetFilter === setName ? "active" : ""}`;
    pill.innerHTML = `
      <span>${escapeHTML(setName)}</span>
      <span class="set-pill-act ren" title="Rename set">&#9998;</span>
      <span class="set-pill-act del" title="Delete set">&times;</span>
    `;
    pill.addEventListener("click", (e) => {
      if (e.target.classList.contains("ren")) { e.stopPropagation(); renameSet(activeSubject, setName); return; }
      if (e.target.classList.contains("del")) { e.stopPropagation(); deleteSet(activeSubject, setName); return; }
      activeSetFilter = setName;
      activeSubSetFilter = "All";
      openHscSetName = null;
      renderSubjectWorkspace();
    });
    setFilterBar.appendChild(pill);
  });
}

addSetBtn.addEventListener("click", () => {
  const name = prompt(`Enter a new Set / Topic name for ${activeSubject}:`);
  if (!name || !name.trim()) return;
  const clean = ensureSetExists(activeSubject, name);
  activeSetFilter = clean;
  activeSubSetFilter = "All";
  saveAll();
  renderSubjectWorkspace();
});

function populateSetSelect(selectEl, subj, selectedVal) {
  const sets = getSetsForSubject(subj);
  const options = sets.length ? sets : ["Uncategorised"];
  selectEl.innerHTML = "";
  options.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    if (s === selectedVal) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

function renderSubjectWorkspace() {
  const now = Date.now();
  subjectWorkspaceTitle.textContent = activeSubject;
  switchSubTab(activeSubTab);
  updateNotebookBridgeUI();
  renderSetBar();
  renderSyllabusAndMistakes();
  renderBottomSubSetBar();

  const matchesSet = (item) => {
    const setOk = activeSetFilter === "All" || (item.set || "Uncategorised") === activeSetFilter;
    const subOk = activeSubSetFilter === "All" || (item.subSet || "") === activeSubSetFilter;
    return setOk && subOk;
  };

  const subjDecks = decks.filter((d) => d.subject === activeSubject && matchesSet(d));
  const subjHsc = hscQuestions.filter((h) => h.subject === activeSubject && matchesSet(h));

  subEssayCount.textContent = subjDecks.length;
  subHscCount.textContent = subjHsc.length;

  if (activeSetFilter !== "All") genSetName.value = activeSetFilter;
  if (activeSubSetFilter !== "All") genSubSetName.value = activeSubSetFilter;

  // 1. ESSAYS
  if (subjDecks.length === 0) {
    subjectEssaysContainer.innerHTML = `<div class="empty-state">No essays in this view yet. Click <strong>+ New Essay</strong> to add one.</div>`;
  } else {
    subjectEssaysContainer.innerHTML = "";
    const groupedDecks = groupBySet(subjDecks);
    Object.keys(groupedDecks).forEach((setName) => {
      const groupEl = document.createElement("div");
      groupEl.className = "set-group";
      groupEl.innerHTML = `
        <div class="set-group-header">
          <span class="set-group-title">${escapeHTML(setName)}</span>
          <span class="set-group-line"></span>
        </div>
        <div class="deck-grid"></div>
      `;
      const grid = groupEl.querySelector(".deck-grid");
      groupedDecks[setName].forEach((deck) => {
        const dueCount = deck.cards.filter((c) => c.due <= now).length;
        const mastery = getDeckMastery(deck);
        const nextDueStr = formatDueCountdown(getDeckNextDue(deck));

        const cardEl = document.createElement("div");
        cardEl.className = "deck-card";
        cardEl.innerHTML = `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
              <div class="deck-title">${escapeHTML(deck.title)}</div>
              ${deck.subSet ? `<span class="tag-pill muted">${escapeHTML(deck.subSet)}</span>` : ""}
            </div>
            <div class="deck-meta">
              <span>${deck.cards.length} paragraph${deck.cards.length === 1 ? "" : "s"}</span>
              <span>&bull;</span>
              <span class="due-tag ${dueCount === 0 ? "clear" : ""}">${
                dueCount > 0 ? `${dueCount} due now` : `Next: ${nextDueStr}`
              }</span>
            </div>
            <div class="mastery-bar-wrap" title="Mastery: ${mastery}%">
              <div class="mastery-bar-fill" style="width:${mastery}%;"></div>
            </div>
          </div>
          <div class="deck-actions">
            <button class="btn primary btn-sm study-due-btn" ${dueCount === 0 ? "disabled" : ""}>
              ${dueCount > 0 ? `Study Due (${dueCount})` : "All Caught Up"}
            </button>
            <button class="btn secondary btn-sm study-all-btn">Practice All</button>
            <button class="btn ghost btn-sm edit-deck-btn">Edit</button>
            <button class="btn danger btn-sm delete-deck-btn">Delete</button>
          </div>
        `;
        cardEl.querySelector(".study-due-btn").addEventListener("click", () => startStudy(deck.id, true));
        cardEl.querySelector(".study-all-btn").addEventListener("click", () => startStudy(deck.id, false));
        cardEl.querySelector(".edit-deck-btn").addEventListener("click", () => openEditor(deck.id));
        cardEl.querySelector(".delete-deck-btn").addEventListener("click", () => {
          if (confirm(`Delete "${deck.title}"?`)) {
            decks = decks.filter((d) => d.id !== deck.id);
            saveAll();
            renderSubjectWorkspace();
          }
        });
        grid.appendChild(cardEl);
      });
      subjectEssaysContainer.appendChild(groupEl);
    });
  }

  // 2. PRACTICE SETS
  if (openHscSetName) {
    hscGeneratorBox.classList.add("hidden");
    hscSetsOverview.classList.add("hidden");
    hscActiveSetView.classList.remove("hidden");
    renderActiveHscSet(openHscSetName);
  } else {
    hscGeneratorBox.classList.remove("hidden");
    hscSetsOverview.classList.remove("hidden");
    hscActiveSetView.classList.add("hidden");

    const groupedHsc = groupBySet(subjHsc);
    const setNames = Object.keys(groupedHsc);
    if (setNames.length === 0) {
      hscSetsGrid.innerHTML = `<div class="empty-state">No practice sets yet. Paste notes from NotebookLM above and click <strong>Generate Question Set</strong>.</div>`;
    } else {
      hscSetsGrid.innerHTML = "";
      setNames.forEach((setName) => {
        const items = groupedHsc[setName];
        const mcqCount = items.filter((i) => i.type === "mcq").length;
        const shortCount = items.length - mcqCount;
        const typeLabel = mcqCount > 0 && shortCount > 0 ? "Mixed Set" : mcqCount > 0 ? "Multiple Choice" : "Short Answer";

        const cardEl = document.createElement("div");
        cardEl.className = "deck-card";
        cardEl.innerHTML = `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
              <div class="deck-title">${escapeHTML(setName)}</div>
              <span class="tag-pill muted">${typeLabel}</span>
            </div>
            <div class="deck-meta"><span>${items.length} question${items.length === 1 ? "" : "s"}</span></div>
          </div>
          <div class="deck-actions">
            <button class="btn primary btn-sm open-set-btn">Open Set</button>
            <button class="btn secondary btn-sm ren-set-btn">Rename</button>
            <button class="btn danger btn-sm del-set-btn">Delete</button>
          </div>
        `;
        cardEl.querySelector(".open-set-btn").addEventListener("click", () => {
          openHscSetName = setName;
          drillMissedOnly = false;
          missedMcqIds.clear();
          activeSubSetFilter = "All";
          renderSubjectWorkspace();
        });
        cardEl.querySelector(".ren-set-btn").addEventListener("click", () => renameSet(activeSubject, setName));
        cardEl.querySelector(".del-set-btn").addEventListener("click", () => {
          if (confirm(`Delete all ${items.length} questions in "${setName}"?`)) {
            hscQuestions = hscQuestions.filter((h) => !(h.subject === activeSubject && (h.set || "Uncategorised") === setName));
            saveAll();
            renderSubjectWorkspace();
          }
        });
        hscSetsGrid.appendChild(cardEl);
      });
    }
  }
}

function renderActiveHscSet(setName) {
  clearAllTimers();
  document.body.style.overflow = "";
  activeHscSetTitle.textContent = setName;

  let items = hscQuestions.filter(
    (h) =>
      h.subject === activeSubject &&
      (h.set || "Uncategorised") === setName &&
      (activeSubSetFilter === "All" || (h.subSet || "") === activeSubSetFilter)
  );

  if (drillMissedOnly) {
    items = items.filter((i) => i.type === "mcq" && missedMcqIds.has(i.id));
  }

  if (items.length === 0 && activeSubSetFilter === "All" && !drillMissedOnly) {
    openHscSetName = null;
    renderSubjectWorkspace();
    return;
  }

  const mcqItems = items.filter((i) => i.type === "mcq");
  let mcqCorrect = 0;

  if (mcqItems.length > 0) {
    activeHscSetScore.classList.remove("hidden");
    resetMcqSetBtn.classList.remove("hidden");
    activeHscSetScore.textContent = `MCQ Score: 0 / ${mcqItems.length}`;
  } else {
    activeHscSetScore.classList.add("hidden");
    resetMcqSetBtn.classList.add("hidden");
  }

  drillMissedMcqBtn.classList.toggle("hidden", missedMcqIds.size === 0 && !drillMissedOnly);
  drillMissedMcqBtn.textContent = drillMissedOnly ? "Show All Questions" : `Drill Missed (${missedMcqIds.size})`;

  hscActiveQuestionsList.innerHTML = "";
  if (items.length === 0) {
    hscActiveQuestionsList.innerHTML = `<div class="empty-state">No questions in this filter.</div>`;
    return;
  }

  items.forEach((q, idx) => {
    // MCQ
    if (q.type === "mcq") {
      const el = document.createElement("div");
      el.className = "hsc-item";
      const letters = ["A", "B", "C", "D"];
      const opts = Array.isArray(q.options) ? q.options : [];

      el.innerHTML = `
        <div class="hsc-item-header">
          <div class="title-cluster">
            <span class="tag-pill">MCQ #${idx + 1}</span>
            <span class="mono-pill">1 mark</span>
            ${q.subSet ? `<span class="tag-pill muted">${escapeHTML(q.subSet)}</span>` : ""}
          </div>
          <button class="btn danger btn-sm del-q-btn">Delete</button>
        </div>
        <div class="hsc-question-text">${escapeHTML(q.question)}</div>
        <div class="mcq-options"></div>
        <div class="hsc-detail-box hidden mcq-exp"></div>
      `;

      const optsWrap = el.querySelector(".mcq-options");
      const expBox = el.querySelector(".mcq-exp");
      let answered = false;

      opts.forEach((optText, optIdx) => {
        const btn = document.createElement("button");
        btn.className = "mcq-opt-btn";
        btn.innerHTML = `<span class="mcq-letter">${letters[optIdx] || optIdx + 1}.</span><span>${escapeHTML(optText)}</span>`;
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const allBtns = optsWrap.querySelectorAll(".mcq-opt-btn");
          allBtns.forEach((b) => (b.disabled = true));
          if (optIdx === q.correctIndex) {
            btn.classList.add("correct");
            mcqCorrect++;
            missedMcqIds.delete(q.id);
          } else {
            btn.classList.add("incorrect");
            missedMcqIds.add(q.id);
            if (allBtns[q.correctIndex]) allBtns[q.correctIndex].classList.add("correct");
            logAutoMistake(
              activeSubject,
              `MCQ: ${q.question} -> Correct: ${opts[q.correctIndex] || letters[q.correctIndex]}`,
              setName
            );
            renderSyllabusAndMistakes();
          }
          activeHscSetScore.textContent = `MCQ Score: ${mcqCorrect} / ${mcqItems.length}`;
          drillMissedMcqBtn.classList.toggle("hidden", missedMcqIds.size === 0 && !drillMissedOnly);
          if (!drillMissedOnly) drillMissedMcqBtn.textContent = `Drill Missed (${missedMcqIds.size})`;
          expBox.classList.remove("hidden");
          expBox.innerHTML = `<strong>${
            optIdx === q.correctIndex ? "&#10003; Correct" : `&#10007; Correct Answer: ${letters[q.correctIndex]}`
          }</strong>\n${escapeHTML(q.explanation || "")}`;
        });
        optsWrap.appendChild(btn);
      });

      el.querySelector(".del-q-btn").addEventListener("click", () => {
        hscQuestions = hscQuestions.filter((item) => item.id !== q.id);
        saveAll();
        renderActiveHscSet(setName);
      });
      hscActiveQuestionsList.appendChild(el);
      return;
    }

    // SHORT ANSWER / EXTENDED RESPONSE (with LearnHarness Thinking Field + Smallest Hint)
    const markNum = parseInt(String(q.marks).match(/\d+/)?.[0] || "5", 10);
    const defaultSeconds = Math.round(markNum * 1.8 * 60);
    let remaining = defaultSeconds;
    const verbGuide =
      NESA_VERB_GUIDES[q.verb] || "Directly answer the question using syllabus terminology and specific evidence.";

    const el = document.createElement("div");
    el.className = "hsc-item";
    el.innerHTML = `
      <div class="hsc-item-header">
        <div class="title-cluster">
          <span class="tag-pill">${escapeHTML(q.verb || "HSC")}</span>
          <span class="mono-pill">${escapeHTML(q.marks || "5 marks")}</span>
          ${q.subSet ? `<span class="tag-pill muted">${escapeHTML(q.subSet)}</span>` : ""}
        </div>
        <div class="hsc-timer-bar">
          <span class="timer-display">${formatClock(remaining)}</span>
          <button class="btn secondary btn-sm timer-toggle-btn">Start</button>
          <button class="btn ghost btn-sm timer-reset-btn">Reset</button>
          <button class="btn secondary btn-sm fullscreen-q-btn">&#x26F6; Focus</button>
        </div>
      </div>
      ${q.stimulus ? `<div class="hsc-stimulus-box"><div class="hsc-stimulus-label">Stimulus / Extract</div>${escapeHTML(q.stimulus)}</div>` : ""}
      <div class="hsc-question-text">${escapeHTML(q.question)}</div>
      <div class="hsc-verb-tip"><strong>Directive (${escapeHTML(q.verb || "HSC")}):</strong> ${escapeHTML(verbGuide)}</div>

      <div class="thinking-field-wrap">
        <div class="field-label-bar">
          <span class="thinking-label">Think out loud &mdash; rough plan, syllabus links, or where you're unsure</span>
          <button class="btn ghost btn-sm smallest-hint-btn">Smallest Hint</button>
        </div>
        <textarea class="thinking-input" rows="2" placeholder="Jot down your thesis, key terms, or what you're stuck on..."></textarea>
      </div>

      <div class="hsc-detail-box hint-box hidden"></div>

      <textarea class="hsc-answer-input" rows="6" placeholder="Write your exam response here..."></textarea>
      <div class="word-count-row">
        <span class="word-count-label">0 words</span>
        <div class="btn-group">
          <button class="btn primary btn-sm ai-mark-btn">AI Mark</button>
          ${q.scaffold ? `<button class="btn secondary btn-sm toggle-scaffold-btn">Band 6 Plan</button>` : ""}
          <button class="btn secondary btn-sm toggle-criteria-btn">Marking Criteria</button>
          <button class="btn ghost btn-sm log-err-btn" title="Save to Mistake Bank">+ Mistake Log</button>
          <button class="btn danger btn-sm del-hsc-btn">Delete</button>
        </div>
      </div>
      <div class="hsc-detail-box ai-fb hidden"></div>
      ${q.scaffold ? `<div class="hsc-detail-box scaffold hidden"><strong>Band 6 Scaffold / Plan:</strong>\n${escapeHTML(q.scaffold)}</div>` : ""}
      <div class="hsc-detail-box crit hidden"><strong>Marking Criteria:</strong>\n${escapeHTML(q.criteria)}</div>
    `;

    const timerDisp = el.querySelector(".timer-display");
    const timerBtn = el.querySelector(".timer-toggle-btn");
    const resetBtn = el.querySelector(".timer-reset-btn");
    const fsBtn = el.querySelector(".fullscreen-q-btn");
    const thinkingBox = el.querySelector(".thinking-input");
    const hintBtn = el.querySelector(".smallest-hint-btn");
    const hintBox = el.querySelector(".hint-box");
    const answerBox = el.querySelector(".hsc-answer-input");
    const wcLabel = el.querySelector(".word-count-label");
    const critEl = el.querySelector(".crit");
    const scaffoldEl = el.querySelector(".scaffold");
    const toggleCritBtn = el.querySelector(".toggle-criteria-btn");
    const toggleScafBtn = el.querySelector(".toggle-scaffold-btn");
    const aiMarkBtn = el.querySelector(".ai-mark-btn");
    const aiFeedbackEl = el.querySelector(".ai-fb");
    const logErrBtn = el.querySelector(".log-err-btn");

    fsBtn.addEventListener("click", () => {
      const isFs = el.classList.toggle("fullscreen-mode");
      fsBtn.innerHTML = isFs ? "&times; Exit Focus" : "&#x26F6; Focus";
      document.body.style.overflow = isFs ? "hidden" : "";
    });

    answerBox.addEventListener("input", () => {
      const words = answerBox.value.trim().split(/\s+/).filter(Boolean).length;
      wcLabel.textContent = `${words} word${words === 1 ? "" : "s"}`;
    });

    timerBtn.addEventListener("click", () => {
      if (activeTimers[q.id]) {
        clearInterval(activeTimers[q.id]);
        delete activeTimers[q.id];
        timerBtn.textContent = "Resume";
      } else {
        timerBtn.textContent = "Pause";
        activeTimers[q.id] = setInterval(() => {
          if (remaining > 0) {
            remaining--;
            timerDisp.textContent = formatClock(remaining);
          } else {
            clearInterval(activeTimers[q.id]);
            delete activeTimers[q.id];
            timerBtn.textContent = "Time Up";
          }
        }, 1000);
      }
    });

    resetBtn.addEventListener("click", () => {
      if (activeTimers[q.id]) { clearInterval(activeTimers[q.id]); delete activeTimers[q.id]; }
      remaining = defaultSeconds;
      timerDisp.textContent = formatClock(remaining);
      timerBtn.textContent = "Start";
    });

    hintBtn.addEventListener("click", async () => {
      hintBox.classList.remove("hidden");
      if (!localStorage.getItem(API_KEY_STORAGE)) {
        const firstLine = (q.scaffold || "").split("\n")[0] || `Start with a direct judgement addressing "${q.verb || "the prompt"}".`;
        hintBox.textContent = `Hint: ${firstLine}`;
        return;
      }
      hintBox.textContent = "Finding the smallest nudge to unblock your thinking...";
      try {
        const prompt = `You are a Socratic HSC tutor for ${activeSubject}. Question (${q.marks}): ${q.question}\nStudent's rough thinking so far: "${thinkingBox.value.trim() || "None yet"}"\nGive ONLY the smallest 1-2 sentence hint that unblocks their next reasoning step WITHOUT giving away the answer.`;
        hintBox.textContent = await callGeminiText(prompt);
      } catch (err) {
        hintBox.textContent = "Could not reach Gemini API. Check your key in Settings.";
      }
    });

    toggleCritBtn.addEventListener("click", () => critEl.classList.toggle("hidden"));
    if (toggleScafBtn && scaffoldEl) toggleScafBtn.addEventListener("click", () => scaffoldEl.classList.toggle("hidden"));

    logErrBtn.addEventListener("click", () => {
      logAutoMistake(activeSubject, `Short Answer (${q.marks}): ${q.question}`, setName);
      renderSyllabusAndMistakes();
      logErrBtn.textContent = "Logged ✓";
      logErrBtn.disabled = true;
    });

    aiMarkBtn.addEventListener("click", async () => {
      const studentAns = answerBox.value.trim();
      if (!studentAns) {
        aiFeedbackEl.classList.remove("hidden");
        aiFeedbackEl.textContent = "Type an answer in the box above first.";
        return;
      }
      if (!localStorage.getItem(API_KEY_STORAGE)) {
        aiFeedbackEl.classList.remove("hidden");
        aiFeedbackEl.textContent = "Add a Gemini API key in Settings to enable instant Band 6 marking.";
        return;
      }
      aiFeedbackEl.classList.remove("hidden");
      aiFeedbackEl.textContent = "Marking your response against strict HSC Band 6 criteria...";
      try {
        const promptText = `You are a strict NSW HSC marker for ${activeSubject}.\n${q.stimulus ? `Stimulus: ${q.stimulus}\n` : ""}Question (${q.marks}): ${q.question}\nMarking Criteria: ${q.criteria}\nStudent's Rough Thinking: ${thinkingBox.value.trim() || "N/A"}\nStudent Response: ${studentAns}\n\nProvide:\n1. Estimated Mark out of ${q.marks}\n2. Strengths (2 concise bullet points)\n3. Exact fixes needed for full Band 6 marks (2-3 specific bullet points).`;
        aiFeedbackEl.textContent = await callGeminiText(promptText);
      } catch (err) {
        aiFeedbackEl.textContent = "Could not reach Gemini API. Check your key or internet connection.";
      }
    });

    el.querySelector(".del-hsc-btn").addEventListener("click", () => {
      document.body.style.overflow = "";
      hscQuestions = hscQuestions.filter((item) => item.id !== q.id);
      saveAll();
      renderActiveHscSet(setName);
    });

    hscActiveQuestionsList.appendChild(el);
  });
}

backToHscSetsBtn.addEventListener("click", () => { openHscSetName = null; drillMissedOnly = false; activeSubSetFilter = "All"; renderSubjectWorkspace(); });
renameActiveHscSetBtn.addEventListener("click", () => { if (openHscSetName) renameSet(activeSubject, openHscSetName); });
resetMcqSetBtn.addEventListener("click", () => { drillMissedOnly = false; missedMcqIds.clear(); if (openHscSetName) renderActiveHscSet(openHscSetName); });
drillMissedMcqBtn.addEventListener("click", () => { drillMissedOnly = !drillMissedOnly; if (openHscSetName) renderActiveHscSet(openHscSetName); });

// ===== PDF/TEXT CONTEXT LOADER =====
genContextFile.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    if (typeof pdfjsLib === "undefined") {
      setBanner(subjectStatusBanner, "error", "PDF reader failed to load. Check your internet connection.");
      e.target.value = "";
      return;
    }
    setBanner(subjectStatusBanner, "info", `Reading "${escapeHTML(file.name)}"...`);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let text = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((it) => it.str).join(" ") + "\n\n";
      }
      genContextNotes.value = text.trim();
      setBanner(subjectStatusBanner, "success", `Loaded ${pdf.numPages} page(s) into question generator.`);
    } catch (err) {
      setBanner(subjectStatusBanner, "error", "Could not read that PDF.");
    }
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    genContextNotes.value = reader.result;
    setBanner(subjectStatusBanner, "success", `Loaded "${escapeHTML(file.name)}" into question generator.`);
  };
  reader.readAsText(file);
  e.target.value = "";
});

// ===== PRACTICE SET GENERATOR =====
generateHscBtn.addEventListener("click", async () => {
  const qType = genType.value;
  const markRange = genMarkRange.value;
  const verb = genVerb.value;
  const difficulty = genDifficulty.value;
  const count = parseInt(genCount.value, 10);
  const wantStimulus = genStimulus.value === "auto";
  const focus = genFocus.value.trim();
  const contextNotes = genContextNotes.value.trim();

  const defaultLabel = qType === "mcq" ? `${focus || activeSubject} MCQs` : focus || activeSubject;
  const rawSetName = genSetName.value.trim() || (activeSetFilter !== "All" ? activeSetFilter : defaultLabel);
  const setName = ensureSetExists(activeSubject, rawSetName);
  const subSetName = ensureSubSetExists(
    activeSubject,
    setName,
    genSubSetName.value || (activeSubSetFilter !== "All" ? activeSubSetFilter : "")
  );

  const hasKey = Boolean(localStorage.getItem(API_KEY_STORAGE));
  setBanner(
    subjectStatusBanner,
    "info",
    hasKey ? `Generating ${qType === "mcq" ? "Multiple Choice" : "Short Answer"} set with Gemini AI...` : "Generating set (Offline Mode)..."
  );

  let results = null;
  let usedAI = false;

  if (hasKey) {
    try {
      const promptText =
        qType === "mcq"
          ? `You are a senior NSW HSC exam writer for ${activeSubject}.
Create exactly ${count} challenging HSC-style Multiple Choice Questions (${difficulty}).
${focus ? `Topic Focus: ${focus}` : ""}
${contextNotes ? `\nBase the questions strictly on these notes:\n${contextNotes.slice(0, 16000)}` : `\nBase the questions on the NSW Year 12 HSC ${activeSubject} syllabus.`}
Return ONLY a JSON array of objects with keys: "question", "options" (array of 4 strings), "correctIndex" (0-3), and "explanation".`
          : `You are a senior NSW HSC exam writer for ${activeSubject}.
Create exactly ${count} highly realistic, rigorous HSC exam practice questions.
Mark range: ${markRange}
NESA Directive Verb: ${verb}
Target Difficulty: ${difficulty}
Stimulus: ${wantStimulus ? "Include a realistic short stimulus in the 'stimulus' field." : "Leave 'stimulus' as an empty string."}
${focus ? `Topic / Syllabus Focus: ${focus}` : ""}
${contextNotes ? `\nBase the questions strictly on these notes:\n${contextNotes.slice(0, 15000)}` : `\nBase the questions on the NSW Year 12 HSC ${activeSubject} syllabus.`}
Return ONLY a JSON array of objects with keys: "verb", "marks", "stimulus", "question", "scaffold", and "criteria".`;

      results = await callGeminiJSON(promptText);
      if (Array.isArray(results) && results.length > 0) usedAI = true;
    } catch (err) {
      results = null;
    }
  }

  if (!results) {
    if (qType === "mcq") {
      const lines = contextNotes.split(/\n+/).map((l) => l.trim()).filter((l) => l.includes(":") && l.length > 12);
      const pairs = lines.map((l) => {
        const idx = l.indexOf(":");
        return { term: l.slice(0, idx).replace(/^[-*•]\s*/, "").trim(), def: l.slice(idx + 1).trim() };
      });
      results = [];
      for (let i = 0; i < Math.min(count, Math.max(pairs.length, 4)); i++) {
        if (pairs.length >= 4) {
          const correct = pairs[i % pairs.length];
          const distractors = shuffleArray(pairs.filter((p) => p.term !== correct.term)).slice(0, 3).map((p) => p.def);
          const allOpts = shuffleArray([correct.def, ...distractors]);
          results.push({
            question: `Which of the following best describes "${correct.term}"?`,
            options: allOpts,
            correctIndex: allOpts.indexOf(correct.def),
            explanation: `${correct.term}: ${correct.def}`,
          });
        } else {
          results.push({
            question: `Sample HSC MCQ #${i + 1} for ${focus || activeSubject} (Add a Gemini API key in Settings for tailored AI MCQs).`,
            options: ["Key syllabus concept A", "Key syllabus concept B", "Key syllabus concept C", "Key syllabus concept D"],
            correctIndex: 0,
            explanation: "Connect a free Gemini API key in Settings to generate real HSC multiple choice questions from any notes.",
          });
        }
      }
    } else {
      const defaultMark = markRange.match(/\d+/)?.[0] || "6";
      const verbsPool = verb === "Mixed NESA verbs" ? ["Explain", "Analyse", "Assess", "Evaluate", "Discuss", "To what extent"] : [verb];
      const topicLabel = focus || activeSubject;
      results = [];
      for (let i = 0; i < count; i++) {
        const v = verbsPool[i % verbsPool.length];
        results.push({
          verb: v,
          marks: `${defaultMark} marks`,
          stimulus: wantStimulus ? `Consider contemporary developments and syllabus case studies relating to ${topicLabel} in ${activeSubject}.` : "",
          question: `${v} the effectiveness and broader implications of key responses or concepts within ${topicLabel}.`,
          scaffold: `1. Opening Judgement / Thesis: Directly answer "${v}" with a clear, nuanced position.\n2. Body Point 1: Define core syllabus concept + link cause-and-effect + integrate specific evidence/data.\n3. Body Point 2: Evaluate limitations, counter-perspectives, or long-term impacts.\n4. Concluding Link: Reaffirm overall judgement.`,
          criteria: `Band 6 (Full Marks): Sustained, sophisticated response that directly addresses "${v}", integrates precise ${activeSubject} terminology, and supports arguments with specific evidence.\nBand 4-5: Sound explanation with relevant examples, but limited evaluative depth.`,
        });
      }
    }
  }

  results.forEach((item, idx) => {
    if (qType === "mcq") {
      hscQuestions.push({
        id: `${Date.now()}_${idx}`,
        subject: activeSubject,
        set: setName,
        subSet: subSetName,
        type: "mcq",
        question: item.question,
        options: Array.isArray(item.options) ? item.options.slice(0, 4) : ["Option A", "Option B", "Option C", "Option D"],
        correctIndex: typeof item.correctIndex === "number" ? item.correctIndex : 0,
        explanation: item.explanation || "",
      });
    } else {
      hscQuestions.unshift({
        id: `${Date.now()}_${idx}`,
        subject: activeSubject,
        set: setName,
        subSet: subSetName,
        type: "short",
        verb: item.verb || "HSC",
        marks: item.marks || "6 marks",
        stimulus: item.stimulus || "",
        question: item.question,
        scaffold: item.scaffold || "",
        criteria: item.criteria || "",
      });
    }
  });

  saveAll();
  openHscSetName = setName;
  drillMissedOnly = false;
  missedMcqIds.clear();
  activeSubSetFilter = subSetName || "All";
  renderSubjectWorkspace();
  setBanner(
    subjectStatusBanner,
    "success",
    `Created ${results.length} ${qType === "mcq" ? "MCQs" : "Short Answer questions"} in "${escapeHTML(setName)}" (${usedAI ? "Gemini AI" : "Offline Mode"}).`
  );
});

// ===== ESSAY EDITOR =====
function updateEditorWordCount() {
  const words = essayInput.value.replace(/\{\{|\}\}/g, "").trim().split(/\s+/).filter(Boolean).length;
  const estMins = Math.max(1, Math.round(words / 24));
  editorWordCount.textContent = `${words} words • ~${words ? estMins : 0} min handwrite`;
}
essayInput.addEventListener("input", updateEditorWordCount);

function openEditor(deckId = null) {
  editingDeckId = deckId;
  saveStatus.textContent = "";
  essaySubjectSelect.innerHTML = "";
  subjects.forEach((subj) => {
    const opt = document.createElement("option");
    opt.value = subj;
    opt.textContent = subj;
    essaySubjectSelect.appendChild(opt);
  });

  if (deckId) {
    const deck = decks.find((d) => d.id === deckId);
    editorHeading.textContent = "Edit Essay";
    essayTitleInput.value = deck.title;
    essayInput.value = deck.cards.map((c) => c.text).join("\n\n");
    essaySubjectSelect.value = deck.subject;
    const setN = deck.set || "Uncategorised";
    populateSetSelect(essaySetSelect, deck.subject, setN);
    populateSubSetSelect(essaySubSetSelect, deck.subject, setN, deck.subSet || "");
  } else {
    editorHeading.textContent = "New Essay";
    essayTitleInput.value = "";
    essayInput.value = "";
    essaySubjectSelect.value = activeSubject;
    const defaultSet = activeSetFilter !== "All" ? activeSetFilter : getSetsForSubject(activeSubject)[0] || "Uncategorised";
    populateSetSelect(essaySetSelect, activeSubject, defaultSet);
    populateSubSetSelect(essaySubSetSelect, activeSubject, defaultSet, activeSubSetFilter !== "All" ? activeSubSetFilter : "");
  }
  updateEditorWordCount();
  showView("editor");
}

essaySubjectSelect.addEventListener("change", () => {
  populateSetSelect(essaySetSelect, essaySubjectSelect.value, "Uncategorised");
  populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, essaySetSelect.value, "");
});
essaySetSelect.addEventListener("change", () => {
  populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, essaySetSelect.value, "");
});
addSetEditorBtn.addEventListener("click", () => {
  const subj = essaySubjectSelect.value;
  const name = prompt(`Enter a new Set / Topic name for ${subj}:`);
  if (!name || !name.trim()) return;
  const clean = ensureSetExists(subj, name);
  saveAll();
  populateSetSelect(essaySetSelect, subj, clean);
  populateSubSetSelect(essaySubSetSelect, subj, clean, "");
});
addSubSetEditorBtn.addEventListener("click", () => {
  const subj = essaySubjectSelect.value;
  const setN = essaySetSelect.value;
  const name = prompt(`Enter a new Sub-set name inside "${setN}":`);
  if (!name || !name.trim()) return;
  const clean = ensureSubSetExists(subj, setN, name);
  saveAll();
  populateSubSetSelect(essaySubSetSelect, subj, setN, clean);
});
newEssayInSubjectBtn.addEventListener("click", () => openEditor(null));

function wrapSelectionAsCloze() {
  const start = essayInput.selectionStart;
  const end = essayInput.selectionEnd;
  if (start === end) {
    saveStatus.textContent = "Highlight a word or phrase first.";
    saveStatus.style.color = "var(--danger)";
    return;
  }
  const selected = essayInput.value.substring(start, end);
  essayInput.value = essayInput.value.substring(0, start) + `{{${selected}}}` + essayInput.value.substring(end);
  essayInput.focus();
  essayInput.setSelectionRange(start, end + 4);
  saveStatus.textContent = "";
}

markClozeBtn.addEventListener("click", wrapSelectionAsCloze);
essayInput.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c") {
    e.preventDefault();
    wrapSelectionAsCloze();
  }
});

clearClozeTagsBtn.addEventListener("click", () => {
  essayInput.value = essayInput.value.replace(/\{\{|\}\}/g, "");
  saveStatus.textContent = "Cleared all {{cloze}} tags.";
  saveStatus.style.color = "var(--muted)";
});

autoClozeBtn.addEventListener("click", async () => {
  const raw = essayInput.value.replace(/\{\{|\}\}/g, "").trim();
  if (!raw) {
    saveStatus.textContent = "Paste your essay first.";
    saveStatus.style.color = "var(--danger)";
    return;
  }
  if (localStorage.getItem(API_KEY_STORAGE)) {
    saveStatus.textContent = "Selecting high-yield quotes, stats & syllabus terms...";
    saveStatus.style.color = "var(--muted)";
    try {
      const prompt = `Take this exact HSC ${essaySubjectSelect.value} essay and wrap ONLY the highest-value memorisation targets (quotes, statistics, dates, legislation, case names, and key syllabus phrases — roughly 3-5 blanks per paragraph) in double curly braces like {{this}}. Do NOT alter a single word or paragraph break. Return ONLY the marked-up text.\n\n${raw}`;
      const res = await callGeminiText(prompt);
      if (res && res.includes("{{")) {
        essayInput.value = res.trim();
        saveStatus.textContent = "Smart Auto-Cloze applied with Gemini AI.";
        saveStatus.style.color = "var(--success)";
        return;
      }
    } catch (err) {
      // Fallback to offline heuristic
    }
  }
  let marked = raw.replace(/"([^"]{4,60})"/g, '"{{$1}}"');
  marked = marked.replace(/\b(\d+(?:\.\d+)?%|\$\d[\d,.]*[mbk]?|(?:19|20)\d{2})\b/gi, "{{$1}}");
  essayInput.value = marked;
  saveStatus.textContent = "Auto-Cloze applied (quotes, stats & dates).";
  saveStatus.style.color = "var(--success)";
});

saveEssayBtn.addEventListener("click", () => {
  const title = essayTitleInput.value.trim() || "Untitled Essay";
  const subject = essaySubjectSelect.value || activeSubject;
  const setName = ensureSetExists(subject, essaySetSelect.value);
  const subSetName = ensureSubSetExists(subject, setName, essaySubSetSelect.value);
  const rawParagraphs = essayInput.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  if (rawParagraphs.length === 0) {
    saveStatus.textContent = "Please paste at least one paragraph.";
    saveStatus.style.color = "var(--danger)";
    return;
  }

  if (editingDeckId) {
    const deck = decks.find((d) => d.id === editingDeckId);
    deck.title = title;
    deck.subject = subject;
    deck.set = setName;
    deck.subSet = subSetName;
    deck.cards = rawParagraphs.map((text, idx) => {
      const existing = deck.cards.find((c) => c.text === text);
      return existing || { id: `${Date.now()}_${idx}`, text, interval: 0, ease: 2.5, reps: 0, due: Date.now() };
    });
  } else {
    decks.push({
      id: Date.now().toString(),
      title,
      subject,
      set: setName,
      subSet: subSetName,
      cards: rawParagraphs.map((text, idx) => ({
        id: `${Date.now()}_${idx}`,
        text,
        interval: 0,
        ease: 2.5,
        reps: 0,
        due: Date.now(),
      })),
    });
  }
  activeSubject = subject;
  activeSubTab = "essays";
  saveAll();
  showView("subject");
});

// ===== ESSAY STUDY SESSION (5 MODES) =====
function startStudy(deckId, dueOnly) {
  const deck = decks.find((d) => d.id === deckId);
  if (!deck) return;
  activeDeckId = deckId;
  studyDeckSubject.textContent = deck.subject || "General";
  studyDeckSet.textContent = deck.subSet ? `${deck.set} / ${deck.subSet}` : deck.set || "Uncategorised";
  studyDeckTitle.textContent = deck.title;
  const now = Date.now();
  const matchingCards = dueOnly ? deck.cards.filter((c) => c.due <= now) : [...deck.cards];
  studyQueue = matchingCards.map((c) => c.id);
  showView("study");
  loadNextCard();
}

function loadNextCard() {
  const deck = decks.find((d) => d.id === activeDeckId);
  if (!deck || studyQueue.length === 0) {
    flashcardBox.classList.add("hidden");
    sessionCompleteBox.classList.remove("hidden");
    studyProgress.textContent = "All done.";
    return;
  }
  flashcardBox.classList.remove("hidden");
  sessionCompleteBox.classList.add("hidden");

  const cardId = studyQueue[0];
  currentCard = deck.cards.find((c) => c.id === cardId);
  const paraNum = deck.cards.findIndex((c) => c.id === cardId) + 1;

  cardParaLabel.textContent = `Paragraph ${paraNum} of ${deck.cards.length}`;
  studyProgress.textContent = `${studyQueue.length} card${studyQueue.length === 1 ? "" : "s"} left in session`;

  switchCardMode("cloze");
  initCardCloze(currentCard.text);
  renderCardRebuild(currentCard.text);
  renderInitialsMode(currentCard.text);
  initVanishMode(currentCard.text);
  initAdaptMode(currentCard.text);
  updateSRSLabels(currentCard, timeHard, timeGood, timeEasy);
}

function switchCardMode(mode) {
  document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  document.getElementById("cardClozePanel").classList.toggle("active", mode === "cloze");
  document.getElementById("cardRebuildPanel").classList.toggle("active", mode === "rebuild");
  document.getElementById("cardInitialsPanel").classList.toggle("active", mode === "initials");
  document.getElementById("cardVanishPanel").classList.toggle("active", mode === "vanish");
  document.getElementById("cardAdaptPanel").classList.toggle("active", mode === "adapt");
}

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchCardMode(btn.dataset.mode));
});

// MODE 1: CLOZE
function initCardCloze(text) {
  currentClozeItems = [];
  const regex = /\{\{([\s\S]+?)\}\}/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    currentClozeItems.push({ answer: match[1], status: "pending", userValue: "" });
  }
  activeClozeIdx = 0;
  setBanner(clozeFeedbackBanner, "", "");
  updateClozeToolbarUI();
  renderClozeDisplay();
}

function updateClozeToolbarUI() {
  clozeAllModeBtn.classList.toggle("active", clozeSubMode === "all");
  clozeOneModeBtn.classList.toggle("active", clozeSubMode === "one");
  if (clozeSubMode === "one" && currentClozeItems.length > 0) {
    oneByOneNav.classList.remove("hidden");
    blankCounter.textContent = `Blank ${activeClozeIdx + 1} / ${currentClozeItems.length}`;
    checkClozeBtn.textContent = "Check Blank";
    revealClozeBtn.textContent = "Reveal Blank";
  } else {
    oneByOneNav.classList.add("hidden");
    checkClozeBtn.textContent = "Check All";
    revealClozeBtn.textContent = "Reveal All";
  }
}

function renderClozeDisplay() {
  if (!currentCard) return;
  const text = currentCard.text;
  if (currentClozeItems.length === 0) {
    clozeDisplay.innerHTML = `<p>${escapeHTML(text)}</p><p class="muted-text" style="margin-top:12px; font-family:Inter,sans-serif;">No <code>{{cloze}}</code> blanks in this paragraph. Try <strong>Blocks</strong>, <strong>First-Letter</strong>, <strong>Vanishing</strong>, or <strong>Adapt Drill</strong>.</p>`;
    return;
  }
  let idx = 0;
  const html = escapeHTML(text).replace(/\{\{([\s\S]+?)\}\}/g, () => {
    const i = idx++;
    const item = currentClozeItems[i];
    const safeAns = escapeHTML(item.answer);
    const safeVal = escapeHTML(item.userValue);
    const widthCh = Math.max(item.answer.length + 2, 9);

    if (clozeSubMode === "all") {
      if (item.status === "revealed") return `<span class="cloze-revealed">${safeAns}</span>`;
      if (item.status === "correct") return `<span class="cloze-revealed correct-pill">&#10003; ${safeAns}</span>`;
      if (item.status === "incorrect") {
        return `<input type="text" class="cloze-input incorrect" data-idx="${i}" value="${safeVal}" style="width:${widthCh}ch" autocomplete="off" /><span class="cloze-correction">&rarr; ${safeAns}</span>`;
      }
      return `<input type="text" class="cloze-input" data-idx="${i}" value="${safeVal}" style="width:${widthCh}ch" autocomplete="off" />`;
    } else {
      if (i === activeClozeIdx) {
        if (item.status === "revealed") return `<span class="cloze-revealed">${safeAns}</span>`;
        if (item.status === "correct") return `<span class="cloze-revealed correct-pill">&#10003; ${safeAns}</span>`;
        const cls = item.status === "incorrect" ? "cloze-input incorrect" : "cloze-input";
        const corr = item.status === "incorrect" ? `<span class="cloze-correction">&rarr; ${safeAns}</span>` : "";
        return `<input type="text" class="${cls}" data-idx="${i}" value="${safeVal}" style="width:${widthCh}ch" autocomplete="off" />${corr}`;
      } else {
        if (item.status === "correct") return `<span class="cloze-revealed correct-pill" style="cursor:pointer" data-jump="${i}">${safeAns}</span>`;
        if (item.status === "revealed") return `<span class="cloze-revealed" style="cursor:pointer" data-jump="${i}">${safeAns}</span>`;
        return `<span class="cloze-masked" data-jump="${i}" title="Jump to Blank ${i + 1}">[#${i + 1}]</span>`;
      }
    }
  });

  clozeDisplay.innerHTML = `<p>${html}</p>`;
  const inputs = clozeDisplay.querySelectorAll(".cloze-input");
  inputs.forEach((input) => {
    const i = parseInt(input.dataset.idx, 10);
    input.addEventListener("input", () => { currentClozeItems[i].userValue = input.value; });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (clozeSubMode === "one") checkCloze();
        else {
          const allInputs = Array.from(inputs);
          const pos = allInputs.indexOf(input);
          if (pos < allInputs.length - 1) allInputs[pos + 1].focus();
          else checkCloze();
        }
      }
    });
  });

  clozeDisplay.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => {
      activeClozeIdx = parseInt(el.dataset.jump, 10);
      setBanner(clozeFeedbackBanner, "", "");
      updateClozeToolbarUI();
      renderClozeDisplay();
    });
  });

  if (clozeSubMode === "one") {
    const activeInput = clozeDisplay.querySelector(`.cloze-input[data-idx="${activeClozeIdx}"]`);
    if (activeInput) activeInput.focus();
  }
}

function checkCloze() {
  if (!currentClozeItems.length) return;
  const lenient = lenientModeCheckbox.checked;
  if (clozeSubMode === "one") {
    const item = currentClozeItems[activeClozeIdx];
    const ok = normalizeText(item.userValue, lenient) === normalizeText(item.answer, lenient);
    item.status = ok ? "correct" : "incorrect";
    setBanner(
      clozeFeedbackBanner,
      ok ? "success" : "error",
      ok ? `&#10003; Matched: <strong>${escapeHTML(item.answer)}</strong>` : `&#10007; Correct answer: <span class="cloze-revealed">${escapeHTML(item.answer)}</span>`
    );
  } else {
    let correctCount = 0;
    currentClozeItems.forEach((item) => {
      if (item.status === "revealed") return;
      const ok = normalizeText(item.userValue, lenient) === normalizeText(item.answer, lenient);
      item.status = ok ? "correct" : "incorrect";
      if (ok) correctCount++;
    });
    const total = currentClozeItems.length;
    setBanner(
      clozeFeedbackBanner,
      correctCount === total ? "success" : "error",
      correctCount === total ? `&#10003; Perfect — ${correctCount} / ${total} blanks correct.` : `&#10007; ${correctCount} / ${total} correct.`
    );
  }
  renderClozeDisplay();
}

function revealCloze() {
  if (!currentClozeItems.length) return;
  if (clozeSubMode === "one") {
    const item = currentClozeItems[activeClozeIdx];
    item.status = "revealed";
    setBanner(clozeFeedbackBanner, "info", `Blank ${activeClozeIdx + 1}: <span class="cloze-revealed">${escapeHTML(item.answer)}</span>`);
  } else {
    currentClozeItems.forEach((item) => (item.status = "revealed"));
    setBanner(clozeFeedbackBanner, "info", `All ${currentClozeItems.length} answers revealed.`);
  }
  renderClozeDisplay();
}

function resetCloze() {
  currentClozeItems.forEach((item) => { item.status = "pending"; item.userValue = ""; });
  activeClozeIdx = 0;
  setBanner(clozeFeedbackBanner, "", "");
  updateClozeToolbarUI();
  renderClozeDisplay();
}

clozeAllModeBtn.addEventListener("click", () => { clozeSubMode = "all"; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); });
clozeOneModeBtn.addEventListener("click", () => { clozeSubMode = "one"; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); });
prevBlankBtn.addEventListener("click", () => { if (activeClozeIdx > 0) { activeClozeIdx--; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); } });
nextBlankBtn.addEventListener("click", () => { if (activeClozeIdx < currentClozeItems.length - 1) { activeClozeIdx++; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); } });
checkClozeBtn.addEventListener("click", checkCloze);
revealClozeBtn.addEventListener("click", revealCloze);
resetClozeBtn.addEventListener("click", resetCloze);

// MODE 2: BLOCK REBUILDER
function renderCardRebuild(text) {
  const cleanText = text.replace(/\{\{|\}\}/g, "").trim();
  const chunkSize = parseInt(chunkSizeSelect.value, 10);
  const words = cleanText.split(/\s+/);
  originalBlocks = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    originalBlocks.push({ id: i, text: words.slice(i, i + chunkSize).join(" ") });
  }
  bankBlocks = shuffleArray(originalBlocks);
  selectedBlocks = [];
  setBanner(rebuildFeedback, "", "");
  drawRebuildZones(false);
}

function drawRebuildZones(showValidation) {
  answerZone.innerHTML = "";
  bankZone.innerHTML = "";
  selectedBlocks.forEach((block, idx) => {
    const el = document.createElement("div");
    el.className = "phrase-block";
    el.textContent = block.text;
    if (showValidation) el.classList.add(originalBlocks[idx] && block.text === originalBlocks[idx].text ? "correct" : "incorrect");
    el.addEventListener("click", () => { selectedBlocks.splice(idx, 1); bankBlocks.push(block); setBanner(rebuildFeedback, "", ""); drawRebuildZones(false); });
    answerZone.appendChild(el);
  });
  bankBlocks.forEach((block, idx) => {
    const el = document.createElement("div");
    el.className = "phrase-block";
    el.textContent = block.text;
    el.addEventListener("click", () => { bankBlocks.splice(idx, 1); selectedBlocks.push(block); setBanner(rebuildFeedback, "", ""); drawRebuildZones(false); });
    bankZone.appendChild(el);
  });
}

checkRebuildBtn.addEventListener("click", () => {
  if (!originalBlocks.length) return;
  drawRebuildZones(true);
  const allCorrect = selectedBlocks.length === originalBlocks.length && selectedBlocks.every((b, idx) => b.text === originalBlocks[idx].text);
  setBanner(rebuildFeedback, allCorrect ? "success" : "error", allCorrect ? "&#10003; Paragraph rebuilt in exact order." : "&#10007; Red blocks are out of order (or blocks are missing).");
});

hintBlockBtn.addEventListener("click", () => {
  if (!originalBlocks.length) return;
  let firstWrongIdx = selectedBlocks.findIndex((b, idx) => b.text !== originalBlocks[idx].text);
  if (firstWrongIdx === -1) {
    if (selectedBlocks.length === originalBlocks.length) return;
    firstWrongIdx = selectedBlocks.length;
  } else {
    bankBlocks.push(...selectedBlocks.splice(firstWrongIdx));
  }
  const needed = originalBlocks[firstWrongIdx].text;
  const bankIdx = bankBlocks.findIndex((b) => b.text === needed);
  if (bankIdx !== -1) { selectedBlocks.push(bankBlocks.splice(bankIdx, 1)[0]); drawRebuildZones(false); }
});
resetRebuildBtn.addEventListener("click", () => { if (currentCard) renderCardRebuild(currentCard.text); });
chunkSizeSelect.addEventListener("change", () => { if (currentCard) renderCardRebuild(currentCard.text); });

// MODE 3: FIRST-LETTER RECALL
function makeInitialHint(word) {
  return word.replace(/[A-Za-z0-9]+/g, (part) => part[0] + "_".repeat(Math.max(part.length - 1, 0)));
}

function renderInitialsMode(text) {
  const cleanText = text.replace(/\{\{|\}\}/g, "").trim();
  const words = cleanText.split(/\s+/);
  initialsDisplay.innerHTML = "";
  words.forEach((word) => {
    const span = document.createElement("span");
    span.className = "recall-word masked";
    span.dataset.full = word;
    span.dataset.hint = makeInitialHint(word);
    span.textContent = span.dataset.hint;
    span.addEventListener("click", () => {
      const isMasked = span.classList.contains("masked");
      span.classList.toggle("masked", !isMasked);
      span.classList.toggle("peeked", isMasked);
      span.textContent = isMasked ? span.dataset.full : span.dataset.hint;
    });
    initialsDisplay.appendChild(span);
  });
}

initialsRevealAllBtn.addEventListener("click", () => {
  initialsDisplay.querySelectorAll(".recall-word").forEach((s) => { s.classList.remove("masked"); s.classList.add("peeked"); s.textContent = s.dataset.full; });
});
initialsHideAllBtn.addEventListener("click", () => {
  initialsDisplay.querySelectorAll(".recall-word").forEach((s) => { s.classList.add("masked"); s.classList.remove("peeked"); s.textContent = s.dataset.hint; });
});

// MODE 4: VANISHING / BLIND RECALL
function initVanishMode(text) {
  blindTypeInput.value = "";
  setBanner(blindTypeResult, "", "");
  generateVanishMask(text);
}

function generateVanishMask(text) {
  const cleanText = text.replace(/\{\{|\}\}/g, "").trim();
  const words = cleanText.split(/\s+/);
  const indices = words.map((_, i) => i);
  const hideCount = Math.round((vanishLevel / 100) * words.length);
  vanishMaskIndices = new Set(shuffleArray(indices).slice(0, hideCount));
  vanishDisplay.innerHTML = "";
  words.forEach((word, idx) => {
    const span = document.createElement("span");
    if (vanishMaskIndices.has(idx)) {
      span.className = "recall-word masked";
      span.dataset.full = word;
      span.dataset.hint = "•".repeat(Math.min(word.length, 6));
      span.textContent = span.dataset.hint;
      span.addEventListener("click", () => {
        const isMasked = span.classList.contains("masked");
        span.classList.toggle("masked", !isMasked);
        span.classList.toggle("peeked", isMasked);
        span.textContent = isMasked ? span.dataset.full : span.dataset.hint;
      });
    } else {
      span.className = "recall-word";
      span.textContent = word;
    }
    vanishDisplay.appendChild(span);
  });
}

document.querySelectorAll(".vanish-lvl-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    vanishLevel = parseInt(btn.dataset.lvl, 10);
    document.querySelectorAll(".vanish-lvl-btn").forEach((b) => b.classList.toggle("active", b === btn));
    if (currentCard) generateVanishMask(currentCard.text);
  });
});
vanishReshuffleBtn.addEventListener("click", () => { if (currentCard) generateVanishMask(currentCard.text); });

checkBlindTypeBtn.addEventListener("click", () => {
  if (!currentCard) return;
  const targetWords = normalizeText(currentCard.text.replace(/\{\{|\}\}/g, ""), true).split(" ").filter(Boolean);
  const typedWords = normalizeText(blindTypeInput.value, true).split(" ").filter(Boolean);
  if (!typedWords.length) { setBanner(blindTypeResult, "error", "Type your paragraph from memory first."); return; }
  let matches = 0;
  const targetBag = [...targetWords];
  typedWords.forEach((w) => {
    const idx = targetBag.indexOf(w);
    if (idx !== -1) { matches++; targetBag.splice(idx, 1); }
  });
  const pct = Math.round((matches / targetWords.length) * 100);
  setBanner(blindTypeResult, pct >= 85 ? "success" : "info", `Accuracy: <strong>${pct}%</strong> (${matches} / ${targetWords.length} words recalled).`);
});
clearBlindTypeBtn.addEventListener("click", () => { blindTypeInput.value = ""; setBanner(blindTypeResult, "", ""); });

// MODE 5: UNSEEN QUESTION ADAPTATION
function initAdaptMode(text) {
  currentAdaptPrompt = "";
  adaptPromptText.textContent = 'Click "New Unseen Prompt" to generate a curveball question tailored to this paragraph.';
  adaptResponseInput.value = "";
  adaptOriginalBox.textContent = text.replace(/\{\{|\}\}/g, "");
  adaptOriginalBox.classList.add("hidden");
  adaptFeedbackBox.classList.add("hidden");
}

generateAdaptPromptBtn.addEventListener("click", async () => {
  if (!currentCard) return;
  const cleanPara = currentCard.text.replace(/\{\{|\}\}/g, "");
  if (!localStorage.getItem(API_KEY_STORAGE)) {
    currentAdaptPrompt = `To what extent does the core argument in your paragraph reveal deeper tensions or limitations within ${studyDeckSubject.textContent}?`;
    adaptPromptText.textContent = currentAdaptPrompt;
    return;
  }
  adaptPromptText.textContent = "Generating a curveball HSC essay question...";
  try {
    const prompt = `You are a NSW HSC exam writer for ${studyDeckSubject.textContent}. Read this student's memorised essay paragraph and write ONE challenging, unseen HSC essay question (1-2 sentences) that forces them to pivot and adapt their argument rather than regurgitate it.\n\nPARAGRAPH:\n${cleanPara}`;
    currentAdaptPrompt = (await callGeminiText(prompt)).trim();
    adaptPromptText.textContent = currentAdaptPrompt;
  } catch (err) {
    adaptPromptText.textContent = "Could not reach Gemini API. Check your key in Settings.";
  }
});

peekOriginalAdaptBtn.addEventListener("click", () => adaptOriginalBox.classList.toggle("hidden"));

gradeAdaptBtn.addEventListener("click", async () => {
  const ans = adaptResponseInput.value.trim();
  if (!ans) { adaptFeedbackBox.classList.remove("hidden"); adaptFeedbackBox.textContent = "Write your adapted topic sentence / pivot first."; return; }
  if (!localStorage.getItem(API_KEY_STORAGE)) { adaptFeedbackBox.classList.remove("hidden"); adaptFeedbackBox.textContent = "Add a Gemini API key in Settings to grade your adaptation."; return; }
  adaptFeedbackBox.classList.remove("hidden");
  adaptFeedbackBox.textContent = "Evaluating your Band 6 adaptation...";
  try {
    const prompt = `You are a strict NSW HSC marker for ${studyDeckSubject.textContent}.\nUnseen Question: ${currentAdaptPrompt || "General HSC Essay Prompt"}\nStudent's Base Memorised Paragraph: ${currentCard.text.replace(/\{\{|\}\}/g, "")}\nStudent's Adapted Pivot: ${ans}\n\nGive concise feedback:\n1. Adaptation Score (out of 10)\n2. Did they genuinely answer the curveball or just paste their memorised line?\n3. One sharper Band 6 rewrite of their topic sentence.`;
    adaptFeedbackBox.textContent = await callGeminiText(prompt);
  } catch (err) {
    adaptFeedbackBox.textContent = "Could not reach Gemini API.";
  }
});

// ===== SM-2 SPACED REPETITION =====
function calculateNextInterval(card, rating) {
  let { interval, ease, reps } = card;
  if (rating === "again") return { interval: 0, ease: Math.max(1.3, ease - 0.2), reps: 0 };
  if (rating === "hard") return { interval: reps === 0 ? 0.5 : Math.max(1, interval * 1.2), ease: Math.max(1.3, ease - 0.15), reps: reps + 1 };
  if (rating === "good") return { interval: reps === 0 ? 1 : reps === 1 ? 3 : interval * ease, ease, reps: reps + 1 };
  return { interval: reps === 0 ? 4 : interval * ease * 1.3, ease: ease + 0.15, reps: reps + 1 };
}

function updateSRSLabels(card, hEl, gEl, eEl) {
  hEl.textContent = formatInterval(calculateNextInterval(card, "hard").interval);
  gEl.textContent = formatInterval(calculateNextInterval(card, "good").interval);
  eEl.textContent = formatInterval(calculateNextInterval(card, "easy").interval);
}

document.querySelectorAll("#flashcardBox .srs-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!currentCard) return;
    const rating = btn.dataset.rating;
    const res = calculateNextInterval(currentCard, rating);
    Object.assign(currentCard, res);
    reviewHistory.push({ ts: Date.now(), deckId: activeDeckId, cardId: currentCard.id, rating });
    const finishedId = studyQueue.shift();
    if (rating === "again") {
      currentCard.due = Date.now();
      studyQueue.push(finishedId);
    } else {
      currentCard.due = Date.now() + res.interval * 86400000;
    }
    saveAll();
    updateChrome();
    loadNextCard();
  });
});

// ===== KEYBOARD & MOBILE NAVIGATION =====
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const activeFs = document.querySelector(".hsc-item.fullscreen-mode");
    if (activeFs) {
      activeFs.classList.remove("fullscreen-mode");
      const btn = activeFs.querySelector(".fullscreen-q-btn");
      if (btn) btn.innerHTML = "&#x26F6; Focus";
      document.body.style.overflow = "";
    }
  }
});

openSidebarBtn.addEventListener("click", () => { sidebar.classList.add("open"); sidebarBackdrop.classList.remove("hidden"); });
closeSidebarBtn.addEventListener("click", closeMobileSidebar);
sidebarBackdrop.addEventListener("click", closeMobileSidebar);

homeBrandBtn.addEventListener("click", () => { closeMobileSidebar(); showView("home"); });
navHomeBtn.addEventListener("click", () => { closeMobileSidebar(); showView("home"); });
navTrackerBtn.addEventListener("click", () => { closeMobileSidebar(); showView("tracker"); });
backFromTrackerBtn.addEventListener("click", () => showView("home"));
backToPillarsBtn.addEventListener("click", () => showView("home"));
cancelEditBtn.addEventListener("click", () => showView("subject"));
exitStudyBtn.addEventListener("click", () => showView("subject"));
backToSubjectCompleteBtn.addEventListener("click", () => showView("subject"));
goToTrackerCompleteBtn.addEventListener("click", () => showView("tracker"));
studyAllAgainBtn.addEventListener("click", () => startStudy(activeDeckId, false));

// ===== INIT =====
updateFocusDisplay();
showView("home");
