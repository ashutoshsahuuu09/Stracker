import { CalendarDays, Clock3, Target } from 'lucide-react'
import { duration } from './core'
import { estimateGoal, goalFromDraft, type GoalDraft } from './schedule'
import type { Video } from './types'

export function StudyGoalFields({ value, onChange, disabled, videos }: {
  value: GoalDraft
  onChange: (value: GoalDraft) => void
  disabled?: boolean
  videos?: Video[]
}) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  let preview = null
  let previewError = ''
  try {
    const goal = goalFromDraft(value, new Date(), undefined, true)
    if (goal && videos) preview = estimateGoal(videos, goal)
  } catch (error) { previewError = (error as Error).message }

  return <fieldset className="study-goal-fields" disabled={disabled}>
    <legend><Target size={17}/>Your completion goal <span>Optional</span></legend>
    <p className="goal-description">Choose when you want to finish and how much time you can study each day.</p>
    <div className="goal-inputs">
      <div>
        <label className="field-label" htmlFor="goal-date"><CalendarDays size={14}/>Target completion date</label>
        <input id="goal-date" className="text-input" type="date" value={value.date}
          max="2100-12-31" onChange={event => onChange({ ...value, date: event.target.value })}/>
      </div>
      <div>
        <label className="field-label" htmlFor="goal-time"><Clock3 size={14}/>Completion time</label>
        <input id="goal-time" className="text-input" type="time" value={value.time} required={!!value.date}
          onChange={event => onChange({ ...value, time: event.target.value })}/>
      </div>
      <div>
        <label className="field-label" htmlFor="goal-hours">Study hours per day</label>
        <input id="goal-hours" className="text-input" type="number" inputMode="decimal" min="0.25" max="24" step="0.25"
          value={value.hours} required={!!value.date} onChange={event => onChange({ ...value, hours: event.target.value })}/>
      </div>
    </div>
    <p className="goal-hint">Times are in {timeZone.replaceAll('_', ' ')}. 0.5 hours = 30 minutes. Leave the date blank to decide later.</p>
    {previewError && <p className="goal-validation" role="status">{previewError}</p>}
    {!videos && value.date && !previewError && <p className="goal-hint">After importing, we’ll compare this goal with the total video time.</p>}
    {preview && <div className={`goal-preview ${preview.status}`} role="status">
      <strong>{preview.status === 'complete' ? 'All video work is complete.' : preview.status === 'overdue' ? 'Your target completion time has passed.' : preview.status === 'fits' ? 'Your remaining videos fit this goal.' : 'This goal needs more study time.'}</strong>
      {preview.status !== 'complete' && <p>{duration(preview.remainingSeconds)} of video remaining at 1× speed. {preview.status === 'fits'
        ? `You have ${duration(preview.availableMinutes * 60)} of available study time before your deadline.`
        : preview.status === 'overdue' ? 'Choose a new deadline to plan the remaining work.'
          : preview.requiredDailyMinutes !== null
            ? `Allow at least ${duration(Math.ceil(preview.requiredDailyMinutes) * 60)} per day, or extend your deadline.`
            : 'Even studying continuously cannot fit the remaining videos before this deadline. Choose a later date or time.'}</p>}
      {(preview.status === 'tight' || preview.status === 'overdue') && <p>At your current daily hours, you need at least {preview.studyDaysNeeded} full study {preview.studyDaysNeeded === 1 ? 'day' : 'days'}.</p>}
      {preview.status !== 'complete' && <small>Estimate assumes daily study starting now. It excludes breaks, rest days, and practice time.</small>}
    </div>}
  </fieldset>
}
