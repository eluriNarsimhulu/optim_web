# Optim Flutter-to-Web Feature Mapping (Phase 1 Analysis)

This document maps the existing Flutter mobile application (`lib.zip` + `pubspec.yaml`) to the new MERN web application (`client/` + `server/`), preserving all business logic and Flask AI API contracts while removing Firebase, OTP, and VQA as instructed.

---

## 1. Flutter Source Inventory & Exclusion Decisions

| Flutter File | Role in Mobile App | Web Equivalent / Action |
|---|---|---|
| `lib/main.dart`, `lib/utils/routes.dart` | App bootstrap, ThemeData, named routes (`/`, `/auth`, `/landing`, `/glaucoma-analysis`, `/ehr`, `/vqa`) | React Router (`/` -> `/dashboard`, `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/analysis`, `/patients`, `/ehr`, `/ehr/:patientId`, `/history`, `/history/:analysisId`, `/settings`). **No `/vqa` route.** |
| `lib/pages/splash_screen.dart` | Splash video + auth check redirect | React AuthContext session bootstrap (`/api/auth/me`) + protected route redirect |
| `lib/auth_page.dart`, `lib/login_page.dart`, `lib/signup_page.dart`, `lib/forgot_password_page.dart`, `lib/services/google_auth_service.dart` | Firebase Auth + Google Sign-In + Twilio/HTTP OTP + Email link verification + Password reset | Replaced with Node/Express/MongoDB JWT HttpOnly cookie auth + bcrypt + Nodemailer email verification link + forgot/reset password link + resend verification. **No Firebase, no OTP, no Google Sign-In.** |
| `lib/home_page.dart` | Doctor profile view (name, email, member since, logout) | Top navbar doctor dropdown + Settings / Profile page (`/settings`) |
| `lib/pages/landing_page.dart` | Main home menu with feature cards | Replaced by SaaS **Dashboard** (`/dashboard`) with KPIs, recent analyses, recent patient activity, CDR trend chart, and quick action to start analysis. **No VQA card.** |
| `lib/pages/glaucoma_analysis_page.dart` | Unified parallel screening screen calling `/classify`, `/segment`, `/classify_advanced` | **Glaucoma Analysis** (`/analysis`) calling Flask `/segment`, `/classify`, `/classify_advanced` in parallel via `Promise.allSettled` with partial-failure retry & patient save workflow |
| `lib/pages/save_analysis_page.dart` | Search/create patient & save analysis to Firestore (`P-00001` patient code) | Integrated Patient Selector / Quick-Add Patient modal on Analysis Results + Express `POST /api/analyses` storing images on disk/uploads and URLs in MongoDB |
| `lib/pages/ehr_page.dart` | Searchable list of patients ordered by `lastExamAt` | **Patients** (`/patients`) & **EHR Directory** (`/ehr`) with CRUD, search, and direct link to patient EHR |
| `lib/pages/patient_profile_page.dart` | Patient demographics, CDR trend chart, and chronological analysis history | **Patient EHR Profile** (`/ehr/:patientId`) with personal/medical details, CDR trend chart (Recharts), date comparison, and historical report viewer |
| `lib/pages/analysis_detail_page.dart` | Full analysis report view (Original/Overlay toggle, CDR, classification, advanced staging, model/doctor metadata) | **Analysis Report View** (`/history/:id` or modal/page from EHR & History) |
| `lib/pages/glaucoma_decision_page.dart`, `detection_page.dart`, `glaucoma_segmentation_page.dart`, `glaucoma_classification_page.dart`, `glaucoma_advance_classify.dart` | Older separate screening screens superseded by `glaucoma_analysis_page.dart` | Consolidated into unified `/analysis` page |
| `lib/pages/glaucoma_segmentation_results_page.dart`, `glaucoma_classification_results_page.dart`, `glaucoma_advance_results_page.dart` | Legacy per-model saved results lists | Consolidated into unified **Analysis History** (`/history`) with search, filter, sort, and pagination |
| `lib/pages/about_page.dart` | Project overview & clinical disclaimer | Clinical disclaimer included in Analysis & Settings/About section |
| `lib/pages/vqa_page.dart` | Visual Question Answering chatbot | **Explicitly excluded** per project requirements |

---

## 2. Exact Flask AI API Contract (Preserved)

Inspected from `lib/pages/glaucoma_analysis_page.dart` (lines 128–204), `glaucoma_segmentation_page.dart`, `glaucoma_classification_page.dart`, and `glaucoma_advance_classify.dart`:

- **Base URL**: Configured in Flutter via `dotenv.env['PORT_IP']` (port `5000` referenced in `detection_page.dart` and `glaucoma_advance_classify.dart`). In web app: `VITE_AI_API_URL` (e.g., `http://localhost:5000`).
- **Transport**: All 3 endpoints accept `POST` with `multipart/form-data`, file field name **`image`** (`fundus.jpg`).

### Endpoint 1: `POST /segment`
- **Request**: `FormData` with field `image`
- **Response JSON**:
  ```json
  {
    "segmentation_overlay": "<base64 encoded image string>",
    "cdr": 0.45,
    "diagnosis": "Healthy" // or "Glaucomatous"
  }
  ```
- **Display Mapping**:
  - Original fundus image + decoded `segmentation_overlay` image (side-by-side & toggleable)
  - Optic Disc & Optic Cup legend
  - `cdr` numerical value + visual scale + API `diagnosis` badge + clinical note that CDR is one clinical indicator used in glaucoma assessment

### Endpoint 2: `POST /classify`
- **Request**: `FormData` with field `image`
- **Response JSON**:
  ```json
  {
    "predicted_class": "Glaucoma", // or "Healthy"
    "probabilities": {
      "<label>": 0.87
    }
  }
  ```
- **Display Mapping**:
  - `predicted_class` status badge (`Glaucoma` / `Healthy`)
  - `probabilities` bars (normalized: `value <= 1.0 ? value * 100 : value`, mapping keys containing `'non'` to `Healthy` and others to `Glaucoma`, matching `_prettyPrompt` in Flutter)

### Endpoint 3: `POST /classify_advanced`
- **Request**: `FormData` with field `image`
- **Response JSON**:
  ```json
  {
    "predicted_class": "early_glucoma", // "normal" | "early_glucoma" | "advanced_glucoma"
    "confidence": 84.5,                 // 0-100
    "probabilities": {
      "normal": 0.10,
      "early_glucoma": 0.845,
      "advanced_glucoma": 0.055
    }
  }
  ```
- **Display Mapping**:
  - Stage indicator mapping: `normal` -> `Normal`, `early_glucoma` -> `Early`, `advanced_glucoma` -> `Advanced`
  - `confidence` percentage & per-stage `probabilities` bars

---

## 3. Data Model Mapping (Firestore -> MongoDB/Mongoose)

- **User (`users`)**:
  - `name`, `email`, `passwordHash`, `isEmailVerified`, `verificationTokenHash`, `verificationTokenExpiry`, `passwordResetTokenHash`, `passwordResetExpiry`, `createdAt`, `updatedAt`
- **Patient (`patients`)**:
  - `doctorId` (ref `User`, indexed), `patientCode` (auto-generated `P-00001` per doctor), `patientName`, `age`, `gender` (`Male`/`Female`/`Other`), `contactInformation` (`phone`, `address`), `medicalHistory`, `lastExamAt`, `createdAt`, `updatedAt`
- **Analysis (`analyses`)**:
  - `doctorId` (ref `User`, indexed), `doctorName`, `patientId` (ref `Patient`, indexed), `originalImageUrl`, `segmentationOverlayUrl`, `cdrValue`, `cdrDiagnosis`, `classificationResult` (`predictedClass`, `probabilities`), `advancedClassificationResult` (`predictedClass`, `confidence`, `probabilities`), `modelInfo` (`OphthalAI Glaucoma Suite`), `analysisDate`

---

## 4. Missing / External Information Identified

1. **Flutter `.env` file**: Not included in `lib.zip`, so the exact `PORT_IP` host/port used during mobile testing is configured via `VITE_AI_API_URL` (defaulted to `http://localhost:5000` based on `glaucoma_advance_classify.dart`, easily changeable in `client/.env`).
2. **Python Flask AI Server**: Not part of `lib.zip` (kept separate per instructions). Ensure the Flask server enables CORS for the React origin (`http://localhost:5173`) or uses the configured Vite/CORS settings.
3. **MongoDB & SMTP Credentials**: Environment variables (`MONGODB_URI`, `JWT_SECRET`, `SMTP_*`) are configured via `server/.env`. Tests use `mongodb-memory-server` so they run without external database dependencies.

