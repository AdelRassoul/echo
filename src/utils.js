// Converts standard numbers to Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩)
export const toArabicDigits = (num) => {
  if (num === null || num === undefined) return '';
  return String(num).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
};

// Generates opaque IDs (never do arithmetic on these)
export const generateId = () => {
  return 'id_' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
};

// Formats relative time in Arabic
export const getRelativeTime = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `قبل ${toArabicDigits(minutes)} دقيقة`;
  if (hours < 24) return `قبل ${toArabicDigits(hours)} ساعة`;
  if (days === 1) return 'أمس';
  if (days < 7) return `قبل ${toArabicDigits(days)} أيام`;
  return `قبل ${toArabicDigits(Math.floor(days / 7))} أسابيع`;
};

// Get or create persistent device ID
export const getDeviceId = () => {
  let deviceId = localStorage.getItem('echo_device_id');
  if (!deviceId) {
    deviceId = 'device_' + Math.random().toString(36).substr(2, 16) + Date.now().toString(36);
    localStorage.setItem('echo_device_id', deviceId);
  }
  return deviceId;
};

// Split text into paragraphs: blank lines OR single line breaks
export const splitParagraphs = (text) => {
  if (!text) return [];
  return text.split(/\n\s*\n|\n/);
};

// Stable hash for a paragraph (used to skip unchanged paragraphs)
export const hashParagraph = (text) => {
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) - h) + text.charCodeAt(i);
    h = h & h;
  }
  return 'ph_' + Math.abs(h).toString(36);
};

// Arabic date + time, e.g. "٣٠ نوفمبر ٢٠٢٦ · ١٤:٢٠"
export const formatArabicDateTime = (ts) => {
  if (!ts) return '';
  const months = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const d = new Date(ts);
  const hh = toArabicDigits(String(d.getHours()).padStart(2, '0'));
  const mm = toArabicDigits(String(d.getMinutes()).padStart(2, '0'));
  return `${toArabicDigits(d.getDate())} ${months[d.getMonth()]} ${toArabicDigits(d.getFullYear())} · ${hh}:${mm}`;
};