# Ostateczny Plan Frontendowy v3 (po Audycie, Grill Me i weryfikacji REA)

**Gałąź:** `feat/frontend` (własność Osoby A — zero zmian w `backend/`, `shared/`, `docs/`, `AGENTS.md`).  
**Dokument nadrzędny:** `implementation_plan.md` v2 + obowiązujący kontrakt [shared/api-contract.md](file:///home/antigravity/B0gusi4/TEST-idea2impact/shared/api-contract.md) i [shared/types.ts](file:///home/antigravity/B0gusi4/TEST-idea2impact/shared/types.ts).

---

## 1. Wynik audytu i weryfikacji REA (`morluto/rea`)

### Weryfikacja `https://github.com/morluto/rea`
- **Licencja:** `MIT` (zweryfikowano w API GitHuba).
- **Mechanizm działania:** oficjalny pakiet npm `rea-agents` udostępnia zarówno serwer MCP (`npx rea-agents setup`, wymagający restartu rozmowy w Antigravity), jak i **tryb jednorazowego CLI (`npx rea-agents@latest ...`)**, który działa natychmiast w terminalu bez modyfikowania konfiguracji klienta i bez zrywania tej sesji.
- **Zastosowanie w naszym projekcie:** połączymy `rea-agents` (CLI do inspekcji pobranych zasobów/artefaktów webowych, o ile polityka sieciowa sandboxu pozwoli na pobranie pakietu z npm i zasobów) z `google:browse`, `google_search` i subagentem `browser` (prawdziwa przeglądarka + DevTools/screenshoty) dla wszystkich 4 referencji: **Duolingo**, **Linear**, **Notion**, **Brilliant**.

> [!IMPORTANT]
> **Wymagana zgoda przed startem (2 instalacje):**
> 1. Zgoda na pobranie/uruchomienie `npx rea-agents@latest` (licencja MIT, poza kodem projektu, bez modyfikacji konfiguracji MCP).
> 2. Zgoda na instalację `motion` (`npm install motion` w `frontend/`) dla centralnego Motion Systemu.

### Rozbieżności rozstrzygnięte w audycie
1. **Ścieżki API:** używamy wyłącznie faktycznych ścieżek z [shared/api-contract.md](file:///home/antigravity/B0gusi4/TEST-idea2impact/shared/api-contract.md):
   - `POST /api/tutor/students/:studentId/confirm-diagnosis`
   - `POST /api/student/assignments/:assignmentId/stuck`
2. **Brak preinstalowanych skilli zewnętrznych (`Impeccable`, `Vercel React Best Practices`, `Web Design Guidelines`):** nie udajemy ich wywołania — stosujemy wbudowane `web-app-development` oraz rygorystyczną checklistę Reviewera i testy w prawdziwej przeglądarce (`browser`).

---

## 2. Decyzje z Grill Me (do zapisania w `frontend/DECISIONS.md`)

1. **Orkiestracja i mapowanie tierów:**
   - Lead Orchestrator = bieżąca sesja (zarządzanie, zależności, integracja plików wspólnych).
   - Independent Reviewer = subagent read-only na tierze `pro` (niezależne code/UX/kontrakt review, raportuje defekty, nie edytuje kodu).
   - Execution Workers = 4–5 równoległych subagentów na rozłącznych katalogach w `frontend/`: domyślnie `flash`, dla złożonych zadań (RE, Design System, Motion System, `MathLive`) `pro` lub `inherit`, dla prostych/powtarzalnych zadań `flash_lite`.
   - Browser QA = wbudowany subagent `browser` (`flash`) do weryfikacji desktop (1440 px) + mobile (390 px) i screenshotów.
   - W `frontend/AGENT_TASKS.md` logujemy wyłącznie faktycznie wywołane tiery bez zakładania ukrytych nazw modeli.
2. **Reverse Engineering (4 referencje równolegle):** Duolingo (animacje, typografia, gamifikacja), Linear (layout, density, nawigacja), Notion (organizacja informacji i czytelność), Brilliant (edukacja matematyczna i kroki). Dowody w `frontend/research/`, raport w `frontend/REVERSE_ENGINEERING_REPORT.md` ze statusami `zmierzone / oszacowane / niezweryfikowane`.
3. **Licznik `editCount` w `MathLive`:** logiczne poprawki względem surowego OCR (zliczane przy blur / po 1.5s pauzy debounce — nie na każde naciśnięcie klawisza); popup „Postaraj się przepisać ładniej swój przykład i zrób zdjęcie jeszcze raz” przy `≥ 3` poprawkach lub kliknięciu przycisku „Za dużo błędów”; widoczne rozróżnienie surowego i poprawionego odczytu.
4. **Animacje (`motion` + CSS):** `motion` (Motion for React) dla sprężyn, przejść, liczników i rankingu + CSS transitions dla prostych mikrointerakcji; centralny Motion System (`frontend/src/lib/motion.ts`) z obsługą `prefers-reduced-motion`, przerwań i animacji wyłącznie po potwierdzeniu odpowiedzi API/mocka (zero optymistycznego naliczania XP).
5. **Tryb `Demo Mock` vs `Live API`:** jawny, wyraźnie oznaczony przełącznik developersko-demonstracyjny (ukryty w zwykłym trybie ucznia poza środowiskiem demo). Zero cichego fallbacku do mocków przy błędzie Live API. Mocki deterministyczne, stanowe, 100% zgodne z `shared/types.ts` i seedem (Kuba + Maja + Anna + Fundacja Infiro).
6. **Częściowa bramka `/design-preview`:** Playground budowany wcześnie i prezentowany ze screenshotami desktop + mobile do Twojej akceptacji stylu, ale **nie blokuje** równoległej pracy nad API/mockami, logiką `MathLive`, routingiem, stanem i strukturą funkcjonalną widoków. Finalny polish stylistyczny po Twojej akceptacji.

---

## 3. Graf zależności i równoległość fal (Waves)

```mermaid
flowchart TD
    Start["Akceptacja planu + zgoda na REA CLI & motion"]

    subgraph Wave1 ["Fala 1 — Równoległy start (5 subagentów jednocześnie)"]
        RE_Duo["Worker RE-1: Duolingo (pro)"]
        RE_Lin["Worker RE-2: Linear + Notion (flash)"]
        RE_Bri["Worker RE-3: Brilliant (flash)"]
        API_Mock["Worker API/Mock: klient API, sesja, stanowe mocki Kuba/Maja (flash)"]
        Math_Core["Worker MathLive: logika editCount debounce, rozwijana klawiatura, suwak 0-100% (pro)"]
    end

    subgraph Wave2 ["Fala 2 — Design/Motion + Struktura widoków (równolegle)"]
        DS_Motion["Worker Design+Motion: tokeny, Nunito, komponenty UI, Motion System, /design-preview (pro)"]
        Auth_Org["Worker Auth+Org: /login (1-klik demo) + /org BYOK (flash)"]
        Student_Core["Worker Student: /student przepływ foto->OCR->MathLive->verify, Utknąłem 1-3, gamifikacja (pro)"]
        Tutor_Core["Worker Tutor: /tutor Kuba/Maja, podświetlone błędy, alerty nawrotów, bank i przypisania (pro)"]
    end

    subgraph Gate ["Częściowa bramka wizualna + Niezależne Review"]
        PreviewQA["Browser QA: screenshoty /design-preview desktop 1440 + mobile 390 (browser/flash)"]
        UserCheck["Twoja akceptacja stylu na /design-preview (bez blokowania logiki)"]
        Review["Independent Reviewer: kod, kontrakt shared/, dostępność, brak sekretów (pro, read-only)"]
    end

    subgraph Wave3 ["Fala 3 — Polish, integracja i finalne QA"]
        Polish["Finalny polish stylów i motion po akceptacji + poprawki z Review"]
        FinalQA["Browser QA E2E (scenariusze 1–9) + npm run build + QA_CHECKLIST.md"]
    end

    Start --> RE_Duo & RE_Lin & RE_Bri & API_Mock & Math_Core
    RE_Duo & RE_Lin & RE_Bri --> DS_Motion
    API_Mock --> Auth_Org & Student_Core & Tutor_Core
    Math_Core --> Student_Core
    DS_Motion --> PreviewQA --> UserCheck
    Auth_Org & Student_Core & Tutor_Core --> Review
    UserCheck & Review --> Polish --> FinalQA
```

---

## 4. Obsada subagentów i rozłączne strefy plików (zero kolizji)

| Subagent | Tier | Wyłączny zakres plików w `frontend/` | Zadanie |
| --- | --- | --- | --- |
| **Orchestrator (ja)** | bieżący | `frontend/DECISIONS.md`, `frontend/IMPLEMENTATION_PLAN.md`, `frontend/AGENT_TASKS.md`, `frontend/package.json`, `frontend/src/app/layout.tsx`, `frontend/src/app/globals.css`, integracja | Zarządzanie falami, instalacja `motion`/REA, synteza raportu RE, integracja wspólnych plików |
| **RE Workers (×3)** | `pro` / `flash` | `frontend/research/duolingo.md`, `linear-notion.md`, `brilliant.md` | Równoległy RE 4 aplikacji (parametry, timingi, easing, UX, dowody + statusy) |
| **API & Mock Worker** | `flash` | `frontend/src/lib/api.ts`, `frontend/src/lib/mock-store.ts`, `frontend/src/lib/mode-context.tsx`, `frontend/src/lib/auth-context.tsx` | Typowany klient API (`shared/types.ts`), jawny przełącznik Mock/Live, stanowe mocki Kuby i Mai |
| **MathLive Worker** | `pro` | `frontend/src/components/MathEditorWithKeyboard.tsx`, `frontend/src/components/PhotoUploadFlow.tsx` | Popup przed zdjęciem, upload/podgląd, `MathLive` + pełna rozwijana klawiatura, logiczne `editCount` (debounce), popup ≥3 poprawek, suwak `0–100%` |
| **Design + Motion Worker** | `pro` | `frontend/src/components/ui/*`, `frontend/src/lib/motion.ts`, `frontend/src/app/design-preview/page.tsx`, `frontend/DESIGN_SYSTEM.md`, `frontend/MOTION_SYSTEM.md`, `frontend/UX_RULES.md` | Tokeny, font Nunito (Google Fonts), komponenty bazowe, Motion System, playground `/design-preview` |
| **Auth + Org Worker** | `flash` | `frontend/src/app/login/page.tsx`, `frontend/src/app/org/page.tsx`, `frontend/src/components/AppShell.tsx` | Logowanie 1-klik demo, sesja/role, nawigacja Linear-style, panel organizacji BYOK |
| **Student Worker** | `pro` | `frontend/src/app/student/page.tsx`, `frontend/src/components/student/*` | Pełny przepływ ucznia, „Utknąłem” 1–3, streak cyklowy, misje → odznaka miesiąca, ranking wysiłku z pseudonimami + opt-in |
| **Tutor Worker** | `pro` | `frontend/src/app/tutor/page.tsx`, `frontend/src/components/tutor/*` | Przełącznik Kuba/Maja, graf ułamków, podświetlone błędy (żółty/czerwony), alerty nawrotów, `INSUFFICIENT_DATA` + 2 pytania, bank zadań, rekomendacje, przypisywanie, confirm |
| **Independent Reviewer** | `pro` (read-only) | brak edycji — raportuje defekty do Orchestratora | Przegląd kodu, zgodność z `shared/`, dostępność, brak sekretów, weryfikacja `git diff` |
| **Browser QA** | `browser` (`flash`) | podgląd `http://localhost:3000` | Screenshoty desktop (1440 px) + mobile (390 px), testy E2E scenariuszy 1–9, `frontend/QA_CHECKLIST.md` |

---

## 5. Przewidywane blokery i mitygacja

1. **Ograniczenia sieciowe sandboxu wobec części zewnętrznych domen (np. `rainbrand.com`, `duolingo.com`, `brilliant.org` lub `rea-agents`):** jeśli konkretna domena będzie zablokowana w sandboxie, natychmiast oznaczamy dany element jako `niezweryfikowany` w `frontend/REVERSE_ENGINEERING_REPORT.md` i korzystamy ze zweryfikowanych publicznych źródeł / `google_search` bez zatrzymywania Fali 2.
2. **Brak uruchomionego backendu Osoby B w trakcie budowy frontendu:** rozwiązane przez jawny tryb `Demo Mock` oparty 1:1 o [shared/types.ts](file:///home/antigravity/B0gusi4/TEST-idea2impact/shared/types.ts) i seed z `backend/prisma/seed.ts`; przełączenie na `Live API` działa natychmiast po wystawieniu `localhost:4000` przez Osobę B.
3. **SSR w Next.js 15 dla `MathLive`:** `MathLive` ładowany wyłącznie dynamicznie po stronie klienta (`useEffect` / `dynamic(..., { ssr: false })`) — już zweryfikowane w buildzie.
4. **Budżet 4 godzin:** pilnujemy priorytetów P0 (przepływ foto→`MathLive`→verify, Kuba/Maja, przypisywanie, „Utknąłem”, login) → P1 (gamifikacja wysiłku, `/org`) → P2 (zaawansowany polish motion).

---

**Jeśli akceptujesz ten plan (wraz ze zgodą na uruchomienie `npx rea-agents@latest` w trybie CLI oraz `npm install motion` w `frontend/`), kliknij Proceed lub napisz „start” — natychmiast zapiszę `frontend/DECISIONS.md`, `frontend/AGENT_TASKS.md` i odpalę Falę 1 równoległych subagentów!**
