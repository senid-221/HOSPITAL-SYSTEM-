import { and, desc, eq } from 'drizzle-orm';
import type {
  AiTriageSession,
  Appointment,
  AppointmentStatus,
  BedAcuity,
  BedStatus,
  CbhiHouseholdRecord,
  ClinicalNote,
  Department,
  MutuelSubmission,
  Patient,
  PatientStatus,
  PatientVitals,
  SexOption,
  ShiftStatus,
  StaffMember,
  TriageLevel,
  TriageUrgencyLevel,
  WardBed,
} from '../types/healthcare.ts';
import { db } from './index.ts';
import {
  aiTriageSessions,
  aiDoctorConversations,
  aiDoctorMessages,
  aiDoctorReports,
  appointments,
  cbhiRegistry,
  clinicalNotes,
  mutuelSubmissions,
  patients,
  staffMembers,
  users,
  wardBeds,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email: email || 'clinician@caregrid.health',
        displayName: displayName || 'Clinician',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || 'clinician@caregrid.health',
          displayName: displayName || 'Clinician',
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to verify user workspace in database.', { cause: error });
  }
}

export async function getPatientAiContextDb(userId: number, patientId: string) {
  try {
    const rows = await db
      .select({
        age: patients.age,
        sex: patients.sex,
        department: patients.department,
        status: patients.status,
        triageLevel: patients.triageLevel,
        diagnosis: patients.diagnosis,
        allergies: patients.allergies,
        heartRate: patients.heartRate,
        bloodPressure: patients.bloodPressure,
        spo2: patients.spo2,
        tempC: patients.tempC,
      })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getPatientAiContextDb failed:', error);
    throw new Error('Failed to load selected patient context.', { cause: error });
  }
}

export async function getWorkspaceForUser(userId: number, ownerUid: string) {
  try {
    const [
      patientRows,
      bedRows,
      appointmentRows,
      staffRows,
      mutuelRows,
      registryRows,
      triageRows,
    ] = await Promise.all([
      db
        .select()
        .from(patients)
        .where(eq(patients.userId, userId))
        .orderBy(desc(patients.createdAt)),
      db
        .select()
        .from(wardBeds)
        .where(eq(wardBeds.userId, userId))
        .orderBy(wardBeds.bedCode),
      db
        .select()
        .from(appointments)
        .where(eq(appointments.userId, userId))
        .orderBy(desc(appointments.createdAt)),
      db
        .select()
        .from(staffMembers)
        .where(eq(staffMembers.userId, userId))
        .orderBy(desc(staffMembers.createdAt)),
      db
        .select()
        .from(mutuelSubmissions)
        .where(eq(mutuelSubmissions.userId, userId))
        .orderBy(desc(mutuelSubmissions.createdAt)),
      db
        .select()
        .from(cbhiRegistry)
        .where(eq(cbhiRegistry.userId, userId))
        .orderBy(desc(cbhiRegistry.createdAt)),
      db
        .select()
        .from(aiTriageSessions)
        .where(eq(aiTriageSessions.userId, userId))
        .orderBy(desc(aiTriageSessions.createdAt)),
    ]);

    return {
      patients: patientRows.map(
        (r): Patient => ({
          id: r.id,
          ownerId: ownerUid,
          mrn: r.mrn,
          fullName: r.fullName,
          age: r.age,
          sex: r.sex as Patient['sex'],
          bloodType: r.bloodType as Patient['bloodType'],
          department: r.department as Patient['department'],
          status: r.status as Patient['status'],
          triageLevel: r.triageLevel as Patient['triageLevel'],
          diagnosis: r.diagnosis,
          attendingPhysician: r.attendingPhysician,
          bedCode: r.bedCode,
          vitals: {
            heartRate: r.heartRate,
            bloodPressure: r.bloodPressure,
            spo2: r.spo2,
            tempC: r.tempC,
          },
          allergies: r.allergies,
          admittedAt: r.admittedAt,
        }),
      ),
      beds: bedRows.map(
        (r): WardBed => ({
          id: r.id,
          ownerId: ownerUid,
          bedCode: r.bedCode,
          department: r.department as WardBed['department'],
          wing: r.wing,
          status: r.status as WardBed['status'],
          patientId: r.patientId,
          patientName: r.patientName,
          acuity: r.acuity as WardBed['acuity'],
        }),
      ),
      appointments: appointmentRows.map(
        (r): Appointment => ({
          id: r.id,
          ownerId: ownerUid,
          patientName: r.patientName,
          patientMrn: r.patientMrn,
          patientPhone: r.patientPhone,
          consultationMode: r.consultationMode as Appointment['consultationMode'],
          clinicianName: r.clinicianName,
          department: r.department as Appointment['department'],
          appointmentType: r.appointmentType as Appointment['appointmentType'],
          scheduledDate: r.scheduledDate,
          scheduledTime: r.scheduledTime,
          room: r.room,
          status: r.status as Appointment['status'],
          notes: r.notes,
        }),
      ),
      staff: staffRows.map(
        (r): StaffMember => ({
          id: r.id,
          ownerId: ownerUid,
          fullName: r.fullName,
          role: r.role as StaffMember['role'],
          department: r.department as StaffMember['department'],
          specialty: r.specialty,
          licenseCode: r.licenseCode,
          shiftStatus: r.shiftStatus as StaffMember['shiftStatus'],
          extension: r.extension,
        }),
      ),
      mutuelSubmissions: mutuelRows.map(
        (r): MutuelSubmission => ({
          id: r.id,
          ownerId: ownerUid,
          citizenName: r.citizenName,
          patientNationalId: r.patientNationalId,
          nationalId: r.nationalId,
          phoneNumber: r.phoneNumber,
          sector: r.sector,
          coverageYear: r.coverageYear,
          householdSize: r.householdSize,
          feeAmountRwf: r.feeAmountRwf,
          autoVerified: r.autoVerified,
          idVerificationSource: r.idVerificationSource,
          status: r.status as MutuelSubmission['status'],
          paymentCode: r.paymentCode,
          momoSmsText: r.momoSmsText,
          momoTxRef: r.momoTxRef,
          postedNotice: r.postedNotice,
          verifiedBy: r.verifiedBy,
          rejectionReason: r.rejectionReason,
          submittedAt: r.submittedAt,
          verifiedAt: r.verifiedAt,
          paidAt: r.paidAt,
        }),
      ),
      cbhiRegistry: registryRows.map(
        (r): CbhiHouseholdRecord => ({
          id: r.id,
          headNationalId: r.headNationalId,
          headFullName: r.headFullName,
          sector: r.sector,
          phoneNumber: r.phoneNumber,
          coverageYear: r.coverageYear,
          householdSize: r.householdSize,
          mutuelPaid: r.mutuelPaid,
        }),
      ),
      aiTriageSessions: triageRows.map(
        (r): AiTriageSession => ({
          id: r.id,
          ownerId: ownerUid,
          patientName: r.patientName,
          patientAge: r.patientAge,
          patientSex: r.patientSex as SexOption,
          patientPhone: r.patientPhone,
          symptomsText: r.symptomsText,
          urgencyLevel: r.urgencyLevel as TriageUrgencyLevel,
          shouldGoToHospital: r.shouldGoToHospital,
          teleconsultEligible: r.teleconsultEligible,
          recommendedDepartment: r.recommendedDepartment as Department,
          recommendedSpecialistRole: r.recommendedSpecialistRole,
          clinicalSummary: r.clinicalSummary,
          possibleConditions: JSON.parse(r.possibleConditionsJson) as string[],
          whatToDo: JSON.parse(r.whatToDoJson) as string[],
          warningSigns: JSON.parse(r.warningSignsJson) as string[],
          bookedAppointmentId: r.bookedAppointmentId,
          createdAt: r.createdAt.toISOString().slice(0, 16).replace('T', ' '),
        }),
      ),
    };
  } catch (error) {
    console.error('Database workspace query failed:', error);
    throw new Error('Failed to load clinical workspace.', { cause: error });
  }
}

export async function insertPatient(userId: number, patient: Patient) {
  try {
    await db.insert(patients).values({
      id: patient.id,
      userId,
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
      heartRate: Math.round(patient.vitals.heartRate),
      bloodPressure: patient.vitals.bloodPressure,
      spo2: Math.round(patient.vitals.spo2),
      tempC: patient.vitals.tempC,
      allergies: patient.allergies,
      admittedAt: patient.admittedAt,
    });
  } catch (error) {
    console.error('Database insertPatient failed:', error);
    throw new Error('Failed to admit patient.', { cause: error });
  }
}

export async function updatePatientVitalsDb(
  userId: number,
  patientId: string,
  vitals: PatientVitals,
  triageLevel: TriageLevel,
) {
  try {
    await db
      .update(patients)
      .set({
        heartRate: Math.round(vitals.heartRate),
        bloodPressure: vitals.bloodPressure,
        spo2: Math.round(vitals.spo2),
        tempC: vitals.tempC,
        triageLevel,
        updatedAt: new Date(),
      })
      .where(and(eq(patients.id, patientId), eq(patients.userId, userId)));
  } catch (error) {
    console.error('Database updatePatientVitalsDb failed:', error);
    throw new Error('Failed to update patient vitals.', { cause: error });
  }
}

export async function updatePatientStatusAndBedDb(
  userId: number,
  patientId: string,
  status: PatientStatus,
  bedCode: string,
) {
  try {
    await db
      .update(patients)
      .set({
        status,
        bedCode,
        updatedAt: new Date(),
      })
      .where(and(eq(patients.id, patientId), eq(patients.userId, userId)));
  } catch (error) {
    console.error('Database updatePatientStatusAndBedDb failed:', error);
    throw new Error('Failed to update patient status.', { cause: error });
  }
}

export async function insertWardBed(userId: number, bed: WardBed) {
  try {
    await db.insert(wardBeds).values({
      id: bed.id,
      userId,
      bedCode: bed.bedCode,
      department: bed.department,
      wing: bed.wing,
      status: bed.status,
      patientId: bed.patientId,
      patientName: bed.patientName,
      acuity: bed.acuity,
    });
  } catch (error) {
    console.error('Database insertWardBed failed:', error);
    throw new Error('Failed to add ward bed.', { cause: error });
  }
}

export async function updateBedDb(
  userId: number,
  bedId: string,
  status: BedStatus,
  patientId: string,
  patientName: string,
  acuity: BedAcuity,
) {
  try {
    await db
      .update(wardBeds)
      .set({
        status,
        patientId,
        patientName,
        acuity,
        updatedAt: new Date(),
      })
      .where(and(eq(wardBeds.id, bedId), eq(wardBeds.userId, userId)));
  } catch (error) {
    console.error('Database updateBedDb failed:', error);
    throw new Error('Failed to update ward bed.', { cause: error });
  }
}

export async function getPatientNotesDb(
  userId: number,
  patientId: string,
  ownerUid: string,
): Promise<ClinicalNote[]> {
  try {
    const rows = await db
      .select()
      .from(clinicalNotes)
      .where(and(eq(clinicalNotes.userId, userId), eq(clinicalNotes.patientId, patientId)))
      .orderBy(desc(clinicalNotes.createdAt));

    return rows.map((r) => ({
      id: r.id,
      ownerId: ownerUid,
      patientId: r.patientId,
      authorName: r.authorName,
      noteType: r.noteType as ClinicalNote['noteType'],
      content: r.content,
      recordedAt: r.recordedAt,
    }));
  } catch (error) {
    console.error('Database getPatientNotesDb failed:', error);
    throw new Error('Failed to fetch clinical notes.', { cause: error });
  }
}

export async function insertNoteDb(userId: number, note: ClinicalNote) {
  try {
    const existingPatient = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.id, note.patientId), eq(patients.userId, userId)));
    if (existingPatient.length === 0) {
      throw new Error('Patient record not found.');
    }

    await db.insert(clinicalNotes).values({
      id: note.id,
      userId,
      patientId: note.patientId,
      authorName: note.authorName,
      noteType: note.noteType,
      content: note.content,
      recordedAt: note.recordedAt,
    });
  } catch (error) {
    console.error('Database insertNoteDb failed:', error);
    throw new Error('Failed to save clinical note.', { cause: error });
  }
}

export async function insertAppointmentDb(userId: number, apt: Appointment) {
  try {
    await db.insert(appointments).values({
      id: apt.id,
      userId,
      patientName: apt.patientName,
      patientMrn: apt.patientMrn,
      patientPhone: apt.patientPhone ?? '',
      consultationMode: apt.consultationMode ?? 'In-Person',
      clinicianName: apt.clinicianName,
      department: apt.department,
      appointmentType: apt.appointmentType,
      scheduledDate: apt.scheduledDate,
      scheduledTime: apt.scheduledTime,
      room: apt.room,
      status: apt.status,
      notes: apt.notes,
    });
  } catch (error) {
    console.error('Database insertAppointmentDb failed:', error);
    throw new Error('Failed to schedule appointment.', { cause: error });
  }
}

export async function updateAppointmentStatusDb(
  userId: number,
  appointmentId: string,
  status: AppointmentStatus,
) {
  try {
    await db
      .update(appointments)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.userId, userId)));
  } catch (error) {
    console.error('Database updateAppointmentStatusDb failed:', error);
    throw new Error('Failed to update appointment status.', { cause: error });
  }
}

export async function insertStaffDb(userId: number, member: StaffMember) {
  try {
    await db.insert(staffMembers).values({
      id: member.id,
      userId,
      fullName: member.fullName,
      role: member.role,
      department: member.department,
      specialty: member.specialty,
      licenseCode: member.licenseCode,
      shiftStatus: member.shiftStatus,
      extension: member.extension,
    });
  } catch (error) {
    console.error('Database insertStaffDb failed:', error);
    throw new Error('Failed to add staff clinician.', { cause: error });
  }
}

export async function updateStaffShiftDb(
  userId: number,
  staffId: string,
  shiftStatus: ShiftStatus,
) {
  try {
    await db
      .update(staffMembers)
      .set({ shiftStatus, updatedAt: new Date() })
      .where(and(eq(staffMembers.id, staffId), eq(staffMembers.userId, userId)));
  } catch (error) {
    console.error('Database updateStaffShiftDb failed:', error);
    throw new Error('Failed to update clinician shift status.', { cause: error });
  }
}

export async function findCbhiHouseholdByHeadNid(userId: number, headNationalId: string) {
  try {
    const rows = await db
      .select()
      .from(cbhiRegistry)
      .where(
        and(
          eq(cbhiRegistry.userId, userId),
          eq(cbhiRegistry.headNationalId, headNationalId),
        ),
      );
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database findCbhiHouseholdByHeadNid failed:', error);
    throw new Error('Failed to query CBHI registry.', { cause: error });
  }
}

export async function upsertCbhiHouseholdDb(
  userId: number,
  input: Omit<CbhiHouseholdRecord, 'id'>,
): Promise<CbhiHouseholdRecord> {
  try {
    const existing = await findCbhiHouseholdByHeadNid(userId, input.headNationalId);
    if (existing) {
      const updated = await db
        .update(cbhiRegistry)
        .set({
          headFullName: input.headFullName,
          sector: input.sector,
          phoneNumber: input.phoneNumber,
          coverageYear: input.coverageYear,
          householdSize: input.householdSize,
          mutuelPaid: input.mutuelPaid,
          updatedAt: new Date(),
        })
        .where(and(eq(cbhiRegistry.id, existing.id), eq(cbhiRegistry.userId, userId)))
        .returning();
      const row = updated[0];
      return {
        id: row.id,
        headNationalId: row.headNationalId,
        headFullName: row.headFullName,
        sector: row.sector,
        phoneNumber: row.phoneNumber,
        coverageYear: row.coverageYear,
        householdSize: row.householdSize,
        mutuelPaid: row.mutuelPaid,
      };
    }

    const inserted = await db
      .insert(cbhiRegistry)
      .values({
        userId,
        headNationalId: input.headNationalId,
        headFullName: input.headFullName,
        sector: input.sector,
        phoneNumber: input.phoneNumber,
        coverageYear: input.coverageYear,
        householdSize: input.householdSize,
        mutuelPaid: input.mutuelPaid,
      })
      .returning();
    const row = inserted[0];
    return {
      id: row.id,
      headNationalId: row.headNationalId,
      headFullName: row.headFullName,
      sector: row.sector,
      phoneNumber: row.phoneNumber,
      coverageYear: row.coverageYear,
      householdSize: row.householdSize,
      mutuelPaid: row.mutuelPaid,
    };
  } catch (error) {
    console.error('Database upsertCbhiHouseholdDb failed:', error);
    throw new Error('Failed to save CBHI household record.', { cause: error });
  }
}

export async function insertMutuelSubmissionDb(userId: number, submission: MutuelSubmission) {
  try {
    await db.insert(mutuelSubmissions).values({
      id: submission.id,
      userId,
      citizenName: submission.citizenName,
      patientNationalId: submission.patientNationalId,
      nationalId: submission.nationalId,
      phoneNumber: submission.phoneNumber,
      sector: submission.sector,
      coverageYear: submission.coverageYear,
      householdSize: submission.householdSize,
      feeAmountRwf: submission.feeAmountRwf,
      autoVerified: submission.autoVerified,
      idVerificationSource: submission.idVerificationSource,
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
    });
  } catch (error) {
    console.error('Database insertMutuelSubmissionDb failed:', error);
    throw new Error('Failed to create Mutuelle verification submission.', { cause: error });
  }
}

export async function getMutuelSubmissionByIdDb(userId: number, submissionId: string) {
  try {
    const rows = await db
      .select()
      .from(mutuelSubmissions)
      .where(and(eq(mutuelSubmissions.id, submissionId), eq(mutuelSubmissions.userId, userId)));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getMutuelSubmissionByIdDb failed:', error);
    throw new Error('Failed to look up Mutuelle submission.', { cause: error });
  }
}

export async function verifyMutuelSubmissionDb(
  userId: number,
  submissionId: string,
  paymentCode: string,
  momoSmsText: string,
  verifiedBy: string,
  verifiedAt: string,
) {
  try {
    await db
      .update(mutuelSubmissions)
      .set({
        status: 'Verified - Awaiting 250 RWF',
        paymentCode,
        momoSmsText,
        postedNotice: true,
        verifiedBy,
        verifiedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(mutuelSubmissions.id, submissionId), eq(mutuelSubmissions.userId, userId)));
  } catch (error) {
    console.error('Database verifyMutuelSubmissionDb failed:', error);
    throw new Error('Failed to verify Mutuelle submission.', { cause: error });
  }
}

export async function rejectMutuelSubmissionDb(
  userId: number,
  submissionId: string,
  rejectionReason: string,
  verifiedBy: string,
  verifiedAt: string,
) {
  try {
    await db
      .update(mutuelSubmissions)
      .set({
        status: 'Rejected',
        rejectionReason,
        verifiedBy,
        verifiedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(mutuelSubmissions.id, submissionId), eq(mutuelSubmissions.userId, userId)));
  } catch (error) {
    console.error('Database rejectMutuelSubmissionDb failed:', error);
    throw new Error('Failed to reject Mutuelle submission.', { cause: error });
  }
}

export async function completeMutuelPaymentDb(
  userId: number,
  submissionId: string,
  momoTxRef: string,
  paidAt: string,
) {
  try {
    await db
      .update(mutuelSubmissions)
      .set({
        status: 'Paid & Cleared',
        momoTxRef,
        paidAt,
        updatedAt: new Date(),
      })
      .where(and(eq(mutuelSubmissions.id, submissionId), eq(mutuelSubmissions.userId, userId)));
  } catch (error) {
    console.error('Database completeMutuelPaymentDb failed:', error);
    throw new Error('Failed to complete 250 RWF Mobile Money clearance.', { cause: error });
  }
}

export async function insertAiTriageSessionDb(userId: number, session: AiTriageSession) {
  try {
    await db.insert(aiTriageSessions).values({
      id: session.id,
      userId,
      patientName: session.patientName,
      patientAge: Math.round(session.patientAge),
      patientSex: session.patientSex,
      patientPhone: session.patientPhone,
      symptomsText: session.symptomsText,
      urgencyLevel: session.urgencyLevel,
      shouldGoToHospital: session.shouldGoToHospital,
      teleconsultEligible: session.teleconsultEligible,
      recommendedDepartment: session.recommendedDepartment,
      recommendedSpecialistRole: session.recommendedSpecialistRole,
      clinicalSummary: session.clinicalSummary,
      possibleConditionsJson: JSON.stringify(session.possibleConditions),
      whatToDoJson: JSON.stringify(session.whatToDo),
      warningSignsJson: JSON.stringify(session.warningSigns),
      bookedAppointmentId: session.bookedAppointmentId,
    });
  } catch (error) {
    console.error('Database insertAiTriageSessionDb failed:', error);
    throw new Error('Failed to save AI symptom triage session.', { cause: error });
  }
}

export async function linkTriageSessionAppointmentDb(
  userId: number,
  triageSessionId: string,
  appointmentId: string,
) {
  try {
    await db
      .update(aiTriageSessions)
      .set({ bookedAppointmentId: appointmentId })
      .where(and(eq(aiTriageSessions.id, triageSessionId), eq(aiTriageSessions.userId, userId)));
  } catch (error) {
    console.error('Database linkTriageSessionAppointmentDb failed:', error);
    throw new Error('Failed to link phone consultation booking.', { cause: error });
  }
}


export async function createAiDoctorConversationDb(userId: number, id: string, patientId: string | null, title: string) {
  const rows = await db.insert(aiDoctorConversations).values({ id, userId, patientId, title }).returning();
  return rows[0];
}

export async function listAiDoctorConversationsDb(userId: number) {
  return db.select().from(aiDoctorConversations).where(eq(aiDoctorConversations.userId, userId)).orderBy(desc(aiDoctorConversations.updatedAt)).limit(50);
}

export async function getAiDoctorConversationDb(userId: number, conversationId: string) {
  const rows = await db.select().from(aiDoctorConversations).where(and(eq(aiDoctorConversations.userId, userId), eq(aiDoctorConversations.id, conversationId))).limit(1);
  if (!rows[0]) return null;
  const messages = await db.select().from(aiDoctorMessages).where(eq(aiDoctorMessages.conversationId, conversationId)).orderBy(aiDoctorMessages.createdAt);
  return { ...rows[0], messages };
}

export async function appendAiDoctorMessagesDb(conversationId: string, messages: Array<{ id: string; role: string; content: string }>) {
  if (messages.length) await db.insert(aiDoctorMessages).values(messages.map((message) => ({ ...message, conversationId })));
  await db.update(aiDoctorConversations).set({ updatedAt: new Date() }).where(eq(aiDoctorConversations.id, conversationId));
}

export async function saveAiDoctorReportDb(userId: number, report: { id: string; patientId: string | null; reportType: string; title: string; content: string }) {
  const rows = await db.insert(aiDoctorReports).values({ ...report, userId }).returning();
  return rows[0];
}

export async function listAiDoctorReportsDb(userId: number) {
  return db.select().from(aiDoctorReports).where(eq(aiDoctorReports.userId, userId)).orderBy(desc(aiDoctorReports.createdAt)).limit(50);
}
