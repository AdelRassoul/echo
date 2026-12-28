import { useState, useEffect, useCallback } from 'react';

const THEME_KEY = 'echo_theme';
const VISION_KEY = 'echo_vision';

export const VISIONS = [
  { id: 'none',   label: 'بدون تعديل', hint: 'الألوان الأصلية', swatch: ['#2E3A8C', '#6E3B63', '#2F6B4F'] },
  { id: 'deutan', label: 'عمى الأخضر', hint: 'Deuteranopia',    swatch: ['#28527A', '#4A4A6B', '#0B6C9C'] },
  { id: 'protan', label: 'عمى الأحمر', hint: 'Protanopia',      swatch: ['#28527A', '#4A4A6B', '#8B4A0C'] },
  { id: 'tritan', label: 'عمى الأزرق', hint: 'Tritanopia',      swatch: ['#8E2246', '#7A2A55', '#2F6B4F'] }
];

const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };

function getTheme() {
  const stored = safeGet(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function getVision() {
  const stored = safeGet(VISION_KEY);
  return VISIONS.some(v => v.id === stored) ? stored : 'none';
}

function applyAppearance(theme, vision) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (vision && vision !== 'none') root.setAttribute('data-vision', vision);
  else root.removeAttribute('data-vision');
}

export function initTheme() {
  applyAppearance(getTheme(), getVision());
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

  return { theme, vision, setTheme, setVision };
}
