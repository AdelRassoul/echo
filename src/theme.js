import { useState, useEffect, useCallback } from 'react';

const THEME_KEY = 'echo_theme';
const VISION_KEY = 'echo_vision';
const FONT_KEY = 'echo_font';

export const VISIONS = [
  { id: 'none',   label: 'بدون تعديل', hint: 'الألوان الأصلية', swatch: ['#2E3A8C', '#6E3B63', '#2F6B4F'] },
  { id: 'deutan', label: 'عمى الأخضر', hint: 'Deuteranopia',    swatch: ['#28527A', '#4A4A6B', '#0B6C9C'] },
  { id: 'protan', label: 'عمى الأحمر', hint: 'Protanopia',      swatch: ['#28527A', '#4A4A6B', '#8B4A0C'] },
  { id: 'tritan', label: 'عمى الأزرق', hint: 'Tritanopia',      swatch: ['#8E2246', '#7A2A55', '#2F6B4F'] }
];

export const FONT_FACES = [
  { id: 'sans',  label: 'عصري',  stack: "'Cairo','Noto Sans Arabic','Segoe UI',system-ui,-apple-system,sans-serif" },
  { id: 'naskh', label: 'نسخي',  stack: "'Amiri','Scheherazade New','Noto Naskh Arabic','Traditional Arabic',Georgia,serif" }
];

const FONT_DEFAULT = { face: 'sans', size: 19, lh: 2 };

const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };

export function getTheme() {
  const stored = safeGet(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

export function getVision() {
  const stored = safeGet(VISION_KEY);
  return VISIONS.some(v => v.id === stored) ? stored : 'none';
}

export function getFontSettings() {
  try {
    const stored = JSON.parse(safeGet(FONT_KEY) || 'null');
    if (!stored) return { ...FONT_DEFAULT };
    return {
      face: FONT_FACES.some(f => f.id === stored.face) ? stored.face : FONT_DEFAULT.face,
      size: Math.min(26, Math.max(16, Number(stored.size) || FONT_DEFAULT.size)),
      lh: Math.min(2.6, Math.max(1.6, Number(stored.lh) || FONT_DEFAULT.lh))
    };
  } catch {
    return { ...FONT_DEFAULT };
  }
}

export function applyAppearance(theme, vision) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (vision && vision !== 'none') root.setAttribute('data-vision', vision);
  else root.removeAttribute('data-vision');
}

export function applyFontSettings(s) {
  const face = FONT_FACES.find(f => f.id === s.face) || FONT_FACES[0];
  const root = document.documentElement;
  root.style.setProperty('--editor-font', face.stack);
  root.style.setProperty('--editor-size', `${s.size}px`);
  root.style.setProperty('--editor-lh', String(s.lh));
}

export function initTheme() {
  const theme = getTheme();
  const vision = getVision();
  const font = getFontSettings();
  applyAppearance(theme, vision);
  applyFontSettings(font);
  return { theme, vision, font };
}

export function useTheme() {
  const [theme, setThemeState] = useState(getTheme);
  const [vision, setVisionState] = useState(getVision);

  useEffect(() => { applyAppearance(theme, vision); }, [theme, vision]);

  const setTheme = useCallback((next) => {
    const value = next === 'dark' ? 'dark' : 'light';
    safeSet(THEME_KEY, value);
    setThemeState(value);
  }, []);

  const setVision = useCallback((next) => {
    const value = VISIONS.some(v => v.id === next) ? next : 'none';
    safeSet(VISION_KEY, value);
    setVisionState(value);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      safeSet(THEME_KEY, next);
      return next;
    });
  }, []);

  return { theme, vision, setTheme, setVision, toggleTheme };
}

export function useFontSettings() {
  const [font, setFontState] = useState(getFontSettings);

  const commit = useCallback((next) => {
    setFontState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      safeSet(FONT_KEY, JSON.stringify(value));
      applyFontSettings(value);
      return value;
    });
  }, []);

  const setFace = useCallback((face) => commit(p => ({ ...p, face })), [commit]);
  const setSize = useCallback((size) => commit(p => ({ ...p, size: Math.min(26, Math.max(16, size)) })), [commit]);
  const setLh = useCallback((lh) => commit(p => ({ ...p, lh: Math.min(2.6, Math.max(1.6, Math.round(lh * 10) / 10)) })), [commit]);

  return { font, setFace, setSize, setLh };
}