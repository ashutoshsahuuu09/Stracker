import { useState, type ReactNode } from 'react'
import { ArrowRight, Award, BookOpen, Check, CheckCircle2, Clock3, Download, ExternalLink, Flag, LockKeyhole, Save, Search, Trophy } from 'lucide-react'
import type { Course, Video } from './types'
import { courseProgress, duration, markLessonComplete, timestamp } from './core'
import { completionCertificate, downloadText, lessonQuizResult, nextLesson, rewardBadges, studySheetCsv, workspaceStats } from './workspace'
import './workspace.css'

type OpenCourse = (course: Course, videoId?: string) => void
type SaveCourse = (course: Course, sheet?: boolean) => Promise<Course>

function PageHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-title-row"><div><div className="eyebrow">YOUR LEARNING, ONE STEP AT A TIME</div><h1>{title}<span className="green-dot">.</span></h1><p className="page-description">{description}</p></div>{children}</div>
}

function EmptyWorkspace({ onImport }: { onImport: () => void }) {
  return <div className="empty-state"><BookOpen size={32}/><h3>Your next chapter starts with a course</h3><p>Import videos to build a learning path, take notes, and earn your first milestone.</p><button className="button primary" onClick={onImport}>Import a course<ArrowRight size={15}/></button></div>
}

function CoursePicker({ courses, value, onChange, disabled = false }: { courses: Course[]; value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return <label className="workspace-picker"><span>Choose course</span><select className="text-input" aria-label="Choose course" value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>{courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
}

function Progress({ value, label }: { value: number; label: string }) {
  return <div className="workspace-progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${value}%` }}/></div>
}

export function Dashboard({ courses, onOpen, onImport }: { courses: Course[]; onOpen: OpenCourse; onImport: () => void }) {
  const stats = workspaceStats(courses)
  const next = nextLesson(courses)
  const goals = courses.filter(course => course.study_goal).sort((a, b) => a.study_goal!.target_at.localeCompare(b.study_goal!.target_at))
  return <div className="workspace-page"><PageHeading title="Dashboard" description="A clear view of where you are and what comes next."/>
    {!courses.length ? <EmptyWorkspace onImport={onImport}/> : <>
      <div className="workspace-stats">
        <div className="panel metric"><span>Overall progress</span><strong>{stats.progress}%</strong><small>Weighted by video duration</small></div>
        <div className="panel metric"><span>Lessons completed</span><strong>{stats.completed}<small> / {stats.lessons}</small></strong><small>{stats.finishedCourses} courses completed</small></div>
        <div className="panel metric"><span>Video time remaining</span><strong>{duration(stats.remainingSeconds)}</strong><small>At 1× playback speed</small></div>
        <div className="panel metric"><span>Learning points</span><strong>{stats.points}</strong><small>{stats.perfectQuizzes} perfect topic quizzes</small></div>
      </div>
      <section className="workspace-next panel"><span className="stat-icon mint">{next ? <BookOpen size={23}/> : <CheckCircle2 size={23}/>}</span><div><span className="eyebrow">{next ? 'YOUR NEXT STEP' : 'LOOK HOW FAR YOU HAVE COME'}</span><h2>{next?.video.title || 'Every lesson is complete'}</h2><p>{next ? `${next.course.title} · ${timestamp(next.video.duration_seconds)}` : 'Ready for a new subject? Start another course whenever you are ready.'}</p></div><button className="button primary" onClick={() => next ? onOpen(next.course, next.video.id) : onImport()}>{next ? 'Continue learning' : 'Import a course'}<ArrowRight size={16}/></button></section>
      <div className="workspace-columns"><section className="panel workspace-section"><h2>Course progress</h2>{courses.map(course => <button className="dashboard-course" key={course.id} onClick={() => onOpen(course)}><span><strong>{course.title}</strong><span>{course.videos.filter(video => video.progress === 100).length} of {course.videos.length} lessons completed</span></span><b>{courseProgress(course)}%</b><Progress value={courseProgress(course)} label={`${course.title} progress`}/></button>)}</section>
      <section className="panel workspace-section"><h2><Flag size={18}/>Your deadlines</h2>{goals.length ? goals.map(course => {
        const done = courseProgress(course) === 100
        const overdue = !done && new Date(course.study_goal!.target_at).getTime() < Date.now()
        return <button className="deadline-item" key={course.id} onClick={() => onOpen(course)}><strong>{course.title}</strong><span>{new Date(course.study_goal!.target_at).toLocaleString()}</span><small>{done ? 'Completed' : overdue ? 'Deadline passed — review your goal' : `${course.study_goal!.daily_minutes} study minutes per day`}</small></button>
      }) : <div className="workspace-placeholder"><Clock3 size={24}/><p>No deadlines set. Open a course to choose a completion goal.</p></div>}</section></div>
    </>}
  </div>
}

export function LearningPath({ courses, onOpen, onImport, onSave }: { courses: Course[]; onOpen: OpenCourse; onImport: () => void; onSave: SaveCourse }) {
  const [selected, setSelected] = useState(courses[0]?.id || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const course = courses.find(item => item.id === selected) || courses[0]
  const next = course?.videos.find(video => video.progress < 100)
  async function toggle(video: Video) {
    setBusy(true); setError(''); setStatus('')
    try { await onSave(markLessonComplete(course, video.id, video.progress !== 100)); setStatus(`${video.title} marked ${video.progress === 100 ? 'not complete' : 'complete'} and saved.`) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <div className="workspace-page"><PageHeading title="Learning path" description="Follow your course in order, or revisit any lesson. Completion changes save immediately."/>
    {!course ? <EmptyWorkspace onImport={onImport}/> : <>
      <div className="workspace-toolbar"><CoursePicker courses={courses} value={course.id} onChange={id => { setSelected(id); setError(''); setStatus('') }} disabled={busy}/><button className="button secondary" disabled={busy} onClick={() => onOpen(course)}>Organize lessons<ArrowRight size={15}/></button></div>
      <section className="panel path-overview"><div><h2>{course.title}</h2><p>{course.videos.filter(video => video.progress === 100).length} of {course.videos.length} lessons complete · {courseProgress(course)}%</p></div><Progress value={courseProgress(course)} label="Learning path progress"/></section>
      {error && <p className="error-message" role="alert">{error}</p>}<p className="workspace-feedback" role="status">{busy ? 'Saving completion…' : status}</p>
      {next && <button className="path-continue" disabled={busy} onClick={() => onOpen(course, next.id)}><BookOpen size={18}/><span>Up next: <strong>{next.title}</strong></span><ArrowRight size={17}/></button>}
      <ol className="learning-path">{course.videos.map((video, index) => {
        const completed = video.progress === 100
        const module = course.modules.find(item => item.id === video.module_id)
        const startsModule = index === 0 || course.videos[index - 1].module_id !== video.module_id
        return <li key={video.id} className={`path-node ${completed ? 'done' : next?.id === video.id ? 'current' : ''}`}>
          <span className="path-marker" aria-hidden="true">{completed ? <Check size={18}/> : index + 1}</span>
          <div className="panel path-card">{startsModule && <p className="path-module">{module?.title || 'Ungrouped lessons'}</p>}<div className="path-card-heading"><h3>{video.title}</h3><span className="path-status">{completed ? 'Completed' : next?.id === video.id ? 'Up next' : 'Not completed'}</span></div><p>{timestamp(video.duration_seconds)} · {video.channel}</p>
            <div className="path-card-actions"><label className="path-checkbox"><input type="checkbox" aria-label={`Mark ${video.title} complete`} checked={completed} disabled={busy} onChange={() => void toggle(video)}/>{completed ? 'Completed' : 'Mark complete'}</label><button className="text-button" disabled={busy} onClick={() => onOpen(course, video.id)}>Open lesson & quiz<ArrowRight size={14}/></button>{!course.is_demo && <a className="workspace-link" href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtube_id)}`} target="_blank" rel="noopener noreferrer">Watch video<ExternalLink size={13}/><span className="sr-only"> (opens in a new tab)</span></a>}</div>
          </div>
        </li>
      })}</ol>{!course.videos.length && <p className="workspace-placeholder">This course has no lessons.</p>}
    </>}
  </div>
}

export function StudySheet({ courses, onImport, onSave, onDirty }: { courses: Course[]; onImport: () => void; onSave: SaveCourse; onDirty: (dirty: boolean) => void }) {
  const [selected, setSelected] = useState(courses[0]?.id || '')
  const [draft, setDraft] = useState<Course | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const saved = courses.find(item => item.id === selected) || courses[0]
  const course = draft || saved
  const visible = course?.videos.filter(video => {
    const text = `${video.title} ${video.notes} ${video.challenges}`.toLowerCase()
    return text.includes(search.toLowerCase()) && (filter === 'all' || (filter === 'done' ? video.progress === 100 : filter === 'remaining' ? video.progress < 100 : !!video.challenges.trim()))
  }) || []
  function edit(videoId: string, change: Partial<Video>) {
    setDraft({ ...course, videos: course.videos.map(video => video.id === videoId ? { ...video, ...change } : video) })
    onDirty(true); setStatus('')
  }
  async function save() {
    if (!draft) return
    setBusy(true); setError('')
    try { await onSave(draft, true); setDraft(null); onDirty(false); setStatus('Study sheet saved.') }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <div className="workspace-page"><PageHeading title="Study sheet" description="Keep your notes, open questions, and completed topics together.">
    {course && <button className="button secondary" disabled={!visible.length || busy} onClick={() => downloadText(studySheetCsv(course, visible), 'studytrack-study-sheet.csv', 'text/csv;charset=utf-8')}><Download size={16}/>Export visible rows</button>}
    </PageHeading>
    {!course ? <EmptyWorkspace onImport={onImport}/> : <>
      <div className="workspace-toolbar"><CoursePicker courses={courses} value={course.id} disabled={!!draft || busy} onChange={id => { setSelected(id); setError(''); setStatus(''); setSearch(''); setFilter('all') }}/><label className="workspace-search"><Search size={16}/><input aria-label="Search study sheet" placeholder="Search lessons and notes…" value={search} onChange={event => setSearch(event.target.value)}/></label><label className="workspace-filter"><span className="sr-only">Filter study sheet</span><select aria-label="Filter study sheet" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All lessons</option><option value="remaining">Not completed</option><option value="done">Completed</option><option value="challenges">Has challenges</option></select></label></div>
      <div className="sheet-save-bar"><span>{draft ? 'Unsaved changes — save or discard before switching courses.' : `${visible.length} of ${course.videos.length} lessons shown`}</span><div>{draft && <button className="button secondary" disabled={busy} onClick={() => { setDraft(null); onDirty(false); setError(''); setStatus('Changes discarded.') }}>Discard changes</button>}<button className="button primary" disabled={!draft || busy} onClick={() => void save()}><Save size={15}/>{busy ? 'Saving…' : 'Save study sheet'}</button></div></div>
      {error && <p className="error-message" role="alert">{error}</p>}<p className="workspace-feedback" role="status">{status}</p>
      <div className="sheet-table-wrap" tabIndex={0} role="region" aria-label="Study sheet table"><table className="sheet-table"><caption className="sr-only">Lesson completion, quiz results, notes, and challenges for {course.title}</caption><thead><tr><th scope="col">Done</th><th scope="col">Lesson</th><th scope="col">Quiz</th><th scope="col">Notes</th><th scope="col">Challenges / next steps</th></tr></thead><tbody>{visible.map(video => {
        const result = lessonQuizResult(video)
        return <tr key={video.id} className={video.progress === 100 ? 'sheet-completed' : ''}><td><input type="checkbox" aria-label={`Mark ${video.title} complete`} checked={video.progress === 100} disabled={busy} onChange={event => edit(video.id, { progress: event.target.checked ? 100 : 0, manual_completed: event.target.checked })}/></td><th scope="row"><strong>{video.title}</strong><small>{course.modules.find(module => module.id === video.module_id)?.title || 'Ungrouped'} · {timestamp(video.duration_seconds)}</small>{!course.is_demo && <a className="workspace-link" href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtube_id)}`} target="_blank" rel="noopener noreferrer">Watch<ExternalLink size={12}/><span className="sr-only"> (opens in a new tab)</span></a>}</th><td>{result ? `${result.score}/${result.total}` : '—'}</td><td><textarea aria-label={`Notes for ${video.title}`} maxLength={20000} rows={3} value={video.notes} disabled={busy} onChange={event => edit(video.id, { notes: event.target.value })} placeholder="What did you learn?"/></td><td><textarea aria-label={`Challenges for ${video.title}`} maxLength={10000} rows={3} value={video.challenges} disabled={busy} onChange={event => edit(video.id, { challenges: event.target.value })} placeholder="What needs another look?"/></td></tr>
      })}</tbody></table></div>
      {!visible.length && <div className="workspace-placeholder"><p>No lessons match these filters.</p><button className="text-button" onClick={() => { setSearch(''); setFilter('all') }}>Clear filters</button></div>}
      <p className="workspace-footnote">Exports include the visible rows and current edits. Notes and challenges stay with their lessons when you reorder a course.</p>
    </>}
  </div>
}

export function Rewards({ courses, learner, onImport, onOpen }: { courses: Course[]; learner: string; onImport: () => void; onOpen: OpenCourse }) {
  const stats = workspaceStats(courses)
  const badges = rewardBadges(courses)
  return <div className="workspace-page"><PageHeading title="Rewards" description="Small steps add up. These milestones come from your saved progress."/>
    {!courses.length ? <EmptyWorkspace onImport={onImport}/> : <>
      <section className="panel reward-hero"><span className="reward-emblem"><Trophy size={42}/></span><div><span className="eyebrow">KEEP GROWING</span><h2>{stats.points} learning points</h2><p>{badges.filter(badge => badge.earned).length} of {badges.length} badges earned · {stats.finishedCourses} courses completed</p></div></section>
      <p className="workspace-footnote reward-rules">10 points per completed lesson · 5 per perfect topic quiz · 100 per completed course. Points reflect current saved progress; undoing completion or resetting a quiz removes its points. Written self-checks are not scored.</p>
      <div className="badge-grid">{badges.map(badge => <section className={`panel badge-card ${badge.earned ? 'earned' : ''}`} key={badge.id}><span className="badge-symbol">{badge.earned ? <Award size={32}/> : <LockKeyhole size={26}/>}</span><span className="badge-state">{badge.earned ? 'Earned' : 'In progress'}</span><h2>{badge.title}</h2><p>{badge.description}</p><Progress value={Math.min(100, Math.round(badge.current / badge.target * 100))} label={`${badge.title} progress`}/><small>{Math.min(badge.current, badge.target)} / {badge.target}</small></section>)}</div>
      <section className="panel workspace-section certificate-section"><h2>Course milestones</h2><p className="workspace-footnote">Finish all lessons to download a personal completion certificate. Open the downloaded HTML file to print it or save it as a PDF. This records self-reported completion, not an accredited qualification.</p>{courses.map(course => {
        const complete = course.videos.length > 0 && course.videos.every(video => video.progress === 100)
        return <div className="certificate-row" key={course.id}><div><strong>{course.title}</strong><small>{course.is_demo ? 'Sample course · ' : ''}{courseProgress(course)}% complete</small></div>{complete ? <button className="button secondary" onClick={() => downloadText(completionCertificate(course, learner), 'studytrack-completion.html', 'text/html;charset=utf-8')}><Download size={15}/>Download certificate</button> : <button className="button secondary" onClick={() => onOpen(course)}>Continue course<ArrowRight size={15}/></button>}</div>
      })}</section>
    </>}
  </div>
}
