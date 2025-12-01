## Authenticity Guard

Fast, production-ready authenticity screening tool for the national internship program. It enforces all ineligibility criteria (non-IIT/IIIT/IIM backgrounds, income under INR 0.8M, no NATS/NAPS exposure, unemployed status, etc.), validates document structure, and cross-checks against curated registry snapshots.

### Repository layout
- `backend/` — FastAPI service (`main.py`) hosting the full policy engine plus sample registries in `data/`.
- `frontend/` — Vite + React + TypeScript UI that collects applicant data, uploads Aadhaar/passport/education certificates, and visualizes verification results.
- `docs/` — Extended rule description (see `docs/VERIFICATION_RULES.md`).

### Prerequisites
- Python 3.11+
- Node.js 18+
- npm (comes with Node)

### Backend setup (FastAPI)
1. `cd backend`
2. `python -m venv .venv`
3. `.\.venv\Scripts\activate`
4. `pip install -r requirements.txt`
5. `uvicorn main:app --reload`

The API listens on `http://127.0.0.1:8000` (keep default port 8000 as requested). Endpoints:
- `GET /health`
- `GET /reference-stats`
- `POST /verify` — accepts the payload defined in `backend/main.py` and returns detailed eligibility output.

### Frontend setup (React + Vite)
1. Open a new terminal.
2. `cd frontend`
3. `npm install`
4. `npm run dev`

Frontend runs at `http://localhost:5173`. To connect to a remote API, create `.env` with `VITE_API_URL=https://your-domain`.

### How it works
- `backend/main.py` loads `reference_profiles.json` and `document_registry.json`, then applies:
  - institute/qualification blacklists (IITs, IIMs, IIITs, NIDs, NLUs, IISERs, CA/CMA/CS/MBBS/MBA, etc.)
  - income ceiling of INR 0.8M and unemployment requirement
  - national/apprenticeship scheme checks (NATS, NAPS, Skill Missions, Startup India Seed, etc.)
  - Aadhaar/Passport/Education/Income certificate pattern and registry validation with fraud/watchlist flags
  - Certified income reconciliation (`INC-STATE-YYYY-###` identifiers) vs. declared income with tolerance checks
  - Criminal record/risk feeds from the reference snapshot to immediately reject tainted applicants
  - cross-reference with curated profiles to surface prior schemes, employment, or blacklist status
  - risk scoring plus eligibility boolean plus structured analytics (`analysis_metrics`, `checks_summary`)
- React UI gathers form inputs, enforces mandatory documents, and displays document intelligence, policy violations, and reference matches in a decision console that can be embedded into any portal.
- Two auto-fill buttons showcase (a) a compliant applicant and (b) a disqualified profile with criminal/watchlist and income breaches for quick demos.
- Recruiters can click “Download analytics CSV” to trigger the new `/export-analytics` endpoint, which regenerates the verification server-side and streams a signed CSV for audit uploads.

### Sample data
- `backend/data/reference_profiles.json` — 20 synthetic applicants (mix of compliant and non-compliant).
- `backend/data/document_registry.json` — Aadhaar/passport/education/income certificate registries, watchlists, and blacklists.

Update those files with official feeds for production deployment.

### Integration tips
- Embed the frontend as an iFrame or micro-frontend (build via `npm run build`). It consumes only REST endpoints, so it can plug into the main website with minimal cross-dependency.
- The backend exposes clean JSON plus an export endpoint; integrate with the larger system via HTTP or wrap `main.py` in serverless containers as needed. Use `/export-analytics` when you need a tamper-proof CSV for automated onboarding flows.

### Testing checklist
- Submit the provided “Autofill sample data” from the UI to see a green path.
- Exercise invalid cases (IIT/IIM entries, high income, missing documents) to see the red flags and risk score climb.
- Monitor backend logs for validation errors—Pydantic ensures malformed payloads are rejected upfront.

