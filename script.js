import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ===== FIREBASE INIT =====
const firebaseConfig = {
  apiKey: "AIzaSyB4xz09YGbnuzKYd4uDOUWBhIQKCk3-5rM",
  authDomain: "hsc-67c4b.firebaseapp.com",
  projectId: "hsc-67c4b",
  storageBucket: "hsc-67c4b.firebasestorage.app",
  messagingSenderId: "456074295623",
  appId: "1:456074295623:web:500045aacb8e20c7387462",
  measurementId: "G-CD37DY4XFL",
};

let auth = null;
let db = null;
let currentUser = null;
let cloudSyncTimer = null;

try {
  const fbApp = initializeApp(firebaseConfig);
  auth = getAuth(fbApp);
  db = getFirestore(fbApp);
} catch (err) {
  console.error("Firebase init failed (running offline):", err);
}

// ===== SAFE STORAGE =====
function safeLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

if (typeof window.pdfjsLib !== "undefined") {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// ===== STORAGE KEYS (Preserves all existing data) =====
const STORAGE_KEY = "essay_memoriser_srs_v2";
const SUBJECTS_KEY = "essay_memoriser_subjects_v1";
const SETS_KEY = "essay_memoriser_sets_v1";
const SUBSETS_KEY = "essay_memoriser_subsets_v1";
const HSC_KEY = "essay_memoriser_hsc_v1";
const HISTORY_KEY = "essay_memoriser_history_v1";
const MASTERY_KEY = "essay_memoriser_mastery_v1";
const API_KEY_STORAGE = "essay_memoriser_gemini_key";
const API_MODEL_STORAGE = "essay_memoriser_gemini_model";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const DEFAULT_SUBJECTS = [
  "English Advanced",
  "Economics",
  "Legal Studies",
  "Geography",
  "Advanced Maths",
];

const NESA_VERB_GUIDES = {
  Explain: "Relate cause and effect; make relationships evident; provide why and/or how.",
  Analyse: "Identify components and the relationship between them; draw out implications.",
  Assess: "Make a judgement of value, quality, outcomes, results, or size.",
  Evaluate: "Make a judgement based on criteria; determine the value of.",
  "To what extent": "Establish a clear thesis judging the degree/limit of impact with balanced evidence.",
  Discuss: "Identify issues and provide points for and/or against.",
  "Compare and contrast": "Show how things are similar AND different.",
};

// ===== OFFICIAL NSW NESA YEAR 12 SYLLABUS MAP (MODULE ISOLATION) =====
const HSC_SYLLABUS_MAP = {
  geography: [
    {
      name: "Global Sustainability",
      keywords: [
        "sustainability", "pillar", "pillars", "esd", "ecologically sustainable",
        "global economic activity", "economic activity", "intergenerational",
        "intragenerational", "precautionary", "measuring sustainability",
        "circular economy", "sdg", "sustainable development", "triple bottom line"
      ],
      rules: `Focus Area: Global Sustainability (2022 NSW HSC Geography Syllabus).
- Covers: nature/principles of sustainability, pillars of sustainability (environmental, social, economic), measuring sustainability, and ONE global economic activity.
- Allowed open case-study phrasing (ONLY when a case study is appropriate): "With reference to ONE global economic activity you have studied...".
- NEVER hardcode a specific global economic activity (e.g. viticulture, tourism) unless in a self-contained unseen stimulus.`,
    },
    {
      name: "Rural and Urban Places",
      keywords: [
        "rural", "urban", "megacity", "megacities", "world city", "world cities",
        "large city", "urbanisation", "urban dynamics", "gentrification",
        "suburbanisation", "urban consolidation", "urban decay", "urban renewal",
        "settlement", "spatial pattern", "counter-urbanisation", "regional"
      ],
      rules: `Focus Area: Rural and Urban Places (2022 NSW HSC Geography Syllabus).
- Covers: rural and urban settlements, urbanisation, urban dynamics, megacities, world cities, and change in a rural or urban place.
- Allowed open case-study phrasing: "With reference to a rural or urban place you have studied..." or "With reference to a large city or megacity...".
- NEVER hardcode a specific school-chosen place (e.g. Barangaroo, Pyrmont) in the question stem.`,
    },
    {
      name: "Ecosystems and Global Biodiversity",
      keywords: [
        "ecosystem", "ecosystems", "biodiversity", "biophysical", "vulnerability",
        "resilience", "trophic", "food web", "succession", "flora", "fauna",
        "species", "habitat", "biosphere", "lithosphere", "hydrosphere",
        "atmosphere", "ecosystem management", "invasive", "coral", "wetland", "forest"
      ],
      rules: `Focus Area: Ecosystems and Global Biodiversity (2022 NSW HSC Geography Syllabus).
- Covers: functioning of ecosystems, biophysical interactions, vulnerability and resilience, biodiversity, human impacts, and ecosystem management/protection.
- Allowed open case-study phrasing: "With reference to ONE ecosystem you have studied..." (or TWO ecosystems).
- NEVER hardcode a specific school-chosen ecosystem (e.g. Great Barrier Reef, Homebush Bay) in the question stem.`,
    },
  ],

  economics: [
    {
      name: "Topic 1: The Global Economy",
      keywords: [
        "globalisation", "global economy", "free trade", "protection", "tariff",
        "subsidy", "quota", "wto", "imf", "world bank", "trading bloc", "eu",
        "apec", "asean", "comparative advantage", "case study", "economic development",
        "hdi", "gni", "international business cycle", "trade liberalisation"
      ],
      rules: `Topic 1: The Global Economy (NSW HSC Economics).
- Covers: globalisation, international trade, free trade vs protection, international organisations, economic growth vs development.
- Allowed case-study phrasing: "With reference to an economy other than Australia you have studied...".`,
    },
    {
      name: "Topic 2: Australia's Place in the Global Economy",
      keywords: [
        "bop", "balance of payments", "cad", "current account", "bogs", "npy",
        "capital and financial", "exchange rate", "aud", "twi", "appreciation",
        "depreciation", "terms of trade", "tot", "j-curve", "foreign debt",
        "net foreign liabilities", "valuation effect", "fta", "international competitiveness"
      ],
      rules: `Topic 2: Australia's Place in the Global Economy (NSW HSC Economics).
- Covers: Balance of Payments (BOGS, NPY, CAD, KAFA), exchange rates (AUD/TWI), terms of trade, and Australia's trade/financial flows.
- Anchor in the Australian economy; include a realistic data snapshot if stimulus is enabled.`,
    },
    {
      name: "Topic 3: Economic Issues",
      keywords: [
        "economic growth", "aggregate demand", "multiplier", "mpc", "mps",
        "unemployment", "nairu", "okun", "cyclical", "structural", "frictional",
        "inflation", "cpi", "headline", "underlying", "demand-pull", "cost-push",
        "phillips curve", "external stability", "gini", "lorenz", "inequality",
        "distribution of income", "environmental sustainability", "externality", "market failure"
      ],
      rules: `Topic 3: Economic Issues (NSW HSC Economics).
- Covers: economic growth, unemployment, inflation, external stability, distribution of income/wealth, and environmental sustainability.
- Test explicit economic relationships (e.g. AD components, multiplier, Phillips curve, Gini/Lorenz, externalities) in the Australian economy.`,
    },
    {
      name: "Topic 4: Economic Policies and Management",
      keywords: [
        "fiscal", "budget", "monetary", "rba", "cash rate", "transmission mechanism",
        "dmo", "open market", "microeconomic", "supply-side", "labour market",
        "enterprise bargaining", "fair work", "deregulation", "privatisation",
        "policy mix", "time lag", "crowding out", "automatic stabiliser", "discretionary"
      ],
      rules: `Topic 4: Economic Policies and Management (NSW HSC Economics).
- Covers: macroeconomic policies (fiscal & monetary), microeconomic/labour market policies, policy mix, effectiveness, and limitations/time lags.
- Anchor in contemporary Australian policy settings and macroeconomic objectives.`,
    },
  ],

  legal: [
    {
      name: "Core 1: Crime",
      keywords: [
        "crime", "criminal", "mens rea", "actus reus", "strict liability", "police",
        "arrest", "bail", "remand", "warrant", "interrogation", "charge", "trial",
        "jury", "adversarial", "defence", "defences", "sentencing", "punishment",
        "aggravating", "mitigating", "parole", "young offender", "doli incapax",
        "international crime", "icc", "extradition", "diversionary", "circle sentencing"
      ],
      rules: `Core 1: Crime (NSW HSC Legal Studies).
- Covers: nature of crime, criminal investigation, criminal trial, sentencing/punishment, young offenders, and international crime.
- Require NSW/Australian legislation, cases, and media/statistics in criteria; never force niche non-mandated cases in the question stem.`,
    },
    {
      name: "Core 2: Human Rights",
      keywords: [
        "human right", "human rights", "udhr", "iccpr", "icescr", "charter of rights",
        "ahrc", "abolition of slavery", "trade union", "universal suffrage",
        "self-determination", "environmental rights", "peace rights", "ngo", "igo",
        "incorporation", "ratification", "contemporary human rights"
      ],
      rules: `Core 2: Human Rights (NSW HSC Legal Studies).
- Covers: nature/development of human rights, promoting and enforcing human rights (international & Australian domestic), and a contemporary human rights issue.
- Use open phrasing for contemporary human rights issues ("a contemporary human rights issue you have studied").`,
    },
    {
      name: "Option: World Order",
      keywords: [
        "world order", "r2p", "responsibility to protect", "sanction", "sanctions",
        "unsc", "security council", "veto", "icj", "peacekeeping", "nuclear",
        "state sovereignty", "multilateralism", "jus cogens", "interstate",
        "intrastate", "regional", "conflict resolution", "geneva", "nato"
      ],
      rules: `Option: World Order (NSW HSC Legal Studies).
- Covers: nature of world order, legal and non-legal responses (UN, UNSC, ICJ, ICC, treaties, R2P, sanctions, NGOs, media), and contemporary issues.
- Allow students to apply their own international conflicts/examples unless given a self-contained stimulus.`,
    },
    {
      name: "Option: Family / Consumers / Global Environmental Protection",
      keywords: [
        "family", "marriage", "divorce", "domestic violence", "advo", "surrogacy",
        "adoption", "consumer", "acl", "credit", "warranty", "global environmental",
        "climate treaty", "paris agreement", "whaling", "biodiversity treaty"
      ],
      rules: `HSC Legal Studies Option Topic.
- Stay strictly within the exact option topic indicated by the student's focus (Family, Consumers, or Global Environmental Protection).
- Assess legal/non-legal responses using effectiveness criteria and require legislation/cases/media.`,
    },
  ],

  english: [
    {
      name: "Common Module: Texts and Human Experiences",
      keywords: [
        "human experience", "human experiences", "anomal", "paradox", "inconsistenc",
        "individual and collective", "collective", "unseen", "paper 1",
        "cold enough for snow", "1984", "crucible", "merchant of venice", "billy elliot"
      ],
      rules: `Common Module: Texts and Human Experiences (2024 Syllabus / 2027 HSC English Advanced).
- Use "author" and "audience" (NOT composer/responder). NO related text is required.
- For unseen short answers with stimulus, write an original 6-12 line literary extract with deliberate craft and ask HOW form/language features represent human experiences.`,
    },
    {
      name: "Module A: Textual Conversations",
      keywords: [
        "textual conversation", "resonances", "dissonances", "reimagin", "reframing",
        "comparative", "intertextual", "tempest", "hag-seed", "richard iii", "looking for richard",
        "mrs dalloway", "the hours", "keats", "bright star", "plath", "hughes"
      ],
      rules: `Module A: Textual Conversations (NSW HSC English Advanced).
- Focus strictly on comparative interplay, resonances/dissonances, and how shifting contexts reshape meaning between paired texts.
- Use "author" and "audience".`,
    },
    {
      name: "Module B: Critical Study of Literature",
      keywords: [
        "critical study", "textual integrity", "enduring value", "personal engagement",
        "critical engagement", "t.s. eliot", "hamlet", "king henry", "jane austen", "emma",
        "great expectations", "artist of the floating world"
      ],
      rules: `Module B: Critical Study of Literature (NSW HSC English Advanced).
- Focus strictly on textual integrity, distinctive form/language, and personal/critical evaluation of a single text.
- Use "author" and "audience".`,
    },
    {
      name: "Module C: The Craft of Writing",
      keywords: [
        "craft of writing", "imaginative", "discursive", "persuasive", "reflection",
        "motif", "voice", "stylistic", "mod c", "module c"
      ],
      rules: `Module C: The Craft of Writing (NSW HSC English Advanced).
- Focus strictly on crafting imaginative, discursive, or persuasive pieces and/or writing analytical reflection statements on stylistic choices.`,
    },
  ],

  maths: [
    {
      name: "Graphs and Equations",
      keywords: [
        "graph", "transformation", "dilation", "translation", "reflection",
        "absolute value", "inequalit", "reciprocal", "asymptote", "domain", "range"
      ],
      rules: `NSW HSC Mathematics Advanced: Graphs and Equations (MA-F2).
- Write exact algebraic/graphing problems with concrete functions and multi-part (a), (b), (c) structure.`,
    },
    {
      name: "Applications of Differentiation (MA-C3)",
      keywords: [
        "differentiation", "derivative", "stationary", "inflection", "concavity",
        "curve sketch", "optimisation", "optimization", "maximum", "minimum",
        "rate of change", "tangent", "normal", "ma-c3"
      ],
      rules: `NSW HSC Mathematics Advanced: Applications of Differentiation (MA-C3).
- Write concrete calculus problems with exact functions, intervals, and step-by-step worked solutions in 'scaffold'.`,
    },
    {
      name: "Integral Calculus (MA-C4)",
      keywords: [
        "integral", "integration", "primitive", "antiderivative", "trapezoidal",
        "area under", "area between", "definite integral", "indefinite", "ma-c4"
      ],
      rules: `NSW HSC Mathematics Advanced: Integral Calculus (MA-C4).
- Write concrete integration/area/trapezoidal rule problems with exact functions and step-by-step worked solutions in 'scaffold'.`,
    },
    {
      name: "Financial Mathematics & Series",
      keywords: [
        "sequence", "series", "arithmetic", "geometric", "limiting sum", "annuit",
        "superannuation", "loan", "repayment", "compound interest", "depreciation", "finance"
      ],
      rules: `NSW HSC Mathematics Advanced: Sequences, Series & Financial Mathematics (MA-M1).
- Write concrete numerical problems (e.g. loan tables, annuities, series proofs) with step-by-step worked solutions in 'scaffold'.`,
    },
    {
      name: "Probability & Statistical Analysis",
      keywords: [
        "probability", "random variable", "pdf", "cdf", "normal distribution",
        "z-score", "standard deviation", "variance", "bivariate", "pearson",
        "correlation", "regression", "least-squares", "scatter"
      ],
      rules: `NSW HSC Mathematics Advanced: Statistical Analysis (MA-S2 / MA-S3).
- Write concrete probability/distribution/bivariate data problems with exact datasets or PDFs and worked solutions in 'scaffold'.`,
    },
  ],
};

function getSubjectKey(subj) {
  const s = (subj || "").toLowerCase();
  if (s.includes("geo")) return "geography";
  if (s.includes("econ")) return "economics";
  if (s.includes("legal")) return "legal";
  if (s.includes("eng")) return "english";
  if (s.includes("math")) return "maths";
  return null;
}

function detectSyllabusModule(subj, selectedModule, focus, setName, contextNotes) {
  const key = getSubjectKey(subj);
  const modules = key ? HSC_SYLLABUS_MAP[key] : null;
  if (!modules) return { matched: null, excluded: [] };

  if (selectedModule && selectedModule !== "auto") {
    const exact = modules.find((m) => m.name === selectedModule);
    if (exact) {
      return {
        matched: exact,
        excluded: modules.filter((m) => m.name !== exact.name).map((m) => m.name),
      };
    }
  }

  const focusLower = (focus || "").toLowerCase();
  const setLower = (setName || "").toLowerCase();
  const notesLower = (contextNotes || "").slice(0, 3000).toLowerCase();

  let best = null;
  let bestScore = 0;

  modules.forEach((mod) => {
    let score = 0;
    const modNameLower = mod.name.toLowerCase();
    if (focusLower && focusLower.includes(modNameLower)) score += 20;
    if (setLower && setLower.includes(modNameLower)) score += 10;

    mod.keywords.forEach((kw) => {
      if (focusLower.includes(kw)) score += 6;
      if (setLower.includes(kw)) score += 3;
      if (notesLower.includes(kw)) score += 1;
    });

    if (score > bestScore) {
      bestScore = score;
      best = mod;
    }
  });

  if (best && bestScore >= 3) {
    return {
      matched: best,
      excluded: modules.filter((m) => m.name !== best.name).map((m) => m.name),
    };
  }

  return { matched: null, excluded: [], allNames: modules.map((m) => m.name) };
}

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

let syllabusMastery = safeLoad(MASTERY_KEY, {});
if (typeof syllabusMastery !== "object" || syllabusMastery === null) syllabusMastery = {};

// UI State
let activeSubject = subjects[0] || "Economics";
let lastPopulatedModuleSubject = null;
let activeSetFilter = "All";
let activeSubSetFilter = "All";
let activeSubTab = "essays";
let openHscSetName = null;
let isBlindDrillMode = false;
let blindDrillIds = [];
let drillMissedOnly = false;
let missedMcqIds = new Set();
let editingDeckId = null;

// Study State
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

// ===== DOM =====
const $ = (id) => document.getElementById(id);

const views = {
  home: $("homeView"),
  tracker: $("trackerView"),
  subject: $("subjectView"),
  editor: $("editorView"),
  study: $("studyView"),
};

const homeBrandBtn = $("homeBrandBtn");
const navHomeBtn = $("navHomeBtn");
const navTrackerBtn = $("navTrackerBtn");
const navSettingsBtn = $("navSettingsBtn");
const navAuthBtn = $("navAuthBtn");
const navAddSubjectBtn = $("navAddSubjectBtn");

// Auth Modal DOM
const authModal = $("authModal");
const closeAuthBtn = $("closeAuthBtn");
const authLoggedOutView = $("authLoggedOutView");
const authLoggedInView = $("authLoggedInView");
const googleSignInBtn = $("googleSignInBtn");
const authEmailInput = $("authEmailInput");
const authPasswordInput = $("authPasswordInput");
const emailSignInBtn = $("emailSignInBtn");
const emailSignUpBtn = $("emailSignUpBtn");
const authUserEmail = $("authUserEmail");
const authSyncStatus = $("authSyncStatus");
const forceSyncBtn = $("forceSyncBtn");
const signOutBtn = $("signOutBtn");
const authStatusMsg = $("authStatusMsg");

const settingsModal = $("settingsModal");
const closeSettingsBtn = $("closeSettingsBtn");
const apiKeyInput = $("apiKeyInput");
const apiModelInput = $("apiModelInput");
const saveSettingsBtn = $("saveSettingsBtn");
const clearApiKeyBtn = $("clearApiKeyBtn");
const exportBackupBtn = $("exportBackupBtn");
const importBackupInput = $("importBackupInput");
const settingsStatus = $("settingsStatus");

const subjectPillarsGrid = $("subjectPillarsGrid");
const totalDueStat = $("totalDueStat");
const homeRetentionStat = $("homeRetentionStat");
const homeStreakStat = $("homeStreakStat");

const backFromTrackerBtn = $("backFromTrackerBtn");
const trackerRetentionVal = $("trackerRetentionVal");
const trackerStreakVal = $("trackerStreakVal");
const trackerMasteredVal = $("trackerMasteredVal");
const trackerTotalReviewsVal = $("trackerTotalReviewsVal");
const trackerSubjectFilter = $("trackerSubjectFilter");
const trackerScheduleList = $("trackerScheduleList");

const subjectWorkspaceTitle = $("subjectWorkspaceTitle");
const renameSubjectBtn = $("renameSubjectBtn");
const deleteSubjectBtn = $("deleteSubjectBtn");
const backToPillarsBtn = $("backToPillarsBtn");
const setFilterBar = $("setFilterBar");
const addSetBtn = $("addSetBtn");
const subEssayCount = $("subEssayCount");
const subHscCount = $("subHscCount");
const subjectStatusBanner = $("subjectStatusBanner");
const newEssayInSubjectBtn = $("newEssayInSubjectBtn");
const subjectEssaysContainer = $("subjectEssaysContainer");

const bottomSubSetBar = $("bottomSubSetBar");
const bottomSubSetLabel = $("bottomSubSetLabel");
const subSetFilterBar = $("subSetFilterBar");
const addSubSetBtn = $("addSubSetBtn");

const startBlindDrillBtn = $("startBlindDrillBtn");
const toggleGeneratorBtn = $("toggleGeneratorBtn");
const closeGeneratorBtn = $("closeGeneratorBtn");
const hscGeneratorBox = $("hscGeneratorBox");
const genType = $("genType");
const genSetName = $("genSetName");
const genSubSetName = $("genSubSetName");
const genMarkRangeWrap = $("genMarkRangeWrap");
const genMarkRange = $("genMarkRange");
const genVerbWrap = $("genVerbWrap");
const genVerb = $("genVerb");
const genDifficulty = $("genDifficulty");
const genCount = $("genCount");
const genStimulusWrap = $("genStimulusWrap");
const genStimulus = $("genStimulus");
const genFocus = $("genFocus");
const genSubtleFocusWrap = $("genSubtleFocusWrap");
const genSubtleFocus = $("genSubtleFocus");
const genContextFile = $("genContextFile");
const genContextNotes = $("genContextNotes");
const generateHscBtn = $("generateHscBtn");
const hscSetsOverview = $("hscSetsOverview");
const hscSetsGrid = $("hscSetsGrid");
const hscActiveSetView = $("hscActiveSetView");
const backToHscSetsBtn = $("backToHscSetsBtn");
const activeHscSetTitle = $("activeHscSetTitle");
const activeHscSetScore = $("activeHscSetScore");
const drillMissedMcqBtn = $("drillMissedMcqBtn");
const renameActiveHscSetBtn = $("renameActiveHscSetBtn");
const resetMcqSetBtn = $("resetMcqSetBtn");
const hscActiveQuestionsList = $("hscActiveQuestionsList");

// Auto-inject Syllabus Mastery Strip at top of Practice Sets Overview
let masteryStripEl = $("masteryStripEl");
if (!masteryStripEl && hscSetsOverview) {
  masteryStripEl = document.createElement("div");
  masteryStripEl.id = "masteryStripEl";
  masteryStripEl.className = "mastery-strip hidden";
  hscSetsOverview.insertBefore(masteryStripEl, hscSetsOverview.firstChild);
}

// Auto-inject Syllabus Module selector above Target Focus
let genSyllabusModule = $("genSyllabusModule");
if (!genSyllabusModule && genFocus) {
  const focusField = genFocus.closest(".field");
  if (focusField && focusField.parentElement) {
    const modField = document.createElement("div");
    modField.className = "field full";
    modField.id = "genModuleWrap";
    modField.innerHTML = `
      <label for="genSyllabusModule">Syllabus Focus Area / Module (Locks Topic Boundary)</label>
      <select id="genSyllabusModule"></select>
    `;
    focusField.parentElement.insertBefore(modField, focusField);
    genSyllabusModule = $("genSyllabusModule");
  }
}

function populateSyllabusModules(subj) {
  if (!genSyllabusModule) return;
  const wrap = $("genModuleWrap");
  const key = getSubjectKey(subj);
  const modules = key ? HSC_SYLLABUS_MAP[key] : null;
  if (!modules || !modules.length) {
    if (wrap) wrap.classList.add("hidden");
    genSyllabusModule.innerHTML = `<option value="auto">Auto-Detect from Focus</option>`;
    return;
  }
  if (wrap) wrap.classList.remove("hidden");
  const prevVal = lastPopulatedModuleSubject === subj ? genSyllabusModule.value : "auto";
  lastPopulatedModuleSubject = subj;
  genSyllabusModule.innerHTML = `<option value="auto">Auto-Detect from Focus (Recommended)</option>`;
  modules.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.name;
    opt.textContent = m.name;
    if (m.name === prevVal) opt.selected = true;
    genSyllabusModule.appendChild(opt);
  });
}

// ===== SYLLABUS MASTERY TRAFFIC-LIGHT ENGINE =====
function getSubjectMasteryMap(subj) {
  if (!syllabusMastery[subj] || typeof syllabusMastery[subj] !== "object") {
    syllabusMastery[subj] = {};
  }
  return syllabusMastery[subj];
}

function recordDotPointScore(subj, label, moduleName, pct, manualStatus = null) {
  const cleanLabel = (label || "").trim();
  if (!cleanLabel) return null;
  const key = cleanLabel.toLowerCase().replace(/\s+/g, " ");
  const map = getSubjectMasteryMap(subj);
  const prev = map[key] || { label: cleanLabel, module: moduleName || "", attempts: 0 };

  let status = manualStatus;
  if (!status) {
    if (pct < 75) status = "red";
    else if (pct < 100) status = "amber";
    else status = "green";
  }

  map[key] = {
    label: prev.label || cleanLabel,
    module: moduleName || prev.module || "",
    status,
    lastPct: typeof pct === "number" ? pct : status === "green" ? 100 : status === "amber" ? 85 : 50,
    attempts: (prev.attempts || 0) + 1,
    updatedAt: Date.now(),
  };

  saveAll();
  renderMasteryStrip();
  return map[key];
}

function parseScoreFromAI(text, fallbackMarksStr) {
  const str = String(text || "");
  const explicit = str.match(/SCORE\s*:\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/i);
  if (explicit) {
    const got = parseFloat(explicit[1]);
    const total = parseFloat(explicit[2]);
    if (total > 0) return { got, total, pct: Math.min(100, Math.round((got / total) * 100)) };
  }
  const fallback = str.match(/(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+(?:\.\d+)?)/i);
  if (fallback) {
    const got = parseFloat(fallback[1]);
    const total = parseFloat(fallback[2]);
    if (total > 0) return { got, total, pct: Math.min(100, Math.round((got / total) * 100)) };
  }
  const maxM = parseFloat(String(fallbackMarksStr || "").match(/\d+/)?.[0] || "0");
  return maxM > 0 ? null : null;
}

function getPriorityPointsForSubject(subj) {
  const map = getSubjectMasteryMap(subj);
  const entries = Object.values(map);
  return {
    red: entries.filter((e) => e.status === "red").sort((a, b) => a.lastPct - b.lastPct),
    amber: entries.filter((e) => e.status === "amber").sort((a, b) => a.lastPct - b.lastPct),
    green: entries.filter((e) => e.status === "green"),
  };
}

function openGeneratorWithFocus(focusText, moduleName = "auto") {
  hscGeneratorBox.classList.remove("hidden");
  genType.value = "short";
  updateGenTypeUI();
  genFocus.value = focusText;
  if (genSyllabusModule && moduleName && moduleName !== "auto") {
    const exists = Array.from(genSyllabusModule.options).some((o) => o.value === moduleName);
    if (exists) genSyllabusModule.value = moduleName;
  }
  hscGeneratorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderMasteryStrip() {
  if (!masteryStripEl) return;
  const { red, amber, green } = getPriorityPointsForSubject(activeSubject);
  const all = [...red, ...amber, ...green];

  if (!all.length) {
    masteryStripEl.classList.add("hidden");
    return;
  }

  masteryStripEl.classList.remove("hidden");
  masteryStripEl.innerHTML = `
    <div class="mastery-strip-head">
      <div class="title-row">
        <strong style="font-size:0.85rem;">Syllabus Dot-Point Mastery</strong>
        <span class="mono-muted">${red.length} Red &middot; ${amber.length} Flagged &middot; ${green.length} Mastered</span>
      </div>
      <div class="btn-group">
        ${red.length ? `<button class="btn primary btn-sm" id="drillRedBtn">Drill Red (${red.length})</button>` : ""}
        ${amber.length ? `<button class="btn secondary btn-sm" id="drillAmberBtn">Polish Flagged (${amber.length})</button>` : ""}
      </div>
    </div>
    <div class="mastery-pills" id="masteryPillsWrap"></div>
  `;

  const pillsWrap = masteryStripEl.querySelector("#masteryPillsWrap");
  all.forEach((item) => {
    const key = item.label.toLowerCase().replace(/\s+/g, " ");
    const pill = document.createElement("button");
    pill.className = `m-pill ${item.status}`;
    pill.title = `${item.module ? item.module + " · " : ""}Click to generate targeted practice`;
    pill.innerHTML = `
      <span>${escapeHTML(item.label)}</span>
      <span class="m-pill-pct">${item.lastPct}%</span>
      <span class="m-pill-del" title="Remove">&times;</span>
    `;
    pill.addEventListener("click", (e) => {
      if (e.target.classList.contains("m-pill-del")) {
        e.stopPropagation();
        delete getSubjectMasteryMap(activeSubject)[key];
        saveAll();
        renderMasteryStrip();
        return;
      }
      openGeneratorWithFocus(item.label, item.module || "auto");
    });
    pillsWrap.appendChild(pill);
  });

  const drillRedBtn = masteryStripEl.querySelector("#drillRedBtn");
  if (drillRedBtn) {
    drillRedBtn.addEventListener("click", () => {
      const topRed = red.slice(0, 4);
      const uniqueMods = [...new Set(topRed.map((r) => r.module).filter(Boolean))];
      openGeneratorWithFocus(
        topRed.map((r) => r.label).join(", "),
        uniqueMods.length === 1 ? uniqueMods[0] : "auto"
      );
    });
  }

  const drillAmberBtn = masteryStripEl.querySelector("#drillAmberBtn");
  if (drillAmberBtn) {
    drillAmberBtn.addEventListener("click", () => {
      const topAmber = amber.slice(0, 4);
      const uniqueMods = [...new Set(topAmber.map((a) => a.module).filter(Boolean))];
      openGeneratorWithFocus(
        topAmber.map((a) => a.label).join(", "),
        uniqueMods.length === 1 ? uniqueMods[0] : "auto"
      );
    });
  }
}

const editorHeading = $("editorHeading");
const cancelEditBtn = $("cancelEditBtn");
const essayTitleInput = $("essayTitle");
const essaySubjectSelect = $("essaySubjectSelect");
const essaySetSelect = $("essaySetSelect");
const addSetEditorBtn = $("addSetEditorBtn");
const essaySubSetSelect = $("essaySubSetSelect");
const addSubSetEditorBtn = $("addSubSetEditorBtn");
const essayInput = $("essayInput");
const editorWordCount = $("editorWordCount");
const markClozeBtn = $("markClozeBtn");
const autoClozeBtn = $("autoClozeBtn");
const clearClozeTagsBtn = $("clearClozeTagsBtn");
const saveEssayBtn = $("saveEssayBtn");
const saveStatus = $("saveStatus");

const studyDeckSubject = $("studyDeckSubject");
const studyDeckSet = $("studyDeckSet");
const studyDeckTitle = $("studyDeckTitle");
const studyProgress = $("studyProgress");
const exitStudyBtn = $("exitStudyBtn");
const flashcardBox = $("flashcardBox");
const sessionCompleteBox = $("sessionCompleteBox");
const backToSubjectCompleteBtn = $("backToSubjectCompleteBtn");
const goToTrackerCompleteBtn = $("goToTrackerCompleteBtn");
const studyAllAgainBtn = $("studyAllAgainBtn");
const cardParaLabel = $("cardParaLabel");

const clozeAllModeBtn = $("clozeAllModeBtn");
const clozeOneModeBtn = $("clozeOneModeBtn");
const oneByOneNav = $("oneByOneNav");
const prevBlankBtn = $("prevBlankBtn");
const nextBlankBtn = $("nextBlankBtn");
const blankCounter = $("blankCounter");
const clozeFeedbackBanner = $("clozeFeedbackBanner");
const clozeDisplay = $("clozeDisplay");
const checkClozeBtn = $("checkClozeBtn");
const revealClozeBtn = $("revealClozeBtn");
const resetClozeBtn = $("resetClozeBtn");
const lenientModeCheckbox = $("lenientMode");

const chunkSizeSelect = $("chunkSizeSelect");
const checkRebuildBtn = $("checkRebuildBtn");
const hintBlockBtn = $("hintBlockBtn");
const resetRebuildBtn = $("resetRebuildBtn");
const answerZone = $("answerZone");
const bankZone = $("bankZone");
const rebuildFeedback = $("rebuildFeedback");

const initialsDisplay = $("initialsDisplay");
const initialsRevealAllBtn = $("initialsRevealAllBtn");
const initialsHideAllBtn = $("initialsHideAllBtn");

const vanishDisplay = $("vanishDisplay");
const vanishReshuffleBtn = $("vanishReshuffleBtn");
const dictateBlindBtn = $("dictateBlindBtn");
const blindTypeInput = $("blindTypeInput");
const checkBlindTypeBtn = $("checkBlindTypeBtn");
const clearBlindTypeBtn = $("clearBlindTypeBtn");
const blindTypeResult = $("blindTypeResult");

const generateAdaptPromptBtn = $("generateAdaptPromptBtn");
const adaptPromptText = $("adaptPromptText");
const adaptResponseInput = $("adaptResponseInput");
const gradeAdaptBtn = $("gradeAdaptBtn");
const peekOriginalAdaptBtn = $("peekOriginalAdaptBtn");
const adaptOriginalBox = $("adaptOriginalBox");
const adaptFeedbackBox = $("adaptFeedbackBox");

const timeHard = $("timeHard");
const timeGood = $("timeGood");
const timeEasy = $("timeEasy");

// ===== FIREBASE AUTH & CLOUD SYNC =====
function updateAuthUI(syncLabel = null) {
  if (!navAuthBtn) return;
  if (currentUser) {
    navAuthBtn.innerHTML = `<span class="sync-dot"></span>${syncLabel || "Synced"}`;
    if (authLoggedOutView) authLoggedOutView.classList.add("hidden");
    if (authLoggedInView) authLoggedInView.classList.remove("hidden");
    if (authUserEmail) authUserEmail.textContent = currentUser.email || currentUser.displayName || "Signed In";
    if (authSyncStatus && syncLabel) authSyncStatus.textContent = syncLabel;
  } else {
    navAuthBtn.textContent = "Sign In";
    if (authLoggedOutView) authLoggedOutView.classList.remove("hidden");
    if (authLoggedInView) authLoggedInView.classList.add("hidden");
  }
}

async function pushToCloudNow() {
  if (!currentUser || !db) return;
  updateAuthUI("Saving...");
  try {
    const ref = doc(db, "users", currentUser.uid, "data", "hub");
    await setDoc(ref, {
      subjects,
      subjectSets,
      subjectSubSets,
      decks,
      hscQuestions,
      reviewHistory,
      syllabusMastery,
      apiKey: localStorage.getItem(API_KEY_STORAGE) || "",
      apiModel: getApiModel(),
      updatedAt: Date.now(),
    });
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    updateAuthUI("Synced");
    if (authSyncStatus) authSyncStatus.textContent = `Last synced at ${timeStr}`;
  } catch (err) {
    console.error("Cloud sync error:", err);
    updateAuthUI("Sync Error");
    if (authSyncStatus) authSyncStatus.textContent = `Sync error: ${err.message}`;
  }
}

function scheduleCloudSync() {
  if (!currentUser || !db) return;
  clearTimeout(cloudSyncTimer);
  updateAuthUI("Saving...");
  cloudSyncTimer = setTimeout(pushToCloudNow, 800);
}

async function loadFromCloud(user) {
  if (!user || !db) return;
  updateAuthUI("Loading...");
  try {
    const ref = doc(db, "users", user.uid, "data", "hub");
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data();
      const cloudHasContent =
        (Array.isArray(data.decks) && data.decks.length > 0) ||
        (Array.isArray(data.hscQuestions) && data.hscQuestions.length > 0);
      const localHasContent = decks.length > 0 || hscQuestions.length > 0;

      if (!cloudHasContent && localHasContent) {
        await pushToCloudNow();
        return;
      }

      if (Array.isArray(data.subjects) && data.subjects.length) subjects = data.subjects;
      if (data.subjectSets && typeof data.subjectSets === "object") subjectSets = data.subjectSets;
      if (data.subjectSubSets && typeof data.subjectSubSets === "object") subjectSubSets = data.subjectSubSets;
      if (Array.isArray(data.decks)) decks = data.decks;
      if (Array.isArray(data.hscQuestions)) hscQuestions = data.hscQuestions;
      if (Array.isArray(data.reviewHistory)) reviewHistory = data.reviewHistory;
      if (data.syllabusMastery && typeof data.syllabusMastery === "object") syllabusMastery = data.syllabusMastery;

      if (data.apiKey && !localStorage.getItem(API_KEY_STORAGE)) {
        localStorage.setItem(API_KEY_STORAGE, data.apiKey);
      }
      if (data.apiModel && data.apiModel !== "gemini-2.5-flash") {
        localStorage.setItem(API_MODEL_STORAGE, data.apiModel);
      }

      if (!subjects.includes(activeSubject)) activeSubject = subjects[0] || "Economics";
      saveAll(true);

      if (views.home.classList.contains("active")) renderHome();
      else if (views.tracker.classList.contains("active")) renderTracker();
      else if (views.subject.classList.contains("active")) renderSubjectWorkspace();

      updateAuthUI("Synced");
      if (authSyncStatus) authSyncStatus.textContent = "Loaded from cloud";
    } else {
      await pushToCloudNow();
    }
  } catch (err) {
    console.error("Cloud load error:", err);
    updateAuthUI("Sync Error");
    if (authStatusMsg) {
      authStatusMsg.textContent = `Could not load cloud data: ${err.message}`;
      authStatusMsg.style.color = "var(--scarlet)";
    }
  }
}

if (auth) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    updateAuthUI();
    if (user) await loadFromCloud(user);
  });
}

if (navAuthBtn && authModal) {
  navAuthBtn.addEventListener("click", () => {
    if (authStatusMsg) authStatusMsg.textContent = "";
    updateAuthUI();
    authModal.classList.remove("hidden");
  });
}
if (closeAuthBtn && authModal) closeAuthBtn.addEventListener("click", () => authModal.classList.add("hidden"));

if (googleSignInBtn && auth) {
  googleSignInBtn.addEventListener("click", async () => {
    authStatusMsg.textContent = "Opening Google Sign-In...";
    authStatusMsg.style.color = "var(--muted)";
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      authStatusMsg.textContent = "Signed in!";
      authStatusMsg.style.color = "var(--success)";
      setTimeout(() => authModal.classList.add("hidden"), 500);
    } catch (err) {
      authStatusMsg.textContent = err.message || "Google sign-in failed.";
      authStatusMsg.style.color = "var(--scarlet)";
    }
  });
}

if (emailSignInBtn && auth) {
  emailSignInBtn.addEventListener("click", async () => {
    const email = authEmailInput.value.trim(), pass = authPasswordInput.value;
    if (!email || !pass) { authStatusMsg.textContent = "Enter both email and password."; authStatusMsg.style.color = "var(--scarlet)"; return; }
    authStatusMsg.textContent = "Signing in..."; authStatusMsg.style.color = "var(--muted)";
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      authStatusMsg.textContent = "Signed in!"; authStatusMsg.style.color = "var(--success)";
      setTimeout(() => authModal.classList.add("hidden"), 500);
    } catch (err) { authStatusMsg.textContent = err.message || "Sign-in failed."; authStatusMsg.style.color = "var(--scarlet)"; }
  });
}

if (emailSignUpBtn && auth) {
  emailSignUpBtn.addEventListener("click", async () => {
    const email = authEmailInput.value.trim(), pass = authPasswordInput.value;
    if (!email || pass.length < 6) { authStatusMsg.textContent = "Enter a valid email and a password of 6+ characters."; authStatusMsg.style.color = "var(--scarlet)"; return; }
    authStatusMsg.textContent = "Creating account..."; authStatusMsg.style.color = "var(--muted)";
    try {
      await createUserWithEmailAndPassword(auth, email, pass);
      authStatusMsg.textContent = "Account created & synced!"; authStatusMsg.style.color = "var(--success)";
      setTimeout(() => authModal.classList.add("hidden"), 600);
    } catch (err) { authStatusMsg.textContent = err.message || "Account creation failed."; authStatusMsg.style.color = "var(--scarlet)"; }
  });
}

if (forceSyncBtn) forceSyncBtn.addEventListener("click", () => pushToCloudNow());
if (signOutBtn && auth) {
  signOutBtn.addEventListener("click", async () => {
    await signOut(auth);
    authStatusMsg.textContent = "Signed out (local copy kept on this device).";
    authStatusMsg.style.color = "var(--muted)";
    updateAuthUI();
  });
}

// ===== VOICE DICTATION =====
let activeRecognition = null;
let activeDictateBtn = null;

function stopDictation() {
  if (activeRecognition) {
    const prev = activeRecognition;
    activeRecognition = null;
    try { prev.stop(); } catch (e) {}
  }
  if (activeDictateBtn) {
    activeDictateBtn.classList.remove("recording");
    activeDictateBtn.innerHTML = "&#127908; Dictate";
    activeDictateBtn = null;
  }
}

function attachDictation(btn, targetTextarea) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) { btn.title = "Voice dictation not supported in this browser"; btn.style.opacity = "0.4"; return; }
  btn.addEventListener("click", () => {
    if (activeDictateBtn === btn) { stopDictation(); return; }
    stopDictation();
    const rec = new SpeechRec();
    rec.lang = "en-AU"; rec.continuous = true; rec.interimResults = false;
    activeRecognition = rec; activeDictateBtn = btn;
    btn.classList.add("recording"); btn.innerHTML = "&#9632; Stop";
    rec.onresult = (e) => {
      let transcript = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) transcript += e.results[i][0].transcript + " ";
      }
      if (transcript) { targetTextarea.value = (targetTextarea.value + " " + transcript).trim(); targetTextarea.dispatchEvent(new Event("input")); }
    };
    rec.onend = () => { if (activeRecognition === rec) stopDictation(); };
    rec.start();
  });
}
attachDictation(dictateBlindBtn, blindTypeInput);

// ===== IMAGE RESIZER FOR HANDWRITTEN PHOTO MARKING =====
function processHandwritingPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale); height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ name: file.name, previewUrl: compressedUrl, mimeType: "image/jpeg", data: compressedUrl.split(",")[1] });
      };
      img.onerror = () => {
        const parts = String(dataUrl).split(",");
        resolve({ name: file.name, previewUrl: dataUrl, mimeType: file.type || "image/jpeg", data: parts[1] || "" });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// ===== HELPERS =====
function getSetsForSubject(subj) { if (!Array.isArray(subjectSets[subj])) subjectSets[subj] = []; return subjectSets[subj]; }
function ensureSetExists(subj, setName) {
  const clean = (setName || "Uncategorised").trim() || "Uncategorised";
  const list = getSetsForSubject(subj);
  if (!list.includes(clean)) list.push(clean);
  return clean;
}
function subSetKey(subj, setName) { return `${subj}::${setName}`; }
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
    opt.value = sub; opt.textContent = sub;
    if (sub === selectedVal) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

function saveAll(skipCloud = false) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
    localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
    localStorage.setItem(SETS_KEY, JSON.stringify(subjectSets));
    localStorage.setItem(SUBSETS_KEY, JSON.stringify(subjectSubSets));
    localStorage.setItem(HSC_KEY, JSON.stringify(hscQuestions));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(reviewHistory));
    localStorage.setItem(MASTERY_KEY, JSON.stringify(syllabusMastery));
  } catch (e) { console.error("Failed to save to localStorage:", e); }
  if (!skipCloud) scheduleCloudSync();
}

function clearAllTimers() { Object.keys(activeTimers).forEach((k) => { clearInterval(activeTimers[k]); delete activeTimers[k]; }); }
function showView(name) {
  clearAllTimers(); stopDictation(); document.body.style.overflow = "";
  Object.values(views).forEach((v) => v.classList.remove("active"));
  views[name].classList.add("active");
  navHomeBtn.classList.toggle("active", name === "home" || name === "subject");
  navTrackerBtn.classList.toggle("active", name === "tracker");
  if (name === "home") renderHome();
  if (name === "tracker") renderTracker();
  if (name === "subject") renderSubjectWorkspace();
  renderBottomSubSetBar();
}
function escapeHTML(str) { return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function normalizeText(str, lenient) { let clean = str.trim().replace(/\s+/g, " "); if (lenient) clean = clean.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, ""); return clean; }
function shuffleArray(arr) { const copy = [...arr]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
function formatInterval(days) { return days < 1 ? `${Math.round(days * 24)}h` : `${Math.round(days)}d`; }
function formatDueCountdown(dueMs) {
  const diff = dueMs - Date.now();
  if (diff <= 0) return "Due Now";
  const hrs = diff / 3600000;
  if (hrs < 24) return `In ${Math.max(1, Math.round(hrs))}h`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}
function formatClock(totalSeconds) { return `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`; }
function setBanner(el, type, htmlContent) { if (!htmlContent) { el.className = "banner hidden"; el.innerHTML = ""; return; } el.className = `banner ${type}`; el.innerHTML = htmlContent; }
function groupBySet(items) { const map = {}; items.forEach((item) => { const s = item.set || "Uncategorised"; if (!map[s]) map[s] = []; map[s].push(item); }); return map; }

// ===== BOTTOM SUB-SET DOCK =====
function renderBottomSubSetBar() {
  const currentSet = !isBlindDrillMode && (openHscSetName || (activeSetFilter !== "All" ? activeSetFilter : null));
  const inSubjectView = views.subject.classList.contains("active");
  if (!inSubjectView || !currentSet) { bottomSubSetBar.classList.add("hidden"); document.body.classList.remove("has-bottom-dock"); return; }
  bottomSubSetBar.classList.remove("hidden"); document.body.classList.add("has-bottom-dock"); bottomSubSetLabel.textContent = `${currentSet}`;

  const subNames = new Set(getSubSetsForSet(activeSubject, currentSet));
  decks.filter((d) => d.subject === activeSubject && (d.set || "Uncategorised") === currentSet && d.subSet).forEach((d) => subNames.add(d.subSet));
  hscQuestions.filter((h) => h.subject === activeSubject && (h.set || "Uncategorised") === currentSet && h.subSet).forEach((h) => subNames.add(h.subSet));

  subSetFilterBar.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.className = `set-pill ${activeSubSetFilter === "All" ? "active" : ""}`; allBtn.textContent = "All";
  allBtn.addEventListener("click", () => { activeSubSetFilter = "All"; renderSubjectWorkspace(); });
  subSetFilterBar.appendChild(allBtn);

  Array.from(subNames).forEach((subName) => {
    const pill = document.createElement("button");
    pill.className = `set-pill ${activeSubSetFilter === subName ? "active" : ""}`;
    pill.innerHTML = `<span>${escapeHTML(subName)}</span><span class="set-pill-act ren" title="Rename">&#9998;</span><span class="set-pill-act del" title="Delete">&times;</span>`;
    pill.addEventListener("click", (e) => {
      if (e.target.classList.contains("ren")) {
        e.stopPropagation();
        const next = prompt(`Rename sub-set "${subName}" to:`, subName);
        if (!next || !next.trim() || next.trim() === subName) return;
        const trimmed = next.trim(), list = getSubSetsForSet(activeSubject, currentSet), idx = list.indexOf(subName);
        if (idx !== -1) list[idx] = trimmed; else list.push(trimmed);
        decks.forEach((d) => { if (d.subject === activeSubject && d.set === currentSet && d.subSet === subName) d.subSet = trimmed; });
        hscQuestions.forEach((h) => { if (h.subject === activeSubject && h.set === currentSet && h.subSet === subName) h.subSet = trimmed; });
        if (activeSubSetFilter === subName) activeSubSetFilter = trimmed;
        saveAll(); renderSubjectWorkspace(); return;
      }
      if (e.target.classList.contains("del")) {
        e.stopPropagation();
        if (!confirm(`Remove sub-set "${subName}"?`)) return;
        subjectSubSets[subSetKey(activeSubject, currentSet)] = getSubSetsForSet(activeSubject, currentSet).filter((s) => s !== subName);
        decks.forEach((d) => { if (d.subject === activeSubject && d.set === currentSet && d.subSet === subName) d.subSet = ""; });
        hscQuestions.forEach((h) => { if (h.subject === activeSubject && h.set === currentSet && h.subSet === subName) h.subSet = ""; });
        if (activeSubSetFilter === subName) activeSubSetFilter = "All";
        saveAll(); renderSubjectWorkspace(); return;
      }
      activeSubSetFilter = subName; renderSubjectWorkspace();
    });
    subSetFilterBar.appendChild(pill);
  });
}

addSubSetBtn.addEventListener("click", () => {
  const currentSet = openHscSetName || (activeSetFilter !== "All" ? activeSetFilter : null);
  if (!currentSet) return;
  const name = prompt(`New Sub-set inside "${currentSet}":`);
  if (!name || !name.trim()) return;
  activeSubSetFilter = ensureSubSetExists(activeSubject, currentSet, name);
  saveAll(); renderSubjectWorkspace();
});

// ===== GENERATOR TOGGLES =====
toggleGeneratorBtn.addEventListener("click", () => hscGeneratorBox.classList.toggle("hidden"));
closeGeneratorBtn.addEventListener("click", () => hscGeneratorBox.classList.add("hidden"));

function updateGenTypeUI() {
  const isMcq = genType.value === "mcq";
  genMarkRangeWrap.classList.toggle("hidden", isMcq);
  genVerbWrap.classList.toggle("hidden", isMcq);
  genStimulusWrap.classList.toggle("hidden", isMcq);
  genSubtleFocusWrap.classList.toggle("hidden", isMcq);
  if (isMcq && parseInt(genCount.value, 10) < 6) genCount.value = "10";
}
genType.addEventListener("change", updateGenTypeUI);
updateGenTypeUI();

// ===== ANALYTICS =====
function getOverallRetention() { if (!reviewHistory.length) return null; return Math.round((reviewHistory.filter((r) => r.rating !== "again").length / reviewHistory.length) * 100); }
function getDeckRetention(deckId) { const logs = reviewHistory.filter((r) => r.deckId === deckId); return logs.length ? Math.round((logs.filter((r) => r.rating !== "again").length / logs.length) * 100) : null; }
function getDeckMastery(deck) { if (!deck.cards || !deck.cards.length) return 0; return Math.round((deck.cards.reduce((s, c) => s + Math.min(1, (c.interval || 0) / 7), 0) / deck.cards.length) * 100); }
function getDeckNextDue(deck) { return deck.cards && deck.cards.length ? Math.min(...deck.cards.map((c) => c.due || Date.now())) : Date.now(); }
function getStudyStreak() {
  if (!reviewHistory.length) return 0;
  const daySet = new Set(reviewHistory.map((r) => new Date(r.ts).toISOString().slice(0, 10)));
  let streak = 0; const d = new Date();
  if (!daySet.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (daySet.has(d.toISOString().slice(0, 10))) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}

// ===== TRACKER =====
function renderTracker() {
  const ret = getOverallRetention(), streak = getStudyStreak();
  let totalParas = 0, masteredParas = 0;
  decks.forEach((d) => { totalParas += d.cards.length; masteredParas += d.cards.filter((c) => (c.interval || 0) >= 7).length; });

  trackerRetentionVal.textContent = ret !== null ? `${ret}%` : "--%";
  trackerStreakVal.textContent = `${streak} day${streak === 1 ? "" : "s"}`;
  trackerMasteredVal.textContent = `${masteredParas} / ${totalParas}`;
  trackerTotalReviewsVal.textContent = reviewHistory.length;

  const currentFilter = trackerSubjectFilter.value || "All";
  trackerSubjectFilter.innerHTML = `<option value="All">All Subjects</option>`;
  subjects.forEach((s) => { const opt = document.createElement("option"); opt.value = s; opt.textContent = s; if (s === currentFilter) opt.selected = true; trackerSubjectFilter.appendChild(opt); });

  const filtered = decks.filter((d) => currentFilter === "All" || d.subject === currentFilter).sort((a, b) => getDeckNextDue(a) - getDeckNextDue(b));
  if (!filtered.length) { trackerScheduleList.innerHTML = `<div class="empty-state">No essays scheduled yet.</div>`; return; }

  trackerScheduleList.innerHTML = "";
  const now = Date.now();
  filtered.forEach((deck) => {
    const nextDue = getDeckNextDue(deck), dueCount = deck.cards.filter((c) => c.due <= now).length, mastery = getDeckMastery(deck), deckRet = getDeckRetention(deck.id), isDue = dueCount > 0;
    const row = document.createElement("div");
    row.className = `tracker-row ${isDue ? "due-now" : ""}`;
    row.innerHTML = `
      <div style="flex:1; min-width:220px;">
        <div class="title-row" style="margin-bottom:4px;">
          <span class="tag">${escapeHTML(deck.subject)}</span>
          <span class="tag muted-tag">${escapeHTML(deck.set || "Uncategorised")}</span>
          <strong style="font-size:0.95rem;">${escapeHTML(deck.title)}</strong>
        </div>
        <div class="deck-meta">
          <span class="${isDue ? "due-text" : ""}">${isDue ? `${dueCount} due now` : `Next: ${formatDueCountdown(nextDue)}`}</span>
          <span>&middot;</span><span>Mastery ${mastery}%</span><span>&middot;</span><span>Retention ${deckRet !== null ? `${deckRet}%` : "--"}</span>
        </div>
        <div class="mastery-bar"><div class="mastery-fill" style="width:${mastery}%;"></div></div>
      </div>
      <button class="btn ${isDue ? "primary" : "secondary"} btn-sm revise-now-btn">${isDue ? `Revise (${dueCount})` : "Practice"}</button>
    `;
    row.querySelector(".revise-now-btn").addEventListener("click", () => { activeSubject = deck.subject; startStudy(deck.id, isDue); });
    trackerScheduleList.appendChild(row);
  });
}
trackerSubjectFilter.addEventListener("change", renderTracker);

// ===== SUBJECT & SET MANAGEMENT =====
function renameSubject(oldName) {
  const next = prompt(`Rename subject "${oldName}" to:`, oldName);
  if (!next || !next.trim() || next.trim() === oldName) return;
  const trimmed = next.trim();
  if (subjects.includes(trimmed)) { alert("Subject already exists."); return; }
  subjects = subjects.map((s) => (s === oldName ? trimmed : s));
  subjectSets[trimmed] = subjectSets[oldName] || []; delete subjectSets[oldName];
  if (syllabusMastery[oldName]) { syllabusMastery[trimmed] = syllabusMastery[oldName]; delete syllabusMastery[oldName]; }
  Object.keys(subjectSubSets).forEach((k) => {
    if (k.startsWith(`${oldName}::`)) { subjectSubSets[subSetKey(trimmed, k.slice(oldName.length + 2))] = subjectSubSets[k]; delete subjectSubSets[k]; }
  });
  decks.forEach((d) => { if (d.subject === oldName) d.subject = trimmed; });
  hscQuestions.forEach((h) => { if (h.subject === oldName) h.subject = trimmed; });
  if (activeSubject === oldName) activeSubject = trimmed;
  saveAll();
  views.subject.classList.contains("active") ? renderSubjectWorkspace() : renderHome();
}

function deleteSubject(subj) {
  if (!confirm(`Delete "${subj}" and all of its essays and practice sets?`)) return;
  subjects = subjects.filter((s) => s !== subj);
  delete subjectSets[subj];
  delete syllabusMastery[subj];
  Object.keys(subjectSubSets).forEach((k) => { if (k.startsWith(`${subj}::`)) delete subjectSubSets[k]; });
  decks = decks.filter((d) => d.subject !== subj);
  hscQuestions = hscQuestions.filter((h) => h.subject !== subj);
  if (activeSubject === subj) { activeSubject = subjects[0] || ""; activeSetFilter = "All"; activeSubSetFilter = "All"; }
  saveAll(); showView("home");
}

function renameSet(subj, oldSetName) {
  const next = prompt(`Rename set "${oldSetName}" to:`, oldSetName);
  if (!next || !next.trim() || next.trim() === oldSetName) return;
  const trimmed = next.trim(), list = getSetsForSubject(subj), idx = list.indexOf(oldSetName);
  if (idx !== -1) list[idx] = trimmed; else if (!list.includes(trimmed)) list.push(trimmed);
  const oldKey = subSetKey(subj, oldSetName);
  if (subjectSubSets[oldKey]) { subjectSubSets[subSetKey(subj, trimmed)] = subjectSubSets[oldKey]; delete subjectSubSets[oldKey]; }
  decks.forEach((d) => { if (d.subject === subj && d.set === oldSetName) d.set = trimmed; });
  hscQuestions.forEach((h) => { if (h.subject === subj && h.set === oldSetName) h.set = trimmed; });
  if (activeSetFilter === oldSetName) activeSetFilter = trimmed;
  if (openHscSetName === oldSetName) openHscSetName = trimmed;
  saveAll(); renderSubjectWorkspace();
}

function deleteSet(subj, setName) {
  if (!confirm(`Remove set "${setName}"? Items inside will move to "Uncategorised".`)) return;
  subjectSets[subj] = getSetsForSubject(subj).filter((s) => s !== setName);
  delete subjectSubSets[subSetKey(subj, setName)];
  decks.forEach((d) => { if (d.subject === subj && d.set === setName) { d.set = "Uncategorised"; d.subSet = ""; } });
  hscQuestions.forEach((h) => { if (h.subject === subj && h.set === setName) { h.set = "Uncategorised"; h.subSet = ""; } });
  if (activeSetFilter === setName) { activeSetFilter = "All"; activeSubSetFilter = "All"; }
  if (openHscSetName === setName) { openHscSetName = null; activeSubSetFilter = "All"; }
  saveAll(); renderSubjectWorkspace();
}

renameSubjectBtn.addEventListener("click", () => renameSubject(activeSubject));
deleteSubjectBtn.addEventListener("click", () => { if (activeSubject) deleteSubject(activeSubject); });

// ===== SETTINGS & BACKUP =====
function getApiModel() {
  const saved = localStorage.getItem(API_MODEL_STORAGE);
  if (!saved || saved === "gemini-2.5-flash") return DEFAULT_MODEL;
  return saved;
}

navSettingsBtn.addEventListener("click", () => {
  apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";
  apiModelInput.value = getApiModel();
  settingsStatus.textContent = "";
  settingsModal.classList.remove("hidden");
});
closeSettingsBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));

saveSettingsBtn.addEventListener("click", () => {
  localStorage.setItem(API_KEY_STORAGE, apiKeyInput.value.trim());
  localStorage.setItem(API_MODEL_STORAGE, apiModelInput.value.trim() || DEFAULT_MODEL);
  scheduleCloudSync();
  settingsStatus.textContent = "Saved."; settingsStatus.style.color = "var(--success)";
  setTimeout(() => settingsModal.classList.add("hidden"), 500);
});

clearApiKeyBtn.addEventListener("click", () => {
  localStorage.removeItem(API_KEY_STORAGE); apiKeyInput.value = "";
  scheduleCloudSync();
  settingsStatus.textContent = "API key removed."; settingsStatus.style.color = "var(--muted)";
});

exportBackupBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ subjects, subjectSets, subjectSubSets, decks, hscQuestions, reviewHistory, syllabusMastery }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `hsc-harness-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  URL.revokeObjectURL(url);
  settingsStatus.textContent = "Backup exported."; settingsStatus.style.color = "var(--success)";
});

importBackupInput.addEventListener("change", (e) => {
  const file = e.target.files[0]; if (!file) return;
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
      if (data.syllabusMastery) syllabusMastery = data.syllabusMastery;
      saveAll();
      settingsStatus.textContent = "Restored."; settingsStatus.style.color = "var(--success)";
      showView("home");
    } catch (err) { settingsStatus.textContent = "Invalid backup file."; settingsStatus.style.color = "var(--scarlet)"; }
  };
  reader.readAsText(file); e.target.value = "";
});

// ===== INDEX HOMEPAGE =====
function renderHome() {
  const now = Date.now();
  let totalDue = 0;
  decks.forEach((d) => { totalDue += d.cards.filter((c) => c.due <= now).length; });
  const ret = getOverallRetention();
  totalDueStat.textContent = totalDue;
  homeRetentionStat.textContent = ret !== null ? `${ret}%` : "--%";
  homeStreakStat.textContent = `${getStudyStreak()}d`;

  subjectPillarsGrid.innerHTML = "";
  if (!subjects.length) {
    subjectPillarsGrid.innerHTML = `<div class="empty-state" style="margin-top:18px;">No subjects yet. Click <strong>+ Subject</strong> above to begin.</div>`;
    return;
  }

  subjects.forEach((subj, idx) => {
    const subjDecks = decks.filter((d) => d.subject === subj);
    const subjHsc = hscQuestions.filter((h) => h.subject === subj);
    const { red } = getPriorityPointsForSubject(subj);
    let dueCount = 0;
    subjDecks.forEach((d) => { dueCount += d.cards.filter((c) => c.due <= now).length; });

    const row = document.createElement("div");
    row.className = "subject-row";
    row.innerHTML = `
      <div class="subject-row-left">
        <span class="row-num">${String(idx + 1).padStart(2, "0")}</span>
        <span class="row-title">${escapeHTML(subj)}</span>
      </div>
      <div class="subject-row-right">
        <span class="row-meta">${subjDecks.length}e &middot; ${subjHsc.length}q${red.length ? ` &middot; <span style="color:#fca5a5;">${red.length} red</span>` : ""}</span>
        <span class="due-pill ${dueCount === 0 ? "clear" : ""}">${dueCount} due</span>
        <div class="row-actions">
          <button class="icon-btn rename-subj-btn" title="Rename">&#9998;</button>
          <button class="icon-btn del del-subj-btn" title="Delete">&times;</button>
        </div>
        <span class="row-arrow">&rarr;</span>
      </div>
    `;

    row.querySelector(".rename-subj-btn").addEventListener("click", (e) => { e.stopPropagation(); renameSubject(subj); });
    row.querySelector(".del-subj-btn").addEventListener("click", (e) => { e.stopPropagation(); deleteSubject(subj); });
    row.addEventListener("click", () => {
      activeSubject = subj; activeSetFilter = "All"; activeSubSetFilter = "All"; activeSubTab = "essays"; openHscSetName = null; isBlindDrillMode = false;
      setBanner(subjectStatusBanner, "", "");
      showView("subject");
    });
    subjectPillarsGrid.appendChild(row);
  });
}

navAddSubjectBtn.addEventListener("click", () => {
  const name = prompt("New subject name (e.g. Modern History, Chemistry):");
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  if (!subjects.includes(trimmed)) { subjects.push(trimmed); getSetsForSubject(trimmed); saveAll(); }
  activeSubject = trimmed; activeSetFilter = "All"; activeSubSetFilter = "All"; openHscSetName = null; isBlindDrillMode = false;
  showView("subject");
});

// ===== SUBJECT WORKSPACE =====
function switchSubTab(tabName) {
  activeSubTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.subtab === tabName));
  $("subTabEssays").classList.toggle("active", tabName === "essays");
  $("subTabPractice").classList.toggle("active", tabName === "practice");
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    openHscSetName = null; isBlindDrillMode = false; drillMissedOnly = false; activeSubSetFilter = "All";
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
  allBtn.className = `set-pill ${activeSetFilter === "All" ? "active" : ""}`; allBtn.textContent = "All";
  allBtn.addEventListener("click", () => { activeSetFilter = "All"; activeSubSetFilter = "All"; openHscSetName = null; isBlindDrillMode = false; renderSubjectWorkspace(); });
  setFilterBar.appendChild(allBtn);

  Array.from(setNames).forEach((setName) => {
    const pill = document.createElement("button");
    pill.className = `set-pill ${activeSetFilter === setName ? "active" : ""}`;
    pill.innerHTML = `<span>${escapeHTML(setName)}</span><span class="set-pill-act ren" title="Rename">&#9998;</span><span class="set-pill-act del" title="Delete">&times;</span>`;
    pill.addEventListener("click", (e) => {
      if (e.target.classList.contains("ren")) { e.stopPropagation(); renameSet(activeSubject, setName); return; }
      if (e.target.classList.contains("del")) { e.stopPropagation(); deleteSet(activeSubject, setName); return; }
      activeSetFilter = setName; activeSubSetFilter = "All"; openHscSetName = null; isBlindDrillMode = false;
      renderSubjectWorkspace();
    });
    setFilterBar.appendChild(pill);
  });
}

addSetBtn.addEventListener("click", () => {
  const name = prompt(`New Set / Topic for ${activeSubject}:`);
  if (!name || !name.trim()) return;
  activeSetFilter = ensureSetExists(activeSubject, name); activeSubSetFilter = "All";
  saveAll(); renderSubjectWorkspace();
});

function populateSetSelect(selectEl, subj, selectedVal) {
  const sets = getSetsForSubject(subj);
  selectEl.innerHTML = "";
  (sets.length ? sets : ["Uncategorised"]).forEach((s) => {
    const opt = document.createElement("option"); opt.value = s; opt.textContent = s;
    if (s === selectedVal) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

function renderSubjectWorkspace() {
  const now = Date.now();
  subjectWorkspaceTitle.textContent = activeSubject;
  switchSubTab(activeSubTab);
  populateSyllabusModules(activeSubject);
  renderSetBar();
  renderBottomSubSetBar();
  renderMasteryStrip();

  const matchesSet = (item) =>
    (activeSetFilter === "All" || (item.set || "Uncategorised") === activeSetFilter) &&
    (activeSubSetFilter === "All" || (item.subSet || "") === activeSubSetFilter);

  const subjDecks = decks.filter((d) => d.subject === activeSubject && matchesSet(d));
  const subjHsc = hscQuestions.filter((h) => h.subject === activeSubject && matchesSet(h));
  const allSubjHsc = hscQuestions.filter((h) => h.subject === activeSubject);

  subEssayCount.textContent = subjDecks.length;
  subHscCount.textContent = subjHsc.length;
  startBlindDrillBtn.disabled = allSubjHsc.length === 0;

  if (activeSetFilter !== "All") genSetName.value = activeSetFilter;
  if (activeSubSetFilter !== "All") genSubSetName.value = activeSubSetFilter;

  // 1. ESSAYS
  if (!subjDecks.length) {
    subjectEssaysContainer.innerHTML = `<div class="empty-state">No essays here yet. Click <strong>+ New Essay</strong> to add one.</div>`;
  } else {
    subjectEssaysContainer.innerHTML = "";
    const grouped = groupBySet(subjDecks);
    Object.keys(grouped).forEach((setName) => {
      const groupEl = document.createElement("div");
      groupEl.className = "set-group";
      groupEl.innerHTML = `<div class="set-group-head"><span class="set-group-title">${escapeHTML(setName)}</span><span class="set-group-line"></span></div><div class="card-grid"></div>`;
      const grid = groupEl.querySelector(".card-grid");
      grouped[setName].forEach((deck) => {
        const dueCount = deck.cards.filter((c) => c.due <= now).length, mastery = getDeckMastery(deck);
        const cardEl = document.createElement("div");
        cardEl.className = "deck-card";
        cardEl.innerHTML = `
          <div>
            <div class="label-row">
              <div class="deck-title">${escapeHTML(deck.title)}</div>
              ${deck.subSet ? `<span class="tag muted-tag">${escapeHTML(deck.subSet)}</span>` : ""}
            </div>
            <div class="deck-meta">
              <span>${deck.cards.length} para${deck.cards.length === 1 ? "" : "s"}</span>
              <span>&middot;</span>
              <span class="${dueCount > 0 ? "due-text" : ""}">${dueCount > 0 ? `${dueCount} due` : formatDueCountdown(getDeckNextDue(deck))}</span>
            </div>
            <div class="mastery-bar"><div class="mastery-fill" style="width:${mastery}%;"></div></div>
          </div>
          <div class="btn-group">
            <button class="btn primary btn-sm study-due-btn" ${dueCount === 0 ? "disabled" : ""}>${dueCount > 0 ? `Study (${dueCount})` : "Caught Up"}</button>
            <button class="btn secondary btn-sm study-all-btn">All</button>
            <button class="btn ghost btn-sm edit-deck-btn">Edit</button>
            <button class="btn danger-ghost btn-sm delete-deck-btn">Delete</button>
          </div>
        `;
        cardEl.querySelector(".study-due-btn").addEventListener("click", () => startStudy(deck.id, true));
        cardEl.querySelector(".study-all-btn").addEventListener("click", () => startStudy(deck.id, false));
        cardEl.querySelector(".edit-deck-btn").addEventListener("click", () => openEditor(deck.id));
        cardEl.querySelector(".delete-deck-btn").addEventListener("click", () => {
          if (confirm(`Delete "${deck.title}"?`)) { decks = decks.filter((d) => d.id !== deck.id); saveAll(); renderSubjectWorkspace(); }
        });
        grid.appendChild(cardEl);
      });
      subjectEssaysContainer.appendChild(groupEl);
    });
  }

  // 2. PRACTICE SETS
  if (openHscSetName || isBlindDrillMode) {
    hscSetsOverview.classList.add("hidden");
    hscActiveSetView.classList.remove("hidden");
    renderActiveHscSet(openHscSetName);
  } else {
    hscSetsOverview.classList.remove("hidden");
    hscActiveSetView.classList.add("hidden");

    const groupedHsc = groupBySet(subjHsc);
    const setNames = Object.keys(groupedHsc);
    if (!setNames.length) {
      hscSetsGrid.innerHTML = `<div class="empty-state">No practice sets yet. Click <strong>+ Generate Set</strong> above.</div>`;
    } else {
      hscSetsGrid.innerHTML = "";
      setNames.forEach((setName) => {
        const items = groupedHsc[setName];
        const mcqCount = items.filter((i) => i.type === "mcq").length;
        const typeLabel = mcqCount > 0 && mcqCount < items.length ? "Mixed" : mcqCount > 0 ? "MCQ" : "Short Answer";
        const cardEl = document.createElement("div");
        cardEl.className = "deck-card";
        cardEl.innerHTML = `
          <div>
            <div class="label-row">
              <div class="deck-title">${escapeHTML(setName)}</div>
              <span class="tag muted-tag">${typeLabel}</span>
            </div>
            <div class="deck-meta"><span>${items.length} question${items.length === 1 ? "" : "s"}</span></div>
          </div>
          <div class="btn-group">
            <button class="btn primary btn-sm open-set-btn">Open</button>
            <button class="btn ghost btn-sm ren-set-btn">Rename</button>
            <button class="btn danger-ghost btn-sm del-set-btn">Delete</button>
          </div>
        `;
        cardEl.querySelector(".open-set-btn").addEventListener("click", () => {
          openHscSetName = setName; isBlindDrillMode = false; drillMissedOnly = false; missedMcqIds.clear(); activeSubSetFilter = "All";
          renderSubjectWorkspace();
        });
        cardEl.querySelector(".ren-set-btn").addEventListener("click", () => renameSet(activeSubject, setName));
        cardEl.querySelector(".del-set-btn").addEventListener("click", () => {
          if (confirm(`Delete "${setName}"?`)) {
            hscQuestions = hscQuestions.filter((h) => !(h.subject === activeSubject && (h.set || "Uncategorised") === setName));
            saveAll(); renderSubjectWorkspace();
          }
        });
        hscSetsGrid.appendChild(cardEl);
      });
    }
  }
}

startBlindDrillBtn.addEventListener("click", () => {
  const pool = hscQuestions.filter((h) => h.subject === activeSubject);
  if (!pool.length) return;
  blindDrillIds = shuffleArray(pool).slice(0, 8).map((q) => q.id);
  isBlindDrillMode = true; openHscSetName = null; drillMissedOnly = false; missedMcqIds.clear();
  renderSubjectWorkspace();
});

function renderActiveHscSet(setName) {
  clearAllTimers(); stopDictation(); document.body.style.overflow = "";
  activeHscSetTitle.textContent = isBlindDrillMode ? "Mixed Blind Drill (Topics Hidden)" : setName;
  renameActiveHscSetBtn.classList.toggle("hidden", isBlindDrillMode);

  let items = isBlindDrillMode
    ? blindDrillIds.map((id) => hscQuestions.find((h) => h.id === id)).filter(Boolean)
    : hscQuestions.filter(
        (h) => h.subject === activeSubject && (h.set || "Uncategorised") === setName && (activeSubSetFilter === "All" || (h.subSet || "") === activeSubSetFilter)
      );

  if (drillMissedOnly) items = items.filter((i) => i.type === "mcq" && missedMcqIds.has(i.id));

  if (!items.length && activeSubSetFilter === "All" && !drillMissedOnly) {
    openHscSetName = null; isBlindDrillMode = false; renderSubjectWorkspace(); return;
  }

  const mcqItems = items.filter((i) => i.type === "mcq");
  let mcqCorrect = 0;

  activeHscSetScore.classList.toggle("hidden", !mcqItems.length);
  resetMcqSetBtn.classList.toggle("hidden", !mcqItems.length);
  if (mcqItems.length) activeHscSetScore.textContent = `0 / ${mcqItems.length}`;

  drillMissedMcqBtn.classList.toggle("hidden", missedMcqIds.size === 0 && !drillMissedOnly);
  drillMissedMcqBtn.textContent = drillMissedOnly ? "Show All" : `Drill Missed (${missedMcqIds.size})`;

  hscActiveQuestionsList.innerHTML = "";
  if (!items.length) { hscActiveQuestionsList.innerHTML = `<div class="empty-state">No questions in this filter.</div>`; return; }

  items.forEach((q, idx) => {
    if (q.type === "mcq") {
      const el = document.createElement("div");
      el.className = "hsc-item";
      const letters = ["A", "B", "C", "D"], opts = Array.isArray(q.options) ? q.options : [];
      el.innerHTML = `
        <div class="hsc-head">
          <div class="title-row">
            <span class="tag">MCQ #${idx + 1}</span>
            <span class="mono-tag">1 mark</span>
            ${!isBlindDrillMode && q.subSet ? `<span class="tag muted-tag">${escapeHTML(q.subSet)}</span>` : ""}
          </div>
          <button class="btn danger-ghost btn-sm del-q-btn">Delete</button>
        </div>
        <div class="q-text">${escapeHTML(q.question)}</div>
        <div class="mcq-options"></div>
        <div class="detail-box hidden mcq-exp"></div>
      `;
      const optsWrap = el.querySelector(".mcq-options"), expBox = el.querySelector(".mcq-exp");
      let answered = false;

      opts.forEach((optText, optIdx) => {
        const btn = document.createElement("button");
        btn.className = "mcq-opt-btn";
        btn.innerHTML = `<span class="mcq-ltr">${letters[optIdx] || optIdx + 1}.</span><span>${escapeHTML(optText)}</span>`;
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const allBtns = optsWrap.querySelectorAll(".mcq-opt-btn");
          allBtns.forEach((b) => (b.disabled = true));
          if (optIdx === q.correctIndex) {
            btn.classList.add("correct"); mcqCorrect++; missedMcqIds.delete(q.id);
          } else {
            btn.classList.add("incorrect"); missedMcqIds.add(q.id);
            if (allBtns[q.correctIndex]) allBtns[q.correctIndex].classList.add("correct");
          }
          activeHscSetScore.textContent = `${mcqCorrect} / ${mcqItems.length}`;
          drillMissedMcqBtn.classList.toggle("hidden", missedMcqIds.size === 0 && !drillMissedOnly);
          if (!drillMissedOnly) drillMissedMcqBtn.textContent = `Drill Missed (${missedMcqIds.size})`;
          expBox.classList.remove("hidden");
          const topicReveal = isBlindDrillMode ? ` · Topic: ${escapeHTML(q.set)}` : "";
          expBox.innerHTML = `<strong>${optIdx === q.correctIndex ? "&#10003; Correct" : `&#10007; Answer: ${letters[q.correctIndex]}`}${topicReveal}</strong>\n${escapeHTML(q.explanation || "")}`;
        });
        optsWrap.appendChild(btn);
      });

      el.querySelector(".del-q-btn").addEventListener("click", () => {
        hscQuestions = hscQuestions.filter((item) => item.id !== q.id);
        saveAll(); renderActiveHscSet(setName);
      });
      hscActiveQuestionsList.appendChild(el);
      return;
    }

    // SHORT ANSWER
    const markNum = parseInt(String(q.marks).match(/\d+/)?.[0] || "5", 10);
    const defaultSeconds = Math.round(markNum * 1.8 * 60);
    let remaining = defaultSeconds;
    let uploadedPhotos = [];
    const verbGuide = NESA_VERB_GUIDES[q.verb] || "Answer directly with syllabus terminology and specific evidence.";
    const dotPointLabel = q.targetedFocus || q.set || activeSubject;

    const el = document.createElement("div");
    el.className = "hsc-item";
    el.innerHTML = `
      <div class="hsc-head">
        <div class="title-row">
          <span class="tag">${escapeHTML(q.verb || "HSC")}</span>
          <span class="mono-tag">${escapeHTML(q.marks || "5 marks")}</span>
          ${!isBlindDrillMode && q.subSet ? `<span class="tag muted-tag">${escapeHTML(q.subSet)}</span>` : ""}
        </div>
        <div class="btn-group">
          <span class="timer-val">${formatClock(remaining)}</span>
          <button class="btn ghost btn-sm timer-toggle-btn">Start</button>
          <button class="btn ghost btn-sm timer-reset-btn">&#8634;</button>
          <button class="btn ghost btn-sm fullscreen-q-btn">&#x26F6; Focus</button>
        </div>
      </div>
      ${q.stimulus ? `<div class="stimulus-box"><div class="stimulus-lbl">Stimulus</div>${escapeHTML(q.stimulus)}</div>` : ""}
      <div class="q-text">${escapeHTML(q.question)}</div>
      <div class="muted"><strong>${escapeHTML(q.verb || "HSC")}:</strong> ${escapeHTML(verbGuide)}</div>

      <div class="think-box">
        <div class="think-head">
          <span class="think-lbl">Think out loud &mdash; plan, links, or where you're stuck</span>
          <button class="btn ghost btn-sm smallest-hint-btn">Smallest Hint</button>
        </div>
        <textarea class="think-input" rows="2" placeholder="Jot down your reasoning before writing..."></textarea>
      </div>

      <div class="detail-box hint-box hidden"></div>

      <textarea class="hsc-answer-input" rows="6" placeholder="Type your exam response, or upload a photo of your handwritten answer below..."></textarea>

      <div class="photo-preview-row hidden"></div>

      <div class="label-row">
        <span class="mono-muted word-count-label">0 words</span>
        <div class="btn-group">
          <label class="btn ghost btn-sm" title="Upload 1-3 photos of handwritten answer">
            &#128247; Photo
            <input type="file" class="handwriting-file-input" accept="image/*" multiple hidden />
          </label>
          <button class="btn ghost btn-sm dictate-q-btn">&#127908; Dictate</button>
          <button class="btn primary btn-sm ai-mark-btn">AI Mark</button>
          ${q.scaffold ? `<button class="btn secondary btn-sm toggle-scaffold-btn">Band 6 Plan</button>` : ""}
          <button class="btn ghost btn-sm toggle-criteria-btn">Criteria</button>
          <button class="btn danger-ghost btn-sm del-hsc-btn">Delete</button>
        </div>
      </div>
      <div class="flag-bar">
        <span class="mono-muted">Flag dot-point:</span>
        <button class="flag-btn red" data-flag="red">Red (&lt;75%)</button>
        <button class="flag-btn amber" data-flag="amber">Flagged (75-99%)</button>
        <button class="flag-btn green" data-flag="green">Green (100%)</button>
        <span class="mono-muted flag-status-note"></span>
      </div>
      <div class="detail-box ai-box ai-fb hidden"></div>
      ${q.scaffold ? `<div class="detail-box scaffold hidden">${q.syllabusModule ? `<strong>Syllabus Area:</strong> ${escapeHTML(q.syllabusModule)}\n` : ""}${q.targetedFocus ? `<strong>Targeted Focus:</strong> ${escapeHTML(q.targetedFocus)}\n\n` : ""}<strong>Band 6 Plan${isBlindDrillMode ? ` (${escapeHTML(q.set)})` : ""}:</strong>\n${escapeHTML(q.scaffold)}</div>` : ""}
      <div class="detail-box crit hidden"><strong>Marking Criteria:</strong>\n${escapeHTML(q.criteria)}</div>
    `;

    const timerDisp = el.querySelector(".timer-val");
    const timerBtn = el.querySelector(".timer-toggle-btn");
    const resetBtn = el.querySelector(".timer-reset-btn");
    const fsBtn = el.querySelector(".fullscreen-q-btn");
    const thinkBox = el.querySelector(".think-input");
    const hintBtn = el.querySelector(".smallest-hint-btn");
    const hintBox = el.querySelector(".hint-box");
    const answerBox = el.querySelector(".hsc-answer-input");
    const wcLabel = el.querySelector(".word-count-label");
    const photoInput = el.querySelector(".handwriting-file-input");
    const photoPreviewRow = el.querySelector(".photo-preview-row");
    const critEl = el.querySelector(".crit");
    const scaffoldEl = el.querySelector(".scaffold");
    const aiMarkBtn = el.querySelector(".ai-mark-btn");
    const aiFeedbackEl = el.querySelector(".ai-fb");
    const flagBtns = el.querySelectorAll(".flag-btn");
    const flagStatusNote = el.querySelector(".flag-status-note");

    attachDictation(el.querySelector(".dictate-q-btn"), answerBox);

    function highlightFlagUI(status, noteText) {
      flagBtns.forEach((b) => b.classList.toggle("active", b.dataset.flag === status));
      if (noteText) flagStatusNote.textContent = noteText;
    }

    flagBtns.forEach((b) => {
      b.addEventListener("click", () => {
        const st = b.dataset.flag;
        const pctVal = st === "green" ? 100 : st === "amber" ? 85 : 50;
        recordDotPointScore(activeSubject, dotPointLabel, q.syllabusModule || "", pctVal, st);
        highlightFlagUI(st, `Saved "${dotPointLabel}" as ${st.toUpperCase()}`);
      });
    });

    function renderPhotoPreviews() {
      photoPreviewRow.innerHTML = "";
      photoPreviewRow.classList.toggle("hidden", uploadedPhotos.length === 0);
      uploadedPhotos.forEach((ph, i) => {
        const chip = document.createElement("div");
        chip.className = "photo-chip";
        chip.innerHTML = `<img src="${ph.previewUrl}" class="photo-thumb" alt="Handwritten page ${i + 1}" /><span>Page ${i + 1}</span><button class="icon-btn del" title="Remove photo">&times;</button>`;
        chip.querySelector(".del").addEventListener("click", () => { uploadedPhotos.splice(i, 1); renderPhotoPreviews(); });
        photoPreviewRow.appendChild(chip);
      });
    }

    photoInput.addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 3 - uploadedPhotos.length);
      for (const f of files) { try { uploadedPhotos.push(await processHandwritingPhoto(f)); } catch (err) {} }
      renderPhotoPreviews(); e.target.value = "";
    });

    fsBtn.addEventListener("click", () => {
      const isFs = el.classList.toggle("fullscreen-mode");
      fsBtn.innerHTML = isFs ? "&times; Exit" : "&#x26F6; Focus";
      document.body.style.overflow = isFs ? "hidden" : "";
    });

    answerBox.addEventListener("input", () => {
      const words = answerBox.value.trim().split(/\s+/).filter(Boolean).length;
      wcLabel.textContent = `${words} word${words === 1 ? "" : "s"}`;
    });

    timerBtn.addEventListener("click", () => {
      if (activeTimers[q.id]) { clearInterval(activeTimers[q.id]); delete activeTimers[q.id]; timerBtn.textContent = "Resume"; }
      else {
        timerBtn.textContent = "Pause";
        activeTimers[q.id] = setInterval(() => {
          if (remaining > 0) { remaining--; timerDisp.textContent = formatClock(remaining); }
          else { clearInterval(activeTimers[q.id]); delete activeTimers[q.id]; timerBtn.textContent = "Time Up"; }
        }, 1000);
      }
    });

    resetBtn.addEventListener("click", () => {
      if (activeTimers[q.id]) { clearInterval(activeTimers[q.id]); delete activeTimers[q.id]; }
      remaining = defaultSeconds; timerDisp.textContent = formatClock(remaining); timerBtn.textContent = "Start";
    });

    hintBtn.addEventListener("click", async () => {
      hintBox.classList.remove("hidden");
      if (!localStorage.getItem(API_KEY_STORAGE)) {
        hintBox.textContent = `Hint: ${(q.scaffold || "").split("\n")[0] || `Start with a clear judgement addressing "${q.verb || "the prompt"}".`}`;
        return;
      }
      hintBox.textContent = "Finding the smallest nudge...";
      try {
        const prompt = `You are a Socratic HSC tutor for ${activeSubject}. Question (${q.marks}): ${q.question}\n${q.syllabusModule ? `Syllabus Area: ${q.syllabusModule}\n` : ""}${q.targetedFocus ? `Target concept: ${q.targetedFocus}\n` : ""}Student's reasoning so far: "${thinkBox.value.trim() || "None yet"}"\nGive ONLY a 1-2 sentence hint that unblocks their next reasoning step WITHOUT giving away the answer.`;
        hintBox.textContent = await callGeminiText(prompt);
      } catch (err) { hintBox.textContent = "Could not reach Gemini API."; }
    });

    el.querySelector(".toggle-criteria-btn").addEventListener("click", () => critEl.classList.toggle("hidden"));
    const scafBtn = el.querySelector(".toggle-scaffold-btn");
    if (scafBtn && scaffoldEl) scafBtn.addEventListener("click", () => scaffoldEl.classList.toggle("hidden"));

    aiMarkBtn.addEventListener("click", async () => {
      const ans = answerBox.value.trim(), hasPhotos = uploadedPhotos.length > 0;
      if (!ans && !hasPhotos) { aiFeedbackEl.classList.remove("hidden"); aiFeedbackEl.textContent = "Type an answer or upload a photo of your handwriting first."; return; }
      if (!localStorage.getItem(API_KEY_STORAGE)) { aiFeedbackEl.classList.remove("hidden"); aiFeedbackEl.textContent = "Add a Gemini API key in Settings to enable AI marking."; return; }
      aiFeedbackEl.classList.remove("hidden");
      aiFeedbackEl.textContent = hasPhotos ? "Reading your handwriting and marking against Band 6 criteria..." : "Marking against Band 6 criteria...";
      try {
        const promptText = `You are a strict NSW HSC marker for ${activeSubject}.
${q.syllabusModule ? `Syllabus Focus Area: ${q.syllabusModule}\n` : ""}${q.stimulus ? `Stimulus: ${q.stimulus}\n` : ""}Question (${q.marks}): ${q.question}
${q.targetedFocus ? `Target Concept Assessed: ${q.targetedFocus}\n` : ""}Marking Criteria: ${q.criteria}
Student Rough Thinking: ${thinkBox.value.trim() || "N/A"}
${ans ? `Typed Response:\n${ans}\n` : ""}${hasPhotos ? `The student attached ${uploadedPhotos.length} photo(s) of their handwritten response. Read the handwriting carefully and mark it.` : ""}

CRITICAL FORMAT:
Line 1 MUST be strictly: SCORE: X/${markNum} (where X is the mark awarded, e.g. SCORE: ${Math.max(1, markNum - 1)}/${markNum}).
Then provide:
1. Strengths (2 concise bullets)
2. Exact fixes needed for full Band 6 marks (2-3 specific bullets)${hasPhotos ? "\n3. Note if any handwritten line was unclear." : ""}`;

        const feedback = await callGeminiText(promptText, uploadedPhotos);
        aiFeedbackEl.textContent = feedback;

        const parsed = parseScoreFromAI(feedback, q.marks);
        if (parsed) {
          const entry = recordDotPointScore(activeSubject, dotPointLabel, q.syllabusModule || "", parsed.pct);
          if (entry) {
            const labelMap = {
              red: `Auto-flagged RED (${parsed.pct}%) — prioritised for re-testing`,
              amber: `Auto-flagged AMBER (${parsed.pct}%) — needs polish for 100%`,
              green: `Auto-flagged GREEN (${parsed.pct}%) — Mastered!`,
            };
            highlightFlagUI(entry.status, labelMap[entry.status]);
          }
        }
      } catch (err) {
        aiFeedbackEl.textContent = `Marking failed (${err.message || "API error"}). Check your key or model ID in Settings.`;
      }
    });

    el.querySelector(".del-hsc-btn").addEventListener("click", () => {
      document.body.style.overflow = "";
      hscQuestions = hscQuestions.filter((item) => item.id !== q.id);
      saveAll(); renderActiveHscSet(setName);
    });

    hscActiveQuestionsList.appendChild(el);
  });
}

backToHscSetsBtn.addEventListener("click", () => { openHscSetName = null; isBlindDrillMode = false; drillMissedOnly = false; activeSubSetFilter = "All"; renderSubjectWorkspace(); });
renameActiveHscSetBtn.addEventListener("click", () => { if (openHscSetName) renameSet(activeSubject, openHscSetName); });
resetMcqSetBtn.addEventListener("click", () => { drillMissedOnly = false; missedMcqIds.clear(); renderActiveHscSet(openHscSetName); });
drillMissedMcqBtn.addEventListener("click", () => { drillMissedOnly = !drillMissedOnly; renderActiveHscSet(openHscSetName); });

// ===== PDF / TEXT LOADER =====
genContextFile.addEventListener("change", async (e) => {
  const file = e.target.files[0]; if (!file) return;
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    if (typeof window.pdfjsLib === "undefined") { setBanner(subjectStatusBanner, "error", "PDF reader unavailable."); e.target.value = ""; return; }
    setBanner(subjectStatusBanner, "info", `Reading "${escapeHTML(file.name)}"...`);
    try {
      const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      let text = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const content = await (await pdf.getPage(i)).getTextContent();
        text += content.items.map((it) => it.str).join(" ") + "\n\n";
      }
      genContextNotes.value = text.trim();
      setBanner(subjectStatusBanner, "success", `Loaded ${pdf.numPages} page(s).`);
    } catch (err) { setBanner(subjectStatusBanner, "error", "Could not read PDF."); }
    e.target.value = ""; return;
  }
  const reader = new FileReader();
  reader.onload = () => { genContextNotes.value = reader.result; setBanner(subjectStatusBanner, "success", `Loaded "${escapeHTML(file.name)}".`); };
  reader.readAsText(file); e.target.value = "";
});

// ===== GEMINI API (WITH 503 AUTO-RETRY) & MODULE-LOCKED WEIGHTED GENERATOR =====
function parseGeminiJSON(rawText) {
  let cleaned = String(rawText || "").trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const firstBracket = cleaned.indexOf("["), lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) cleaned = cleaned.slice(firstBracket, lastBracket + 1);
  cleaned = cleaned.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, "$1").replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":');
  try { const parsed = JSON.parse(cleaned); return Array.isArray(parsed) ? parsed : []; }
  catch (e) { throw new Error(`${e.message} | Raw start: ${cleaned.slice(0, 120)}`); }
}

async function fetchWithRetry(url, options, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url, options);
    if ((res.status === 503 || res.status === 429) && attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, (attempt + 1) * 1800));
      continue;
    }
    return res;
  }
}

async function callGeminiText(promptText, images = []) {
  const key = localStorage.getItem(API_KEY_STORAGE);
  if (!key) throw new Error("NO_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(getApiModel())}:generateContent?key=${encodeURIComponent(key)}`;
  const parts = [{ text: promptText }];
  if (Array.isArray(images)) {
    images.forEach((img) => { if (img && img.data) parts.push({ inlineData: { mimeType: img.mimeType || "image/jpeg", data: img.data } }); });
  }
  const res = await fetchWithRetry(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts }] }) });
  if (!res.ok) { const errBody = await res.text().catch(() => ""); throw new Error(`API ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ""}`); }
  return (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function callGeminiJSON(promptText, qType) {
  const key = localStorage.getItem(API_KEY_STORAGE);
  if (!key) throw new Error("NO_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(getApiModel())}:generateContent?key=${encodeURIComponent(key)}`;

  const responseSchema =
    qType === "mcq"
      ? {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              syllabusModule: { type: "STRING" },
              targetedFocus: { type: "STRING" },
              question: { type: "STRING" },
              options: { type: "ARRAY", items: { type: "STRING" } },
              correctIndex: { type: "INTEGER" },
              explanation: { type: "STRING" },
            },
            required: ["syllabusModule", "targetedFocus", "question", "options", "correctIndex", "explanation"],
          },
        }
      : {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              syllabusModule: { type: "STRING" },
              targetedFocus: { type: "STRING" },
              verb: { type: "STRING" },
              marks: { type: "STRING" },
              stimulus: { type: "STRING" },
              question: { type: "STRING" },
              scaffold: { type: "STRING" },
              criteria: { type: "STRING" },
            },
            required: ["syllabusModule", "targetedFocus", "verb", "marks", "stimulus", "question", "scaffold", "criteria"],
          },
        };

  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema, temperature: 0.5 },
    }),
  });
  if (!res.ok) { const errBody = await res.text().catch(() => ""); throw new Error(`API ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ""}`); }
  const data = await res.json();
  return parseGeminiJSON(data.candidates?.[0]?.content?.parts?.[0]?.text || "[]");
}

generateHscBtn.addEventListener("click", async () => {
  const qType = genType.value, markRange = genMarkRange.value, verb = genVerb.value, difficulty = genDifficulty.value;
  const count = parseInt(genCount.value, 10), wantStimulus = genStimulus.value === "auto";
  const focus = genFocus.value.trim(), subtleFocus = genSubtleFocus.checked, contextNotes = genContextNotes.value.trim();
  const selectedModule = genSyllabusModule ? genSyllabusModule.value : "auto";

  const hasKey = Boolean(localStorage.getItem(API_KEY_STORAGE));
  if (!hasKey && qType === "short") {
    setBanner(subjectStatusBanner, "error", "Connect a free Gemini API key in <strong>Settings</strong> to generate real NESA HSC short-answer questions.");
    return;
  }

  const defaultLabel = qType === "mcq" ? `${focus || activeSubject} MCQs` : focus || activeSubject;
  const setName = ensureSetExists(activeSubject, genSetName.value.trim() || (activeSetFilter !== "All" ? activeSetFilter : defaultLabel));
  const subSetName = ensureSubSetExists(activeSubject, setName, genSubSetName.value || (activeSubSetFilter !== "All" ? activeSubSetFilter : ""));

  const moduleInfo = detectSyllabusModule(activeSubject, selectedModule, focus, setName, contextNotes);

  setBanner(subjectStatusBanner, "info", `Writing ${count} NESA ${activeSubject}${moduleInfo.matched ? ` (${escapeHTML(moduleInfo.matched.name)})` : ""} question(s)...`);
  generateHscBtn.disabled = true;

  let results = null, usedAI = false;

  if (hasKey) {
    try {
      let syllabusBoundaryBlock = "";
      if (moduleInfo.matched) {
        syllabusBoundaryBlock = `=== STRICT SYLLABUS MODULE BOUNDARY (DO NOT CROSS) ===
LOCKED MODULE / FOCUS AREA: "${moduleInfo.matched.name}"
${moduleInfo.matched.rules}

STRICTLY EXCLUDED MODULES (FORBIDDEN — DO NOT BLEND OR MENTION):
${moduleInfo.excluded.map((e) => `- ${e}`).join("\n")}
- NEVER ask about, reference, or pull case-study phrasing from any of the excluded modules above.
- Set "syllabusModule" to "${moduleInfo.matched.name}" in every question.`;
      } else {
        syllabusBoundaryBlock = `=== STRICT SYLLABUS MODULE BOUNDARY (DO NOT CROSS) ===
1. Identify the EXACT single NSW NESA Year 12 ${activeSubject} syllabus module/focus area that "${focus || setName}" belongs to${moduleInfo.allNames ? ` (choose ONE from: ${moduleInfo.allNames.join(" | ")})` : ""}.
2. Write that single module name in "syllabusModule".
3. Stay 100% INSIDE that single syllabus module. NEVER blend, reference, or pull case-study phrasing from any OTHER module/focus area.
4. NEVER hardcode non-mandated school-chosen case studies (e.g. Great Barrier Reef, Barangaroo) in the question stem.`;
      }

      // Weighted Mastery Priority (when focus is blank, prioritize RED & AMBER dot-points)
      const { red, amber, green } = getPriorityPointsForSubject(activeSubject);
      const filterByMod = (arr) =>
        moduleInfo.matched ? arr.filter((x) => !x.module || x.module === moduleInfo.matched.name) : arr;
      const modRed = filterByMod(red);
      const modAmber = filterByMod(amber);
      const modGreen = filterByMod(green);

      let primaryFocusBlock = "";
      if (focus) {
        primaryFocusBlock = `=== #1 MANDATORY TARGET DOT-POINT / FOCUS ===
The student specifically wants to be assessed on:
"${focus}"

NON-NEGOTIABLE RULES:
1. EVERY SINGLE ONE of the ${count} questions MUST directly assess "${focus}" (if multiple points are listed, distribute them across the ${count} questions).
2. In each JSON object, fill "targetedFocus" with the exact concept from "${focus}" being tested.
3. ${
          subtleFocus
            ? `IMPLICIT EXAM FRAMING: Write authentic NESA exam scenarios/questions where a Band 6 student MUST independently apply "${focus}" to earn full marks — instead of lazily asking "Define [focus]" or awkwardly pasting raw notes.`
            : `EXPLICIT EXAM FRAMING: Directly name and test "${focus}" in the question stem.`
        }`;
      } else if (modRed.length || modAmber.length) {
        primaryFocusBlock = `=== ADAPTIVE WEAK-POINT PRIORITY (WEIGHTED TESTING) ===
The student has tracked their past performance. Weight the ${count} questions as follows:
${modRed.length ? `- HIGH PRIORITY (RED <75% — test these FIRST & MOST): ${modRed.map((r) => `"${r.label}" (${r.lastPct}%)`).join(", ")}` : ""}
${modAmber.length ? `- MEDIUM PRIORITY (FLAGGED 75-99% — polish these): ${modAmber.map((a) => `"${a.label}" (${a.lastPct}%)`).join(", ")}` : ""}
${modGreen.length ? `- MASTERED (GREEN 100% — AVOID repeating unless necessary): ${modGreen.map((g) => `"${g.label}"`).join(", ")}` : ""}
Fill "targetedFocus" with the exact dot-point name being tested.`;
      } else {
        primaryFocusBlock = `Test distinct, high-yield Year 12 NSW NESA syllabus dot-points strictly within the locked module above. Put the exact dot-point in "targetedFocus".`;
      }

      const notesInstruction = contextNotes
        ? `STUDENT NOTES (use ONLY details relevant to "${focus || (moduleInfo.matched ? moduleInfo.matched.name : activeSubject)}"; use NESA open phrasing instead of hardcoding personal case studies into the stem):\n${contextNotes.slice(0, 14000)}`
        : `Align strictly to the official NSW NESA Stage 6 Year 12 ${activeSubject} syllabus.`;

      const promptText = qType === "mcq"
        ? `You are a senior NSW NESA HSC exam committee writer for ${activeSubject}.

${syllabusBoundaryBlock}

${primaryFocusBlock}

${notesInstruction}

Create exactly ${count} genuine HSC-standard Multiple Choice Questions (${difficulty}).
- Every question MUST stay strictly inside the locked syllabus module.
- NEVER blend concepts from other modules or test trivia about non-mandated school case studies.
- All 4 options must be plausible and similar in length (no A/B/C/D prefixes).

Return ONLY a valid JSON array of ${count} objects.`
        : `You are a senior NSW NESA HSC exam committee writer and Band 6 senior marker for ${activeSubject}.

${syllabusBoundaryBlock}

${primaryFocusBlock}

${notesInstruction}

SPECIFICATIONS:
- Create exactly ${count} authentic NSW HSC exam questions.
- Marks: ${markRange} (assign an exact integer mark per question, e.g. "6 marks")
- NESA Directive Verb: ${verb} (each question MUST begin with or clearly centre on the directive verb)
- Standard: ${difficulty}
- Stimulus: ${wantStimulus ? "Provide a realistic, self-contained unseen stimulus in 'stimulus' strictly belonging to the locked module and targetedFocus." : "Leave 'stimulus' as an empty string."}

STRICT QUALITY RULES:
1. ZERO CROSS-MODULE BLEED: Every stimulus, question stem, scaffold, and marking criterion MUST belong 100% to the locked syllabus module.
2. NO NON-SYLLABUS CASE STUDIES IN STEMS: Never hardcode school-chosen case studies in the question stem.
3. BANNED GENERIC SLOP: Never write vague filler like "key mechanisms", "key responses", "broader implications", or "contemporary developments".
4. 'scaffold' MUST be a concrete Band 6 response plan explaining how to apply 'targetedFocus' with precise syllabus terminology.
5. 'criteria' MUST be formatted as an authentic NESA mark-band guideline (e.g. "6 marks: ...\\n4-5 marks: ...\\n2-3 marks: ...\\n1 mark: ...") that explicitly requires 'targetedFocus' for top marks.

Return ONLY a valid JSON array of ${count} objects.`;

      results = await callGeminiJSON(promptText, qType);
      if (!Array.isArray(results) || !results.length) throw new Error("Gemini returned an empty list.");
      usedAI = true;
    } catch (err) {
      generateHscBtn.disabled = false;
      setBanner(subjectStatusBanner, "error", `Generation failed (${escapeHTML(err.message || "API error")}). Check your Gemini API key &amp; Model ID in Settings.`);
      return;
    }
  } else {
    const pairs = contextNotes.split(/\n+/).map((l) => l.trim()).filter((l) => l.includes(":") && l.length > 12).map((l) => {
      const i = l.indexOf(":"); return { term: l.slice(0, i).replace(/^[-*•]\s*/, "").trim(), def: l.slice(i + 1).trim() };
    });
    if (pairs.length < 4) {
      generateHscBtn.disabled = false;
      setBanner(subjectStatusBanner, "error", "Add a Gemini API key in <strong>Settings</strong> (or paste at least 4 'Term: Definition' lines for offline MCQs).");
      return;
    }
    results = [];
    for (let i = 0; i < Math.min(count, pairs.length); i++) {
      const c = pairs[i];
      const opts = shuffleArray([c.def, ...shuffleArray(pairs.filter((p) => p.term !== c.term)).slice(0, 3).map((p) => p.def)]);
      results.push({ syllabusModule: moduleInfo.matched ? moduleInfo.matched.name : "", targetedFocus: c.term, question: `Which of the following accurately describes "${c.term}"?`, options: opts, correctIndex: opts.indexOf(c.def), explanation: `${c.term}: ${c.def}` });
    }
  }

  generateHscBtn.disabled = false;

  results.forEach((item, idx) => {
    if (qType === "mcq") {
      hscQuestions.push({ id: `${Date.now()}_${idx}`, subject: activeSubject, set: setName, subSet: subSetName, type: "mcq", syllabusModule: item.syllabusModule || "", targetedFocus: item.targetedFocus || "", question: item.question, options: Array.isArray(item.options) ? item.options.slice(0, 4) : ["A", "B", "C", "D"], correctIndex: typeof item.correctIndex === "number" ? item.correctIndex : 0, explanation: item.explanation || "" });
    } else {
      hscQuestions.unshift({ id: `${Date.now()}_${idx}`, subject: activeSubject, set: setName, subSet: subSetName, type: "short", syllabusModule: item.syllabusModule || "", targetedFocus: item.targetedFocus || "", verb: item.verb || "HSC", marks: item.marks || "6 marks", stimulus: item.stimulus || "", question: item.question, scaffold: item.scaffold || "", criteria: item.criteria || "" });
    }
  });

  saveAll();
  hscGeneratorBox.classList.add("hidden");
  openHscSetName = setName; isBlindDrillMode = false; drillMissedOnly = false; missedMcqIds.clear(); activeSubSetFilter = subSetName || "All";
  renderSubjectWorkspace();
  setBanner(subjectStatusBanner, "success", `Generated ${results.length} NESA-style question(s) in "${escapeHTML(setName)}"${moduleInfo.matched ? ` · ${escapeHTML(moduleInfo.matched.name)}` : ""}.`);
});

// ===== ESSAY EDITOR =====
function updateEditorWordCount() {
  const words = essayInput.value.replace(/\{\{|\}\}/g, "").trim().split(/\s+/).filter(Boolean).length;
  editorWordCount.textContent = `${words} words · ~${words ? Math.max(1, Math.round(words / 24)) : 0}m write`;
}
essayInput.addEventListener("input", updateEditorWordCount);

function openEditor(deckId = null) {
  editingDeckId = deckId; saveStatus.textContent = "";
  essaySubjectSelect.innerHTML = "";
  subjects.forEach((subj) => { const o = document.createElement("option"); o.value = subj; o.textContent = subj; essaySubjectSelect.appendChild(o); });

  if (deckId) {
    const deck = decks.find((d) => d.id === deckId);
    editorHeading.textContent = "Edit Essay";
    essayTitleInput.value = deck.title;
    essayInput.value = deck.cards.map((c) => c.text).join("\n\n");
    essaySubjectSelect.value = deck.subject;
    populateSetSelect(essaySetSelect, deck.subject, deck.set || "Uncategorised");
    populateSubSetSelect(essaySubSetSelect, deck.subject, deck.set || "Uncategorised", deck.subSet || "");
  } else {
    editorHeading.textContent = "New Essay";
    essayTitleInput.value = ""; essayInput.value = ""; essaySubjectSelect.value = activeSubject;
    const defSet = activeSetFilter !== "All" ? activeSetFilter : getSetsForSubject(activeSubject)[0] || "Uncategorised";
    populateSetSelect(essaySetSelect, activeSubject, defSet);
    populateSubSetSelect(essaySubSetSelect, activeSubject, defSet, activeSubSetFilter !== "All" ? activeSubSetFilter : "");
  }
  updateEditorWordCount();
  showView("editor");
}

essaySubjectSelect.addEventListener("change", () => { populateSetSelect(essaySetSelect, essaySubjectSelect.value, "Uncategorised"); populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, essaySetSelect.value, ""); });
essaySetSelect.addEventListener("change", () => populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, essaySetSelect.value, ""));
addSetEditorBtn.addEventListener("click", () => {
  const name = prompt(`New Set for ${essaySubjectSelect.value}:`);
  if (!name || !name.trim()) return;
  const clean = ensureSetExists(essaySubjectSelect.value, name); saveAll();
  populateSetSelect(essaySetSelect, essaySubjectSelect.value, clean); populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, clean, "");
});
addSubSetEditorBtn.addEventListener("click", () => {
  const name = prompt(`New Sub-set inside "${essaySetSelect.value}":`);
  if (!name || !name.trim()) return;
  const clean = ensureSubSetExists(essaySubjectSelect.value, essaySetSelect.value, name); saveAll();
  populateSubSetSelect(essaySubSetSelect, essaySubjectSelect.value, essaySetSelect.value, clean);
});
newEssayInSubjectBtn.addEventListener("click", () => openEditor(null));

function wrapSelectionAsCloze() {
  const s = essayInput.selectionStart, e = essayInput.selectionEnd;
  if (s === e) { saveStatus.textContent = "Highlight a phrase first."; saveStatus.style.color = "var(--scarlet)"; return; }
  essayInput.value = essayInput.value.substring(0, s) + `{{${essayInput.value.substring(s, e)}}}` + essayInput.value.substring(e);
  essayInput.focus(); essayInput.setSelectionRange(s, e + 4); saveStatus.textContent = "";
}
markClozeBtn.addEventListener("click", wrapSelectionAsCloze);
essayInput.addEventListener("keydown", (e) => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); wrapSelectionAsCloze(); } });
clearClozeTagsBtn.addEventListener("click", () => { essayInput.value = essayInput.value.replace(/\{\{|\}\}/g, ""); saveStatus.textContent = "Cleared tags."; saveStatus.style.color = "var(--muted)"; });

autoClozeBtn.addEventListener("click", async () => {
  const raw = essayInput.value.replace(/\{\{|\}\}/g, "").trim();
  if (!raw) { saveStatus.textContent = "Paste your essay first."; saveStatus.style.color = "var(--scarlet)"; return; }
  if (localStorage.getItem(API_KEY_STORAGE)) {
    saveStatus.textContent = "Auto-tagging key quotes, stats & terms..."; saveStatus.style.color = "var(--text-soft)";
    try {
      const res = await callGeminiText(`Wrap ONLY the 3-5 highest-value memorisation targets per paragraph (quotes, stats, dates, legislation, key terms) in {{double braces}}. Do not change any words or paragraph breaks. Return ONLY the text.\n\n${raw}`);
      if (res && res.includes("{{")) { essayInput.value = res.trim(); saveStatus.textContent = "Auto-Cloze applied."; saveStatus.style.color = "var(--success)"; return; }
    } catch (err) {}
  }
  essayInput.value = raw.replace(/"([^"]{4,60})"/g, '"{{$1}}"').replace(/\b(\d+(?:\.\d+)?%|\$\d[\d,.]*[mbk]?|(?:19|20)\d{2})\b/gi, "{{$1}}");
  saveStatus.textContent = "Auto-Cloze applied (quotes, stats & dates)."; saveStatus.style.color = "var(--success)";
});

saveEssayBtn.addEventListener("click", () => {
  const title = essayTitleInput.value.trim() || "Untitled Essay";
  const subject = essaySubjectSelect.value || activeSubject;
  const setName = ensureSetExists(subject, essaySetSelect.value);
  const subSetName = ensureSubSetExists(subject, setName, essaySubSetSelect.value);
  const paras = essayInput.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) { saveStatus.textContent = "Paste at least one paragraph."; saveStatus.style.color = "var(--scarlet)"; return; }

  if (editingDeckId) {
    const deck = decks.find((d) => d.id === editingDeckId);
    Object.assign(deck, { title, subject, set: setName, subSet: subSetName });
    deck.cards = paras.map((text, idx) => deck.cards.find((c) => c.text === text) || { id: `${Date.now()}_${idx}`, text, interval: 0, ease: 2.5, reps: 0, due: Date.now() });
  } else {
    decks.push({ id: Date.now().toString(), title, subject, set: setName, subSet: subSetName, cards: paras.map((text, idx) => ({ id: `${Date.now()}_${idx}`, text, interval: 0, ease: 2.5, reps: 0, due: Date.now() })) });
  }
  activeSubject = subject; activeSubTab = "essays"; saveAll(); showView("subject");
});

// ===== STUDY SESSION =====
function startStudy(deckId, dueOnly) {
  const deck = decks.find((d) => d.id === deckId);
  if (!deck) return;
  activeDeckId = deckId;
  studyDeckSubject.textContent = deck.subject || "General";
  studyDeckSet.textContent = deck.subSet ? `${deck.set} / ${deck.subSet}` : deck.set || "Uncategorised";
  studyDeckTitle.textContent = deck.title;
  const now = Date.now();
  studyQueue = (dueOnly ? deck.cards.filter((c) => c.due <= now) : [...deck.cards]).map((c) => c.id);
  showView("study");
  loadNextCard();
}

function loadNextCard() {
  const deck = decks.find((d) => d.id === activeDeckId);
  if (!deck || !studyQueue.length) {
    flashcardBox.classList.add("hidden"); sessionCompleteBox.classList.remove("hidden"); studyProgress.textContent = "Complete"; return;
  }
  flashcardBox.classList.remove("hidden"); sessionCompleteBox.classList.add("hidden");
  currentCard = deck.cards.find((c) => c.id === studyQueue[0]);
  cardParaLabel.textContent = `Paragraph ${deck.cards.findIndex((c) => c.id === currentCard.id) + 1} / ${deck.cards.length}`;
  studyProgress.textContent = `${studyQueue.length} remaining`;

  switchCardMode("cloze");
  initCardCloze(currentCard.text);
  renderCardRebuild(currentCard.text);
  renderInitialsMode(currentCard.text);
  initVanishMode(currentCard.text);
  initAdaptMode(currentCard.text);
  updateSRSLabels(currentCard, timeHard, timeGood, timeEasy);
}

function switchCardMode(mode) {
  document.querySelectorAll(".card-bar .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  ["cloze", "rebuild", "initials", "vanish", "adapt"].forEach((m) => {
    $(`card${m[0].toUpperCase() + m.slice(1)}Panel`).classList.toggle("active", m === mode);
  });
}
document.querySelectorAll(".card-bar .seg-btn").forEach((btn) => btn.addEventListener("click", () => switchCardMode(btn.dataset.mode)));

// MODE 1: CLOZE
function initCardCloze(text) {
  currentClozeItems = [];
  const regex = /\{\{([\s\S]+?)\}\}/g;
  let m;
  while ((m = regex.exec(text)) !== null) currentClozeItems.push({ answer: m[1], status: "pending", userValue: "" });
  activeClozeIdx = 0; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay();
}

function updateClozeToolbarUI() {
  clozeAllModeBtn.classList.toggle("active", clozeSubMode === "all");
  clozeOneModeBtn.classList.toggle("active", clozeSubMode === "one");
  const isOne = clozeSubMode === "one" && currentClozeItems.length > 0;
  oneByOneNav.classList.toggle("hidden", !isOne);
  if (isOne) blankCounter.textContent = `${activeClozeIdx + 1} / ${currentClozeItems.length}`;
}

function renderClozeDisplay() {
  if (!currentCard) return;
  if (!currentClozeItems.length) {
    clozeDisplay.innerHTML = `${escapeHTML(currentCard.text)}\n\n<span class="muted" style="font-family:Inter,sans-serif;">No {{cloze}} blanks — try Blocks, First-Letter, Vanishing, or Adapt.</span>`;
    return;
  }
  let idx = 0;
  const html = escapeHTML(currentCard.text).replace(/\{\{([\s\S]+?)\}\}/g, () => {
    const i = idx++, item = currentClozeItems[i], ans = escapeHTML(item.answer), val = escapeHTML(item.userValue), w = Math.max(item.answer.length + 2, 9);
    if (clozeSubMode === "all" || i === activeClozeIdx) {
      if (item.status === "revealed") return `<span class="cloze-revealed">${ans}</span>`;
      if (item.status === "correct") return `<span class="cloze-revealed correct-pill">&#10003; ${ans}</span>`;
      const corr = item.status === "incorrect" ? `<span class="cloze-correction">&rarr; ${ans}</span>` : "";
      return `<input type="text" class="cloze-input ${item.status === "incorrect" ? "incorrect" : ""}" data-idx="${i}" value="${val}" style="width:${w}ch" autocomplete="off" />${corr}`;
    }
    if (item.status === "correct") return `<span class="cloze-revealed correct-pill" style="cursor:pointer" data-jump="${i}">${ans}</span>`;
    if (item.status === "revealed") return `<span class="cloze-revealed" style="cursor:pointer" data-jump="${i}">${ans}</span>`;
    return `<span class="cloze-masked" data-jump="${i}">[#${i + 1}]</span>`;
  });
  clozeDisplay.innerHTML = html;
  const inputs = clozeDisplay.querySelectorAll(".cloze-input");
  inputs.forEach((inp) => {
    const i = parseInt(inp.dataset.idx, 10);
    inp.addEventListener("input", () => { currentClozeItems[i].userValue = inp.value; });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (clozeSubMode === "one") checkCloze();
        else { const arr = Array.from(inputs), pos = arr.indexOf(inp); pos < arr.length - 1 ? arr[pos + 1].focus() : checkCloze(); }
      }
    });
  });
  clozeDisplay.querySelectorAll("[data-jump]").forEach((el) => el.addEventListener("click", () => {
    activeClozeIdx = parseInt(el.dataset.jump, 10); setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay();
  }));
  if (clozeSubMode === "one") clozeDisplay.querySelector(`.cloze-input[data-idx="${activeClozeIdx}"]`)?.focus();
}

function checkCloze() {
  if (!currentClozeItems.length) return;
  const lenient = lenientModeCheckbox.checked;
  if (clozeSubMode === "one") {
    const item = currentClozeItems[activeClozeIdx];
    if (item.status === "revealed") return;
    const ok = normalizeText(item.userValue, lenient) === normalizeText(item.answer, lenient);
    item.status = ok ? "correct" : "incorrect";
    setBanner(clozeFeedbackBanner, ok ? "success" : "error", ok ? `&#10003; ${escapeHTML(item.answer)}` : `&#10007; ${escapeHTML(item.answer)}`);
  } else {
    let okCount = 0, gradedCount = 0;
    currentClozeItems.forEach((item) => {
      if (item.status === "revealed") return;
      gradedCount++;
      const ok = normalizeText(item.userValue, lenient) === normalizeText(item.answer, lenient);
      item.status = ok ? "correct" : "incorrect";
      if (ok) okCount++;
    });
    if (gradedCount === 0) setBanner(clozeFeedbackBanner, "info", "All blanks are revealed. Click Reset to try again.");
    else setBanner(clozeFeedbackBanner, okCount === gradedCount ? "success" : "error", `${okCount} / ${gradedCount} correct.`);
  }
  renderClozeDisplay();
}

clozeAllModeBtn.addEventListener("click", () => { clozeSubMode = "all"; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); });
clozeOneModeBtn.addEventListener("click", () => { clozeSubMode = "one"; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); });
prevBlankBtn.addEventListener("click", () => { if (activeClozeIdx > 0) { activeClozeIdx--; updateClozeToolbarUI(); renderClozeDisplay(); } });
nextBlankBtn.addEventListener("click", () => { if (activeClozeIdx < currentClozeItems.length - 1) { activeClozeIdx++; updateClozeToolbarUI(); renderClozeDisplay(); } });
checkClozeBtn.addEventListener("click", checkCloze);
revealClozeBtn.addEventListener("click", () => {
  if (!currentClozeItems.length) return;
  if (clozeSubMode === "one") currentClozeItems[activeClozeIdx].status = "revealed";
  else currentClozeItems.forEach((i) => (i.status = "revealed"));
  renderClozeDisplay();
});
resetClozeBtn.addEventListener("click", () => { currentClozeItems.forEach((i) => { i.status = "pending"; i.userValue = ""; }); activeClozeIdx = 0; setBanner(clozeFeedbackBanner, "", ""); updateClozeToolbarUI(); renderClozeDisplay(); });

// MODE 2: BLOCKS
function renderCardRebuild(text) {
  const words = text.replace(/\{\{|\}\}/g, "").trim().split(/\s+/);
  const size = parseInt(chunkSizeSelect.value, 10);
  originalBlocks = [];
  for (let i = 0; i < words.length; i += size) originalBlocks.push({ id: i, text: words.slice(i, i + size).join(" ") });
  bankBlocks = shuffleArray(originalBlocks); selectedBlocks = []; setBanner(rebuildFeedback, "", ""); drawRebuildZones(false);
}

function drawRebuildZones(validate) {
  answerZone.innerHTML = ""; bankZone.innerHTML = "";
  selectedBlocks.forEach((b, idx) => {
    const el = document.createElement("div"); el.className = "phrase-block"; el.textContent = b.text;
    if (validate) el.classList.add(originalBlocks[idx] && b.text === originalBlocks[idx].text ? "correct" : "incorrect");
    el.addEventListener("click", () => { selectedBlocks.splice(idx, 1); bankBlocks.push(b); setBanner(rebuildFeedback, "", ""); drawRebuildZones(false); });
    answerZone.appendChild(el);
  });
  bankBlocks.forEach((b, idx) => {
    const el = document.createElement("div"); el.className = "phrase-block"; el.textContent = b.text;
    el.addEventListener("click", () => { bankBlocks.splice(idx, 1); selectedBlocks.push(b); setBanner(rebuildFeedback, "", ""); drawRebuildZones(false); });
    bankZone.appendChild(el);
  });
}

checkRebuildBtn.addEventListener("click", () => {
  if (!originalBlocks.length) return;
  drawRebuildZones(true);
  const ok = selectedBlocks.length === originalBlocks.length && selectedBlocks.every((b, i) => b.text === originalBlocks[i].text);
  setBanner(rebuildFeedback, ok ? "success" : "error", ok ? "&#10003; Exact order." : "&#10007; Red blocks are out of order.");
});
hintBlockBtn.addEventListener("click", () => {
  if (!originalBlocks.length) return;
  let i = selectedBlocks.findIndex((b, idx) => b.text !== originalBlocks[idx].text);
  if (i === -1) { if (selectedBlocks.length === originalBlocks.length) return; i = selectedBlocks.length; }
  else bankBlocks.push(...selectedBlocks.splice(i));
  const idx = bankBlocks.findIndex((b) => b.text === originalBlocks[i].text);
  if (idx !== -1) { selectedBlocks.push(bankBlocks.splice(idx, 1)[0]); drawRebuildZones(false); }
});
resetRebuildBtn.addEventListener("click", () => currentCard && renderCardRebuild(currentCard.text));
chunkSizeSelect.addEventListener("change", () => currentCard && renderCardRebuild(currentCard.text));

// MODE 3: FIRST-LETTER
function renderInitialsMode(text) {
  initialsDisplay.innerHTML = "";
  text.replace(/\{\{|\}\}/g, "").trim().split(/\s+/).forEach((word) => {
    const s = document.createElement("span");
    s.className = "recall-word masked";
    s.dataset.full = word;
    s.dataset.hint = word.replace(/[A-Za-z0-9]+/g, (p) => p[0] + "_".repeat(Math.max(p.length - 1, 0)));
    s.textContent = s.dataset.hint;
    s.addEventListener("click", () => {
      const masked = s.classList.toggle("masked");
      s.classList.toggle("peeked", !masked);
      s.textContent = masked ? s.dataset.hint : s.dataset.full;
    });
    initialsDisplay.appendChild(s);
  });
}
initialsRevealAllBtn.addEventListener("click", () => initialsDisplay.querySelectorAll(".recall-word").forEach((s) => { s.classList.remove("masked"); s.classList.add("peeked"); s.textContent = s.dataset.full; }));
initialsHideAllBtn.addEventListener("click", () => initialsDisplay.querySelectorAll(".recall-word").forEach((s) => { s.classList.add("masked"); s.classList.remove("peeked"); s.textContent = s.dataset.hint; }));

// MODE 4: VANISHING
function initVanishMode(text) { blindTypeInput.value = ""; setBanner(blindTypeResult, "", ""); generateVanishMask(text); }
function generateVanishMask(text) {
  const words = text.replace(/\{\{|\}\}/g, "").trim().split(/\s+/);
  vanishMaskIndices = new Set(shuffleArray(words.map((_, i) => i)).slice(0, Math.round((vanishLevel / 100) * words.length)));
  vanishDisplay.innerHTML = "";
  words.forEach((word, idx) => {
    const s = document.createElement("span");
    if (vanishMaskIndices.has(idx)) {
      s.className = "recall-word masked"; s.dataset.full = word; s.dataset.hint = "•".repeat(Math.min(word.length, 6)); s.textContent = s.dataset.hint;
      s.addEventListener("click", () => { const m = s.classList.toggle("masked"); s.classList.toggle("peeked", !m); s.textContent = m ? s.dataset.hint : s.dataset.full; });
    } else { s.className = "recall-word"; s.textContent = word; }
    vanishDisplay.appendChild(s);
  });
}
document.querySelectorAll(".vanish-lvl-btn").forEach((btn) => btn.addEventListener("click", () => {
  vanishLevel = parseInt(btn.dataset.lvl, 10);
  document.querySelectorAll(".vanish-lvl-btn").forEach((b) => b.classList.toggle("active", b === btn));
  if (currentCard) generateVanishMask(currentCard.text);
}));
vanishReshuffleBtn.addEventListener("click", () => currentCard && generateVanishMask(currentCard.text));
checkBlindTypeBtn.addEventListener("click", () => {
  if (!currentCard) return;
  const target = normalizeText(currentCard.text.replace(/\{\{|\}\}/g, ""), true).split(" ").filter(Boolean);
  const typed = normalizeText(blindTypeInput.value, true).split(" ").filter(Boolean);
  if (!typed.length) { setBanner(blindTypeResult, "error", "Type or dictate from memory first."); return; }
  let matches = 0, bag = [...target];
  typed.forEach((w) => { const i = bag.indexOf(w); if (i !== -1) { matches++; bag.splice(i, 1); } });
  const pct = Math.round((matches / target.length) * 100);
  setBanner(blindTypeResult, pct >= 85 ? "success" : "info", `Accuracy: <strong>${pct}%</strong> (${matches} / ${target.length} words).`);
});
clearBlindTypeBtn.addEventListener("click", () => { blindTypeInput.value = ""; setBanner(blindTypeResult, "", ""); });

// MODE 5: ADAPT
function initAdaptMode(text) {
  currentAdaptPrompt = ""; adaptPromptText.textContent = 'Click "New Prompt" to generate a curveball HSC question for this paragraph.';
  adaptResponseInput.value = ""; adaptOriginalBox.textContent = text.replace(/\{\{|\}\}/g, "");
  adaptOriginalBox.classList.add("hidden"); adaptFeedbackBox.classList.add("hidden");
}
generateAdaptPromptBtn.addEventListener("click", async () => {
  if (!currentCard) return;
  if (!localStorage.getItem(API_KEY_STORAGE)) {
    currentAdaptPrompt = `To what extent does this argument reveal deeper tensions or limitations in ${studyDeckSubject.textContent}?`;
    adaptPromptText.textContent = currentAdaptPrompt; return;
  }
  adaptPromptText.textContent = "Generating curveball prompt...";
  try {
    currentAdaptPrompt = (await callGeminiText(`NSW HSC exam writer for ${studyDeckSubject.textContent}. Write ONE challenging unseen essay question (1-2 sentences) forcing the student to adapt this paragraph rather than regurgitate it:\n\n${currentCard.text.replace(/\{\{|\}\}/g, "")}`)).trim();
    adaptPromptText.textContent = currentAdaptPrompt;
  } catch (err) { adaptPromptText.textContent = "Could not reach Gemini API."; }
});
peekOriginalAdaptBtn.addEventListener("click", () => adaptOriginalBox.classList.toggle("hidden"));
gradeAdaptBtn.addEventListener("click", async () => {
  const ans = adaptResponseInput.value.trim();
  if (!ans) { adaptFeedbackBox.classList.remove("hidden"); adaptFeedbackBox.textContent = "Write your adapted pivot first."; return; }
  if (!localStorage.getItem(API_KEY_STORAGE)) { adaptFeedbackBox.classList.remove("hidden"); adaptFeedbackBox.textContent = "Add a Gemini API key in Settings to grade."; return; }
  adaptFeedbackBox.classList.remove("hidden"); adaptFeedbackBox.textContent = "Grading adaptation...";
  try {
    adaptFeedbackBox.textContent = await callGeminiText(`Strict NSW HSC marker for ${studyDeckSubject.textContent}.\nPrompt: ${currentAdaptPrompt}\nBase Paragraph: ${currentCard.text.replace(/\{\{|\}\}/g, "")}\nAdapted Pivot: ${ans}\n\nGive: 1) Score /10, 2) Whether they genuinely pivoted, 3) One sharper Band 6 rewrite.`);
  } catch (err) { adaptFeedbackBox.textContent = "Could not reach Gemini API."; }
});

// ===== SM-2 SPACED REPETITION =====
function calculateNextInterval(card, rating) {
  let { interval, ease, reps } = card;
  if (rating === "again") return { interval: 0, ease: Math.max(1.3, ease - 0.2), reps: 0 };
  if (rating === "hard") return { interval: reps === 0 ? 0.5 : Math.max(1, interval * 1.2), ease: Math.max(1.3, ease - 0.15), reps: reps + 1 };
  if (rating === "good") return { interval: reps === 0 ? 1 : reps === 1 ? 3 : interval * ease, ease, reps: reps + 1 };
  return { interval: reps === 0 ? 4 : interval * ease * 1.3, ease: ease + 0.15, reps: reps + 1 };
}
function updateSRSLabels(card, h, g, e) {
  h.textContent = formatInterval(calculateNextInterval(card, "hard").interval);
  g.textContent = formatInterval(calculateNextInterval(card, "good").interval);
  e.textContent = formatInterval(calculateNextInterval(card, "easy").interval);
}
document.querySelectorAll("#flashcardBox .srs-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!currentCard) return;
    const rating = btn.dataset.rating, res = calculateNextInterval(currentCard, rating);
    Object.assign(currentCard, res);
    reviewHistory.push({ ts: Date.now(), deckId: activeDeckId, cardId: currentCard.id, rating });
    const id = studyQueue.shift();
    if (rating === "again") { currentCard.due = Date.now(); studyQueue.push(id); }
    else currentCard.due = Date.now() + res.interval * 86400000;
    saveAll(); loadNextCard();
  });
});

// ===== ESC FULLSCREEN & NAV =====
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const fs = document.querySelector(".hsc-item.fullscreen-mode");
    if (fs) { fs.classList.remove("fullscreen-mode"); fs.querySelector(".fullscreen-q-btn").innerHTML = "&#x26F6; Focus"; document.body.style.overflow = ""; }
  }
});

homeBrandBtn.addEventListener("click", () => showView("home"));
navHomeBtn.addEventListener("click", () => showView("home"));
navTrackerBtn.addEventListener("click", () => showView("tracker"));
backFromTrackerBtn.addEventListener("click", () => showView("home"));
backToPillarsBtn.addEventListener("click", () => showView("home"));
cancelEditBtn.addEventListener("click", () => showView("subject"));
exitStudyBtn.addEventListener("click", () => showView("subject"));
backToSubjectCompleteBtn.addEventListener("click", () => showView("subject"));
goToTrackerCompleteBtn.addEventListener("click", () => showView("tracker"));
studyAllAgainBtn.addEventListener("click", () => startStudy(activeDeckId, false));

// ===== INIT =====
renderHome();
