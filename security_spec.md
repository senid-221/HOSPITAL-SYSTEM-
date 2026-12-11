# Security Specification — CareGrid Health

## 1. Authentication
- Sign-in uses Google OAuth 2.0 Authorization Code flow on the Express server.
- The server validates the Google ID token against the configured Google OAuth client ID and requires a verified Google email.
- The server issues a short, signed application session token in an HttpOnly, Secure (production), SameSite=Lax cookie.
- Session tokens are signed with `SESSION_SECRET`, validated by the API middleware, and expire after seven days.
- The Google client secret and session signing secret are server-only environment variables. They must never be exposed through Vite client variables or committed to source control.
- OAuth state is generated per login attempt, stored in an HttpOnly cookie, and compared on the callback to mitigate login CSRF.

## 2. API Authorization
- All clinical API routes require a valid application session.
- The authenticated Google subject (`sub`) is the stable workspace identity used as the user UID.
- The API derives the workspace owner from the verified session; it must not trust a client-supplied owner ID.
- Logout clears the session cookie.
- Unauthenticated and expired sessions receive HTTP 401 responses.

## 3. Neon PostgreSQL Data Isolation
- Clinical data is stored in Neon PostgreSQL and accessed only through server-side Drizzle queries.
- Every tenant-owned query must be scoped to the authenticated workspace/user ID.
- Patient notes, ward beds, appointments, staff, Mutuelle records, and triage sessions must not be returned across workspace boundaries.
- Use parameterized queries and schema validation for all writes.
- Database credentials are server-side only and must use Neon's TLS-enabled connection string.

## 4. Input and State Validation
- Validate patient, appointment, staff, ward-bed, note, and Mutuelle payloads on the server before database writes.
- Enforce field length limits, allowed enum values, Rwanda National ID format, phone format, bed-code format, and the fixed 250 RWF Mutuelle fee.
- Do not trust client-provided timestamps, ownership identifiers, or authorization flags.
- Keep terminal states such as discharged patients, completed/cancelled appointments, and paid/rejected Mutuelle submissions protected from invalid transitions.

## 5. Production Secrets
Required Vercel server environment variables:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `SESSION_SECRET` (at least 32 characters)
- `DATABASE_URL` (Neon PostgreSQL TLS connection string)

Optional:
- `GEMINI_API_KEY`
- External NIDA, Mutuelle, and Mobile Money gateway credentials.

Never commit real secrets to GitHub or send them in chat messages.
