# Security Specification — CareGrid Health

## 1. Data Invariants

1. **Workspace Isolation**: All clinical collections (`patients`, `beds`, `appointments`, `staff`, `mutuel`, and patient `notes`) reside strictly under `/users/{userId}/...`. Only the verified workspace owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified platform administrator may read, list, create, update, or delete records inside that workspace.
2. **Identity & Ownership Integrity**: Every document must carry `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on update.
3. **Referential Master Gate**: A clinical progress note under `/users/{userId}/patients/{patientId}/notes/{noteId}` cannot be created unless the parent `/users/{userId}/patients/{patientId}` document exists and belongs to the same `userId`.
4. **Schema & Boundary Enforcement**: Every string field enforces strict `.size()` bounds; IDs must match `^[a-zA-Z0-9_-]+$`; MRNs must match `^MRN-[0-9]{4,8}$`; bed codes must match `^[A-Z]{2,4}-[0-9]{3}$`; dates and times must match ISO `YYYY-MM-DD` and `HH:MM`; Mutuelle NIDs match `^[0-9]{8,20}$`, phones match `^07[2389][0-9]{7}$`, and `feeAmountRwf` is locked to `250`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on update. `updatedAt` must equal `request.time` on creation and update.
6. **Terminal State Locking**: Discharged patients (`status == 'Discharged'`), closed appointments (`status in ['Completed', 'Cancelled']`), and finalized Mutuelle requests (`status in ['Paid & Cleared', 'Rejected']`) cannot be mutated via standard user updates once finalized (admin override permitted).

## 2. Dirty Dozen Adversarial Payloads

1. **Unauthenticated Read/Write**: Unauthenticated user attempts `get` or `create` on `/users/u1/patients/p1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts to create a patient -> `PERMISSION_DENIED`.
3. **Cross-Tenant Access**: Authenticated user `u2` attempts to read or list `/users/u1/patients` -> `PERMISSION_DENIED`.
4. **Identity Spoofing**: User `u1` creates `/users/u1/patients/p1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User `u1` creates or updates a patient with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User `u1` writes to `/users/u1/patients/invalid$id!` -> `PERMISSION_DENIED`.
7. **Denial-of-Wallet Oversized String**: User `u1` submits `diagnosis` with 500 characters (>160 max) -> `PERMISSION_DENIED`.
8. **Invalid Enum / Value Poisoning**: User `u1` sets `vitals: "bad"` or `triageLevel: "SuperCritical"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User `u1` creates a patient with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: User `u1` updates a patient attempting to change `mrn`, `ownerId`, or `createdAt` -> `PERMISSION_DENIED`.
11. **Orphaned Clinical Note**: User `u1` creates `/users/u1/patients/nonexistent/notes/n1` -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: Non-admin user attempts to change an appointment from `Completed` back to `Scheduled` -> `PERMISSION_DENIED`.
