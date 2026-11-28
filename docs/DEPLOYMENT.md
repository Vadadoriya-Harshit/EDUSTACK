# EduStack — Deployment Guide

Pick one path. All three use the same container images and the same environment variables.

| Path | Best for | Effort |
|---|---|---|
| **A. Single VPS + Docker + auto-HTTPS** | Full control, cheapest at scale | ~15 min |
| **B. Render (API) + Vercel/Netlify (web) + MongoDB Atlas** | No servers to manage, free tiers | ~20 min |
| **C. Local / LAN demo** | College demo, evaluation | ~5 min |

## 0. Before you deploy (all paths)
1. **Secrets** — generate a JWT secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
2. **Admin** — set `ADMIN_EMAIL` and a long unique `ADMIN_PASSWORD`. The first admin is created at start-up (only if none exists). Turn on 2FA for it in *Settings → Security*.
3. **Optional integrations** (everything works without them, the feature just reports "not configured"):
   `GEMINI_API_KEY` (AI), `RESEND_API_KEY` *or* `EMAIL_USER`/`EMAIL_PASS` (OTP and announcement e-mail), `STRIPE_SECRET_KEY` (paid courses), `IMAGEKIT_*` (video/file upload).
4. **E-mail is required for sign-up** in production: OTP codes are only printed to the console in development.

## A. Single VPS (Ubuntu 22.04+, 1 vCPU / 2 GB is enough to start)
```bash
curl -fsSL https://get.docker.com | sh
git clone <your-repo> edustack && cd edustack
cp server/.env.example server/.env          # edit: JWT_SECRET, ADMIN_*, keys
export DOMAIN=learn.example.com             # DNS A record must already point to this server
docker compose -f docker-compose.prod.yml up -d --build
```
What you get: Caddy with automatic Let's Encrypt HTTPS, Nginx serving the SPA and proxying `/api` + WebSockets, the API, MongoDB with a persistent volume, and a **nightly `mongodump` backup (14 days kept) in `./backups`**.
Update: `git pull && docker compose -f docker-compose.prod.yml up -d --build`.
Restore: `docker compose exec -T mongo mongorestore --archive --gzip --drop < backups/edustack-YYYY-MM-DD.gz`.

## B. Render + Vercel + Atlas
1. **MongoDB Atlas**: create a free M0 cluster, add a database user, allow `0.0.0.0/0` (or Render's outbound IPs), copy the connection string.
2. **API on Render**: *New → Blueprint* → select this repo (`render.yaml`). Set `MONGO_URI`, `CLIENT_ORIGINS` (your web URL), `ADMIN_*`, and any keys. Health check is `/health`.
3. **Web**: on Vercel/Netlify import the `client` folder, set `VITE_API_URL=https://<your-api>.onrender.com`, build command `npm run build`, output `dist`. (`client/vercel.json` already adds the SPA rewrite.) Or deploy the static site with the same `render.yaml`.
4. Put the final web URL into the API's `CLIENT_ORIGINS` and redeploy the API.

> **Cookies across domains.** The session cookie is `httpOnly; Secure; SameSite=None` in production, which works when web and API are on different domains. Some browsers (Safari, Brave) block third-party cookies, so for the most reliable experience put both under one registrable domain, e.g. `app.example.com` and `api.example.com` — then the cookie is first-party.
> Render's free tier sleeps after inactivity; the first request can take ~30 s.

## C. Local demo
```bash
docker compose up --build        # http://localhost:8080
```
Or run without Docker: see the README ("Local development").

## Uploads, recordings and live classes (Release 3)
- **Storage.** Uploads are stored on disk in `UPLOAD_DIR` (default `server/uploads`; `/app/uploads` in Docker, mounted as the `uploads_data` volume, and as a 10 GB disk in `render.yaml`). **Back this directory up** together with MongoDB (the nightly backup service only dumps the database). Limits: `MAX_UPLOAD_MB` (default 300) for lesson files, 5–50 MB for avatars, thumbnails and submissions, and `MAX_RECORDING_MB` (default 1500) per class recording.
- **Reverse proxy limits.** The bundled Nginx and Caddy configs allow 600 MB bodies and long timeouts. If you put another proxy in front, raise `client_max_body_size` / equivalent and disable request buffering for `/api` and `/uploads`.
- **ffmpeg.** The Docker image installs it. Without ffmpeg, recordings still play but may not allow seeking.
- **TURN server (important).** Live classes are peer-to-peer. STUN alone fails for many learners on mobile data or strict firewalls. Run a TURN relay (e.g. coturn) and give the client the credentials at build time: `VITE_ICE_SERVERS='[{"urls":"turn:turn.example.com:3478","username":"user","credential":"pass"}]'`. Without it some participants will see no video.
- **Capacity.** Mesh WebRTC means each person sends video to every other person. The default cap is `LIVE_MAX_PARTICIPANTS=12`; the host's browser also records the class, so use a modern laptop. For larger classes add an SFU (LiveKit, mediasoup) and raise the cap.
- **Recording behaviour.** The host's browser records and uploads a chunk every 10 s; **the host must keep the tab open**. If the host's browser crashes, the instructor can open *Live → Publish partial recording*. Recording and captions are opt-in in the lobby; captions use the browser's speech service (Chrome/Edge).
- **AI Assistant & transcription** need `GEMINI_API_KEY`. Transcribing a long video uploads it to Gemini's Files API and can take several minutes.

## Environment reference
| Variable | Required | Notes |
|---|---|---|
| `MONGO_URI` | yes | `mongodb://…` or Atlas `mongodb+srv://…` |
| `JWT_SECRET` | yes | ≥ 32 chars. Also derives the key that encrypts 2FA secrets — **changing it disables existing 2FA** |
| `CLIENT_ORIGINS` | yes (prod) | Comma-separated browser origins allowed by CORS |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | recommended | Creates the first admin; password ≥ 12 chars |
| `GEMINI_API_KEY` | optional | Enables the AI tutor, quiz generator, flashcards, summaries, study plans |
| `RESEND_API_KEY` or SMTP vars | recommended | OTP and announcement e-mail |
| `STRIPE_SECRET_KEY` | optional | Paid courses (INR) |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB`, `MAX_RECORDING_MB` | optional | Where files are stored and size limits |
| `LIVE_MAX_PARTICIPANTS` | optional | Live class capacity (default 12) |
| `VITE_ICE_SERVERS` (client, build time) | recommended in production | TURN relay for live classes |
| `VITE_API_URL` (client, build time) | only if API is on another origin | Leave empty when using the bundled Nginx/Caddy proxy |

## Post-deploy checklist
- [ ] `GET /health` → `ok`, `GET /ready` → `ready`
- [ ] Sign in as admin → *System health* shows the integrations you configured
- [ ] Register a student (OTP e-mail arrives), enrol in a free course, complete a lesson (XP toast appears)
- [ ] Instructor: create → publish a course, schedule a live class, post an announcement
- [ ] Upload a lesson video and a PDF as an instructor; play both as a student
- [ ] Run a live class with two devices on different networks (tests TURN), share a screen, end the class and confirm the recording appears under Lessons
- [ ] Ask the AI Assistant a question and attach a photo
- [ ] Open the site on a phone; try *Add to Home Screen* (PWA)
- [ ] Enable 2FA on the admin account
- [ ] Backups: confirm a file appears in `./backups` (Path A) or enable Atlas backups (Path B)

## Operating notes
- **Scaling:** the API is stateless (sessions are JWT cookies) except Socket.IO rooms. To run more than one API instance, add the Socket.IO Redis adapter and sticky sessions. Mesh WebRTC suits classes of ~6–8; use an SFU (LiveKit, mediasoup) for larger ones.
- **Logs:** every request has an `X-Request-Id` (also in 5xx JSON bodies as `requestId`) — quote it when debugging.
- **Security:** keep `NODE_ENV=production`; rate limits, Helmet and HSTS (via Caddy) are on by default. Rotate `JWT_SECRET` to sign everyone out.
- **Data retention:** audit log 180 days, notifications 90 days, XP ledger 120 days (MongoDB TTL indexes).
