import type { Course, Video } from './types.ts'
import { courseProgress } from './core.ts'
import { videoUrl } from './segments.ts'
import { answersForQuiz, quizComplete, quizForVideo, quizScore } from './quiz.ts'

export function lessonQuizResult(video: Video): { score: number; total: number } | null {
  const quiz = quizForVideo(video)
  if (!quiz) return null
  const attempt = video.quiz_attempt
  const answers = answersForQuiz(quiz, attempt)
  if (!attempt?.submitted || attempt.quiz_id !== quiz.id || !quizComplete(quiz, answers)) return null
  const score = quizScore(quiz, answers)
  return score === null ? null : { score, total: quiz.questions.length }
}

export function workspaceStats(courses: Course[]) {
  const videos = courses.flatMap(course => course.videos)
  const completed = videos.filter(video => video.progress === 100).length
  const finishedCourses = courses.filter(course => course.videos.length > 0 && course.videos.every(video => video.progress === 100)).length
  const perfectQuizzes = videos.filter(video => {
    const result = lessonQuizResult(video)
    return result && result.score === result.total
  }).length
  const totalSeconds = videos.reduce((total, video) => total + video.duration_seconds, 0)
  const completedSeconds = videos.reduce((total, video) => total + video.duration_seconds * video.progress / 100, 0)
  const progress = courses.length ? courseProgress({ ...courses[0], videos }) : 0
  return { completed, lessons: videos.length, finishedCourses, perfectQuizzes, totalSeconds, completedSeconds,
    remainingSeconds: Math.max(0, totalSeconds - completedSeconds), progress,
    points: completed * 10 + perfectQuizzes * 5 + finishedCourses * 100 }
}

export function nextLesson(courses: Course[]): { course: Course; video: Video } | null {
  const active = courses.filter(course => courseProgress(course) > 0 && courseProgress(course) < 100)
  for (const course of [...active, ...courses.filter(course => !active.includes(course))]) {
    const video = course.videos.find(video => video.progress < 100)
    if (video) return { course, video }
  }
  return null
}

export function rewardBadges(courses: Course[], scope: 'workspace' | 'course' = 'workspace') {
  const stats = workspaceStats(courses)
  const badges = scope === 'course' ? [
    { id: 'first', title: 'First step', description: 'Complete your first lesson in this course.', current: stats.completed, target: 1 },
    { id: 'half', title: 'Building momentum', description: 'Complete half the lessons in this course.', current: stats.completed, target: Math.max(1, Math.ceil(stats.lessons / 2)) },
    { id: 'quiz', title: 'Knowledge check', description: 'Get every answer right in a topic quiz.', current: stats.perfectQuizzes, target: 1 },
    { id: 'course', title: 'Chapter complete', description: 'Finish every lesson in this course.', current: stats.finishedCourses, target: 1 },
  ] : [
    { id: 'first', title: 'First step', description: 'Complete your first lesson.', current: stats.completed, target: 1 },
    { id: 'ten', title: 'Building momentum', description: 'Complete 10 lessons.', current: stats.completed, target: 10 },
    { id: 'fifty', title: 'Dedicated learner', description: 'Complete 50 lessons.', current: stats.completed, target: 50 },
    { id: 'quiz', title: 'Knowledge check', description: 'Get every answer right in a topic quiz.', current: stats.perfectQuizzes, target: 1 },
    { id: 'course', title: 'Chapter complete', description: 'Finish every lesson in one course.', current: stats.finishedCourses, target: 1 },
    { id: 'three', title: 'Always curious', description: 'Finish three courses.', current: stats.finishedCourses, target: 3 },
  ]
  return badges.map(badge => ({ ...badge, earned: badge.current >= badge.target }))
}

// Quote every cell and neutralize spreadsheet formulas in user-entered text.
export function csvCell(value: string | number): string {
  const text = String(value)
  const safe = /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export function studySheetCsv(course: Course, videos = course.videos): string {
  const rows: (string | number)[][] = [['Course', 'Lesson', 'Module', 'Duration (seconds)', 'Progress (%)', 'Quiz score', 'Notes', 'Challenges', 'Video URL', 'Start (seconds)', 'End (seconds)']]
  for (const video of videos) {
    const result = lessonQuizResult(video)
    rows.push([course.title, video.title, course.modules.find(module => module.id === video.module_id)?.title || 'Ungrouped',
      video.duration_seconds, video.progress, result ? `${result.score}/${result.total}` : '', video.notes, video.challenges,
      course.is_demo ? '' : videoUrl(video), video.segment?.start_seconds ?? 0, video.segment?.end_seconds ?? video.duration_seconds])
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}

export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function completionCertificate(course: Course, learner: string, now = new Date()): string {
  if (!course.videos.length || course.videos.some(video => video.progress !== 100)) throw new Error('Complete every lesson to download a certificate.')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>StudyTrack — Course completion</title><style>body{font:18px Georgia,serif;color:#234a37;background:#f5f8f3;margin:0;padding:40px}main{max-width:850px;margin:auto;padding:60px 35px;text-align:center;border:3px double #70967d;background:white}h1{font-size:38px}h2{font-size:28px}p{line-height:1.8}small{display:block;font:13px system-ui;line-height:1.8;color:#596b60}@media print{body{padding:0;background:white}main{break-inside:avoid}}@media(max-width:520px){body{padding:12px}main{padding:30px 16px}h1{font-size:28px}}</style></head><body><main><p>STUDYTRACK</p><h1>Certificate of personal completion</h1><p>This learning milestone belongs to</p><h2>${escapeHtml(learner || 'Independent learner')}</h2><p>for marking all ${course.videos.length} lessons complete in</p><h2>${escapeHtml(course.title)}</h2><p>Generated ${escapeHtml(now.toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' }))}</p><small>Based on self-reported lesson completion${course.is_demo ? ' in a sample course' : ''}. This is a personal learning record, not an accredited qualification or proof of video attendance.</small></main></body></html>`
}

export function downloadText(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename
  document.body.append(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
