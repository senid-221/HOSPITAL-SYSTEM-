import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Clinician'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const patients = pgTable('patients', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  mrn: text('mrn').notNull(),
  fullName: text('full_name').notNull(),
  age: integer('age').notNull(),
  sex: text('sex').notNull(),
  bloodType: text('blood_type').notNull(),
  department: text('department').notNull(),
  status: text('status').notNull(),
  triageLevel: text('triage_level').notNull(),
  diagnosis: text('diagnosis').notNull(),
  attendingPhysician: text('attending_physician').notNull(),
  bedCode: text('bed_code').notNull().default(''),
  heartRate: integer('heart_rate').notNull(),
  bloodPressure: text('blood_pressure').notNull(),
  spo2: integer('spo2').notNull(),
  tempC: doublePrecision('temp_c').notNull(),
  allergies: text('allergies').notNull().default('NKDA'),
  admittedAt: text('admitted_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const wardBeds = pgTable('ward_beds', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  bedCode: text('bed_code').notNull(),
  department: text('department').notNull(),
  wing: text('wing').notNull(),
  status: text('status').notNull(),
  patientId: text('patient_id').notNull().default(''),
  patientName: text('patient_name').notNull().default(''),
  acuity: text('acuity').notNull().default('None'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  patientName: text('patient_name').notNull(),
  patientMrn: text('patient_mrn').notNull().default(''),
  patientPhone: text('patient_phone').notNull().default(''),
  consultationMode: text('consultation_mode').notNull().default('In-Person'),
  clinicianName: text('clinician_name').notNull(),
  department: text('department').notNull(),
  appointmentType: text('appointment_type').notNull(),
  scheduledDate: text('scheduled_date').notNull(),
  scheduledTime: text('scheduled_time').notNull(),
  room: text('room').notNull(),
  status: text('status').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const staffMembers = pgTable('staff_members', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull(),
  department: text('department').notNull(),
  specialty: text('specialty').notNull(),
  licenseCode: text('license_code').notNull(),
  shiftStatus: text('shift_status').notNull(),
  extension: text('extension').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clinicalNotes = pgTable('clinical_notes', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  patientId: text('patient_id')
    .references(() => patients.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  noteType: text('note_type').notNull(),
  content: text('content').notNull(),
  recordedAt: text('recorded_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cbhiRegistry = pgTable('cbhi_registry', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  headNationalId: text('head_national_id').notNull(),
  headFullName: text('head_full_name').notNull(),
  sector: text('sector').notNull(),
  phoneNumber: text('phone_number').notNull(),
  coverageYear: text('coverage_year').notNull(),
  householdSize: integer('household_size').notNull().default(1),
  mutuelPaid: boolean('mutuel_paid').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mutuelSubmissions = pgTable('mutuel_submissions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  citizenName: text('citizen_name').notNull(),
  patientNationalId: text('patient_national_id').notNull().default(''),
  nationalId: text('national_id').notNull(),
  phoneNumber: text('phone_number').notNull(),
  sector: text('sector').notNull(),
  coverageYear: text('coverage_year').notNull(),
  householdSize: integer('household_size').notNull(),
  feeAmountRwf: integer('fee_amount_rwf').notNull().default(250),
  autoVerified: boolean('auto_verified').notNull().default(false),
  idVerificationSource: text('id_verification_source').notNull().default('NIDA Structural Check'),
  status: text('status').notNull(),
  paymentCode: text('payment_code').notNull().default(''),
  momoSmsText: text('momo_sms_text').notNull().default(''),
  momoTxRef: text('momo_tx_ref').notNull().default(''),
  postedNotice: boolean('posted_notice').notNull().default(false),
  verifiedBy: text('verified_by').notNull().default(''),
  rejectionReason: text('rejection_reason').notNull().default(''),
  submittedAt: text('submitted_at').notNull(),
  verifiedAt: text('verified_at').notNull().default(''),
  paidAt: text('paid_at').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiTriageSessions = pgTable('ai_triage_sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  patientName: text('patient_name').notNull(),
  patientAge: integer('patient_age').notNull(),
  patientSex: text('patient_sex').notNull(),
  patientPhone: text('patient_phone').notNull().default(''),
  symptomsText: text('symptoms_text').notNull(),
  urgencyLevel: text('urgency_level').notNull(),
  shouldGoToHospital: boolean('should_go_to_hospital').notNull().default(false),
  teleconsultEligible: boolean('teleconsult_eligible').notNull().default(true),
  recommendedDepartment: text('recommended_department').notNull(),
  recommendedSpecialistRole: text('recommended_specialist_role').notNull(),
  clinicalSummary: text('clinical_summary').notNull(),
  possibleConditionsJson: text('possible_conditions_json').notNull(),
  whatToDoJson: text('what_to_do_json').notNull(),
  warningSignsJson: text('warning_signs_json').notNull(),
  bookedAppointmentId: text('booked_appointment_id').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiDoctorConversations = pgTable('ai_doctor_conversations', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  title: text('title').notNull().default('New consultation'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiDoctorMessages = pgTable('ai_doctor_messages', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id').references(() => aiDoctorConversations.id, { onDelete: 'cascade' }).notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiDoctorReports = pgTable('ai_doctor_reports', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  reportType: text('report_type').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  patients: many(patients),
  wardBeds: many(wardBeds),
  appointments: many(appointments),
  staffMembers: many(staffMembers),
  clinicalNotes: many(clinicalNotes),
  cbhiRegistry: many(cbhiRegistry),
  mutuelSubmissions: many(mutuelSubmissions),
  aiTriageSessions: many(aiTriageSessions),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  owner: one(users, {
    fields: [patients.userId],
    references: [users.id],
  }),
  notes: many(clinicalNotes),
}));

export const clinicalNotesRelations = relations(clinicalNotes, ({ one }) => ({
  owner: one(users, {
    fields: [clinicalNotes.userId],
    references: [users.id],
  }),
  patient: one(patients, {
    fields: [clinicalNotes.patientId],
    references: [patients.id],
  }),
}));
