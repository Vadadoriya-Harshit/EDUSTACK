# EduStack v2 — AI-Powered, Role-Based E-Learning Platform

MERN e-learning platform for **students, instructors and administrators** with live classes (WebRTC), a **Gemini AI tutor** that cites course material, server-graded quizzes, QR-verified certificates, analytics and an admin console.

![Landing](docs/screenshots/landing-light.png)

## What's new in Release 3
**Uploads, not links.** Avatars, course thumbnails, lesson videos/audio/PDF/slides and assignment work are all uploaded (drag & drop, live progress, preview). Files are validated by their real content, stored on disk (mount a volume) and streamed with seek support.
**Pro live classroom.** Green-room lobby (camera/mic preview, device picker) · gallery, speaker and pin/spotlight layouts with active-speaker highlight · **screen sharing** · in-class chat with **emoji picker** and floating **reactions** · **raise hand** · camera-off tiles show the **profile photo or initial letter** · host/co-host controls: **mute, ask-to-unmute, camera off, remove, mute-all + lock**, chat/share/reaction switches · optional live **captions** · **auto-recording**: the class is recorded in the host's browser, streamed to the server in chunks, and when you press *End class* it appears as a lesson in the course (with its transcript).
**AI Assistant.** A general assistant for *any* question (study, code, writing, careers, how-to): saved chat history, 6 modes (General, Study buddy, Coding mentor, Writing coach, Mock interview, Explain simply), optional course context with citations, reply language (Hindi, Gujarati…), **photo questions**, voice input and read-aloud, floating widget on every page.
**More AI.** Auto-transcribe uploaded videos & recordings · AI class summary (key points, action items, questions) and quiz from a live class · AI learning path from the catalogue · daily AI practice · notes improver · summaries in other languages · AI course designer (syllabus + lesson plan) · AI grading suggestion for submissions.

## What's new in Release 2
**Engagement:** XP, levels, daily streaks, 12 badges and a weekly/all-time leaderboard · course reviews & ratings with instructor replies · per-lesson notes · instructor announcements (in-app + optional e-mail).
**AI study tools:** flashcards, one-click lesson summaries, and "Explain my mistake" after quizzes — on top of the cited tutor, quiz generator and study plans.
**Instructor insights:** lesson-completion funnel and hardest-question analysis per course.
**Productivity:** calendar of live classes & deadlines with `.ics` export · global command palette (`Ctrl/⌘ + K`) · installable PWA with offline app shell.
**Security & ops:** optional two-factor authentication (TOTP, replay-protected) · request IDs · one-command HTTPS deployment, nightly backups, Render/Vercel blueprints — see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Highlights
- **AI (Google Gemini):** streaming tutor grounded in course content (BM25 retrieval + citations), AI quiz generator (reviewed before saving), study plans, recommendations, explainable at-risk learner detection.
- **Roles:** Student · Instructor · Admin — enforced server-side on every route, each with its own dashboard.
- **Learning:** lessons, timed quizzes with attempt limits, assignments & grading, live classes with automatic attendance, community chat, certificates with public verification (`/verify/:id`).
- **Operations:** roster export (CSV / Excel / PDF), user & course moderation, audit log, system-health page, Stripe checkout (INR), notifications.
- **Design:** "Aurora" design system, light/dark themes, responsive down to phones, skeleton/empty/error states, toasts, confirm dialogs.
- **Security:** httpOnly cookie sessions with revocation, CSRF header, Joi validation, NoSQL-injection stripping, rate limits, Helmet, hashed OTPs, no hardcoded credentials.

## Quick start

### Deploy
See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — single-VPS with auto-HTTPS (`docker-compose.prod.yml`), Render + Vercel + Atlas (`render.yaml`), or local demo.

### Docker (one command)
```bash
cp server/.env.example server/.env      # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (+ optional keys)
docker compose up --build               # → http://localhost:8080
```

### Local development
```bash
# terminal 1
cd server && cp .env.example .env && npm install && npm run dev      # API on :4000
# terminal 2
cd client && npm install && npm run dev                              # app on :5173 (proxies /api)
```
Sign in as the admin from `.env`. Register an instructor → create & publish a course → register a student to enrol.
Uploaded files go to `server/uploads` (override with `UPLOAD_DIR`). Install **ffmpeg** to make class recordings seekable (the Docker image includes it). Add `GEMINI_API_KEY` to enable the AI features (everything else works without it). Press `Ctrl/⌘ + K` anywhere for the command palette.

### Tests
```bash
cd server && npm test      # Jest + Supertest + in-memory MongoDB (42 tests)
```
> The test suite and the Gemini / Stripe / e-mail / WebRTC integrations need to be run in your own environment with real credentials. See *Verification status* below.

## Project layout
```
server/   Express API  (src/config · middleware · models · services · modules/{auth,users,courses,learning,payments,chat,ai,analytics,admin})
client/   React + Vite SPA (src/components · lib · pages/{student,instructor,admin})
docs/     Final presentation (.pptx) and screenshots
legacy/   Original v1 code kept for reference (server-v1, client-v1)
```

## API overview (112 endpoints, all under `/api`)
`auth` register · verify-otp · login · logout · forgot · reset-password · change-password · me
`courses` catalogue (search/filter/sort/paginate) · CRUD · lessons · quizzes (+submit/attempts) · enroll · roster · assignments · live · attendance · certificate · export
`ai` tutor (SSE) · generate-quiz · flashcards · summary · explain · study-plan · recommendations · at-risk · nudge
`admin` stats · users · courses · activity · system · export/users.csv
`analytics` student · instructor · calendar (+ `.ics`)   `gamification` me · leaderboard   `notes` CRUD   `engage` reviews · announcements · insights
`payments` checkout · confirm   `chat` history (+ Socket.IO)
`uploads` POST ?purpose=avatar|thumbnail|lesson|attachment|submission|chat   `assistant` chats CRUD · messages (SSE) · regenerate
`courses/:id/live/:liveId/recording` chunk · finalize · status   `ai/live/…` summary · quiz   `ai` learning-path · practice · notes/enhance · outline · submission feedback · transcribe
Live classes use Socket.IO events `live:*` (see `server/src/socket.js` and `server/src/utils/liveRoom.js`).
Health probes: `GET /health`, `GET /ready`.

## Migrating v1 data
`cd server && npm run migrate:v1 -- --dry-run` then without the flag. Old collections are left untouched as a backup.

## Verification status (honest summary)
**Release 3, verified by running it:** the live-room rules (23 permission checks) were executed directly; the **live classroom was tested end-to-end in three real Chromium browsers** with fake camera/mic (WebRTC video decoding between peers, profile-photo and letter avatars, chat + emoji, hand raise, mic lock, screen share, removal, recording chunks uploaded during the class and finalised on *End class*); a recorded file was probed (VP8 + Opus, 1280×720) and remuxed to a seekable file with ffmpeg; the file sniffer was run against real WebM/MP4/PNG/JPG/PDF files and rejected SVG/HTML/exe-as-PNG; and the new UI (assistant streaming, uploads with progress, lesson viewers, AI cards, grading modal) was driven in a browser. That harness found and fixed two real bugs (camera tracks stopped on lobby→room, and a React StrictMode double-mount).
**Release 3, not verifiable here:** the real Socket.IO server file (`socket.js`) and the Jest suite (no npm registry), and live Gemini calls, so AI transcription/assistant/summary use the documented SDK calls but have **not** been run against Gemini. Browser speech captions and screen capture need a real desktop Chrome/Edge.
Done during development: all server files syntax-checked; BM25 retrieval and risk-score logic executed on sample data; the whole client bundled without errors, rendered in headless Chromium against a mock API, and the AI-tutor streaming, quiz flow and responsive layout were exercised (this found and fixed two UI defects).
**Not yet run:** the Jest suite against MongoDB, and live calls to Gemini, Stripe, e-mail and multi-party WebRTC (no network or credentials were available). Run `npm test` and a smoke test with your keys before deploying. The pure logic added in this release (TOTP against the RFC 6238 vectors, XP/streak/badge rules, iCalendar output) was executed directly and passed. Mesh WebRTC suits small classes (~6–8); use an SFU for larger ones.

## Environment
See `server/.env.example`. Required: `MONGO_URI`, `JWT_SECRET` (≥32 chars). Optional: `ADMIN_EMAIL`/`ADMIN_PASSWORD`, `GEMINI_API_KEY`, `RESEND_API_KEY` or SMTP (`EMAIL_USER`/`EMAIL_PASS`), `STRIPE_SECRET_KEY`, `IMAGEKIT_*`, `CLIENT_ORIGINS`.
