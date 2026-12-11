import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BedDouble,
  Calendar,
  ExternalLink,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AdmitPatientModal } from './components/AdmitPatientModal';
import { AiSymptomTriageView } from './components/AiSymptomTriageView';
import { AppointmentsView } from './components/AppointmentsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MituelCenterView } from './components/MituelCenterView';
import { MutuellePortalPage } from './components/MutuellePortalPage';
import { OverviewView } from './components/OverviewView';
import { PatientDrawer } from './components/PatientDrawer';
import { PatientsView } from './components/PatientsView';
import { StaffView } from './components/StaffView';
import { WardsView } from './components/WardsView';
import { auth, logOut, signInWithEmail, signInWithGoogle, signUpWithEmail } from './lib/firebase';
import {
  analyzeSymptomsAiApi,
  createAppointmentApi,
  createPatientApi,
  createPatientNoteApi,
  createStaffApi,
  createWardBedApi,
  dischargePatientApi,
  enrollCbhiHouseholdApi,
  fetchPatientNotesApi,
  fetchWorkspace,
  payMutuelFeeApi,
  rejectMutuelApi,
  submitMutuelApi,
  updateAppointmentStatusApi,
  updatePatientVitalsApi,
  updateStaffShiftApi,
  updateWardBedApi,
  verifyMutuelApi,
  type WorkspaceSnapshot,
} from './services/apiClient';
import type {
  ActiveView,
  AiTriageSession,
  Appointment,
  AppointmentStatus,
  BedStatus,
  CbhiHouseholdRecord,
  Department,
  MutuelSubmission,
  NationalIdVerificationResult,
  NoteType,
  Patient,
  PatientVitals,
  SexOption,
  ShiftStatus,
  StaffMember,
  TriageLevel,
  WardBed,
} from './types/healthcare';

const EMPTY_WORKSPACE: WorkspaceSnapshot = {
  patients: [],
  beds: [],
  appointments: [],
  staff: [],
  notesByPatient: {},
  mutuelSubmissions: [],
  cbhiRegistry: [],
  aiTriageSessions: [],
};

const NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Clinical Overview', icon: LayoutDashboard },
  { id: 'triage', label: 'AI Triage & Call', icon: Sparkles },
  { id: 'patients', label: 'Patients & EHR', icon: Users },
  { id: 'wards', label: 'Wards & Beds', icon: BedDouble },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'staff', label: 'Staff Roster', icon: Stethoscope },
  { id: 'mituel', label: 'Mutuelle Center', icon: ShieldCheck },
];

const VIEW_TITLES: Record<ActiveView, { section: string; subtitle: string }> = {
  overview: {
    section: 'Clinical Overview',
    subtitle: 'Hospital census, acute triage queue, and live ward occupancy',
  },
  triage: {
    section: 'AI Triage & Phone Consult',
    subtitle: 'Symptom guidance, hospital alerts, and specialist phone booking',
  },
  patients: {
    section: 'Patients & EHR Registry',
    subtitle: 'Electronic health records, vitals tracking, and clinical progress notes',
  },
  wards: {
    section: 'Ward & Bed Capacity',
    subtitle: 'Bed allocations, turnover status, and department capacity',
  },
  appointments: {
    section: 'Appointments & Theatre Schedule',
    subtitle: 'Outpatient visits, phone consultations, surgical bookings, and room flow',
  },
  staff: {
    section: 'Clinicians & Staff Roster',
    subtitle: 'Shift assignments, clinical specialties, and active patient load',
  },
  mituel: {
    section: 'Mutuelle Center',
    subtitle:
      'CBHI household registry, National ID verification, and 250 RWF Mobile Money clearance',
  },
};

function HospitalPlatform() {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname);
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [wardInitialDept, setWardInitialDept] = useState<Department | 'All'>('All');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authError, setAuthError] = useState('');\n  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');\n  const [authEmail, setAuthEmail] = useState('');\n  const [authPassword, setAuthPassword] = useState('');\n  const [authBusy, setAuthBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(EMPTY_WORKSPACE);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [admitModalOpen, setAdmitModalOpen] = useState(false);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setWorkspace(EMPTY_WORKSPACE);
      return;
    }

    let cancelled = false;
    const syncWorkspace = async () => {
      setCloudLoading(true);
      setAuthError('');
      try {
        const snapshot = await fetchWorkspace();
        if (!cancelled) {
          setWorkspace(snapshot);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to load PostgreSQL workspace.',
          );
        }
      } finally {
        if (!cancelled) {
          setCloudLoading(false);
        }
      }
    };

    void syncWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!user || !selectedPatientId) return;
    if (workspace.notesByPatient[selectedPatientId]) return;

    let cancelled = false;
    const loadNotes = async () => {
      try {
        const notes = await fetchPatientNotesApi(selectedPatientId);
        if (!cancelled) {
          setWorkspace((prev) => ({
            ...prev,
            notesByPatient: {
              ...prev.notesByPatient,
              [selectedPatientId]: notes,
            },
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setActionError(
            err instanceof Error ? err.message : 'Unable to load clinical notes.',
          );
        }
      }
    };
    void loadNotes();
    return () => {
      cancelled = true;
    };
  }, [user, selectedPatientId, workspace.notesByPatient]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      );
    }
  };

  const handleEmailAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(authEmail.trim(), authPassword);
        setAuthError('Account created. Check your email and verify your address before signing in.');
        setAuthMode('signin');
        setAuthPassword('');
      } else {
        const credential = await signInWithEmail(authEmail.trim(), authPassword);
        if (!credential.user.emailVerified) {
          await logOut();
          setAuthError('Please verify your email address before signing in. Check your inbox for the verification link.');
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setSelectedPatientId(null);
    setWorkspace(EMPTY_WORKSPACE);
  };

  const navigateToPath = (path: string, view?: ActiveView) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
      setCurrentPath(path);
    }
    if (view) {
      setActiveView(view);
    }
    setMobileNavOpen(false);
  };

  const handleNavigate = (view: ActiveView, deptFilter?: Department) => {
    setWardInitialDept(deptFilter ?? 'All');
    navigateToPath('/', view);
  };

  const selectedPatient =
    workspace.patients.find((p) => p.id === selectedPatientId) ?? null;

  const availableBeds = workspace.beds.filter((b) => b.status === 'Available');

  const handleAdmitPatient = async (
    patientInput: Omit<Patient, 'id' | 'ownerId'>,
    assignedBedId: string,
  ) => {
    setActionError('');
    const created = await createPatientApi(patientInput, assignedBedId);
    setWorkspace((prev) => ({
      ...prev,
      patients: [created, ...prev.patients],
      beds: assignedBedId
        ? prev.beds.map((b) =>
            b.id === assignedBedId
              ? {
                  ...b,
                  status: 'Occupied',
                  patientId: created.id,
                  patientName: created.fullName,
                  acuity: created.triageLevel,
                }
              : b,
          )
        : prev.beds,
    }));
  };

  const handleUpdateVitals = async (
    patientId: string,
    vitals: PatientVitals,
    triageLevel: TriageLevel,
  ) => {
    setActionError('');
    const targetBed = workspace.beds.find((b) => b.patientId === patientId);
    await updatePatientVitalsApi(patientId, vitals, triageLevel, targetBed?.id);
    setWorkspace((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId ? { ...p, vitals, triageLevel } : p,
      ),
      beds: targetBed
        ? prev.beds.map((b) =>
            b.id === targetBed.id ? { ...b, acuity: triageLevel } : b,
          )
        : prev.beds,
    }));
  };

  const handleAddBed = async (
    bedCode: string,
    department: Department,
    wing: string,
  ): Promise<WardBed> => {
    setActionError('');
    const created = await createWardBedApi(bedCode, department, wing);
    setWorkspace((prev) => ({
      ...prev,
      beds: [...prev.beds, created].sort((a, b) =>
        a.bedCode.localeCompare(b.bedCode),
      ),
    }));
    return created;
  };

  const handleAssignBed = async (patientId: string, bedId: string) => {
    setActionError('');
    const patient = workspace.patients.find((p) => p.id === patientId);
    const targetBed = workspace.beds.find((b) => b.id === bedId);
    if (!patient || !targetBed) return;

    const previousBed = workspace.beds.find((b) => b.patientId === patientId);
    const nextStatus = patient.status === 'Outpatient' ? 'Admitted' : patient.status;

    await updateWardBedApi(bedId, {
      status: 'Occupied',
      patientId: patient.id,
      patientName: patient.fullName,
      acuity: patient.triageLevel,
      patientStatus: nextStatus,
      bedCode: targetBed.bedCode,
      previousBedId: previousBed?.id,
    });

    setWorkspace((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId
          ? { ...p, bedCode: targetBed.bedCode, status: nextStatus }
          : p,
      ),
      beds: prev.beds.map((b) => {
        if (previousBed && b.id === previousBed.id && b.id !== bedId) {
          return {
            ...b,
            status: 'Cleaning',
            patientId: '',
            patientName: '',
            acuity: 'None',
          };
        }
        if (b.id === bedId) {
          return {
            ...b,
            status: 'Occupied',
            patientId: patient.id,
            patientName: patient.fullName,
            acuity: patient.triageLevel,
          };
        }
        return b;
      }),
    }));
  };

  const handleReleaseBed = async (bedId: string) => {
    setActionError('');
    const bed = workspace.beds.find((b) => b.id === bedId);
    if (!bed) return;

    const assignedPatient = bed.patientId
      ? workspace.patients.find((p) => p.id === bed.patientId)
      : undefined;

    await updateWardBedApi(bedId, {
      status: 'Cleaning',
      patientId: '',
      patientName: '',
      acuity: 'None',
      releasedPatientId: assignedPatient?.id,
      releasedPatientStatus: assignedPatient?.status,
    });

    setWorkspace((prev) => ({
      ...prev,
      beds: prev.beds.map((b) =>
        b.id === bedId
          ? {
              ...b,
              status: 'Cleaning',
              patientId: '',
              patientName: '',
              acuity: 'None',
            }
          : b,
      ),
      patients: bed.patientId
        ? prev.patients.map((p) =>
            p.id === bed.patientId ? { ...p, bedCode: '' } : p,
          )
        : prev.patients,
    }));
  };

  const handleChangeBedStatus = async (bedId: string, status: BedStatus) => {
    setActionError('');
    await updateWardBedApi(bedId, {
      status,
      patientId: '',
      patientName: '',
      acuity: 'None',
    });
    setWorkspace((prev) => ({
      ...prev,
      beds: prev.beds.map((b) =>
        b.id === bedId
          ? {
              ...b,
              status,
              patientId: status === 'Occupied' ? b.patientId : '',
              patientName: status === 'Occupied' ? b.patientName : '',
              acuity: status === 'Occupied' ? b.acuity : 'None',
            }
          : b,
      ),
    }));
  };

  const handleDischargePatient = async (patientId: string) => {
    setActionError('');
    const currentBed = workspace.beds.find((b) => b.patientId === patientId);
    await dischargePatientApi(patientId, currentBed?.id);
    setWorkspace((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId ? { ...p, status: 'Discharged', bedCode: '' } : p,
      ),
      beds: currentBed
        ? prev.beds.map((b) =>
            b.id === currentBed.id
              ? {
                  ...b,
                  status: 'Cleaning',
                  patientId: '',
                  patientName: '',
                  acuity: 'None',
                }
              : b,
          )
        : prev.beds,
    }));
  };

  const handleAddNote = async (
    patientId: string,
    authorName: string,
    noteType: NoteType,
    content: string,
  ) => {
    setActionError('');
    const created = await createPatientNoteApi(
      patientId,
      authorName,
      noteType,
      content,
    );
    setWorkspace((prev) => ({
      ...prev,
      notesByPatient: {
        ...prev.notesByPatient,
        [patientId]: [created, ...(prev.notesByPatient[patientId] ?? [])],
      },
    }));
  };

  const handleAnalyzeSymptoms = async (input: {
    patientName: string;
    patientAge: number;
    patientSex: SexOption;
    patientPhone: string;
    symptomsText: string;
  }): Promise<AiTriageSession> => {
    setActionError('');
    const session = await analyzeSymptomsAiApi(input);
    setWorkspace((prev) => ({
      ...prev,
      aiTriageSessions: [session, ...prev.aiTriageSessions],
    }));
    return session;
  };

  const handleCreateAppointment = async (
    aptInput: Omit<Appointment, 'id' | 'ownerId'> & { triageSessionId?: string },
  ) => {
    setActionError('');
    const created = await createAppointmentApi(aptInput);
    setWorkspace((prev) => ({
      ...prev,
      appointments: [created, ...prev.appointments],
      aiTriageSessions: aptInput.triageSessionId
        ? prev.aiTriageSessions.map((s) =>
            s.id === aptInput.triageSessionId
              ? { ...s, bookedAppointmentId: created.id }
              : s,
          )
        : prev.aiTriageSessions,
    }));
  };

  const handleUpdateAppointmentStatus = async (
    id: string,
    status: AppointmentStatus,
  ) => {
    setActionError('');
    await updateAppointmentStatusApi(id, status);
    setWorkspace((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === id ? { ...a, status } : a,
      ),
    }));
  };

  const handleCreateStaff = async (
    memberInput: Omit<StaffMember, 'id' | 'ownerId'>,
  ) => {
    setActionError('');
    const created = await createStaffApi(memberInput);
    setWorkspace((prev) => ({
      ...prev,
      staff: [created, ...prev.staff],
    }));
  };

  const handleUpdateShift = async (id: string, shiftStatus: ShiftStatus) => {
    setActionError('');
    await updateStaffShiftApi(id, shiftStatus);
    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id ? { ...s, shiftStatus } : s,
      ),
    }));
  };

  const handleEnrollCbhiHousehold = async (input: {
    headNationalId: string;
    headFullName: string;
    sector: string;
    phoneNumber: string;
    coverageYear: string;
    householdSize: number;
    mutuelPaid: boolean;
  }): Promise<CbhiHouseholdRecord> => {
    setActionError('');
    const record = await enrollCbhiHouseholdApi(input);
    setWorkspace((prev) => {
      const exists = prev.cbhiRegistry.some((r) => r.id === record.id);
      return {
        ...prev,
        cbhiRegistry: exists
          ? prev.cbhiRegistry.map((r) => (r.id === record.id ? record : r))
          : [record, ...prev.cbhiRegistry],
      };
    });
    return record;
  };

  const handleSubmitMutuel = async (input: {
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
  }> => {
    setActionError('');
    const result = await submitMutuelApi(input);
    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: [result.submission, ...prev.mutuelSubmissions],
    }));
    return result;
  };

  const handleVerifyMutuel = async (submissionId: string) => {
    setActionError('');
    const updated = await verifyMutuelApi(submissionId);
    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: updated.status,
              paymentCode: updated.paymentCode,
              momoSmsText: updated.momoSmsText,
              postedNotice: true,
              verifiedBy: updated.verifiedBy,
              verifiedAt: updated.verifiedAt,
            }
          : m,
      ),
    }));
  };

  const handleRejectMutuel = async (submissionId: string, reason: string) => {
    setActionError('');
    const updated = await rejectMutuelApi(submissionId, reason);
    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: updated.status,
              rejectionReason: updated.rejectionReason,
              verifiedBy: updated.verifiedBy,
              verifiedAt: updated.verifiedAt,
            }
          : m,
      ),
    }));
  };

  const handleComplete250Payment = async (
    submissionId: string,
    paymentCode?: string,
    officerOverride?: boolean,
  ) => {
    setActionError('');
    const updated = await payMutuelFeeApi(
      submissionId,
      paymentCode,
      officerOverride,
    );
    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: updated.status,
              momoTxRef: updated.momoTxRef,
              paidAt: updated.paidAt,
            }
          : m,
      ),
    }));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--cg-surface)] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          Verifying Google Cloud session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--cg-surface)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 font-display">
              <Activity className="w-6 h-6 text-[var(--cg-primary)]" aria-hidden="true" />
              <span>CareGrid Health</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900">
              Sign in to Hospital Operations
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Authenticate with your Google Cloud account to access patient EHR records, ward capacity, National ID verification, and the Mutuelle Center in PostgreSQL.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[var(--cg-error)]">
              {authError}
            </div>
          )}

          <form onSubmit={(event) => void handleEmailAuth(event)} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Email address</span>
              <input type="email" required autoComplete="email" value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-[var(--cg-primary)]"
                placeholder="name@hospital.com" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Password</span>
              <input type="password" required minLength={authMode === 'signup' ? 8 : 6}
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                value={authPassword} onChange={(event) => setAuthPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-[var(--cg-primary)]"
                placeholder="At least 8 characters" />
            </label>
            <button type="submit" disabled={authBusy}
              className="w-full px-4 py-3 text-sm font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors">
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'}</span>
            </button>
          </form>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /><span>OR</span><span className="h-px flex-1 bg-slate-200" />
          </div>
          <button type="button" onClick={() => void handleGoogleSignIn()}
            className="w-full px-4 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center justify-center gap-2 transition-colors">
            <LogIn className="w-4 h-4" aria-hidden="true" /><span>Continue with Google</span>
          </button>
          <p className="text-center text-xs text-slate-600">
            {authMode === 'signup' ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button type="button"
              onClick={() => { setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); setAuthError(''); }}
              className="font-semibold text-[var(--cg-primary)] hover:underline">
              {authMode === 'signup' ? 'Sign in' : 'Create account'}
            </button>
          </p>
        </div>
      </div>
    );
  }

  const isMutuellePortalRoute = currentPath.toLowerCase() === '/mutuelle-portal';

  if (isMutuellePortalRoute) {
    return (
      <MutuellePortalPage
        submissions={workspace.mutuelSubmissions}
        onSubmitMutuel={handleSubmitMutuel}
        onComplete250Payment={handleComplete250Payment}
        onNavigateDashboard={() => navigateToPath('/', 'overview')}
        onOpenMutuelleCenter={() => navigateToPath('/', 'mituel')}
      />
    );
  }

  const headerMeta = VIEW_TITLES[activeView];

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[var(--cg-primary)]" aria-hidden="true" />
            <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
              CareGrid Health
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary hospital modules" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors duration-75 whitespace-nowrap ${
                  active
                    ? 'bg-[var(--cg-primary)] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-2 border-t border-slate-200">
          <a
            href="/mutuelle-portal"
            onClick={(e) => {
              e.preventDefault();
              navigateToPath('/mutuelle-portal');
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <span>/mutuelle-portal</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Authenticated Google Cloud User Footer */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        <div className="space-y-2 px-1">
          <div className="text-xs font-medium text-slate-900 truncate">
            {user.displayName || 'Clinician Account'}
          </div>
          <div className="text-xs text-slate-500 truncate">{user.email}</div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
        {authError && (
          <p className="text-xs text-[var(--cg-error)] px-1">{authError}</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--cg-surface)] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 z-50">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-slate-900 truncate">
                {headerMeta.section}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setAdmitModalOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admit Patient</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-4">
          {actionError && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-[var(--cg-error)]">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-slate-500 hover:text-slate-900"
              >
                Dismiss
              </button>
            </div>
          )}

          {cloudLoading ? (
            <div className="space-y-4" aria-label="Loading clinical workspace">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  patients={workspace.patients}
                  beds={workspace.beds}
                  appointments={workspace.appointments}
                  staff={workspace.staff}
                  onSelectPatient={(p) => setSelectedPatientId(p.id)}
                  onNavigate={handleNavigate}
                  onAdvanceAppointment={(id, st) =>
                    void handleUpdateAppointmentStatus(id, st)
                  }
                />
              )}

              {activeView === 'triage' && (
                <AiSymptomTriageView
                  sessions={workspace.aiTriageSessions}
                  staff={workspace.staff}
                  onAnalyzeSymptoms={handleAnalyzeSymptoms}
                  onBookPhoneConsultation={handleCreateAppointment}
                  onNavigateAppointments={() => handleNavigate('appointments')}
                />
              )}

              {activeView === 'patients' && (
                <PatientsView
                  patients={workspace.patients}
                  onSelectPatient={(p) => setSelectedPatientId(p.id)}
                  onOpenAdmitModal={() => setAdmitModalOpen(true)}
                />
              )}

              {activeView === 'wards' && (
                <WardsView
                  key={wardInitialDept}
                  beds={workspace.beds}
                  patients={workspace.patients}
                  initialDeptFilter={wardInitialDept}
                  onAssignBed={handleAssignBed}
                  onReleaseBed={handleReleaseBed}
                  onChangeBedStatus={handleChangeBedStatus}
                  onAddBed={handleAddBed}
                />
              )}

              {activeView === 'appointments' && (
                <AppointmentsView
                  appointments={workspace.appointments}
                  patients={workspace.patients}
                  staff={workspace.staff}
                  onCreateAppointment={handleCreateAppointment}
                  onUpdateStatus={handleUpdateAppointmentStatus}
                />
              )}

              {activeView === 'staff' && (
                <StaffView
                  staff={workspace.staff}
                  patients={workspace.patients}
                  onCreateStaff={handleCreateStaff}
                  onUpdateShift={handleUpdateShift}
                />
              )}

              {activeView === 'mituel' && (
                <MituelCenterView
                  submissions={workspace.mutuelSubmissions}
                  cbhiRegistry={workspace.cbhiRegistry}
                  onVerifySubmission={handleVerifyMutuel}
                  onRejectSubmission={handleRejectMutuel}
                  onMarkPaidCleared={(id) =>
                    handleComplete250Payment(id, undefined, true)
                  }
                  onEnrollCbhiHousehold={handleEnrollCbhiHousehold}
                  onOpenPublicPortal={() => navigateToPath('/mutuelle-portal')}
                />
              )}
            </>
          )}
        </main>
      </div>

      <PatientDrawer
        patient={selectedPatient}
        notes={
          selectedPatient
            ? workspace.notesByPatient[selectedPatient.id] ?? []
            : []
        }
        availableBeds={availableBeds}
        onClose={() => setSelectedPatientId(null)}
        onUpdateVitals={handleUpdateVitals}
        onDischargePatient={handleDischargePatient}
        onAssignBed={handleAssignBed}
        onAddNote={handleAddNote}
      />

      <AdmitPatientModal
        open={admitModalOpen}
        patients={workspace.patients}
        staff={workspace.staff}
        availableBeds={availableBeds}
        onClose={() => setAdmitModalOpen(false)}
        onSubmit={handleAdmitPatient}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HospitalPlatform />
    </ErrorBoundary>
  );
}
