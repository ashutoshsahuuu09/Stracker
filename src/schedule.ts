import type { StudyGoal, Video } from './types.ts'

export interface GoalDraft { date: string; time: string; hours: string }

export const emptyGoalDraft = (): GoalDraft => ({ date: '', time: '20:00', hours: '1' })

export function localDateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function goalToDraft(goal?: StudyGoal | null): GoalDraft {
  if (!goal) return emptyGoalDraft()
  const target = new Date(goal.target_at)
  return {
    date: localDateValue(target),
    time: `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`,
    hours: String(goal.daily_minutes / 60),
  }
}

export function goalFromDraft(draft: GoalDraft, now = new Date(), previousTarget?: string, allowPast = false): StudyGoal | null {
  if (!draft.date) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !/^\d{2}:\d{2}$/.test(draft.time)) {
    throw new Error('Choose both a completion date and a completion time.')
  }
  const target = new Date(`${draft.date}T${draft.time}:00`)
  // Check the local round trip: reject invalid dates and skipped DST wall times.
  if (!Number.isFinite(target.getTime()) || localDateValue(target) !== draft.date
      || `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}` !== draft.time) {
    throw new Error('That date and time do not exist in your local timezone. Choose another time.')
  }
  if (!allowPast && target.getTime() <= now.getTime() && target.getTime() !== new Date(previousTarget || '').getTime()) {
    throw new Error('Choose a completion date and time in the future.')
  }
  const minutes = Number(draft.hours) * 60
  if (!Number.isFinite(minutes) || minutes < 15 || minutes > 1440 || minutes % 15 !== 0) {
    throw new Error('Enter between 0.25 and 24 study hours per day, in 0.25-hour steps.')
  }
  return { target_at: target.toISOString(), daily_minutes: minutes, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone }
}

/** Estimate capacity from now, allowing study anywhere within each local day.
 * First/last days are capped by the actual time left; DST uses real elapsed time.
 * This is a feasibility estimate, not a calendar of allocated study sessions.
 */
export function estimateGoal(videos: Video[], goal: StudyGoal, now = new Date()) {
  const remainingSeconds = videos.reduce((sum, video) => sum + video.duration_seconds * (1 - video.progress / 100), 0)
  const remainingMinutes = remainingSeconds / 60
  const target = new Date(goal.target_at)
  if (remainingSeconds <= 0) return { status: 'complete' as const, remainingSeconds: 0, availableMinutes: 0, requiredDailyMinutes: 0, studyDaysNeeded: 0, availableDays: 0 }
  if (target.getTime() <= now.getTime()) return { status: 'overdue' as const, remainingSeconds, availableMinutes: 0, requiredDailyMinutes: null, studyDaysNeeded: Math.ceil(remainingMinutes / goal.daily_minutes), availableDays: 0 }

  // Only boundary days can be partial. Full dates between them have at least
  // 23 hours even at DST changes; use their actual lengths when iterating.
  const windows: number[] = []
  let cursor = new Date(now)
  while (cursor < target) {
    const midnight = new Date(cursor)
    midnight.setHours(24, 0, 0, 0)
    const end = Math.min(midnight.getTime(), target.getTime())
    windows.push((end - cursor.getTime()) / 60000)
    cursor = midnight
  }
  const capacity = (daily: number) => windows.reduce((sum, window) => sum + Math.min(daily, window), 0)
  const availableMinutes = capacity(goal.daily_minutes)
  let requiredDailyMinutes: number | null = null
  if (capacity(1440) + 1e-8 >= remainingMinutes) {
    let low = 1, high = 96
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (capacity(middle * 15) + 1e-8 >= remainingMinutes) high = middle
      else low = middle + 1
    }
    requiredDailyMinutes = high * 15
  }
  return {
    status: availableMinutes + 1e-8 >= remainingMinutes ? 'fits' as const : 'tight' as const,
    remainingSeconds, availableMinutes, requiredDailyMinutes,
    studyDaysNeeded: Math.ceil(remainingMinutes / goal.daily_minutes), availableDays: windows.length,
  }
}
