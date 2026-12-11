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

export type AppointmentType = 'Consultation' | 'Follow-up' | 'Surgery' | 'Lab Review';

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

export type ActiveView =
  | 'overview'
  | 'patients'
  | 'wards'
  | 'appointments'
  | 'staff'
  | 'mituel';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}
