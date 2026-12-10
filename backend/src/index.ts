import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { prisma } from './prisma';
import authRoutes from './routes/auth';
import orgRoutes from './routes/org';
import tutorRoutes from './routes/tutor';
import studentRoutes from './routes/student';

const app = express();

const PORT = Number(process.env.PORT ?? 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000';

app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
    exposedHeaders: ['x-ai-fallback'],
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser(process.env.SESSION_SECRET ?? 'infiro-hackathon-dev-secret'));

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

app.use('/api/auth', authRoutes);
app.use('/api/org', orgRoutes);
app.use('/api/tutor', tutorRoutes);
app.use('/api/student', studentRoutes);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT} (mockMode=${process.env.GEMINI_MOCK_MODE === 'true'})`);
});
