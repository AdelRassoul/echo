/* ============================================================
   Library, search model, export and import — local helper.
   ============================================================ */

import { helperFetch, helperForm, helperBlob, arabicForCode } from './helper';
import { localUserIdFor } from './projects';

const LONG = 10 * 60 * 1000;

const mapBook = (b) => ({
  id: b.book_id,
  title: b.title,
  author: b.author || '',
  kind: b.kind,
  words: b.n_words,
  status: b.status,
  problem: b.status === 'failed' ? arabicForCode(b.error_code, 500) : '',
  passages: b.passage_count,
  progress: b.passage_count ? Math.floor((b.passages_done / b.passage_count) * 100) : 0,
  /* what the classifier says of the whole book, and how far it has read */
  kinds: b.kinds || null,
  classified: b.passage_count ? Math.floor(((b.passages_classified || 0) / b.passage_count) * 100) : 0
});

export const BOOK_TYPES = ['txt', 'md', 'docx', 'pdf', 'epub'];

/* Still being prepared by the helper, so the screen keeps asking. */
export const isWorking = (book) => ['queued', 'extracting', 'embedding'].includes(book.status);

/* The kind of a text in a few words: its first type, then its genres. */
export const kindName = (kinds) => (kinds?.types?.length ? [kinds.types[0].name, ...kinds.genres.filter(g => g.name !== kinds.types[0].name).slice(0, 2).map(g => g.name)].join('، ') : '');

export const listBooks = async (user) => {
  const r = await helperFetch(`/library?user_id=${localUserIdFor(user)}`);
  return r.books.map(b => ({ ...mapBook(b), classifying: !!r.classifier && b.status === 'ready' && b.passages_classified < b.passage_count }));
};

export const addBook = async (user, file) => {
  const fd = new FormData();
  fd.append('user_id', localUserIdFor(user));
  fd.append('file', file, file.name);
  return mapBook(await helperForm('/library', fd, { timeoutMs: LONG }));
};

export const updateBook = async (id, { title, author }) =>
  mapBook(await helperFetch(`/library/${id}`, { method: 'PUT', body: { title, author } }));

export const deleteBook = (id) => helperFetch(`/library/${id}`, { method: 'DELETE', timeoutMs: 30000 });
export const retryBook = (id) => helperFetch(`/library/${id}/retry`, { method: 'POST' });

export const getPassages = (id, offset, limit = 40) =>
  helperFetch(`/library/${id}/passages?offset=${offset}&limit=${limit}`, { timeoutMs: 15000 });

/* The first search also loads the model into memory, which takes a while. */
export const searchLibrary = async (user, text, { limit = 12, sources = ['books', 'writing'], excludeNodeId = null, bookIds = null } = {}) => {
  const r = await helperFetch('/library/search', {
    method: 'POST', timeoutMs: 90000,
    body: { user_id: localUserIdFor(user), text: text.slice(0, 5000), limit, sources, exclude_node_id: excludeNodeId, book_ids: bookIds }
  });
  const list = r.results.map(x => (x.source === 'writing'
    ? { ...x, key: `w${x.node_id}-${x.index}`, own: true, label: [x.project_title, x.name].join(' · ') }
    : { ...x, key: `b${x.passage_id}`, own: false, label: [x.title, x.author, x.chapter].filter(Boolean).join(' · ') }));
  return { list, byMeaning: r.by_meaning !== false, preparing: r.writing_pending || 0 };
};

/* Books and the writer's own projects are one collection. `scope` narrows it:
   'all', 'books', 'writing', 'b12' for one book, 'p3' for one project. */
export const MAX_REFS = 5;
export const findReferences = async (user, text, { scope = 'all', limit = 8, hide = () => false } = {}) => {
  const id = Number(scope.slice(1));
  const oneBook = /^b\d+$/.test(scope), oneProject = /^p\d+$/.test(scope);
  const { list } = await searchLibrary(user, text, {
    limit: 50, bookIds: oneBook ? [id] : null,
    sources: oneBook || scope === 'books' ? ['books'] : oneProject || scope === 'writing' ? ['writing'] : ['books', 'writing']
  });
  return list.filter(r => (!oneProject || r.project_id === id) && !hide(r)).slice(0, limit);
};

export const getModel = () => helperFetch('/models/embedding');
export const downloadModel = () => helperFetch('/models/embedding/download', { method: 'POST', timeoutMs: 15000 });

/* ---- export: the file arrives as a blob and is handed to the browser ---- */
const save = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'صدى'}.echo`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

export const exportBooks = async (user, ids, name) =>
  save(await helperBlob('/export/library', { body: { user_id: localUserIdFor(user), book_ids: ids }, timeoutMs: LONG }), name);

export const exportProject = async (projectId, nodeIds, includeSnapshots, name) =>
  save(await helperBlob(`/export/project/${projectId}`, {
    body: { node_ids: nodeIds, include_snapshots: includeSnapshots }, timeoutMs: LONG
  }), name);

/* ---- import: look inside, then bring in only what was chosen ---- */
export const inspectImport = (user, file) => {
  const fd = new FormData();
  fd.append('file', file, file.name);
  return helperForm(`/import?user_id=${localUserIdFor(user)}`, fd, { timeoutMs: LONG });
};

export const applyImport = (user, importId, { keys, targetProjectId = null, includeSnapshots = true }) =>
  helperFetch(`/import/${importId}/apply`, {
    method: 'POST', timeoutMs: LONG,
    body: { user_id: localUserIdFor(user), keys, target_project_id: targetProjectId, include_snapshots: includeSnapshots }
  });

export const cancelImport = (importId) => helperFetch(`/import/${importId}`, { method: 'DELETE' });
