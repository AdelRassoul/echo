import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { useApp } from './context/AppContext';
import LoginScreen from './screens/LoginScreen';
import VerifyScreen from './screens/VerifyScreen';
import ProjectList from './screens/ProjectList';
import Workspace from './screens/Workspace';
import SiteUpdate from './components/SiteUpdate';

const LoadingScreen = () => (
  <div style={{ padding: '40px', textAlign: 'center' }}>
    <div className="loading-spinner"></div>
    <p style={{ marginTop: '20px', color: 'var(--text-muted)' }}>جارٍ التحميل...</p>
  </div>
);

/* Another project is another page: nothing of the last one stays. */
const ProjectWorkspace = () => <Workspace key={useParams().projectId} />;

function App() {
  const { user, loading } = useApp();

  if (loading) return <LoadingScreen />;

  return (
    <>
    <SiteUpdate />
    <Routes>
      <Route path="/" element={!user ? <LoginScreen /> : <Navigate to="/projects" replace />} />
      <Route path="/verify" element={!user ? <VerifyScreen /> : <Navigate to="/projects" replace />} />
      <Route path="/projects" element={user ? <ProjectList /> : <Navigate to="/" replace />} />
      <Route path="/workspace/:projectId" element={user ? <ProjectWorkspace /> : <Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to={user ? '/projects' : '/'} replace />} />
    </Routes>
    </>
  );
}

export default App;