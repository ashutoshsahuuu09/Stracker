import { Check } from 'lucide-react'
import { courseProgress } from './core'
import type { Course, Video } from './types'
import './completion.css'

export function LessonCompletion({ video, disabled, onChange }: {
  video: Video; disabled: boolean; onChange: (completed: boolean) => void
}) {
  const completed = video.progress === 100
  return <label className={`lesson-completion ${completed ? 'is-complete' : ''}`}>
    <input type="checkbox" checked={completed} disabled={disabled} aria-label={`Mark ${video.title} complete`} onChange={event => onChange(event.target.checked)}/>
    <span>{completed ? 'Completed' : 'Mark complete'}</span>
  </label>
}

export function CourseProgressSummary({ course }: { course: Course }) {
  const percentage = courseProgress(course)
  const completed = course.videos.filter(video => video.progress === 100).length
  return <section className="course-completion panel" aria-label="Course completion">
    <div className="completion-heading"><h2><Check size={18}/>Your progress</h2><strong>{percentage}% complete</strong></div>
    <div className="completion-bar" role="progressbar" aria-label="Course completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} aria-valuetext={`${percentage}% complete; ${completed} of ${course.videos.length} lessons completed`}><span style={{ width: `${percentage}%` }}/></div>
    <p className="completion-count" role="status">{completed} of {course.videos.length} lessons completed{percentage === 100 ? ' — Course completed!' : ''}</p>
    <p className="completion-hint">Percentage is based on video duration. Use Save course to keep your progress.</p>
  </section>
}
