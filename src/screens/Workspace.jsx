import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { getTree, getNode, createNode, deleteNode, renameNode, attachFileToNode, siblingNames, saveNodeContent, rememberBase, uploadNodeFile, fetchNodeFile } from '../api/nodes';
import { createSnapshot } from '../api/snapshots';
import { getOpenTabs, openTab, closeTab, setActiveTab } from '../api/tabs';
import { listProjects } from '../api/projects';
import { splitParagraphs } from '../utils';
import { useApp } from '../context/AppContext';
import { loadFontPrefs } from '../fonts';
import DeskBar from '../components/DeskBar';
import FileTree from '../components/FileTree';
import Editor, { NO_LABELS } from '../components/Editor';
import TabsBar from '../components/TabsBar';
import SnapshotsSidebar from '../components/SnapshotsSidebar';
import NewFileDialog from '../components/NewFileDialog';
import { follow, insertText } from '../insert';
import AssistantPanel, { KindLine } from '../components/AssistantPanel';
import ProjectAnalysis from '../components/ProjectAnalysis';
import Guide from '../components/Guide';
import EchoDialog from '../components/EchoDialog';
import LibraryReader from '../components/LibraryReader';
import { findReferences, listBooks } from '../api/library';
import ConfirmDialog from '../components/ConfirmDialog';
import HelperGate, { useHelper } from '../components/HelperGate';
import '../styles/workspace.css';

const PANES_KEY = 'echo_panes';

const readPanes = () => {
  try {
    const s = JSON.parse(localStorage.getItem(PANES_KEY) || '{}');
    const narrow = typeof window !== 'undefined' && window.innerWidth < 1000;
    return { tree: narrow ? s.tree === true : s.tree !== false, snap: narrow ? s.snap === true : s.snap !== false, tab: ['snapshots', 'browse'].includes(s.tab) ? s.tab : 'assistant' };
  } catch {
    return { tree: true, snap: true, tab: 'assistant' };
  }
};

const narrow = () => window.matchMedia('(max-width: 700px)').matches;   // see phone.css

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
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useApp();

  const [projectName, setProjectName] = useState('');
  const [tree, setTree] = useState([]);
  const [collapsed, setCollapsed] = useState({});
  const [tabIds, setTabIds] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [node, setNode] = useState(null);
  const [selection, setSelection] = useState(null);            // where the cursor or selection is: { start, end }
  const [labelsKey, setLabelsKey] = useState(0);
  const [settingsKey, setSettingsKey] = useState(0);
  const [labels, setLabels] = useState(NO_LABELS);
  const [preview, setPreview] = useState(null);                // what a hovered button would change
  const [added, setAdded] = useState(null);                    // what was just put in
  const [undo, setUndo] = useState(null);                      // { id, before, after }
  const [saveStatus, setSaveStatus] = useState('idle');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [panes, setPanes] = useState(readPanes);
  const [dialogParent, setDialogParent] = useState(undefined);
  const [dialogNames, setDialogNames] = useState([]);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [jump, setJump] = useState(null);   // { nodeId, paragraph } from a library search
  const [echoSnippet, setEchoSnippet] = useState(null);
  const [reading, setReading] = useState(null);   // { book, at }: a book opened beside the writing
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [, setTextVersion] = useState(0);
  const [snapshotKey, setSnapshotKey] = useState(0);
  const [confirmReq, setConfirmReq] = useState(null);

  /* The assistant is one component drawn in two places: a bar on the text, and the side. */
  const [barHost, setBarHost] = useState(null);
  const [sideHost, setSideHost] = useState(null);
  const barRef = useRef(null);

  const cache = useRef(new Map());
  const previewUrls = useRef({});
  const activeRef = useRef(null);
  activeRef.current = activeId;
  const loadSeq = useRef(0);
  const { status: helperStatus } = useHelper();
  const [ready, setReady] = useState(helperStatus === 'ok');   // the helper has answered once
  useEffect(() => { if (helperStatus === 'ok') setReady(true); }, [helperStatus]);

  /* The editor always shows the text cached under the open file's own id, so
     one file's text can never appear, or be saved, under another file. */
  const content = activeId === null ? '' : (cache.current.get(activeId) ?? '');
  const setText = (id, text) => {
    cache.current.set(id, text);
    setTextVersion(v => v + 1);
  };

  /* ---- autosave: everything is keyed by file id ---- */
  const pending = useRef(new Map());   // id -> text not saved yet
  const timers = useRef(new Map());    // id -> debounce timer
  const saving = useRef(new Map());    // id -> promise of the running save

  /* Blob URLs are owned here and released on unmount. */
  useEffect(() => () => {
    Object.values(previewUrls.current).forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
    previewUrls.current = {};
  }, []);

  /* Leaving the project saves at once; closing the browser tab warns first. */
  useEffect(() => {
    const warn = (e) => {
      if (pending.current.size === 0 && saving.current.size === 0) return;
      saveAll();
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); saveAll(); };
  }, []);

  /* The helper is back: save what was typed meanwhile, reload if needed. */
  useEffect(() => {
    if (helperStatus !== 'ok') return;
    saveAll();
    if (loadFailed) setReloadKey(k => k + 1);
  }, [helperStatus]);

  const setPane = (key, value) => {
    setPanes(prev => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem(PANES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const showSide = (tab) => { setPane('snap', true); setPane('tab', tab); if (narrow()) setPane('tree', false); };

  /* To a passage: here, in another project, or in a book of the library. */
  const goTo = async (r) => {
    setEchoSnippet(null);
    try {
      if (!r.own) {
        const book = (await listBooks(user?.id)).find(b => b.id === r.book_id);
        if (book) setReading({ book, at: r.position });
        return;
      }
      const here = tree.find(n => n.id === r.node_id);
      if (here) { await openNode(here); setJump({ nodeId: here.id, paragraph: r.text }); return; }
      const project = r.project_id ?? (await findReferences(user?.id, r.text, { scope: 'writing', limit: 50 })).find(x => x.node_id === r.node_id)?.project_id;
      if (!project) { setError('لم نجد مكان هذه الفقرة. ربما حُذف ملفها.'); return; }
      if (await saveAll().then(done => done.every(Boolean))) navigate(`/workspace/${project}`, { state: { nodeId: r.node_id, paragraph: r.text } });
    } catch (err) { setError(err?.message || 'تعذّر فتح المقطع'); }
  };

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    (async () => {
      setLoading(true);
      setLoadFailed(false);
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
        const openTabs = tabs.filter(t => nodes.some(n => n.id === t.nodeId));
        setTabIds(openTabs.map(t => t.nodeId));
        const active = openTabs.find(t => t.isActive) || openTabs[0];
        const wanted = nodes.find(n => n.id === location.state?.nodeId);
        if (wanted) {
          if (!openTabs.some(t => t.nodeId === wanted.id)) setTabIds(prev => [...prev, wanted.id]);
          openTab(projectId, wanted.id).catch(() => {});
          await loadNode(wanted);
          if (!alive) return;
          setJump(location.state);
          navigate('.', { replace: true, state: null });   // a refresh opens the file normally
        } else if (active) await loadNode(nodes.find(n => n.id === active.nodeId));
        if (user?.id) await loadFontPrefs(user.id);
      } catch { if (alive) { setLoadFailed(true); setError('تعذّر تحميل مساحة العمل'); } }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [projectId, reloadKey, ready]);

  /* The file, its id and its text switch together, once the text is here. If
     another file is opened meanwhile, the late answer is dropped. */
  const loadNode = async (n, { fresh = false } = {}) => {
    const seq = ++loadSeq.current;
    const id = n.id;
    if (activeRef.current !== null && activeRef.current !== id) saveNow(activeRef.current);

    let shown = n;
    if (fresh || !cache.current.has(id) || (n.type === 'link' && !n.url)) {
      const full = await getNode(projectId, id);
      if (fresh || !cache.current.has(id)) cache.current.set(id, full.content || '');
      if (seq !== loadSeq.current) return;
      shown = { ...n, url: full.url ?? n.url };
    }
    setNode(shown);
    setActiveId(id);
    setTextVersion(v => v + 1);
    setSaveStatus(pending.current.has(id) || saving.current.has(id) ? 'saving' : 'idle');
    setSelection(null); setLabels(NO_LABELS); setPreview(null); setAdded(null);

    /* Stored pdf/png: fetch the bytes over loopback and view them as a blob. */
    if ((n?.type === 'pdf' || n?.type === 'png') && n?.hasFile && !previewUrls.current[id]) {
      try {
        previewUrls.current[id] = await fetchNodeFile(id);
        if (activeRef.current === id) setNode(prev => (prev ? { ...prev } : prev));
      } catch { /* the viewer keeps its hint */ }
    }
  };

  const openNode = async (n) => {
    setShowAnalysis(false);
    if (narrow()) { setPane('tree', false); setPane('snap', false); }
    if (!tabIds.includes(n.id)) {
      setTabIds(prev => (prev.includes(n.id) ? prev : [...prev, n.id]));
      openTab(projectId, n.id).catch(() => {});
    } else {
      setActiveTab(projectId, n.id).catch(() => {});
    }
    try { await loadNode(n); }
    catch (err) { setError(err?.message || 'تعذّر فتح الملف'); }
  };

  const closeTabHere = async (nodeId) => {
    saveNow(nodeId);
    const tabs = await getOpenTabs(projectId);
    const tab = tabs.find(t => t.nodeId === nodeId);
    if (tab) closeTab(projectId, tab.id).catch(() => {});

    const next = tabIds.filter(id => id !== nodeId);
    setTabIds(next);
    if (activeRef.current !== nodeId) return;
    const fallback = tree.find(n => n.id === next[Math.max(0, tabIds.indexOf(nodeId) - 1)]);
    if (fallback) openNodeText(fallback);
    else { loadSeq.current++; setActiveId(null); setNode(null); }
  };

  const openNodeText = (n) => loadNode(n).catch(err => setError(err?.message || 'تعذّر فتح الملف'));

  const toggleFolder = (id) => setCollapsed(prev => ({ ...prev, [id]: !prev[id] }));

  const clearTimer = (id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  };

  /* Another tab saved this file first. This tab's text goes into a snapshot,
     and only then is the newer text loaded, so neither version is lost. */
  const resolveConflict = async (id, text, err) => {
    let mine = text;
    do {
      mine = pending.current.get(id) ?? mine;
      pending.current.delete(id);
      try {
        await createSnapshot(id, 'نسختك قبل التعارض', false, 'manual', mine);
      } catch (e) {
        if (!pending.current.has(id)) pending.current.set(id, mine);
        throw e;
      }
    } while (pending.current.has(id));
    clearTimer(id);
    rememberBase(id, err.freshRevision);
    setText(id, err.freshContent);
    setBanner(err.message);
    setSnapshotKey(k => k + 1);
  };

  /* Saves one file's waiting text now. One save per file runs at a time, and
     anything typed meanwhile goes out right after it. Resolves to true when
     nothing is left unsaved. */
  const saveNow = (id) => {
    clearTimer(id);
    if (saving.current.has(id)) return saving.current.get(id);
    if (!pending.current.has(id)) return Promise.resolve(true);

    const run = (async () => {
      while (pending.current.has(id)) {
        const text = pending.current.get(id);
        pending.current.delete(id);
        try {
          await saveNodeContent(projectId, id, text);
        } catch (err) {
          try {
            if (err?.code !== 'stale_write' || typeof err.freshContent !== 'string') {
              if (!pending.current.has(id)) pending.current.set(id, text);
              throw err;
            }
            await resolveConflict(id, text, err);
          } catch (e) {
            if (activeRef.current === id) setSaveStatus('idle');
            setError(e?.message || 'تعذّر الحفظ');
            return false;
          }
        }
      }
      if (activeRef.current === id) setSaveStatus('saved');
      return true;
    })().finally(() => saving.current.delete(id));

    saving.current.set(id, run);
    return run;
  };

  const saveAll = () => Promise.all([...pending.current.keys()].map(id => saveNow(id)));

  const queueSave = (id, text) => {
    setText(id, text);
    pending.current.set(id, text);
    setSaveStatus('saving');
    clearTimer(id);
    timers.current.set(id, setTimeout(() => saveNow(id), 800));
  };

  const handleChange = (value) => {
    if (activeId === null) return;
    setSelection(s => follow(s, cache.current.get(activeId) ?? '', value));
    setAdded(null);
    queueSave(activeId, value);
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeRef.current !== null) saveNow(activeRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
        ids.forEach(id => { clearTimer(id); pending.current.delete(id); });
        setTree(prev => prev.filter(x => !ids.includes(x.id)));
        setTabIds(prev => prev.filter(id => !ids.includes(id)));
        ids.forEach(id => {
          const u = previewUrls.current[id];
          if (u) { try { URL.revokeObjectURL(u); } catch { /* ignore */ } delete previewUrls.current[id]; }
        });
        if (ids.includes(activeRef.current)) { loadSeq.current++; setActiveId(null); setNode(null); }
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
  const handleApply = async (text, how, place) => {
    const id = activeRef.current;
    if (!id || !place) return;
    const before = cache.current.get(id) ?? '';
    const next = insertText(before, place, text, how);

    try {
      await createSnapshot(id, 'قبل الإضافة', true, 'auto_before_ai', before);
    } catch (err) {
      setError(err?.message || 'تعذّر إنشاء اللقطة');
      return;
    }
    if (id !== activeRef.current || cache.current.get(id) !== before) { setError('تغيّر النص قبل الإضافة، فلم نضف شيئًا. أعد المحاولة.'); return; }

    if (narrow()) setPane('snap', false);   // back to the text, to see it
    queueSave(id, next.text);
    setSelection({ start: next.end, end: next.end });
    setAdded({ start: next.start, end: next.end });
    setUndo({ id, before, after: next.text });
    setSnapshotKey(k => k + 1);
    await saveNow(id);
  };

  /* Only while nothing else was written since; after that, the snapshot is the way back. */
  const canUndo = undo && undo.id === activeId && content === undo.after;
  const handleUndo = () => {
    setAdded(null);
    setSelection(null);
    queueSave(undo.id, undo.before);
    setUndo(null);
  };

  const handleRestored = async (name) => {
    if (!node) return;
    await loadNode(node, { fresh: true });
    setBanner(`تم الاسترجاع إلى «${name}»`);
    setSnapshotKey(k => k + 1);
  };

  const isText = !!node && (node.type === 'txt' || node.type === 'md');
  const tabs = tabIds.map(id => tree.find(n => n.id === id)).filter(Boolean);

  if (loading) {
    return (
      <div className="ws-page">
        <DeskBar />
        <HelperGate>
          <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}><span className="loading-spinner" /></div>
        </HelperGate>
      </div>
    );
  }

  return (
    <div className="ws-page">
      <DeskBar
        saveStatus={saveStatus}
        onAssistant={() => showSide('assistant')}
        onSettingsChanged={() => { setSettingsKey(k => k + 1); if (user?.id) loadFontPrefs(user.id); }}
        startExtra={
          <>
            <button type="button" className="bar-link" onClick={() => navigate('/projects')}>المشاريع</button>
            {projectName && <span className="bar-project">{projectName}</span>}
          </>
        }
      />

      <HelperGate writing={!!node && (node.type === 'txt' || node.type === 'md')}>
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
                  <button type="button" className="side-link" style={{ color: 'var(--ink-soft)', textAlign: 'start' }} onClick={async () => { if (!showAnalysis) await saveAll(); setShowAnalysis(v => !v); }}>
                    {showAnalysis ? 'إخفاء تحليل المشروع' : 'تحليل المشروع'}
                  </button>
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

          <Guide key={isText ? 'editor' : 'workspace'} id={isText ? 'editor' : 'workspace'} username={user.id} />
          <main className="center">
            {banner && (
              <div className="page-banner sheet-banner" role="status">
                <span>{banner}</span>
                <button type="button" onClick={() => setBanner('')} aria-label="إغلاق">×</button>
              </div>
            )}
            {canUndo && (
              <div className="page-banner sheet-banner" role="status">
                <span>أُضيف النص حيث تراه مظللًا، وحُفظت لقطة قبله.</span>
                <button type="button" className="undo" onClick={handleUndo}>تراجع</button>
                <button type="button" onClick={() => { setUndo(null); setAdded(null); }} aria-label="إغلاق">×</button>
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

            {showAnalysis ? <ProjectAnalysis projectId={projectId} onClose={() => setShowAnalysis(false)} /> : <Editor
              projectId={projectId}
              node={node}
              content={content}
              onChange={handleChange}
              onSelectionChange={setSelection}
              labels={labels}
              labelsKey={labelsKey}
              onLabels={setLabels}
              place={selection}
              onBar={setBarHost}
              barRef={barRef}
              preview={preview}
              added={added}
              onEchoClick={setEchoSnippet}
              jump={jump?.nodeId === activeId ? jump : null}
              previewUrl={node ? previewUrls.current[node.id] : null}
              onOpenFiles={() => setPane('tree', true)}
            />}

            <div className="sheet-foot"><span>صدى · يُحفظ نصك تلقائيًا على هذا الجهاز</span>{!showAnalysis && isText && <KindLine labels={labels} content={content} place={selection} onOpen={() => showSide('browse')} />}</div>
          </main>

          <aside className={`side side-end${panes.snap ? '' : ' closed'}`} aria-label="المساعد واللقطات">
            {panes.snap ? (
              <div className="side-inner">
                <div className="side-head">
                  <div className="seg side-tabs" role="tablist">
                    {[['assistant', 'المساعد'], ['browse', 'تصفّح'], ['snapshots', 'اللقطات']].map(([id, label]) => (
                      <button type="button" key={id} role="tab" aria-selected={panes.tab === id} className={panes.tab === id ? 'on' : ''} onClick={() => setPane('tab', id)}>{label}</button>
                    ))}
                  </div>
                  <button type="button" className="side-collapse" onClick={() => setPane('snap', false)} aria-label="طي العمود" title="طي"><ChevLeft /></button>
                </div>
                {panes.tab !== 'snapshots' ? <div ref={setSideHost} /> : <SnapshotsSidebar
                  nodeId={activeId}
                  currentContent={content}
                  refreshKey={snapshotKey}
                  onBeforeRead={() => (activeId === null ? Promise.resolve(true) : saveNow(activeId))}
                  onRestored={handleRestored}
                />}
              </div>
            ) : (
              <div className="side-rail">
                <button type="button" className="rail-btn" onClick={() => setPane('snap', true)} aria-label="فتح عمود المساعد واللقطات" title="المساعد واللقطات">
                  <ChevRight />
                </button>
                <span className="rail-label">المساعد واللقطات</span>
              </div>
            )}
          </aside>
        </div>
      </HelperGate>

      <AssistantPanel
        projectId={projectId}
        nodeId={activeId}
        isText={isText}
        content={content}
        place={selection}
        labels={labels}
        onApply={handleApply}
        onPreview={setPreview}
        onBeforeAnalysis={saveAll}
        settingsKey={settingsKey}
        onClassifierReady={() => setLabelsKey(k => k + 1)}
        side={sideHost}
        bar={barHost}
        barRef={barRef}
        tab={panes.tab}
        onAsked={showSide}
        onOpen={goTo}
        isMd={node?.type === 'md'}
      />

      {/* On a phone the columns are whole screens, opened from here. */}
      <nav className="ws-phonebar" aria-label="أقسام المشروع">
        <button type="button" className={panes.tree ? 'on' : ''} onClick={() => { setPane('snap', false); setPane('tree', !panes.tree); }}>الملفات</button>
        <button type="button" disabled={!isText} onClick={() => { setPane('snap', false); setPane('tree', false); setTimeout(() => barRef.current?.open(), 60); }}>ساعدني</button>
        {[['assistant', 'المساعد'], ['browse', 'تصفّح'], ['snapshots', 'اللقطات']].map(([id, label]) => (
          <button type="button" key={id} className={panes.snap && !panes.tree && panes.tab === id ? 'on' : ''} onClick={() => { setPane('tree', false); if (panes.snap && panes.tab === id) setPane('snap', false); else showSide(id); }}>{label}</button>
        ))}
      </nav>

      {dialogParent !== undefined && (
        <NewFileDialog
          existingNames={dialogNames}
          onCreate={handleCreate}
          onClose={() => setDialogParent(undefined)}
        />
      )}

      {echoSnippet && <EchoDialog snippet={echoSnippet} onClose={() => setEchoSnippet(null)} onGo={goTo} />}
      {reading && <LibraryReader key={`${reading.book.id}-${reading.at}`} book={reading.book} at={reading.at} onClose={() => setReading(null)} onChanged={() => {}} />}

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