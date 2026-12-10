import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Idea2Impact (Fundacja Infiro) demo database...');

  // Clean existing demo data
  await prisma.diagnosisConfirmation.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.sessionQuest.deleteMany();
  await prisma.monthlyGoal.deleteMany();
  await prisma.discussedSkill.deleteMany();
  await prisma.task.deleteMany();
  await prisma.skillNode.deleteMany();
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();

  const passwordHash = await bcrypt.hash('demo123', 10);

  const org = await prisma.organization.create({
    data: {
      name: 'Fundacja Infiro (Pilotaż)',
      aiKeyConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
      ),
      totalPromptTokens: 1420,
      totalCompletionTokens: 580,
    },
  });

  await prisma.user.create({
    data: {
      email: 'admin@infiro.pl',
      passwordHash,
      name: 'Koordynator Infiro',
      role: 'ORG_ADMIN',
      organizationId: org.id,
    },
  });

  const tutor = await prisma.user.create({
    data: {
      email: 'korepetytor@infiro.pl',
      passwordHash,
      name: 'Anna Nowak',
      role: 'TUTOR',
      organizationId: org.id,
    },
  });

  // Scenario 1: Kuba (typical fractions case + recurring error on common denominator)
  const kuba = await prisma.user.create({
    data: {
      email: 'kuba@infiro.pl',
      passwordHash,
      name: 'Kuba Kowalski',
      role: 'STUDENT',
      grade: 'Klasa VI',
      nickname: 'KubaMath',
      leaderboardOptIn: true,
      streakCycles: 2,
      weeklyXp: 135,
      totalXp: 420,
      organizationId: org.id,
      tutorId: tutor.id,
    },
  });

  // Scenario 2: Maja (insufficient data case)
  const maja = await prisma.user.create({
    data: {
      email: 'maja@infiro.pl',
      passwordHash,
      name: 'Maja Zielińska',
      role: 'STUDENT',
      grade: 'Klasa VI',
      nickname: 'MajaStar',
      leaderboardOptIn: true,
      streakCycles: 1,
      weeklyXp: 70,
      totalXp: 110,
      organizationId: org.id,
      tutorId: tutor.id,
    },
  });

  // Extra student for realistic weekly effort leaderboard
  await prisma.user.create({
    data: {
      email: 'olek@infiro.pl',
      passwordHash,
      name: 'Olek Wiśniewski',
      role: 'STUDENT',
      grade: 'Klasa VI',
      nickname: 'OlekLiczby',
      leaderboardOptIn: true,
      streakCycles: 3,
      weeklyXp: 160,
      totalXp: 510,
      organizationId: org.id,
      tutorId: tutor.id,
    },
  });

  // Grade 6 Fractions Prerequisite Graph
  const s1 = await prisma.skillNode.create({
    data: { slug: 'same_denominator', name: 'Dodawanie o tym samym mianowniku', order: 1 },
  });
  const s2 = await prisma.skillNode.create({
    data: {
      slug: 'simplifying',
      name: 'Skracanie i rozszerzanie ułamków',
      order: 2,
      prerequisiteSlug: 'same_denominator',
    },
  });
  const s3 = await prisma.skillNode.create({
    data: {
      slug: 'common_denominator',
      name: 'Sprowadzanie do wspólnego mianownika',
      order: 3,
      prerequisiteSlug: 'simplifying',
    },
  });
  const s4 = await prisma.skillNode.create({
    data: {
      slug: 'diff_denominator_add',
      name: 'Dodawanie i odejmowanie o różnych mianownikach',
      order: 4,
      prerequisiteSlug: 'common_denominator',
    },
  });
  const s5 = await prisma.skillNode.create({
    data: {
      slug: 'mixed_numbers',
      name: 'Działania na liczbach mieszanych',
      order: 5,
      prerequisiteSlug: 'diff_denominator_add',
    },
  });

  // Mark "common_denominator" as previously discussed with Kuba so recurring error detection triggers
  await prisma.discussedSkill.create({
    data: {
      studentId: kuba.id,
      skillId: s3.id,
      discussedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
  });

  // Tutor Task Bank
  const t1 = await prisma.task.create({
    data: {
      title: 'Dodawanie ułamków o tym samym mianowniku',
      promptText: 'Oblicz sumę ułamków:',
      promptLatex: '\\frac{2}{7} + \\frac{3}{7}',
      difficulty: 1,
      expectedStepsJson: JSON.stringify(['\\frac{2+3}{7}', '\\frac{5}{7}']),
      hintsJson: JSON.stringify([
        'Sprawdź, czy mianowniki (liczby na dole) są takie same.',
        'Dodaj tylko liczniki, a mianownik 7 przepisz bez zmian.',
        'Spróbuj najpierw prostszy przykład: 1/5 + 2/5 = 3/5.',
      ]),
      skillId: s1.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  const t2 = await prisma.task.create({
    data: {
      title: 'Odejmowanie ze znakiem minus',
      promptText: 'Oblicz uważnie różnicę:',
      promptLatex: '\\frac{5}{8} - \\frac{7}{8}',
      difficulty: 2,
      expectedStepsJson: JSON.stringify(['\\frac{5-7}{8}', '-\\frac{2}{8}', '-\\frac{1}{4}']),
      hintsJson: JSON.stringify([
        'Mianowniki są równe, więc odejmujesz liczniki: 5 - 7.',
        'Pamiętaj o znaku minus, bo 7 jest większe niż 5!',
        'Policz najpierw na liczbach całkowitych: 5 - 7 = -2, potem dopisz mianownik 8.',
      ]),
      skillId: s2.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  const t3 = await prisma.task.create({
    data: {
      title: 'Wspólny mianownik — dodawanie',
      promptText: 'Sprowadź do wspólnego mianownika i oblicz:',
      promptLatex: '\\frac{1}{2} + \\frac{1}{3}',
      difficulty: 2,
      expectedStepsJson: JSON.stringify(['\\frac{3}{6} + \\frac{2}{6}', '\\frac{5}{6}']),
      hintsJson: JSON.stringify([
        'Nie wolno dodawać mianowników! Znajdź wspólną wielokrotność 2 i 3.',
        'Wspólny mianownik to 6. Rozszerz 1/2 przez 3, a 1/3 przez 2.',
        'Rozgrzewka: ile to 1/2 zapisane w szóstych częściach? (3/6).',
      ]),
      skillId: s3.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  const t4 = await prisma.task.create({
    data: {
      title: 'Dodawanie o różnych mianownikach',
      promptText: 'Oblicz:',
      promptLatex: '\\frac{1}{4} + \\frac{1}{6}',
      difficulty: 2,
      expectedStepsJson: JSON.stringify(['\\frac{3}{12} + \\frac{2}{12}', '\\frac{5}{12}']),
      hintsJson: JSON.stringify([
        'Znajdź najmniejszą liczbę podzielną przez 4 i przez 6.',
        'Wspólny mianownik to 12. Pomnóż licznik i mianownik każdego ułamka.',
        'Sprawdź najpierw: 4 × 3 = 12 oraz 6 × 2 = 12.',
      ]),
      skillId: s4.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  await prisma.task.create({
    data: {
      title: 'Rozszerzanie do mianownika 10 (mikrokrok)',
      promptText: 'Rozszerz ułamek do mianownika 10:',
      promptLatex: '\\frac{2}{5} = \\frac{?}{10}',
      difficulty: 1,
      expectedStepsJson: JSON.stringify(['\\frac{2 \\cdot 2}{5 \\cdot 2}', '\\frac{4}{10}']),
      hintsJson: JSON.stringify([
        'Przez ile trzeba pomnożyć 5, żeby dostać 10?',
        'Pomnóż i licznik, i mianownik przez 2.',
        '5 × 2 = 10, więc u góry też robimy 2 × 2.',
      ]),
      skillId: s3.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  await prisma.task.create({
    data: {
      title: 'Liczby mieszane — dodawanie',
      promptText: 'Oblicz sumę liczb mieszanych:',
      promptLatex: '1\\frac{1}{3} + 2\\frac{1}{6}',
      difficulty: 3,
      expectedStepsJson: JSON.stringify(['1\\frac{2}{6} + 2\\frac{1}{6}', '3\\frac{3}{6}', '3\\frac{1}{2}']),
      hintsJson: JSON.stringify([
        'Dodaj całości osobno, a ułamki sprowadź do wspólnego mianownika 6.',
        '1/3 to 2/6. Ile to 2/6 + 1/6?',
        'Na koniec skróć 3/6 przez 3.',
      ]),
      skillId: s5.id,
      organizationId: org.id,
      authorTutorId: tutor.id,
    },
  });

  // --- Pre-seeded Assignments & Submissions for KUBA (Typical + Recurring Error) ---
  const ka1 = await prisma.assignment.create({
    data: { studentId: kuba.id, taskId: t1.id, type: 'DIAGNOSTIC', status: 'COMPLETED', xpGranted: true },
  });
  await prisma.submission.create({
    data: {
      assignmentId: ka1.id,
      studentId: kuba.id,
      rawOcrLatexJson: JSON.stringify(['\\frac{2}{7}+\\frac{3}{7}=\\frac{5}{7}']),
      verifiedLatexJson: JSON.stringify(['\\frac{2}{7}+\\frac{3}{7}=\\frac{5}{7}']),
      editCount: 0,
      confidencePercent: 90,
      errorType: 'NONE',
      isRecurringError: false,
      highlightedStepsJson: JSON.stringify([
        { lineIndex: 0, latex: '\\frac{2}{7}+\\frac{3}{7}=\\frac{5}{7}', status: 'OK' },
      ]),
      aiSummary: 'Poprawne rozwiązanie z wysoką pewnością ucznia.',
      xpAwarded: 30,
    },
  });

  const ka2 = await prisma.assignment.create({
    data: { studentId: kuba.id, taskId: t2.id, type: 'DIAGNOSTIC', status: 'COMPLETED', xpGranted: true },
  });
  await prisma.submission.create({
    data: {
      assignmentId: ka2.id,
      studentId: kuba.id,
      rawOcrLatexJson: JSON.stringify(['\\frac{5-7}{8}', '\\frac{2}{8}=\\frac{1}{4}']),
      verifiedLatexJson: JSON.stringify(['\\frac{5-7}{8}', '\\frac{2}{8}=\\frac{1}{4}']),
      editCount: 1,
      confidencePercent: 80,
      errorType: 'ARITHMETIC',
      isRecurringError: false,
      highlightedStepsJson: JSON.stringify([
        { lineIndex: 0, latex: '\\frac{5-7}{8}', status: 'OK' },
        {
          lineIndex: 1,
          latex: '\\frac{2}{8}=\\frac{1}{4}',
          status: 'ARITHMETIC_ERROR',
          comment: 'Zgubiony znak minus (5 - 7 = -2). Metoda i skracanie poprawne!',
        },
      ]),
      aiSummary: 'Błąd rachunkowy (zgubiony minus) — uczeń rozumie metodę i dobrze skraca.',
      xpAwarded: 25,
    },
  });

  const ka3 = await prisma.assignment.create({
    data: { studentId: kuba.id, taskId: t3.id, type: 'DIAGNOSTIC', status: 'COMPLETED', xpGranted: true },
  });
  await prisma.submission.create({
    data: {
      assignmentId: ka3.id,
      studentId: kuba.id,
      rawOcrLatexJson: JSON.stringify(['\\frac{1}{2}+\\frac{1}{3}=\\frac{2}{5}']),
      verifiedLatexJson: JSON.stringify(['\\frac{1}{2}+\\frac{1}{3}=\\frac{2}{5}']),
      editCount: 0,
      confidencePercent: 35,
      errorType: 'CONCEPTUAL',
      isRecurringError: true,
      highlightedStepsJson: JSON.stringify([
        {
          lineIndex: 0,
          latex: '\\frac{1}{2}+\\frac{1}{3}=\\frac{2}{5}',
          status: 'CONCEPTUAL_ERROR',
          comment: 'Dodano mianowniki zamiast sprowadzić do wspólnego mianownika (6). Błąd nawracający po poprzednich zajęciach.',
        },
      ]),
      aiSummary: 'Nawracający błąd metodyczny: dodawanie mianowników zamiast wspólnego mianownika.',
      xpAwarded: 20,
    },
  });

  // Homework assignment waiting for Kuba to demo OCR + MathLive live!
  await prisma.assignment.create({
    data: { studentId: kuba.id, taskId: t4.id, type: 'HOMEWORK', status: 'ASSIGNED', cycleId: 'cycle-2' },
  });

  // --- Pre-seeded Assignments & Submissions for MAJA (Insufficient Data) ---
  const ma1 = await prisma.assignment.create({
    data: { studentId: maja.id, taskId: t1.id, type: 'DIAGNOSTIC', status: 'COMPLETED', xpGranted: true },
  });
  await prisma.submission.create({
    data: {
      assignmentId: ma1.id,
      studentId: maja.id,
      rawOcrLatexJson: JSON.stringify(['\\frac{5}{7}']),
      verifiedLatexJson: JSON.stringify(['\\frac{5}{7}']),
      editCount: 0,
      confidencePercent: 15,
      errorType: 'NONE',
      isRecurringError: false,
      highlightedStepsJson: JSON.stringify([
        { lineIndex: 0, latex: '\\frac{5}{7}', status: 'OK', comment: 'Brak zapisu pośredniego, bardzo niska pewność (15%).' },
      ]),
      aiSummary: 'Wynik poprawny, ale brak kroków i bardzo niska pewność (15%) — możliwe zgadywanie.',
      xpAwarded: 20,
    },
  });

  const ma2 = await prisma.assignment.create({
    data: { studentId: maja.id, taskId: t3.id, type: 'DIAGNOSTIC', status: 'COMPLETED', xpGranted: true },
  });
  await prisma.submission.create({
    data: {
      assignmentId: ma2.id,
      studentId: maja.id,
      rawOcrLatexJson: JSON.stringify(['?']),
      verifiedLatexJson: JSON.stringify(['?']),
      editCount: 2,
      confidencePercent: 20,
      errorType: 'UNCLEAR',
      isRecurringError: false,
      highlightedStepsJson: JSON.stringify([
        { lineIndex: 0, latex: '?', status: 'UNCLEAR', comment: 'Niepełny zapis — brak wystarczających danych do diagnozy.' },
      ]),
      aiSummary: 'Za mało informacji w rozwiązaniu, by ocenić przyczynę trudności.',
      xpAwarded: 15,
    },
  });

  // Session Quests & Monthly Goals (Duolingo-inspired)
  await prisma.sessionQuest.createMany({
    data: [
      { studentId: kuba.id, title: 'Zrób 2 zadania w jednej sesji', current: 1, target: 2, completed: false, xpReward: 30 },
      { studentId: kuba.id, title: 'Popraw 1 wcześniejszy błąd', current: 1, target: 1, completed: true, xpReward: 25 },
      { studentId: maja.id, title: 'Wyślij zdjęcie 2 rozwiązań', current: 2, target: 2, completed: true, xpReward: 30 },
    ],
  });

  await prisma.monthlyGoal.createMany({
    data: [
      { studentId: kuba.id, monthLabel: 'Grudzień 2026', badgeName: 'Mistrz Wytrwałości', questsCompleted: 5, questsTarget: 8, unlocked: false },
      { studentId: maja.id, monthLabel: 'Grudzień 2026', badgeName: 'Mistrz Wytrwałości', questsCompleted: 2, questsTarget: 8, unlocked: false },
    ],
  });

  console.log('Seed completed successfully! Demo password for all accounts: demo123');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
