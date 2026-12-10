import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { prisma } from '../prisma';
import { clearSessionCookie, requireAuth, setSessionCookie, toAuthUser } from '../middleware/auth';
import type { LoginRequest, LoginResponse } from '../types';

const router = Router();

router.post('/login', async (req, res) => {
  const { email, password, rememberMe = true } = (req.body ?? {}) as Partial<LoginRequest>;
  if (!email || !password) {
    res.status(400).json({ error: 'Podaj email i hasło' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: 'Nieprawidłowy email lub hasło' });
    return;
  }

  setSessionCookie(res, user.id, rememberMe !== false);
  const body: LoginResponse = { user: toAuthUser(user) };
  res.json(body);
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
