import { toArabicDigits } from '../utils';

/* What the classifier says about a paragraph, with how sure it is on hover. */
export default function ClassifierBadge({ label, confidence }) {
  return <span title={`المصنّف واثق بنسبة ${toArabicDigits(Math.round(confidence * 100))}٪`}>{label}</span>;
}
