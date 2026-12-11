import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMomoSmsMessage,
  computeDashboardMetrics,
  computeDepartmentCapacity,
  computeMutuelMetrics,
  computeStaffPatientLoad,
  filterAppointments,
  filterMutuelSubmissions,
  filterPatients,
  generateMutuelPaymentCode,
  maskNationalId,
  matchExpertClinicians,
  MUTUEL_FEE_RWF,
  nextMrn,
  parseRwandaNationalId,
  PAYMENT_CODE_PATTERN,
  validateAppointmentInput,
  validateMutuelSubmissionInput,
  validateNoteInput,
  validatePatientInput,
  validateStaffInput,
  validateSymptomIntakeInput,
} from './clinicalLogic';
import type {
  Appointment,
  MutuelSubmission,
  Patient,
  StaffMember,
  WardBed,
} from '../types/healthcare';

const TEST_PATIENTS: Patient[] = [
  {
    id: 'pat-1',
    ownerId: 'uid-1',
    mrn: 'MRN-4101',
    fullName: 'Grace Uwimana',
    age: 34,
    sex: 'Female',
    bloodType: 'O+',
    department: 'ICU',
    status: 'Admitted',
    triageLevel: 'Critical',
    diagnosis: 'Acute Respiratory Distress',
    attendingPhysician: 'Dr. Elena Vance',
    bedCode: 'ICU-101',
    vitals: { heartRate: 112, bloodPressure: '140/90', spo2: 91, tempC: 38.4 },
    allergies: 'Penicillin',
    admittedAt: '2026-12-11 08:00',
  },
  {
    id: 'pat-2',
    ownerId: 'uid-1',
    mrn: 'MRN-4106',
    fullName: 'David Ndayisaba',
    age: 52,
    sex: 'Male',
    bloodType: 'A+',
    department: 'Cardiology',
    status: 'Discharged',
    triageLevel: 'Routine',
    diagnosis: 'Hypertension follow-up',
    attendingPhysician: 'Dr. Elena Vance',
    bedCode: '',
    vitals: { heartRate: 76, bloodPressure: '125/80', spo2: 98, tempC: 36.8 },
    allergies: 'NKDA',
    admittedAt: '2026-12-10 10:15',
  },
];

const TEST_BEDS: WardBed[] = [
  {
    id: 'bed-1',
    ownerId: 'uid-1',
    bedCode: 'ICU-101',
    department: 'ICU',
    wing: 'North Wing',
    status: 'Occupied',
    patientId: 'pat-1',
    patientName: 'Grace Uwimana',
    acuity: 'Critical',
  },
  {
    id: 'bed-2',
    ownerId: 'uid-1',
    bedCode: 'ER-201',
    department: 'Emergency',
    wing: 'East Wing',
    status: 'Available',
    patientId: '',
    patientName: '',
    acuity: 'None',
  },
];

const TEST_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt-1',
    ownerId: 'uid-1',
    patientName: 'Grace Uwimana',
    patientMrn: 'MRN-4101',
    clinicianName: 'Dr. Elena Vance',
    department: 'ICU',
    appointmentType: 'Consultation',
    scheduledDate: '2026-12-12',
    scheduledTime: '14:00',
    room: 'ICU-Bay 2',
    status: 'Scheduled',
    notes: 'Follow-up chest imaging',
  },
  {
    id: 'apt-2',
    ownerId: 'uid-1',
    patientName: 'David Ndayisaba',
    patientMrn: 'MRN-4106',
    clinicianName: 'Dr. Elena Vance',
    department: 'Cardiology',
    appointmentType: 'Follow-up',
    scheduledDate: '2026-12-12',
    scheduledTime: '09:30',
    room: 'Cardio-3',
    status: 'Scheduled',
    notes: 'BP medication review',
  },
];

const TEST_STAFF: StaffMember[] = [
  {
    id: 'st-1',
    ownerId: 'uid-1',
    fullName: 'Dr. Elena Vance',
    role: 'Attending Physician',
    department: 'ICU',
    specialty: 'Critical Care',
    licenseCode: 'MD-9912',
    shiftStatus: 'On Duty',
    extension: '4401',
  },
];

const TEST_MUTUEL: MutuelSubmission[] = [
  {
    id: 'mut-1',
    ownerId: 'uid-1',
    citizenName: 'Aline Mukamana',
    patientNationalId: '1199570088123401',
    nationalId: '1199570088123401',
    phoneNumber: '0783421908',
    sector: 'Kicukiro - Niboye',
    coverageYear: '2026-2027',
    householdSize: 3,
    feeAmountRwf: 250,
    autoVerified: true,
    idVerificationSource: 'PostgreSQL CBHI Registry',
    status: 'Verified - Awaiting 250 RWF',
    paymentCode: '482915',
    momoSmsText: buildMomoSmsMessage('Aline Mukamana', '482915', 250),
    momoTxRef: '',
    postedNotice: true,
    verifiedBy: 'PostgreSQL CBHI Registry',
    rejectionReason: '',
    submittedAt: '2026-12-11 04:40',
    verifiedAt: '2026-12-11 04:46',
    paidAt: '',
  },
  {
    id: 'mut-2',
    ownerId: 'uid-1',
    citizenName: 'Eric Nshimiyimana',
    patientNationalId: '1198880021904412',
    nationalId: '1198880021904412',
    phoneNumber: '0791204488',
    sector: 'Nyarugenge - Muhima',
    coverageYear: '2026-2027',
    householdSize: 5,
    feeAmountRwf: 250,
    autoVerified: true,
    idVerificationSource: 'PostgreSQL CBHI Registry',
    status: 'Paid & Cleared',
    paymentCode: '319044',
    momoSmsText: buildMomoSmsMessage('Eric Nshimiyimana', '319044', 250),
    momoTxRef: 'MOMO-TX-819204',
    postedNotice: true,
    verifiedBy: 'PostgreSQL CBHI Registry',
    rejectionReason: '',
    submittedAt: '2026-12-11 03:55',
    verifiedAt: '2026-12-11 04:01',
    paidAt: '2026-12-11 04:08',
  },
];

test('computeDashboardMetrics counts active inpatients, beds, and critical patients accurately', () => {
  const metrics = computeDashboardMetrics(TEST_PATIENTS, TEST_BEDS, TEST_APPOINTMENTS, TEST_STAFF);
  assert.equal(metrics.totalBeds, TEST_BEDS.length);
  assert.equal(metrics.occupiedBeds + metrics.availableBeds + metrics.cleaningBeds, TEST_BEDS.length);
  assert.equal(metrics.occupancyRate, 50);
  assert.equal(metrics.criticalCount, 1);
});

test('computeDepartmentCapacity accounts for all 5 hospital departments', () => {
  const capacity = computeDepartmentCapacity(TEST_BEDS);
  assert.equal(capacity.length, 5);
  const totalCounted = capacity.reduce((sum, item) => sum + item.total, 0);
  assert.equal(totalCounted, TEST_BEDS.length);
});

test('computeStaffPatientLoad excludes discharged patients', () => {
  const load = computeStaffPatientLoad('Dr. Elena Vance', TEST_PATIENTS);
  assert.equal(load, 1);
});

test('filterPatients filters by query, status, and triage level', () => {
  const critical = filterPatients(TEST_PATIENTS, '', 'All', 'Critical');
  assert.equal(critical.length, 1);
  assert.equal(critical[0].mrn, 'MRN-4101');
});

test('filterAppointments sorts chronologically and filters by status', () => {
  const scheduled = filterAppointments(TEST_APPOINTMENTS, '', 'Scheduled');
  assert.equal(scheduled.length, 2);
  assert.equal(scheduled[0].scheduledTime, '09:30');
  assert.equal(scheduled[1].scheduledTime, '14:00');
});

test('nextMrn generates sequential MRN above highest existing MRN', () => {
  assert.equal(nextMrn(TEST_PATIENTS), 'MRN-4107');
});

test('validatePatientInput rejects invalid vitals/MRN and accepts valid intake', () => {
  const invalid = validatePatientInput({
    fullName: 'A',
    mrn: 'BAD',
    age: 150,
    diagnosis: '',
    attendingPhysician: '',
    heartRate: 10,
    bloodPressure: 'invalid',
    spo2: 105,
    tempC: 20,
  });
  assert.equal(invalid.valid, false);

  const valid = validatePatientInput({
    fullName: 'Amara Okafor',
    mrn: 'MRN-4107',
    age: 42,
    diagnosis: 'Acute respiratory distress',
    attendingPhysician: 'Dr. Elena Vance',
    heartRate: 112,
    bloodPressure: '148/92',
    spo2: 93,
    tempC: 38.1,
  });
  assert.equal(valid.valid, true);
});

test('validateAppointmentInput, validateStaffInput, and validateNoteInput enforce schema limits', () => {
  assert.equal(
    validateAppointmentInput({
      patientName: '',
      clinicianName: 'Dr. Vance',
      scheduledDate: '12/11/2026',
      scheduledTime: '9am',
      room: '',
      notes: '',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffInput({
      fullName: 'Dr. Marcus Chen',
      specialty: 'Trauma',
      licenseCode: 'MD-88210',
      extension: '4412',
    }).valid,
    true,
  );
  assert.equal(validateNoteInput({ authorName: 'Dr. Vance', content: 'X' }).valid, false);
});

test('parseRwandaNationalId validates 16-digit Rwanda ID structure, birth year, and gender', () => {
  const validMale = parseRwandaNationalId('1199080012345678');
  assert.equal(validMale.valid, true);
  assert.equal(validMale.birthYear, 1990);
  assert.equal(validMale.gender, 'Male');

  const validFemale = parseRwandaNationalId('1199570088123401');
  assert.equal(validFemale.valid, true);
  assert.equal(validFemale.birthYear, 1995);
  assert.equal(validFemale.gender, 'Female');

  assert.equal(parseRwandaNationalId('2199080012345678').valid, false);
  assert.equal(parseRwandaNationalId('1185080012345678').valid, false);
  assert.equal(parseRwandaNationalId('1199060012345678').valid, false);
});

test('validateMutuelSubmissionInput enforces English validation for Head NID, Patient NID, and MoMo phone', () => {
  const invalid = validateMutuelSubmissionInput({
    citizenName: 'A',
    patientNationalId: '12',
    nationalId: '123',
    phoneNumber: '0711111111',
    sector: '',
    householdSize: 0,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.citizenName);
  assert.ok(invalid.errors.patientNationalId);
  assert.ok(invalid.errors.nationalId);
  assert.ok(invalid.errors.phoneNumber);
  assert.ok(invalid.errors.sector);
  assert.ok(invalid.errors.householdSize);

  const valid = validateMutuelSubmissionInput({
    citizenName: 'Jean Claude Mugisha',
    patientNationalId: '1200880012345678',
    nationalId: '1199080012345678',
    phoneNumber: '0788123456',
    sector: 'Gasabo - Kimironko',
    householdSize: 4,
  });
  assert.equal(valid.valid, true);
});

test('generateMutuelPaymentCode and buildMomoSmsMessage emit English 250 RWF SMS', () => {
  const code = generateMutuelPaymentCode('mut-999', '1199080012345678');
  assert.match(code, PAYMENT_CODE_PATTERN);
  const sms = buildMomoSmsMessage('Jean Claude Mugisha', code, MUTUEL_FEE_RWF);
  assert.ok(sms.includes('250 RWF'));
  assert.ok(sms.includes(`*182*8*1*${code}*250#`));
  assert.ok(sms.includes('Coverage verified'));
  assert.equal(maskNationalId('1199080012345678'), '1199••••••••5678');
});

test('computeMutuelMetrics and filterMutuelSubmissions summarize queue accurately', () => {
  const metrics = computeMutuelMetrics(TEST_MUTUEL);
  assert.equal(metrics.totalSubmissions, 2);
  assert.equal(metrics.collectedRwf, 250);

  const awaiting = filterMutuelSubmissions(TEST_MUTUEL, '482915', 'Verified - Awaiting 250 RWF');
  assert.equal(awaiting.length, 1);
  assert.equal(awaiting[0].citizenName, 'Aline Mukamana');
});

test('validateSymptomIntakeInput and matchExpertClinicians support AI symptom triage and phone consults', () => {
  const invalid = validateSymptomIntakeInput({
    patientName: 'A',
    patientAge: 200,
    symptomsText: 'pain',
    patientPhone: '123',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.patientName);
  assert.ok(invalid.errors.patientAge);
  assert.ok(invalid.errors.symptomsText);
  assert.ok(invalid.errors.patientPhone);

  const valid = validateSymptomIntakeInput({
    patientName: 'Claire Uwera',
    patientAge: 29,
    symptomsText: 'Dry cough, sore throat, and mild fever 37.9C for two days.',
    patientPhone: '0788123456',
  });
  assert.equal(valid.valid, true);

  assert.equal(
    validateAppointmentInput({
      patientName: 'Claire Uwera',
      clinicianName: 'Dr. Elena Vance',
      scheduledDate: '2026-12-11',
      scheduledTime: '15:00',
      room: 'Phone Consult Line',
      notes: 'AI triage summary',
      consultationMode: 'Phone Call',
      patientPhone: '',
    }).valid,
    false,
  );

  assert.equal(
    validateAppointmentInput({
      patientName: 'Claire Uwera',
      clinicianName: 'Dr. Elena Vance',
      scheduledDate: '2026-12-11',
      scheduledTime: '15:00',
      room: 'Phone Consult Line',
      notes: 'AI triage summary',
      consultationMode: 'Phone Call',
      patientPhone: '0788123456',
    }).valid,
    true,
  );

  const roster: StaffMember[] = [
    ...TEST_STAFF,
    {
      id: 'st-2',
      ownerId: 'uid-1',
      fullName: 'Dr. Samuel Ntare',
      role: 'Attending Physician',
      department: 'Cardiology',
      specialty: 'Interventional Cardiology',
      licenseCode: 'MD-4410',
      shiftStatus: 'On Duty',
      extension: '4409',
    },
  ];
  const matched = matchExpertClinicians(roster, 'Cardiology');
  assert.equal(matched[0].fullName, 'Dr. Samuel Ntare');
});

