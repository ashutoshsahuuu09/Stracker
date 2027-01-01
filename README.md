# StudyTrack

A responsive learning workspace for turning YouTube playlists and individual videos into organized courses. React + Vite + TypeScript, Tailwind CSS, Framer Motion, FastAPI, MongoDB, and JWT sessions.

## Phase status

**Available: course import and organization, manual completion, topic quizzes, Dashboard, Learning path, Study sheet, and Rewards.**

Available now:

- Course library with search, sorting, grid/list views, and status filters.
- Public/unlisted YouTube playlist or multiple-video imports, with metadata, durations, source order, pagination beyond 50 videos, and explicit skipped-video notices.
- Course titles/descriptions, lesson reordering, removal with undo, editable modules, and module assignment.
- Split long videos into study lessons using a chosen length or custom timestamps. Preview and name each part, then use **Save course**. Parts link to their start time in the original video and show the end time to stop at; they have separate completion and notes. Total duration and existing completion carry over, with existing notes, challenges, and quiz answers kept on the first part. Undo reverses the split before saving. Save the split before dividing its parts again or removing individual parts.
- Manual lesson completion checkboxes with crossed-out completed titles, a live duration-weighted course percentage, and completed-lesson counts. Use **Save course** to persist completion. Unchecking reverses completion without changing measured watch time, notes, or quiz answers. Course cards and status filters reflect saved progress.
- OpenAI topic quizzes below each video: generate exactly 10 multiple-choice questions with four options, answer explanations, scoring, and retries. Course and lesson titles plus optional topic notes guide generation; videos are not watched or transcribed. Questions and answers persist with **Save course**. Previously saved six-question quizzes and written self-checks remain available until replaced.
- Keyboard reordering (focus a lesson and press Alt + Up/Down), accessible form labels, focus-contained dialogs, loading skeletons, and unsaved-change protection.
- Responsive light/dark interface and reduced-motion support.
- Account registration/login using Argon2 password hashes and JWTs in HttpOnly cookies; revocable sessions; per-account MongoDB course storage; origin checks; import/auth throttling.
- Optimistic revisions to reject stale saves; organizer changes preserve existing progress and notes.
- Clearly labeled local demo with synthetic lesson metadata. It needs neither a backend nor a YouTube key. Demo data stays separate from real accounts.

Feature status:

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Import and data models | Implemented; frontend verified; backend runtime verification blocked locally |
| 2 | Timeline planner, scheduling, rescheduling | Not implemented; completion goals and feasibility estimates are available |
| 3 | Manual lesson completion; automatic watched-segment tracking, IFrame Player API | Manual checkboxes available; automatic tracking planned |
| 4 | Ordered learning path with module labels and completion controls | Implemented using accessible native controls |
| 5 | Editable study sheet, CSV export, dashboard | Implemented |
| 6 | Points, milestone badges, personal completion certificates | Implemented from current saved progress |

All four workspace screens are enabled. Progress is self-reported through manual lesson completion. Automatic watch tracking and calendar scheduling remain unimplemented. No streaks or attendance claims are inferred from course edit dates.

## Workspace screens

- **Dashboard:** duration-weighted overall progress, completed lessons/courses, remaining video time, learning points, course progress, saved deadlines, and a shortcut to the next unfinished lesson.
- **Learning path:** lessons stay in course order with module labels, completed/current states, video and quiz links, and completion checkboxes that save immediately. Use Organize lessons to change ordering or modules.
- **Study sheet:** select a course, edit per-lesson notes and challenges, mark completion, search/filter rows, and export visible rows as CSV. Use Save study sheet to persist edits. Navigation prompts before discarding unsaved work. Exports include current unsaved edits; spreadsheet formula prefixes are escaped.
- **Rewards:** 10 points per completed lesson, 5 per currently perfect submitted topic quiz, and 100 per completed course. Six milestone badges follow current saved progress. Resetting quizzes, undoing completion, or removing lessons recalculates points, preventing repeat-toggle point farming. Written self-checks do not earn quiz points.
- **Certificates:** completed courses can download a printable HTML certificate. Open the file and use the browser print dialog to save as PDF. These are personal records of self-reported completion, not accredited qualifications. Sample-course certificates are labeled accordingly.

Local workspaces persist in browser storage. Signed-in workspaces save to the account API. The study-sheet endpoint edits only notes, challenges, and optional manual completion, preserving video metadata, quiz attempts, and measured watch history. All updates use the course revision to reject stale account edits.

## Enable AI quizzes

Add `OPENAI_API_KEY` to `backend/.env` and restart FastAPI. Keep this key on the server; never use a `VITE_` variable. `OPENAI_QUIZ_MODEL` defaults to `gpt-6.1-terra` and can be set to another available model supporting the Responses API and structured outputs. OpenAI API access and billing are separate from the ChatGPT subscription; see the [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart).

Sign in, open a course, expand a lesson's **AI topic quiz**, and choose **Generate 10 questions**. Add optional topic notes for precise coverage, especially for split videos or vague titles. Only the course title, lesson title, and entered topic notes are sent to OpenAI. Use **Save course** to keep the questions and answers. Reopening saved questions makes no generation request. Generating replacement questions asks before clearing an existing attempt; errors keep the current quiz.

The backend uses the [Responses API with strict structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), disables response storage, validates exactly 10 distinct questions and four distinct choices per question, and limits generation to 20 requests per signed-in user per five minutes. Incomplete outputs, refusals, timeouts, missing configuration, and provider errors return actionable errors. AI explanations should still be checked against study material. Tests use mocked provider responses; they do not make paid API calls.

## Prerequisites

- Node.js 22.15+ (Node 22.18+ recommended for native TypeScript test support), npm.
- Python 3.11+ for the API and backend tests.
- MongoDB 7+ running locally or a MongoDB Atlas connection string.
- Google Chrome for the configured Playwright browser checks, or install it using `npx playwright install chrome`.
- A Google Cloud project with **YouTube Data API v3** enabled for live imports.

## Run the frontend

From the project root:

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

Open **http://127.0.0.1:5173**. On macOS/Linux, use `npm` instead of `npm.cmd` and `cp` instead of `Copy-Item`. The UI can be reviewed in demo mode without the API. Select **Import a course → Take a sample course for a spin** to exercise the complete organizer flow.

Vite proxies `/api` to `http://127.0.0.1:8000`. Keep `VITE_API_BASE_URL` empty for local development. Do not use `localhost` on one side and `127.0.0.1` on the other when configuring a direct API connection; cookies are host-specific.

## Run the backend

From the project root on Windows:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
Copy-Item backend/.env.example backend/.env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set `JWT_SECRET` in `backend/.env` to the generated value. Set `YOUTUBE_API_KEY` there, and configure `MONGODB_URI` and `MONGODB_DATABASE` if necessary. The server deliberately rejects the example JWT secret. Start MongoDB before the API.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.asgi:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

On macOS/Linux:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env
# Edit backend/.env as described above.
.venv/bin/python -m uvicorn app.asgi:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Health: http://127.0.0.1:8000/api/health. API documentation: http://127.0.0.1:8000/docs.

Then sign up in the frontend, import links, organize the lessons, and save. Reload to confirm persistence. Creating an account does not upload your demo data.

## YouTube behavior

- Accepts `youtube.com/watch`, `/playlist`, `/shorts`, `/embed`, `/live`, and `youtu.be` URLs.
- A single URL containing `list=` imports the playlist. To import individual watch links copied from a playlist, remove their `list=` parameters.
- Accepts one playlist OR up to 200 video links per import. Links may be separated by newlines, spaces, or commas.
- Follows `nextPageToken` and fetches video details in batches of 50. Keeps the original playlist order even when YouTube returns metadata in a different order. Repeated playlist entries remain separate lessons; duplicate individually pasted links are skipped with a notice.
- Skips unavailable/private/deleted videos, embedding-disabled videos, live/upcoming streams, and videos without a usable duration. Every skip is reported.
- By default, playlists over 2,000 entries are explicitly rejected rather than silently truncated. Configure `MAX_IMPORT_VIDEOS` (up to 5,000) as needed. Long imports are processed synchronously on a worker thread; a background-job queue can be introduced if large imports need durable retries.
- YouTube can omit inaccessible items entirely. Notices can only identify items exposed in the playlist response; region/age restrictions may still prevent playback later.
- The browser never receives the Data API key. Requests go only to fixed Google API endpoints. No audio/video downloads are performed.
- Restrict your server key to the YouTube Data API and, in a hosted environment, the backend's outbound IP addresses. Do not configure a browser-referrer key for server requests.

Reference: [playlistItems.list pagination](https://developers.google.com/youtube/data/docs/playlistItems/list), [video metadata](https://developers.google.com/youtube/data/docs/videos/list).

## Tests

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
.\.venv\Scripts\python.exe -m pytest -c backend/pytest.ini backend/tests
```

- Core tests cover reorder boundaries, identity/progress preservation, order normalization, duration formatting, and duration-weighted progress.
- Browser checks cover sample import, module assignment, reorder/remove/undo, persistence, filters/search, keyboard use, unsaved drafts, mobile overflow/navigation, theme persistence, login errors, and a mocked authenticated import/save flow.
- Backend tests use mocked YouTube HTTP responses and an isolated `mongomock` database. They cover pagination over 50 videos, batch limits, order preservation, unavailable videos, malformed links, duplicates, quotas, missing API configuration, authentication, session revocation, ownership, revisions, module references, and progress preservation. They do not contact YouTube or your real database.

For environments that block even localhost connections, run browser checks against the built artifact with local request fixtures:

```powershell
npm.cmd run build
$env:E2E_OFFLINE = '1'
npm.cmd run test:e2e
Remove-Item Env:E2E_OFFLINE
```

This opens the actual production React bundle in Chrome and supplies assets through Playwright. It tests browser behavior, not live network integration. The normal browser suite also mocks API requests to remain deterministic.

### Verification on the implementation machine

Frontend production build and core checks pass. Browser checks cover the four workspace screens alongside the existing import/editor flows. Browser tests used the offline production-artifact fixtures described above. Screenshots are recorded as `.runtime/studytrack-desktop.png` and `.runtime/studytrack-mobile.png`; test results are in `test-results/` (all ignored by Git). The environment has Node 22.15 and MongoDB, but no working Python installation. Network policy blocks npm downloads and localhost connections. Existing local JavaScript dependencies were used to build and test; `package-lock.json` records their versions.

**Backend tests and a live YouTube/MongoDB integration run remain unverified here.** Install Python, configure the server environment, and run the backend commands above before approving the live import foundation. A YouTube API key was not supplied or generated.

## Architecture and data

### System Architecture

```mermaid
flowchart LR
    Browser["Browser (React + Vite + TypeScript)"]
    Demo["Local Demo Storage (No Backend Required)"]
    Proxy["Vite /api Proxy (Dev)"]
    API["FastAPI Backend (backend/app/main.py)"]
    YT["YouTube Data API v3"]
    DB[("MongoDB")]

    Browser -->|"Demo mode"| Demo
    Browser -->|"Credentialed requests (HttpOnly JWT)"| Proxy
    Proxy --> API
    API -->|"playlistItems.list & videos.list"| YT
    API -->|"users, courses, sessions, rate_limits"| DB
```

### YouTube Import Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as React App
    participant API as FastAPI (/api/imports/youtube)
    participant YT as YouTube Data API v3

    User->>UI: Paste playlist or up to 200 video URLs
    UI->>API: POST /api/imports/youtube
    API->>API: Parse URLs & check rate limits
    alt Playlist URL (list=)
        loop Paginate with nextPageToken
            API->>YT: playlistItems.list (max 50/page)
            YT-->>API: Video IDs in playlist order
        end
    end
    loop Batch 50 video IDs
        API->>YT: videos.list (contentDetails, snippet, status)
        YT-->>API: Metadata & durations
    end
    API->>API: Filter unavailable/live/unembeddable & preserve order
    API-->>UI: Import preview + skipped-video notices
```

### Data Model

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ COURSES : "owns"
    COURSES ||--|{ MODULES : "embeds"
    COURSES ||--|{ LESSONS : "embeds"

    USERS {
        string id PK
        string email UK
        string password_hash
    }
    SESSIONS {
        string id PK
        string user_id FK
        datetime expires_at
    }
    COURSES {
        string id PK
        string owner_id FK
        int revision
        datetime updated_at
    }
    MODULES {
        string id
        string title
    }
    LESSONS {
        string id
        string video_id
        int order
    }
```

```text
src/
  App.tsx        Application shell, course library, importer, editor, account UI
  WorkspacePages.tsx  Dashboard, Learning path, Study sheet, Rewards
  workspace.ts   Progress/reward derivation, CSV and certificate exports
  workspace.css  Workspace layouts and responsive screen styles
  core.ts        Pure course ordering/progress/duration helpers
  lib.ts         Credentialed API client
  demo.ts        Synthetic demo fixtures and browser storage
  types.ts       Frontend model contracts
  styles.css     Tailwind entry point, responsive styles, themes, motion rules
backend/app/
  asgi.py        Configured ASGI entry point
  main.py        Routes, auth/session handling, MongoDB persistence
  config.py      Server-only environment configuration
  models.py      Validated import/course models and future-phase contracts
  youtube.py     URL parsing, pagination, metadata joining, import notices
backend/tests/   API and importer tests
tests/           Core and Playwright browser tests
```

MongoDB collections: `users` (unique normalized email and ID), `courses` (unique ID, owner and update-time index), `sessions` (expiring/revocable JWT session IDs), and `rate_limits` (TTL buckets). Course documents embed ordered lessons/modules. Separate stable lesson IDs allow repeated YouTube videos and keep notes/progress attached during reordering. The `revision` field guards concurrent edits.

Live API endpoints:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Database health and configuration state |
| POST | `/api/auth/register` | Create an account and session |
| POST | `/api/auth/login` | Start an HttpOnly JWT session |
| GET | `/api/auth/me` | Current account |
| POST | `/api/auth/logout` | Revoke and clear the current session |
| POST | `/api/imports/youtube` | Fetch an import preview |
| GET / POST | `/api/courses` | List/create your courses |
| GET / PUT | `/api/courses/{id}` | Read/update your course |
| PUT | `/api/courses/{id}/study-sheet` | Save notes, challenges, and manual completion with ownership/revision checks |

For deployment, serve the frontend and `/api` on the same HTTPS origin, set `COOKIE_SECURE=true`, use a private/authenticated MongoDB deployment, set explicit allowed origins, and store secrets in the hosting platform's secret manager. Configure proxy request-size limits and a provider-wide quota budget before exposing unrestricted public signup. There is no password-reset/email-verification flow in phase 1.
