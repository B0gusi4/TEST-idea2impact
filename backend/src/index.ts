import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { PrismaClient } from '@prisma/client';

const app = express();
const prisma = new PrismaClient();

const PORT = Number(process.env.PORT ?? 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000';

app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Healthcheck endpoint for frontend/backend integration checks
app.get('/api/health', async (_req, res) => {
  try {
    const orgCount = await prisma.organization.count();
    res.json({
      ok: true,
      service: 'idea2impact-backend',
      mockMode: process.env.GEMINI_MOCK_MODE === 'true',
      aiKeyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'),
      seededOrganizations: orgCount,
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error) });
  }
});

// TODO (Person B — branch feat/backend):
// 1. Implement /api/auth/* (login, logout, me) per shared/api-contract.md
// 2. Implement /api/org/overview (no per-student limits, token telemetry only)
// 3. Implement /api/tutor/* (students, diagnosis + recurring errors + INSUFFICIENT_DATA, task bank, assign, confirm)
// 4. Implement /api/student/* (dashboard, preferences, OCR via Gemini Vision, verify with 0-100% slider & anti-farming XP, stuck 1..3)

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT} (mockMode=${process.env.GEMINI_MOCK_MODE === 'true'})`);
});
