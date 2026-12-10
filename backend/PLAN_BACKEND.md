# Plan Implementacji Backendu (`feat/backend`) — KrokPoKroku (Fundacja Infiro / Idea2Impact 2026)

> **Dla zespołu (szczególnie Frontend / Osoba A):**  
> Wszystkie endpointy i typy pozostają w **100% kompatybilne z `shared/types.ts` oraz `shared/api-contract.md`**.  
> Poniżej zebrane są kluczowe ustalenia i rozszerzenia wstecznie kompatybilne, które wdrażamy w `backend/`.

---

## 1. Kluczowe ustalenia produktowe i techniczne

1. **Gemini API (`GEMINI_MODEL`) + jawna informacja przy fallbacku:**
   - Model konfigurowany w `backend/.env` przez `GEMINI_MODEL` (np. `gemini-2.5-flash` lub wybrany model z Google AI Studio).
   - W razie braku klucza lub błędu API podczas prezentacji backend przechodzi na bezpieczny tryb zapasowy i **zwraca czytelną informację zwrotną** (w odpowiedzi oraz nagłówku `x-ai-fallback: true`), że model AI nie odpowiedział i użyto trybu zapasowego.
2. **OCR bez samooceny AI (`POST /api/student/submissions/ocr`):**
   - Gemini **wyłącznie odczytuje** zdjęcie kartki i zwraca kroki w LaTeX (`stepsLatex[]`) — **nie ocenia** samodzielnie, czy dobrze odczytało ani czy wynik jest poprawny.
   - Uczeń zawsze weryfikuje i poprawia kroki w `MathLive`, a dopiero `POST /api/student/submissions/:submissionId/verify` analizuje zatwierdzony zapis.
3. **Diagnoza oparta o AI + globalne uczenie się z korekt korepetytorów:**
   - AI analizuje całość zgłoszeń ucznia (kroki, błędy, suwak `0–100%`, historię omówionych tematów) i generuje **naturalny, rzeczowy opis tekstowy dla korepetytora** (`headline`, `reasoning`), w tym jawny opis nawracających błędów — bez ograniczania się do sztywnych szablonów.
   - Jednocześnie wypełniamy pola kontraktu `TutorDiagnosisResponse` (`decision`, `skillGraph`, `controlQuestions`, `recurringErrorAlerts`, `recommendedTasks`).
   - **Globalna baza wiedzy z korekt korepetytorów (`DiagnosisConfirmation`):**
     - W `POST /api/tutor/students/:studentId/confirm-diagnosis`, jeśli korepetytor **nie zgadza się** z proponowaną diagnozą (`decision !== proposedDecision`), wpisuje powód w `tutorNote`.
     - Te korekty (na poziomie ogólnym organizacji, nie przywiązane wyłącznie do jednego ucznia) oraz **statystyki zadań, po których uczniom się poprawiło**, zasilają prompt AI w kolejnych diagnozach i rekomendacjach.
   - **Rekomendacje zadań ZAWSZE obecne:** `recommendedTasks` zwraca dopasowane zadania z banku korepetytorów w każdym scenariuszu (zarówno przy luce/nawrocie, jak i przy `PROCEED_CURRENT` oraz `INSUFFICIENT_DATA`).
4. **Przepływ „Utknąłem” (`POST /api/student/assignments/:assignmentId/stuck`):**
   - Wstecznie kompatybilny z JSON `StuckRequest` (`{ currentLevel, currentStepsLatex? }`) — szczególnie gdy uczeń nic jeszcze nie ma (za pierwszym razem nie musi wysyłać zdjęcia pustej kartki).
   - Dodatkowo wspiera `multipart/form-data` (`image` + `currentLevel`): uczeń może wysłać zdjęcie tego, co już napisał, a AI zwraca podpowiedź dokładnie do tego miejsca, żeby mógł dokończyć zadanie lub poprosić o kolejną podpowiedź.
5. **Trwałe logowanie („Zapamiętaj mnie”):**
   - Podpisane cookie `infiro_session` ważne **30 dni** (`httpOnly`, `sameSite: 'lax'`), wsparcie opcjonalnego `rememberMe` (domyślnie `true`) oraz nagłówka `x-demo-user-id`.
6. **Gamifikacja wysiłku (100% backend, 0 tokenów AI):**
   - Anty-farming XP (`assignment.xpGranted`), proporcjonalne XP, `streakCycles` między zajęciami, misje sesyjne → odznaka miesiąca, tygodniowy ranking wysiłku z pseudonimami i `leaderboardOptIn`.

---

## 2. Zakres zmian w `backend/`

- `backend/prisma/schema.prisma` — dodanie `Assignment.stuckLevel` oraz modelu `DiagnosisConfirmation` (globalny feedback korepetytorów dla AI).
- `backend/src/middleware/auth.ts` + `backend/src/routes/auth.ts` — autoryzacja z trwałym cookie i `x-demo-user-id`.
- `backend/src/services/gemini.ts` — OCR (bez samooceny), analiza kroków, narracja diagnostyczna AI z uczeniem na korektach i skutecznych zadaniach, kontekstowe podpowiedzi „Utknąłem”, jawny fallback.
- `backend/src/services/diagnosis.ts` — silnik diagnozy dla korepetytora + zawsze aktywne rekomendacje zadań z banku.
- `backend/src/services/gamification.ts` — 100% lokalna gamifikacja wysiłku (0 tokenów AI).
- `backend/src/routes/org.ts`, `tutor.ts`, `student.ts` + `backend/src/index.ts` — komplet endpointów z `shared/api-contract.md`.

---

## 3. Weryfikacja
- `npm install && npx prisma db push && npx prisma db seed && npm run build`
- Testy E2E wszystkich endpointów (4 role, Kuba, Maja, niezgodność korepetytora z `tutorNote`, OCR → verify → anty-farming XP, „Utknąłem” z/bez zdjęcia).
