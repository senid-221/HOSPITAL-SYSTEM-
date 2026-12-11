import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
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
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdmitPatientModal } from './components/AdmitPatientModal';
import { AppointmentsView } from './components/AppointmentsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MituelCenterView } from './components/MituelCenterView';
import { OverviewView } from './components/OverviewView';
import { PatientDrawer } from './components/PatientDrawer';
import { PatientsView } from './components/PatientsView';
import { RebeshaMituelPage } from './components/RebeshaMituelPage';
import { StaffView } from './components/StaffView';
import { WardsView } from './components/WardsView';
import { SEED_OWNER_ID } from './data/seedData';
import { auth, googleProvider } from './firebase';
import {
  completeMutuelPaymentCloud,
  createAppointmentCloud,
  createMutuelSubmissionCloud,
  createNoteCloud,
  createPatientCloud,
  createStaffCloud,
  ensureCloudWorkspaceSeeded,
  fetchCloudWorkspace,
  fetchPatientNotesCloud,
  loadLocalWorkspace,
  rejectMutuelSubmissionCloud,
  saveLocalWorkspace,
  updateAppointmentStatusCloud,
  updateBedCloud,
  updatePatientStatusAndBedCloud,
  updatePatientVitalsCloud,
  updateStaffShiftCloud,
  verifyMutuelSubmissionCloud,
  type WorkspaceSnapshot,
} from './services/hospitalStore';
import type {
  ActiveView,
  Appointment,
  AppointmentStatus,
  BedStatus,
  ClinicalNote,
  Department,
  MutuelSubmission,
  NoteType,
  Patient,
  PatientVitals,
  ShiftStatus,
  StaffMember,
  TriageLevel,
} from './types/healthcare';
import {
  buildMomoSmsMessage,
  generateMutuelPaymentCode,
  MUTUEL_FEE_RWF,
} from './utils/clinicalLogic';

const NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Clinical Overview', icon: LayoutDashboard },
  { id: 'patients', label: 'Patients & EHR', icon: Users },
  { id: 'wards', label: 'Wards & Beds', icon: BedDouble },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'staff', label: 'Staff Roster', icon: Stethoscope },
  { id: 'mituel', label: 'Mituel Center', icon: ShieldCheck },
];

const VIEW_TITLES: Record<ActiveView, { section: string; subtitle: string }> = {
  overview: {
    section: 'Clinical Overview',
    subtitle: 'Hospital census, acute triage queue, and live ward occupancy',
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
    subtitle: 'Outpatient consultations, surgical bookings, and room flow',
  },
  staff: {
    section: 'Clinicians & Staff Roster',
    subtitle: 'Shift assignments, clinical specialties, and active patient load',
  },
  mituel: {
    section: 'Mituel Center',
    subtitle: 'Mutuelle payment verification, 250 RWF Mobile Money codes, and posted board',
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
  const [authError, setAuthError] = useState('');

  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => loadLocalWorkspace());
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
    const handleStorage = () => {
      if (!user) {
        setWorkspace(loadLocalWorkspace());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [user]);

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
      setWorkspace(loadLocalWorkspace());
      return;
    }

    let cancelled = false;
    const syncCloud = async () => {
      setCloudLoading(true);
      setAuthError('');
      try {
        await ensureCloudWorkspaceSeeded(
          user.uid,
          user.displayName || 'Clinician',
          user.email || 'clinician@caregrid.health',
        );
        const cloudData = await fetchCloudWorkspace(user.uid);
        if (!cancelled) {
          setWorkspace(cloudData);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : 'Unable to load cloud workspace.',
          );
        }
      } finally {
        if (!cancelled) {
          setCloudLoading(false);
        }
      }
    };
    void syncCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Persist local workspace whenever not signed in
  useEffect(() => {
    if (!user) {
      saveLocalWorkspace(workspace);
    }
  }, [workspace, user]);

  // Load notes lazily from Firestore when opening a patient chart while signed in
  useEffect(() => {
    if (!user || !selectedPatientId) return;
    if (workspace.notesByPatient[selectedPatientId]) return;

    let cancelled = false;
    const loadNotes = async () => {
      const notes = await fetchPatientNotesCloud(user.uid, selectedPatientId);
      if (!cancelled) {
        setWorkspace((prev) => ({
          ...prev,
          notesByPatient: {
            ...prev.notesByPatient,
            [selectedPatientId]: notes,
          },
        }));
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
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedPatientId(null);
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
    const id = `pat-${Date.now()}`;
    const ownerId = user ? user.uid : SEED_OWNER_ID;
    const newPatient: Patient = {
      ...patientInput,
      id,
      ownerId,
    };

    setWorkspace((prev) => ({
      ...prev,
      patients: [newPatient, ...prev.patients],
      beds: assignedBedId
        ? prev.beds.map((b) =>
            b.id === assignedBedId
              ? {
                  ...b,
                  status: 'Occupied',
                  patientId: id,
                  patientName: newPatient.fullName,
                  acuity: newPatient.triageLevel,
                }
              : b,
          )
        : prev.beds,
    }));

    if (user) {
      await createPatientCloud(user.uid, newPatient);
      if (assignedBedId) {
        await updateBedCloud(
          user.uid,
          assignedBedId,
          'Occupied',
          id,
          newPatient.fullName,
          newPatient.triageLevel,
        );
      }
    }
  };

  const handleUpdateVitals = async (
    patientId: string,
    vitals: PatientVitals,
    triageLevel: TriageLevel,
  ) => {
    const targetBed = workspace.beds.find((b) => b.patientId === patientId);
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

    if (user) {
      await updatePatientVitalsCloud(user.uid, patientId, vitals, triageLevel);
      if (targetBed) {
        await updateBedCloud(
          user.uid,
          targetBed.id,
          targetBed.status,
          targetBed.patientId,
          targetBed.patientName,
          triageLevel,
        );
      }
    }
  };

  const handleAssignBed = async (patientId: string, bedId: string) => {
    const patient = workspace.patients.find((p) => p.id === patientId);
    const targetBed = workspace.beds.find((b) => b.id === bedId);
    if (!patient || !targetBed) return;

    const previousBed = workspace.beds.find((b) => b.patientId === patientId);
    const nextStatus = patient.status === 'Outpatient' ? 'Admitted' : patient.status;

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

    if (user) {
      await updatePatientStatusAndBedCloud(
        user.uid,
        patientId,
        nextStatus,
        targetBed.bedCode,
      );
      if (previousBed && previousBed.id !== bedId) {
        await updateBedCloud(user.uid, previousBed.id, 'Cleaning', '', '', 'None');
      }
      await updateBedCloud(
        user.uid,
        bedId,
        'Occupied',
        patient.id,
        patient.fullName,
        patient.triageLevel,
      );
    }
  };

  const handleReleaseBed = async (bedId: string) => {
    const bed = workspace.beds.find((b) => b.id === bedId);
    if (!bed) return;

    setWorkspace((prev) => ({
      ...prev,
      beds: prev.beds.map((b) =>
        b.id === bedId
          ? { ...b, status: 'Cleaning', patientId: '', patientName: '', acuity: 'None' }
          : b,
      ),
      patients: bed.patientId
        ? prev.patients.map((p) =>
            p.id === bed.patientId ? { ...p, bedCode: '' } : p,
          )
        : prev.patients,
    }));

    if (user) {
      await updateBedCloud(user.uid, bedId, 'Cleaning', '', '', 'None');
      if (bed.patientId) {
        const patient = workspace.patients.find((p) => p.id === bed.patientId);
        if (patient) {
          await updatePatientStatusAndBedCloud(user.uid, patient.id, patient.status, '');
        }
      }
    }
  };

  const handleChangeBedStatus = async (bedId: string, status: BedStatus) => {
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

    if (user) {
      await updateBedCloud(user.uid, bedId, status, '', '', 'None');
    }
  };

  const handleDischargePatient = async (patientId: string) => {
    const currentBed = workspace.beds.find((b) => b.patientId === patientId);
    setWorkspace((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId ? { ...p, status: 'Discharged', bedCode: '' } : p,
      ),
      beds: currentBed
        ? prev.beds.map((b) =>
            b.id === currentBed.id
              ? { ...b, status: 'Cleaning', patientId: '', patientName: '', acuity: 'None' }
              : b,
          )
        : prev.beds,
    }));

    if (user) {
      await updatePatientStatusAndBedCloud(user.uid, patientId, 'Discharged', '');
      if (currentBed) {
        await updateBedCloud(user.uid, currentBed.id, 'Cleaning', '', '', 'None');
      }
    }
  };

  const handleAddNote = async (
    patientId: string,
    authorName: string,
    noteType: NoteType,
    content: string,
  ) => {
    const note: ClinicalNote = {
      id: `note-${Date.now()}`,
      ownerId: user ? user.uid : SEED_OWNER_ID,
      patientId,
      authorName,
      noteType,
      content,
      recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };

    setWorkspace((prev) => ({
      ...prev,
      notesByPatient: {
        ...prev.notesByPatient,
        [patientId]: [note, ...(prev.notesByPatient[patientId] ?? [])],
      },
    }));

    if (user) {
      await createNoteCloud(user.uid, note);
    }
  };

  const handleCreateAppointment = async (
    aptInput: Omit<Appointment, 'id' | 'ownerId'>,
  ) => {
    const newApt: Appointment = {
      ...aptInput,
      id: `apt-${Date.now()}`,
      ownerId: user ? user.uid : SEED_OWNER_ID,
    };

    setWorkspace((prev) => ({
      ...prev,
      appointments: [newApt, ...prev.appointments],
    }));

    if (user) {
      await createAppointmentCloud(user.uid, newApt);
    }
  };

  const handleUpdateAppointmentStatus = async (
    id: string,
    status: AppointmentStatus,
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === id ? { ...a, status } : a,
      ),
    }));

    if (user) {
      await updateAppointmentStatusCloud(user.uid, id, status);
    }
  };

  const handleCreateStaff = async (
    memberInput: Omit<StaffMember, 'id' | 'ownerId'>,
  ) => {
    const newMember: StaffMember = {
      ...memberInput,
      id: `staff-${Date.now()}`,
      ownerId: user ? user.uid : SEED_OWNER_ID,
    };

    setWorkspace((prev) => ({
      ...prev,
      staff: [newMember, ...prev.staff],
    }));

    if (user) {
      await createStaffCloud(user.uid, newMember);
    }
  };

  const handleUpdateShift = async (id: string, shiftStatus: ShiftStatus) => {
    setWorkspace((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id ? { ...s, shiftStatus } : s,
      ),
    }));

    if (user) {
      await updateStaffShiftCloud(user.uid, id, shiftStatus);
    }
  };

  const handleSubmitMutuel = async (input: {
    citizenName: string;
    patientNationalId: string;
    nationalId: string;
    phoneNumber: string;
    sector: string;
    coverageYear: string;
    householdSize: number;
    autoVerified: boolean;
  }): Promise<MutuelSubmission> => {
    const id = `mut-${Date.now()}`;
    const ownerId = user ? user.uid : SEED_OWNER_ID;
    const submittedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const paymentCode = input.autoVerified
      ? generateMutuelPaymentCode(id, input.nationalId)
      : '';
    const momoSmsText = input.autoVerified
      ? buildMomoSmsMessage(input.citizenName, paymentCode, MUTUEL_FEE_RWF)
      : '';

    const submission: MutuelSubmission = {
      id,
      ownerId,
      citizenName: input.citizenName,
      patientNationalId: input.patientNationalId,
      nationalId: input.nationalId,
      phoneNumber: input.phoneNumber,
      sector: input.sector,
      coverageYear: input.coverageYear,
      householdSize: input.householdSize,
      feeAmountRwf: MUTUEL_FEE_RWF,
      autoVerified: input.autoVerified,
      status: input.autoVerified ? 'Verified - Awaiting 250 RWF' : 'Pending Verification',
      paymentCode,
      momoSmsText,
      momoTxRef: '',
      postedNotice: input.autoVerified,
      verifiedBy: input.autoVerified ? 'Auto-Verify CBHI System' : '',
      rejectionReason: '',
      submittedAt,
      verifiedAt: input.autoVerified ? submittedAt : '',
      paidAt: '',
    };

    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: [submission, ...prev.mutuelSubmissions],
    }));

    if (user) {
      await createMutuelSubmissionCloud(user.uid, submission);
    }

    return submission;
  };

  const handleVerifyMutuel = async (submissionId: string) => {
    const target = workspace.mutuelSubmissions.find((m) => m.id === submissionId);
    if (!target) return;

    const paymentCode = generateMutuelPaymentCode(target.id, target.nationalId);
    const momoSmsText = buildMomoSmsMessage(target.citizenName, paymentCode, target.feeAmountRwf);
    const verifiedBy = user?.displayName || 'Mituel Center Desk';
    const verifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: 'Verified - Awaiting 250 RWF',
              paymentCode,
              momoSmsText,
              postedNotice: true,
              verifiedBy,
              verifiedAt,
            }
          : m,
      ),
    }));

    if (user) {
      await verifyMutuelSubmissionCloud(
        user.uid,
        submissionId,
        paymentCode,
        momoSmsText,
        verifiedBy,
        verifiedAt,
      );
    }
  };

  const handleRejectMutuel = async (submissionId: string, reason: string) => {
    const verifiedBy = user?.displayName || 'Mituel Center Desk';
    const verifiedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: 'Rejected',
              rejectionReason: reason,
              verifiedBy,
              verifiedAt,
            }
          : m,
      ),
    }));

    if (user) {
      await rejectMutuelSubmissionCloud(
        user.uid,
        submissionId,
        reason,
        verifiedBy,
        verifiedAt,
      );
    }
  };

  const handleComplete250Payment = async (submissionId: string) => {
    const momoTxRef = `MOMO-TX-${String(Date.now()).slice(-6)}`;
    const paidAt = new Date().toISOString().slice(0, 16).replace('T', ' ');

    setWorkspace((prev) => ({
      ...prev,
      mutuelSubmissions: prev.mutuelSubmissions.map((m) =>
        m.id === submissionId
          ? {
              ...m,
              status: 'Paid & Cleared',
              momoTxRef,
              paidAt,
            }
          : m,
      ),
    }));

    if (user) {
      await completeMutuelPaymentCloud(user.uid, submissionId, momoTxRef, paidAt);
    }
  };

  const isRebeshaRoute = currentPath.toLowerCase() === '/rebeshamituel';

  if (isRebeshaRoute) {
    return (
      <RebeshaMituelPage
        submissions={workspace.mutuelSubmissions}
        onSubmitMutuel={handleSubmitMutuel}
        onComplete250Payment={handleComplete250Payment}
        onNavigateDashboard={() => navigateToPath('/', 'overview')}
        onOpenMituelCenter={() => navigateToPath('/', 'mituel')}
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
            href="/rebeshaMituel"
            onClick={(e) => {
              e.preventDefault();
              navigateToPath('/rebeshaMituel');
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <span>/rebeshaMituel Portal</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Account & Cloud Sync Footer */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        {user ? (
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
        ) : (
          <div className="space-y-2 px-1">
            <div className="text-xs font-medium text-slate-800">
              Local Clinical Sandbox
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in with Google to sync patient and ward data to Firestore.
            </p>
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}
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

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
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
                  onAdvanceAppointment={handleUpdateAppointmentStatus}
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
                  onVerifySubmission={handleVerifyMutuel}
                  onRejectSubmission={handleRejectMutuel}
                  onMarkPaidCleared={handleComplete250Payment}
                  onOpenPublicPortal={() => navigateToPath('/rebeshaMituel')}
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
