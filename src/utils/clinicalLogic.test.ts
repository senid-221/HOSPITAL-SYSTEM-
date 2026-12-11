import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoVerifyMutuelByHeadNid,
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
  MUTUEL_FEE_RWF,
  nextMrn,
  PAYMENT_CODE_PATTERN,
  validateAppointmentInput,
  validateMutuelSubmissionInput,
  validateNoteInput,
  validatePatientInput,
  validateStaffInput,
} from './clinicalLogic';
import {
  SEED_APPOINTMENTS,
  SEED_BEDS,
  SEED_MUTUEL_SUBMISSIONS,
  SEED_PATIENTS,
  SEED_STAFF,
} from '../data/seedData';

test('computeDashboardMetrics counts active inpatients, beds, and critical patients accurately', () => {
  const metrics = computeDashboardMetrics(
    SEED_PATIENTS,
    SEED_BEDS,
    SEED_APPOINTMENTS,
    SEED_STAFF,
  );
  assert.equal(metrics.totalBeds, SEED_BEDS.length);
  assert.equal(metrics.occupiedBeds + metrics.availableBeds + metrics.cleaningBeds, SEED_BEDS.length);
  assert.ok(metrics.occupancyRate >= 0 && metrics.occupancyRate <= 100);
  assert.equal(metrics.criticalCount, SEED_PATIENTS.filter((p) => p.status !== 'Discharged' && p.triageLevel === 'Critical').length);
});

test('computeDepartmentCapacity accounts for all 5 hospital departments', () => {
  const capacity = computeDepartmentCapacity(SEED_BEDS);
  assert.equal(capacity.length, 5);
  const totalCounted = capacity.reduce((sum, item) => sum + item.total, 0);
  assert.equal(totalCounted, SEED_BEDS.length);
});

test('computeStaffPatientLoad excludes discharged patients', () => {
  const load = computeStaffPatientLoad('Dr. Elena Vance', SEED_PATIENTS);
  const expected = SEED_PATIENTS.filter(
    (p) => p.attendingPhysician === 'Dr. Elena Vance' && p.status !== 'Discharged',
  ).length;
  assert.equal(load, expected);
});

test('filterPatients filters by query, status, and triage level', () => {
  const critical = filterPatients(SEED_PATIENTS, '', 'All', 'Critical');
  assert.ok(critical.every((p) => p.triageLevel === 'Critical'));

  const byMrn = filterPatients(SEED_PATIENTS, SEED_PATIENTS[0].mrn, 'All');
  assert.equal(byMrn.length, 1);
  assert.equal(byMrn[0].id, SEED_PATIENTS[0].id);
});

test('filterAppointments sorts chronologically and filters by status', () => {
  const scheduled = filterAppointments(SEED_APPOINTMENTS, '', 'Scheduled');
  assert.ok(scheduled.every((a) => a.status === 'Scheduled'));
  for (let i = 1; i < scheduled.length; i++) {
    const prev = `${scheduled[i - 1].scheduledDate}T${scheduled[i - 1].scheduledTime}`;
    const curr = `${scheduled[i].scheduledDate}T${scheduled[i].scheduledTime}`;
    assert.ok(prev <= curr);
  }
});

test('nextMrn generates sequential MRN above highest existing MRN', () => {
  const mrn = nextMrn(SEED_PATIENTS);
  assert.match(mrn, /^MRN-[0-9]{4,8}$/);
  assert.equal(mrn, 'MRN-4107');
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
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.mrn);
  assert.ok(invalid.errors.age);
  assert.ok(invalid.errors.bloodPressure);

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
  assert.deepEqual(valid.errors, {});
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
  assert.equal(
    validateNoteInput({
      authorName: 'Dr. Vance',
      content: 'X',
    }).valid,
    false,
  );
});

test('validateMutuelSubmissionInput enforces valid Head NID, optional Patient NID, and Rwanda MoMo phone', () => {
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
    sector: 'Gasabo · Kimironko',
    householdSize: 4,
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const childValid = validateMutuelSubmissionInput({
    citizenName: 'Keza Aline',
    patientNationalId: '',
    nationalId: '1199080012345678',
    phoneNumber: '0788123456',
    sector: 'Gasabo · Kimironko',
    householdSize: 4,
  });
  assert.equal(childValid.valid, true);
});

test('autoVerifyMutuelByHeadNid auto-verifies valid 16-digit Rwanda household head ID', () => {
  assert.equal(autoVerifyMutuelByHeadNid('', SEED_MUTUEL_SUBMISSIONS).state, 'idle');
  assert.equal(autoVerifyMutuelByHeadNid('11990800', SEED_MUTUEL_SUBMISSIONS).state, 'incomplete');
  assert.equal(autoVerifyMutuelByHeadNid('2199080012345678', SEED_MUTUEL_SUBMISSIONS).state, 'invalid');

  const ok = autoVerifyMutuelByHeadNid('1199570088123401', SEED_MUTUEL_SUBMISSIONS);
  assert.equal(ok.state, 'verified');
  assert.equal(ok.autoVerified, true);
  assert.equal(ok.matchedSector, 'Kicukiro · Niboye');
});

test('generateMutuelPaymentCode and buildMomoSmsMessage produce valid 250 RWF Mobile Money payment code', () => {
  const code = generateMutuelPaymentCode('mut-999', '1199080012345678');
  assert.match(code, PAYMENT_CODE_PATTERN);
  assert.equal(code, generateMutuelPaymentCode('mut-999', '1199080012345678'));

  const sms = buildMomoSmsMessage('Jean Claude Mugisha', code, MUTUEL_FEE_RWF);
  assert.ok(sms.includes('250 RWF'));
  assert.ok(sms.includes(code));
  assert.ok(sms.includes(`*182*8*1*${code}*250#`));
  assert.equal(maskNationalId('1199080012345678'), '1199••••••••5678');
});

test('computeMutuelMetrics and filterMutuelSubmissions summarize Mutuelle verification queue accurately', () => {
  const metrics = computeMutuelMetrics(SEED_MUTUEL_SUBMISSIONS);
  assert.equal(metrics.totalSubmissions, SEED_MUTUEL_SUBMISSIONS.length);
  assert.equal(metrics.collectedRwf, metrics.paidClearedCount * 250);

  const awaiting = filterMutuelSubmissions(
    SEED_MUTUEL_SUBMISSIONS,
    '482915',
    'Verified - Awaiting 250 RWF',
  );
  assert.equal(awaiting.length, 1);
  assert.equal(awaiting[0].citizenName, 'Aline Mukamana');
});
