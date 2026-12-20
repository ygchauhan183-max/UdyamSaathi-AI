# UdyamSaathi AI — Your Always-On AI Co-Founder

A mobile-first, bilingual (**English & Hindi**), installable Progressive Web App (PWA) + Flask/SQLAlchemy backend built for first-time entrepreneurs, women founders, and micro-business owners in small-town India.

---

## Architecture & Three-Layer Separation

1. **AI Layer (Server-Side Only — `backend/app/services/ai_service.py`)**
   - Uses the official `google-genai` SDK reading `GEMINI_API_KEY` from `.env` (never exposed to the browser).
   - Includes a clearly labeled **Demo AI Fallback Mode** when `GEMINI_API_KEY` is blank so the app runs cleanly out of the box.
   - Strict guardrails: conversational short steps, 1–2 clarifying questions, explicit unverified labels, no scheme/loan guarantees, and **never** performs financial calculations in prose.
2. **Deterministic Code Layer (`backend/app/services/calculator.py`)**
   - Exact code formulas for unit cost, contribution margin (`₹` and `%`), break-even units & revenue (safely handling `selling_price <= variable_cost_per_unit`), daily ledger totals (`income`, `expense`, `net_balance`), low-stock alerts (`quantity <= reorder_threshold`), and validation confidence score.
3. **Verified Database Layer (`backend/app/models.py` + `backend/seed.py`)**
   - Normalized 14-table relational schema via SQLAlchemy ORM (SQLite locally; switchable to PostgreSQL via `DATABASE_URL`).
   - Government schemes & CSC directory entries store `source_name`, `source_url`, `last_verified_date`, and explicit `data_status` (`verified`, `snapshot`, or `uncertain`).

---

## Folder Structure

```text
Udhyamsathi/
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── run.py
│   ├── seed.py
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   ├── extensions.py
│   │   ├── models.py
│   │   ├── security.py
│   │   ├── routes/
│   │   │   ├── auth.py
│   │   │   ├── chat.py
│   │   │   ├── validate.py
│   │   │   ├── plan.py
│   │   │   ├── schemes.py
│   │   │   ├── run.py
│   │   │   └── privacy.py
│   │   └── services/
│   │       ├── ai_service.py
│   │       ├── calculator.py
│   │       ├── redaction.py
│   │       └── validators.py
│   └── tests/
│       ├── conftest.py
│       ├── test_calculator.py
│       ├── test_redaction.py
│       ├── test_security_idor.py
│       └── test_privacy_cascade.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── public/
    │   ├── manifest.json
    │   ├── sw.js
    │   └── icons/
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── api/client.js
        ├── i18n/translations.js
        ├── utils/speech.js
        ├── components/
        └── tabs/
```

---

## Setup & Run Instructions

### 1. Configure Environment (`.env`)
Copy `.env.example` to `.env` in the repository root and set a strong `SECRET_KEY` (and optional `GEMINI_API_KEY`):

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux**
```bash
cp .env.example .env
```

---

### 2. Backend Setup (Python + Flask + SQLite)

**Windows PowerShell**
```powershell
cd backend
python -m venv .venv
# Or if using uv: uv venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python seed.py
python run.py
```

**Windows CMD**
```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
python seed.py
python run.py
```

**macOS / Linux**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python seed.py
python run.py
```

Backend runs at `http://127.0.0.1:5000` (health check: `GET /api/health`).

---

### 3. Frontend Setup (React + Vite + Tailwind PWA)

Open a second terminal in `frontend/`:

**Windows PowerShell / CMD / macOS / Linux**
```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` and proxies `/api/*` to `http://127.0.0.1:5000`.

---

### 4. Running Automated Tests (`pytest`)

From the `backend/` folder (with virtual environment active):
```bash
pytest -v
```
Tests cover:
- Deterministic unit cost, margin %, and break-even math (including safe handling when `selling_price <= variable_cost_per_unit`).
- Pre-AI & pre-DB sensitive data redaction (Aadhaar-like, PAN-like, OTP/PIN patterns).
- Cross-user authorization isolation (IDOR prevention) & CSRF enforcement.
- DPDP account deletion cascade removing all user records.

---

### 5. Testing on Mobile (Local Wi-Fi / HTTPS) & PWA Install

1. Start frontend with `--host` (already configured in `npm run dev`) and backend bound to `FLASK_HOST=0.0.0.0` in `.env` if accessing from a phone on the same Wi-Fi, or expose via an HTTPS tunnel (e.g., Cloudflare Tunnel / ngrok) because **Web Speech microphone & PWA installation on mobile require HTTPS** (except `localhost`).
2. Add your phone/tunnel origin to `CORS_ORIGINS` in `.env`.
3. On Android Chrome: open Menu (`⋮`) → **Install app** / **Add to Home screen**.
4. On iOS Safari: tap **Share (`↑`)** → **Add to Home Screen**.

### Optional: Wrapping as an Android APK with Capacitor
1. Build the production PWA bundle: `cd frontend && npm run build`.
2. Initialize Capacitor (`npx cap init UdyamSaathi com.udyamsathi.app --web-dir dist` and `npx cap add android`).
3. Point API requests to your deployed HTTPS Flask backend URL and set `SESSION_COOKIE_SECURE=true` + `CORS_ORIGINS` for production.

---

## Production Checklist (Manual Steps Before Launch)
- **HTTPS Mandatory:** Terminate TLS at reverse proxy (Nginx/Caddy/Cloudflare) and set `SESSION_COOKIE_SECURE=true` in `.env`.
- **PostgreSQL:** Install a PostgreSQL driver (e.g. `psycopg[binary]`) and set `DATABASE_URL=postgresql+psycopg://user:pass@host:5432/udyamsathi`.
- **Live Verified Scheme Sourcing:** Replace `data_status = "snapshot"` rows in `schemes` and `csc_centers` through a periodic human-verified editorial pipeline against official portals (`myscheme.gov.in`, `udyamregistration.gov.in`, `mudra.org.in`, `locator.csccloud.in`).
- **Gemini Key:** Set `GEMINI_API_KEY` server-side in `.env` to enable live Gemini responses instead of Demo Fallback Mode.
