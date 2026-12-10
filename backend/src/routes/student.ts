import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth';
import { prisma } from '../prisma';
import { parseTaskItem } from '../services/diagnosis';
import { awardVerificationXp, getWeeklyLeaderboard } from '../services/gamification';
import {
  analyzeVerifiedSteps,
  generateStuckHint,
  transcribeHandwritingToLatex,
} from '../services/gemini';
import type {
  AssignmentStatus,
  AssignmentType,
  ErrorType,
  OcrResponse,
  StuckResponse,
  StudentDashboardResponse,
  UpdateStudentPreferencesRequest,
  VerifySubmissionRequest,
  VerifySubmissionResponse,
} from '../types';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(requireAuth, requireRole('STUDENT'));

router.get('/dashboard', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    res.status(404).json({ error: 'Uczeń nie istnieje' });
    return;
  }

  const assignments = await prisma.assignment.findMany({
    where: { studentId: user.id },
    include: {
      task: { include: { skill: true } },
      submissions: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { createdAt: 'desc' },
  });

  const sessionQuests = await prisma.sessionQuest.findMany({
    where: { studentId: user.id },
    orderBy: { id: 'asc' },
  });

  const monthlyGoal = await prisma.monthlyGoal.findFirst({ where: { studentId: user.id } });
  const weeklyLeaderboard = await getWeeklyLeaderboard(user.organizationId, user.id);

  const body: StudentDashboardResponse = {
    student: {
      id: user.id,
      name: user.name,
      nickname: user.nickname ?? user.name,
      leaderboardOptIn: user.leaderboardOptIn,
      streakCycles: user.streakCycles,
      weeklyXp: user.weeklyXp,
      totalXp: user.totalXp,
    },
    assignments: assignments.map((a) => ({
      assignmentId: a.id,
      task: parseTaskItem(a.task),
      type: a.type as AssignmentType,
      status: a.status as AssignmentStatus,
      ...(a.submissions[0]
        ? {
            lastErrorType: a.submissions[0].errorType as ErrorType,
            lastConfidencePercent: a.submissions[0].confidencePercent,
          }
        : {}),
    })),
    sessionQuests: sessionQuests.map((q) => ({
      id: q.id,
      title: q.title,
      current: q.current,
      target: q.target,
      completed: q.completed,
      xpReward: q.xpReward,
    })),
    monthlyGoal: monthlyGoal
      ? {
          monthLabel: monthlyGoal.monthLabel,
          badgeName: monthlyGoal.badgeName,
          questsCompleted: monthlyGoal.questsCompleted,
          questsTarget: monthlyGoal.questsTarget,
          unlocked: monthlyGoal.unlocked,
        }
      : {
          monthLabel: 'Grudzień 2026',
          badgeName: 'Mistrz Wytrwałości',
          questsCompleted: 0,
          questsTarget: 8,
          unlocked: false,
        },
    weeklyLeaderboard,
    weekResetLabel: 'Reset rankingu: niedziela 23:59',
  };

  res.json(body);
});

router.patch('/preferences', async (req, res) => {
  const { nickname, leaderboardOptIn } = (req.body ?? {}) as UpdateStudentPreferencesRequest;
  await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      ...(typeof nickname === 'string' && nickname.trim() ? { nickname: nickname.trim() } : {}),
      ...(typeof leaderboardOptIn === 'boolean' ? { leaderboardOptIn } : {}),
    },
  });
  res.json({ ok: true });
});

router.post('/submissions/ocr', upload.single('image'), async (req, res) => {
  const assignmentId = typeof req.body?.assignmentId === 'string' ? req.body.assignmentId : '';
  const demoImageText = typeof req.body?.demoImageText === 'string' ? req.body.demoImageText : undefined;

  if (!assignmentId) {
    res.status(400).json({ error: 'Podaj assignmentId' });
    return;
  }

  if (!req.file && (!demoImageText || !demoImageText.trim())) {
    res.status(400).json({ error: 'Prześlij zdjęcie lub podaj tekst zadania.' });
    return;
  }

  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, studentId: req.user!.id },
    include: { task: true },
  });
  if (!assignment) {
    res.status(404).json({ error: 'Zadanie nie istnieje' });
    return;
  }

  const ocr = await transcribeHandwritingToLatex({
    organizationId: req.user!.organizationId,
    imageBuffer: req.file?.buffer,
    mimeType: req.file?.mimetype,
    demoImageText,
    taskPromptLatex: assignment.task.promptLatex,
  });

  const submission = await prisma.submission.create({
    data: {
      assignmentId: assignment.id,
      studentId: req.user!.id,
      rawOcrLatexJson: JSON.stringify(ocr.data.stepsLatex),
      verifiedLatexJson: JSON.stringify(ocr.data.stepsLatex),
      highlightedStepsJson: JSON.stringify([]),
      stuckLevel: assignment.stuckLevel,
    },
  });

  if (assignment.status === 'ASSIGNED') {
    await prisma.assignment.update({ where: { id: assignment.id }, data: { status: 'IN_PROGRESS' } });
  }

  if (ocr.usedFallback) res.setHeader('x-ai-fallback', 'true');
  const body: OcrResponse = {
    submissionId: submission.id,
    stepsLatex: ocr.data.stepsLatex,
    lowReadabilityWarning: ocr.data.lowReadabilityWarning,
    ...(ocr.data.warningMessage ? { warningMessage: ocr.data.warningMessage } : {}),
    ...(ocr.aiFallbackNotice ? { aiFallbackNotice: ocr.aiFallbackNotice } : {}),
  };
  res.json(body);
});

router.post('/submissions/:submissionId/verify', async (req, res) => {
  const { verifiedStepsLatex, editCount, confidencePercent } = (req.body ?? {}) as Partial<VerifySubmissionRequest>;
  if (!Array.isArray(verifiedStepsLatex) || typeof confidencePercent !== 'number') {
    res.status(400).json({ error: 'Podaj verifiedStepsLatex[] oraz confidencePercent' });
    return;
  }

  const submission = await prisma.submission.findFirst({
    where: { id: String(req.params.submissionId), studentId: req.user!.id },
    include: {
      assignment: {
        include: { task: { include: { skill: true } } },
      },
    },
  });
  if (!submission) {
    res.status(404).json({ error: 'Zgłoszenie nie istnieje' });
    return;
  }

  let expectedSteps: string[] = [];
  try {
    expectedSteps = JSON.parse(submission.assignment.task.expectedStepsJson) as string[];
  } catch {
    expectedSteps = [];
  }

  const clampedConfidence = Math.min(100, Math.max(0, Math.round(confidencePercent)));
  const analysis = await analyzeVerifiedSteps({
    organizationId: req.user!.organizationId,
    taskPrompt: submission.assignment.task.promptText,
    promptLatex: submission.assignment.task.promptLatex,
    expectedSteps,
    verifiedStepsLatex,
    confidencePercent: clampedConfidence,
  });

  const discussed = await prisma.discussedSkill.findFirst({
    where: {
      studentId: req.user!.id,
      skillId: submission.assignment.task.skillId,
      discussedAt: { lt: submission.createdAt },
    },
  });
  const isRecurringError = analysis.data.errorType === 'CONCEPTUAL' && Boolean(discussed);

  const xpResult = await awardVerificationXp({
    studentId: req.user!.id,
    assignmentId: submission.assignmentId,
    errorType: analysis.data.errorType,
    difficulty: submission.assignment.task.difficulty,
  });

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      verifiedLatexJson: JSON.stringify(verifiedStepsLatex),
      editCount: Number(editCount ?? 0),
      confidencePercent: clampedConfidence,
      errorType: analysis.data.errorType,
      isRecurringError,
      highlightedStepsJson: JSON.stringify(analysis.data.highlightedSteps),
      aiSummary: analysis.data.aiSummary,
      xpAwarded: xpResult.xpAwarded,
    },
  });

  if (analysis.usedFallback) res.setHeader('x-ai-fallback', 'true');
  const body: VerifySubmissionResponse = {
    submissionId: submission.id,
    errorType: analysis.data.errorType,
    isRecurringError,
    highlightedSteps: analysis.data.highlightedSteps,
    studentFeedback: analysis.data.studentFeedback,
    xpAwarded: xpResult.xpAwarded,
    ...(xpResult.antiFarmingNotice ? { antiFarmingNotice: xpResult.antiFarmingNotice } : {}),
    streakCycles: xpResult.streakCycles,
    ...(analysis.aiFallbackNotice ? { aiFallbackNotice: analysis.aiFallbackNotice } : {}),
  };
  res.json(body);
});

router.post('/assignments/:assignmentId/stuck', upload.single('image'), async (req, res) => {
  const assignment = await prisma.assignment.findFirst({
    where: { id: String(req.params.assignmentId), studentId: req.user!.id },
    include: { task: { include: { skill: true } } },
  });
  if (!assignment) {
    res.status(404).json({ error: 'Zadanie nie istnieje' });
    return;
  }

  const rawLevel = Number(req.body?.currentLevel ?? assignment.stuckLevel ?? 0);
  const newLevel = Math.min(3, Math.max(1, rawLevel + 1)) as 1 | 2 | 3;

  let currentStepsLatex: string[] | undefined;
  const rawSteps = req.body?.currentStepsLatex;
  if (Array.isArray(rawSteps)) {
    currentStepsLatex = rawSteps.map(String);
  } else if (typeof rawSteps === 'string' && rawSteps.trim()) {
    try {
      const parsed = JSON.parse(rawSteps);
      if (Array.isArray(parsed)) currentStepsLatex = parsed.map(String);
    } catch {
      currentStepsLatex = [rawSteps];
    }
  }

  await prisma.assignment.update({
    where: { id: assignment.id },
    data: {
      stuckLevel: newLevel,
      status: assignment.status === 'ASSIGNED' ? 'IN_PROGRESS' : assignment.status,
    },
  });

  const latestSub = await prisma.submission.findFirst({
    where: { assignmentId: assignment.id, studentId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  if (latestSub) {
    await prisma.submission.update({ where: { id: latestSub.id }, data: { stuckLevel: newLevel } });
  }

  const taskItem = parseTaskItem(assignment.task);
  const hintRes = await generateStuckHint({
    organizationId: req.user!.organizationId,
    taskPrompt: assignment.task.promptText,
    promptLatex: assignment.task.promptLatex,
    defaultHints: taskItem.hints,
    newLevel,
    currentStepsLatex,
    imageBuffer: req.file?.buffer,
    mimeType: req.file?.mimetype,
  });

  let easierMicroStepTask = undefined;
  if (newLevel === 3) {
    const micro = await prisma.task.findFirst({
      where: {
        organizationId: req.user!.organizationId,
        difficulty: 1,
        id: { not: assignment.taskId },
      },
      include: { skill: true },
      orderBy: { createdAt: 'asc' },
    });
    if (micro) easierMicroStepTask = parseTaskItem(micro);
  }

  if (hintRes.usedFallback) res.setHeader('x-ai-fallback', 'true');
  const body: StuckResponse = {
    newLevel,
    hintText: hintRes.data.hintText,
    ...(hintRes.data.detectedStepsLatex ? { detectedStepsLatex: hintRes.data.detectedStepsLatex } : {}),
    ...(easierMicroStepTask ? { easierMicroStepTask } : {}),
    tutorNotified: true,
    ...(hintRes.aiFallbackNotice ? { aiFallbackNotice: hintRes.aiFallbackNotice } : {}),
  };
  res.json(body);
});

export default router;
