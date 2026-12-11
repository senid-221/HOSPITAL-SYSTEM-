import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Sign-in token is missing.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Authentication token is empty.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    const hasVerifiedEmail = req.user.email_verified === true;
    const hasPhonePinSession = req.user.phone_verified === true;
    const isPhonePinSetup = Boolean(req.user.phone_number) && req.path === '/api/auth/phone-pin/set';
    if (!hasVerifiedEmail && !hasPhonePinSession && !isPhonePinSetup) {
      res.status(403).json({ error: 'Please verify your email address or phone number before accessing the hospital workspace.' });
      return;
    }
    next();
    return;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired authentication token.' });
    return;
  }
};
