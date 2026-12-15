# NHAA — National Helpline Against Atrocities

**Tagline:** *Every Voice Matters. Every Story Deserves to Be Heard.*

NHAA is a full-stack multilingual victim-support and incident-documentation platform built with **React, Vite, Tailwind CSS, Node.js, Express, PostgreSQL, and Sarvam AI** (`saaras:v4`, `sarvam-translate:v1`, `bulbul:v4-flash`).

---

## Key Capabilities & Safeguards

1. **Victim Support Portal (`/support`)**
   - Language selection: **Marathi (`mr-IN`)**, **Hindi (`hi-IN`)**, and **English (`en-IN`)**.
   - Mandatory informed consent prior to recording or processing statements.
   - Microphone capture with **Start, Pause, Resume, and Stop** controls, plus a **Text Input** alternative.
   - Therapist-approved non-leading, trauma-informed guidance prompts with **Bulbul v4** voice playback.
   - Victims can **skip questions, pause, end the session, or escalate to human personnel** at any moment.

2. **Sarvam AI Backend Pipeline (Mandatory & Key-Protected)**
   - **Saaras v4 (`saaras:v4`)** converts speech to text in the victim's original language.
   - **Sarvam Translate (`sarvam-translate:v1`)** generates formal English translations separately from the original statement.
   - **Bulbul v4 (`bulbul:v4-flash`)** voices therapist-approved prompts.
   - `SARVAM_API_KEY` is stored strictly in `backend/.env` and never exposed to the frontend.

3. **Immutable Incident Documentation Engine**
   - Original transcripts (`transcript_segments.original_text`) are preserved unmodified.
   - Therapist edits are recorded in an audited `transcript_corrections` table with mandatory reasons.
   - Uncertain segments are flagged (`needs_verification = true`) for human review.
   - AI-generated chronological summaries are stored separately with explicit non-diagnostic/non-legal disclaimers.

4. **Therapist Dashboard, Case Management & Authorized PDF Export**
   - Role-based access control (`therapist`, `supervisor`, `admin`) with JWT authentication and access audit logging.
   - Structured 9-section PDF export encrypted at rest using **AES-256-GCM**.
   - Reports require victim consent and therapist authorization before export, and **are never automatically forwarded** to external agencies.

---

## Project Folder Structure

```text
workshop/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── README.md
├── docs/
│   └── SARVAM_API_INTEGRATION.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── storage/
│   │   ├── audio/
│   │   └── exports/
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/env.js
│   │   ├── db/
│   │   │   ├── pool.js
│   │   │   ├── schema.sql
│   │   │   ├── migrate.js
│   │   │   └── seed.js
│   │   ├── middleware/
│   │   │   ├── auth.js
│   │   │   ├── auditLogger.js
│   │   │   ├── upload.js
│   │   │   └── errorHandler.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── supportRoutes.js
│   │   │   ├── sessionRoutes.js
│   │   │   ├── caseRoutes.js
│   │   │   ├── reportRoutes.js
│   │   │   └── adminRoutes.js
│   │   ├── services/
│   │   │   ├── sarvamService.js
│   │   │   ├── guidanceService.js
│   │   │   ├── encryptionService.js
│   │   │   ├── pdfService.js
│   │   │   └── retentionService.js
│   │   └── utils/ids.js
│   └── tests/api.test.js
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── context/AuthContext.jsx
        ├── services/api.js
        ├── utils/
        │   ├── audioRecorder.js
        │   └── constants.js
        ├── components/
        │   ├── Layout.jsx
        │   ├── ProtectedRoute.jsx
        │   └── StatusBadge.jsx
        └── pages/
            ├── HomePage.jsx
            ├── VictimSupportPage.jsx
            ├── TherapistDashboard.jsx
            ├── ActiveSessionPage.jsx
            ├── CaseManagementPage.jsx
            ├── CaseReportViewerPage.jsx
            ├── PdfExportPage.jsx
            ├── LoginPage.jsx
            └── AdminDashboardPage.jsx
```

---

## Requirements for Running Locally

- **Node.js** v20+ and **npm** v10+
- **PostgreSQL** 15+ (or **Docker Desktop** using `docker-compose.yml`)
- **Sarvam AI API Key** (`SARVAM_API_KEY`)

---

## Installation & Setup Instructions

### 1. Start PostgreSQL
Using Docker Compose:
```bash
docker compose up -d postgres
```
Or point `DATABASE_URL` in `backend/.env` to your local PostgreSQL instance.

### 2. Configure Environment Variables
```bash
cp backend/.env.example backend/.env
```
Edit `backend/.env` and set:
- `SARVAM_API_KEY=<your_sarvam_api_key>`
- `DATABASE_URL=postgresql://nhaa_user:nhaa_secure_password@localhost:5432/nhaa_db`
- `JWT_SECRET=<strong_random_secret>`
- `FILE_ENCRYPTION_KEY=<64_hex_character_key>`

### 3. Install Dependencies, Migrate & Seed Synthetic Data
```bash
cd backend
npm install
npm run db:migrate
npm run db:seed
```

```bash
cd ../frontend
npm install
```

### 4. Run Backend & Frontend
Terminal 1 (Backend on port `5000`):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend on port `5173`):
```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Seeded Synthetic Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Therapist | `therapist@nhaa.org` | `Therapist@123` |
| Supervisor | `supervisor@nhaa.org` | `Supervisor@123` |
| Admin | `admin@nhaa.org` | `Admin@123` |

*All seeded cases and users are synthetic demonstration records only.*

---

## Running Automated Tests

```bash
cd backend
npm test
```

```bash
cd frontend
npm run build
```

See [docs/SARVAM_API_INTEGRATION.md](docs/SARVAM_API_INTEGRATION.md) for detailed Sarvam AI endpoint documentation.
