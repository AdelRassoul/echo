/* ============================================================
   Open tabs — frontend-only view state.
   The helper contract has no tab resource, so tabs stay local.
   Signatures and return shapes match what Workspace already uses.
   ============================================================ */

const KEY = 'echo_open_tabs';

const readAll = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
  catch { return {}; }
};

const writeAll = (map) => {
  try { localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* ignore */ }
};

const keyOf = (projectId) => String(projectId);
const listFor = (projectId) => readAll()[keyOf(projectId)] || [];
const setFor = (projectId, tabs) => {
  const all = readAll();
  all[keyOf(projectId)] = tabs;
  writeAll(all);
};

const newId = () => `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const getOpenTabs = async (projectId) => listFor(projectId);

export const openTab = async (projectId, nodeId) => {
  const tabs = listFor(projectId);
  const existing = tabs.find(t => t.nodeId === nodeId);
  tabs.forEach(t => { t.isActive = false; });
  if (existing) existing.isActive = true;
  else tabs.push({ id: newId(), nodeId, isActive: true });
  setFor(projectId, tabs);
  return tabs;
};

export const setActiveTab = async (projectId, nodeId) => {
  const tabs = listFor(projectId);
  tabs.forEach(t => { t.isActive = t.nodeId === nodeId; });
  setFor(projectId, tabs);
  return tabs;
};

export const closeTab = async (projectId, tabId) => {
  const tabs = listFor(projectId);
  const at = tabs.findIndex(t => t.id === tabId);
  if (at === -1) return tabs;
  const wasActive = tabs[at].isActive;
  tabs.splice(at, 1);
  if (wasActive && tabs.length > 0) tabs[Math.max(0, at - 1)].isActive = true;
  setFor(projectId, tabs);
  return tabs;
};

/* Called after a node subtree is deleted server-side. */
export const pruneTabs = (projectId, nodeIds) => {
  const ids = new Set(nodeIds);
  const tabs = listFor(projectId);
  const at = tabs.findIndex(t => t.isActive && ids.has(t.nodeId));
  const next = tabs.filter(t => !ids.has(t.nodeId));
  if (at !== -1 && next.length > 0) next[Math.max(0, Math.min(at, next.length - 1))].isActive = true;
  setFor(projectId, next);
};