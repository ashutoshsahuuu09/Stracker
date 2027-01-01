import { useId, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, LoaderCircle, RotateCcw, Sparkles } from 'lucide-react'
import { answersForQuiz, quizComplete, quizForVideo, quizScore, type LessonQuizData } from './quiz'
import type { QuizAttempt, Video } from './types'
import './quiz.css'

export function LessonQuiz({ video, disabled, onChange, canGenerate, onGenerate }: {
  video: Video
  disabled: boolean
  onChange: (attempt: QuizAttempt) => void
  canGenerate: boolean
  onGenerate: (topicNotes: string) => Promise<void>
}) {
  const fieldId = useId()
  const [topicNotes, setTopicNotes] = useState(video.generated_quiz?.topic_notes || '')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [confirmReplace, setConfirmReplace] = useState(false)
  const quiz = useMemo(() => quizForVideo(video), [video.title, video.generated_quiz, video.quiz_attempt?.quiz_id])
  const generated = !!video.generated_quiz
  const answers = quiz ? answersForQuiz(quiz, video.quiz_attempt) : []
  const submitted = quiz && video.quiz_attempt?.submitted && video.quiz_attempt.quiz_id === quiz.id && quizComplete(quiz, answers)
  const score = quiz && submitted ? quizScore(quiz, answers) : null
  async function generate() {
    if (disabled || generating || !canGenerate) return
    setGenerating(true); setError('')
    try { await onGenerate(topicNotes); setConfirmReplace(false) }
    catch (e) { setError((e as Error).message) }
    finally { setGenerating(false) }
  }
  return <details className="lesson-quiz">
    <summary aria-label={`Quiz for ${video.title}`}><BookOpen size={15}/><span>{generated || !quiz ? 'AI topic quiz' : 'Saved practice'} <span className="quiz-count">· {quiz?.questions.length || 10} questions</span></span><span className="quiz-summary-status">{generating ? 'Generating…' : submitted ? score === null ? 'Reviewed' : `${score}/${quiz!.questions.length}` : generated ? 'Ready to practice' : quiz ? 'Saved questions' : 'Generate for this topic'}</span></summary>
    <div className="quiz-content">
      <div className="quiz-generator">
        <h4>{generated ? video.generated_quiz!.topic : '10 questions for this topic'}</h4>
        <p className="quiz-description">OpenAI uses the course title, lesson title, and any topic notes you provide. It does not watch the video. For a split video, describe the topics covered in this part.</p>
        <label htmlFor={fieldId}>Topic focus or lesson notes (optional)</label>
        <textarea id={fieldId} className="text-input quiz-context" rows={2} maxLength={12000} value={topicNotes} disabled={disabled || generating} onChange={event => setTopicNotes(event.target.value)} placeholder="For example: DBMS normalization, functional dependencies, and 1NF to 3NF. You can also paste your lesson notes."/>
        {!canGenerate && <p className="quiz-description">Sign in to generate an AI quiz. Saved quizzes remain available for practice.</p>}
        {confirmReplace ? <div className="quiz-replace"><p>Replace the current questions and clear their answers? Your current quiz stays until the new one is ready.</p><div><button className="button secondary" disabled={disabled || generating} onClick={() => setConfirmReplace(false)}>Keep current quiz</button><button className="button primary" disabled={disabled || generating} onClick={() => void generate()}>Replace with 10 questions</button></div></div> : <button className="button secondary" disabled={disabled || generating || !canGenerate} onClick={() => quiz ? setConfirmReplace(true) : void generate()}><Sparkles size={15}/>{quiz ? 'Generate a new 10-question quiz' : 'Generate 10 questions'}</button>}
        {generating && <p className="quiz-generation-status" role="status"><LoaderCircle className="spin" size={15}/>Creating 10 topic questions and explanations…</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
        {generated && <p className="quiz-description">Generated for: {video.generated_quiz!.lesson_title}. AI-generated answers may need checking against your study material. Save course to keep the questions and your answers.</p>}
      </div>
      {quiz && <QuizQuestions key={quiz.id} quiz={quiz} video={video} disabled={disabled || generating} onChange={onChange}/>}
    </div>
  </details>
}

function QuizQuestions({ quiz, video, disabled, onChange }: { quiz: LessonQuizData; video: Video; disabled: boolean; onChange: (attempt: QuizAttempt) => void }) {
  const id = useId()
  const result = useRef<HTMLDivElement>(null)
  const firstQuestion = useRef<HTMLFieldSetElement>(null)
  const answers = answersForQuiz(quiz, video.quiz_attempt)
  const complete = quizComplete(quiz, answers)
  const submitted = video.quiz_attempt?.quiz_id === quiz.id && video.quiz_attempt.submitted && complete
  const score = quizScore(quiz, answers)
  const answered = answers.filter(answer => typeof answer === 'number' || typeof answer === 'string' && answer.trim()).length

  function answerQuestion(index: number, answer: number | string) {
    onChange({ quiz_id: quiz.id, answers: answers.map((value, i) => i === index ? answer : value), submitted: false })
  }

  return <div className="quiz-practice">
      <h4>{quiz.kind === 'choice' ? quiz.topic : 'Recall what you learned'}</h4>
      <p className="quiz-description">{quiz.kind === 'choice'
        ? 'Choose one answer for each question, then check your score and explanations.'
        : 'Your saved written self-check is not automatically graded. Compare your answers with your study material using the review guide.'}</p>
      <div ref={result} tabIndex={-1} className={submitted ? 'quiz-result' : 'sr-only'} role="status">
        {submitted && (score === null
          ? 'Ready for self-review. Use the guide below each answer to check your understanding.'
          : <><strong>{score} / {quiz.questions.length} correct</strong><span>{score === quiz.questions.length ? 'Well done! You answered every question correctly.' : 'Review the explanations below, then try again when you are ready.'}</span></>)}
      </div>
      <form onSubmit={event => {
        event.preventDefault()
        if (!complete || disabled || submitted) return
        onChange({ quiz_id: quiz.id, answers, submitted: true })
        requestAnimationFrame(() => result.current?.focus())
      }}>
        {quiz.questions.map((question, index) => <fieldset ref={index === 0 ? firstQuestion : undefined} className="quiz-question" key={`${quiz.id}-${index}`} disabled={disabled || submitted}>
          <legend>{index + 1}. {question.prompt}</legend>
          {question.options ? <div className="quiz-options">{question.options.map((option, optionIndex) => <label className={`quiz-option ${submitted && optionIndex === question.correct ? 'is-correct' : submitted && answers[index] === optionIndex ? 'is-incorrect' : ''}`} key={optionIndex}>
            <input type="radio" name={`${id}-${index}`} value={optionIndex} checked={answers[index] === optionIndex} onChange={() => answerQuestion(index, optionIndex)} required/>
            <span>{option}</span>
            {submitted && optionIndex === question.correct && <span className="quiz-answer-tag"><Check size={13}/>Correct answer</span>}
            {submitted && answers[index] === optionIndex && optionIndex !== question.correct && <span className="quiz-answer-tag">Your answer</span>}
          </label>)}</div> : <textarea aria-label={question.prompt} className="text-input quiz-written-answer" placeholder="Write your answer in your own words…" maxLength={2000} rows={3} value={typeof answers[index] === 'string' ? answers[index] : ''} onChange={event => answerQuestion(index, event.target.value)} required/>}
          {submitted && <p className="quiz-explanation"><strong>{quiz.kind === 'choice' ? answers[index] === question.correct ? 'Correct. ' : 'Review. ' : 'Self-review guide: '}</strong>{question.explanation}</p>}
        </fieldset>)}
        <div className="quiz-footer">
          <p>Answers are included when you save this course.</p>
          {submitted ? <button className="button secondary" type="button" disabled={disabled} onClick={() => {
            onChange({ quiz_id: quiz.id, answers: quiz.questions.map(() => null), submitted: false })
            requestAnimationFrame(() => firstQuestion.current?.querySelector<HTMLElement>('input, textarea')?.focus())
          }}><RotateCcw size={14}/>Try again</button> : <button className="button primary" type="submit" disabled={disabled || !complete}>{quiz.kind === 'choice' ? 'Check answers' : 'Review my answers'}</button>}
        </div>
        {!submitted && <p className="quiz-progress">{answered} of {quiz.questions.length} answered. Answer every question to {quiz.kind === 'choice' ? 'check your score' : 'open the review guide'}.</p>}
      </form>
    </div>
}
