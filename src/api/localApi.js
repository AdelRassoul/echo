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

export const addLibraryBook = async (cloudUserId, bookData) => {
  await delay();
  const data = loadLocalData();
  if (!data.library[cloudUserId]) data.library[cloudUserId] = [];
  const newBook = { id: generateId(), addedAt: Date.now(), isNew: true, ...bookData };
  data.library[cloudUserId].push(newBook);
  saveLocalData(data);
  return newBook;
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

/* No labels until the real classifier is in the helper: an invented label on
   the writer's own text is worse than none. */
export const classifyParagraphs = async () => [];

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