import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { toArabicDigits } from '../utils';
import SettingsDialog from './SettingsDialog';

const leaseLeft = (ts) => {
  const diff = ts - Date.now();
  if (diff <= 0) return 'منتهي';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h >= 24) return `${toArabicDigits(Math.floor(h / 24))} يوم`;
  if (h > 0) return `${toArabicDigits(h)} ساعة`;
  return `${toArabicDigits(m)} دقيقة`;
};

const Caret = () => (
  <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M2.5 4.5 L6 8 L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function DeskBar({ saveStatus, onAssistant, onSettingsChanged, startExtra, endExtra }) {
  const { user, leaseInfo, isOnline, logout } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const [leafOpen, setLeafOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const visionRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!leafOpen && !menuOpen) return;
    const down = (e) => {
      if (leafOpen && visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false);
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const key = (e) => { if (e.key === 'Escape') { setLeafOpen(false); setMenuOpen(false); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [leafOpen, menuOpen]);

  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  const save = saveStatus === 'saving'
    ? { cls: 'saving', txt: 'جارٍ الحفظ…' }
    : saveStatus === 'saved'
      ? { cls: 'saved', txt: 'تم الحفظ تلقائيًا' }
      : { cls: '', txt: 'محفوظ' };

  return (
    <>
      <div className="bar">
        <div className="bar-start" style={{ gap: 18 }}>
          {startExtra}
          <span className={`wire${isOnline ? '' : ' off'}`} role="status">
            <i aria-hidden="true" /><span>{isOnline ? 'متصل' : 'غير متصل'}</span>
          </span>
          {saveStatus && (
            <span className={`save-state ${save.cls}`} role="status">
              <i aria-hidden="true" />{save.txt}
            </span>
          )}
        </div>

        <div className="bar-end">
          {endExtra}

          {onAssistant && (
            <button type="button" className="vision-open-btn" onClick={onAssistant}>المساعد</button>
          )}

          <div className="vision" ref={visionRef}>
            <button
              type="button"
              className={`vision-open-btn${vision !== 'none' ? ' on' : ''}`}
              onClick={() => setLeafOpen(v => !v)}
              aria-expanded={leafOpen}
              aria-haspopup="dialog"
            >
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>

            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="vision-bar" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<span className="lat">{v.hint}</span></span>
                    <span className="chips" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="modes" role="group" aria-label="المظهر">
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>فاتح</button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>داكن</button>
          </div>

          <div className="vision" ref={menuRef}>
            <button
              type="button"
              className="vision-open-btn on"
              onClick={() => setMenuOpen(v => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              {user?.displayName || 'حساب'}
              <span className="tool-caret"><Caret /></span>
            </button>

            {menuOpen && (
              <div className="leaf" role="menu" aria-label="الحساب" style={{ width: 240 }}>
                <div className="menu-head">
                  <b>{user?.displayName}</b>
                  {user?.username}
                  {leaseInfo?.expiresAt && (
                    <span style={{ display: 'block', marginTop: 4 }}>
                      الوصول دون اتصال: متبقي {leaseLeft(leaseInfo.expiresAt)}
                    </span>
                  )}
                </div>
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setShowSettings(true); }}>
                  الإعدادات
                </button>
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); logout(); }}>
                  تبديل الحساب
                </button>
                <button type="button" className="menu-item danger" role="menuitem" onClick={() => { setMenuOpen(false); logout(); }}>
                  تسجيل الخروج
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showSettings && (
        <SettingsDialog onClose={() => { setShowSettings(false); onSettingsChanged?.(); }} />
      )}
    </>
  );
}