import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../prisma';
import type { AuthUser, UserRole } from '../types';

export const SESSION_COOKIE_NAME = 'infiro_session';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'infiro-hackathon-dev-secret';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
}

export function createSessionToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ userId, exp: Date.now() + THIRTY_DAYS_MS })).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function verifySessionToken(token: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = signPayload(payload);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { userId?: string; exp?: number };
    if (!parsed.userId || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed.userId;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string, rememberMe = true): void {
  res.cookie(SESSION_COOKIE_NAME, createSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    ...(rememberMe ? { maxAge: THIRTY_DAYS_MS } : {}),
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

export function toAuthUser(u: {
  id: string;
  email: string;
  name: string;
  role: string;
  nickname: string | null;
  leaderboardOptIn: boolean;
  organizationId: string;
}): AuthUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as UserRole,
    nickname: u.nickname,
    leaderboardOptIn: u.leaderboardOptIn,
    organizationId: u.organizationId,
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const demoUserId = req.header('x-demo-user-id')?.trim();
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const userId = demoUserId || (cookieToken ? verifySessionToken(cookieToken) : null);

  if (!userId) {
    res.status(401).json({ error: 'Brak aktywnej sesji' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    res.status(401).json({ error: 'Nieprawidłowa sesja użytkownika' });
    return;
  }

  req.user = toAuthUser(user);
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Brak autoryzacji' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Brak uprawnień do tego zasobu' });
      return;
    }
    next();
  };
}
