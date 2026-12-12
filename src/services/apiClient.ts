import { authFetch } from '../lib/auth';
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
  NationalIdVerificationResult,
  NoteType,
  Patient,
  PatientStatus,
  PatientVitals,
  SexOption,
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
  cbhiRegistry: CbhiHouseholdRecord[];
  aiTriageSessions: AiTriageSession[];
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errObj = (data && typeof data === 'object' ? data : {}) as {
      error?: string;
      details?: Record<string, string>;
    };
    const firstDetail = errObj.details ? Object.values(errObj.details)[0] : '';
    const message =
      firstDetail || errObj.error || `Request failed with status ${response.status}.`;
    throw new Error(message);
  }

  return data as T;
}

export async function fetchWorkspace(): Promise<WorkspaceSnapshot> {
  const response = await authFetch('/api/workspace');
  const data = await parseApiResponse<Omit<WorkspaceSnapshot, 'notesByPatient'>>(response);
  return {
    ...data,
    notesByPatient: {},
  };
}

export async function createPatientApi(
  patient: Omit<Patient, 'id' | 'ownerId'>,
  assignedBedId?: string,
): Promise<Patient> {
  const response = await authFetch('/api/patients', {
    method: 'POST',
    body: JSON.stringify({ patient, assignedBedId: assignedBedId || undefined }),
  });
  const data = await parseApiResponse<{ patient: Patient }>(response);
  return data.patient;
}

export async function updatePatientVitalsApi(
  patientId: string,
  vitals: PatientVitals,
  triageLevel: TriageLevel,
  bedId?: string,
): Promise<void> {
  const response = await authFetch(`/api/patients/${encodeURIComponent(patientId)}/vitals`, {
    method: 'PATCH',
    body: JSON.stringify({ vitals, triageLevel, bedId }),
  });
  await parseApiResponse<{ ok: boolean }>(response);
}

export async function dischargePatientApi(
  patientId: string,
  bedId?: string,
): Promise<void> {
  const response = await authFetch(`/api/patients/${encodeURIComponent(patientId)}/discharge`, {
    method: 'PATCH',
    body: JSON.stringify({ bedId }),
  });
  await parseApiResponse<{ ok: boolean }>(response);
}

export async function fetchPatientNotesApi(patientId: string): Promise<ClinicalNote[]> {
  const response = await authFetch(`/api/patients/${encodeURIComponent(patientId)}/notes`);
  const data = await parseApiResponse<{ notes: ClinicalNote[] }>(response);
  return data.notes;
}

export async function createPatientNoteApi(
  patientId: string,
  authorName: string,
  noteType: NoteType,
  content: string,
): Promise<ClinicalNote> {
  const response = await authFetch(`/api/patients/${encodeURIComponent(patientId)}/notes`, {
    method: 'POST',
    body: JSON.stringify({ authorName, noteType, content }),
  });
  const data = await parseApiResponse<{ note: ClinicalNote }>(response);
  return data.note;
}

export async function createWardBedApi(
  bedCode: string,
  department: Department,
  wing: string,
): Promise<WardBed> {
  const response = await authFetch('/api/beds', {
    method: 'POST',
    body: JSON.stringify({ bedCode, department, wing }),
  });
  const data = await parseApiResponse<{ bed: WardBed }>(response);
  return data.bed;
}

export async function updateWardBedApi(
  bedId: string,
  payload: {
    status: BedStatus;
    patientId?: string;
    patientName?: string;
    acuity?: BedAcuity;
    patientStatus?: PatientStatus;
    bedCode?: string;
    previousBedId?: string;
    releasedPatientId?: string;
    releasedPatientStatus?: PatientStatus;
  },
): Promise<void> {
  const response = await authFetch(`/api/beds/${encodeURIComponent(bedId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  await parseApiResponse<{ ok: boolean }>(response);
}

export async function createAppointmentApi(
  input: Omit<Appointment, 'id' | 'ownerId'> & { triageSessionId?: string },
): Promise<Appointment> {
  const response = await authFetch('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const data = await parseApiResponse<{ appointment: Appointment }>(response);
  return data.appointment;
}

export async function sendAIDoctorMessageApi(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  patientId?: string,
  conversationId?: string,
): Promise<{ reply: string; conversationId: string }> {
  const response = await authFetch('/api/ai/doctor-chat', {
    method: 'POST',
    body: JSON.stringify({ messages, ...(patientId ? { patientId } : {}), ...(conversationId ? { conversationId } : {}) }),
  });
  return parseApiResponse<{ reply: string; conversationId: string }>(response);
}

export async function analyzeSymptomsAiApi(input: {
  patientName: string;
  patientAge: number;
  patientSex: SexOption;
  patientPhone?: string;
  symptomsText: string;
}): Promise<AiTriageSession> {
  const response = await authFetch('/api/ai/symptom-triage', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const data = await parseApiResponse<{ session: AiTriageSession }>(response);
  return data.session;
}

export async function updateAppointmentStatusApi(
  appointmentId: string,
  status: AppointmentStatus,
): Promise<void> {
  const response = await authFetch(
    `/api/appointments/${encodeURIComponent(appointmentId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
  await parseApiResponse<{ ok: boolean }>(response);
}

export async function createStaffApi(
  input: Omit<StaffMember, 'id' | 'ownerId'>,
): Promise<StaffMember> {
  const response = await authFetch('/api/staff', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const data = await parseApiResponse<{ staffMember: StaffMember }>(response);
  return data.staffMember;
}

export async function updateStaffShiftApi(
  staffId: string,
  shiftStatus: ShiftStatus,
): Promise<void> {
  const response = await authFetch(`/api/staff/${encodeURIComponent(staffId)}/shift`, {
    method: 'PATCH',
    body: JSON.stringify({ shiftStatus }),
  });
  await parseApiResponse<{ ok: boolean }>(response);
}

export async function verifyNationalIdApi(
  nationalId: string,
): Promise<NationalIdVerificationResult> {
  const response = await authFetch('/api/id-verification/verify', {
    method: 'POST',
    body: JSON.stringify({ nationalId }),
  });
  return parseApiResponse<NationalIdVerificationResult>(response);
}

export async function enrollCbhiHouseholdApi(input: {
  headNationalId: string;
  headFullName: string;
  sector: string;
  phoneNumber: string;
  coverageYear: string;
  householdSize: number;
  mutuelPaid: boolean;
}): Promise<CbhiHouseholdRecord> {
  const response = await authFetch('/api/mutuel/registry', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const data = await parseApiResponse<{ record: CbhiHouseholdRecord }>(response);
  return data.record;
}

export async function submitMutuelApi(input: {
  citizenName: string;
  patientNationalId: string;
  nationalId: string;
  phoneNumber: string;
  sector: string;
  coverageYear: string;
  householdSize: number;
}): Promise<{
  submission: MutuelSubmission;
  verification: NationalIdVerificationResult;
}> {
  const response = await authFetch('/api/mutuel/submissions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return parseApiResponse<{
    submission: MutuelSubmission;
    verification: NationalIdVerificationResult;
  }>(response);
}

export async function verifyMutuelApi(submissionId: string): Promise<{
  paymentCode: string;
  momoSmsText: string;
  verifiedBy: string;
  verifiedAt: string;
  status: 'Verified - Awaiting 250 RWF';
}> {
  const response = await authFetch(
    `/api/mutuel/submissions/${encodeURIComponent(submissionId)}/verify`,
    {
      method: 'POST',
    },
  );
  return parseApiResponse(response);
}

export async function rejectMutuelApi(
  submissionId: string,
  reason: string,
): Promise<{
  status: 'Rejected';
  rejectionReason: string;
  verifiedBy: string;
  verifiedAt: string;
}> {
  const response = await authFetch(
    `/api/mutuel/submissions/${encodeURIComponent(submissionId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
  return parseApiResponse(response);
}

export async function payMutuelFeeApi(
  submissionId: string,
  paymentCode?: string,
  officerOverride?: boolean,
): Promise<{
  status: 'Paid & Cleared';
  momoTxRef: string;
  paidAt: string;
}> {
  const response = await authFetch(
    `/api/mutuel/submissions/${encodeURIComponent(submissionId)}/pay`,
    {
      method: 'POST',
      body: JSON.stringify({ paymentCode, officerOverride }),
    },
  );
  return parseApiResponse(response);
}


export interface AIDoctorConversationSummary { id: string; title: string; createdAt: string; updatedAt: string }
export interface AIDoctorReport { id: string; patientId: string | null; reportType: string; title: string; content: string; createdAt: string }
export async function fetchAIDoctorConversationsApi(): Promise<AIDoctorConversationSummary[]> {
  const response = await authFetch('/api/ai/doctor-conversations');
  return (await parseApiResponse<{ conversations: AIDoctorConversationSummary[] }>(response)).conversations;
}
export async function fetchAIDoctorConversationApi(id: string) {
  const response = await authFetch(`/api/ai/doctor-conversations/${encodeURIComponent(id)}`);
  return (await parseApiResponse<{ conversation: AIDoctorConversationSummary & { messages: Array<{ role: string; content: string }> } }>(response)).conversation;
}
export async function fetchAIDoctorReportsApi(): Promise<AIDoctorReport[]> {
  const response = await authFetch('/api/ai/doctor-reports');
  return (await parseApiResponse<{ reports: AIDoctorReport[] }>(response)).reports;
}
export async function saveAIDoctorReportApi(input: { patientId?: string; reportType: string; title: string; content: string }): Promise<AIDoctorReport> {
  const response = await authFetch('/api/ai/doctor-reports', { method: 'POST', body: JSON.stringify(input) });
  return (await parseApiResponse<{ report: AIDoctorReport }>(response)).report;
}
export async function analyzeAIDoctorXrayApi(input: { imageBase64: string; mimeType: string; patientId?: string }): Promise<{ analysis: string; report: AIDoctorReport }> {
  const response = await authFetch('/api/ai/doctor-xray', { method: 'POST', body: JSON.stringify(input) });
  return parseApiResponse(response);
}
export async function recommendAIDoctorStaffApi(patientId: string): Promise<{ recommendations: string; staff: StaffMember[] }> {
  const response = await authFetch('/api/ai/doctor-staff-recommendations', { method: 'POST', body: JSON.stringify({ patientId }) });
  return parseApiResponse(response);
}
