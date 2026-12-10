'use client';

import React, { useEffect, useRef, useState } from 'react';

interface MathEditorWithKeyboardProps {
  initialStepsLatex: string[];
  onConfirm: (payload: {
    verifiedStepsLatex: string[];
    editCount: number;
    confidencePercent: number;
  }) => void;
  onRetakePhoto: () => void;
}

interface MathKey {
  label: string;
  latex: string;
  title?: string;
}

const BASIC_KEYS: MathKey[] = [
  { label: 'a/b', latex: '\\frac{#0}{#?}', title: 'Ułamek' },
  { label: '+', latex: '+' },
  { label: '−', latex: '-' },
  { label: '·', latex: '\\cdot' },
  { label: ':', latex: ':' },
  { label: '=', latex: '=' },
  { label: '(', latex: '(' },
  { label: ')', latex: ')' },
  { label: 'x²', latex: '#0^{2}', title: 'Kwadrat' },
  { label: 'xⁿ', latex: '#0^{#?}', title: 'Potęga' },
  { label: '√', latex: '\\sqrt{#0}', title: 'Pierwiastek' },
  { label: 'a b/c', latex: '#0\\frac{#?}{#?}', title: 'Liczba mieszana' },
];

const EXPANDED_GROUPS: Record<string, MathKey[]> = {
  'Relacje i znaki': [
    { label: '<', latex: '<' },
    { label: '>', latex: '>' },
    { label: '≤', latex: '\\le' },
    { label: '≥', latex: '\\ge' },
    { label: '≠', latex: '\\ne' },
    { label: '≈', latex: '\\approx' },
    { label: '±', latex: '\\pm' },
    { label: '%', latex: '\\%' },
    { label: '|x|', latex: '\\left|#0\\right|' },
  ],
  'Funkcje i trygonometria': [
    { label: 'sin', latex: '\\sin\\left(#0\\right)' },
    { label: 'cos', latex: '\\cos\\left(#0\\right)' },
    { label: 'tg', latex: '\\operatorname{tg}\\left(#0\\right)' },
    { label: 'ctg', latex: '\\operatorname{ctg}\\left(#0\\right)' },
    { label: 'log', latex: '\\log_{#?}\\left(#0\\right)' },
    { label: 'π', latex: '\\pi' },
    { label: '°', latex: '^{\\circ}' },
  ],
  'Pierwiastki i potęgi': [
    { label: '∛', latex: '\\sqrt[3]{#0}' },
    { label: 'ⁿ√', latex: '\\sqrt[#?]{#0}' },
    { label: '10ⁿ', latex: '10^{#0}' },
    { label: 'aₙ', latex: '#0_{#?}' },
  ],
};

export function MathEditorWithKeyboard({
  initialStepsLatex,
  onConfirm,
  onRetakePhoto,
}: MathEditorWithKeyboardProps) {
  const [steps, setSteps] = useState<string[]>(
    initialStepsLatex.length > 0 ? initialStepsLatex : ['']
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [editCount, setEditCount] = useState<number>(0);
  const [confidencePercent, setConfidencePercent] = useState<number>(60);
  const [showExpandedKeys, setShowExpandedKeys] = useState<boolean>(false);
  const [activeGroup, setActiveGroup] = useState<string>('Relacje i znaki');
  const [showManyErrorsPopup, setShowManyErrorsPopup] = useState<boolean>(false);
  const [dismissedManyErrorsPopup, setDismissedManyErrorsPopup] = useState<boolean>(false);
  const fieldRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    // Dynamically import mathlive on client side only
    import('mathlive').catch(console.error);
  }, []);

  const registerEdit = () => {
    setEditCount((prev) => {
      const next = prev + 1;
      if (next >= 3 && !dismissedManyErrorsPopup) {
        setShowManyErrorsPopup(true);
      }
      return next;
    });
  };

  const handleStepChange = (index: number, newLatex: string) => {
    setSteps((prev) => {
      if (prev[index] === newLatex) return prev;
      const copy = [...prev];
      copy[index] = newLatex;
      return copy;
    });
    registerEdit();
  };

  const insertLatex = (latex: string) => {
    const el = fieldRefs.current[activeIndex] as (HTMLElement & {
      executeCommand?: (cmd: [string, string]) => void;
      focus?: () => void;
      value?: string;
    }) | null;

    if (el && typeof el.executeCommand === 'function') {
      el.focus?.();
      el.executeCommand(['insert', latex]);
      if (typeof el.value === 'string') {
        handleStepChange(activeIndex, el.value);
      }
    } else {
      handleStepChange(activeIndex, `${steps[activeIndex] ?? ''}${latex}`);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Sprawdź, czy AI dobrze odczytało Twoje rozwiązanie
          </h3>
          <p className="text-xs text-slate-500">
            Kliknij dowolny krok, aby poprawić ułamki lub znaki. Liczba poprawek: <strong>{editCount}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowManyErrorsPopup(true)}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
        >
          Za dużo błędów — zrób zdjęcie jeszcze raz
        </button>
      </div>

      {/* Editable MathLive lines */}
      <div className="space-y-2">
        {steps.map((latex, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="w-6 text-right text-xs font-semibold text-slate-400">
              {idx + 1}.
            </span>
            <div className="flex-1" onClick={() => setActiveIndex(idx)}>
              {/* @ts-expect-error math-field is a custom web component provided by mathlive */}
              <math-field
                ref={(el: HTMLElement | null) => {
                  fieldRefs.current[idx] = el;
                }}
                value={latex}
                onInput={(evt: React.FormEvent<HTMLElement>) => {
                  const target = evt.currentTarget as HTMLElement & { value?: string };
                  handleStepChange(idx, target.value ?? '');
                }}
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setSteps((prev) => [...prev, '']);
            setActiveIndex(steps.length);
          }}
          className="text-xs font-medium text-blue-600 hover:underline"
        >
          + Dodaj kolejną linijkę obliczeń
        </button>
      </div>

      {/* Custom Math Keyboard (Basic + Expandable Groups) */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Klawiatura matematyczna (krok {activeIndex + 1})
          </span>
          <button
            type="button"
            onClick={() => setShowExpandedKeys((v) => !v)}
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            {showExpandedKeys ? 'Zwiń dodatkowe symbole ▲' : 'Więcej symboli (trygonometria, relacje...) ▼'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {BASIC_KEYS.map((k) => (
            <button
              key={k.label}
              type="button"
              title={k.title ?? k.label}
              onClick={() => insertLatex(k.latex)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 shadow-xs hover:bg-blue-50 hover:border-blue-300"
            >
              {k.label}
            </button>
          ))}
        </div>

        {showExpandedKeys && (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {Object.keys(EXPANDED_GROUPS).map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setActiveGroup(group)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    activeGroup === group
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXPANDED_GROUPS[activeGroup].map((k) => (
                <button
                  key={k.label}
                  type="button"
                  title={k.title ?? k.label}
                  onClick={() => insertLatex(k.latex)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-blue-50"
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 0-100% Confidence Slider */}
      <div className="rounded-lg border border-slate-200 bg-blue-50/50 p-3">
        <div className="mb-1 flex items-center justify-between text-sm">
          <label htmlFor="confidence-slider" className="font-medium text-slate-800">
            Jak bardzo jesteś pewien/pewna swojego rozwiązania?
          </label>
          <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
            {confidencePercent}%
          </span>
        </div>
        <input
          id="confidence-slider"
          type="range"
          min={0}
          max={100}
          step={5}
          value={confidencePercent}
          onChange={(e) => setConfidencePercent(Number(e.target.value))}
          className="w-full accent-blue-600"
        />
        <div className="flex justify-between text-[11px] text-slate-500">
          <span>0% (Zgaduję)</span>
          <span>50% (Średnio pewien)</span>
          <span>100% (Jestem pewien)</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          onConfirm({
            verifiedStepsLatex: steps,
            editCount,
            confidencePercent,
          })
        }
        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        Zatwierdź zapis i sprawdź rozwiązanie
      </button>

      {/* Popup when >=3 edits or user clicks "Za dużo błędów" */}
      {showManyErrorsPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h4 className="text-base font-bold text-slate-900">
              Dużo poprawek odczytu AI
            </h4>
            <p className="text-sm text-slate-600">
              Postaraj się przepisać ładniej swój przykład i zrób zdjęcie jeszcze raz — albo dokończ poprawki ręcznie na klawiaturze.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowManyErrorsPopup(false);
                  setDismissedManyErrorsPopup(true);
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Poprawię ręcznie do końca
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowManyErrorsPopup(false);
                  onRetakePhoto();
                }}
                className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Przepiszę i zrobię zdjęcie ponownie
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
