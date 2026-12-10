# Wspólny Kontrakt API (`shared/api-contract.md`)

**Base URL (dev):** `http://localhost:4000`  
**Format:** JSON (poza uploadem zdjęcia `multipart/form-data`), sesja w ciasteczku (`credentials: "include"`) lub nagłówku `x-demo-user-id` (wspierane dla szybkiego testowania).  
**Typy TypeScript:** [shared/types.ts](./types.ts)

---

## 1. Autoryzacja

- `POST /api/auth/login`  
  Body: `LoginRequest` (`{ email, password }`) → `200 LoginResponse` (ustawia cookie sesyjne)
- `POST /api/auth/logout`  
  → `200 { ok: true }`
- `GET /api/auth/me`  
  → `200 { user: AuthUser }` lub `401`

**Pre-seedowane konta demo (hasło dla wszystkich: `demo123`):**
- Organizacja: `admin@infiro.pl`
- Korepetytor: `korepetytor@infiro.pl` (Anna Nowak)
- Uczeń 1 (typowy + nawracający błąd): `kuba@infiro.pl` (Kuba / pseudonim `KubaMath`)
- Uczeń 2 (za mało danych): `maja@infiro.pl` (Maja / pseudonim `MajaStar`)

---

## 2. Organizacja (BYOK, brak limitów per uczeń)

- `GET /api/org/overview` *(rola: `ORG_ADMIN`)*  
  → `200 OrgOverviewResponse` (status klucza Gemini, tryb mock, zbiorcze tokeny, lista korepetytorów)

---

## 3. Korepetytor (Diagnoza, Bank Zadań, Rekomendacje, Alerty nawrotów)

- `GET /api/tutor/students` *(rola: `TUTOR`)*  
  → `200 { students: TutorStudentSummary[] }`
- `GET /api/tutor/students/:studentId/diagnosis` *(rola: `TUTOR`)*  
  → `200 TutorDiagnosisResponse`
  - Zawiera: `decision` (`REMEDIATE_GAP | PROCEED_CURRENT | INSUFFICIENT_DATA`), `controlQuestions` (2 pytania przy braku danych), `recurringErrorAlerts`, `skillGraph`, `submissions` (z `highlightedSteps`), `recommendedTasks` (z banku korepetytorów).
- `GET /api/tutor/tasks` *(rola: `TUTOR`)*  
  → `200 { tasks: TaskItem[] }`
- `POST /api/tutor/tasks` *(rola: `TUTOR`)*  
  Body: `CreateTaskRequest` → `201 { task: TaskItem }` (dodaje zadanie do wspólnego banku organizacji)
- `POST /api/tutor/students/:studentId/assign` *(rola: `TUTOR`)*  
  Body: `AssignTasksRequest` → `201 { assignedCount: number }`
- `POST /api/tutor/students/:studentId/confirm-diagnosis` *(rola: `TUTOR`)*  
  Body: `ConfirmDiagnosisRequest` → `200 { ok: true }` (zapisuje potwierdzenie korepetytora i oznacza omówione umiejętności pod detekcję nawracających błędów)

---

## 4. Uczeń (OCR, Weryfikacja `MathLive`, Suwak `0–100%`, „Utknąłem”, Gamifikacja)

- `GET /api/student/dashboard` *(rola: `STUDENT`)*  
  → `200 StudentDashboardResponse` (100% backend, 0 tokenów AI)
- `PATCH /api/student/preferences` *(rola: `STUDENT`)*  
  Body: `UpdateStudentPreferencesRequest` → `200 { ok: true }` (zmiana `nickname` / `leaderboardOptIn`)
- `POST /api/student/submissions/ocr` *(rola: `STUDENT`)*  
  Body: `multipart/form-data` (`assignmentId`, `image` — plik zdjęcia lub opcjonalne `demoImageText` do szybkich testów)  
  → `200 OcrResponse` (`submissionId`, `stepsLatex[]`, `lowReadabilityWarning`)
- `POST /api/student/submissions/:submissionId/verify` *(rola: `STUDENT`)*  
  Body: `VerifySubmissionRequest` (`{ verifiedStepsLatex, editCount, confidencePercent }`)  
  → `200 VerifySubmissionResponse`
  - Uruchamia zoptymalizowaną analizę kroków (błąd `ARITHMETIC` vs `CONCEPTUAL` vs `NONE`), wykrywa nawracający błąd, nalicza proporcjonalne XP z anty-farmingiem oraz aktualizuje streak między zajęciami i misje sesyjne.
- `POST /api/student/assignments/:assignmentId/stuck` *(rola: `STUDENT`)*  
  Body: `StuckRequest` (`{ currentLevel: 0 | 1 | 2 }`)  
  → `200 StuckResponse` (`newLevel`, `hintText`, opcjonalnie `easierMicroStepTask` na poziomie 3, `tutorNotified: true`; bez farmienia XP)
