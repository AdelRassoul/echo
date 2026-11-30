import { useState, useEffect } from 'react';
import { analyzeProject } from '../api';
import { toArabicDigits } from '../utils';

const ProjectAnalysis = ({ projectId }) => {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalysis();
  }, [projectId]);

  const loadAnalysis = async () => {
    try {
      setLoading(true);
      const data = await analyzeProject(projectId);
      setAnalysis(data);
    } catch (err) {
      console.error('Failed to analyze project', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '20px', textAlign: 'center' }}>
        <div className="loading-spinner"></div>
      </div>
    );
  }

  if (!analysis || analysis.status === 'not_enough_text') {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
        أضف المزيد من النص للحصول على تحليل
      </div>
    );
  }

  const getCertaintyText = (certainty) => {
    if (certainty === 'confident') return '';
    if (certainty === 'likely') return ' على الأرجح';
    return '';
  };

  return (
    <div style={{ padding: '16px' }}>
      <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '16px' }}>تحليل المشروع</h3>
      
      <div className="card" style={{ padding: '16px', marginBottom: '16px' }}>
        <div style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '8px' }}>
          نوع النص
        </div>
        <div style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '8px' }}>
          {analysis.type}{getCertaintyText(analysis.type_certainty)}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
          الثقة: {toArabicDigits(Math.round(analysis.type_confidence * 100))}٪
        </div>
        {analysis.type_certainty !== 'confident' && analysis.runner_up && (
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
            أو: {analysis.runner_up[0]} ({toArabicDigits(Math.round(analysis.runner_up[1] * 100))}٪)
          </div>
        )}
      </div>

      <div>
        <div style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '12px' }}>التصنيفات</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {analysis.genres.map((genre, index) => (
            <span 
              key={index}
              className="badge"
              style={{
                background: genre.certainty === 'ok' ? 'rgba(0, 95, 115, 0.1)' : 'rgba(238, 155, 0, 0.1)',
                color: genre.certainty === 'ok' ? 'var(--primary-teal)' : 'var(--accent-amber)',
                opacity: genre.certainty === 'possible' ? 0.7 : 1,
                fontSize: '13px',
                padding: '4px 12px'
              }}
            >
              {genre.genre} · {toArabicDigits(Math.round(genre.score * 100))}٪
            </span>
          ))}
        </div>
      </div>

      <div style={{ marginTop: '16px', fontSize: '13px', color: 'var(--text-muted)' }}>
        عدد الكلمات: {toArabicDigits(analysis.wordCount)}
      </div>
    </div>
  );
};

export default ProjectAnalysis;