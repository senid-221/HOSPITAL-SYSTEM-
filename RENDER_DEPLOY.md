# Render deployment

Deploy this repository as a **Render Web Service** (not a static site).

## Build and start

- Build command: `npm install && npm run lint && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`

The Express server listens on Render's `PORT` environment variable.

## Required environment variables

- `DATABASE_URL`: PostgreSQL connection string (SSL enabled when required by the provider).
- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete Firebase service-account JSON for the same Firebase project used by `firebase-applet-config.json`. This is required for server-side ID-token verification and Firebase custom tokens used by phone/PIN login.

Optional:
- `GEMINI_API_KEY`: enables AI symptom triage.
- NIDA, Mutuelle, and Mobile Money API settings as required by the integrations.

Do not commit service-account JSON or other secrets to GitHub.

## Database schema

After setting `DATABASE_URL`, run `npm run db:push` once from the project environment to apply the Drizzle schema, including the phone number and hashed PIN columns. Back up production data before applying schema changes.

## Firebase Authentication setup

In the Firebase project referenced by `firebase-applet-config.json`:

1. Enable **Phone** under Authentication sign-in providers.
2. Keep **Google** enabled for Google Sign-In.
3. Add the Render service domain to Authentication's authorized domains.
4. Ensure the SMS region policy allows Rwanda (+250).
5. Configure the Firebase service-account JSON as the Render secret `FIREBASE_SERVICE_ACCOUNT_JSON`.

OTP is used only to verify the phone number during registration. Subsequent phone logins use the stored scrypt-hashed PIN and a Firebase custom token.
