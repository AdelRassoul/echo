import { getSettings, updateSettings } from './api';

export const DEFAULT_FONT_PREFS = { editorFont: 'naskh', editorSize: 20, editorLine: 2 };

export function applyFontPrefs(p) {
  const r = document.documentElement;
  r.style.setProperty('--ed-font', p.editorFont === 'sans' ? 'var(--font-arabic)' : 'var(--font-naskh)');
  r.style.setProperty('--ed-size', `${p.editorSize}px`);
  r.style.setProperty('--ed-line', String(p.editorLine));
}

export function normalizePrefs(settings) {
  return {
    editorFont: settings?.editorFont === 'sans' ? 'sans' : 'naskh',
    editorSize: [18, 20, 22, 24].includes(settings?.editorSize) ? settings.editorSize : 20,
    editorLine: [1.8, 2, 2.3].includes(settings?.editorLine) ? settings.editorLine : 2
  };
}

export async function loadFontPrefs(cloudUserId) {
  try {
    const s = await getSettings(cloudUserId);
    const p = normalizePrefs(s);
    applyFontPrefs(p);
    return p;
  } catch {
    applyFontPrefs(DEFAULT_FONT_PREFS);
    return { ...DEFAULT_FONT_PREFS };
  }
}

export async function saveFontPrefs(cloudUserId, patch) {
  const s = await updateSettings(cloudUserId, patch);
  const p = normalizePrefs(s);
  applyFontPrefs(p);
  return p;
}