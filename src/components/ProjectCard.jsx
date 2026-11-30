import { getRelativeTime } from '../utils';

const ProjectCard = ({ project, onClick }) => {
  return (
    <div
      className="card"
      onClick={onClick}
      style={{
        cursor: 'pointer',
        transition: 'all 0.2s',
        border: '1px solid var(--border)'
      }}
      onMouseOver={(e) => {
        e.currentTarget.style.borderColor = 'var(--primary-teal)';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 95, 115, 0.1)';
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.borderColor = 'var(--border)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.02)';
      }}
    >
      <h3 style={{ fontSize: '20px', marginBottom: '12px', color: 'var(--primary-teal)' }}>
        {project.name}
      </h3>
      <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '16px' }}>
        آخر تعديل: {getRelativeTime(project.lastEdited)}
      </p>
      <button className="btn-primary" style={{ width: '100%' }}>
        متابعة
      </button>
    </div>
  );
};

export default ProjectCard;