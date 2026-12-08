# The Lost & Found Detective

An AI-powered campus lost-and-found platform built with **Node.js 20**, **Express**, **MongoDB (Mongoose 2dsphere)**, **React (Vite) + Tailwind CSS**, and **Google Gemini** (`@google/genai` with structured JSON `responseSchema`).

## Multi-Agent Architecture

1. **Agent 1 — Vision Agent (`server/agents/visionAgent.js`)**
   - Extracts `colors[]`, `brand`, `category`, `ocrText[]`, `publicDescription`, and `hiddenFeatures[]` from found-item photos.
   - Deliberately omits `hiddenFeatures` (stickers, scratches, engravings, serial fragments) from `publicDescription` and marks them `select: false` in MongoDB.
2. **Agent 2 — Spatiotemporal Agent (`server/agents/spatiotemporalAgent.js`)**
   - Runs a MongoDB `$geoNear` aggregation on the `2dsphere` index (`location`) within configurable `radiusMeters` and `windowDays` (default 7 days), stripping `visualData.hiddenFeatures`.
3. **Agent 3 — Matchmaker Agent (`server/agents/matchmakerAgent.js`)**
   - Deterministic weighted scorer:
     `total = 0.4 * visualAttributeSimilarity + 0.4 * textOcrMatch + 0.2 * categoryZoneOverlap`
   - Filters candidates by `MIN_MATCH_THRESHOLD` and ranks descending.
4. **Agent 4 — Verification Agent (`server/agents/verificationAgent.js`)**
   - Generates 2–3 open-ended, non-leading ownership questions targeting features *not* disclosed in the lost report, storing `expectedVectors` server-side only.
5. **Agent 5 — Handoff Agent (`server/agents/handoffAgent.js`)**
   - Semantically evaluates claimer answers with a **50% pass threshold**.
   - Locks claims for **15 minutes** after **5 failed attempts**.
   - On pass, signs a short-lived single-use JWT (`jti` stored in DB and marked `usedAt` on redemption) and generates a QR code data URL.

## Environment Variables (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `8080` | HTTP port (`process.env.PORT` for Cloud Run) |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `MONGO_URI` | Yes | — | MongoDB connection string |
| `JWT_SECRET` | Yes | — | Secret key (>= 16 chars) for auth and handoff JWTs |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model passed to `@google/genai` |
| `CORS_ORIGIN` | No | `*` | Comma-separated CORS allowlist (e.g. `http://localhost:5173`) |
| `MIN_MATCH_THRESHOLD` | No | `0.60` | Minimum matchmaker score (0–1) |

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

### 3. Tests
All Gemini SDK calls are mocked in tests (no external API calls):
```bash
cd server
npm test
```

### 4. Production Client Build
```bash
cd client
npm run build
```

## API Endpoints

- `GET /health` — Health check
- `POST /api/auth/register` — Create user account
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Current user profile (JWT)
- `GET /api/items` — List public lost/found items (never returns `hiddenFeatures`)
- `GET /api/items/:id` — Get single public item
- `POST /api/items/found` — Upload photo + metadata (`multipart/form-data`, JWT)
- `POST /api/items/lost` — Report lost item + run Agents 2 & 3 (JWT)
- `GET /api/items/:id/matches` — Re-run Agents 2 & 3 for a lost item (JWT)
- `POST /api/claims/initiate` — Generate Agent 4 verification quiz (JWT, rate-limited)
- `POST /api/claims/:claimId/submit` — Grade answers with Agent 5 & issue QR token on >=50% pass (JWT, rate-limited)
- `POST /api/claims/redeem` — Redeem single-use handoff JWT QR token (JWT, rate-limited)

## Deploying to Google Cloud Run

```bash
# 1. Build and push container image
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/lost-and-found-detective

# 2. Deploy to Cloud Run
gcloud run deploy lost-and-found-detective \
  --image gcr.io/YOUR_PROJECT_ID/lost-and-found-detective \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash,MIN_MATCH_THRESHOLD=0.60,CORS_ORIGIN=https://YOUR_SERVICE_URL" \
  --set-secrets "MONGO_URI=MONGO_URI:latest,JWT_SECRET=JWT_SECRET:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
```
