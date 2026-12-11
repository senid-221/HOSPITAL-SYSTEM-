import type {
  Appointment,
  AppointmentStatus,
  Department,
  MutuelStatus,
  MutuelSubmission,
  Patient,
  PatientStatus,
  StaffMember,
  TriageLevel,
  ValidationResult,
  WardBed,
} from '../types/healthcare';

export const DEPARTMENTS: Department[] = [
  'ICU',
  'Emergency',
  'Cardiology',
  'General Surgery',
  'Pediatrics',
];

export const MRN_PATTERN = /^MRN-[0-9]{4,8}$/;
export const BED_CODE_PATTERN = /^[A-Z]{2,4}-[0-9]{3}$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const TIME_PATTERN = /^[0-9]{2}:[0-9]{2}$/;
export const NID_PATTERN = /^[0-9]{8,20}$/;
export const RWANDA_HEAD_NID_PATTERN = /^1[0-9]{15}$/;
export const RWANDA_PHONE_PATTERN = /^07[2389][0-9]{7}$/;
export const PAYMENT_CODE_PATTERN = /^[0-9]{6}$/;
export const MUTUEL_FEE_RWF = 250;

export interface DashboardMetrics {
  activeInpatients: number;
  emergencyCount: number;
  availableBeds: number;
  occupiedBeds: number;
  cleaningBeds: number;
  totalBeds: number;
  occupancyRate: number;
  criticalCount: number;
  activeAppointments: number;
  onDutyStaff: number;
}

export interface DepartmentCapacity {
  department: Department;
  total: number;
  occupied: number;
  available: number;
  cleaning: number;
  occupancyPct: number;
}

export function computeDashboardMetrics(
  patients: Patient[],
  beds: WardBed[],
  appointments: Appointment[],
  staff: StaffMember[],
): DashboardMetrics {
  const activePatients = patients.filter((p) => p.status !== 'Discharged');
  const activeInpatients = activePatients.filter(
    (p) => p.status === 'Admitted' || p.status === 'Emergency',
  ).length;
  const emergencyCount = activePatients.filter((p) => p.status === 'Emergency').length;
  const criticalCount = activePatients.filter((p) => p.triageLevel === 'Critical').length;

  const totalBeds = beds.length;
  const availableBeds = beds.filter((b) => b.status === 'Available').length;
  const occupiedBeds = beds.filter((b) => b.status === 'Occupied').length;
  const cleaningBeds = beds.filter((b) => b.status === 'Cleaning').length;
  const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const activeAppointments = appointments.filter(
    (a) => a.status !== 'Completed' && a.status !== 'Cancelled',
  ).length;
  const onDutyStaff = staff.filter(
    (s) => s.shiftStatus === 'On Duty' || s.shiftStatus === 'In Surgery',
  ).length;

  return {
    activeInpatients,
    emergencyCount,
    availableBeds,
    occupiedBeds,
    cleaningBeds,
    totalBeds,
    occupancyRate,
    criticalCount,
    activeAppointments,
    onDutyStaff,
  };
}

export function computeDepartmentCapacity(beds: WardBed[]): DepartmentCapacity[] {
  return DEPARTMENTS.map((department) => {
    const deptBeds = beds.filter((b) => b.department === department);
    const total = deptBeds.length;
    const occupied = deptBeds.filter((b) => b.status === 'Occupied').length;
    const available = deptBeds.filter((b) => b.status === 'Available').length;
    const cleaning = deptBeds.filter((b) => b.status === 'Cleaning').length;
    const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { department, total, occupied, available, cleaning, occupancyPct };
  });
}

export function computeStaffPatientLoad(staffName: string, patients: Patient[]): number {
  const normalized = staffName.trim().toLowerCase();
  return patients.filter(
    (p) =>
      p.status !== 'Discharged' &&
      p.attendingPhysician.trim().toLowerCase() === normalized,
  ).length;
}

export function filterPatients(
  patients: Patient[],
  query: string,
  statusFilter: PatientStatus | 'All',
  triageFilter: TriageLevel | 'All' = 'All',
  deptFilter: Department | 'All' = 'All',
): Patient[] {
  const q = query.trim().toLowerCase();
  return patients.filter((p) => {
    if (statusFilter !== 'All' && p.status !== statusFilter) return false;
    if (triageFilter !== 'All' && p.triageLevel !== triageFilter) return false;
    if (deptFilter !== 'All' && p.department !== deptFilter) return false;
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.mrn.toLowerCase().includes(q) ||
      p.diagnosis.toLowerCase().includes(q) ||
      p.attendingPhysician.toLowerCase().includes(q) ||
      p.bedCode.toLowerCase().includes(q)
    );
  });
}

export function filterAppointments(
  appointments: Appointment[],
  query: string,
  statusFilter: AppointmentStatus | 'All',
): Appointment[] {
  const q = query.trim().toLowerCase();
  return appointments
    .filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.patientName.toLowerCase().includes(q) ||
        a.clinicianName.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        a.room.toLowerCase().includes(q) ||
        a.patientMrn.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      `${a.scheduledDate}T${a.scheduledTime}`.localeCompare(
        `${b.scheduledDate}T${b.scheduledTime}`,
      ),
    );
}

export function nextMrn(patients: Patient[]): string {
  let maxNum = 4099;
  for (const p of patients) {
    const match = /^MRN-([0-9]+)$/.exec(p.mrn);
    if (match) {
      const val = Number.parseInt(match[1], 10);
      if (val > maxNum) maxNum = val;
    }
  }
  return `MRN-${maxNum + 1}`;
}

export function validatePatientInput(input: {
  fullName: string;
  mrn: string;
  age: number;
  diagnosis: string;
  attendingPhysician: string;
  heartRate: number;
  bloodPressure: string;
  spo2: number;
  tempC: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2 || input.fullName.trim().length > 100) {
    errors.fullName = 'Patient name must be between 2 and 100 characters.';
  }
  if (!MRN_PATTERN.test(input.mrn.trim())) {
    errors.mrn = 'MRN must follow format MRN-1234 (4 to 8 digits).';
  }
  if (!Number.isInteger(input.age) || input.age < 0 || input.age > 130) {
    errors.age = 'Age must be a whole number between 0 and 130.';
  }
  if (input.diagnosis.trim().length < 2 || input.diagnosis.trim().length > 160) {
    errors.diagnosis = 'Primary diagnosis must be between 2 and 160 characters.';
  }
  if (
    input.attendingPhysician.trim().length < 2 ||
    input.attendingPhysician.trim().length > 100
  ) {
    errors.attendingPhysician = 'Attending clinician name is required.';
  }
  if (Number.isNaN(input.heartRate) || input.heartRate < 20 || input.heartRate > 260) {
    errors.heartRate = 'Heart rate must be between 20 and 260 bpm.';
  }
  if (
    input.bloodPressure.trim().length < 3 ||
    input.bloodPressure.trim().length > 16 ||
    !/^[0-9]{2,3}\/[0-9]{2,3}$/.test(input.bloodPressure.trim())
  ) {
    errors.bloodPressure = 'Blood pressure must use format SYS/DIA (e.g. 120/80).';
  }
  if (Number.isNaN(input.spo2) || input.spo2 < 40 || input.spo2 > 100) {
    errors.spo2 = 'SpO2 must be between 40% and 100%.';
  }
  if (Number.isNaN(input.tempC) || input.tempC < 30 || input.tempC > 45) {
    errors.tempC = 'Temperature must be between 30.0°C and 45.0°C.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export const CALLBACK_PHONE_PATTERN = /^(\+?[0-9]{8,15}|07[2389][0-9]{7})$/;

export function validateAppointmentInput(input: {
  patientName: string;
  clinicianName: string;
  scheduledDate: string;
  scheduledTime: string;
  room: string;
  notes: string;
  consultationMode?: string;
  patientPhone?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.patientName.trim().length < 2 || input.patientName.trim().length > 100) {
    errors.patientName = 'Patient name must be at least 2 characters.';
  }
  if (input.clinicianName.trim().length < 2 || input.clinicianName.trim().length > 100) {
    errors.clinicianName = 'Clinician name must be at least 2 characters.';
  }
  if (!DATE_PATTERN.test(input.scheduledDate.trim())) {
    errors.scheduledDate = 'Date must follow YYYY-MM-DD.';
  }
  if (!TIME_PATTERN.test(input.scheduledTime.trim())) {
    errors.scheduledTime = 'Time must follow HH:MM.';
  }
  if (input.room.trim().length < 1 || input.room.trim().length > 32) {
    errors.room = 'Room or teleconsultation line is required.';
  }
  const cleanPhone = (input.patientPhone ?? '').replace(/\s+/g, '');
  if (input.consultationMode === 'Phone Call' && !CALLBACK_PHONE_PATTERN.test(cleanPhone)) {
    errors.patientPhone =
      'Enter a valid patient callback phone number (e.g. 0788123456 or +250788123456).';
  } else if (cleanPhone.length > 0 && !CALLBACK_PHONE_PATTERN.test(cleanPhone)) {
    errors.patientPhone = 'Phone number must be 8 to 15 digits.';
  }
  if (input.notes.length > 500) {
    errors.notes = 'Clinical notes cannot exceed 500 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSymptomIntakeInput(input: {
  patientName: string;
  patientAge: number;
  symptomsText: string;
  patientPhone?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.patientName.trim().length < 2 || input.patientName.trim().length > 100) {
    errors.patientName = 'Patient name must be between 2 and 100 characters.';
  }
  if (!Number.isInteger(input.patientAge) || input.patientAge < 0 || input.patientAge > 130) {
    errors.patientAge = 'Age must be a whole number between 0 and 130.';
  }
  if (input.symptomsText.trim().length < 8 || input.symptomsText.trim().length > 1500) {
    errors.symptomsText = 'Describe symptoms clearly (8 to 1500 characters).';
  }
  const cleanPhone = (input.patientPhone ?? '').replace(/\s+/g, '');
  if (cleanPhone.length > 0 && !CALLBACK_PHONE_PATTERN.test(cleanPhone)) {
    errors.patientPhone =
      'Callback phone must be a valid phone number (e.g. 0788123456).';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function matchExpertClinicians(
  staff: StaffMember[],
  recommendedDepartment: Department,
): StaffMember[] {
  const shiftRank: Record<string, number> = {
    'On Duty': 0,
    'On Call': 1,
    'In Surgery': 2,
    'Off Duty': 3,
  };
  return [...staff].sort((a, b) => {
    const deptDiff =
      (a.department === recommendedDepartment ? 0 : 1) -
      (b.department === recommendedDepartment ? 0 : 1);
    if (deptDiff !== 0) return deptDiff;
    return (shiftRank[a.shiftStatus] ?? 4) - (shiftRank[b.shiftStatus] ?? 4);
  });
}

export function validateStaffInput(input: {
  fullName: string;
  specialty: string;
  licenseCode: string;
  extension: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2 || input.fullName.trim().length > 100) {
    errors.fullName = 'Full name must be 2 to 100 characters.';
  }
  if (input.specialty.trim().length < 2 || input.specialty.trim().length > 80) {
    errors.specialty = 'Clinical specialty is required.';
  }
  if (input.licenseCode.trim().length < 3 || input.licenseCode.trim().length > 32) {
    errors.licenseCode = 'License ID must be 3 to 32 characters.';
  }
  if (input.extension.trim().length < 2 || input.extension.trim().length > 16) {
    errors.extension = 'Pager / extension must be 2 to 16 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateNoteInput(input: {
  authorName: string;
  content: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.authorName.trim().length < 2 || input.authorName.trim().length > 100) {
    errors.authorName = 'Author name is required.';
  }
  if (input.content.trim().length < 2 || input.content.trim().length > 1000) {
    errors.content = 'Note content must be between 2 and 1000 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface MutuelMetrics {
  totalSubmissions: number;
  pendingCount: number;
  awaitingPaymentCount: number;
  paidClearedCount: number;
  rejectedCount: number;
  collectedRwf: number;
}

export function computeMutuelMetrics(submissions: MutuelSubmission[]): MutuelMetrics {
  const pendingCount = submissions.filter(
    (s) => s.status === 'Pending Verification',
  ).length;
  const awaitingPaymentCount = submissions.filter(
    (s) => s.status === 'Verified - Awaiting 250 RWF',
  ).length;
  const paidClearedCount = submissions.filter(
    (s) => s.status === 'Paid & Cleared',
  ).length;
  const rejectedCount = submissions.filter((s) => s.status === 'Rejected').length;

  return {
    totalSubmissions: submissions.length,
    pendingCount,
    awaitingPaymentCount,
    paidClearedCount,
    rejectedCount,
    collectedRwf: paidClearedCount * MUTUEL_FEE_RWF,
  };
}

export function filterMutuelSubmissions(
  submissions: MutuelSubmission[],
  query: string,
  statusFilter: MutuelStatus | 'All',
): MutuelSubmission[] {
  const q = query.trim().toLowerCase();
  return submissions.filter((s) => {
    if (statusFilter !== 'All' && s.status !== statusFilter) return false;
    if (!q) return true;
    return (
      s.citizenName.toLowerCase().includes(q) ||
      s.nationalId.toLowerCase().includes(q) ||
      s.patientNationalId.toLowerCase().includes(q) ||
      s.phoneNumber.toLowerCase().includes(q) ||
      s.paymentCode.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q)
    );
  });
}

export interface ParsedRwandaNid {
  valid: boolean;
  normalized: string;
  birthYear: number | null;
  gender: 'Male' | 'Female' | null;
  reason?: string;
}

export function parseRwandaNationalId(rawNid: string): ParsedRwandaNid {
  const normalized = rawNid.replace(/\s+/g, '');
  if (!/^[0-9]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      birthYear: null,
      gender: null,
      reason: 'National ID must contain digits only.',
    };
  }
  if (!RWANDA_HEAD_NID_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      birthYear: null,
      gender: null,
      reason: 'Rwanda National ID must start with 1 and contain exactly 16 digits.',
    };
  }
  const birthYear = Number.parseInt(normalized.slice(1, 5), 10);
  const currentYear = new Date().getFullYear();
  if (Number.isNaN(birthYear) || birthYear < 1900 || birthYear > currentYear) {
    return {
      valid: false,
      normalized,
      birthYear: null,
      gender: null,
      reason: 'National ID contains an invalid birth year.',
    };
  }
  const genderDigit = normalized.charAt(5);
  if (genderDigit !== '7' && genderDigit !== '8') {
    return {
      valid: false,
      normalized,
      birthYear: null,
      gender: null,
      reason: 'National ID gender indicator digit must be 7 (Female) or 8 (Male).',
    };
  }
  return {
    valid: true,
    normalized,
    birthYear,
    gender: genderDigit === '8' ? 'Male' : 'Female',
  };
}

export function validateMutuelSubmissionInput(input: {
  citizenName: string;
  patientNationalId?: string;
  nationalId: string;
  phoneNumber: string;
  sector: string;
  householdSize: number;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.citizenName.trim().length < 2 || input.citizenName.trim().length > 100) {
    errors.citizenName = 'Full name must be between 2 and 100 characters.';
  }
  const cleanPatientNid = (input.patientNationalId ?? '').replace(/\s+/g, '');
  if (cleanPatientNid.length > 0 && !NID_PATTERN.test(cleanPatientNid)) {
    errors.patientNationalId = 'Patient National ID must be 8 to 20 digits, or leave blank for a child.';
  }
  const parsedHead = parseRwandaNationalId(input.nationalId);
  if (!parsedHead.valid) {
    errors.nationalId = parsedHead.reason || 'Household Head National ID must start with 1 and have 16 digits.';
  }
  const cleanPhone = input.phoneNumber.replace(/\s+/g, '');
  if (!RWANDA_PHONE_PATTERN.test(cleanPhone)) {
    errors.phoneNumber = 'Mobile Money phone must be a 10-digit Rwanda number starting with 078, 079, 072, or 073.';
  }
  if (input.sector.trim().length < 2 || input.sector.trim().length > 80) {
    errors.sector = 'District and Sector are required (e.g. Gasabo - Kimironko).';
  }
  if (!Number.isInteger(input.householdSize) || input.householdSize < 1 || input.householdSize > 20) {
    errors.householdSize = 'Household size must be between 1 and 20.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function generateMutuelPaymentCode(submissionId: string, nationalId: string): string {
  const seed = `${submissionId}:${nationalId}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const codeNum = 100000 + (Math.abs(hash) % 900000);
  return String(codeNum);
}

export function buildMomoSmsMessage(
  citizenName: string,
  paymentCode: string,
  feeAmountRwf: number = MUTUEL_FEE_RWF,
): string {
  return `MoMo / CareGrid Mutuelle: Coverage verified for ${citizenName.trim()}. Pay ${feeAmountRwf} RWF via *182*8*1*${paymentCode}*${feeAmountRwf}# or use posted payment code ${paymentCode}.`;
}

export function maskNationalId(nationalId: string): string {
  const clean = nationalId.trim();
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}
