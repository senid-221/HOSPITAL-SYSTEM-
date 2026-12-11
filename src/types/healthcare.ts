export type Department =
  | 'ICU'
  | 'Emergency'
  | 'Cardiology'
  | 'General Surgery'
  | 'Pediatrics';

export type PatientStatus = 'Admitted' | 'Outpatient' | 'Emergency' | 'Discharged';

export type TriageLevel = 'Critical' | 'Urgent' | 'Observation' | 'Routine';

export type SexOption = 'Female' | 'Male' | 'Other';

export type BloodType = 'O+' | 'O-' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-';

export type BedStatus = 'Available' | 'Occupied' | 'Cleaning';

export type BedAcuity = TriageLevel | 'None';

export type AppointmentType =
  | 'Consultation'
  | 'Phone Consultation'
  | 'Follow-up'
  | 'Surgery'
  | 'Lab Review';

export type ConsultationMode = 'In-Person' | 'Phone Call';

export type AppointmentStatus =
  | 'Scheduled'
  | 'Checked In'
  | 'In Consultation'
  | 'Completed'
  | 'Cancelled';

export type StaffRole =
  | 'Attending Physician'
  | 'Surgeon'
  | 'Resident'
  | 'Charge Nurse'
  | 'Nurse Practitioner';

export type ShiftStatus = 'On Duty' | 'In Surgery' | 'On Call' | 'Off Duty';

export type NoteType = 'Progress' | 'Triage' | 'Medication' | 'Discharge';

export interface PatientVitals {
  heartRate: number;
  bloodPressure: string;
  spo2: number;
  tempC: number;
}

export interface Patient {
  id: string;
  ownerId: string;
  mrn: string;
  fullName: string;
  age: number;
  sex: SexOption;
  bloodType: BloodType;
  department: Department;
  status: PatientStatus;
  triageLevel: TriageLevel;
  diagnosis: string;
  attendingPhysician: string;
  bedCode: string;
  vitals: PatientVitals;
  allergies: string;
  admittedAt: string;
}

export interface WardBed {
  id: string;
  ownerId: string;
  bedCode: string;
  department: Department;
  wing: string;
  status: BedStatus;
  patientId: string;
  patientName: string;
  acuity: BedAcuity;
}

export interface Appointment {
  id: string;
  ownerId: string;
  patientName: string;
  patientMrn: string;
  patientPhone?: string;
  consultationMode?: ConsultationMode;
  clinicianName: string;
  department: Department;
  appointmentType: AppointmentType;
  scheduledDate: string;
  scheduledTime: string;
  room: string;
  status: AppointmentStatus;
  notes: string;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  fullName: string;
  role: StaffRole;
  department: Department;
  specialty: string;
  licenseCode: string;
  shiftStatus: ShiftStatus;
  extension: string;
}

export interface ClinicalNote {
  id: string;
  ownerId: string;
  patientId: string;
  authorName: string;
  noteType: NoteType;
  content: string;
  recordedAt: string;
}

export type MutuelStatus =
  | 'Pending Verification'
  | 'Verified - Awaiting 250 RWF'
  | 'Paid & Cleared'
  | 'Rejected';

export interface MutuelSubmission {
  id: string;
  ownerId: string;
  citizenName: string;
  patientNationalId: string;
  nationalId: string;
  phoneNumber: string;
  sector: string;
  coverageYear: string;
  householdSize: number;
  feeAmountRwf: number;
  autoVerified: boolean;
  idVerificationSource: string;
  status: MutuelStatus;
  paymentCode: string;
  momoSmsText: string;
  momoTxRef: string;
  postedNotice: boolean;
  verifiedBy: string;
  rejectionReason: string;
  submittedAt: string;
  verifiedAt: string;
  paidAt: string;
}

export interface CbhiHouseholdRecord {
  id: number;
  headNationalId: string;
  headFullName: string;
  sector: string;
  phoneNumber: string;
  coverageYear: string;
  householdSize: number;
  mutuelPaid: boolean;
}

export interface NationalIdVerificationResult {
  idValid: boolean;
  nationalId: string;
  birthYear: number | null;
  gender: 'Male' | 'Female' | null;
  cbhiVerified: boolean;
  verificationSource: string;
  coverageYear: string;
  householdSize: number | null;
  matchedSector: string | null;
  matchedPhone: string | null;
  matchedHeadName: string | null;
  message: string;
}

export type TriageUrgencyLevel =
  | 'Emergency - Go to Hospital Immediately'
  | 'Urgent - Same-Day Care'
  | 'Teleconsultation Recommended'
  | 'Self-Care & Monitor';

export interface AiTriageSession {
  id: string;
  ownerId: string;
  patientName: string;
  patientAge: number;
  patientSex: SexOption;
  patientPhone: string;
  symptomsText: string;
  urgencyLevel: TriageUrgencyLevel;
  shouldGoToHospital: boolean;
  teleconsultEligible: boolean;
  recommendedDepartment: Department;
  recommendedSpecialistRole: string;
  clinicalSummary: string;
  possibleConditions: string[];
  whatToDo: string[];
  warningSigns: string[];
  bookedAppointmentId: string;
  createdAt: string;
}

export type ActiveView =
  | 'overview'
  | 'patients'
  | 'wards'
  | 'appointments'
  | 'staff'
  | 'triage'
  | 'mituel'\n  | 'laboratory'\n  | 'pharmacy'\n  | 'visits'\n  | 'records'\n  | 'reports'\n  | 'notifications'\n  | 'settings';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}
