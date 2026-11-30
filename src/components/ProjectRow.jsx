import { getRelativeTime } from '../utils';

const Arrow = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M19 12H5M11 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Trash = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function ProjectRow({ project, onOpen, onDelete }) {
  return (
    <div className="entry2">
      <button type="button" className="e2-open" onClick={() => onOpen(project)}>
        <span className="e2-title">{project.name}</span>
        <span className="e2-meta">آخر تعديل {getRelativeTime(project.lastEdited)}</span>
      </button>

      <span className="row-side">
        <button
          type="button"
          className="icon-btn2"
          onClick={() => onDelete(project)}
          aria-label={`حذف ${project.name}`}
        >
          <Trash />
        </button>
        <span className="e2-go" aria-hidden="true"><Arrow /></span>
      </span>
    </div>
  );
}