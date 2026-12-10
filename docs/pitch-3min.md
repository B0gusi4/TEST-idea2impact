# Skrypt 3-minutowego pitchu (Idea2Impact 2026 — Fundacja Infiro)

> **Cel:** Wyjaśnić jury, kto doświadcza problemu, co zmienia nasze rozwiązanie, pokazać działający prototyp na obu scenariuszach (Kuba + Maja) i wskazać konkretny start pilotażu.

## 0:00 – 0:35 | Problem (Kto go doświadcza?)
- Korepetytor Fundacji Infiro na pierwszych zajęciach z uczniem klasy VI **nie wie, od czego zacząć**: cofać się do zaległości z ułamków czy iść z bieżącym materiałem?
- Z drugiej strony **uczeń między zajęciami odkłada zeszyt**, gdy utknie na zbyt trudnym zadaniu — a korepetytor dowiaduje się o tym dopiero za tydzień.
- **Nasz priorytet na ten prototyp:** najpierw dać korepetytorowi **pewną, szybką diagnozę startową z kontrolą człowieka**, a z niej bezpośrednio wyprowadzić **bezpieczny kolejny krok i motywację ucznia między zajęciami**.

## 0:35 – 1:55 | Demo na żywo (2 obowiązkowe scenariusze)
1. **Scenariusz typowy — Kuba (klasa VI, ułamki):**
   - Korepetytor przypisuje krótki zestaw z banku zadań (zadania wybiera człowiek, **nie AI**).
   - Kuba robi zdjęcie kartki (po popupie o starannym pisaniu), weryfikuje odczyt AI w edytorze **`MathLive`** z pełną klawiaturą matematyczną (gdy błędów jest ≥3, system proponuje przepisanie ładniej) i ustawia **suwak pewności 0–100%**.
   - **Co widzi korepetytor?** Nie tylko „dobrze/źle”, ale **podświetlone kroki**:
     - Żółty = **błąd rachunkowy** (zgubiony minus — metoda poprawna, uczeń rozumie!).
     - Czerwony = **błąd metodyczny** (wspólny mianownik) + **alert nawracającego błędu** (bo wraca po poprzednich zajęciach).
     - System rekomenduje 2 konkretne zadania z banku korepetytorów do zatwierdzenia.
2. **Scenariusz „Za mało danych” — Maja:**
   - Maja zrobiła tylko 2 zadania z pewnością 15–20% i sprzecznymi wynikami.
   - System **nie zgaduje i nie halucynuje** — blokuje diagnozę statusem *„Za mało danych”* i daje korepetytorowi **2 konkretne pytania kontrolne**.
3. **Między zajęciami (motywacja bez kar):**
   - Przycisk **„Utknąłem”** daje 3-stopniową drabinkę podpowiedzi zamiast ściany.
   - Gamifikacja wysiłku (100% w backendzie, 0 tokenów AI): **streak za ukończenie wszystkich zadań między zajęciami**, misje sesyjne sumujące się do **odznaki miesiąca** oraz **tygodniowy ranking wysiłku z pseudonimami** i zabezpieczeniem anty-farmingowym.

## 1:55 – 2:35 | Dlaczego to działa? (Interdyscyplinarność + Wykonalność)
- **Dydaktyka + technologia:** graf zależności umiejętności, rozróżnienie błędu rachunkowego od metodycznego, kalibracja metapoznawcza (suwak 0–100%), *human-in-the-loop* po obu stronach (uczeń weryfikuje OCR, korepetytor zatwierdza diagnozę i zadania).
- **Wykonalność dla Fundacji Infiro (BYOK):** organizacja podpina **jeden klucz Gemini API po stronie serwera** (bez subskrypcji per uczeń i bez limitów odbierających dostęp opłaconym uczniom), a zużycie tokenów jest minimalizowane przez krótkie prompty i liczenie całej diagnozy grafowej oraz gamifikacji lokalnie w backendzie.

## 2:35 – 3:00 | Od czego zacząć pilotaż i jak go zmierzymy?
- **Start pilotażu:** 1 korepetytor, 5–8 uczniów klasy VI, dział „ułamki” przez 3 tygodnie.
- **Jedna kluczowa miara pilotażu:** **% uczniów, którzy między zajęciami kończą przynajmniej 1 przypisany mikrokrok (w tym po użyciu przycisku „Utknąłem”)**.
