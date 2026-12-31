import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moveVideo, normalizeCourse, courseProgress, timestamp, duration } from '../src/core.ts'
import { demoCourses } from '../src/demo.ts'
import { emptyGoalDraft, estimateGoal, goalFromDraft, goalToDraft } from '../src/schedule.ts'
import { answersForQuiz, quizComplete, quizForTitle, quizScore, topics } from '../src/quiz.ts'

test('every topic quiz has 5–8 distinct questions and valid answer keys', () => {
  for (const topic of topics) {
    assert.ok(topic.entries.length >= 5 && topic.entries.length <= 8, topic.id)
    assert.equal(new Set(topic.entries.map(entry => entry[0])).size, topic.entries.length)
    for (const [, answer, wrong1, wrong2, explanation] of topic.entries) {
      assert.equal(new Set([answer, wrong1, wrong2]).size, 3)
      assert.ok(explanation.length > 0)
    }
  }
})

test('specific programming topics take precedence over broad language matches', () => {
  assert.equal(quizForTitle('Java Binary Search in Arrays').id, 'topic-v1-binary-search')
  assert.equal(quizForTitle('Recursion in Java').id, 'topic-v1-recursion')
  assert.equal(quizForTitle('Complete Git and GitHub Tutorial').id, 'topic-v1-git')
  assert.equal(quizForTitle('CSS fundamentals & layouts').id, 'topic-v1-css')
  assert.equal(quizForTitle('Working with components').kind, 'recall')
  assert.equal(quizForTitle('Grid puzzles').kind, 'recall')
  assert.equal(quizForTitle('Introduction to Programming - Types of Languages, Memory Management').id, 'topic-v1-programming')
})

test('choice quizzes require complete valid answers and score from their answer keys', () => {
  const quiz = quizForTitle('Complete Git and GitHub Tutorial')
  const answers = quiz.questions.map(question => question.correct!)
  assert.equal(quizComplete(quiz, answers), true)
  assert.equal(quizScore(quiz, answers), 6)
  answers[0] = (answers[0] + 1) % 3
  assert.equal(quizScore(quiz, answers), 5)
  assert.equal(quizComplete(quiz, answers.slice(1)), false)
  assert.equal(quizComplete(quiz, [null, ...answers.slice(1)]), false)
  assert.equal(quizComplete(quiz, [99, ...answers.slice(1)]), false)
  assert.equal(quizComplete(quiz, ['0', ...answers.slice(1)]), false)
})

test('unknown topics use six written questions without an invented score', () => {
  const quiz = quizForTitle('Watercolour landscapes')
  assert.equal(quiz.kind, 'recall')
  assert.equal(quiz.questions.length, 6)
  assert.equal(quizComplete(quiz, Array(6).fill('My answer')), true)
  assert.equal(quizComplete(quiz, Array(6).fill('   ')), false)
  assert.equal(quizScore(quiz, Array(6).fill('My answer')), null)
})

test('saved attempts reject stale question sets and malformed answer values', () => {
  const quiz = quizForTitle('Git')
  const blank = Array(6).fill(null)
  assert.deepEqual(answersForQuiz(quiz), blank)
  assert.deepEqual(answersForQuiz(quiz, { quiz_id: 'old-version', submitted: true, answers: Array(6).fill(0) }), blank)
  assert.deepEqual(answersForQuiz(quiz, { quiz_id: quiz.id, submitted: true, answers: [0] }), blank)
  assert.deepEqual(answersForQuiz(quiz, { quiz_id: quiz.id, submitted: true, answers: [0, -1, 9, 'text', 1.5, 2] }), [0, null, null, null, null, 2])
})

test('reordering preserves each lesson’s identity, progress, and module', () => {
  const course = demoCourses()[0]
  course.videos[0].progress = 42
  const moved = moveVideo(course.videos, course.videos[0].id, 1)
  assert.equal(moved[1].id, course.videos[0].id)
  assert.equal(moved[1].progress, 42)
  assert.equal(moved[1].module_id, course.videos[0].module_id)
  assert.deepEqual(moved.map(v => v.order), [0, 1, 2, 3, 4, 5])
  assert.equal(course.videos[0].order, 0)
})

test('reorder boundaries and unknown IDs leave the list unchanged', () => {
  const videos = demoCourses()[0].videos
  assert.equal(moveVideo(videos, videos[0].id, -1), videos)
  assert.equal(moveVideo(videos, videos[5].id, 1), videos)
  assert.equal(moveVideo(videos, 'missing', 1), videos)
})

test('normalization compacts order after removals without erasing progress', () => {
  const course = demoCourses()[0]
  course.title = '  My course  '
  course.videos.splice(1, 2)
  course.videos[1].progress = 30
  const normalized = normalizeCourse(course)
  assert.equal(normalized.title, 'My course')
  assert.deepEqual(normalized.videos.map(v => v.order), [0, 1, 2, 3])
  assert.equal(normalized.videos[1].progress, 30)
})

test('progress is weighted by duration and empty courses report zero', () => {
  const course = demoCourses()[0]
  course.videos = course.videos.slice(0, 2)
  course.videos[0].duration_seconds = 60
  course.videos[0].progress = 100
  course.videos[1].duration_seconds = 180
  assert.equal(courseProgress(course), 25)
  course.videos = []
  assert.equal(courseProgress(course), 0)
})

test('timestamps correctly display hour boundaries', () => {
  assert.equal(timestamp(59), '0:59')
  assert.equal(timestamp(3601), '1:00:01')
  assert.equal(duration(3601), '1h 1m')
})

test('a manual deadline preserves local date/time through UTC serialization', () => {
  const draft = { date: '2035-01-02', time: '18:30', hours: '1.5' }
  const goal = goalFromDraft(draft, new Date(2035, 0, 1, 8))!
  assert.equal(goal.daily_minutes, 90)
  assert.deepEqual(goalToDraft(goal), draft)
  assert.equal(new Date(goal.target_at).getHours(), 18)
  assert.equal(new Date(goal.target_at).getMinutes(), 30)
  assert.equal(goalFromDraft(emptyGoalDraft()), null)
})

test('manual goals reject invalid, past, or empty time values and invalid budgets', () => {
  const now = new Date(2035, 0, 1, 8)
  const valid = { date: '2035-01-02', time: '18:30', hours: '1' }
  assert.throws(() => goalFromDraft({ ...valid, date: '2034-12-31' }, now), /future/)
  assert.throws(() => goalFromDraft({ ...valid, time: '' }, now), /both/)
  assert.throws(() => goalFromDraft({ ...valid, date: '2035-02-30' }, now), /do not exist/)
  for (const hours of ['', '0', '-1', '25', 'NaN', '0.1']) {
    assert.throws(() => goalFromDraft({ ...valid, hours }, now), /study hours/)
  }
})

test('an existing elapsed goal remains editable without inventing a new deadline', () => {
  const now = new Date(2035, 0, 2, 8)
  const draft = { date: '2035-01-01', time: '18:30', hours: '1' }
  const previous = new Date(2035, 0, 1, 18, 30).toISOString()
  assert.equal(goalFromDraft(draft, now, previous)?.target_at, previous)
  assert.throws(() => goalFromDraft({ ...draft, time: '19:30' }, now, previous), /future/)
})

test('feasibility includes only remaining work and caps partial days by the deadline time', () => {
  const videos = demoCourses()[0].videos.slice(0, 1)
  videos[0].duration_seconds = 7200
  videos[0].progress = 50
  const now = new Date(2035, 0, 1, 22)
  const goal = goalFromDraft({ date: '2035-01-02', time: '00:30', hours: '0.5' }, now)!
  const estimate = estimateGoal(videos, goal, now)
  assert.equal(estimate.status, 'fits')
  assert.equal(estimate.remainingSeconds, 3600)
  assert.equal(estimate.availableMinutes, 60)
  assert.equal(estimate.requiredDailyMinutes, 30)
  assert.equal(videos[0].progress, 50)
})

test('unachievable daily budget recommends time and full study days', () => {
  const videos = demoCourses()[0].videos.slice(0, 1)
  videos[0].duration_seconds = 7200
  const now = new Date(2035, 0, 1, 8)
  const goal = goalFromDraft({ date: '2035-01-01', time: '18:00', hours: '0.5' }, now)!
  const estimate = estimateGoal(videos, goal, now)
  assert.equal(estimate.status, 'tight')
  assert.equal(estimate.requiredDailyMinutes, 120)
  assert.equal(estimate.studyDaysNeeded, 4)
})

test('a physically impossible deadline cannot be fixed by increasing the daily budget', () => {
  const videos = demoCourses()[0].videos.slice(0, 1)
  videos[0].duration_seconds = 7200
  const now = new Date(2035, 0, 1, 8)
  const goal = goalFromDraft({ date: '2035-01-01', time: '09:00', hours: '24' }, now)!
  const estimate = estimateGoal(videos, goal, now)
  assert.equal(estimate.status, 'tight')
  assert.equal(estimate.availableMinutes, 60)
  assert.equal(estimate.requiredDailyMinutes, null)
})

test('elapsed deadlines and completed courses are reported separately', () => {
  const videos = demoCourses()[0].videos.slice(0, 1)
  const now = new Date(2035, 0, 1, 8)
  const goal = { target_at: new Date(2034, 11, 31, 20).toISOString(), daily_minutes: 60, time_zone: 'UTC' }
  assert.equal(estimateGoal(videos, goal, now).status, 'overdue')
  videos[0].progress = 100
  assert.equal(estimateGoal(videos, goal, now).status, 'complete')
})
