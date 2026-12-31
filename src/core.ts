import type { Course, Video } from './types.ts'

export function duration(seconds: number) {
  const minutes = Math.ceil(seconds / 60)
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
}
export function timestamp(seconds: number) {
  const h = Math.floor(seconds / 3600)
  return `${h ? `${h}:` : ''}${h ? String(Math.floor(seconds % 3600 / 60)).padStart(2, '0') : Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
export function moveVideo(videos: Video[], id: string, direction: -1 | 1): Video[] {
  const index = videos.findIndex(video => video.id === id)
  const destination = index + direction
  if (index < 0 || destination < 0 || destination >= videos.length) return videos
  const next = [...videos]
  ;[next[index], next[destination]] = [next[destination], next[index]]
  return next.map((video, order) => ({ ...video, order }))
}
export function normalizeCourse(course: Course): Course {
  return {
    ...course,
    title: course.title.trim(),
    modules: course.modules.map(module => ({ ...module, title: module.title.trim() })),
    videos: course.videos.map((video, order) => ({ ...video, order })),
  }
}
export function courseProgress(course: Course) {
  const total = course.videos.reduce((sum, video) => sum + video.duration_seconds, 0)
  if (!total) return 0
  const progress = course.videos.reduce((sum, video) => sum + video.duration_seconds * video.progress, 0) / total
  if (course.videos.every(video => video.progress === 100)) return 100
  // Keep partially completed courses out of the Completed filter, even at 99.9%.
  return progress > 0 ? Math.max(1, Math.min(99, Math.round(progress))) : 0
}

export function markLessonComplete(course: Course, videoId: string, completed: boolean): Course {
  return { ...course, videos: course.videos.map(video => video.id === videoId
    ? { ...video, manual_completed: completed, progress: completed ? 100 : 0 }
    : video) }
}
