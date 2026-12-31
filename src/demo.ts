import type { Course, Video } from './types'

function videos(prefix: string, titles: string[], minutes: number[], channel: string): Video[] {
  return titles.map((title, index) => ({
    id: `${prefix}-${index}`, youtube_id: `demo${String(index).padStart(7, '0')}`, title,
    thumbnail: '', channel, duration_seconds: minutes[index] * 60, order: index,
    module_id: index < 3 ? `${prefix}-foundations` : `${prefix}-practice`, progress: 0,
    actual_seconds: 0, watched_ranges: [], notes: '', challenges: '',
  }))
}
export function demoCourses(): Course[] {
  return [
    { id: 'demo-web', title: 'The modern web developer', description: 'From your first component to a thoughtful, responsive interface.', palette: 'mint' as const,
      videos: videos('web', ['Welcome to the web', 'HTML: give your ideas structure', 'CSS fundamentals & layouts', 'JavaScript essentials', 'Your first React component', 'Build a responsive project'], [12, 28, 42, 55, 35, 48], 'StudyTrack Studio') },
    { id: 'demo-design', title: 'UI design, from the ground up', description: 'Build your eye for beautiful, useful digital experiences.', palette: 'lavender' as const,
      videos: videos('design', ['Thinking like a designer', 'The art of visual hierarchy', 'Colour & typography', 'Working with components', 'Designing for small screens', 'Your first design system'], [14, 24, 32, 26, 38, 46], 'StudyTrack Studio') },
    { id: 'demo-python', title: 'Python for curious minds', description: 'Small steps into programming, problem solving, and possibility.', palette: 'peach' as const,
      videos: videos('python', ['Hello, Python', 'Variables & data types', 'Making decisions with code', 'Loops & patterns', 'Functions that do the work', 'Build a tiny useful tool'], [10, 25, 34, 30, 41, 40], 'StudyTrack Studio') },
  ].map((course) => ({ ...course, modules: [
    { id: `${course.videos[0].id.split('-')[0]}-foundations`, title: 'The foundations' },
    { id: `${course.videos[0].id.split('-')[0]}-practice`, title: 'Put it into practice' },
  ], source_urls: [], is_demo: true, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', revision: 1 }))
}

const storageKey = 'studytrack.demo.courses.v1'
export function loadDemo(): Course[] {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return demoCourses()
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed) || !parsed.every(c => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.videos) && Array.isArray(c.modules))) return demoCourses()
    return parsed as Course[]
  } catch { return demoCourses() }
}
export function saveDemo(courses: Course[]) { localStorage.setItem(storageKey, JSON.stringify(courses)) }
