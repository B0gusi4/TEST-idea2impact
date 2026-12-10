# Notatka dla jury — Idea2Impact 2026 (Wyzwanie Fundacji Infiro)

## 1. Priorytet problemu i główne założenia
- **Wybrany priorytet:** Szybka diagnoza startowa na grafie umiejętności z ułamków (kl. VI) wspierająca decyzję korepetytora (*cofnąć się do luki* vs *iść dalej* vs *za mało danych*) połączona z lekkim, motywującym przepływem pracy domowej między zajęciami.
- **Dlaczego akurat ten fragment zasługuje na osobny prototyp?** Bez trafnego rozpoznania luki na starcie (i odróżnienia błędu rachunkowego od metodycznego) nawet najlepszy system motywacyjny podsuwa uczniowi zadania za trudne — co bezpośrednio wywołuje porzucanie nauki w domu.
- **Kluczowe założenia projektowe:**
  1. **Korepetytor ma pełną kontrolę dydaktyczną** — przypisuje zadania z banku (system jedynie rekomenduje), widzi podświetlone błędy i zatwierdza diagnozę.
  2. **Uczeń weryfikuje OCR** w `MathLive` przed oceną, a suwak `0–100%` pozwala odróżnić pewną wiedzę od zgadywania.
  3. **Model BYOK bez limitów per uczeń** — organizacja podłącza klucz Gemini API po stronie serwera, a koszty kontroluje optymalizacja promptów oraz lokalne (0-tokenowe) liczenie gamifikacji i reguł grafu.
  4. **Dane w prototypie pochodzą z symulacji** (fikcyjne profile Kuby i Mai oraz bank zadań z ułamków klasy VI).

## 2. Jedna miara do sprawdzenia w pilotażu
- **Miara główna:** **% uczniów, którzy między kolejnymi zajęciami kończą przynajmniej 1 przypisany mikrokrok (w tym po skorzystaniu z przycisku „Utknąłem”)**.
- **Dlaczego ta miara?** Bezpośrednio mierzy redukcję porzucania zadań w domu oraz skuteczność dopasowania poziomu po diagnozie korepetytora.

## 3. Podział pracy w zespole (2 osoby, 4 godziny)
- **Osoba A (`frontend/` — branch `feat/frontend`):** Interfejs Next.js + Tailwind, ekran logowania, komponent `MathLive` z pełną rozwijaną klawiaturą matematyczną i popupem po ≥3 poprawkach, suwak `0–100%`, widoki Ucznia (gamifikacja wysiłku, „Utknąłem”), Korepetytora (podświetlone błędy, alerty nawrotów, rekomendacje) i Organizacji.
- **Osoba B (`backend/` — branch `feat/backend`):** Serwer Express + TypeScript, schemat Prisma + SQLite i seedy demo (Kuba, Maja), zoptymalizowana integracja Gemini Vision (OCR + klasyfikacja błędów krok po kroku), deterministyczny silnik diagnozy (graf ułamków + `INSUFFICIENT_DATA` + nawracające błędy), silnik gamifikacji wysiłku z anty-farmingiem (0 tokenów AI).
- **Wspólnie (`shared/`, `AGENTS.md`, `docs/`):** Kontrakt API, typy danych, zasady współpracy dwóch agentów AI, przygotowanie pitchu i weryfikacja obu scenariuszy.

## 4. Do czego użyliśmy AI vs co zweryfikowaliśmy ręcznie

| Obszar | Rola AI | Co zweryfikowaliśmy ręcznie |
|---|---|---|
| **Planowanie i kodowanie** | Wsparcie generowania szkieletu, typów `shared/` i komponentów przez Antigravity | Przegląd kontraktu API, ręczne testy ścieżek Kuby i Mai, weryfikacja kompilacji i bazy |
| **OCR i analiza błędów w prototypie** | Gemini API odczytuje zdjęcie kartki do LaTeX i wskazuje typ błędu w krokach | Obowiązkowy krok weryfikacji OCR przez ucznia w `MathLive` + zatwierdzenie diagnozy przez korepetytora |
| **Reguły diagnozy i „za mało danych”** | Brak (deterministyczny kod backendu) | Ręczne zdefiniowanie progów pewności, grafu ułamków kl. VI oraz 2 pytań kontrolnych |
| **Gamifikacja (XP, streak, ranking)** | Brak (100% kod backendu, 0 tokenów) | Ręczne sprawdzenie proporcjonalności XP i blokad anty-farmingowych |

## 5. Obserwacje z symulacji (do uzupełnienia przed oddaniem)
- [ ] *Zapisz tu 1–2 konkretne obserwacje z testu prawdziwego zdjęcia kartki w prototypie (np. jak poradził sobie OCR i czy popup po 3 poprawkach zadziałał poprawnie).*
- [ ] *Zapisz tu wynik weryfikacji obu scenariuszy (Kuba i Maja).*
