import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { listProfiles, createProfile } from '../api';
import { getRelativeTime, toArabicDigits } from '../utils';

const ProfilePicker = () => {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewForm, setShowNewForm] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const { login } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    loadProfiles();
  }, []);

  const loadProfiles = async () => {
    try {
      setLoading(true);
      const data = await listProfiles();
      setProfiles(data);
      setError('');
    } catch (err) {
      setError('حدث خطأ في تحميل الملفات الشخصية');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterProfile = async (profileId) => {
    await login(profileId);
    navigate('/projects');
  };

  const handleCreateProfile = async (e) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim()) {
      setError('يرجى ملء جميع الحقول');
      return;
    }
    try {
      const newProfile = await createProfile(username.trim(), displayName.trim());
      await login(newProfile.id);
      navigate('/projects');
    } catch (err) {
      setError('حدث خطأ في إنشاء الملف الشخصي');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <div className="loading-spinner"></div>
        <p style={{ marginTop: '20px', color: 'var(--text-muted)' }}>جارٍ التحميل...</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '600px', margin: '60px auto', padding: '0 20px' }}>
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <h1 style={{ fontSize: '36px', color: 'var(--primary-teal)', marginBottom: '10px' }}>صدى</h1>
        <p style={{ fontSize: '18px', color: 'var(--text-muted)' }}>بيئة الكتابة العربية</p>
      </div>

      {error && (
        <div style={{ 
          background: 'rgba(187, 62, 3, 0.1)', 
          color: 'var(--danger)', 
          padding: '12px', 
          borderRadius: '8px', 
          marginBottom: '20px',
          textAlign: 'center'
        }}>
          {error}
        </div>
      )}

      {!showNewForm ? (
        <div className="card">
          <h2 style={{ fontSize: '24px', marginBottom: '20px' }}>اختر ملفك الشخصي</h2>
          
          {profiles.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
              لا توجد ملفات شخصية بعد
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              {profiles.map(profile => (
                <button
                  key={profile.id}
                  onClick={() => handleEnterProfile(profile.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '16px',
                    background: 'var(--bg-cream)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    textAlign: 'right',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--primary-teal)'}
                  onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                >
                  <div>
                    <div style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '4px' }}>
                      {profile.displayName}
                    </div>
                    <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                      آخر دخول: {getRelativeTime(profile.lastLogin)}
                    </div>
                  </div>
                  <div style={{ fontSize: '20px', color: 'var(--primary-teal)' }}>←</div>
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() => setShowNewForm(true)}
            className="btn-primary"
            style={{ width: '100%', padding: '12px', fontSize: '16px' }}
          >
            + ملف شخصي جديد
          </button>
        </div>
      ) : (
        <div className="card">
          <h2 style={{ fontSize: '24px', marginBottom: '20px' }}>ملف شخصي جديد</h2>
          <form onSubmit={handleCreateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
                اسم المستخدم
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="مثال: writer1"
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
                الاسم المعروض
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="مثال: أحمد الكاتب"
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="submit" className="btn-primary" style={{ flex: 1, padding: '12px' }}>
                إنشاء
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowNewForm(false);
                  setError('');
                  setUsername('');
                  setDisplayName('');
                }}
                style={{ flex: 1, padding: '12px' }}
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ProfilePicker;