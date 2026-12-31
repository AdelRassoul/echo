/* Word suggestions and self-echo — local helper, nothing leaves the device. */
import { helperFetch } from './helper';
import { localUserIdFor } from './projects';

export const suggestWords = async (projectId, prefix, before, after = '') => {
  const r = await helperFetch('/writing/suggest', {
    method: 'POST', body: { user_id: localUserIdFor(), project_id: Number(projectId), prefix, before: before.join(' '), after, previous: before.at(-1) || '' }
  });
  return r.items || r.words.map(text => ({ text, source: 'project' }));   // a helper older than 1.1 sends words alone
};

/* What is picked comes first next time. Kept by the helper, on this computer. */
export const rememberChoice = (before, text) => helperFetch('/writing/chosen', { method: 'POST', body: { user_id: localUserIdFor(), before, text } }).catch(() => {});
export const getLearned = async () => (await helperFetch(`/writing/learned?user_id=${localUserIdFor()}`)).picked;
export const forgetLearned = () => helperFetch(`/writing/learned?user_id=${localUserIdFor()}`, { method: 'DELETE' });

/* Spelling: each different word goes to the helper once, never the text. */
export const checkSpelling = async (projectId, words) => (await helperFetch('/writing/spelling', { method: 'POST', body: { user_id: localUserIdFor(), project_id: Number(projectId), words }, timeoutMs: 30000 })).wrong;
export const getCorrections = async (word, before) => (await helperFetch('/writing/corrections', { method: 'POST', body: { word, before: before.join(' ') } })).items;
export const addOwnWord = (word) => helperFetch('/writing/dictionary', { method: 'POST', body: { user_id: localUserIdFor(), word } });
export const getOwnWords = async () => (await helperFetch(`/writing/dictionary?user_id=${localUserIdFor()}`)).words;
export const removeOwnWord = (word) => helperFetch(`/writing/dictionary?user_id=${localUserIdFor()}&word=${encodeURIComponent(word)}`, { method: 'DELETE' });

/* Computes new paragraphs in small steps; `onUpdate` gets the full picture after each. */
export const findEchoes = async (nodeId, paragraphs, isCurrent, onUpdate) => {
  let pending = 1;
  while (pending > 0 && isCurrent()) {
    const r = await helperFetch('/writing/echoes', {
      method: 'POST', body: { user_id: localUserIdFor(), node_id: nodeId, paragraphs }, timeoutMs: 120000
    });
    if (!isCurrent()) return;
    onUpdate(Object.fromEntries(r.echoes.map(e => [e.paragraph, {
      id: `${e.node_id}-${e.index}`, own: true, node_id: e.node_id, text: e.text, source: `${e.project_title} · ${e.name}`
    }])));
    pending = r.pending;
  }
};

/* The writer's own classifier. `show` marks the sure labels of the types it is reliable at. */
export const classifyParagraphs = async (nodeId, paragraphs, isCurrent, onUpdate) => {
  let pending = 1;
  while (pending > 0 && isCurrent()) {
    const r = await helperFetch('/writing/labels', {
      method: 'POST', body: { user_id: localUserIdFor(), node_id: nodeId, paragraphs }, timeoutMs: 120000
    });
    if (!isCurrent()) return;
    pending = r.pending;
    onUpdate({
      state: pending ? 'reading' : 'ready',
      rows: Object.fromEntries(r.labels.map(l => [l.paragraph, { label: l.type, confidence: l.confidence, certainty: l.certainty, show: l.show }]))
    });
  }
};

/* One passage: every likely type and its genres, or how many letters are missing. */
export const readKind = (paragraphs, index) => helperFetch('/writing/kind', { method: 'POST', body: { paragraphs, index }, timeoutMs: 60000 });

export const getClassifier = () => helperFetch('/models/classifier');
export const downloadClassifier = () => helperFetch('/models/classifier/download', { method: 'POST', timeoutMs: 15000 });

export const getProjectAnalysis = (projectId) => helperFetch(`/projects/${projectId}/analysis`, { timeoutMs: 180000 });
