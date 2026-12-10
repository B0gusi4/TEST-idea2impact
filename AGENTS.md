# AGENTS.md — Zasady pracy zespołu (Hackathon Idea2Impact 2026 — Fundacja Infiro)

Ten plik jest **wspólną instrukcją dla obu instancji Antigravity** (Osoby A i Osoby B) pracujących równolegle nad tym repozytorium w trakcie 4-godzinnego hackathonu.

---

## 1. Cel projektu i zasady produktowe (NIE zmieniać bez uzgodnienia)

Budujemy prototyp aplikacji webowej dla **Fundacji Infiro** rozwiązującej dwa problemy z briefu (uczeń klasy VI, ułamki):
1. **Priorytet #1 — Diagnoza startowa i praca korepetytora:**
   - **Korepetytor wybiera i przypisuje zadania** (z wspólnego banku zadań korepetytorów lub własne). AI **nie** przypisuje zadań samowolnie — klasyfikuje poziom ucznia na grafie umiejętności i **rekomenduje** zadania z banku, które korepetytor zatwierdza.
   - Uczeń rozwiązuje zadania na kartce → przed zdjęciem widzi **popup ostrzegawczy** o starannym pisaniu → Gemini Vision odczytuje zdjęcie (OCR → LaTeX per krok) → uczeń weryfikuje odczyt w **`MathLive`** z **pełną, rozwijaną klawiaturą matematyczną** → ustawia **suwak pewności `0–100%`**.
   - Jeśli uczeń poprawi **≥ 3 błędy odczytu** (lub kliknie „Za dużo błędów”), wyświetla się popup: *„Postaraj się przepisać ładniej swój przykład i zrób zdjęcie jeszcze raz”* z wyborem: zrób zdjęcie ponownie / popraw ręcznie do końca.
   - **NIE** uczymy AI charakteru pisma ucznia w promptach (oszczędność tokenów, brak halucynacji).
   - **Hybrydowy silnik diagnozy:** Gemini analizuje kroki i klasyfikuje błąd (**rachunkowy/nieuwagi** np. zgubiony minus vs **metodyczny**). Deterministyczny silnik w `backend/` (0 tokenów!) łączy wyniki, graf ułamków i suwak `0–100%` w decyzję dla korepetytora, wykrywa **wariant „Za mało danych”** (+ 2 pytania kontrolne) oraz **nawracające błędy** (jeśli błąd wraca po wcześniejszych zajęciach z korepetytorem).
   - Korepetytor widzi błędne zadania z **podświetlonymi krokami** (żółty = rachunkowy, czerwony = metodyczny) i zatwierdza/koryguje diagnozę (*human-in-the-loop*).
2. **Wątek #2 — Motywacja ucznia między zajęciami (100% w backendzie, 0 tokenów AI):**
   - Przycisk **„Utknąłem”** → drabinka podpowiedzi: (1) mała wskazówka → (2) pół kroku → (3) łatwiejszy mikrokrok z podstaw + sygnał dla korepetytora.
   - **Streak między zajęciami:** rośnie za ukończenie **wszystkich** przypisanych zadań w cyklu między kolejnymi korepetycjami (nie za 1 zadanie dziennie).
   - **Misje sesyjne → Cel miesięczny (odznaka miesiąca):** mniejsze zadania na cykl/sesję (np. 2 zadania jednego dnia, poprawa własnego błędu) sumują się do odznaki miesiąca.
   - **System XP i Ranking tygodniowy wysiłku:**
     - Nagradza ukończenie zadań (**proporcjonalnie do indywidualnego celu**, bo korepetytorzy dają różną liczbę zadań), regularność (streak), poprawianie błędów i misje — **nie** sam poziom wiedzy.
     - Resetowany **co tydzień** (szansa dla nowych i słabszych uczniów).
     - **Anty-farming XP:** brak dodatkowego XP za powtórne wysłanie tego samego zadania, celowe błędy lub spamowanie „Utknąłem”.
     - **Prywatność:** dobrowolny udział (`leaderboardOptIn`) i wyłącznie **pseudonimy (`nickname`)**.
3. **Model wdrożenia (Organizacja → Korepetytor → Uczeń):**
   - Architektura BYOK: organizacja podpina jeden klucz `GEMINI_API_KEY` po stronie serwera.
   - **Brak limitów AI per uczeń** (rodzic/uczeń płaci za korepetycje, więc dostęp jest pokryty).
   - **Optymalizacja tokenów w backendzie:** krótkie, konkretne prompty, ścisły JSON, brak zbędnej historii w promptach, cała gamifikacja i reguły diagnozy liczone lokalnie bez wywołań Gemini.

### Obowiązkowe 2 scenariusze demo (pre-seedowane w SQLite)
- **Kuba (`KubaMath`) — przypadek typowy + nawracający błąd:** dodawanie o tym samym mianowniku OK (pewność 90%), w jednym zadaniu błąd rachunkowy (zgubiony minus, pewność 80%), w dwóch zadaniach **nawracający błąd metodyczny** ze wspólnym mianownikiem (pewność 35%) → jasna decyzja korepetytora + alert nawrotu + rekomendacja zadań z banku.
- **Maja (`MajaStar`) — przypadek „Za mało danych”:** tylko 2 zadania, niska pewność (15% i 20%), sprzeczne wyniki → status `INSUFFICIENT_DATA` + 2 konkretne pytania kontrolne dla korepetytora.

---

## 2. Podział własności plików (ŚCISŁA REGUŁA — zero konfliktów!)

| Obszar | Właściciel | Branch | Co tu żyje |
|---|---|---|---|
| `frontend/` | **Osoba A** | `feat/frontend` | Next.js (App Router), TypeScript, Tailwind CSS, `MathLive`, widoki `/login`, `/org`, `/tutor`, `/student` |
| `backend/` | **Osoba B** | `feat/backend` | Node.js + Express + TypeScript, Prisma + SQLite, Gemini Vision Service, Silnik Diagnozy, Silnik Gamifikacji |
| `shared/` | **Wspólne (tylko po uzgodnieniu)** | `main` / PR | `types.ts`, `api-contract.md` — jedyne źródło prawdy o API |
| `docs/` | **Wspólne** | `main` / PR | `pitch-3min.md`, `notatka-jury.md` |
| `AGENTS.md` | **Wspólne** | `main` / PR | Ten plik z zasadami |

> **ZASADA BEZWZGLĘDNA:** Agent pracujący dla Osoby A **nie modyfikuje** plików w `backend/`. Agent pracujący dla Osoby B **nie modyfikuje** plików w `frontend/`. Jeśli potrzebna jest zmiana w `shared/`, najpierw poinformuj użytkownika, żeby zsynchronizował ją z drugą osobą.

---

## 3. Zasady Git dla obu instancji Antigravity

1. **NIGDY nie wykonuj `git commit` ani `git push` bez wyraźnego polecenia użytkownika.**
2. **AKTYWNIE SUGERUJ użytkownikowi, kiedy warto zrobić `commit` lub `push`** — np.:
   - po zakończeniu i zweryfikowaniu działającego ekranu / endpointu,
   - po każdej uzgodnionej zmianie w `shared/`,
   - przed większym refaktorem lub przed integracją z drugą osobą.
3. **Praca na branchach:**
   - Osoba A pracuje na `feat/frontend`.
   - Osoba B pracuje na `feat/backend`.
   - Przed rozpoczęciem nowej dużej części zasugeruj `git fetch origin` i sprawdzenie, czy na `main` pojawiły się aktualizacje `shared/`.
   - Scalanie do `main` odbywa się przez krótki Pull Request po krótkim sprawdzeniu działania.
4. **Sekrety:**
   - `GEMINI_API_KEY` żyje **wyłącznie** w `backend/.env` (ignorowanym przez `.gitignore`).
   - Nigdy nie wypisuj klucza API w logach, kodzie frontendu ani w odpowiedziach.

---

## 4. Kontrakt API i konwencje techniczne

- **Porty lokalne:**
  - `frontend/` → `http://localhost:3000`
  - `backend/` → `http://localhost:4000`
- **Typy i endpointy:** zawsze zgodne z `shared/types.ts` i `shared/api-contract.md`.
- **Tryb bezpieczny bez zużycia API:** `backend/.env` wspiera `GEMINI_MOCK_MODE=true` (zwraca deterministyczny OCR i analizę kroków w formacie JSON), żeby można było testować UI i demo nawet przy problemach z siecią lub limitem darmowego klucza.
- **Minimalizacja tokenów Gemini:**
  - Każdy prompt do Gemini musi być krótki, z `responseMimeType: "application/json"` i zwięzłym schematem wyjściowym.
  - Zakaz wysyłania do Gemini obliczeń gamifikacji (XP, streak, ranking, misje) oraz prostych reguł grafu umiejętności.

---

## 5. Szybkie komendy weryfikacyjne

```bash
# Backend (Osoba B)
cd backend
npm install
npx prisma db push
npx prisma db seed
npm run dev        # http://localhost:4000
npm run build      # weryfikacja TS

# Frontend (Osoba A)
cd frontend
npm install
npm run dev        # http://localhost:3000
npm run build      # weryfikacja TS + Next.js
```
