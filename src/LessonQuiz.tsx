import { useId, useMemo, useRef } from 'react'
import { BookOpen, Check, RotateCcw } from 'lucide-react'
import { answersForQuiz, quizComplete, quizForTitle, quizScore } from './quiz'
import type { QuizAttempt, Video } from './types'
import './quiz.css'

export function LessonQuiz({ video, disabled, onChange }: {
  video: Video
  disabled: boolean
  onChange: (attempt: QuizAttempt) => void
}) {
  const id = useId()
  const result = useRef<HTMLDivElement>(null)
  const firstQuestion = useRef<HTMLFieldSetElement>(null)
  const quiz = useMemo(() => quizForTitle(video.title), [video.title])
  const answers = answersForQuiz(quiz, video.quiz_attempt)
  const complete = quizComplete(quiz, answers)
  const submitted = video.quiz_attempt?.quiz_id === quiz.id && video.quiz_attempt.submitted && complete
  const score = quizScore(quiz, answers)
  const answered = answers.filter(answer => typeof answer === 'number' || typeof answer === 'string' && answer.trim()).length

  function answerQuestion(index: number, answer: number | string) {
    onChange({ quiz_id: quiz.id, answers: answers.map((value, i) => i === index ? answer : value), submitted: false })
  }

  return <details className="lesson-quiz">
    <summary aria-label={`Quiz for ${video.title}`}>
      <BookOpen size={15}/>
      <span>{quiz.kind === 'choice' ? 'Practice quiz' : 'Written self-check'} <span className="quiz-count">· {quiz.questions.length} questions</span></span>
      <span className="quiz-summary-status">{submitted ? score === null ? 'Reviewed' : `${score}/${quiz.questions.length}` : answered ? `${answered}/${quiz.questions.length} answered` : 'After this video'}</span>
    </summary>
    <div className="quiz-content">
      <h4>{quiz.kind === 'choice' ? quiz.topic : 'Recall what you learned'}</h4>
      <p className="quiz-description">{quiz.kind === 'choice'
        ? 'Topic practice matched to the video title. These questions are not based on the video transcript.'
        : 'This topic does not have a question set yet. Answer these six prompts, then compare your answers with the video using the review guide. This self-check is not automatically graded.'}</p>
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
  </details>
}
