import type { Course, Video } from './types.ts'
import { timestamp } from './core.ts'

export interface LessonPart { start: number; end: number; title: string }
export const MAX_PARTS = 100

export function videoBounds(video: Video) {
  return { start: video.segment?.start_seconds ?? 0, end: video.segment?.end_seconds ?? video.duration_seconds }
}

export function videoUrl(video: Video) {
  const start = video.segment?.start_seconds
  return `https://www.youtube.com/watch?v=${encodeURIComponent(video.youtube_id)}${start ? `&t=${start}s` : ''}`
}

export function segmentLabel(video: Video) {
  return video.segment ? `${timestamp(video.segment.start_seconds)} – ${timestamp(video.segment.end_seconds)} in original video` : ''
}

export function parseSplitTime(text: string): number {
  if (!/^\d+:\d{2}(:\d{2})?$/.test(text.trim())) throw new Error('Use timestamps such as 30:00 or 1:30:00.')
  const values = text.trim().split(':').map(Number)
  if (values.slice(1).some(value => value > 59)) throw new Error('Minutes and seconds after a colon must be between 00 and 59.')
  return values.reduce((total, value) => total * 60 + value, 0)
}

export function planParts(video: Video, options: { minutes: number } | { timestamps: string }): LessonPart[] {
  const { start, end } = videoBounds(video)
  let cuts: number[]
  if ('minutes' in options) {
    const seconds = options.minutes * 60
    if (!Number.isSafeInteger(seconds) || seconds < 60) throw new Error('Choose a lesson length of at least 1 minute, in whole seconds.')
    const count = Math.ceil((end - start) / seconds)
    if (count > MAX_PARTS) throw new Error(`Choose a longer lesson length. You can create up to ${MAX_PARTS} parts at a time.`)
    cuts = Array.from({ length: Math.max(0, count - 1) }, (_, index) => start + (index + 1) * seconds)
  } else {
    cuts = options.timestamps.split(/[,\n]/).map(text => text.trim()).filter(Boolean).map(parseSplitTime)
  }
  if (!cuts.length) throw new Error('Choose a shorter lesson length or add at least one split time.')
  if (cuts.length >= MAX_PARTS) throw new Error(`You can create up to ${MAX_PARTS} parts at a time.`)
  const boundaries = [start, ...cuts, end]
  if (boundaries.some((value, index) => index > 0 && value <= boundaries[index - 1])) throw new Error('Split times must be in increasing order and inside this lesson’s time range.')
  return boundaries.slice(0, -1).map((start, index) => {
    const suffix = ` — Part ${index + 1}`
    return { start, end: boundaries[index + 1], title: video.title.slice(0, 200 - suffix.length) + suffix }
  })
}

export function splitLesson(course: Course, videoId: string, parts: LessonPart[]): Course {
  const video = course.videos.find(item => item.id === videoId)
  if (!video) throw new Error('This lesson no longer exists.')
  const bounds = videoBounds(video)
  if (parts.length < 2 || parts.length > MAX_PARTS || course.videos.length + parts.length - 1 > 5000) throw new Error('Create 2–100 parts, keeping the course within 5,000 lessons.')
  if (parts[0].start !== bounds.start || parts.at(-1)!.end !== bounds.end || parts.some((part, index) =>
    !Number.isSafeInteger(part.start) || !Number.isSafeInteger(part.end) || part.end <= part.start ||
    (index > 0 && part.start !== parts[index - 1].end) || !part.title.trim() || part.title.trim().length > 200)) {
    throw new Error('Give every part a title and cover the full lesson without gaps or overlaps.')
  }
  const videos = parts.map((part, index): Video => {
    const offset = part.start - bounds.start
    const length = part.end - part.start
    return {
      ...video,
      id: index === 0 ? video.id : crypto.randomUUID(),
      title: part.title.trim(), duration_seconds: length,
      segment: { source_lesson_id: video.id, start_seconds: part.start, end_seconds: part.end, source_duration_seconds: video.segment?.source_duration_seconds ?? video.duration_seconds },
      actual_seconds: video.actual_seconds * length / video.duration_seconds,
      watched_ranges: video.watched_ranges.flatMap(range => {
        const start = Math.max(range.start, offset), end = Math.min(range.end, offset + length)
        return end > start ? [{ start: start - offset, end: end - offset }] : []
      }),
      notes: index === 0 ? video.notes : '', challenges: index === 0 ? video.challenges : '',
      quiz_attempt: index === 0 ? video.quiz_attempt : null,
      generated_quiz: index === 0 ? video.generated_quiz : null,
    }
  })
  return { ...course, videos: course.videos.flatMap(item => item.id === videoId ? videos : [item]).map((item, order) => ({ ...item, order })) }
}
