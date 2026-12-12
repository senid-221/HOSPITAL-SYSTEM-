import type { NextFunction, Request, Response } from 'express';
import { jwtVerify } from 'jose';
import { getSessionKey, SESSION_COOKIE_NAME } from '../lib/session.ts';

export interface GoogleSessionUser {
  uid: string;
  email: string;
  name: string;
  picture: string;
}

export interface AuthRequest extends Request {
  user?: GoogleSessionUser;
}

function readSessionCookie(req: Request): string | undefined {
  const cookieHeader = req.headers.cookie || '';
  const entry = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  return entry ? decodeURIComponent(entry.slice(SESSION_COOKIE_NAME.length + 1)) : undefined;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = readSessionCookie(req);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Google Sign-In is required.' });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, getSessionKey(), {
      issuer: 'caregrid-hospital',
      audience: 'caregrid-web',
      algorithms: ['HS256'],
    });
    if (!payload.sub || typeof payload.email !== 'string' || typeof payload.name !== 'string') {
      res.status(401).json({ error: 'Unauthorized: Invalid Google session.' });
      return;
    }
    req.user = {
      uid: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: typeof payload.picture === 'string' ? payload.picture : '',
    };
    next();
  } catch (error) {
    console.error('Google session verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Google session is invalid or expired.' });
  }
};
