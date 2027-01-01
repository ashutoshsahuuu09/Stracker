import { useMemo, useState, type FormEvent } from 'react'
import { Scissors } from 'lucide-react'
import { duration, timestamp } from './core'
import { planParts, videoBounds, type LessonPart } from './segments'
import type { Video } from './types'
import './split.css'

export function SplitLesson({ video, onApply, onCancel }: { video: Video; onApply: (parts: LessonPart[]) => void; onCancel: () => void }) {
  const [mode, setMode] = useState('duration')
  const [minutes, setMinutes] = useState(String(Math.min(60, Math.max(1, Math.floor(video.duration_seconds / 120)))))
  const [times, setTimes] = useState('')
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const bounds = videoBounds(video)
  const preview = useMemo(() => {
    try { return { parts: planParts(video, mode === 'duration' ? { minutes: Number(minutes) } : { timestamps: times }), error: '' } }
    catch (e) { return { parts: [], error: (e as Error).message } }
  }, [video, mode, minutes, times])
  const parts = preview.parts.map(part => ({ ...part, title: titles[`${part.start}:${part.end}`] ?? part.title }))
  function submit(event: FormEvent) {
    event.preventDefault(); setError('')
    try { onApply(parts) } catch (e) { setError((e as Error).message) }
  }
  return <form className="split-form" onSubmit={submit}>
    <p><strong>{video.title}</strong><br/>{duration(video.duration_seconds)} · {timestamp(bounds.start)} – {timestamp(bounds.end)}</p>
    <label className="field-label" htmlFor="split-method">Divide by</label>
    <select id="split-method" className="text-input" value={mode} onChange={event => { setMode(event.target.value); setError('') }}><option value="duration">Lesson length</option><option value="custom">Custom split times</option></select>
    {mode === 'duration' ? <><label className="field-label" htmlFor="split-minutes">Minutes per lesson</label><input id="split-minutes" className="text-input" type="number" min="1" step="1" value={minutes} onChange={event => { setMinutes(event.target.value); setError('') }}/></> : <><label className="field-label" htmlFor="split-times">Split times in the original video</label><textarea id="split-times" className="text-input" rows={3} placeholder={'1:00:00\n2:30:00\n4:00:00'} value={times} onChange={event => { setTimes(event.target.value); setError('') }} aria-describedby="split-time-help"/><p id="split-time-help">Enter each boundary on a new line or separate with commas, using MM:SS or HH:MM:SS. The start and end are included automatically.</p></>}
    {preview.error && <p className="split-hint" role="status">{preview.error}</p>}
    {!!parts.length && <><h3>{parts.length} lessons · {duration(video.duration_seconds)} total</h3><ol className="split-preview">{parts.map((part, index) => <li key={`${part.start}:${part.end}`}><label htmlFor={`part-title-${index}`}>Part {index + 1} · {timestamp(part.start)} – {timestamp(part.end)}<span>{duration(part.end - part.start)}</span></label><input id={`part-title-${index}`} className="text-input" aria-label={`Title for part ${index + 1}`} value={part.title} maxLength={200} required onChange={event => setTitles({ ...titles, [`${part.start}:${part.end}`]: event.target.value })}/></li>)}</ol></>}
    <p>Each part opens the original video at its start time. Stop at the listed end time and mark that part complete.</p>
    <p>Existing completion carries over. Notes, challenges, and the saved quiz stay with the first part. Use Undo to reverse the split before saving your course.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="dialog-actions"><button className="button secondary" type="button" onClick={onCancel}>Cancel</button><button className="button primary" disabled={parts.length < 2 || parts.some(part => !part.title.trim())}><Scissors size={16}/>Create {parts.length || ''} lessons</button></div>
  </form>
}
