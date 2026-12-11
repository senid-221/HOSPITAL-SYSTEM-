import { getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const app = getApps().length ? getApps()[0]! : initializeApp(firebaseConfig);
export const phoneAuth = getAuth(app);
export { RecaptchaVerifier, signInWithPhoneNumber, signOut };
