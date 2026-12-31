import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { demoCourses } from '../../src/demo'

test.use({ timezoneId: 'Asia/Kolkata' })

test.beforeEach(async ({ page }) => {
  // In restricted environments, serve the built local artifact through browser
  // request fixtures. This mode makes no network connections and still exercises
  // the actual production React bundle in Chrome.
  if (process.env.E2E_OFFLINE) {
    await page.route('https://studytrack.test/**', async route => {
      const pathname = new URL(route.request().url()).pathname
      const file = path.resolve('dist', pathname === '/' ? 'index.html' : `.${pathname}`)
      if (!file.startsWith(path.resolve('dist') + path.sep)) return route.abort()
      try {
        const body = await readFile(file)
        const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html'
        await route.fulfill({ body, contentType: type })
      } catch { await route.fulfill({ status: 404, body: 'Not found' }) }
    })
  }
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"detail":"Please sign in."}' }))
  await page.goto('/')
})

test('sample import, modules, ordering, remove/undo, and persistence', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Your next chapter starts here.' })).toBeVisible()
  await page.getByRole('button', { name: 'Import a course', exact: true }).click()
  await page.getByRole('button', { name: /Take a sample course/ }).click()
  await expect(page.getByText('1 import notice')).toBeVisible()
  await page.getByLabel('Course title', { exact: true }).fill('My focused study plan')
  await page.getByLabel('New module', { exact: true }).fill('Start here')
  await page.getByRole('button', { name: 'Add module', exact: true }).click()
  await page.getByRole('combobox', { name: 'Module for Welcome to the web', exact: true }).selectOption({ label: 'Start here' })
  await page.getByRole('button', { name: 'Move Welcome to the web down', exact: true }).click()
  await expect(page.locator('.lesson-row').nth(1)).toContainText('Welcome to the web')
  await page.getByRole('button', { name: 'Remove Welcome to the web', exact: true }).click()
  await expect(page.locator('.lesson-row')).toHaveCount(5)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.locator('.lesson-row')).toHaveCount(6)
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'My focused study plan', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('heading', { name: 'My focused study plan', exact: true }).click()
  await expect(page.locator('.lesson-row').nth(1)).toContainText('Welcome to the web')
  await expect(page.getByRole('combobox', { name: 'Module for Welcome to the web', exact: true }).locator('option:checked')).toHaveText('Start here')
})

test('filters and search show honest empty states', async ({ page }) => {
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'A little quiet in here' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search courses', exact: true }).fill('Python')
  await expect(page.locator('.course-card')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Python for curious minds' })).toBeVisible()
})

test('workspace navigation, learning path, dashboard, and rewards use the same saved progress', async ({ page }) => {
  await expect(page.locator('.soon-tag')).toHaveCount(0)
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard.' })).toBeVisible()
  await expect(page.locator('.metric').filter({ hasText: 'Lessons completed' })).toContainText('0 / 18')
  await page.getByRole('button', { name: 'Continue learning', exact: true }).click()
  await expect(page.locator('#lesson-web-0 .lesson-row')).toBeFocused()
  await page.getByRole('button', { name: 'Learning path', exact: true }).click()
  await expect(page.locator('.path-node')).toHaveCount(6)
  await page.getByRole('checkbox', { name: 'Mark Welcome to the web complete', exact: true }).check()
  await expect(page.getByRole('status')).toContainText('complete and saved')
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.locator('.metric').filter({ hasText: 'Lessons completed' })).toContainText('1 / 18')
  await expect(page.locator('.workspace-next')).toContainText('HTML: give your ideas structure')
  await page.screenshot({ path: '.runtime/studytrack-dashboard.png', fullPage: true })
  await page.getByRole('button', { name: 'Rewards', exact: true }).click()
  await expect(page.getByRole('heading', { name: '10 learning points' })).toBeVisible()
  await expect(page.locator('.badge-card').filter({ hasText: 'First step' })).toContainText('Earned')
  await expect(page.getByRole('button', { name: 'Download certificate' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Learning path', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Learning path.', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(6)
  for (const checkbox of await page.getByRole('checkbox').all()) {
    if (!(await checkbox.isChecked())) {
      await checkbox.check()
      await expect(checkbox).toBeEnabled()
      await expect(checkbox).toBeChecked()
    }
  }
  await expect(page.getByRole('progressbar', { name: 'Learning path progress' })).toHaveAttribute('aria-valuenow', '100')
  await page.screenshot({ path: '.runtime/studytrack-learning-path.png', fullPage: true })
  await page.getByRole('button', { name: 'Rewards', exact: true }).click()
  await expect(page.getByRole('heading', { name: '160 learning points' })).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download certificate', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('studytrack-completion.html')
  const certificate = await readFile((await download.path())!, 'utf8')
  expect(certificate).toContain('The modern web developer')
  expect(certificate).toContain('self-reported')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.screenshot({ path: '.runtime/studytrack-rewards-dark.png', fullPage: true })
  await page.reload()
  await page.getByRole('button', { name: 'Rewards', exact: true }).click()
  await expect(page.getByRole('heading', { name: '160 learning points' })).toBeVisible()
  await page.getByRole('button', { name: 'Learning path', exact: true }).click()
  await page.getByRole('checkbox').first().uncheck()
  await expect(page.getByRole('checkbox').first()).toBeEnabled()
  await page.getByRole('button', { name: 'Rewards', exact: true }).click()
  await expect(page.getByRole('heading', { name: '50 learning points' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download certificate' })).toHaveCount(0)
})

test('study sheet protects edits, saves notes and completion, and exports filtered CSV', async ({ page }) => {
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  const notes = page.getByRole('textbox', { name: 'Notes for Welcome to the web', exact: true })
  await notes.fill('A "quoted" idea\nwith a new line')
  await page.getByRole('textbox', { name: 'Challenges for Welcome to the web', exact: true }).fill('=1+2')
  await page.getByRole('checkbox', { name: 'Mark Welcome to the web complete', exact: true }).check()
  await expect(page.getByRole('combobox', { name: 'Choose course' })).toBeDisabled()
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click()
  await expect(notes).toHaveValue('A "quoted" idea\nwith a new line')
  await page.getByRole('button', { name: 'Save study sheet', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Study sheet saved.')
  await page.getByRole('combobox', { name: 'Filter study sheet' }).selectOption('challenges')
  await expect(page.locator('.sheet-table tbody tr')).toHaveCount(1)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export visible rows' }).click()
  const download = await downloadPromise
  const csv = await readFile((await download.path())!, 'utf8')
  expect(csv).toContain('A ""quoted"" idea\nwith a new line')
  expect(csv).toContain("'=1+2")
  expect(csv).not.toContain('HTML: give your ideas structure')
  await page.reload()
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  await expect(notes).toHaveValue('A "quoted" idea\nwith a new line')
  await expect(page.getByRole('checkbox').first()).toBeChecked()
  await notes.fill('Discard this change')
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard.' })).toBeVisible()
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  await expect(notes).toHaveValue('A "quoted" idea\nwith a new line')
})

test('account study sheet reports save errors and retries without losing edits', async ({ page }) => {
  const account = { id: 'user-1', name: 'Alex', email: 'alex@example.com' }
  let course = { ...demoCourses()[0], is_demo: false }
  let shouldFail = true
  let posted: Record<string, unknown> | null = null
  await page.route('**/api/auth/me', route => route.fulfill({ json: account }))
  await page.route('**/api/courses', route => route.fulfill({ json: [course] }))
  await page.route('**/api/courses/demo-web/study-sheet', async route => {
    if (shouldFail) return route.fulfill({ status: 503, json: { detail: 'Could not save notes. Try again.' } })
    posted = route.request().postDataJSON()
    const request = posted as { revision: number; lessons: { id: string; notes: string; challenges: string; manual_completed: boolean | null }[] }
    course = { ...course, revision: request.revision + 1, videos: course.videos.map(video => ({ ...video, ...request.lessons.find(item => item.id === video.id) })) }
    await route.fulfill({ json: course })
  })
  await page.reload()
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  const notes = page.getByRole('textbox', { name: 'Notes for Welcome to the web', exact: true })
  await notes.fill('My account notes')
  await page.getByRole('button', { name: 'Save study sheet' }).click()
  await expect(page.getByRole('alert')).toHaveText('Could not save notes. Try again.')
  await expect(notes).toHaveValue('My account notes')
  shouldFail = false
  await page.getByRole('button', { name: 'Save study sheet' }).click()
  await expect(page.getByRole('status')).toHaveText('Study sheet saved.')
  expect(posted).toMatchObject({ revision: 1, lessons: [{ id: 'web-0', notes: 'My account notes', challenges: '', manual_completed: null }, {}, {}, {}, {}, {}] })
  await page.reload()
  await page.getByRole('button', { name: 'Study sheet', exact: true }).click()
  await expect(notes).toHaveValue('My account notes')
})

test('empty account workspace has useful empty states on all four screens', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'user-1', name: 'Alex', email: 'alex@example.com' } }))
  await page.route('**/api/courses', route => route.fulfill({ json: [] }))
  await page.reload()
  for (const name of ['Dashboard', 'Learning path', 'Study sheet', 'Rewards']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Your next chapter starts with a course' })).toBeVisible()
  }
})

test('new workspace screens support mobile navigation and contained table scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const name of ['Dashboard', 'Learning path', 'Study sheet', 'Rewards']) {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name: `${name}.`, exact: true })).toBeVisible()
    await expect(page.locator('main > div')).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `.runtime/studytrack-${name.toLowerCase().replaceAll(' ', '-')}-mobile.png`, fullPage: true })
  }
})

test('manual lesson completion updates percentages, survives saves, and drives course filters', async ({ page }) => {
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  const firstCheck = page.getByRole('checkbox', { name: 'Mark Welcome to the web complete', exact: true })
  const progress = page.getByRole('progressbar', { name: 'Course completion' })
  await expect(progress).toHaveAttribute('aria-valuenow', '0')
  await firstCheck.focus()
  await page.keyboard.press('Space')
  await expect(firstCheck).toBeChecked()
  await expect(progress).toHaveAttribute('aria-valuenow', '5')
  await expect(page.getByRole('heading', { name: 'Welcome to the web', exact: true })).toHaveCSS('text-decoration-line', 'line-through')
  await expect(page.locator('.completion-count')).toHaveText('1 of 6 lessons completed')
  await page.getByRole('button', { name: 'Move Welcome to the web down', exact: true }).click()
  await expect(page.locator('.lesson-item').nth(1).getByRole('checkbox')).toBeChecked()
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('button', { name: 'In progress', exact: true }).click()
  await expect(page.locator('.course-card')).toHaveCount(1)
  await expect(page.locator('.course-card .progress-label')).toContainText('5%')
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  await expect(firstCheck).toBeChecked()
  await firstCheck.uncheck()
  await expect(progress).toHaveAttribute('aria-valuenow', '0')
  await expect(page.getByRole('heading', { name: 'Welcome to the web', exact: true })).toHaveCSS('text-decoration-line', 'none')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(firstCheck).toBeChecked()
  for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check()
  await expect(progress).toHaveAttribute('aria-valuenow', '100')
  await expect(page.locator('.completion-count')).toContainText('Course completed!')
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(page.locator('.course-card')).toHaveCount(1)
  await expect(page.locator('.course-card .progress-label')).toContainText('100%')
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  await firstCheck.uncheck()
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('button', { name: 'Completed', exact: true }).click()
  await expect(page.locator('.course-card')).toHaveCount(0)
  await page.getByRole('button', { name: 'In progress', exact: true }).click()
  await expect(page.locator('.course-card .progress-label')).toContainText('95%')
})

test('lesson quizzes grade, save with their video after reordering, and allow retry', async ({ page }) => {
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  await expect(page.locator('.lesson-quiz')).toHaveCount(6)
  const lesson = page.locator('.lesson-item').filter({ has: page.getByRole('heading', { name: 'Welcome to the web', exact: true }) })
  await lesson.locator('summary').click()
  await expect(lesson.locator('fieldset')).toHaveCount(6)
  await expect(lesson.getByRole('button', { name: 'Check answers' })).toBeDisabled()
  const choices = [
    'Only storing database backups',
    'Responds to requests for resources or services',
    'HTML for structure, CSS for styling, JavaScript for behavior',
    'A resource location',
    'So users can operate it without a mouse',
    'Adapting layouts to available screen space',
  ]
  for (const choice of choices) await lesson.getByRole('radio', { name: choice, exact: true }).check()
  await lesson.getByRole('button', { name: 'Check answers' }).click()
  await expect(lesson.getByRole('status')).toContainText('5 / 6 correct')
  await expect(lesson.locator('.quiz-explanation')).toHaveCount(6)
  await expect(lesson.getByRole('radio').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Move Welcome to the web down', exact: true }).click()
  await expect(page.locator('.lesson-item').nth(1)).toContainText('5/6')
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  await expect(page.locator('.lesson-item').nth(1)).toContainText('5/6')
  await lesson.locator('summary').click()
  await expect(lesson.getByRole('status')).toContainText('5 / 6 correct')
  await lesson.getByRole('button', { name: 'Try again' }).click()
  await expect(lesson.locator('input:checked')).toHaveCount(0)
  await expect(lesson.getByRole('button', { name: 'Check answers' })).toBeDisabled()
  await expect(lesson.getByRole('radio').first()).toBeFocused()
})

test('unmatched topics offer a persistent written self-check on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('heading', { name: 'UI design, from the ground up' }).click()
  const lesson = page.locator('.lesson-item').first()
  await lesson.getByRole('checkbox').check()
  await expect(page.getByRole('progressbar', { name: 'Course completion' })).toHaveAttribute('aria-valuenow', '8')
  await lesson.locator('summary').click()
  await expect(lesson).toContainText('not automatically graded')
  await expect(lesson.locator('textarea')).toHaveCount(6)
  await expect(lesson.getByRole('button', { name: 'Review my answers' })).toBeDisabled()
  for (let i = 0; i < 6; i++) await lesson.locator('textarea').nth(i).fill(`My explanation for question ${i + 1}`)
  await lesson.getByRole('button', { name: 'Review my answers' }).click()
  await expect(lesson.getByRole('status')).toContainText('Ready for self-review')
  await expect(lesson.locator('.quiz-explanation')).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '.runtime/studytrack-quiz-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('heading', { name: 'UI design, from the ground up' }).click()
  await expect(lesson.locator('summary')).toContainText('Reviewed')
  await lesson.locator('summary').click()
  await expect(lesson.locator('textarea').first()).toHaveValue('My explanation for question 1')
  await expect(lesson.getByRole('checkbox')).toBeChecked()
})

test('keyboard reordering, unsaved changes, and module removal preserve lessons', async ({ page }) => {
  await page.getByRole('heading', { name: 'The modern web developer' }).click()
  const first = page.locator('.lesson-row').first()
  await first.focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect(page.locator('.lesson-row').nth(1)).toContainText('Welcome to the web')
  await page.getByRole('button', { name: 'Remove module The foundations', exact: true }).click()
  await expect(page.locator('.lesson-row')).toHaveCount(6)
  await expect(page.getByRole('combobox', { name: 'Module for Welcome to the web', exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Back to my courses', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.getByLabel('Course title', { exact: true })).toBeVisible()
})

test('mobile navigation, theme persistence, and overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.course-card').last()).toHaveCSS('opacity', '1')
  await page.screenshot({ path: '.runtime/studytrack-mobile.png', fullPage: true })
})

test('login modal supports keyboard dismissal and reports backend errors', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"detail":"The email or password is incorrect."}' }))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Email address', { exact: true }).fill('learner@example.com')
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('email or password is incorrect')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('desktop course library screenshot', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 })
  await expect(page.locator('.course-card')).toHaveCount(3)
  await expect(page.locator('.course-card').last()).toHaveCSS('opacity', '1')
  await page.screenshot({ path: '.runtime/studytrack-desktop.png', fullPage: true })
})

test('authenticated import reports skipped videos and saves the organized course', async ({ page }) => {
  const account = { id: 'user-1', name: 'Alex', email: 'alex@example.com' }
  let saved: Record<string, unknown> | null = null
  await page.route('**/api/auth/login', route => route.fulfill({ json: account }))
  await page.route('**/api/courses', async route => {
    if (route.request().method() === 'POST') {
      saved = route.request().postDataJSON() as Record<string, unknown>
      await route.fulfill({ status: 201, json: saved })
    } else await route.fulfill({ json: [] })
  })
  await page.route('**/api/imports/youtube', route => route.fulfill({ json: {
    title: 'A live course fixture', source_urls: ['https://youtu.be/abcdefghijk'],
    warnings: [{ video_id: 'unavailable', title: 'Private lesson', reason: 'Private, deleted, or otherwise unavailable on YouTube.' }],
    videos: [{ id: 'lesson-1', youtube_id: 'abcdefghijk', title: 'Git basics', channel: 'Example teacher', thumbnail: '', duration_seconds: 600, order: 0, module_id: null, progress: 0, actual_seconds: 0, watched_ranges: [], notes: '', challenges: '' }],
  } }))
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Email address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill('example-password')
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your first chapter is waiting' })).toBeVisible()
  await page.getByRole('button', { name: 'Import a course', exact: true }).click()
  await page.getByLabel('YouTube playlist or video links').fill('https://youtu.be/abcdefghijk')
  await page.getByLabel('Target completion date', { exact: true }).fill('2035-01-02')
  await page.getByLabel('Completion time', { exact: true }).fill('18:30')
  await page.getByLabel('Study hours per day', { exact: true }).fill('1.5')
  await page.getByRole('button', { name: 'Import videos', exact: true }).click()
  await expect(page.getByText('Private lesson', { exact: true })).toBeVisible()
  await page.locator('.lesson-quiz summary').click()
  await page.getByRole('radio', { name: 'A snapshot of staged changes', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Mark Git basics complete' }).check()
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'A live course fixture', exact: true })).toBeVisible()
  expect(saved).toMatchObject({ title: 'A live course fixture', is_demo: false, study_goal: { target_at: '2035-01-02T13:00:00.000Z', daily_minutes: 90 } })
  expect(saved).toMatchObject({ videos: [{ quiz_attempt: { quiz_id: 'topic-v1-git', answers: [0, null, null, null, null, null], submitted: false } }] })
  expect(saved).toMatchObject({ videos: [{ manual_completed: true, progress: 100 }] })
})

test('manual completion goal survives import, save, reload, and later editing', async ({ page }) => {
  await page.getByRole('button', { name: 'Import a course', exact: true }).click()
  await page.getByLabel('Target completion date', { exact: true }).fill('2035-01-02')
  await page.getByLabel('Completion time', { exact: true }).fill('18:30')
  await page.getByLabel('Study hours per day', { exact: true }).fill('1.5')
  await page.screenshot({ path: '.runtime/studytrack-import-goal.png', fullPage: true })
  await page.getByRole('button', { name: /Take a sample course/ }).click()
  await expect(page.getByLabel('Target completion date', { exact: true })).toHaveValue('2035-01-02')
  await expect(page.getByLabel('Completion time', { exact: true })).toHaveValue('18:30')
  await expect(page.getByText('Your remaining videos fit this goal.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('heading', { name: 'My web development journey', exact: true }).click()
  await expect(page.getByLabel('Study hours per day', { exact: true })).toHaveValue('1.5')
  await page.getByLabel('Study hours per day', { exact: true }).fill('2')
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.getByRole('heading', { name: 'My web development journey', exact: true }).click()
  await expect(page.getByLabel('Study hours per day', { exact: true })).toHaveValue('2')
  await page.getByLabel('Target completion date', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Save course', exact: true }).first().click()
  await page.reload()
  await page.getByRole('heading', { name: 'My web development journey', exact: true }).click()
  await expect(page.getByLabel('Target completion date', { exact: true })).toHaveValue('')
})

test('past deadlines are blocked and impossible goals get a useful estimate', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2030-01-01T02:30:00Z'))
  await page.getByRole('button', { name: 'Import a course', exact: true }).click()
  await page.getByLabel('Target completion date', { exact: true }).fill('2029-12-31')
  await page.getByRole('button', { name: /Take a sample course/ }).click()
  await expect(page.getByRole('alert')).toContainText('in the future')
  await page.getByLabel('Target completion date', { exact: true }).fill('2030-01-01')
  await page.getByLabel('Completion time', { exact: true }).fill('09:00')
  await page.getByLabel('Study hours per day', { exact: true }).fill('1')
  await page.getByRole('button', { name: /Take a sample course/ }).click()
  await expect(page.getByText('This goal needs more study time.', { exact: true })).toBeVisible()
  await expect(page.getByText(/Even studying continuously cannot fit/)).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
