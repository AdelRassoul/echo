/* Word suggestions and self-echo — local helper, nothing leaves the device. */
import { helperFetch } from './helper';
import { localUserIdFor } from './projects';

export const suggestWords = async (projectId, prefix, before) => {
  const r = await helperFetch('/writing/suggest', {
    method: 'POST', body: { user_id: localUserIdFor(), project_id: Number(projectId), prefix, before: before.join(' '), previous: before.at(-1) || '' }
  });
  return r.items || r.words.map(text => ({ text, source: 'project' }));   // a helper older than 1.1 sends words alone
};

/* Computes new paragraphs in small steps; `onUpdate` gets the full picture after each. */
export const findEchoes = async (nodeId, paragraphs, isCurrent, onUpdate) => {
  let pending = 1;
  while (pending > 0 && isCurrent()) {
    const r = await helperFetch('/writing/echoes', {
      method: 'POST', body: { user_id: localUserIdFor(), node_id: nodeId, paragraphs }, timeoutMs: 120000
    });
    if (!isCurrent()) return;
    onUpdate(Object.fromEntries(r.echoes.map(e => [e.paragraph, {
      id: `${e.node_id}-${e.index}`, text: e.text, source: `${e.project_title} · ${e.name}`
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

export const getClassifier = () => helperFetch('/models/classifier');
export const downloadClassifier = () => helperFetch('/models/classifier/download', { method: 'POST', timeoutMs: 15000 });

export const getProjectAnalysis = (projectId) => helperFetch(`/projects/${projectId}/analysis`, { timeoutMs: 180000 });
