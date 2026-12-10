# FindIt AI — The Lost & Found Detective

**Tagline:** *"Lost something? Let AI find it."*

FindIt AI is a full-stack, AI-powered Lost & Found recovery platform built for the **PromptWars AI Build Challenge**. It combines multimodal Gemini vision and natural-language understanding, weighted multi-factor matching, withheld-detail ownership verification, automated in-app notifications, privacy-safe messaging, and a guided 9-stage recovery workflow.

---

## Core Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Motion (`motion/react`).
- **Backend:** Express (`server.ts`) mounting Vite middleware in development and serving the production build in `dist/` on Google Cloud Run (`PORT` env var, `/api/health` endpoint, IP rate limiting, strict input & image validation).
- **AI Engine:** Server-side Google Gemini SDK (`@google/genai`, `gemini-4-hydrogen`) for image attribute extraction, semantic match explanations, ownership verification question generation & scoring, and the floating AI Detective Assistant. Includes a clearly labeled **Deterministic Fallback Engine** whenever `GEMINI_API_KEY` is unavailable.
- **Database & Auth:** Firebase Authentication (Google Sign-In) + Cloud Firestore (`firebase-applet-config.json` with explicit `firestoreDatabaseId`), PII-isolated subcollections, and ESLint-verified `firestore.rules` implementing the Eight Pillars of Hardened Rules.
- **Location Explorer:** Interactive approximate-zone SVG map + Haversine geographical proximity calculator + accessible location-list fallback (never exposing private home addresses or exact storage lockers).

---

## Demo Scenarios Included (Clearly Labeled as Demo Mode)

1. **Scenario 1 — High-Confidence Library Match:** Lost black ballistic nylon laptop backpack near Central University Library (`lost_demo_1`) matched with a found black backpack in the same building 45 minutes later (`found_demo_1`) with ownership verified and pickup arranged.
2. **Scenario 2 — Ownership Verification Quiz:** Lost cobalt blue insulated water bottle with a geometric mountain sticker (`lost_demo_2`) matched with a found blue bottle (`found_demo_2`) ready for interactive Q&A against withheld finder details.
3. **Scenario 3 — Mismatch Explanation:** White wireless earbuds case reported in Northgate, Seattle vs. Bellevue 10 days later (`lost_demo_3` vs. `found_demo_3`) — intentionally scored low with explicit distance & date gap explanation.
4. **Duplicate Detection & Admin Moderation:** A duplicate library backpack submission (`lost_demo_4_dup`) is automatically flagged into the Admin Moderation Queue without deleting user data.

---

## Environment Variables

See `.env.example`:

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Recommended | Server-side Google Gemini API key (never exposed to browser). App falls back to clearly labeled deterministic matching when unset. |
| `APP_URL` | Optional | Public URL of the deployed application. |
| `PORT` | Optional | Listening port (`3000` locally, `8080` on Cloud Run). |
| `NODE_ENV` | Optional | `development` or `production`. |

---

## Local Development & Automated Testing

```bash
# Install dependencies
npm install

# Run unit, workflow, and Firestore security invariant tests
npm test

# Lint TypeScript and Firestore security rules
npm run lint
npx eslint firestore.rules

# Start full-stack dev server (port 3000)
npm run dev

# Build production bundle
npm run build
```

---

## Google Cloud Run Deployment

```bash
# 1. Authenticate and set your Google Cloud project
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

# 2. Deploy directly from source using the included Dockerfile
gcloud run deploy findit-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"

# 3. Verify health endpoint on the returned Cloud Run URL
curl https://YOUR_CLOUD_RUN_URL/api/health
```

---

## GitHub Repository Preparation Checklist

- Ensure `.gitignore` excludes `node_modules/`, `dist/`, `.env`, and `.playwright-cli/`.
- Confirm single branch (`main`), public repository visibility, and repository size < 10 MB before submission.

---

## LinkedIn Submission Draft

> Excited to share **FindIt AI — The Lost & Found Detective**, built for the **PromptWars AI Build Challenge**!
>
> **The Problem:** Traditional lost-and-found boards rely on manual browsing, expose personal details, and struggle to prove ownership safely.
>
> **How FindIt AI Solves It:** Users report lost or found belongings with photos, descriptions, approximate zones, and withheld verification details. Powered by **Google Gemini**, **Firebase Authentication**, **Cloud Firestore**, and **Google Cloud Run**, FindIt AI extracts item attributes, computes weighted multi-factor match scores with transparent explanations, generates privacy-safe ownership verification questions, flags duplicates for admin moderation, and guides items through a 9-stage recovery timeline with in-app relay messaging.
>
> Live App: [Insert your Cloud Run URL]
> GitHub Repo: [Insert your public GitHub .git URL]
> #PromptWars #GeminiAI #Firebase #GoogleCloudRun #AI
