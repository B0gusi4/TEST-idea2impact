import { prisma } from '../prisma';
import type {
  DiagnosisDecision,
  ErrorType,
  HighlightedStep,
  SkillStatus,
  SubmissionReviewItem,
  TaskItem,
  TutorDiagnosisResponse,
} from '../types';
import { generateDiagnosisNarrative } from './gemini';

export function parseTaskItem(t: {
  id: string;
  title: string;
  promptText: string;
  promptLatex: string | null;
  skillId: string;
  difficulty: number;
  hintsJson: string;
  skill: { name: string };
}): TaskItem {
  let hints: [string, string, string] = ['Sprawdź treść zadania.', 'Rozpisz krok po kroku.', 'Spróbuj prostszy przykład.'];
  try {
    const parsed = JSON.parse(t.hintsJson) as string[];
    if (Array.isArray(parsed) && parsed.length >= 3) {
      hints = [parsed[0], parsed[1], parsed[2]];
    }
  } catch {
    // keep default hints
  }

  return {
    id: t.id,
    title: t.title,
    promptText: t.promptText,
    promptLatex: t.promptLatex,
    skillId: t.skillId,
    skillName: t.skill.name,
    difficulty: (Math.min(3, Math.max(1, t.difficulty)) as 1 | 2 | 3),
    hints,
  };
}

export async function computeDeterministicDiagnosis(studentId: string) {
  const student = await prisma.user.findUnique({
    where: { id: studentId },
    include: {
      discussedSkills: true,
    },
  });

  if (!student) return null;

  const submissionsWithTask = await prisma.submission.findMany({
    where: { studentId },
    orderBy: { createdAt: 'desc' },
    include: {
      assignment: {
        include: {
          task: { include: { skill: true } },
        },
      },
    },
  });

  const skills = await prisma.skillNode.findMany({ orderBy: { order: 'asc' } });
  const discussedMap = new Map<string, Date>();
  for (const ds of student.discussedSkills) {
    const prev = discussedMap.get(ds.skillId);
    if (!prev || ds.discussedAt > prev) discussedMap.set(ds.skillId, ds.discussedAt);
  }

  const recurringCounts = new Map<string, { skillName: string; occurrences: number }>();

  const reviewItems: SubmissionReviewItem[] = submissionsWithTask.map((s) => {
    const skill = s.assignment.task.skill;
    const discussedAt = discussedMap.get(skill.id);
    const isRecurring =
      s.isRecurringError ||
      (s.errorType === 'CONCEPTUAL' && Boolean(discussedAt && discussedAt < s.createdAt));

    if (isRecurring) {
      const cur = recurringCounts.get(skill.id) ?? { skillName: skill.name, occurrences: 0 };
      cur.occurrences += 1;
      recurringCounts.set(skill.id, cur);
    }

    let highlightedSteps: HighlightedStep[] = [];
    try {
      highlightedSteps = JSON.parse(s.highlightedStepsJson) as HighlightedStep[];
    } catch {
      highlightedSteps = [];
    }

    return {
      id: s.id,
      assignmentId: s.assignmentId,
      taskTitle: s.assignment.task.title,
      skillName: skill.name,
      confidencePercent: s.confidencePercent,
      errorType: s.errorType as ErrorType,
      isRecurringError: isRecurring,
      stuckLevel: s.stuckLevel,
      highlightedSteps,
      aiSummary: s.aiSummary,
      createdAt: s.createdAt.toISOString(),
    };
  });

  const skillGraph: SkillStatus[] = skills.map((sk) => {
    const subs = submissionsWithTask.filter((s) => s.assignment.task.skillId === sk.id);
    if (subs.length === 0) {
      return {
        skillId: sk.id,
        slug: sk.slug,
        name: sk.name,
        order: sk.order,
        mastery: 'UNKNOWN',
        avgConfidencePercent: null,
      };
    }

    const avgConf = Math.round(subs.reduce((acc, s) => acc + s.confidencePercent, 0) / subs.length);
    const hasConceptual = subs.some((s) => s.errorType === 'CONCEPTUAL');
    const hasFragileSignal = subs.some((s) => s.errorType === 'ARITHMETIC' || s.errorType === 'UNCLEAR') || avgConf < 50;

    const mastery: SkillStatus['mastery'] = hasConceptual
      ? 'GAP'
      : hasFragileSignal
        ? 'FRAGILE'
        : 'MASTERED';

    return {
      skillId: sk.id,
      slug: sk.slug,
      name: sk.name,
      order: sk.order,
      mastery,
      avgConfidencePercent: avgConf,
    };
  });

  const recurringErrorAlerts = Array.from(recurringCounts.values()).map((r) => ({
    skillName: r.skillName,
    message: `Błąd metodyczny w „${r.skillName}” powrócił po wcześniejszym omówieniu na zajęciach.`,
    occurrences: r.occurrences,
  }));

  const avgConfidenceAll =
    submissionsWithTask.length > 0
      ? Math.round(submissionsWithTask.reduce((a, s) => a + s.confidencePercent, 0) / submissionsWithTask.length)
      : 0;
  const hasUnclear = submissionsWithTask.some((s) => s.errorType === 'UNCLEAR');
  const hasGap = skillGraph.some((s) => s.mastery === 'GAP');

  let decision: DiagnosisDecision;
  let diagnosisConfidencePercent: number;

  if (submissionsWithTask.length < 3 && (avgConfidenceAll < 35 || hasUnclear || submissionsWithTask.length === 0)) {
    decision = 'INSUFFICIENT_DATA';
    diagnosisConfidencePercent = Math.max(15, Math.min(40, avgConfidenceAll || 20));
  } else if (hasGap || recurringErrorAlerts.length > 0) {
    decision = 'REMEDIATE_GAP';
    diagnosisConfidencePercent = 88;
  } else {
    decision = 'PROCEED_CURRENT';
    diagnosisConfidencePercent = Math.max(70, avgConfidenceAll);
  }

  return {
    student,
    submissionsWithTask,
    reviewItems,
    skillGraph,
    recurringErrorAlerts,
    decision,
    diagnosisConfidencePercent,
  };
}

export async function buildTutorDiagnosis(
  studentId: string
): Promise<(TutorDiagnosisResponse & { usedFallback: boolean }) | null> {
  const det = await computeDeterministicDiagnosis(studentId);
  if (!det) return null;

  const { student, submissionsWithTask, reviewItems, skillGraph, recurringErrorAlerts, decision, diagnosisConfidencePercent } = det;

  // Always-present recommendedTasks from org bank
  const orgTasks = await prisma.task.findMany({
    where: { organizationId: student.organizationId },
    include: { skill: true },
    orderBy: [{ difficulty: 'asc' }, { createdAt: 'asc' }],
  });

  const gapSkillIds = new Set(skillGraph.filter((s) => s.mastery === 'GAP').map((s) => s.skillId));
  let recommendedRaw = orgTasks.filter((t) => {
    if (decision === 'REMEDIATE_GAP') return gapSkillIds.has(t.skillId);
    if (decision === 'INSUFFICIENT_DATA') return t.difficulty <= 2 && t.skill.order <= 3;
    return t.difficulty >= 2 || t.skill.order >= 3;
  });

  if (recommendedRaw.length === 0) {
    recommendedRaw = orgTasks.slice(0, 3);
  } else if (recommendedRaw.length < 2 && orgTasks.length > recommendedRaw.length) {
    const usedIds = new Set(recommendedRaw.map((t) => t.id));
    recommendedRaw = [...recommendedRaw, ...orgTasks.filter((t) => !usedIds.has(t.id))].slice(0, 3);
  } else {
    recommendedRaw = recommendedRaw.slice(0, 4);
  }

  // Global learning context: org-wide tutor overrides + effective bank tasks
  const overrides = await prisma.diagnosisConfirmation.findMany({
    where: {
      organizationId: student.organizationId,
      tutorNote: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  const tutorNotes = overrides
    .filter((o) => o.confirmedDecision !== o.proposedDecision && o.tutorNote?.trim())
    .slice(0, 5)
    .map((o) => `${o.proposedDecision}->${o.confirmedDecision}: ${o.tutorNote}`);

  const effectiveSubs = await prisma.submission.findMany({
    where: { errorType: 'NONE', assignment: { task: { organizationId: student.organizationId } } },
    include: { assignment: { include: { task: true } } },
    take: 5,
  });
  const effectiveTaskTitles = Array.from(new Set(effectiveSubs.map((s) => s.assignment.task.title)));

  const narrative = await generateDiagnosisNarrative({
    organizationId: student.organizationId,
    studentName: student.name,
    decision,
    skillGraph,
    submissions: reviewItems,
    recurringErrorAlerts,
    tutorNotes,
    effectiveTaskTitles,
  });

  const latestConfirmation = await prisma.diagnosisConfirmation.findFirst({
    where: { studentId: student.id },
    orderBy: { createdAt: 'desc' },
  });
  const latestSubmissionDate = submissionsWithTask[0]?.createdAt;
  const confirmedByTutor = Boolean(
    latestConfirmation && (!latestSubmissionDate || latestConfirmation.createdAt >= latestSubmissionDate)
  );

  return {
    student: {
      id: student.id,
      name: student.name,
      nickname: student.nickname ?? student.name,
      grade: student.grade ?? 'Klasa VI',
    },
    decision,
    diagnosisConfidencePercent,
    headline: narrative.data.headline,
    reasoning: narrative.data.reasoning,
    controlQuestions:
      decision === 'INSUFFICIENT_DATA'
        ? (narrative.data.controlQuestions?.length === 2
            ? narrative.data.controlQuestions
            : [
                'Co oznacza licznik i mianownik w ułamku 2/7?',
                'Czy w zadaniu 1/2 + 1/3 można dodać mianowniki 2 + 3? Dlaczego?',
              ])
        : [],
    recurringErrorAlerts,
    skillGraph,
    submissions: reviewItems,
    recommendedTasks: recommendedRaw.map(parseTaskItem),
    confirmedByTutor,
    ...(narrative.aiFallbackNotice ? { aiFallbackNotice: narrative.aiFallbackNotice } : {}),
    usedFallback: narrative.usedFallback,
  };
}
