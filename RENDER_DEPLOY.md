# Render deployment

Deploy the application as a **Render Web Service**.

## Commands

- Build: `npm install && npm run lint && npm run build`
- Start: `npm start`
- Health check: `/api/health`

The Express server uses Render's assigned `PORT`.

## Required Render environment variables

- `GOOGLE_CLIENT_ID`: Google Cloud OAuth 2.0 Web client ID.
- `GOOGLE_CLIENT_SECRET`: server-only OAuth client secret.
- `GOOGLE_REDIRECT_URI`: exact callback URL, for example `https://YOUR-RENDER-SERVICE.onrender.com/api/auth/google/callback`.
- `SESSION_SECRET`: random secret with at least 32 characters.
- `DATABASE_URL`: Neon/PostgreSQL TLS connection string.

Optional:
- `FIREBASE_SERVICE_ACCOUNT_JSON`: Firebase service-account JSON from the same Firebase project used by `firebase-applet-config.json`. Firebase Admin can verify phone ID tokens using the configured project ID, but setting this secret is recommended for production.
- `GEMINI_API_KEY` and external NIDA/Mutuelle/MoMo credentials when those integrations are enabled.

Never commit OAuth secrets, Firebase service-account keys, or database credentials.

## Database

After setting `DATABASE_URL`, run `npm run db:push` once to add the phone number and PIN hash columns. Back up production data before applying schema changes.

## Firebase Phone Authentication

In the Firebase project referenced by `firebase-applet-config.json`:

1. Enable **Phone** in Authentication sign-in providers.
2. Add the Render hostname to Firebase Authentication's authorized domains.
3. Ensure the SMS region policy allows Rwanda (+250).
4. Configure billing and SMS quotas as required by Firebase.

Google Sign-In remains on the existing Google Cloud OAuth flow. Firebase OTP is only used to verify a phone number during registration; subsequent phone sign-ins use the 6–8 digit PIN and the same secure server session cookie as Google users.
