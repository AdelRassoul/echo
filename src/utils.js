// Converts standard numbers to Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩)
export const toArabicDigits = (num) => {
  if (num === null || num === undefined) return '';
  return String(num).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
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

// Split text into paragraphs: blank lines OR single line breaks
export const splitParagraphs = (text) => {
  if (!text) return [];
  return text.split(/\n\s*\n|\n/);
};
