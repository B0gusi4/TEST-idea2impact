import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { prisma } from '../prisma';
import { buildTutorDiagnosis, computeDeterministicDiagnosis, parseTaskItem } from '../services/diagnosis';
import type {
  AssignTasksRequest,
  ConfirmDiagnosisRequest,
  CreateTaskRequest,
  TutorStudentSummary,
} from '../types';

const router = Router();
router.use(requireAuth, requireRole('TUTOR'));

router.get('/students', async (req, res) => {
  const students = await prisma.user.findMany({
    where: { organizationId: req.user!.organizationId, role: 'STUDENT', tutorId: req.user!.id },
    include: { assignments: true },
    orderBy: { name: 'asc' },
  });

  const summaries: TutorStudentSummary[] = [];
  for (const s of students) {
    const det = await computeDeterministicDiagnosis(s.id);
    const completedAssignments = s.assignments.filter((a) => a.status === 'COMPLETED').length;
    summaries.push({
      id: s.id,
      name: s.name,
      nickname: s.nickname ?? s.name,
      grade: s.grade ?? 'Klasa VI',
      decision: det?.decision ?? 'INSUFFICIENT_DATA',
      hasRecurringErrorAlert: (det?.recurringErrorAlerts.length ?? 0) > 0,
      completedAssignments,
      totalAssignments: s.assignments.length,
      streakCycles: s.streakCycles,
    });
  }

  res.json({ students: summaries });
});

router.get('/students/:studentId/diagnosis', async (req, res) => {
  const student = await prisma.user.findFirst({
    where: { id: req.params.studentId, organizationId: req.user!.organizationId, role: 'STUDENT' },
  });
  if (!student) {
    res.status(404).json({ error: 'Uczeń nie istnieje' });
    return;
  }

  const result = await buildTutorDiagnosis(student.id);
  if (!result) {
    res.status(404).json({ error: 'Brak danych ucznia' });
    return;
  }

  const { usedFallback, ...payload } = result;
  if (usedFallback) res.setHeader('x-ai-fallback', 'true');
  res.json(payload);
});

router.get('/tasks', async (req, res) => {
  const tasks = await prisma.task.findMany({
    where: { organizationId: req.user!.organizationId },
    include: { skill: true },
    orderBy: [{ difficulty: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({ tasks: tasks.map(parseTaskItem) });
});

router.post('/tasks', async (req, res) => {
  const body = (req.body ?? {}) as Partial<CreateTaskRequest>;
  if (!body.title || !body.promptText || !body.skillId || !Array.isArray(body.hints) || body.hints.length < 3) {
    res.status(400).json({ error: 'Podaj title, promptText, skillId oraz 3 podpowiedzi (hints)' });
    return;
  }

  const skill = await prisma.skillNode.findUnique({ where: { id: body.skillId } });
  if (!skill) {
    res.status(400).json({ error: 'Nieprawidłowy skillId' });
    return;
  }

  const created = await prisma.task.create({
    data: {
      title: body.title.trim(),
      promptText: body.promptText.trim(),
      promptLatex: body.promptLatex?.trim() || null,
      skillId: body.skillId,
      difficulty: Math.min(3, Math.max(1, Number(body.difficulty ?? 1))),
      expectedStepsJson: JSON.stringify([]),
      hintsJson: JSON.stringify(body.hints.slice(0, 3)),
      organizationId: req.user!.organizationId,
      authorTutorId: req.user!.id,
    },
    include: { skill: true },
  });

  res.status(201).json({ task: parseTaskItem(created) });
});

router.post('/students/:studentId/assign', async (req, res) => {
  const { taskIds, type } = (req.body ?? {}) as Partial<AssignTasksRequest>;
  if (!Array.isArray(taskIds) || taskIds.length === 0 || !type) {
    res.status(400).json({ error: 'Podaj taskIds[] oraz type (DIAGNOSTIC | HOMEWORK)' });
    return;
  }

  const student = await prisma.user.findFirst({
    where: { id: req.params.studentId, organizationId: req.user!.organizationId, role: 'STUDENT' },
  });
  if (!student) {
    res.status(404).json({ error: 'Uczeń nie istnieje' });
    return;
  }

  const cycleId = type === 'HOMEWORK' ? 'cycle-2' : 'cycle-1';
  const created = await prisma.assignment.createMany({
    data: taskIds.map((taskId) => ({
      studentId: student.id,
      taskId,
      type,
      status: 'ASSIGNED',
      cycleId,
    })),
  });

  res.status(201).json({ assignedCount: created.count });
});

router.post('/students/:studentId/confirm-diagnosis', async (req, res, next) => {
  try {
    const { decision, tutorNote, discussedSkillIds } = (req.body ?? {}) as Partial<ConfirmDiagnosisRequest>;
    if (!decision || !['REMEDIATE_GAP', 'PROCEED_CURRENT', 'INSUFFICIENT_DATA'].includes(decision)) {
      res.status(400).json({ error: 'Nieprawidłowa decyzja diagnozy' });
      return;
    }

    const student = await prisma.user.findFirst({
      where: { id: req.params.studentId, organizationId: req.user!.organizationId, role: 'STUDENT' },
    });
    if (!student) {
      res.status(404).json({ error: 'Uczeń nie istnieje' });
      return;
    }

    let uniqueSkillIds: string[] = [];
    if (Array.isArray(discussedSkillIds) && discussedSkillIds.length > 0) {
      if (discussedSkillIds.some((id) => typeof id !== 'string' || !id.trim())) {
        res.status(400).json({ error: 'Nieprawidłowy identyfikator umiejętności' });
        return;
      }
      uniqueSkillIds = [...new Set(discussedSkillIds)];
      const existingSkills = await prisma.skillNode.findMany({
        where: { id: { in: uniqueSkillIds } },
        select: { id: true },
      });
      if (existingSkills.length !== uniqueSkillIds.length) {
        res.status(400).json({ error: 'Nieprawidłowy identyfikator umiejętności' });
        return;
      }
    }

    const det = await computeDeterministicDiagnosis(student.id);
    const proposedDecision = det?.decision ?? decision;

    await prisma.diagnosisConfirmation.create({
      data: {
        organizationId: req.user!.organizationId,
        studentId: student.id,
        tutorId: req.user!.id,
        proposedDecision,
        confirmedDecision: decision,
        tutorNote: tutorNote?.trim() || null,
      },
    });

    if (uniqueSkillIds.length > 0) {
      await prisma.discussedSkill.createMany({
        data: uniqueSkillIds.map((skillId) => ({
          studentId: student.id,
          skillId,
        })),
      });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
