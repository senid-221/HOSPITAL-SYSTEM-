import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function getCredential() {
  const raw = process.env['FIREBASE_SERVICE_ACCOUNT_JSON'];
  if (!raw) return undefined;
  const account = JSON.parse(raw) as {
    project_id?: string;
    client_email?: string;
    private_key?: string;
  };
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing required service-account fields.');
  }
  return cert({
    projectId: account.project_id,
    clientEmail: account.client_email,
    privateKey: account.private_key.replace(/\\n/g, '\n'),
  });
}

const credential = getCredential();
if (credential && credential.projectId !== firebaseConfig.projectId) {
  throw new Error('Firebase service account project does not match firebase-applet-config.json.');
}
const app = getApps().length
  ? getApps()[0]!
  : initializeApp({
      projectId: firebaseConfig.projectId,
      ...(credential ? { credential } : {}),
    });

export const firebaseAdminAuth = getAuth(app);
