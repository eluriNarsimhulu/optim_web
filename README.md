# Optim — AI-Powered Glaucoma Screening Web Application

Optim is a full-stack MERN (MongoDB, Express, React, Node.js) web application converted from the existing Optim Flutter mobile application, integrated with the existing Python Flask AI backend for retinal fundus glaucoma screening.

> Detailed Flutter-to-Web analysis and exact API contract mapping are documented in [FEATURE_MAPPING.md](./FEATURE_MAPPING.md).

---

## Key Features

- **Clinician Authentication (JWT + Email Verification Link)**
  - Email & password signup with bcrypt password hashing
  - Clickable email verification link via Nodemailer (no OTP, no Firebase)
  - Login blocked until email is verified, HttpOnly JWT cookie sessions
  - Forgot password, password reset link, resend verification email, and logout
- **Clinical Dashboard**
  - Real-time MongoDB metrics: Total Patients, Total Analyses, Glaucoma Cases Detected, Healthy Cases
  - Longitudinal CDR trend chart (Recharts)
  - Recent analyses & recent patient activity with clean empty states
- **Glaucoma Analysis (Parallel AI Inference)**
  - Retinal fundus upload (JPG/PNG/WEBP up to 15MB) with drag-and-drop & preview
  - Executes Flask `/segment`, `/classify`, and `/classify_advanced` concurrently via `Promise.allSettled`
  - Partial-failure recovery with per-endpoint retry buttons
  - Displays:
    - Original image & optic disc / optic cup segmentation overlay (side-by-side & toggleable)
    - Binary Glaucoma Classification (`Glaucoma` / `Healthy`) and API probabilities
    - Advanced Glaucoma Stage (`Normal` / `Early` / `Advanced`) and API confidence/probabilities
    - Cup-to-Disc Ratio (CDR) value, visual scale, and clinical indicator guidance
- **Patient Management & Electronic Health Records (EHR)**
  - Doctor-scoped patient directory with automatic `P-00001` patient codes, search, edit, and delete confirmation
  - Patient-specific EHR page with demographics, medical history, historical retinal images, segmentation overlays, classification/staging history, longitudinal CDR trend chart, and side-by-side CDR date comparison
- **Analysis History**
  - Searchable, filterable, sortable, and paginated screening history with full report viewer

---

## Project Structure

```text
optim_web_app/
├── client/                  # React + Vite + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── components/      # Reusable UI system (Card, Button, Badge, ConfirmDialog, Toast, etc.)
│   │   ├── features/
│   │   │   ├── analysis/    # GlaucomaAnalysisPage & SaveToPatientModal
│   │   │   ├── auth/        # AuthContext, ProtectedRoute, Login, Signup, Verify, Reset
│   │   │   ├── dashboard/   # DashboardPage
│   │   │   ├── ehr/         # EHRDirectoryPage & PatientEHRPage
│   │   │   ├── history/     # AnalysisHistoryPage & AnalysisReportPage
│   │   │   ├── patients/    # PatientsPage & PatientFormModal
│   │   │   └── settings/    # SettingsPage
│   │   ├── layouts/         # AppLayout (collapsible sidebar + navbar) & AuthLayout
│   │   ├── routes/          # AppRoutes
│   │   ├── services/        # Express API & Flask AI API clients
│   │   ├── types/           # TypeScript interfaces
│   │   └── utils/           # Label formatters & media URL helpers
│   └── .env.example
├── server/                  # Node.js + Express + Mongoose + Multer + Nodemailer
│   ├── config/              # Environment & MongoDB connection
│   ├── controllers/         # auth, patients, analyses, dashboard
│   ├── middleware/          # JWT auth, Multer upload, error handler
│   ├── models/              # User, Patient, Analysis, Counter
│   ├── routes/              # REST API routes
│   ├── services/            # Email service & disk image storage service
│   ├── tests/               # Node integration tests (Supertest + MongoMemoryServer)
│   └── .env.example
├── FEATURE_MAPPING.md
└── README.md
```

---

## Prerequisites

- **Node.js** >= 20
- **MongoDB** (local MongoDB instance on `mongodb://127.0.0.1:27017/optim_glaucoma` or MongoDB Atlas URI)
- **Existing Python Flask AI Server** exposing:
  - `POST /segment`
  - `POST /classify`
  - `POST /classify_advanced`

> **Important Flask CORS Note:** Because the React web app calls your Flask server directly from the browser (`VITE_AI_API_URL`), ensure `flask-cors` is enabled on your Flask server for `http://localhost:5173`.

---

## Setup & Running Locally

### 1. Configure Environment Variables

**Backend (`server/.env`):**
Copy `server/.env.example` to `server/.env` and configure:
```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/optim_glaucoma
JWT_SECRET=your_long_random_jwt_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173

# Optional in dev: if omitted, verification/reset links are printed in the server console
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=Optim Glaucoma AI <no-reply@optim.health>
```

**Frontend (`client/.env`):**
Copy `client/.env.example` to `client/.env`:
```env
VITE_API_BASE_URL=http://localhost:5001/api
VITE_AI_API_URL=http://localhost:5000
VITE_APP_NAME=Optim
```

### 2. Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Start Servers

1. **Start MongoDB** (e.g. `mongod` or Docker: `docker run -d -p 27017:27017 --name optim-mongo mongo:7`).
2. **Start your existing Python Flask AI server** (defaulting to port `5000`, matching `VITE_AI_API_URL`).
3. **Start the Express backend**:
   ```bash
   cd server
   npm run dev
   ```
4. **Start the React frontend**:
   ```bash
   cd client
   npm run dev
   ```
5. Open `http://localhost:5173` in your browser.

---

## Running Automated Tests

**Backend Integration Tests** (uses `mongodb-memory-server` and `supertest`):
```bash
cd server
npm test
```

**Frontend Unit/Component Tests & Production Build**:
```bash
cd client
npm test
npm run build
```

