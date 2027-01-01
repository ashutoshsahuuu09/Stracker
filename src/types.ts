export type CompletionMode = 'manual' | 'automatic'
export interface WatchedRange { start: number; end: number }
export interface QuizAttempt {
  quiz_id: string
  answers: (number | string | null)[]
  submitted: boolean
}
export interface GeneratedQuiz {
  id: string
  topic: string
  kind: 'choice'
  source: 'openai'
  questions: { prompt: string; options: string[]; correct: number; explanation: string }[]
  lesson_title: string
  course_title: string
  topic_notes: string
  model: string
  generated_at: string
}
export interface Video {
  id: string
  youtube_id: string
  title: string
  thumbnail: string
  channel: string
  duration_seconds: number
  segment?: { source_lesson_id: string; start_seconds: number; end_seconds: number; source_duration_seconds: number } | null
  order: number
  module_id: string | null
  progress: number
  manual_completed?: boolean | null
  actual_seconds: number
  watched_ranges: WatchedRange[]
  notes: string
  challenges: string
  quiz_attempt?: QuizAttempt | null
  generated_quiz?: GeneratedQuiz | null
}
export interface Module { id: string; title: string }
export interface StudyGoal {
  target_at: string
  daily_minutes: number
  time_zone: string
}
export interface Course {
  id: string
  title: string
  description: string
  videos: Video[]
  modules: Module[]
  source_urls: string[]
  created_at: string
  updated_at: string
  revision: number
  palette: 'mint' | 'lavender' | 'peach'
  is_demo: boolean
  study_goal?: StudyGoal | null
}
export interface ImportWarning { video_id: string | null; title: string; reason: string }
export interface ImportResult { title: string; videos: Video[]; warnings: ImportWarning[]; source_urls: string[] }
export interface User { id: string; name: string; email: string }
export type Page = 'courses' | 'import' | 'editor' | 'settings' | 'dashboard' | 'path' | 'sheet' | 'rewards'
