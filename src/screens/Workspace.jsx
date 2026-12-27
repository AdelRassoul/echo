import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getTree, getNode, createNode, deleteNode, renameNode, attachFileToNode, siblingNames, saveNodeContent, uploadNodeFile, fetchNodeFile } from '../api/nodes';
import { createSnapshot } from '../api/snapshots';
import { getOpenTabs, openTab, closeTab, setActiveTab } from '../api/tabs';
import { listProjects } from '../api/projects';
import { splitParagraphs } from '../utils';
import { useApp } from '../context/AppContext';
import { loadFontPrefs } from '../fonts';
import DeskBar from '../components/DeskBar';
import FileTree from '../components/FileTree';
import Editor from '../components/Editor';
import TabsBar from '../components/TabsBar2';
import SnapshotsSidebar from '../components/SnapshotsSidebar';
import NewFileDialog from '../components/NewFileDialog';
import AssistantPanel from '../components/AssistantPanel';
import ProjectAnalysis from '../components/ProjectAnalysis';
import EchoDialog from '../components/EchoDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import HelperGate from '../components/HelperGate';
import '../styles/workspace.css';

const PANES_KEY = 'echo_panes';

const readPanes = () => {
  try {
    const s = JSON.parse(localStorage.getItem(PANES_KEY) || '{}');
    const narrow = typeof window !== 'undefined' && window.innerWidth < 1000;
    return { tree: narrow ? s.tree === true : s.tree !== false, snap: narrow ? s.snap === true : s.snap !== false };
  } catch {
    return { tree: true, snap: true };
  }
};

const ChevLeft = () => (
  <svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M7.5 2.5 L4 6 L7.5 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ChevRight = () => (
  <svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M4.5 2.5 L8 6 L4.5 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function Workspace() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useApp();

  const [projectName, setProjectName] = useState('');
  const [tree, setTree] = useState([]);
  const [collapsed, setCollapsed] = useState({});
  const [tabIds, setTabIds] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [node, setNode] = useState(null);
  const [content, setContent] = useState('');
  const [selection, setSelection] = useState({ text: '', paragraphIndex: null });
  const [saveStatus, setSaveStatus] = useState('idle');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [panes, setPanes] = useState(readPanes);
  const [dialogParent, setDialogParent] = useState(undefined);
  const [dialogNames, setDialogNames] = useState([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [echoSnippet, setEchoSnippet] = useState(null);
  const [snapshotKey, setSnapshotKey] = useState(0);
  const [confirmReq, setConfirmReq] = useState(null);

  const cache = useRef(new Map());
  const previewUrls = useRef({});
  const saveTimer = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = activeId;

  /* Blob URLs are owned here and released on unmount. */
  useEffect(() => () => {
    Object.values(previewUrls.current).forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
    previewUrls.current = {};
  }, []);

  const setPane = (key, value) => {
    setPanes(prev => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem(PANES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [nodes, tabs, projects] = await Promise.all([
          getTree(projectId), getOpenTabs(projectId), listProjects(user?.id)
        ]);
        if (!alive) return;
        setTree(nodes);
        setProjectName(projects.find(p => String(p.id) === String(projectId))?.name || '');
        const col = {};
        nodes.forEach(n => { if (n.type === 'folder') col[n.id] = n.isExpanded === false; });
        setCollapsed(col);
        setTabIds(tabs.map(t => t.nodeId));
        const active = tabs.find(t => t.isActive) || tabs[0];
        if (active) await loadNode(active.nodeId, nodes);
        if (user?.id) await loadFontPrefs(user.id);
      } catch { if (alive) setError('تعذّر تحميل مساحة العمل'); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [projectId]);

  const loadNode = async (id, nodesOverride) => {
    const list = nodesOverride || tree;
    const n = list.find(x => x.id === id) || await getNode(projectId, id);
    setNode(n || null);
    setActiveId(id);
    if (cache.current.has(id)) {
      setContent(cache.current.get(id));
    } else {
      const full = n?.content !== undefined ? n : await getNode(projectId, id);
      const text = full?.content || '';
      cache.current.set(id, text);
      setContent(text);
    }
    setSelection({ text: '', paragraphIndex: null });

    /* Stored pdf/png: fetch the bytes over loopback and view them as a blob. */
    if ((n?.type === 'pdf' || n?.type === 'png') && n?.hasFile && !previewUrls.current[id]) {
      try {
        previewUrls.current[id] = await fetchNodeFile(id);
        if (activeRef.current === id) setNode(prev => (prev ? { ...prev } : prev));
      } catch { /* the viewer keeps its hint */ }
    }
  };

  const openNode = async (n) => {
    if (!tabIds.includes(n.id)) {
      setTabIds(prev => (prev.includes(n.id) ? prev : [...prev, n.id]));
      openTab(projectId, n.id).catch(() => {});
    } else {
      setActiveTab(projectId, n.id).catch(() => {});
    }
    await loadNode(n.id);
  };

  const closeTabHere = async (nodeId) => {
    const tabs = await getOpenTabs(projectId);
    const tab = tabs.find(t => t.nodeId === nodeId);
    if (tab) closeTab(projectId, tab.id).catch(() => {});
    setTabIds(prev => {
      const next = prev.filter(id => id !== nodeId);
      if (activeRef.current === nodeId) {
        const fallback = next[Math.max(0, prev.indexOf(nodeId) - 1)] || null;
        if (fallback) loadNode(fallback);
        else { setActiveId(null); setNode(null); setContent(''); }
      }
      return next;
    });
  };

  const toggleFolder = (id) => setCollapsed(prev => ({ ...prev, [id]: !prev[id] }));

  const flushSave = async (value) => {
    if (!activeRef.current) return;
    const id = activeRef.current;
    try {
      await saveNodeContent(projectId, id, value);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('idle');
      if (err?.code === 'stale_write' && typeof err?.freshContent === 'string') {
        cache.current.set(id, err.freshContent);
        if (activeRef.current === id) setContent(err.freshContent);
        setBanner(err.message);
      } else {
        setError(err?.message || 'تعذّر الحفظ');
      }
    }
  };

  const handleChange = (value) => {
    setContent(value);
    if (activeRef.current) cache.current.set(activeRef.current, value);
    setSaveStatus('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => flushSave(value), 800);
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (saveTimer.current) clearTimeout(saveTimer.current);
        flushSave(content);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [content]);

  const openDialog = async (parentId) => {
    setDialogNames(await siblingNames(projectId, parentId));
    setDialogParent(parentId ?? null);
  };

  const handleCreate = async ({ type, name, url }) => {
    const parentId = dialogParent ?? null;
    setDialogParent(undefined);

    const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setTree(prev => [...prev, { id: tempId, parentId, name, type, content: '', pending: true }]);
    if (parentId) setCollapsed(prev => ({ ...prev, [parentId]: false }));

    try {
      const created = type === 'link'
        ? await attachFileToNode(projectId, parentId, { name, type: 'link', url })
        : await createNode(projectId, parentId, name, type);
      setTree(prev => prev.map(n => (n.id === tempId ? { ...created, content: created.content ?? '' } : n)));
      cache.current.set(created.id, created.content ?? '');
      if (type !== 'folder') await openNode(created);
    } catch (err) {
      setTree(prev => prev.filter(n => n.id !== tempId));
      setError(err?.message || 'تعذّر الإنشاء');
    }
  };

  const subtreeIds = (id) => {
    const out = [id];
    const walk = (pid) => tree.filter(n => n.parentId === pid).forEach(n => { out.push(n.id); walk(n.id); });
    walk(id);
    return out;
  };

  const handleDelete = (n) => {
    setConfirmReq({
      title: 'حذف',
      body: `سيُحذف «${n.name}»${n.type === 'folder' ? ' وكل ما داخله' : ''}. لا يمكن التراجع.`,
      confirmLabel: 'حذف',
      onConfirm: async () => {
        const ids = subtreeIds(n.id);
        setTree(prev => prev.filter(x => !ids.includes(x.id)));
        setTabIds(prev => prev.filter(id => !ids.includes(id)));
        ids.forEach(id => {
          const u = previewUrls.current[id];
          if (u) { try { URL.revokeObjectURL(u); } catch { /* ignore */ } delete previewUrls.current[id]; }
        });
        if (ids.includes(activeRef.current)) { setActiveId(null); setNode(null); setContent(''); }
        try { await deleteNode(projectId, n.id); }
        catch { setTree(await getTree(projectId)); setError('تعذّر الحذف'); }
      }
    });
  };

  const handleRename = async (n, name) => {
    setTree(prev => prev.map(x => (x.id === n.id ? { ...x, name } : x)));
    if (n.id === activeRef.current) setNode(prev => (prev ? { ...prev, name } : prev));
    try { await renameNode(projectId, n.id, name); }
    catch { setTree(await getTree(projectId)); }
  };

  const handleDropFiles = async (parentId, files) => {
    for (const f of files) {
      const ext = f.name.split('.').pop().toLowerCase();
      if (!['pdf', 'png'].includes(ext)) { setError('داخل المجلدات يُقبل PDF أو PNG فقط'); continue; }
      try {
        const created = await attachFileToNode(projectId, parentId, {
          name: f.name.replace(/\.[^.]+$/, ''), type: ext,
          size: `${(f.size / 1024 / 1024).toFixed(1)} MB`
        });
        setTree(prev => [...prev, created]);
        setCollapsed(prev => ({ ...prev, [parentId]: false }));

        try {
          await uploadNodeFile(created.id, f);
          previewUrls.current[created.id] = await fetchNodeFile(created.id);
          setTree(prev => prev.map(n => (n.id === created.id ? { ...n, hasFile: true } : n)));
          if (activeRef.current === created.id) setNode(prev => (prev ? { ...prev, hasFile: true } : prev));
        } catch (err) {
          setError(err?.message || 'تعذّر رفع الملف');
        }
      } catch (err) { setError(err?.message || 'تعذّر إضافة الملف'); }
    }
  };

  /* Snapshot first, then splice, then save. Nothing is applied without a
     rollback point on the helper. */
  const handleAccepted = async (acceptedText, meta = {}) => {
    const id = activeRef.current;
    if (!id) return;

    try {
      await createSnapshot(id, 'قبل الإضافة', true, 'auto_before_ai', content);
    } catch (err) {
      setError(err?.message || 'تعذّر إنشاء اللقطة');
      return;
    }

    const paragraphs = splitParagraphs(content);
    const at = meta.paragraphIndex === null || meta.paragraphIndex === undefined
      ? paragraphs.length
      : meta.paragraphIndex + 1;
    paragraphs.splice(at, 0, acceptedText);
    const next = paragraphs.filter(p => p !== '').join('\n\n');

    setContent(next);
    cache.current.set(id, next);
    setBanner('تمت الإضافة بعد إنشاء لقطة «قبل الإضافة» تلقائيًا');
    setSnapshotKey(k => k + 1);
    await flushSave(next);
  };

  const handleRestored = (name) => {
    const id = activeRef.current;
    if (id) cache.current.delete(id);
    loadNode(id);
    setBanner(`تم الاسترجاع إلى «${name}»`);
    setSnapshotKey(k => k + 1);
  };

  const tabs = tabIds.map(id => tree.find(n => n.id === id)).filter(Boolean);

  if (loading) {
    return (
      <div className="ws-page">
        <DeskBar />
        <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}><span className="loading-spinner" /></div>
      </div>
    );
  }

  return (
    <div className="ws-page">
      <DeskBar
        saveStatus={saveStatus}
        onAssistant={() => setAssistantOpen(true)}
        onSettingsChanged={() => user?.id && loadFontPrefs(user.id)}
        startExtra={
          <>
            <button type="button" className="bar-link" onClick={() => navigate('/projects')}>المشاريع</button>
            {projectName && <span className="bar-project">{projectName}</span>}
          </>
        }
      />

      <HelperGate>
        <div className="ws-body">
          <aside className={`side side-start${panes.tree ? '' : ' closed'}`} aria-label="ملفات المشروع">
            {panes.tree ? (
              <div className="side-inner">
                <div className="side-head">
                  <span className="side-title">الملفات</span>
                  <span className="side-actions">
                    <button type="button" className="side-link" onClick={() => openDialog(null)}>+ جديد</button>
                    <button type="button" className="side-collapse" onClick={() => setPane('tree', false)} aria-label="طي عمود الملفات" title="طي">
                      <ChevRight />
                    </button>
                  </span>
                </div>

                <FileTree
                  tree={tree}
                  selectedId={activeId}
                  collapsed={collapsed}
                  onToggle={toggleFolder}
                  onOpenNode={openNode}
                  onCreateRequest={openDialog}
                  onDeleteNode={handleDelete}
                  onRenameNode={handleRename}
                  onDropFiles={handleDropFiles}
                />

                <div className="side-foot">
                  <button type="button" className="side-link" style={{ color: 'var(--ink-soft)', textAlign: 'start' }} onClick={() => setShowAnalysis(v => !v)}>
                    {showAnalysis ? 'إخفاء تحليل المشروع' : 'تحليل المشروع'}
                  </button>
                  {showAnalysis && <ProjectAnalysis projectId={projectId} />}
                </div>
              </div>
            ) : (
              <div className="side-rail">
                <button type="button" className="rail-btn" onClick={() => setPane('tree', true)} aria-label="فتح عمود الملفات" title="الملفات">
                  <ChevLeft />
                </button>
                <span className="rail-label">الملفات</span>
              </div>
            )}
          </aside>

          <main className="center">
            {banner && (
              <div className="page-banner sheet-banner" role="status">
                <span>{banner}</span>
                <button type="button" onClick={() => setBanner('')} aria-label="إغلاق">×</button>
              </div>
            )}
            {error && (
              <div className="warning sheet-banner" role="alert">
                {error}
                <button type="button" onClick={() => setError('')} style={{ marginInlineStart: 'auto', color: 'inherit' }}>×</button>
              </div>
            )}

            <TabsBar
              tabs={tabs}
              activeId={activeId}
              onSelect={(id) => { const n = tree.find(x => x.id === id); if (n) openNode(n); }}
              onClose={closeTabHere}
            />

            <Editor
              node={node}
              content={content}
              onChange={handleChange}
              onSelectionChange={setSelection}
              onEchoClick={setEchoSnippet}
              previewUrl={node ? previewUrls.current[node.id] : null}
              onOpenFiles={() => setPane('tree', true)}
            />

            <div className="sheet-foot">صدى · يُحفظ نصك تلقائيًا على هذا الجهاز</div>
          </main>

          <aside className={`side side-end${panes.snap ? '' : ' closed'}`} aria-label="لقطات الملف">
            {panes.snap ? (
              <div className="side-inner">
                <SnapshotsSidebar
                  nodeId={activeId}
                  currentContent={content}
                  refreshKey={snapshotKey}
                  onRestored={handleRestored}
                  onCollapse={() => setPane('snap', false)}
                />
              </div>
            ) : (
              <div className="side-rail">
                <button type="button" className="rail-btn" onClick={() => setPane('snap', true)} aria-label="فتح عمود اللقطات" title="اللقطات">
                  <ChevRight />
                </button>
                <span className="rail-label">اللقطات</span>
              </div>
            )}
          </aside>
        </div>
      </HelperGate>

      {dialogParent !== undefined && (
        <NewFileDialog
          existingNames={dialogNames}
          onCreate={handleCreate}
          onClose={() => setDialogParent(undefined)}
        />
      )}

      {assistantOpen && (
        <AssistantPanel
          nodeId={activeId}
          currentText={selection.text || content}
          paragraphIndex={selection.paragraphIndex}
          onAccepted={handleAccepted}
          onClose={() => setAssistantOpen(false)}
        />
      )}

      {echoSnippet && <EchoDialog snippet={echoSnippet} onClose={() => setEchoSnippet(null)} />}

      <ConfirmDialog
        open={!!confirmReq}
        title={confirmReq?.title}
        body={confirmReq?.body}
        confirmLabel={confirmReq?.confirmLabel}
        danger={confirmReq?.danger !== false}
        onConfirm={() => { const r = confirmReq; setConfirmReq(null); r?.onConfirm?.(); }}
        onCancel={() => setConfirmReq(null)}
      />
    </div>
  );
}