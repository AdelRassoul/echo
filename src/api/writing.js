/* Word suggestions and self-echo — local helper, nothing leaves the device. */
import { helperFetch } from './helper';
import { localUserIdFor } from './projects';

export const suggestWords = async (projectId, prefix, previous) => {
  const r = await helperFetch('/writing/suggest', {
    method: 'POST', body: { user_id: localUserIdFor(), project_id: Number(projectId), prefix, previous }
  });
  return r.words;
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

/* No labels until the real classifier is in the helper: an invented label on
   the writer's own text is worse than none. */
export const classifyParagraphs = async () => [];
