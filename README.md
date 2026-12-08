# The Lost & Found Detective

An AI-powered campus lost-and-found platform built with **Node.js 20**, **Express**, **MongoDB (Mongoose 2dsphere)**, **React (Vite) + Tailwind CSS**, and **Google Gemini** (`@google/genai` with structured JSON `responseSchema`).

Live repository: https://github.com/reddyharsha11/detective

---

## Key Features

- **Google Sign-In + Email Auth**: One-tap / button **Continue with Google** (verified via `google-auth-library`) alongside email/password registration & login (`jsonwebtoken` + `bcryptjs`).
- **Simple Everyday English UX**: Plain, approachable UI labels and Grade-5 AI question prompts designed for users of any English fluency level, paired with a high-contrast light Neo-Brutalist theme.
- **Branded Pickup Pass (QR + 6-Char Code)**: Passing verification (`>= 50%`) unlocks both a scannable single-use QR pass (with branded PNG download & print layout) and a 6-character alphanumeric pickup code (`15m` expiry).
- **Camera & Image QR Redemption (`/redeem-qr`)**: Finders or campus desks can complete handover using the 6-character code, a live camera QR scanner (`jsqr`), or an uploaded pass PNG.
- **Activity Profile (`/profile`)**: Users can track past lost/found submissions, quiz attempts, lockouts, and active pickup codes.
- **WCAG AA Accessibility**: Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<form>`), explicit `<label>` associations, keyboard focus traps + `Esc` dismissal in modals, `focus-visible` rings, and image alt text controls.

---

## Multi-Agent Architecture

1. **Agent 1 — Vision Agent (`server/agents/visionAgent.js`)**
   - Uses `@google/genai` (`gemini-2.5-flash` with resilient fallback & retry in `server/agents/geminiClient.js`) to extract `colors[]`, `brand`, `category`, `ocrText[]`, `publicDescription`, and `hiddenFeatures[]` from uploaded photos (`<= 5 MB` JPEG/PNG/WEBP).
   - Deliberately omits `hiddenFeatures` (stickers, scratches, engravings, serial fragments) from `publicDescription` and marks them `{ select: false }` in MongoDB.
2. **Agent 2 — Spatiotemporal Agent (`server/agents/spatiotemporalAgent.js`)**
   - Runs a MongoDB `$geoNear` aggregation on the `2dsphere` index (`location`) within configurable `radiusMeters` and `windowDays` (default `500 m` and `±7 days`), projecting out `visualData.hiddenFeatures`.
3. **Agent 3 — Matchmaker Agent (`server/agents/matchmakerAgent.js`)**
   - Deterministic weighted scorer:
     `total = 0.4 * visualAttributeSimilarity + 0.4 * textOcrMatch + 0.2 * categoryZoneOverlap`
   - Normalizes synonyms and filters/ranks candidates against `MIN_MATCH_THRESHOLD`.
4. **Agent 4 — Verification Agent (`server/agents/verificationAgent.js`)**
   - Generates 2–3 open-ended, non-leading ownership questions in plain English targeting private features not disclosed in the lost report, storing `expectedVectors` server-side (`{ select: false }`) and filtering leading tokens.
5. **Agent 5 — Handoff Agent (`server/agents/handoffAgent.js`)**
   - Semantically grades short phrases and simple English answers with a **50% pass threshold**.
   - Locks claims for **15 minutes** after **5 failed attempts**.
   - On pass, issues a signed single-use JWT (`jti`), QR code data URL, and 6-character pickup code (`usedAt` enforced on redemption).

---

## Security & Code Quality Controls

- **Strict Validation**: Every endpoint validates `body`, `query`, and `params` with Zod (`server/middleware/zodValidation.js`).
- **Startup Env Validation**: `server/config/env.js` validates required environment variables at startup using Zod and fails fast if missing.
- **HTTP Hardening**: `helmet` security headers, configurable `CORS_ORIGIN` allowlist, `trust proxy` support, and `express-rate-limit` globally plus stricter `claimLimiter` on `/api/claims/*`.
- **Zero-Leak Enforcement**: `hiddenFeatures` and `expectedVectors` use `{ select: false }` and are stripped by `sanitizeItemPublic` before serialization.
- **Structured Logging**: `server/utils/logger.js` emits structured JSON logs without leaking raw upstream AI errors.

---

## Project Structure

```text
prompt_wars/
├── client/                  # React + Vite + Tailwind Neo-Brutalist frontend
│   ├── public/favicon.svg   # Branded D. SVG favicon
│   └── src/
│       ├── components/      # Navbar, ItemCard, ImageUpload, VerificationQuiz, QrHandoffCard, UI kit
│       ├── pages/           # Dashboard, ReportFound, ReportLost, RedeemQr, Profile
│       └── utils/api.js     # Fetch wrapper surfacing API & Zod validation messages
├── server/                  # Node.js 20 ESM Express API + MongoDB + Gemini agents
│   ├── agents/              # vision, spatiotemporal, matchmaker, verification, handoff, geminiClient
│   ├── config/              # env.js (Zod) & db.js (cached Mongoose connection)
│   ├── controllers/         # authController, itemController, claimController
│   ├── middleware/          # auth, zodValidation, upload, errorHandler
│   ├── models/              # User, Item (2dsphere + compound index), ClaimVerification
│   ├── routes/              # authRoutes, itemRoutes, claimRoutes
│   ├── tests/               # Jest + Supertest suites with @google/genai mocked
│   └── utils/logger.js      # Structured JSON logger
├── vercel.json              # Vercel Services (Beta) routing client + server together
└── Dockerfile               # Container build for Google Cloud Run
```

---

## Environment Variables (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `8080` | HTTP port (`process.env.PORT` for Cloud Run) |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `MONGO_URI` | Yes | — | MongoDB connection string |
| `JWT_SECRET` | Yes | — | Secret key (`>= 16` chars) for auth and handoff JWTs |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model passed to `@google/genai` |
| `CORS_ORIGIN` | No | `*` | Comma-separated CORS allowlist (e.g. `http://localhost:5173`) |
| `MIN_MATCH_THRESHOLD` | No | `0.60` | Minimum matchmaker score (`0`–`1`) |
| `GOOGLE_CLIENT_ID` | No* | `""` | Google OAuth Web Client ID for **Continue with Google** |

*\*Required for Google Sign-In. Add `http://localhost:5173` and your production URL to **Authorized JavaScript origins** in Google Cloud Console. Optionally set `VITE_GOOGLE_CLIENT_ID` in `client/.env.local` for local Vite dev.*

---

## Local Development

### 1. Backend
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

### 2. Frontend
```bash
cd client
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173` and proxies `/api/*` to `http://localhost:8080`.

### 3. Tests (Offline Mocked Suite)
All `@google/genai` SDK calls and database models are mocked in Jest + Supertest (`2` suites, `24` tests):
```bash
cd server
npm test
```

### 4. Production Client Build
```bash
cd client
npm run build
```

---

## API Endpoints

- `GET /health` — Health check
- `GET /api/auth/config` — Public auth config (`googleClientId`)
- `POST /api/auth/register` — Create email/password account
- `POST /api/auth/login` — Authenticate with email/password and receive JWT
- `POST /api/auth/google` — Verify Google ID token (`credential`) and issue app JWT
- `GET /api/auth/me` — Current user profile (JWT)
- `GET /api/auth/activity` — User's submitted items and claim/pickup status (JWT)
- `GET /api/items` — List public lost/found items (never returns `hiddenFeatures`)
- `GET /api/items/:id` — Get single public item
- `POST /api/items/found` — Upload photo + metadata (`multipart/form-data`, JWT)
- `POST /api/items/lost` — Report lost item + run Agents 2 & 3 (JWT)
- `GET /api/items/:id/matches` — Re-run Agents 2 & 3 for a lost item (JWT)
- `POST /api/claims/initiate` — Generate Agent 4 verification quiz (JWT, rate-limited)
- `POST /api/claims/:claimId/submit` — Grade answers with Agent 5 & issue QR token + 6-char pickup code on `>= 50%` pass (JWT, rate-limited)
- `POST /api/claims/redeem` — Redeem single-use QR `token` or 6-character `code` (JWT, rate-limited)

---

## Deployment

### Option A: Vercel (Full-Stack via `vercel.json`)
`vercel.json` configures **Vercel Services (Beta)** to serve `client/` at `/*` (with SPA fallback) and `server/server.js` at `/api/*` and `/health`.
1. Connect the repository to Vercel and add all required environment variables (`MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `MIN_MATCH_THRESHOLD`, `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`).
2. Push to `main` or deploy via `vercel --prod`.

### Option B: Google Cloud Run (`Dockerfile`)
```bash
# 1. Build and push container image
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/lost-and-found-detective

# 2. Deploy to Cloud Run
gcloud run deploy lost-and-found-detective \
  --image gcr.io/YOUR_PROJECT_ID/lost-and-found-detective \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash,MIN_MATCH_THRESHOLD=0.60,CORS_ORIGIN=https://YOUR_SERVICE_URL,GOOGLE_CLIENT_ID=YOUR_CLIENT_ID" \
  --set-secrets "MONGO_URI=MONGO_URI:latest,JWT_SECRET=JWT_SECRET:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
```
