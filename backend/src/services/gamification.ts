import { prisma } from '../prisma';
import type { ErrorType, LeaderboardEntry } from '../types';

const BASE_XP: Record<ErrorType, number> = {
  NONE: 30,
  ARITHMETIC: 25,
  CONCEPTUAL: 20,
  UNCLEAR: 15,
};

export async function awardVerificationXp(opts: {
  studentId: string;
  assignmentId: string;
  errorType: ErrorType;
  difficulty: number;
}): Promise<{ xpAwarded: number; antiFarmingNotice?: string; streakCycles: number }> {
  const assignment = await prisma.assignment.findUnique({ where: { id: opts.assignmentId } });
  const user = await prisma.user.findUnique({ where: { id: opts.studentId } });
  if (!assignment || !user) {
    return { xpAwarded: 0, streakCycles: user?.streakCycles ?? 0 };
  }

  if (assignment.xpGranted) {
    if (assignment.status !== 'COMPLETED') {
      await prisma.assignment.update({ where: { id: assignment.id }, data: { status: 'COMPLETED' } });
    }
    return {
      xpAwarded: 0,
      antiFarmingNotice: 'XP za to zadanie zostało już przyznane wcześniej — brak dodatkowych punktów za powtórne wysłanie.',
      streakCycles: user.streakCycles,
    };
  }

  const base = BASE_XP[opts.errorType] ?? 15;
  const xpAwarded = base + (opts.difficulty >= 2 ? 5 : 0);

  await prisma.assignment.update({
    where: { id: assignment.id },
    data: { status: 'COMPLETED', xpGranted: true },
  });

  let bonusXp = 0;
  let newStreakCycles = user.streakCycles;

  // Cycle streak: increments when ALL assigned tasks in this cycleId are COMPLETED
  const cycleAssignments = await prisma.assignment.findMany({
    where: { studentId: opts.studentId, cycleId: assignment.cycleId },
  });
  if (cycleAssignments.length > 0 && cycleAssignments.every((a) => a.status === 'COMPLETED')) {
    newStreakCycles += 1;
  }

  // Update SessionQuests -> MonthlyGoal locally
  const hadPriorError =
    opts.errorType === 'NONE' &&
    (await prisma.submission.count({
      where: { studentId: opts.studentId, errorType: { in: ['ARITHMETIC', 'CONCEPTUAL'] } },
    })) > 0;

  const activeQuests = await prisma.sessionQuest.findMany({
    where: { studentId: opts.studentId, completed: false },
  });

  let newlyCompletedQuests = 0;
  for (const quest of activeQuests) {
    const isErrorFixQuest = quest.title.toLowerCase().includes('błąd');
    if (isErrorFixQuest && !hadPriorError) continue;

    const nextCurrent = Math.min(quest.target, quest.current + 1);
    const completed = nextCurrent >= quest.target;
    await prisma.sessionQuest.update({
      where: { id: quest.id },
      data: { current: nextCurrent, completed },
    });
    if (completed) {
      bonusXp += quest.xpReward;
      newlyCompletedQuests += 1;
    }
  }

  if (newlyCompletedQuests > 0) {
    const goal = await prisma.monthlyGoal.findFirst({ where: { studentId: opts.studentId } });
    if (goal) {
      const questsCompleted = goal.questsCompleted + newlyCompletedQuests;
      await prisma.monthlyGoal.update({
        where: { id: goal.id },
        data: {
          questsCompleted,
          unlocked: questsCompleted >= goal.questsTarget,
        },
      });
    }
  }

  await prisma.user.update({
    where: { id: opts.studentId },
    data: {
      weeklyXp: { increment: xpAwarded + bonusXp },
      totalXp: { increment: xpAwarded + bonusXp },
      streakCycles: newStreakCycles,
    },
  });

  return { xpAwarded, streakCycles: newStreakCycles };
}

export async function getWeeklyLeaderboard(
  organizationId: string,
  currentUserId: string
): Promise<LeaderboardEntry[]> {
  const students = await prisma.user.findMany({
    where: { organizationId, role: 'STUDENT', leaderboardOptIn: true },
    orderBy: [{ weeklyXp: 'desc' }, { streakCycles: 'desc' }],
    select: { id: true, nickname: true, name: true, weeklyXp: true, streakCycles: true },
  });

  return students.map((s, idx) => ({
    rank: idx + 1,
    nickname: s.nickname || s.name,
    weeklyXp: s.weeklyXp,
    streakCycles: s.streakCycles,
    isCurrentUser: s.id === currentUserId,
  }));
}
