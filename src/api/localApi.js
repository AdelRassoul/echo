import { initialMockData, mockHash } from './mockData';
import { generateId } from '../utils';

const delay = () => new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 250));

// Helper to load/save local data
const DEMO_USER_ID_PREFIX = 'local_user_';

// Helper to load/save local data
const loadLocalData = () => {
  const stored = localStorage.getItem('echo_local_db');
  const data = stored
    ? JSON.parse(stored)
    : JSON.parse(JSON.stringify(initialMockData.local));

  // Real accounts are the only source of truth for offline leases now.
  // Drop the demo profiles baked into the mock seed (ids local_user_*);
  // generated real ids are always id_*, so this never touches them.
  data.app_users = Array.isArray(data.app_users)
    ? data.app_users.filter(u => !String(u.id || '').startsWith(DEMO_USER_ID_PREFIX))
    : [];

  return data;
};

const saveLocalData = (data) => {
  localStorage.setItem('echo_local_db', JSON.stringify(data));
};

// === LOCAL PROFILE MANAGEMENT ===

export const saveLocalProfile = async ({ cloudUserId, username, displayName, leaseToken, expiresAt }) => {
  await delay();
  const data = loadLocalData();
  
  const existing = data.app_users.find(u => u.cloud_user_id === cloudUserId);
  const now = Date.now();
  
  if (existing) {
    existing.username = username;
    existing.display_name = displayName;
    existing.lease_token_hash = mockHash(leaseToken);
    existing.lease_expires_at = expiresAt;
    existing.last_login_at = now;
  } else {
    data.app_users.push({
      id: generateId(),
      cloud_user_id: cloudUserId,
      username,
      display_name: displayName,
      lease_token_hash: mockHash(leaseToken),
      lease_expires_at: expiresAt,
      last_login_at: now
    });
  }
  
  saveLocalData(data);
};

export const listLocalProfiles = async () => {
  await delay();
  const data = loadLocalData();
  return data.app_users.map(u => ({
    id: u.id,
    cloudUserId: u.cloud_user_id,
    username: u.username,
    displayName: u.display_name,
    leaseExpiresAt: u.lease_expires_at,
    lastLogin: u.last_login_at,
    isLeaseValid: u.lease_expires_at > Date.now()
  }));
};

export const updateLocalProfile = async (cloudUserId, updates) => {
  await delay();
  const data = loadLocalData();
  const user = data.app_users.find(u => u.cloud_user_id === cloudUserId);
  if (user) {
    Object.assign(user, updates);
    saveLocalData(data);
  }
};

// === LIBRARY ===

export const listLibrary = async (cloudUserId) => {
  await delay();
  const data = loadLocalData();
  return data.library[cloudUserId] || [];
};

export const addLibraryBook = async (cloudUserId, bookData) => {
  await delay();
  const data = loadLocalData();
  if (!data.library[cloudUserId]) data.library[cloudUserId] = [];
  const newBook = { id: generateId(), addedAt: Date.now(), isNew: true, ...bookData };
  data.library[cloudUserId].push(newBook);
  saveLocalData(data);
  return newBook;
};

export const deleteLibraryBook = async (cloudUserId, bookId) => {
  await delay();
  const data = loadLocalData();
  data.library[cloudUserId] = data.library[cloudUserId].filter(b => b.id !== bookId);
  saveLocalData(data);
};

// === SETTINGS ===

export const getSettings = async (cloudUserId) => {
  await delay();
  const data = loadLocalData();
  return data.settings[cloudUserId] || { classifierMode: 'local' };
};

export const setClassifierMode = async (cloudUserId, mode) => {
  await delay();
  const data = loadLocalData();
  if (!data.settings[cloudUserId]) data.settings[cloudUserId] = {};
  data.settings[cloudUserId].classifierMode = mode;
  saveLocalData(data);
};

// === CLASSIFIER ===

export const classifyParagraphs = async (nodeId, paragraphs = null) => {
  await delay();
  const data = loadLocalData();
  const node = Object.values(data.nodes).flat().find(n => n.id === nodeId);

  const list = paragraphs ?? (node?.content || '').split(/\n\s*\n|\n/);
  const MIN_LENGTH = 20;

  return list.map((text, index) => {
    const trimmed = text.trim();
    const base = { para_index: index, para_hash: 'ph_' + Math.abs(trimmed.split('').reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0)).toString(36), text: trimmed };

    if (trimmed.length < MIN_LENGTH) {
      return { ...base, label: null, confidence: 0, certainty: null };
    }

    const isDialogue = /["«»]|قال|قالت|أجاب|ابتسمت وقالت/.test(trimmed);
    const lines = text.split('\n').length;
    const isPoem = (lines >= 2 && trimmed.length < 220) || /والفجرُ|والصبحُ|والكونُ/.test(trimmed);

    if (isDialogue) return { ...base, label: 'حوار', confidence: 0.9, certainty: 'confident' };
    if (isPoem) return { ...base, label: 'قصيدة', confidence: 0.7, certainty: 'likely' };
    if (trimmed.length > 120) return { ...base, label: 'سرد', confidence: 0.5, certainty: 'uncertain' };
    return { ...base, label: null, confidence: 0, certainty: null };
  });
};

export const analyzeProject = async (projectId) => {
  await delay();
  const data = loadLocalData();
  const nodes = data.nodes[projectId] || [];
  
  let totalText = '';
  nodes.forEach(n => {
    if (n.content) totalText += n.content + '\n';
  });
  
  const wordCount = totalText.split(/\s+/).filter(w => w).length;
  
  if (wordCount < 100) {
    return {
      status: 'not_enough_text',
      wordCount
    };
  }
  
  // Mock analysis
  const hasDialogue = totalText.includes('"') || totalText.includes('قال');
  const hasPoetry = totalText.match(/وال|في|من/g)?.length > 20;
  
  let type = 'رواية';
  let typeConfidence = 0.75;
  let typeCertainty = 'confident';
  let runnerUp = ['قصة قصيرة', 0.62];
  
  if (hasPoetry && !hasDialogue) {
    type = 'شعر';
    typeConfidence = 0.68;
    typeCertainty = 'likely';
    runnerUp = ['نثر', 0.55];
  } else if (!hasDialogue && !hasPoetry) {
    type = 'مقال';
    typeConfidence = 0.58;
    typeCertainty = 'uncertain';
    runnerUp = ['تقرير', 0.52];
  }
  
  return {
    status: 'ok',
    wordCount,
    type,
    type_confidence: typeConfidence,
    type_certainty: typeCertainty,
    runner_up: runnerUp,
    genres: [
      { genre: 'أدب', score: 0.82, certainty: 'ok' },
      { genre: 'خيال', score: 0.75, certainty: 'ok' },
      { genre: 'تاريخي', score: 0.45, certainty: 'possible' }
    ]
  };
};

// === ASSISTANT ===

export const listAssistantActions = async () => {
  await delay();
  return [
    { id: 'recommend_book', label: 'اقترح كتابًا للإلهام', icon: '📚' },
    { id: 'library_inspiration', label: 'استلهم من مكتبتي', icon: '📖' },
    { id: 'alternative_phrasing', label: 'ولّد صيغة بديلة', icon: '✨' },
    { id: 'complete_text', label: 'أكمل النص', icon: '✍️' }
  ];
};

export const findSimilarSnippets = async (text, options = {}) => {
  await delay();
  const scope = options.scope || 'all';
  
  // Mock snippets
  const snippets = [
    {
      id: 'snip1',
      text: 'كانت الشمس تميل نحو المغيب، تلقي بظلالها الطويلة على أزقة المدينة العتيقة، وكل خطوة ترفع غبار الذكريات.',
      source: 'رحلة الغروب',
      source_type: 'project',
      similarity: 0.92,
      is_generated: 0
    },
    {
      id: 'snip2',
      text: 'والفجرُ يقبلُ من عينيكِ، والصبحُ يسكرُ من خديكِ، والكونُ يضيقُ إذا خلونا، والكونُ يتسعُ إذا أتيناه.',
      source: 'ذاكرة الماء',
      source_type: 'library',
      similarity: 0.87,
      is_generated: 0
    },
    {
      id: 'snip3',
      text: 'استيقظت المدينة ببطء، والشمس تستأذن الفجر قبل أن تشرق.',
      source: 'ظلال المدينة',
      source_type: 'project',
      similarity: 0.78,
      is_generated: 0
    }
  ];
  
  return snippets.sort((a, b) => b.similarity - a.similarity);
};

export const generateText = async (action, text, snippet = null) => {
  await delay();
  
  const generatedTexts = {
    'alternative_phrasing': 'في تلك اللحظة، كانت الكلمات تتراقص على شفتيه كالفراشات في فجرٍ بارد، تحمل في طياتها أسرارااً لم تُروَ بعد.',
    'complete_text': snippet 
      ? `ومع كل خطوة، كانت الذكريات تتدفق كجدولٍ هادئ، يحمل في مياهه صورااً من الماضي البعيد. ${snippet.text}`
      : 'ومع كل خطوة، كانت الذكريات تتدفق كجدولٍ هادئ، يحمل في مياهه صوراا من الماضي البعيد، وكل همسة تحمل في طياتها حكاية.',
    'library_inspiration': snippet
      ? `كما قال الشاعر: "${snippet.text}" - هكذا كانت لحظتنا، مليئة بالحنين والأمل.`
      : 'في تلك اللحظة، شعر بأن الكلمات تعبر عنه أكثر مما يعبر عنها.',
    'recommend_book': 'بناءً على نصك، أنصحك بقراءة "زقاق المدق" لنجيب محفوظ، حيث ستجد أجواءاً مشابهة.'
  };
  
  return {
    id: 'gen_' + Date.now(),
    text: generatedTexts[action] || 'نص مولّد',
    source: snippet?.source || 'المساعد الذكي',
    is_generated: 1,
    word_count: (generatedTexts[action] || '').split(/\s+/).length
  };
};

export const recommendBooks = async (text) => {
  await delay();
  
  return [
    {
      id: 'rec1',
      title: 'رسالة الغفران',
      author: 'أبو العلاء المعري',
      era: 'كلاسيكي',
      similarity: 0.89,
      isCopyrighted: false,
      status: 'free'
    },
    {
      id: 'rec2',
      title: 'أيام الإنسان السبعة',
      author: 'إميل حبيبي',
      era: 'حديث',
      similarity: 0.82,
      isCopyrighted: true,
      status: 'copyrighted'
    },
    {
      id: 'rec3',
      title: 'زقاق المدق',
      author: 'نجيب محفوظ',
      era: 'حديث',
      similarity: 0.78,
      isCopyrighted: false,
      status: 'owned'
    }
  ];
};

export const dismissSuggestion = async (suggestionId) => {
  await delay();
  const data = loadLocalData();
  if (!data.suggestions) data.suggestions = [];
  data.suggestions.push({ id: suggestionId || generateId(), outcome: 'dismissed', created_at: Date.now() });
  saveLocalData(data);
  return { success: true };
};

export const markSuggestionRegenerated = async (suggestionId) => {
  await delay();
  const data = loadLocalData();
  if (!data.suggestions) data.suggestions = [];
  data.suggestions.push({ id: suggestionId || generateId(), outcome: 'regenerated', created_at: Date.now() });
  saveLocalData(data);
  return { success: true };
};

// === SELF-ECHO ===

export const findSelfEcho = async (nodeId, paragraphText) => {
  await delay();
  const text = (paragraphText || '').trim();
  if (text.length < 20) return { has_echo: false };

  if (/الشمس|الفجر|المدينة|الذكريات/.test(text)) {
    return {
      has_echo: true,
      snippet: {
        id: 'echo_' + nodeId,
        text: 'كانت الشمس تميل نحو المغيب، تلقي بظلالها الطويلة على أزقة المدينة العتيقة.',
        source: 'ظلال المدينة · الفصل الأول',
        source_type: 'project',
        similarity: 0.86,
        is_generated: 0
      }
    };
  }
  return { has_echo: false };
};

// === BOOK PROCESSING PIPELINE ===
// Mock pipeline for now. When the real backend arrives, replace the body of
// processBook with a call to the server (text extraction + embeddings);
// the signature and the step/progress callbacks stay exactly the same,
// so no screen changes.
export const PROCESS_STEPS = [
  'استلام الملف',
  'استخراج النص',
  'تقسيم الفقرات',
  'حساب التضمينات',
  'الفهرسة في المكتبة'
];

export const processBook = async (payload, { onStep, onProgress } = {}) => {
  const total = PROCESS_STEPS.length;

  for (let i = 0; i < total; i++) {
    if (onStep) onStep(i);
    const ticks = 6;
    for (let t = 0; t <= ticks; t++) {
      await new Promise(r => setTimeout(r, 90 + Math.random() * 120));
      if (onProgress) onProgress(Math.min(99, Math.round(((i + t / ticks) / total) * 100)));
    }
  }

  if (onProgress) onProgress(100);
  return addLibraryBook(payload.cloudUserId, payload.book);
};

// === SETTINGS (merge) ===
export const updateSettings = async (cloudUserId, patch) => {
  await delay();
  const data = loadLocalData();
  if (!data.settings[cloudUserId]) data.settings[cloudUserId] = { classifierMode: 'local' };
  Object.assign(data.settings[cloudUserId], patch);
  saveLocalData(data);
  return data.settings[cloudUserId];
};

// === SEED LOCAL WORKSPACE FOR A REAL ACCOUNT ===
// Real backend accounts key local data by username. Clone the demo manuscript
// (projects, tree, tabs, snapshots, library) under the new key once, with fresh
// ids, so a first login opens a populated workspace instead of an empty one.
export const ensureLocalSeed = async (cloudUserId, displayName) => {
  await delay();
  const data = loadLocalData();
  if ((data.projects[cloudUserId] || []).length > 0) return;

  const seed = initialMockData.local;
  const seedProjects = seed.projects?.['cloud_user_1'] || [];
  if (seedProjects.length === 0) return;

  const projMap = {};
  data.projects[cloudUserId] = seedProjects.map(p => {
    const nid = generateId();
    projMap[p.id] = nid;
    // Ensure seeded projects also have the quote field initialized to empty string
    return { ...p, id: nid, lastEdited: Date.now(), quote: p.quote || '' };
  });

  const nodeMap = {};
  Object.entries(seed.nodes || {}).forEach(([pid, nodes]) => {
    const npid = projMap[pid];
    if (!npid) return;
    data.nodes[npid] = nodes.map(n => {
      const nid = generateId();
      nodeMap[n.id] = nid;
      return { ...n, id: nid };
    });
  });
  Object.values(data.nodes).forEach(list => list.forEach(n => {
    if (n.parentId && nodeMap[n.parentId]) n.parentId = nodeMap[n.parentId];
  }));

  Object.entries(seed.openTabs || {}).forEach(([pid, tabs]) => {
    const npid = projMap[pid];
    if (!npid) return;
    data.openTabs[npid] = tabs.map(t => ({ ...t, id: generateId(), nodeId: nodeMap[t.nodeId] || t.nodeId }));
  });

  Object.entries(seed.snapshots || {}).forEach(([nid, snaps]) => {
    const nnid = nodeMap[nid];
    if (!nnid) return;
    data.snapshots[nnid] = snaps.map(s => ({ ...s, id: generateId(), node_id: nnid }));
  });

  data.library[cloudUserId] = (seed.library?.['cloud_user_1'] || []).map(b => ({ ...b, id: generateId(), isNew: false }));
  data.settings[cloudUserId] = { classifierMode: 'local', ...(seed.settings?.['cloud_user_1'] || {}) };

  saveLocalData(data);
};