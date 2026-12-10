import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '../prisma';
import type {
  DiagnosisDecision,
  ErrorType,
  HighlightedStep,
  SkillStatus,
  SubmissionReviewItem,
} from '../types';

const FALLBACK_NOTICE = 'Model AI nie odpowiedział — użyto trybu zapasowego.';

function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasRealKey = Boolean(apiKey && apiKey !== 'your_gemini_api_key_here');
  const mockMode = process.env.GEMINI_MOCK_MODE === 'true';
  const modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
  return { apiKey, hasRealKey, mockMode, modelName };
}

export interface GeminiResult<T> {
  data: T;
  usedFallback: boolean;
  aiFallbackNotice?: string;
}

async function callGeminiJson<T>(opts: {
  organizationId: string;
  prompt: string;
  imagePart?: { inlineData: { data: string; mimeType: string } };
  fallback: () => T;
}): Promise<GeminiResult<T>> {
  const { apiKey, hasRealKey, mockMode, modelName } = getGeminiConfig();
  if (mockMode || !hasRealKey || !apiKey) {
    return { data: opts.fallback(), usedFallback: true, aiFallbackNotice: FALLBACK_NOTICE };
  }

  const modelsToTry = modelName === 'gemini-3.5-flash-lite'
    ? [modelName]
    : [modelName, 'gemini-3.5-flash-lite'];

  const genAI = new GoogleGenerativeAI(apiKey);
  const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [opts.prompt];
  if (opts.imagePart) parts.push(opts.imagePart);

  for (const candidateModel of modelsToTry) {
    try {
      const model = genAI.getGenerativeModel({
        model: candidateModel,
        generationConfig: { responseMimeType: 'application/json' },
      });

      const result = await model.generateContent(parts);
      const text = result.response.text();
      const parsed = JSON.parse(text) as T;

      const usage = result.response.usageMetadata;
      if (usage) {
        await prisma.organization.update({
          where: { id: opts.organizationId },
          data: {
            totalPromptTokens: { increment: usage.promptTokenCount ?? 0 },
            totalCompletionTokens: { increment: usage.candidatesTokenCount ?? 0 },
          },
        });
      }

      return { data: parsed, usedFallback: false };
    } catch (err) {
      console.warn(
        `Gemini (${candidateModel}) failed:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  return { data: opts.fallback(), usedFallback: true, aiFallbackNotice: FALLBACK_NOTICE };
}

export async function transcribeHandwritingToLatex(opts: {
  organizationId: string;
  imageBuffer?: Buffer;
  mimeType?: string;
  demoImageText?: string;
  taskPromptLatex?: string | null;
}): Promise<
  GeminiResult<{ stepsLatex: string[]; lowReadabilityWarning: boolean; warningMessage?: string }>
> {
  const fallback = () => {
    if (opts.demoImageText?.trim()) {
      const lines = opts.demoImageText
        .split(/\r?\n|;/)
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        stepsLatex: lines.length ? lines : ['?'],
        lowReadabilityWarning: lines.length === 0,
        ...(lines.length === 0 ? { warningMessage: 'Brak czytelnych kroków na zdjęciu.' } : {}),
      };
    }
    if (opts.imageBuffer && opts.imageBuffer.length > 0) {
      const sample = opts.taskPromptLatex
        ? [`${opts.taskPromptLatex} = \\frac{5}{12}`]
        : ['\\frac{3}{12} + \\frac{2}{12}', '\\frac{5}{12}'];
      return {
        stepsLatex: sample,
        lowReadabilityWarning: false,
      };
    }
    return {
      stepsLatex: ['?'],
      lowReadabilityWarning: true,
      warningMessage: 'Nie przesłano zdjęcia ani zapisu — popraw kroki ręcznie.',
    };
  };

  if (!opts.imageBuffer || opts.imageBuffer.length === 0) {
    return {
      data: fallback(),
      usedFallback: true,
      aiFallbackNotice: FALLBACK_NOTICE,
    };
  }

  // OCR-only prompt: strictly forbids evaluating math correctness or OCR confidence
  const prompt =
    'Jesteś wyłącznie narzędziem OCR dla matematyki szkolnej (klasa VI, ułamki). ' +
    'Odczytaj kroki zapisane na zdjęciu i zwróć JSON: {"stepsLatex": string[], "lowReadabilityWarning": boolean}. ' +
    'NIE oceniaj, czy matematyka jest poprawna, ani czy dobrze odczytałeś. Tylko przepisz zapis do LaTeX.';

  const res = await callGeminiJson<{ stepsLatex: string[]; lowReadabilityWarning?: boolean }>({
    organizationId: opts.organizationId,
    prompt,
    imagePart: {
      inlineData: {
        data: opts.imageBuffer.toString('base64'),
        mimeType: opts.mimeType || 'image/jpeg',
      },
    },
    fallback,
  });

  const steps = Array.isArray(res.data.stepsLatex) && res.data.stepsLatex.length > 0
    ? res.data.stepsLatex
    : ['?'];
  const lowReadabilityWarning = Boolean(res.data.lowReadabilityWarning);
  return {
    data: {
      stepsLatex: steps,
      lowReadabilityWarning,
      ...(res.usedFallback ? { warningMessage: FALLBACK_NOTICE } : {}),
    },
    usedFallback: res.usedFallback,
    aiFallbackNotice: res.aiFallbackNotice,
  };
}

function normalizeLatex(s: string): string {
  return s.replace(/\s+/g, '').replace(/\\cdot/g, '*');
}

export async function analyzeVerifiedSteps(opts: {
  organizationId: string;
  taskPrompt: string;
  promptLatex?: string | null;
  expectedSteps: string[];
  verifiedStepsLatex: string[];
  confidencePercent: number;
}): Promise<
  GeminiResult<{
    errorType: ErrorType;
    highlightedSteps: HighlightedStep[];
    studentFeedback: string;
    aiSummary: string;
  }>
> {
  const fallback = () => {
    const joined = normalizeLatex(opts.verifiedStepsLatex.join(' '));
    const lastExpected = normalizeLatex(opts.expectedSteps[opts.expectedSteps.length - 1] ?? '');

    if (!joined || joined === '?' || opts.verifiedStepsLatex.every((s) => s.trim() === '?')) {
      return {
        errorType: 'UNCLEAR' as ErrorType,
        highlightedSteps: opts.verifiedStepsLatex.map((latex, lineIndex) => ({
          lineIndex,
          latex,
          status: 'UNCLEAR' as const,
          comment: 'Zapis niepełny — brakuje kroków pośrednich.',
        })),
        studentFeedback: 'Zapis jest niepełny. Spróbuj dopisać pierwszy krok obliczeń.',
        aiSummary: 'Zapis niepełny lub nieczytelny — brak danych do pełnej oceny.',
      };
    }

    // Check if final expected answer appears in verified steps
    if (lastExpected && joined.includes(lastExpected)) {
      return {
        errorType: 'NONE' as ErrorType,
        highlightedSteps: opts.verifiedStepsLatex.map((latex, lineIndex) => ({
          lineIndex,
          latex,
          status: 'OK' as const,
        })),
        studentFeedback: 'Świetna robota! Rozwiązanie jest poprawne.',
        aiSummary: `Poprawne rozwiązanie (pewność ucznia: ${opts.confidencePercent}%).`,
      };
    }

    // Heuristic: lost minus sign when expected answer is negative
    if (lastExpected.startsWith('-') && !joined.includes('-\\frac') && joined.includes(lastExpected.slice(1))) {
      return {
        errorType: 'ARITHMETIC' as ErrorType,
        highlightedSteps: opts.verifiedStepsLatex.map((latex, lineIndex) => ({
          lineIndex,
          latex,
          status: lineIndex === opts.verifiedStepsLatex.length - 1 ? ('ARITHMETIC_ERROR' as const) : ('OK' as const),
          ...(lineIndex === opts.verifiedStepsLatex.length - 1
            ? { comment: 'Zgubiony znak minus w wyniku końcowym.' }
            : {}),
        })),
        studentFeedback: 'Prawie dobrze! Sprawdź znak minus w ostatnim kroku.',
        aiSummary: 'Błąd rachunkowy (zgubiony znak minus) przy poprawnej metodzie.',
      };
    }

    // Otherwise treat as conceptual/methodical error on fraction operations
    return {
      errorType: 'CONCEPTUAL' as ErrorType,
      highlightedSteps: opts.verifiedStepsLatex.map((latex, lineIndex) => ({
        lineIndex,
        latex,
        status: lineIndex === opts.verifiedStepsLatex.length - 1 ? ('CONCEPTUAL_ERROR' as const) : ('OK' as const),
        ...(lineIndex === opts.verifiedStepsLatex.length - 1
          ? { comment: 'Błąd metodyczny — sprawdź wspólny mianownik lub sposób przekształcenia ułamków.' }
          : {}),
      })),
      studentFeedback: 'Zwróć uwagę na metodę — pamiętaj o wspólnym mianowniku przed dodawaniem lub odejmowaniem.',
      aiSummary: 'Błąd metodyczny w działaniach na ułamkach.',
    };
  };

  const prompt =
    'Przeanalizuj zweryfikowane przez ucznia kroki (klasa VI, ułamki). ' +
    `Zadanie: ${opts.taskPrompt} (${opts.promptLatex ?? ''}). ` +
    `Oczekiwane kroki: ${JSON.stringify(opts.expectedSteps)}. ` +
    `Kroki ucznia: ${JSON.stringify(opts.verifiedStepsLatex)}. ` +
    `Pewność ucznia: ${opts.confidencePercent}%. ` +
    'Zwróć JSON: {"errorType":"NONE|ARITHMETIC|CONCEPTUAL|UNCLEAR","highlightedSteps":[{"lineIndex":0,"latex":"...","status":"OK|ARITHMETIC_ERROR|CONCEPTUAL_ERROR|UNCLEAR","comment":"..."}],"studentFeedback":"...","aiSummary":"..."}.';

  return callGeminiJson({
    organizationId: opts.organizationId,
    prompt,
    fallback,
  });
}

export async function generateDiagnosisNarrative(opts: {
  organizationId: string;
  studentName: string;
  decision: DiagnosisDecision;
  skillGraph: SkillStatus[];
  submissions: SubmissionReviewItem[];
  recurringErrorAlerts: Array<{ skillName: string; message: string; occurrences: number }>;
  tutorNotes: string[];
  effectiveTaskTitles: string[];
}): Promise<
  GeminiResult<{ headline: string; reasoning: string; controlQuestions?: string[] }>
> {
  const fallback = () => {
    if (opts.decision === 'INSUFFICIENT_DATA') {
      return {
        headline: `${opts.studentName}: za mało danych do pewnej diagnozy`,
        reasoning:
          'Uczeń przesłał tylko nieliczne zadania z bardzo niską pewnością (≤20%) lub niepełnym zapisem. ' +
          'Przed wyborem materiału zadaj 2 krótkie pytania kontrolne na żywo.',
        controlQuestions: [
          'Co oznacza licznik i mianownik w ułamku 2/7 oraz jak dodajemy ułamki o tym samym mianowniku?',
          'Czy w zadaniu 1/2 + 1/3 można dodać mianowniki 2 + 3? Dlaczego tak lub nie?',
        ],
      };
    }

    if (opts.decision === 'REMEDIATE_GAP') {
      const recurringPart =
        opts.recurringErrorAlerts.length > 0
          ? ` Wykryto nawracający błąd w obszarze: ${opts.recurringErrorAlerts.map((a) => a.skillName).join(', ')} mimo wcześniejszego omówienia na zajęciach.`
          : '';
      const gaps = opts.skillGraph
        .filter((s) => s.mastery === 'GAP')
        .map((s) => s.name)
        .join(', ');
      return {
        headline: `${opts.studentName}: zalecane nadrobienie luki (${gaps || 'ułamki'})`,
        reasoning:
          `Podstawy o tym samym mianowniku są opanowane, ale pojawia się luka metodyczna w: ${gaps || 'wspólnym mianowniku'}.${recurringPart} ` +
          'Warto wrócić do mikrokroków i zadań utrwalających z banku.',
      };
    }

    return {
      headline: `${opts.studentName}: gotowy do bieżącego materiału`,
      reasoning:
        'Uczeń poprawnie rozwiązuje zadania z wysoką pewnością. Pojedyncze potknięcia rachunkowe nie blokują dalszej pracy — można przejść do kolejnego poziomu.',
    };
  };

  const prompt =
    'Jesteś asystentem korepetytora matematyki (klasa VI, ułamki). Napisz zwięzłą, naturalną diagnozę po polsku. ' +
    `Uczeń: ${opts.studentName}. Decyzja silnika: ${opts.decision}. ` +
    `Graf umiejętności: ${JSON.stringify(opts.skillGraph.map((s) => ({ name: s.name, mastery: s.mastery, conf: s.avgConfidencePercent })))}. ` +
    `Alerty nawrotów: ${JSON.stringify(opts.recurringErrorAlerts)}. ` +
    `Korekty korepetytorów w organizacji (ucz się z nich): ${JSON.stringify(opts.tutorNotes)}. ` +
    `Skuteczne zadania z banku: ${JSON.stringify(opts.effectiveTaskTitles)}. ` +
    'Zwróć JSON: {"headline":"...","reasoning":"...","controlQuestions":["...","..."] (tylko gdy INSUFFICIENT_DATA, inaczej [])}.';

  return callGeminiJson({
    organizationId: opts.organizationId,
    prompt,
    fallback,
  });
}

export async function generateStuckHint(opts: {
  organizationId: string;
  taskPrompt: string;
  promptLatex?: string | null;
  defaultHints: [string, string, string];
  newLevel: 1 | 2 | 3;
  currentStepsLatex?: string[];
  imageBuffer?: Buffer;
  mimeType?: string;
}): Promise<GeminiResult<{ hintText: string; detectedStepsLatex?: string[] }>> {
  const defaultHint = opts.defaultHints[opts.newLevel - 1] ?? opts.defaultHints[0];
  const hasImage = Boolean(opts.imageBuffer && opts.imageBuffer.length > 0);
  const hasContext = Boolean(hasImage || (opts.currentStepsLatex && opts.currentStepsLatex.length > 0));

  if (!hasContext) {
    return { data: { hintText: defaultHint }, usedFallback: false };
  }

  const fallbackSteps = opts.promptLatex ? [opts.promptLatex] : ['1/2 + 1/3'];
  const prompt =
    `Uczeń utknął na poziomie ${opts.newLevel}/3 (1=mała wskazówka, 2=pół kroku, 3=łatwiejszy mikrokrok). ` +
    `Zadanie: ${opts.taskPrompt} (${opts.promptLatex ?? ''}). ` +
    (opts.currentStepsLatex?.length ? `Dotychczasowe kroki ucznia: ${JSON.stringify(opts.currentStepsLatex)}. ` : '') +
    'Podaj jedną krótką, konkretną podpowiedź po polsku dokładnie do miejsca, w którym utknął uczeń. ' +
    (hasImage
      ? 'Odczytaj też kroki ze zdjęcia do LaTeX i zwróć JSON: {"hintText":"...","detectedStepsLatex":["..."]}.'
      : 'Zwróć JSON: {"hintText":"..."}.');

  const res = await callGeminiJson<{ hintText: string; detectedStepsLatex?: string[] }>({
    organizationId: opts.organizationId,
    prompt,
    imagePart: hasImage
      ? {
          inlineData: {
            data: opts.imageBuffer!.toString('base64'),
            mimeType: opts.mimeType || 'image/jpeg',
          },
        }
      : undefined,
    fallback: () =>
      hasImage
        ? { hintText: defaultHint, detectedStepsLatex: fallbackSteps }
        : { hintText: defaultHint },
  });

  if (hasImage && (!Array.isArray(res.data.detectedStepsLatex) || res.data.detectedStepsLatex.length === 0)) {
    return {
      ...res,
      data: { hintText: res.data.hintText, detectedStepsLatex: fallbackSteps },
    };
  }
  if (!hasImage && res.data.detectedStepsLatex !== undefined) {
    return { ...res, data: { hintText: res.data.hintText } };
  }
  return res;
}
