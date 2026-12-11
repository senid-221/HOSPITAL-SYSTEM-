import { GoogleGenAI, Type } from '@google/genai';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT } from 'jose';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { SESSION_COOKIE_NAME, getSessionKey } from './src/lib/session.ts';
import { firebaseAdminAuth } from './src/lib/firebase-admin.ts';
import * as dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  completeMutuelPaymentDb,
  findCbhiHouseholdByHeadNid,
  getMutuelSubmissionByIdDb,
  getOrCreateUser,
  getUserByPhone,
  setUserPhonePin,
  getPatientNotesDb,
  getWorkspaceForUser,
  insertAiTriageSessionDb,
  insertAppointmentDb,
  insertMutuelSubmissionDb,
  insertNoteDb,
  insertPatient,
  insertStaffDb,
  insertWardBed,
  linkTriageSessionAppointmentDb,
  rejectMutuelSubmissionDb,
  updateAppointmentStatusDb,
  updateBedDb,
  updatePatientStatusAndBedDb,
  updatePatientVitalsDb,
  updateStaffShiftDb,
  upsertCbhiHouseholdDb,
  verifyMutuelSubmissionDb,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import type {
  AiTriageSession,
  Appointment,
  AppointmentStatus,
  BedAcuity,
  BedStatus,
  ClinicalNote,
  Department,
  MutuelSubmission,
  NationalIdVerificationResult,
  Patient,
  PatientStatus,
  PatientVitals,
  SexOption,
  ShiftStatus,
  StaffMember,
  TriageLevel,
  TriageUrgencyLevel,
  WardBed,
} from './src/types/healthcare.ts';
import {
  BED_CODE_PATTERN,
  buildMomoSmsMessage,
  DEPARTMENTS,
  generateMutuelPaymentCode,
  MUTUEL_FEE_RWF,
  parseRwandaNationalId,
  RWANDA_PHONE_PATTERN,
  validateAppointmentInput,
  validateMutuelSubmissionInput,
  validateNoteInput,
  validatePatientInput,
  validateStaffInput,
  validateSymptomIntakeInput,
} from './src/utils/clinicalLogic.ts';

dotenv.config();

const aiClient = process.env['GEMINI_API_KEY']
  ? new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

function isSafeExternalHttpsUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function queryUpstreamVerification(
  endpointUrl: string | null,
  apiKey: string | undefined,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  if (!endpointUrl) return null;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey && apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    return data;
  } catch (err) {
    console.error('Upstream verification API request failed:', err);
    return null;
  }
}

async function resolveIdentityAndCbhi(
  userId: number,
  rawNationalId: string,
): Promise<NationalIdVerificationResult> {
  const parsed = parseRwandaNationalId(rawNationalId);
  if (!parsed.valid) {
    return {
      idValid: false,
      nationalId: parsed.normalized,
      birthYear: null,
      gender: null,
      cbhiVerified: false,
      verificationSource: 'Rwanda National ID Validation',
      coverageYear: '2026-2027',
      householdSize: null,
      matchedSector: null,
      matchedPhone: null,
      matchedHeadName: null,
      message: parsed.reason || 'Invalid Rwanda National ID format.',
    };
  }

  const nidaUrl = isSafeExternalHttpsUrl(process.env['NIDA_API_URL']);
  const nidaData = await queryUpstreamVerification(nidaUrl, process.env['NIDA_API_KEY'], {
    nationalId: parsed.normalized,
  });

  const mutuelUrl = isSafeExternalHttpsUrl(process.env['MUTUEL_API_URL']);
  const mutuelData = await queryUpstreamVerification(mutuelUrl, process.env['MUTUEL_API_KEY'], {
    headNationalId: parsed.normalized,
  });

  if (mutuelData && typeof mutuelData['cbhiVerified'] === 'boolean') {
    const cbhiOk = Boolean(mutuelData['cbhiVerified']);
    return {
      idValid: true,
      nationalId: parsed.normalized,
      birthYear: parsed.birthYear,
      gender: parsed.gender,
      cbhiVerified: cbhiOk,
      verificationSource: 'External CBHI / NIDA API',
      coverageYear: String(mutuelData['coverageYear'] || '2026-2027'),
      householdSize:
        typeof mutuelData['householdSize'] === 'number' ? mutuelData['householdSize'] : null,
      matchedSector:
        typeof mutuelData['sector'] === 'string' ? mutuelData['sector'] : null,
      matchedPhone:
        typeof mutuelData['phoneNumber'] === 'string' ? mutuelData['phoneNumber'] : null,
      matchedHeadName:
        typeof mutuelData['fullName'] === 'string'
          ? mutuelData['fullName']
          : typeof nidaData?.['fullName'] === 'string'
            ? String(nidaData['fullName'])
            : null,
      message: cbhiOk
        ? 'Verified via external CBHI & NIDA API: active Mutuelle de Santé coverage.'
        : 'National ID valid, but active CBHI coverage was not confirmed by upstream API.',
    };
  }

  const registryHit = await findCbhiHouseholdByHeadNid(userId, parsed.normalized);
  if (registryHit) {
    return {
      idValid: true,
      nationalId: parsed.normalized,
      birthYear: parsed.birthYear,
      gender: parsed.gender,
      cbhiVerified: registryHit.mutuelPaid,
      verificationSource: nidaData
        ? 'NIDA API + PostgreSQL CBHI Registry'
        : 'PostgreSQL CBHI Registry',
      coverageYear: registryHit.coverageYear,
      householdSize: registryHit.householdSize,
      matchedSector: registryHit.sector,
      matchedPhone: registryHit.phoneNumber,
      matchedHeadName: registryHit.headFullName,
      message: registryHit.mutuelPaid
        ? `Verified in CBHI Registry (${registryHit.coverageYear}) for ${registryHit.headFullName}.`
        : 'National ID found in CBHI Registry, awaiting CBHI contribution confirmation.',
    };
  }

  return {
    idValid: true,
    nationalId: parsed.normalized,
    birthYear: parsed.birthYear,
    gender: parsed.gender,
    cbhiVerified: false,
    verificationSource: nidaData
      ? 'NIDA API (Not in CBHI Registry)'
      : 'Rwanda NIDA Format Verified (Pending Mutuelle Center Check)',
    coverageYear: '2026-2027',
    householdSize: null,
    matchedSector: null,
    matchedPhone: null,
    matchedHeadName:
      typeof nidaData?.['fullName'] === 'string' ? String(nidaData['fullName']) : null,
    message:
      'National ID format verified (born ' +
      String(parsed.birthYear) +
      ', ' +
      String(parsed.gender) +
      '). Submit to route to Mutuelle Center for CBHI confirmation.',
  };
}

function getGoogleOAuthClient(req: express.Request): OAuth2Client {
  const clientId = process.env['GOOGLE_CLIENT_ID'];
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }
  const redirectUri = process.env['GOOGLE_REDIRECT_URI']
    || `${req.protocol}://${req.get('host')}/api/auth/google/callback`;
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

function readCookie(req: express.Request, name: string): string | undefined {
  const cookieHeader = req.headers.cookie || '';
  const entry = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : undefined;
}

function cookieOptions(req: express.Request): string {
  return req.secure ? '; Secure' : '';
}

app.get('/api/auth/google', (req, res) => {
  try {
    const client = getGoogleOAuthClient(req);
    const state = randomBytes(32).toString('hex');
    res.setHeader('Set-Cookie',
      `google_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=600${cookieOptions(req)}`);
    const authorizationUrl = client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
    });
    res.redirect(302, authorizationUrl);
  } catch (error) {
    console.error('Google OAuth start failed:', error);
    res.status(503).send('Google Sign-In is not configured on the server.');
  }
});

app.get('/api/auth/google/callback', async (req, res) => {
  const clearStateCookie = 'google_oauth_state=; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=0' + cookieOptions(req);
  try {
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : '';
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : '';
    const savedState = readCookie(req, 'google_oauth_state');
    res.setHeader('Set-Cookie', clearStateCookie);
    if (!code || !state || !savedState || state !== savedState) {
      res.redirect(302, '/?authError=google_signin_failed');
      return;
    }

    const client = getGoogleOAuthClient(req);
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) throw new Error('Google did not return an ID token.');
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env['GOOGLE_CLIENT_ID'],
    });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email || profile.email_verified !== true) {
      throw new Error('Google account profile is incomplete or email is not verified.');
    }

    const sessionToken = await new SignJWT({
      email: profile.email,
      name: profile.name || profile.email.split('@')[0],
      picture: profile.picture || '',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('caregrid-hospital')
      .setAudience('caregrid-web')
      .setSubject(profile.sub)
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(getSessionKey());

    res.setHeader('Set-Cookie', [
      clearStateCookie,
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${cookieOptions(req)}`,
    ]);
    res.redirect(302, '/');
  } catch (error) {
    console.error('Google OAuth callback failed:', error);
    res.setHeader('Set-Cookie', clearStateCookie);
    res.redirect(302, '/?authError=google_signin_failed');
  }
});


async function issuePhoneSession(
  req: express.Request,
  res: express.Response,
  user: { uid: string; email: string; displayName: string; phoneNumber: string },
) {
  const sessionToken = await new SignJWT({
    email: user.email,
    name: user.displayName,
    picture: '',
    phone_number: user.phoneNumber,
    auth_method: 'phone_pin',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('caregrid-hospital')
    .setAudience('caregrid-web')
    .setSubject(user.uid)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSessionKey());

  res.setHeader('Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${cookieOptions(req)}`);
  return { uid: user.uid, email: user.email, displayName: user.displayName };
}

const phonePinAttempts = new Map<string, { count: number; resetAt: number }>();

app.post('/api/auth/phone-pin/register', async (req, res) => {
  const authorization = req.headers.authorization || '';
  if (!authorization.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Phone verification token is missing.' });
    return;
  }
  const idToken = authorization.slice('Bearer '.length).trim();
  const pin = String(req.body?.pin ?? '');
  const displayName = String(req.body?.displayName ?? 'Clinician').trim().slice(0, 100) || 'Clinician';
  if (!/^\\d{6,8}$/.test(pin)) {
    res.status(400).json({ error: 'PIN must contain 6 to 8 digits.' });
    return;
  }
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(idToken);
    const phoneNumber = decoded.phone_number;
    const provider = decoded.firebase?.sign_in_provider;
    if (typeof phoneNumber !== 'string' || provider !== 'phone' || !/^\\+[1-9]\\d{7,14}$/.test(phoneNumber)) {
      res.status(403).json({ error: 'A verified Firebase phone number is required.' });
      return;
    }
    const existing = await getUserByPhone(phoneNumber);
    if (existing && existing.uid !== decoded.uid) {
      res.status(409).json({ error: 'This phone number is already registered. Sign in with your PIN.' });
      return;
    }
    const userRow = await getOrCreateUser(decoded.uid, decoded.email ?? '', displayName);
    const salt = randomBytes(16).toString('hex');
    const pinHash = salt + ':' + scryptSync(pin, salt, 64).toString('hex');
    await setUserPhonePin(decoded.uid, phoneNumber, pinHash);
    const user = await issuePhoneSession(req, res, {
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      phoneNumber,
    });
    res.status(200).json({ user });
  } catch (error) {
    console.error('Phone registration failed:', error);
    res.status(401).json({ error: 'Phone verification failed or the account could not be created.' });
  }
});

app.post('/api/auth/phone-pin/login', async (req, res) => {
  const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
  const pin = String(req.body?.pin ?? '');
  if (!/^\\+[1-9]\\d{7,14}$/.test(phoneNumber) || !/^\\d{6,8}$/.test(pin)) {
    res.status(400).json({ error: 'Enter a valid international phone number and a 6–8 digit PIN.' });
    return;
  }

  const attemptKey = `${req.ip}:${phoneNumber}`;
  const now = Date.now();
  const previous = phonePinAttempts.get(attemptKey);
  if (previous && previous.resetAt > now && previous.count >= 5) {
    res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
    return;
  }
  const attempts = previous && previous.resetAt > now
    ? previous
    : { count: 0, resetAt: now + 15 * 60 * 1000 };
  attempts.count += 1;
  phonePinAttempts.set(attemptKey, attempts);

  try {
    const account = await getUserByPhone(phoneNumber);
    const [salt, expectedHex] = account?.pinHash?.split(':') ?? [];
    if (!account || !salt || !expectedHex) {
      res.status(401).json({ error: 'Phone number or PIN is incorrect.' });
      return;
    }
    const actual = scryptSync(pin, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      res.status(401).json({ error: 'Phone number or PIN is incorrect.' });
      return;
    }
    phonePinAttempts.delete(attemptKey);
    const user = await issuePhoneSession(req, res, {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      phoneNumber,
    });
    res.json({ user });
  } catch (error) {
    console.error('Phone/PIN sign-in failed:', error);
    res.status(500).json({ error: 'Phone sign-in is temporarily unavailable.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` + cookieOptions(_req));
  res.status(200).json({ ok: true });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'caregrid-health' });
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' && req.user!.name.trim()
        ? req.user!.name.trim()
        : email.split('@')[0] || 'Clinician';
    const userRow = await getOrCreateUser(uid, email, displayName);
    res.json({
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
      },
    });
  } catch (error) {
    console.error('Failed to sync authenticated user:', error);
    res.status(500).json({ error: 'Failed to authenticate user workspace.' });
  }
});

app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' && req.user!.name.trim()
        ? req.user!.name.trim()
        : 'Clinician';
    const userRow = await getOrCreateUser(uid, email, displayName);
    const workspace = await getWorkspaceForUser(userRow.id, uid);
    res.json(workspace);
  } catch (error) {
    console.error('Failed to load workspace:', error);
    res.status(500).json({ error: 'Failed to load clinical workspace.' });
  }
});

app.post('/api/patients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const body = req.body as {
      patient: Omit<Patient, 'id' | 'ownerId'>;
      assignedBedId?: string;
    };
    const pInput = body?.patient;
    if (!pInput) {
      res.status(400).json({ error: 'Patient payload is required.' });
      return;
    }

    const validation = validatePatientInput({
      fullName: String(pInput.fullName ?? ''),
      mrn: String(pInput.mrn ?? ''),
      age: Number(pInput.age),
      diagnosis: String(pInput.diagnosis ?? ''),
      attendingPhysician: String(pInput.attendingPhysician ?? ''),
      heartRate: Number(pInput.vitals?.heartRate),
      bloodPressure: String(pInput.vitals?.bloodPressure ?? ''),
      spo2: Number(pInput.vitals?.spo2),
      tempC: Number(pInput.vitals?.tempC),
    });
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid patient details.', details: validation.errors });
      return;
    }

    const patient: Patient = {
      ...pInput,
      id: `pat-${Date.now()}`,
      ownerId: uid,
    };
    await insertPatient(userRow.id, patient);

    if (body.assignedBedId && typeof body.assignedBedId === 'string') {
      await updateBedDb(
        userRow.id,
        body.assignedBedId,
        'Occupied',
        patient.id,
        patient.fullName,
        patient.triageLevel,
      );
    }

    res.status(201).json({ patient });
  } catch (error) {
    console.error('Failed to create patient:', error);
    res.status(500).json({ error: 'Failed to admit patient.' });
  }
});

app.patch('/api/patients/:id/vitals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { vitals, triageLevel, bedId } = req.body as {
      vitals: PatientVitals;
      triageLevel: TriageLevel;
      bedId?: string;
    };
    if (!vitals || !triageLevel) {
      res.status(400).json({ error: 'Vitals and triage level are required.' });
      return;
    }
    await updatePatientVitalsDb(userRow.id, String(req.params.id), vitals, triageLevel);
    if (bedId) {
      const workspace = await getWorkspaceForUser(userRow.id, uid);
      const bed = workspace.beds.find((b) => b.id === bedId);
      if (bed) {
        await updateBedDb(userRow.id, bed.id, bed.status, bed.patientId, bed.patientName, triageLevel);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update vitals:', error);
    res.status(500).json({ error: 'Failed to update patient vitals.' });
  }
});

app.patch('/api/patients/:id/discharge', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { bedId } = req.body as { bedId?: string };
    await updatePatientStatusAndBedDb(userRow.id, String(req.params.id), 'Discharged', '');
    if (bedId) {
      await updateBedDb(userRow.id, bedId, 'Cleaning', '', '', 'None');
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to discharge patient:', error);
    res.status(500).json({ error: 'Failed to discharge patient.' });
  }
});

app.get('/api/patients/:id/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const notes = await getPatientNotesDb(userRow.id, String(req.params.id), uid);
    res.json({ notes });
  } catch (error) {
    console.error('Failed to fetch notes:', error);
    res.status(500).json({ error: 'Failed to load clinical notes.' });
  }
});

app.post('/api/patients/:id/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { authorName, noteType, content } = req.body as {
      authorName: string;
      noteType: ClinicalNote['noteType'];
      content: string;
    };
    const validation = validateNoteInput({
      authorName: String(authorName ?? ''),
      content: String(content ?? ''),
    });
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid clinical note.', details: validation.errors });
      return;
    }

    const note: ClinicalNote = {
      id: `note-${Date.now()}`,
      ownerId: uid,
      patientId: String(req.params.id),
      authorName: authorName.trim(),
      noteType,
      content: content.trim(),
      recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    await insertNoteDb(userRow.id, note);
    res.status(201).json({ note });
  } catch (error) {
    console.error('Failed to create note:', error);
    res.status(500).json({ error: 'Failed to save clinical note.' });
  }
});

app.post('/api/beds', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { bedCode, department, wing } = req.body as {
      bedCode: string;
      department: WardBed['department'];
      wing: string;
    };
    const cleanCode = String(bedCode ?? '').trim().toUpperCase();
    if (!BED_CODE_PATTERN.test(cleanCode) || String(wing ?? '').trim().length < 2) {
      res.status(400).json({ error: 'Bed code must match format e.g. ICU-101 and wing is required.' });
      return;
    }
    const bed: WardBed = {
      id: `bed-${Date.now()}`,
      ownerId: uid,
      bedCode: cleanCode,
      department,
      wing: wing.trim(),
      status: 'Available',
      patientId: '',
      patientName: '',
      acuity: 'None',
    };
    await insertWardBed(userRow.id, bed);
    res.status(201).json({ bed });
  } catch (error) {
    console.error('Failed to add ward bed:', error);
    res.status(500).json({ error: 'Failed to add ward bed.' });
  }
});

app.patch('/api/beds/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const bedId = String(req.params.id);
    const {
      status,
      patientId = '',
      patientName = '',
      acuity = 'None',
      patientStatus,
      bedCode,
      previousBedId,
      releasedPatientId,
      releasedPatientStatus,
    } = req.body as {
      status: BedStatus;
      patientId?: string;
      patientName?: string;
      acuity?: BedAcuity;
      patientStatus?: PatientStatus;
      bedCode?: string;
      previousBedId?: string;
      releasedPatientId?: string;
      releasedPatientStatus?: PatientStatus;
    };

    await updateBedDb(userRow.id, bedId, status, patientId, patientName, acuity);
    if (previousBedId && previousBedId !== bedId) {
      await updateBedDb(userRow.id, previousBedId, 'Cleaning', '', '', 'None');
    }
    if (patientId && patientStatus && typeof bedCode === 'string') {
      await updatePatientStatusAndBedDb(userRow.id, patientId, patientStatus, bedCode);
    }
    if (releasedPatientId && releasedPatientStatus) {
      await updatePatientStatusAndBedDb(userRow.id, releasedPatientId, releasedPatientStatus, '');
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update ward bed:', error);
    res.status(500).json({ error: 'Failed to update ward bed.' });
  }
});

app.post('/api/appointments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const input = req.body as Omit<Appointment, 'id' | 'ownerId'> & {
      triageSessionId?: string;
    };
    const validation = validateAppointmentInput({
      patientName: String(input.patientName ?? ''),
      clinicianName: String(input.clinicianName ?? ''),
      scheduledDate: String(input.scheduledDate ?? ''),
      scheduledTime: String(input.scheduledTime ?? ''),
      room: String(input.room ?? ''),
      notes: String(input.notes ?? ''),
      consultationMode: input.consultationMode,
      patientPhone: input.patientPhone,
    });
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid appointment details.', details: validation.errors });
      return;
    }

    const appointment: Appointment = {
      patientName: String(input.patientName).trim(),
      patientMrn: String(input.patientMrn ?? '').trim(),
      patientPhone: String(input.patientPhone ?? '').replace(/\s+/g, ''),
      consultationMode: input.consultationMode === 'Phone Call' ? 'Phone Call' : 'In-Person',
      clinicianName: String(input.clinicianName).trim(),
      department: input.department,
      appointmentType: input.appointmentType,
      scheduledDate: String(input.scheduledDate).trim(),
      scheduledTime: String(input.scheduledTime).trim(),
      room: String(input.room).trim(),
      status: input.status || 'Scheduled',
      notes: String(input.notes ?? '').trim(),
      id: `apt-${Date.now()}`,
      ownerId: uid,
    };
    await insertAppointmentDb(userRow.id, appointment);
    if (input.triageSessionId && typeof input.triageSessionId === 'string') {
      await linkTriageSessionAppointmentDb(userRow.id, input.triageSessionId, appointment.id);
    }
    res.status(201).json({ appointment });
  } catch (error) {
    console.error('Failed to create appointment:', error);
    res.status(500).json({ error: 'Failed to schedule appointment.' });
  }
});

app.patch('/api/appointments/:id/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { status } = req.body as { status: AppointmentStatus };
    await updateAppointmentStatusDb(userRow.id, String(req.params.id), status);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update appointment status:', error);
    res.status(500).json({ error: 'Failed to update appointment.' });
  }
});

app.post('/api/staff', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const input = req.body as Omit<StaffMember, 'id' | 'ownerId'>;
    const validation = validateStaffInput({
      fullName: String(input.fullName ?? ''),
      specialty: String(input.specialty ?? ''),
      licenseCode: String(input.licenseCode ?? ''),
      extension: String(input.extension ?? ''),
    });
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid clinician details.', details: validation.errors });
      return;
    }

    const staffMember: StaffMember = {
      ...input,
      id: `staff-${Date.now()}`,
      ownerId: uid,
    };
    await insertStaffDb(userRow.id, staffMember);
    res.status(201).json({ staffMember });
  } catch (error) {
    console.error('Failed to add staff member:', error);
    res.status(500).json({ error: 'Failed to add clinician.' });
  }
});

app.patch('/api/staff/:id/shift', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { shiftStatus } = req.body as { shiftStatus: ShiftStatus };
    await updateStaffShiftDb(userRow.id, String(req.params.id), shiftStatus);
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to update shift status:', error);
    res.status(500).json({ error: 'Failed to update shift status.' });
  }
});

// === Real National ID Verification & CBHI Mutuelle APIs ===

app.post('/api/id-verification/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const { nationalId } = req.body as { nationalId?: string };
    const result = await resolveIdentityAndCbhi(userRow.id, String(nationalId ?? ''));
    res.json(result);
  } catch (error) {
    console.error('National ID verification API failed:', error);
    res.status(500).json({ error: 'Failed to run National ID verification.' });
  }
});

app.post('/api/mutuel/registry', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const {
      headNationalId,
      headFullName,
      sector,
      phoneNumber,
      coverageYear = '2026-2027',
      householdSize = 1,
      mutuelPaid = true,
    } = req.body as {
      headNationalId: string;
      headFullName: string;
      sector: string;
      phoneNumber: string;
      coverageYear?: string;
      householdSize?: number;
      mutuelPaid?: boolean;
    };

    const parsed = parseRwandaNationalId(String(headNationalId ?? ''));
    if (!parsed.valid) {
      res.status(400).json({ error: parsed.reason || 'Invalid Household Head National ID.' });
      return;
    }
    const cleanPhone = String(phoneNumber ?? '').replace(/\s+/g, '');
    if (!RWANDA_PHONE_PATTERN.test(cleanPhone)) {
      res.status(400).json({ error: 'Invalid Rwanda Mobile Money phone number.' });
      return;
    }
    if (String(headFullName ?? '').trim().length < 2 || String(sector ?? '').trim().length < 2) {
      res.status(400).json({ error: 'Full name and sector are required.' });
      return;
    }

    const record = await upsertCbhiHouseholdDb(userRow.id, {
      headNationalId: parsed.normalized,
      headFullName: String(headFullName).trim(),
      sector: String(sector).trim(),
      phoneNumber: cleanPhone,
      coverageYear: String(coverageYear || '2026-2027'),
      householdSize: Math.max(1, Math.min(20, Math.round(Number(householdSize) || 1))),
      mutuelPaid: Boolean(mutuelPaid),
    });

    res.status(201).json({ record });
  } catch (error) {
    console.error('Failed to save CBHI household record:', error);
    res.status(500).json({ error: 'Failed to enroll CBHI household in registry.' });
  }
});

app.post('/api/mutuel/submissions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const body = req.body as {
      citizenName: string;
      patientNationalId?: string;
      nationalId: string;
      phoneNumber: string;
      sector: string;
      coverageYear?: string;
      householdSize: number;
    };

    const parsedSize = Number(body.householdSize);
    const validation = validateMutuelSubmissionInput({
      citizenName: String(body.citizenName ?? ''),
      patientNationalId: String(body.patientNationalId ?? ''),
      nationalId: String(body.nationalId ?? ''),
      phoneNumber: String(body.phoneNumber ?? ''),
      sector: String(body.sector ?? ''),
      householdSize: parsedSize,
    });

    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid Mutuelle submission.', details: validation.errors });
      return;
    }

    const cleanHeadId = String(body.nationalId).replace(/\s+/g, '');
    const cleanPatientId = String(body.patientNationalId ?? '').replace(/\s+/g, '');
    const cleanPhone = String(body.phoneNumber).replace(/\s+/g, '');
    const idResult = await resolveIdentityAndCbhi(userRow.id, cleanHeadId);

    const id = `mut-${Date.now()}`;
    const submittedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const autoVerified = idResult.cbhiVerified;
    const paymentCode = autoVerified ? generateMutuelPaymentCode(id, cleanHeadId) : '';
    const momoSmsText = autoVerified
      ? buildMomoSmsMessage(String(body.citizenName).trim(), paymentCode, MUTUEL_FEE_RWF)
      : '';

    const submission: MutuelSubmission = {
      id,
      ownerId: uid,
      citizenName: String(body.citizenName).trim(),
      patientNationalId: cleanPatientId,
      nationalId: cleanHeadId,
      phoneNumber: cleanPhone,
      sector: String(body.sector).trim(),
      coverageYear: String(body.coverageYear || idResult.coverageYear || '2026-2027'),
      householdSize: Math.round(parsedSize),
      feeAmountRwf: MUTUEL_FEE_RWF,
      autoVerified,
      idVerificationSource: idResult.verificationSource,
      status: autoVerified ? 'Verified - Awaiting 250 RWF' : 'Pending Verification',
      paymentCode,
      momoSmsText,
      momoTxRef: '',
      postedNotice: autoVerified,
      verifiedBy: autoVerified ? idResult.verificationSource : '',
      rejectionReason: '',
      submittedAt,
      verifiedAt: autoVerified ? submittedAt : '',
      paidAt: '',
    };

    await insertMutuelSubmissionDb(userRow.id, submission);
    res.status(201).json({ submission, verification: idResult });
  } catch (error) {
    console.error('Failed to submit Mutuelle request:', error);
    res.status(500).json({ error: 'Failed to submit Mutuelle verification request.' });
  }
});

app.post('/api/mutuel/submissions/:id/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const submissionId = String(req.params.id);
    const existing = await getMutuelSubmissionByIdDb(userRow.id, submissionId);
    if (!existing) {
      res.status(404).json({ error: 'Mutuelle submission not found.' });
      return;
    }

    const paymentCode = generateMutuelPaymentCode(existing.id, existing.nationalId);
    const momoSmsText = buildMomoSmsMessage(
      existing.citizenName,
      paymentCode,
      existing.feeAmountRwf,
    );
    const verifiedBy = userRow.displayName || 'Mutuelle Center Officer';
    const verifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

    await verifyMutuelSubmissionDb(
      userRow.id,
      submissionId,
      paymentCode,
      momoSmsText,
      verifiedBy,
      verifiedAt,
    );

    res.json({
      paymentCode,
      momoSmsText,
      verifiedBy,
      verifiedAt,
      status: 'Verified - Awaiting 250 RWF',
    });
  } catch (error) {
    console.error('Failed to verify Mutuelle submission:', error);
    res.status(500).json({ error: 'Failed to verify Mutuelle submission.' });
  }
});

app.post('/api/mutuel/submissions/:id/reject', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const submissionId = String(req.params.id);
    const { reason } = req.body as { reason?: string };
    const cleanReason = String(reason ?? '').trim();
    if (cleanReason.length < 2) {
      res.status(400).json({ error: 'Rejection reason must be at least 2 characters.' });
      return;
    }

    const verifiedBy = userRow.displayName || 'Mutuelle Center Officer';
    const verifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    await rejectMutuelSubmissionDb(userRow.id, submissionId, cleanReason, verifiedBy, verifiedAt);
    res.json({ status: 'Rejected', rejectionReason: cleanReason, verifiedBy, verifiedAt });
  } catch (error) {
    console.error('Failed to reject Mutuelle submission:', error);
    res.status(500).json({ error: 'Failed to reject Mutuelle submission.' });
  }
});

app.post('/api/mutuel/submissions/:id/pay', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? 'Clinician'));
    const submissionId = String(req.params.id);
    const existing = await getMutuelSubmissionByIdDb(userRow.id, submissionId);
    if (!existing) {
      res.status(404).json({ error: 'Mutuelle submission not found.' });
      return;
    }
    if (existing.status !== 'Verified - Awaiting 250 RWF') {
      res.status(400).json({ error: 'Submission must be verified before 250 RWF payment clearance.' });
      return;
    }

    const { paymentCode, officerOverride } = req.body as {
      paymentCode?: string;
      officerOverride?: boolean;
    };
    if (!officerOverride && String(paymentCode ?? '').trim() !== existing.paymentCode) {
      res.status(400).json({
        error: `Payment code mismatch. Expected ${existing.paymentCode}.`,
      });
      return;
    }

    const momoUrl = isSafeExternalHttpsUrl(process.env['MOMO_API_URL']);
    const upstreamPay = await queryUpstreamVerification(momoUrl, process.env['MOMO_API_KEY'], {
      phoneNumber: existing.phoneNumber,
      amountRwf: existing.feeAmountRwf,
      paymentCode: existing.paymentCode,
    });

    const momoTxRef =
      typeof upstreamPay?.['transactionRef'] === 'string'
        ? String(upstreamPay['transactionRef'])
        : `MOMO-TX-${String(Date.now()).slice(-6)}`;
    const paidAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

    await completeMutuelPaymentDb(userRow.id, submissionId, momoTxRef, paidAt);
    res.json({ status: 'Paid & Cleared', momoTxRef, paidAt });
  } catch (error) {
    console.error('Failed to complete 250 RWF payment:', error);
    res.status(500).json({ error: 'Failed to complete Mobile Money payment.' });
  }
});

// === Gemini AI Symptom Assessment & Hospital / Teleconsultation Routing ===

const VALID_URGENCY_LEVELS: TriageUrgencyLevel[] = [
  'Emergency - Go to Hospital Immediately',
  'Urgent - Same-Day Care',
  'Teleconsultation Recommended',
  'Self-Care & Monitor',
];

app.post('/api/ai/symptom-triage', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!aiClient || !process.env['GEMINI_API_KEY']) {
      res.status(503).json({
        error:
          'AI Symptom Assessment is not configured yet. Please ensure GEMINI_API_KEY is set in Settings > Secrets.',
      });
      return;
    }

    const uid = req.user!.uid;
    const userRow = await getOrCreateUser(
      uid,
      req.user!.email ?? '',
      String(req.user!.name ?? 'Clinician'),
    );

    const { patientName, patientAge, patientSex, patientPhone, symptomsText } = req.body as {
      patientName?: string;
      patientAge?: number;
      patientSex?: SexOption;
      patientPhone?: string;
      symptomsText?: string;
    };

    const parsedAge = Number(patientAge);
    const validation = validateSymptomIntakeInput({
      patientName: String(patientName ?? ''),
      patientAge: parsedAge,
      symptomsText: String(symptomsText ?? ''),
      patientPhone: String(patientPhone ?? ''),
    });
    if (!validation.valid) {
      res.status(400).json({
        error: 'Invalid symptom assessment input.',
        details: validation.errors,
      });
      return;
    }

    const cleanSex: SexOption =
      patientSex === 'Female' || patientSex === 'Male' || patientSex === 'Other'
        ? patientSex
        : 'Female';

    // Keep direct patient identifiers in CareGrid; do not send names to the AI provider.
    const prompt = [
      `Age: ${Math.round(parsedAge)} years`,
      `Sex: ${cleanSex}`,
      `Reported Symptoms: ${String(symptomsText).trim()}`,
      '',
      'Perform a clinical triage assessment. Detect whether the symptom description is in Kinyarwanda, English, or French, and write all patient-facing text in that same language.',
      'Keep urgencyLevel and recommendedDepartment values in the exact English enum values required by the response schema.',
      'Determine whether the patient needs immediate hospital emergency care, same-day in-person care, a phone consultation with a specialist doctor, or safe self-care monitoring.',
      'Provide practical, medically responsible guidance on what to do immediately, possible clinical causes (not a diagnosis), and hospital emergency warning signs.',
      'Never claim certainty, never prescribe medication or dosage, and never advise delaying emergency care when red-flag symptoms are present.',
      'If information is insufficient, state that clearly and recommend assessment by a licensed clinician rather than guessing.',
    ].join('\\n');

    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are CareGrid Health clinical triage support, not a diagnosing clinician. Respond to patient-facing text in the same language as the symptom description (Kinyarwanda, English, or French); keep only schema enum values in English. Be conservative and prioritize safety. If there are signs of a life-threatening emergency, set shouldGoToHospital=true and urgencyLevel="Emergency - Go to Hospital Immediately". Red flags include chest pain, severe or difficult breathing, severe bleeding, stroke signs, fainting or altered consciousness, seizures, blue lips, severe allergic reaction, suicidal intent, severe dehydration, and a seriously ill infant. Never recommend phone consultation or self-care instead of emergency evaluation for red flags. Recommend one department strictly from: ICU, Emergency, Cardiology, General Surgery, Pediatrics. Do not provide a definitive diagnosis or medication dosing. Always advise emergency care if symptoms worsen and explain uncertainty when details are insufficient.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            urgencyLevel: {
              type: Type.STRING,
              description:
                'One of: "Emergency - Go to Hospital Immediately", "Urgent - Same-Day Care", "Teleconsultation Recommended", "Self-Care & Monitor".',
            },
            shouldGoToHospital: {
              type: Type.BOOLEAN,
              description:
                'True if the patient should go to the hospital in person or emergency department now.',
            },
            teleconsultEligible: {
              type: Type.BOOLEAN,
              description:
                'True if a phone consultation with an expert specialist doctor is appropriate or helpful.',
            },
            recommendedDepartment: {
              type: Type.STRING,
              description:
                'Strictly one of: ICU, Emergency, Cardiology, General Surgery, Pediatrics.',
            },
            recommendedSpecialistRole: {
              type: Type.STRING,
              description:
                'Specialist doctor title, e.g. Cardiologist, Emergency Physician, Pediatrician, General Surgeon, Attending Physician.',
            },
            clinicalSummary: {
              type: Type.STRING,
              description:
                'Clear 2-3 sentence clinical explanation of the symptom severity and recommended care pathway.',
            },
            possibleConditions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 possible clinical considerations to discuss with the doctor.',
            },
            whatToDo: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 to 5 clear, safe immediate actions the patient should take right now.',
            },
            warningSigns: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '3 to 4 red-flag symptoms that mean the patient must go to the hospital emergency room immediately.',
            },
          },
          required: [
            'urgencyLevel',
            'shouldGoToHospital',
            'teleconsultEligible',
            'recommendedDepartment',
            'recommendedSpecialistRole',
            'clinicalSummary',
            'possibleConditions',
            'whatToDo',
            'warningSigns',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini AI returned an empty symptom assessment.' });
      return;
    }

    const parsedJson = JSON.parse(rawText) as {
      urgencyLevel?: string;
      shouldGoToHospital?: boolean;
      teleconsultEligible?: boolean;
      recommendedDepartment?: string;
      recommendedSpecialistRole?: string;
      clinicalSummary?: string;
      possibleConditions?: string[];
      whatToDo?: string[];
      warningSigns?: string[];
    };

    const urgencyLevel: TriageUrgencyLevel = VALID_URGENCY_LEVELS.includes(
      parsedJson.urgencyLevel as TriageUrgencyLevel,
    )
      ? (parsedJson.urgencyLevel as TriageUrgencyLevel)
      : parsedJson.shouldGoToHospital
        ? 'Emergency - Go to Hospital Immediately'
        : 'Teleconsultation Recommended';

    const recommendedDepartment: Department = DEPARTMENTS.includes(
      parsedJson.recommendedDepartment as Department,
    )
      ? (parsedJson.recommendedDepartment as Department)
      : parsedJson.shouldGoToHospital
        ? 'Emergency'
        : 'Cardiology';

    const session: AiTriageSession = {
      id: `tri-${Date.now()}`,
      ownerId: uid,
      patientName: String(patientName).trim(),
      patientAge: Math.round(parsedAge),
      patientSex: cleanSex,
      patientPhone: String(patientPhone ?? '').replace(/\s+/g, ''),
      symptomsText: String(symptomsText).trim(),
      urgencyLevel,
      shouldGoToHospital:
        urgencyLevel === 'Emergency - Go to Hospital Immediately' ||
        parsedJson.shouldGoToHospital === true,
      teleconsultEligible:
        urgencyLevel === 'Emergency - Go to Hospital Immediately'
          ? false
          : typeof parsedJson.teleconsultEligible === 'boolean'
            ? parsedJson.teleconsultEligible
            : true,
      recommendedDepartment,
      recommendedSpecialistRole:
        String(parsedJson.recommendedSpecialistRole ?? '').trim() || 'Attending Physician',
      clinicalSummary:
        String(parsedJson.clinicalSummary ?? '').trim() ||
        'Please review these symptoms with a licensed clinician.',
      possibleConditions: Array.isArray(parsedJson.possibleConditions)
        ? parsedJson.possibleConditions.map(String).slice(0, 5)
        : [],
      whatToDo: Array.isArray(parsedJson.whatToDo)
        ? parsedJson.whatToDo.map(String).slice(0, 6)
        : [],
      warningSigns: Array.isArray(parsedJson.warningSigns)
        ? parsedJson.warningSigns.map(String).slice(0, 6)
        : [],
      bookedAppointmentId: '',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };

    await insertAiTriageSessionDb(userRow.id, session);
    res.status(201).json({ session });
  } catch (error) {
    console.error('AI symptom triage failed:', error);
    res.status(500).json({
      error:
        'Unable to complete AI symptom assessment right now. Check your Gemini API key or try again.',
    });
  }
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CareGrid Health server listening on port ${port}`);
  });
}

export default app;

if (!process.env['VERCEL']) {
  void startServer();
}
