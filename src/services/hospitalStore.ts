import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SEED_APPOINTMENTS,
  SEED_BEDS,
  SEED_MUTUEL_SUBMISSIONS,
  SEED_NOTES,
  SEED_PATIENTS,
  SEED_STAFF,
} from '../data/seedData';
import type {
  Appointment,
  AppointmentStatus,
  BedAcuity,
  BedStatus,
  ClinicalNote,
  MutuelSubmission,
  Patient,
  PatientStatus,
  PatientVitals,
  ShiftStatus,
  StaffMember,
  TriageLevel,
  WardBed,
} from '../types/healthcare';

export interface WorkspaceSnapshot {
  patients: Patient[];
  beds: WardBed[];
  appointments: Appointment[];
  staff: StaffMember[];
  notesByPatient: Record<string, ClinicalNote[]>;
  mutuelSubmissions: MutuelSubmission[];
}

const LOCAL_STORAGE_KEY = 'caregrid_hospital_workspace_v1';

export function loadLocalWorkspace(): WorkspaceSnapshot {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (
        Array.isArray(parsed.patients) &&
        Array.isArray(parsed.beds) &&
        Array.isArray(parsed.appointments) &&
        Array.isArray(parsed.staff)
      ) {
        return {
          patients: parsed.patients,
          beds: parsed.beds,
          appointments: parsed.appointments,
          staff: parsed.staff,
          notesByPatient: parsed.notesByPatient ?? {},
          mutuelSubmissions: Array.isArray(parsed.mutuelSubmissions)
            ? parsed.mutuelSubmissions
            : SEED_MUTUEL_SUBMISSIONS,
        };
      }
    }
  } catch {
    // Fallback to deterministic clinical seed data
  }
  const initial: WorkspaceSnapshot = {
    patients: SEED_PATIENTS,
    beds: SEED_BEDS,
    appointments: SEED_APPOINTMENTS,
    staff: SEED_STAFF,
    notesByPatient: SEED_NOTES,
    mutuelSubmissions: SEED_MUTUEL_SUBMISSIONS,
  };
  saveLocalWorkspace(initial);
  return initial;
}

export function saveLocalWorkspace(snapshot: WorkspaceSnapshot): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors in sandboxed contexts
  }
}

export async function ensureCloudWorkspaceSeeded(
  uid: string,
  displayName: string,
  email: string,
): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists() && snap.data()?.seeded === true) {
    return;
  }

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        ownerId: uid,
        displayName: displayName.slice(0, 100) || 'Clinician',
        email: email.slice(0, 160),
        seeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  // Seed patients, beds, appointments, and staff in deterministic batches (without client-only `id` field)
  try {
    const coreBatch = writeBatch(db);
    for (const p of SEED_PATIENTS) {
      const { id, ...patientFields } = p;
      const ref = doc(db, 'users', uid, 'patients', id);
      coreBatch.set(ref, {
        ...patientFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const b of SEED_BEDS.slice(0, 10)) {
      const { id, ...bedFields } = b;
      const ref = doc(db, 'users', uid, 'beds', id);
      coreBatch.set(ref, {
        ...bedFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const a of SEED_APPOINTMENTS) {
      const { id, ...aptFields } = a;
      const ref = doc(db, 'users', uid, 'appointments', id);
      coreBatch.set(ref, {
        ...aptFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const s of SEED_STAFF) {
      const { id, ...staffFields } = s;
      const ref = doc(db, 'users', uid, 'staff', id);
      coreBatch.set(ref, {
        ...staffFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await coreBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath}/seed-core`);
  }

  // Seed remaining beds + clinical notes after parent patient docs exist (Master Gate)
  try {
    const noteBatch = writeBatch(db);
    for (const b of SEED_BEDS.slice(10)) {
      const { id, ...bedFields } = b;
      const ref = doc(db, 'users', uid, 'beds', id);
      noteBatch.set(ref, {
        ...bedFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const [patientId, notes] of Object.entries(SEED_NOTES)) {
      for (const n of notes) {
        const { id, ...noteFields } = n;
        const ref = doc(db, 'users', uid, 'patients', patientId, 'notes', id);
        noteBatch.set(ref, {
          ...noteFields,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const m of SEED_MUTUEL_SUBMISSIONS) {
      const { id, ...mutuelFields } = m;
      const ref = doc(db, 'users', uid, 'mutuel', id);
      noteBatch.set(ref, {
        ...mutuelFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    noteBatch.update(userRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await noteBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath}/seed-notes`);
  }
}

export async function fetchCloudWorkspace(uid: string): Promise<WorkspaceSnapshot> {
  const basePath = `users/${uid}`;
  try {
    const [patSnap, bedSnap, aptSnap, staffSnap, mutuelSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'patients'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'beds'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'appointments'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'staff'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'mutuel'), where('ownerId', '==', uid), limit(100))),
    ]);

    const patients: Patient[] = patSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        mrn: String(data.mrn ?? ''),
        fullName: String(data.fullName ?? ''),
        age: Number(data.age ?? 0),
        sex: data.sex,
        bloodType: data.bloodType,
        department: data.department,
        status: data.status,
        triageLevel: data.triageLevel,
        diagnosis: String(data.diagnosis ?? ''),
        attendingPhysician: String(data.attendingPhysician ?? ''),
        bedCode: String(data.bedCode ?? ''),
        vitals: data.vitals as PatientVitals,
        allergies: String(data.allergies ?? ''),
        admittedAt: String(data.admittedAt ?? ''),
      };
    });

    const beds: WardBed[] = bedSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        bedCode: String(data.bedCode ?? ''),
        department: data.department,
        wing: String(data.wing ?? ''),
        status: data.status,
        patientId: String(data.patientId ?? ''),
        patientName: String(data.patientName ?? ''),
        acuity: data.acuity,
      };
    });

    const appointments: Appointment[] = aptSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        patientName: String(data.patientName ?? ''),
        patientMrn: String(data.patientMrn ?? ''),
        clinicianName: String(data.clinicianName ?? ''),
        department: data.department,
        appointmentType: data.appointmentType,
        scheduledDate: String(data.scheduledDate ?? ''),
        scheduledTime: String(data.scheduledTime ?? ''),
        room: String(data.room ?? ''),
        status: data.status,
        notes: String(data.notes ?? ''),
      };
    });

    const staff: StaffMember[] = staffSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        fullName: String(data.fullName ?? ''),
        role: data.role,
        department: data.department,
        specialty: String(data.specialty ?? ''),
        licenseCode: String(data.licenseCode ?? ''),
        shiftStatus: data.shiftStatus,
        extension: String(data.extension ?? ''),
      };
    });

    const mutuelSubmissions: MutuelSubmission[] = mutuelSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        citizenName: String(data.citizenName ?? ''),
        patientNationalId: String(data.patientNationalId ?? ''),
        nationalId: String(data.nationalId ?? ''),
        phoneNumber: String(data.phoneNumber ?? ''),
        sector: String(data.sector ?? ''),
        coverageYear: String(data.coverageYear ?? ''),
        householdSize: Number(data.householdSize ?? 1),
        feeAmountRwf: Number(data.feeAmountRwf ?? 250),
        autoVerified: Boolean(data.autoVerified),
        status: data.status,
        paymentCode: String(data.paymentCode ?? ''),
        momoSmsText: String(data.momoSmsText ?? ''),
        momoTxRef: String(data.momoTxRef ?? ''),
        postedNotice: Boolean(data.postedNotice),
        verifiedBy: String(data.verifiedBy ?? ''),
        rejectionReason: String(data.rejectionReason ?? ''),
        submittedAt: String(data.submittedAt ?? ''),
        verifiedAt: String(data.verifiedAt ?? ''),
        paidAt: String(data.paidAt ?? ''),
      };
    });

    return {
      patients,
      beds,
      appointments,
      staff,
      notesByPatient: {},
      mutuelSubmissions,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

export async function fetchPatientNotesCloud(
  uid: string,
  patientId: string,
): Promise<ClinicalNote[]> {
  const path = `users/${uid}/patients/${patientId}/notes`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'patients', patientId, 'notes'), where('ownerId', '==', uid), limit(50)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        patientId: String(data.patientId ?? patientId),
        authorName: String(data.authorName ?? ''),
        noteType: data.noteType,
        content: String(data.content ?? ''),
        recordedAt: String(data.recordedAt ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPatientCloud(uid: string, patient: Patient): Promise<void> {
  const path = `users/${uid}/patients/${patient.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'patients', patient.id), {
      ownerId: uid,
      mrn: patient.mrn,
      fullName: patient.fullName,
      age: Math.round(patient.age),
      sex: patient.sex,
      bloodType: patient.bloodType,
      department: patient.department,
      status: patient.status,
      triageLevel: patient.triageLevel,
      diagnosis: patient.diagnosis,
      attendingPhysician: patient.attendingPhysician,
      bedCode: patient.bedCode,
      vitals: patient.vitals,
      allergies: patient.allergies,
      admittedAt: patient.admittedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePatientVitalsCloud(
  uid: string,
  patientId: string,
  vitals: PatientVitals,
  triageLevel: TriageLevel,
): Promise<void> {
  const path = `users/${uid}/patients/${patientId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'patients', patientId), {
      vitals,
      triageLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePatientStatusAndBedCloud(
  uid: string,
  patientId: string,
  status: PatientStatus,
  bedCode: string,
): Promise<void> {
  const path = `users/${uid}/patients/${patientId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'patients', patientId), {
      status,
      bedCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBedCloud(
  uid: string,
  bedId: string,
  status: BedStatus,
  patientId: string,
  patientName: string,
  acuity: BedAcuity,
): Promise<void> {
  const path = `users/${uid}/beds/${bedId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'beds', bedId), {
      status,
      patientId,
      patientName,
      acuity,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNoteCloud(uid: string, note: ClinicalNote): Promise<void> {
  const path = `users/${uid}/patients/${note.patientId}/notes/${note.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'patients', note.patientId, 'notes', note.id), {
      ownerId: uid,
      patientId: note.patientId,
      authorName: note.authorName,
      noteType: note.noteType,
      content: note.content,
      recordedAt: note.recordedAt,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createAppointmentCloud(
  uid: string,
  appointment: Appointment,
): Promise<void> {
  const path = `users/${uid}/appointments/${appointment.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'appointments', appointment.id), {
      ownerId: uid,
      patientName: appointment.patientName,
      patientMrn: appointment.patientMrn,
      clinicianName: appointment.clinicianName,
      department: appointment.department,
      appointmentType: appointment.appointmentType,
      scheduledDate: appointment.scheduledDate,
      scheduledTime: appointment.scheduledTime,
      room: appointment.room,
      status: appointment.status,
      notes: appointment.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppointmentStatusCloud(
  uid: string,
  appointmentId: string,
  status: AppointmentStatus,
): Promise<void> {
  const path = `users/${uid}/appointments/${appointmentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'appointments', appointmentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStaffCloud(uid: string, staff: StaffMember): Promise<void> {
  const path = `users/${uid}/staff/${staff.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'staff', staff.id), {
      ownerId: uid,
      fullName: staff.fullName,
      role: staff.role,
      department: staff.department,
      specialty: staff.specialty,
      licenseCode: staff.licenseCode,
      shiftStatus: staff.shiftStatus,
      extension: staff.extension,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffShiftCloud(
  uid: string,
  staffId: string,
  shiftStatus: ShiftStatus,
): Promise<void> {
  const path = `users/${uid}/staff/${staffId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'staff', staffId), {
      shiftStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createMutuelSubmissionCloud(
  uid: string,
  submission: MutuelSubmission,
): Promise<void> {
  const path = `users/${uid}/mutuel/${submission.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'mutuel', submission.id), {
      ownerId: uid,
      citizenName: submission.citizenName,
      patientNationalId: submission.patientNationalId,
      nationalId: submission.nationalId,
      phoneNumber: submission.phoneNumber,
      sector: submission.sector,
      coverageYear: submission.coverageYear,
      householdSize: Math.round(submission.householdSize),
      feeAmountRwf: Math.round(submission.feeAmountRwf),
      autoVerified: submission.autoVerified,
      status: submission.status,
      paymentCode: submission.paymentCode,
      momoSmsText: submission.momoSmsText,
      momoTxRef: submission.momoTxRef,
      postedNotice: submission.postedNotice,
      verifiedBy: submission.verifiedBy,
      rejectionReason: submission.rejectionReason,
      submittedAt: submission.submittedAt,
      verifiedAt: submission.verifiedAt,
      paidAt: submission.paidAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function verifyMutuelSubmissionCloud(
  uid: string,
  submissionId: string,
  paymentCode: string,
  momoSmsText: string,
  verifiedBy: string,
  verifiedAt: string,
): Promise<void> {
  const path = `users/${uid}/mutuel/${submissionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mutuel', submissionId), {
      status: 'Verified - Awaiting 250 RWF',
      paymentCode,
      momoSmsText,
      postedNotice: true,
      verifiedBy,
      verifiedAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectMutuelSubmissionCloud(
  uid: string,
  submissionId: string,
  rejectionReason: string,
  verifiedBy: string,
  verifiedAt: string,
): Promise<void> {
  const path = `users/${uid}/mutuel/${submissionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mutuel', submissionId), {
      status: 'Rejected',
      rejectionReason,
      verifiedBy,
      verifiedAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeMutuelPaymentCloud(
  uid: string,
  submissionId: string,
  momoTxRef: string,
  paidAt: string,
): Promise<void> {
  const path = `users/${uid}/mutuel/${submissionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mutuel', submissionId), {
      status: 'Paid & Cleared',
      momoTxRef,
      paidAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
