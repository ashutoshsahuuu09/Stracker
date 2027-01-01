import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, Clock3, Code2, ExternalLink, FolderOpen, GraduationCap, Grid2X2, Layers3, LayoutDashboard, Leaf, List, LoaderCircle, LogOut, Menu, Moon, Network, Plus, Search, Scissors, Settings2, ShieldCheck, Sparkles, Sun, Table2, Trash2, Trophy, Undo2, X, Youtube } from 'lucide-react'
import { api, courseProgress, duration, markLessonComplete, moveVideo, normalizeCourse, timestamp } from './lib'
import { demoCourses, loadDemo, saveDemo } from './demo'
import { StudyGoalFields } from './StudyGoalFields'
import { LessonQuiz } from './LessonQuiz'
import { SplitLesson } from './SplitLesson'
import { segmentLabel, splitLesson, videoUrl } from './segments'
import { CourseProgressSummary, LessonCompletion } from './LessonCompletion'
import { Dashboard, LearningPath, Rewards, StudySheet } from './WorkspacePages'
import { emptyGoalDraft, goalFromDraft, goalToDraft } from './schedule'
import type { Course, GeneratedQuiz, ImportResult, ImportWarning, Page, StudyGoal, User, Video } from './types'

const workspacePages = [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }, { id: 'path', label: 'Learning path', icon: Network }, { id: 'sheet', label: 'Study sheet', icon: Table2 }, { id: 'rewards', label: 'Rewards', icon: Trophy }] as const
const pageTitles: Record<Page, string> = { courses: 'My courses', import: 'Import course', editor: 'Organize course', settings: 'Settings', dashboard: 'Dashboard', path: 'Learning path', sheet: 'Study sheet', rewards: 'Rewards' }

function Brand() { return <div className="brand"><span className="brand-icon"><GraduationCap size={25} strokeWidth={1.8} /></span><span>Study<span className="brand-light">Track</span><span className="brand-dot">.</span></span></div> }

function CourseArt({ palette, small = false }: { palette: Course['palette']; small?: boolean }) {
  return <div className={`course-art ${palette} ${small ? 'small' : ''}`} aria-hidden="true">
    <div className="art-grid" />
    {palette === 'mint' ? <div className="code-window"><div className="window-dots"><i/><i/><i/><span>hello-world.tsx</span></div><div className="code-content"><span className="code-purple">const</span> curiosity = <span className="code-yellow">true</span>;<br/><span className="code-purple">function</span> <span className="code-blue">Learn</span>() {'{'}<br/>&nbsp; <span className="code-purple">return</span> (<br/>&nbsp; &nbsp; <span className="code-green">&lt;SomethingGreat /&gt;</span><br/>&nbsp; );<br/>{'}'}</div><span className="floating-code"><Code2 size={22}/></span></div> : palette === 'lavender' ? <div className="design-art"><div className="design-panel"><div className="design-heading"/><div className="design-line"/><div className="design-blocks"><i/><i/></div><div className="design-button"/></div><div className="design-aa">Aa<span>Make it meaningful.</span></div><div className="swatches"><i/><i/><i/><i/></div><div className="cursor">↖ <span>you, designing</span></div></div> : <div className="python-art"><div className="python-symbol"><span>{'{'}</span><Code2 size={46}/><span>{'}'}</span></div><div className="python-chip">print(<span>"Hello, possibility"</span>)</div><span className="python-star">✳</span></div>}
    <span className="art-tag"><Youtube size={13}/> SAMPLE COURSE</span>
  </div>
}

export default function App() {
  const [page, setPage] = useState<Page>('courses')
  const [courses, setCourses] = useState<Course[]>(loadDemo)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [draft, setDraft] = useState<Course | null>(null)
  const [warnings, setWarnings] = useState<ImportWarning[]>([])
  const [dark, setDark] = useState(() => localStorage.getItem('studytrack.theme') === 'dark')
  const [dirty, setDirty] = useState(false)
  const [discardVersion, setDiscardVersion] = useState(0)
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [pendingNavigation, setPendingNavigation] = useState<{ page: Page; courseId: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [isNew, setIsNew] = useState(false)
  const [focusedVideoId, setFocusedVideoId] = useState<string | undefined>()
  const workspaceSaveLock = useRef(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const selectedCourse = courses.find(course => course.id === selectedCourseId) || courses[0]
  const courseScope = selectedCourse ? [selectedCourse] : []
  const isWorkspacePage = workspacePages.some(item => item.id === page)
  const notify = (message: string) => { setToast(message); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 5500) }

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('studytrack.theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    let active = true
    api<User>('/auth/me').then(async account => {
      if (!active) return
      setUser(account); setCourses([])
      try { const saved = await api<Course[]>('/courses'); if (active) setCourses(saved) }
      catch (error) { if (active) setLoadError((error as Error).message) }
    }).catch(() => {}).finally(() => { if (active) setLoading(false) })
    return () => { active = false; clearTimeout(toastTimer.current) }
  }, [])
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault() }
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [dirty])

  function navigate(next: Page, courseId = selectedCourse?.id || '') {
    setMobileMenu(false)
    if (workspaceSaveLock.current) { notify('Please wait for your changes to finish saving.'); return }
    if (dirty && (next !== page || courseId !== selectedCourse?.id)) { setPendingNavigation({ page: next, courseId }); return }
    finishNavigation(next, courseId)
  }
  function finishNavigation(next: Page, courseId: string) {
    if (next === 'editor' && page !== 'editor') {
      const course = courses.find(item => item.id === courseId)
      if (!course) return
      setDraft(structuredClone(course)); setIsNew(false); setFocusedVideoId(undefined); setWarnings([])
    }
    setSelectedCourseId(courseId); setPage(next); window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function openCourse(course: Course, newCourse = false, videoId?: string) {
    if (workspaceSaveLock.current) return
    setFocusedVideoId(videoId)
    if (!newCourse) setSelectedCourseId(course.id)
    setDraft(structuredClone(course)); setIsNew(newCourse); setDirty(newCourse); setPage('editor'); setWarnings([])
  }
  function imported(result: ImportResult, sample = false, studyGoal: StudyGoal | null = null) {
    const now = new Date().toISOString()
    const course: Course = { id: crypto.randomUUID(), title: result.title, description: '', videos: result.videos, modules: [], source_urls: result.source_urls, created_at: now, updated_at: now, revision: 1, palette: 'mint', is_demo: sample, study_goal: studyGoal }
    openCourse(course, true); setWarnings(result.warnings)
  }
  async function saveCourse(course: Course) {
    const normalized = normalizeCourse(course)
    if (normalized.modules.some(module => !module.title)) throw new Error('Give each module a title before saving your course.')
    let saved: Course
    if (user) {
      if (course.is_demo) throw new Error('Sample courses belong in the demo workspace. Import YouTube links to save a live course.')
      saved = await api<Course>(isNew ? '/courses' : `/courses/${course.id}`, { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(normalized) })
    } else saved = { ...normalized, updated_at: new Date().toISOString(), revision: course.revision + 1 }
    const next = isNew ? [saved, ...courses] : courses.map(c => c.id === saved.id ? saved : c)
    if (!user) saveDemo(next)
    setCourses(next); setSelectedCourseId(saved.id); setDirty(false); setPage('courses'); notify(isNew ? 'Your course is ready. A great place to begin.' : 'Course changes saved.')
  }
  async function saveWorkspaceCourse(course: Course, sheet = false): Promise<Course> {
    if (workspaceSaveLock.current) throw new Error('Another change is still saving. Please try again in a moment.')
    workspaceSaveLock.current = true
    try {
      const existing = courses.find(item => item.id === course.id)
      if (!existing || existing.revision !== course.revision) throw new Error('This course changed. Reload it before saving again.')
      const saved = user
        ? await api<Course>(`/courses/${course.id}${sheet ? '/study-sheet' : ''}`, { method: 'PUT', body: JSON.stringify(sheet
          ? { revision: course.revision, lessons: course.videos.map(video => ({ id: video.id, notes: video.notes, challenges: video.challenges, manual_completed: video.manual_completed ?? null })) }
          : normalizeCourse(course)) })
        : { ...course, revision: course.revision + 1, updated_at: new Date().toISOString() }
      const next = courses.map(item => item.id === saved.id ? saved : item)
      if (!user) saveDemo(next)
      setCourses(next)
      return saved
    } finally { workspaceSaveLock.current = false }
  }
  async function generateQuiz(course: Course, video: Video, topicNotes: string): Promise<GeneratedQuiz> {
    if (workspaceSaveLock.current) throw new Error('Another change is still running. Please wait a moment.')
    workspaceSaveLock.current = true
    try {
      return await api<GeneratedQuiz>('/quizzes/generate', { method: 'POST', body: JSON.stringify({ course_title: course.title, lesson_title: video.title, topic_notes: topicNotes }) })
    } finally { workspaceSaveLock.current = false }
  }
  async function reloadCourses() {
    setLoading(true); setLoadError('')
    try { setCourses(user ? await api<Course[]>('/courses') : loadDemo()) }
    catch (error) { setLoadError((error as Error).message) }
    finally { setLoading(false) }
  }
  async function deleteCourse() {
    if (!deleteTarget || workspaceSaveLock.current) return
    workspaceSaveLock.current = true
    setDeleting(true); setDeleteError('')
    try {
      if (user) await api(`/courses/${deleteTarget.id}?revision=${deleteTarget.revision}`, { method: 'DELETE' })
      const next = courses.filter(course => course.id !== deleteTarget.id)
      if (!user) saveDemo(next)
      setCourses(next)
      if (selectedCourse?.id === deleteTarget.id) setSelectedCourseId(next[0]?.id || '')
      if (draft?.id === deleteTarget.id) setDraft(null)
      setDeleteTarget(null)
      notify('Course deleted.')
    } catch (error) { setDeleteError((error as Error).message) }
    finally { workspaceSaveLock.current = false; setDeleting(false) }
  }
  async function authenticated(account: User) {
    setUser(account); setCourses([]); setLoading(true); setAuthOpen(false); setPage('courses'); setLoadError('')
    try { setCourses(await api<Course[]>('/courses')) } catch (error) { setLoadError((error as Error).message) }
    finally { setLoading(false) }
  }
  async function signOut() {
    try { await api('/auth/logout', { method: 'POST' }); setUser(null); setCourses(loadDemo()); setPage('courses'); setDirty(false); notify('Signed out. You’re in the local demo workspace.') }
    catch (error) { notify((error as Error).message) }
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    {mobileMenu && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
      <button className="brand-button" aria-label="StudyTrack home" onClick={() => navigate('courses')}><Brand/></button>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={`nav-item ${page === 'courses' || page === 'editor' ? 'active' : ''}`} onClick={() => navigate('courses')}><BookOpen size={19}/><span>My courses</span><span className="nav-count">{courses.length}</span></button>
        <button className={`nav-item ${page === 'import' ? 'active' : ''}`} onClick={() => navigate('import')}><Plus size={19}/><span>Import course</span></button>
        <div className="nav-divider"/>
        {workspacePages.map(({ id, label, icon: Icon }) => <button className={`nav-item ${page === id ? 'active' : ''}`} aria-current={page === id ? 'page' : undefined} key={id} onClick={() => navigate(id)}><Icon size={19}/><span>{label}</span></button>)}
      </nav>
      <div className="sidebar-bottom"><div className="growth-note"><span className="growth-icon"><Leaf size={20}/></span><strong>Big goals. Small steps.</strong><p>A little learning today.<br/>A little closer tomorrow.</p><span className="growth-decoration" aria-hidden="true">✳</span></div>
        <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => navigate('settings')}><Settings2 size={19}/><span>Settings</span></button>
        <button className="profile" onClick={() => user ? navigate('settings') : setAuthOpen(true)}><span className="avatar">{user ? user.name.slice(0, 1).toUpperCase() : 'Y'}</span><span><strong>{user?.name || 'Your learning space'}</strong><small>{user ? 'Personal workspace' : 'Demo workspace'}</small></span><ChevronDown size={15}/></button>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileMenu(true)}><Menu size={21}/></button><span>Workspace</span><ChevronRight size={14}/><strong>{pageTitles[page]}</strong></div><div className="topbar-actions"><span className="workspace-status"><i/>{user ? 'Your workspace' : 'Local demo'}</span><button className="icon-button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19}/> : <Moon size={19}/>}</button>{!user && <button className="sign-in" onClick={() => setAuthOpen(true)}>Sign in <ArrowUp size={13} className="diagonal"/></button>}</div></header>
      <main id="main-content"><AnimatePresence mode="wait"><motion.div key={`${page}:${isWorkspacePage ? selectedCourse?.id || 'empty' : ''}:${discardVersion}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.2 }}>
        {(isWorkspacePage || (page === 'editor' && !isNew)) && selectedCourse && <section className="course-workspace-header" aria-label="Current course">
          {page !== 'editor' && <button className="back-link" onClick={() => navigate('courses')}><ArrowLeft size={16}/>Back to my courses</button>}
          <div className="course-workspace-title"><BookOpen size={21}/><div><strong>{page === 'editor' ? draft?.title : selectedCourse.title}</strong><small>{courseProgress(selectedCourse)}% complete</small></div></div>
          {page !== 'editor' && <button className="button secondary" onClick={() => navigate('editor')}><Layers3 size={16}/>Organize course</button>}
        </section>}
        {page === 'courses' && <Courses courses={courses} loading={loading} loadError={loadError} user={user} onImport={() => navigate('import')} onOpen={course => openCourse(course)} onDelete={course => { setDeleteTarget(course); setDeleteError('') }} onRetry={async () => { setLoading(true); setLoadError(''); try { setCourses(await api<Course[]>('/courses')) } catch (error) { setLoadError((error as Error).message) } finally { setLoading(false) } }} />}
        {page === 'import' && <ImportCourse user={user} onImported={imported} onLogin={() => setAuthOpen(true)} onBack={() => navigate('courses')}/>}
        {page === 'editor' && draft && <CourseEditor course={draft} warnings={warnings} onChange={course => { setDraft(course); setDirty(true) }} onSave={saveCourse} onBack={() => navigate('courses')} focusedVideoId={focusedVideoId} canGenerate={!!user} onGenerateQuiz={generateQuiz} />}
        {workspacePages.some(item => item.id === page) && (loading ? <p className="workspace-loading" role="status">Loading your workspace?</p> : loadError ? <div className="empty-state"><h2>We couldn?t load your workspace</h2><p role="alert">{loadError}</p><button className="button secondary" onClick={() => void reloadCourses()}>Try again</button></div> : <>
          {page === 'dashboard' && <Dashboard courses={courseScope} onOpen={(course, videoId) => openCourse(course, false, videoId)} onImport={() => navigate('import')}/>}
          {page === 'path' && <LearningPath courses={courseScope} onOpen={(course, videoId) => openCourse(course, false, videoId)} onImport={() => navigate('import')} onSave={saveWorkspaceCourse}/>}
          {page === 'sheet' && <StudySheet courses={courseScope} onImport={() => navigate('import')} onSave={saveWorkspaceCourse} onDirty={setDirty}/>}
          {page === 'rewards' && <Rewards courses={courseScope} learner={user?.name || 'Independent learner'} onOpen={(course, videoId) => openCourse(course, false, videoId)} onImport={() => navigate('import')}/>}
        </>)}
        {page === 'settings' && <div className="settings-page"><div className="eyebrow">MAKE YOURSELF AT HOME</div><h1>Your space, your way.</h1><p className="page-description">A few little things that make learning feel better.</p><section className="panel settings-panel"><div><h2>Appearance</h2><p>Choose the look that feels right for you.</p></div><div className="segmented"><button className={!dark ? 'selected' : ''} onClick={() => setDark(false)}><Sun size={16}/>Light</button><button className={dark ? 'selected' : ''} onClick={() => setDark(true)}><Moon size={16}/>Dark</button></div></section><section className="panel settings-panel"><div><h2>Your account</h2><p>{user ? user.email : 'Demo courses stay in this browser. Sign in to save real courses to your account.'}</p></div><button className="button secondary" onClick={() => user ? void signOut() : setAuthOpen(true)}>{user ? <LogOut size={16}/> : <ArrowRight size={16}/>}{user ? 'Sign out' : 'Sign in'}</button></section><div className="info-note"><Sparkles size={19}/><span>Mark lessons complete manually. Your dashboard, learning path, study sheet, and rewards reflect your saved progress.</span></div></div>}
      </motion.div></AnimatePresence></main>
      <footer className="app-footer"><span>Made for your next little breakthrough.</span><span><Leaf size={13}/> Progress, at your pace.</span></footer>
    </div>
    <AnimatePresence>{toast && <motion.div role="status" className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><span>{toast}</span><button className="icon-button" onClick={() => setToast('')} aria-label="Dismiss notification"><X size={16}/></button></motion.div>}</AnimatePresence>
    {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSuccess={authenticated}/>}
    {deleteTarget && <Dialog title="Delete this course?" dismissDisabled={deleting} onClose={() => { if (!deleting) setDeleteTarget(null) }}>
      <p className="delete-course-name">{deleteTarget.title}</p>
      <p>This permanently removes the course, its lessons, notes, quiz results, and progress from {user ? 'your account' : 'this browser'}. This cannot be undone.</p>
      {deleteError && <p className="error-message" role="alert">{deleteError}</p>}
      <div className="dialog-actions"><button className="button secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</button><button className="button danger" disabled={deleting} onClick={() => void deleteCourse()}>{deleting ? <LoaderCircle size={16} className="spin"/> : <Trash2 size={16}/>} {deleting ? 'Deleting…' : 'Delete course'}</button></div>
    </Dialog>}
    {pendingNavigation && <Dialog title="Keep your changes?" onClose={() => setPendingNavigation(null)}><p>You have unsaved changes. Stay here to save them, or leave and discard this draft.</p><div className="dialog-actions"><button className="button secondary" onClick={() => { setDirty(false); setDiscardVersion(version => version + 1); finishNavigation(pendingNavigation.page, pendingNavigation.courseId); setPendingNavigation(null) }}>Discard changes</button><button className="button primary" autoFocus onClick={() => setPendingNavigation(null)}>Keep editing</button></div></Dialog>}
  </div>
}

function Courses({ courses, loading, loadError, user, onImport, onOpen, onDelete, onRetry }: { courses: Course[]; loading: boolean; loadError: string; user: User | null; onImport: () => void; onOpen: (course: Course) => void; onDelete: (course: Course) => void; onRetry: () => void }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All courses')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [sort, setSort] = useState('recent')
  const totalVideos = courses.reduce((sum, course) => sum + course.videos.length, 0)
  const totalSeconds = courses.reduce((sum, course) => sum + course.videos.reduce((s, v) => s + v.duration_seconds, 0), 0)
  const filtered = courses.filter(course => course.title.toLowerCase().includes(search.toLowerCase()) && (filter === 'All courses' || (filter === 'In progress' ? courseProgress(course) > 0 && courseProgress(course) < 100 : filter === 'Completed' ? courseProgress(course) === 100 : courseProgress(course) === 0))).sort((a, b) => sort === 'name' ? a.title.localeCompare(b.title) : b.updated_at.localeCompare(a.updated_at))
  return <div>
    <div className="page-title-row"><div><div className="eyebrow"><span className="tiny-spark">✳</span> A GOOD DAY TO LEARN SOMETHING</div><h1>Your next chapter starts here<span className="green-dot">.</span></h1><p className="page-description">Less saving for later. More making it happen.</p></div><button className="button primary" onClick={onImport}><Plus size={18}/>Import a course</button></div>
    <section className="hero-banner"><div className="hero-copy"><span className="hero-label"><span/> CURIOSITY LOOKS GOOD ON YOU</span><h2>A little progress.<br/><span>Every single day.</span></h2><p>Turn the videos you want to watch into<br className="desktop-break"/> the things you’re excited to learn.</p><button className="hero-link" onClick={onImport}>Make room for something new <ArrowRight size={17}/></button></div><div className="hero-illustration" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><span className="hero-star star-one">✳</span><span className="hero-star star-two">✧</span><div className="hero-card hero-video"><div className="mini-window"><span/><span/><span/></div><div className="video-play"><Youtube size={45} strokeWidth={1.4}/></div><i/><i/></div><div className="hero-card hero-check"><span><Check size={19}/></span><div>One step closer.<small>You’ve got this.</small></div></div><div className="hero-card hero-book"><BookOpen size={42} strokeWidth={1.5}/></div><div className="little-path"><i/><i/><i/><span><Check size={14}/></span></div></div></section>
    <section className="stats-row" aria-label="Course overview"><div className="stat"><span className="stat-icon mint"><BookOpen size={20}/></span><div><span>Your courses</span><strong>{courses.length}<small>things to get curious about</small></strong></div></div><div className="stat"><span className="stat-icon lavender"><Youtube size={20}/></span><div><span>Lessons collected</span><strong>{totalVideos}<small>little steps forward</small></strong></div></div><div className="stat"><span className="stat-icon peach"><Clock3 size={20}/></span><div><span>Learning ahead</span><strong>{duration(totalSeconds)}<small>an investment in yourself</small></strong></div></div></section>
    <section className="courses-section"><div className="section-title"><h2>My courses <span>{courses.length}</span></h2><div className="section-tools"><label className="sort-select"><span className="sr-only">Sort courses</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="recent">Recently updated</option><option value="name">Course name</option></select><ChevronDown size={14}/></label><div className="view-switch"><button aria-label="Grid view" aria-pressed={view === 'grid'} className={view === 'grid' ? 'selected' : ''} onClick={() => setView('grid')}><Grid2X2 size={16}/></button><button aria-label="List view" aria-pressed={view === 'list'} className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')}><List size={18}/></button></div></div></div>
      <div className="filter-row"><div className="filter-tabs">{['All courses', 'Not started', 'In progress', 'Completed'].map(label => <button key={label} className={filter === label ? 'selected' : ''} onClick={() => setFilter(label)}>{label}{label === 'All courses' && <span>{courses.length}</span>}</button>)}</div><label className="search-box"><Search size={16}/><input placeholder="Find your next lesson…" aria-label="Search courses" value={search} onChange={e => setSearch(e.target.value)}/>{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14}/></button>}</label></div>
      {!user && <div className="demo-notice"><span className="demo-pill">DEMO</span> A little inspiration to get you started. Sample courses are saved in this browser.</div>}
      {loadError ? <div className="empty-state"><FolderOpen size={32}/><h3>We couldn’t load your courses</h3><p>{loadError}</p><button className="button secondary" onClick={onRetry}>Try again</button></div> : loading ? <div className="course-grid">{[1, 2, 3].map(i => <div key={i} className="skeleton-card"><div/><span/><span/><span/></div>)}</div> : <div className={view === 'grid' ? 'course-grid' : 'course-list'}>
        {filtered.map((course, index) => <motion.article className="course-card" key={course.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04, duration: 0.24 }}>
          <button className="course-art-button" aria-label={`Open course: ${course.title}`} onClick={() => onOpen(course)}>{course.is_demo ? <CourseArt palette={course.palette}/> : <div className={`course-art real-thumbnail ${course.palette}`}><img src={course.videos[0]?.thumbnail} alt=""/><span className="art-tag"><Youtube size={13}/> YOUTUBE COURSE</span></div>}</button>
          <div className="course-card-body"><div className="course-meta"><span><Layers3 size={13}/>{course.modules.length ? `${course.modules.length} modules` : 'Ready to organize'}</span><span className="course-status">{courseProgress(course) === 100 ? 'Completed' : courseProgress(course) > 0 ? 'In progress' : 'Not started'}</span></div><h3><button className="course-title-button" onClick={() => onOpen(course)}>{course.title}</button></h3><p>{course.description || 'Your next learning adventure, one video at a time.'}</p><div className="course-details"><span><Youtube size={14}/>{course.videos.length} lessons</span><i/><span><Clock3 size={14}/>{duration(course.videos.reduce((s, v) => s + v.duration_seconds, 0))}</span><i/><button className="course-delete" aria-label={`Delete course: ${course.title}`} onClick={() => onDelete(course)}><Trash2 size={14}/><span>Delete</span></button></div><div className="progress-label"><span>{course.videos.filter(video => video.progress === 100).length} of {course.videos.length} lessons completed</span><strong>{courseProgress(course)}%</strong></div><div className="progress-track"><div style={{ width: `${courseProgress(course)}%` }}/></div><button className="course-card-footer" onClick={() => onOpen(course)}><span>Organize course</span><ArrowRight size={17}/></button></div>
        </motion.article>)}
      </div>}
      {!loading && !loadError && filtered.length === 0 && <div className="empty-state"><FolderOpen size={36}/><h3>{search || filter !== 'All courses' ? 'A little quiet in here' : 'Your first chapter is waiting'}</h3><p>{search || filter !== 'All courses' ? 'Try another search or filter to find your course.' : 'Bring a YouTube playlist and give your curiosity a home.'}</p><button className="button secondary" onClick={search || filter !== 'All courses' ? () => { setSearch(''); setFilter('All courses') } : onImport}>{search || filter !== 'All courses' ? 'Clear filters' : 'Import your first course'}<ArrowRight size={16}/></button></div>}
    </section><div className="bottom-note"><Sparkles size={16}/><p>You don’t have to learn it all today. <strong>Just take the next step.</strong></p></div>
  </div>
}

function ImportCourse({ user, onImported, onLogin, onBack }: { user: User | null; onImported: (result: ImportResult, sample?: boolean, goal?: StudyGoal | null) => void; onLogin: () => void; onBack: () => void }) {
  const [links, setLinks] = useState('')
  const [goalDraft, setGoalDraft] = useState(emptyGoalDraft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('')
    try {
      const goal = goalFromDraft(goalDraft)
      if (!user) { onLogin(); return }
      setBusy(true)
      onImported(await api<ImportResult>('/imports/youtube', { method: 'POST', body: JSON.stringify({ urls: links.trim().split(/[\s,]+/).filter(Boolean) }) }), false, goal)
    }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  function importSample() {
    setError('')
    try {
      const goal = goalFromDraft(goalDraft)
      const sample = demoCourses()[0]
      onImported({ title: 'My web development journey', videos: sample.videos.map(v => ({ ...v, id: crypto.randomUUID(), module_id: null })), source_urls: [], warnings: [{ video_id: null, title: 'Example unavailable lesson', reason: 'Sample warning: a private or deleted video would be skipped here.' }] }, true, goal)
    } catch (error) { setError((error as Error).message) }
  }
  return <div className="import-page"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Back to my courses</button><div className="eyebrow">BRING YOUR CURIOSITY</div><h1>Good things start with a link<span className="green-dot">.</span></h1><p className="page-description">Your saved-for-later list is about to become something more.</p><div className="import-layout"><section className="panel import-panel"><div className="panel-heading"><span className="stat-icon mint"><Youtube size={23}/></span><div><h2>What would you like to learn?</h2><p>One playlist. Or a few videos. It’s up to you.</p></div></div><form onSubmit={submit}><label className="field-label" htmlFor="youtube-links">YouTube playlist or video links</label><textarea id="youtube-links" className="links-input" value={links} onChange={e => setLinks(e.target.value)} placeholder={'https://www.youtube.com/playlist?list=…\n\nor paste video links, one per line'} required disabled={busy} maxLength={20000}/><div className="field-hint"><ShieldCheck size={14}/>Only public or accessible unlisted videos. No downloads.</div><StudyGoalFields value={goalDraft} onChange={setGoalDraft} disabled={busy}/>{error && <div className="error-message" role="alert">{error}</div>}<button className="button primary wide" disabled={busy || !links.trim()}>{busy ? <LoaderCircle className="spin" size={18}/> : <Plus size={18}/>} {busy ? 'Gathering your lessons…' : user ? 'Import videos' : 'Sign in to import'}{!busy && <ArrowRight size={16}/>}</button>{busy && <p className="loading-hint" role="status">We’re checking every video and loading all playlist pages. Larger playlists can take a moment.</p>}</form><div className="or-divider"><span/>JUST EXPLORING?<span/></div><button className="sample-button" disabled={busy || !!user} onClick={importSample}><span className="sample-icon"><Sparkles size={21}/></span><span><strong>Take a sample course for a spin</strong><small>{user ? 'Available in the signed-out demo workspace.' : 'Try organizing 6 lessons. No account needed.'}</small></span><ArrowRight size={18}/></button></section><aside className="import-aside"><div className="eyebrow">FROM PLAYLIST TO POSSIBILITY</div><h2>A place for everything<br/>you want to learn.</h2>{[{ n: '01', title: 'Bring your videos', text: 'Paste a playlist link or a handful of video links. We’ll gather the details.' }, { n: '02', title: 'Make it yours', text: 'Reorder lessons, remove distractions, and group ideas into modules.' }, { n: '03', title: 'Find your rhythm', text: 'Next up: turn your course into a study plan that fits your life.' }].map(step => <div className="import-step" key={step.n}><span>{step.n}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></div>)}<div className="import-tip"><Leaf size={19}/><p>Start with something you’re excited about. The best study plan begins with curiosity.</p></div></aside></div></div>
}

function CourseEditor({ course, warnings, onChange, onSave, onBack, focusedVideoId, canGenerate, onGenerateQuiz }: { course: Course; warnings: ImportWarning[]; onChange: (course: Course) => void; onSave: (course: Course) => Promise<void>; onBack: () => void; focusedVideoId?: string; canGenerate: boolean; onGenerateQuiz: (course: Course, video: Video, notes: string) => Promise<GeneratedQuiz> }) {
  useEffect(() => {
    if (!focusedVideoId) return
    const frame = requestAnimationFrame(() => {
      const lesson = document.getElementById(`lesson-${focusedVideoId}`)
      lesson?.scrollIntoView({ block: 'center', behavior: 'instant' })
      lesson?.querySelector<HTMLElement>('.lesson-row')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusedVideoId])
  const [undo, setUndo] = useState<Course | null>(null)
  const initialVideos = useRef(course.videos)
  const [splitVideoId, setSplitVideoId] = useState<string | null>(null)
  const splitVideo = course.videos.find(video => video.id === splitVideoId)
  const [goalDraft, setGoalDraft] = useState(() => goalToDraft(course.study_goal))
  const initialTarget = useRef(course.study_goal?.target_at)
  const [moduleTitle, setModuleTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [generatingQuiz, setGeneratingQuiz] = useState(false)
  const busy = saving || generatingQuiz
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  function edit(next: Course) { setUndo(structuredClone(course)); onChange(next) }
  async function save() { setSaving(true); setError(''); try { await onSave({ ...course, study_goal: goalFromDraft(goalDraft, new Date(), initialTarget.current) }) } catch (e) { setError((e as Error).message) } finally { setSaving(false) } }
  return <div className="editor-page">{splitVideo && <Dialog title="Split video into lessons" onClose={() => setSplitVideoId(null)}><SplitLesson video={splitVideo} onCancel={() => setSplitVideoId(null)} onApply={parts => { edit(splitLesson(course, splitVideo.id, parts)); setSplitVideoId(null); setAnnouncement(`Created ${parts.length} lessons. Save your course to keep them. Undo is available.`) }}/></Dialog>}<button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Back to my courses</button><div className="page-title-row"><div><div className="eyebrow">A LITTLE STRUCTURE. A LOT OF POSSIBILITY.</div><h1>Make this course yours<span className="green-dot">.</span></h1><p className="page-description">Arrange your lessons into a path that makes sense to you.</p></div><button className="button primary" disabled={busy || !course.title.trim() || !course.videos.length} onClick={() => void save()}>{saving ? <LoaderCircle className="spin" size={17}/> : <Check size={17}/>}Save course</button></div>
    <div className="editor-layout"><div><section className="panel course-fields"><label className="field-label" htmlFor="course-title">Course title</label><input id="course-title" className="text-input" value={course.title} maxLength={200} disabled={busy} onChange={e => onChange({ ...course, title: e.target.value })}/><label className="field-label" htmlFor="course-description">A note to your future self <span>(optional)</span></label><input id="course-description" className="text-input" placeholder="Why do you want to learn this?" value={course.description} maxLength={1000} disabled={busy} onChange={e => onChange({ ...course, description: e.target.value })}/></section>
      <section className="panel editor-goal-panel"><StudyGoalFields value={goalDraft} onChange={value => { setGoalDraft(value); onChange(course) }} disabled={busy} videos={course.videos}/></section>
      {warnings.length > 0 && <details className="warning-box" open><summary>{warnings.length} import {warnings.length === 1 ? 'notice' : 'notices'} — here’s what we skipped</summary><ul>{warnings.map((w, i) => <li key={i}><strong>{w.title}</strong>: {w.reason}</li>)}</ul></details>}
      <CourseProgressSummary course={course}/>
      <div className="lesson-header"><h2>Your lessons <span>{course.videos.length}</span></h2><button className="text-button" disabled={!undo || busy} onClick={() => { if (undo) { onChange(undo); setUndo(null); setAnnouncement('Last change undone.') } }}><Undo2 size={15}/>Undo</button></div><p className="lesson-hint">Use the arrows to reorder. Keyboard: focus a lesson, then Alt + ↑ / ↓.</p><div className="lessons-list" aria-label="Course lessons">{course.videos.map((video, index) => <div className={`lesson-item ${video.progress === 100 ? "is-complete" : ""}`} key={video.id} id={`lesson-${video.id}`}><div className="lesson-row" tabIndex={0} aria-label={`Lesson ${index + 1}: ${video.title}`} onKeyDown={event => { if (!busy && event.target === event.currentTarget && event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); edit({ ...course, videos: moveVideo(course.videos, video.id, event.key === 'ArrowUp' ? -1 : 1) }); setAnnouncement(`Moved ${video.title}.`) } }}><span className="lesson-number">{String(index + 1).padStart(2, '0')}</span><a className={`lesson-thumbnail ${course.palette}`} href={course.is_demo ? undefined : videoUrl(video)} target={course.is_demo ? undefined : "_blank"} rel="noopener noreferrer" aria-label={course.is_demo ? undefined : `Watch ${video.title} on YouTube (opens in a new tab)`}>{video.thumbnail ? <img src={video.thumbnail} alt=""/> : <Youtube size={24}/>}<span>{timestamp(video.duration_seconds)}</span></a><div className="lesson-info"><h3>{course.is_demo ? video.title : <a className="lesson-video-link" href={videoUrl(video)} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${video.title} on YouTube (opens in a new tab)`}>{video.title}</a>}</h3><p>{video.channel}</p>{video.segment && <p className="lesson-segment">{segmentLabel(video)}</p>}<LessonCompletion video={video} disabled={busy} onChange={completed => { edit(markLessonComplete(course, video.id, completed)); setAnnouncement(`${video.title} marked ${completed ? "complete" : "not complete"}.`) }}/>{video.duration_seconds > 18000 && <p className="long-video-hint">Long video? Break it into lessons that fit your study time.</p>}{video.duration_seconds >= 120 && initialVideos.current.some(original => original.id === video.id && original.duration_seconds === video.duration_seconds) && <button className="text-button lesson-split-button" disabled={busy} aria-label={`Split ${video.title} into lessons`} onClick={() => setSplitVideoId(video.id)}><Scissors size={14}/>Split into lessons</button>}</div><div className="lesson-actions"><button className="icon-button" disabled={index === 0 || busy} aria-label={`Move ${video.title} up`} onClick={() => { edit({ ...course, videos: moveVideo(course.videos, video.id, -1) }); setAnnouncement(`Moved ${video.title} up.`) }}><ArrowUp size={16}/></button><button className="icon-button" disabled={index === course.videos.length - 1 || busy} aria-label={`Move ${video.title} down`} onClick={() => { edit({ ...course, videos: moveVideo(course.videos, video.id, 1) }); setAnnouncement(`Moved ${video.title} down.`) }}><ArrowDown size={16}/></button><button className="icon-button delete-button" disabled={busy} aria-label={`Remove ${video.title}`} onClick={() => { edit({ ...course, videos: course.videos.filter(v => v.id !== video.id) }); setAnnouncement(`Removed ${video.title}. Undo is available.`) }}><Trash2 size={15}/></button></div></div><LessonQuiz video={video} disabled={busy} canGenerate={canGenerate} onGenerate={async notes => {
        if (busy) return
        setGeneratingQuiz(true)
        try {
          const generated = await onGenerateQuiz(course, video, notes)
          onChange({ ...course, videos: course.videos.map(item => item.id === video.id ? { ...item, generated_quiz: generated, quiz_attempt: null } : item) })
        } finally { setGeneratingQuiz(false) }
      }} onChange={attempt => onChange({ ...course, videos: course.videos.map(v => v.id === video.id ? { ...v, quiz_attempt: attempt } : v) })}/></div>)}</div>{course.videos.length === 0 && <div className="empty-state"><Youtube size={30}/><h3>No lessons left</h3><p>Undo the last removal or go back to import a new course.</p></div>}
      {error && <div className="error-message" role="alert">{error}</div>}<div className="editor-save"><span>{course.is_demo ? 'Saved locally in this browser.' : 'Saved privately to your account.'}</span><button className="button primary" disabled={busy || !course.title.trim() || !course.videos.length} onClick={() => void save()}>{saving ? <LoaderCircle className="spin" size={16}/> : <Check size={16}/>}Save course</button></div>
    </div><aside><section className="panel modules-panel"><span className="stat-icon lavender"><Layers3 size={21}/></span><h2>Small, meaningful chapters.</h2><p>Group related lessons into modules. Give each one a clear purpose.</p><form onSubmit={event => { event.preventDefault(); if (moduleTitle.trim()) { edit({ ...course, modules: [...course.modules, { id: crypto.randomUUID(), title: moduleTitle.trim() }] }); setModuleTitle('') } }}><label className="field-label" htmlFor="module-title">New module</label><div className="module-input-row"><input id="module-title" className="text-input" placeholder="e.g. The foundations" maxLength={120} value={moduleTitle} disabled={busy} onChange={e => setModuleTitle(e.target.value)}/><button className="button primary" disabled={!moduleTitle.trim() || busy} aria-label="Add module"><Plus size={19}/></button></div></form><div className="module-list">{course.modules.map((module, index) => <div className="module-item" key={module.id}><span className="module-index">{String(index + 1).padStart(2, '0')}</span><div><input aria-label={`Rename module ${module.title}`} maxLength={120} value={module.title} disabled={busy} onChange={e => onChange({ ...course, modules: course.modules.map(m => m.id === module.id ? { ...m, title: e.target.value } : m) })}/><small>{course.videos.filter(v => v.module_id === module.id).length} lessons</small></div><button className="icon-button" disabled={busy} aria-label={`Remove module ${module.title}`} onClick={() => edit({ ...course, modules: course.modules.filter(m => m.id !== module.id), videos: course.videos.map(v => v.module_id === module.id ? { ...v, module_id: null } : v) })}><X size={14}/></button></div>)}</div></section><div className="course-summary"><div><span>Lessons</span><strong>{course.videos.length}</strong></div><div><span>Total video time</span><strong>{duration(course.videos.reduce((sum, v) => sum + v.duration_seconds, 0))}</strong></div><div><span>Modules</span><strong>{course.modules.length}</strong></div></div><div className="info-note"><Leaf size={19}/><span>Follow your learning path, keep notes in your study sheet, and celebrate each milestone.</span></div></aside></div><div className="sr-only" role="status">{announcement}</div>
  </div>
}

function Dialog({ title, onClose, children, dismissDisabled = false }: { title: string; onClose: () => void; children: React.ReactNode; dismissDisabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const firstControl = ref.current?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)')
    ;(firstControl || ref.current)?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        const items = ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')
        if (!items?.length) { event.preventDefault(); ref.current?.focus(); return }
        const first = items[0], last = items[items.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', keydown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', keydown); document.body.style.overflow = previousOverflow; previous?.focus() }
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><div ref={ref} className="dialog" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dialog-title"><button className="icon-button dialog-close" aria-label="Close dialog" disabled={dismissDisabled} onClick={onClose}><X size={19}/></button><h2 id="dialog-title">{title}</h2>{children}</div></div>
}

function AuthModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (user: User) => Promise<void> }) {
  const [signup, setSignup] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const account = await api<User>(signup ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify({ name, email, password }) }); await onSuccess(account) } catch (e) { setError((e as Error).message) } finally { setBusy(false) } }
  return <Dialog title={signup ? 'Room for your next chapter.' : 'Welcome back, curious mind.'} onClose={onClose}><p>{signup ? 'Create an account and give your learning a home.' : 'Sign in to pick up where your curiosity left off.'}</p><form onSubmit={submit} className="auth-form">{signup && <><label className="field-label" htmlFor="auth-name">Your name</label><input className="text-input" id="auth-name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required minLength={1} maxLength={80}/></>}<label className="field-label" htmlFor="auth-email">Email address</label><input className="text-input" type="email" autoComplete="email" id="auth-email" value={email} onChange={e => setEmail(e.target.value)} required/><label className="field-label" htmlFor="auth-password">Password</label><input className="text-input" type="password" id="auth-password" autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={signup ? 12 : 1} maxLength={128}/>{signup && <small className="field-hint">At least 12 characters. Make it something only you know.</small>}{error && <div className="error-message" role="alert">{error}</div>}<button className="button primary wide" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <ArrowRight size={17}/>} {signup ? 'Create account' : 'Sign in'}</button></form><button className="auth-switch" disabled={busy} onClick={() => { setSignup(!signup); setError('') }}>{signup ? 'Already have an account? Sign in' : 'New here? Create an account'}<ExternalLink size={13}/></button><p className="auth-footnote">Your demo courses stay in this browser and are separate from your account.</p></Dialog>
}
