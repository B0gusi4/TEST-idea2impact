import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { prisma } from '../prisma';
import type { OrgOverviewResponse } from '../types';

const router = Router();

router.get('/overview', requireAuth, requireRole('ORG_ADMIN'), async (req, res) => {
  const org = await prisma.organization.findUnique({
    where: { id: req.user!.organizationId },
  });
  if (!org) {
    res.status(404).json({ error: 'Organizacja nie istnieje' });
    return;
  }

  const tutors = await prisma.user.findMany({
    where: { organizationId: org.id, role: 'TUTOR' },
    select: {
      id: true,
      name: true,
      email: true,
      _count: { select: { students: true } },
    },
    orderBy: { name: 'asc' },
  });

  const envKeyConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
  );

  const body: OrgOverviewResponse = {
    organizationName: org.name,
    aiKeyConfigured: envKeyConfigured || org.aiKeyConfigured,
    mockModeEnabled: process.env.GEMINI_MOCK_MODE === 'true',
    totalPromptTokens: org.totalPromptTokens,
    totalCompletionTokens: org.totalCompletionTokens,
    tutors: tutors.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      studentCount: t._count.students,
    })),
  };

  res.json(body);
});

export default router;
