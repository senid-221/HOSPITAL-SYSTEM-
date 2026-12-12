import {
  Activity, Bell, ClipboardList, FileText, FlaskConical, Pill,
  Settings, Users, CalendarDays, ChartNoAxesCombined, AlertCircle,
} from 'lucide-react';
import type { ActiveView, Appointment, Patient, StaffMember } from '../types/healthcare';

interface AdditionalModulesViewProps {
  view: ActiveView;
  patients: Patient[];
  appointments: Appointment[];
  staff: StaffMember[];
  onSelectPatient: (patient: Patient) => void;
}

const MODULE_META: Partial<Record<ActiveView, { title: string; description: string }>> = {
  laboratory: { title: 'Laboratory', description: 'Laboratory workflow and diagnostic testing.' },
  pharmacy: { title: 'Pharmacy', description: 'Medication and prescription workflow.' },
  visits: { title: 'Patient Visits', description: 'Visit schedule and encounter activity.' },
  records: { title: 'Medical Records', description: 'Patient records and clinical history.' },
  reports: { title: 'Reports & Analytics', description: 'A live summary calculated from the current hospital workspace.' },
  notifications: { title: 'Notifications', description: 'Clinical items that may need the care team’s attention.' },
  settings: { title: 'Settings', description: 'Workspace and account information.' },
};

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
      <Activity className="mx-auto mb-3 h-8 w-8 text-slate-400" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">{detail}</p>
    </div>
  );
}

export function AdditionalModulesView({
  view, patients, appointments, staff, onSelectPatient,
}: AdditionalModulesViewProps) {
  const meta = MODULE_META[view];
  if (!meta) return null;

  const activePatients = patients.filter((patient) => patient.status !== 'Discharged');
  const activeAppointments = appointments.filter((appointment) =>
    !['Completed', 'Cancelled'].includes(appointment.status),
  );
  const today = new Date().toISOString().slice(0, 10);
  const todayVisits = appointments.filter((appointment) => appointment.scheduledDate === today);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-[var(--cg-primary)]/10 p-3 text-[var(--cg-primary)]">
            {view === 'laboratory' && <FlaskConical className="h-5 w-5" />}
            {view === 'pharmacy' && <Pill className="h-5 w-5" />}
            {view === 'visits' && <CalendarDays className="h-5 w-5" />}
            {view === 'records' && <FileText className="h-5 w-5" />}
            {view === 'reports' && <ChartNoAxesCombined className="h-5 w-5" />}
            {view === 'notifications' && <Bell className="h-5 w-5" />}
            {view === 'settings' && <Settings className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">{meta.title}</h2>
            <p className="mt-1 text-xs text-slate-500">{meta.description}</p>
          </div>
        </div>
      </section>

      {view === 'visits' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Visit schedule</h3>
            <p className="mt-1 text-xs text-slate-500">{todayVisits.length} visits scheduled today · {activeAppointments.length} active appointments</p>
          </div>
          {appointments.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500"><tr>
                  <th className="px-5 py-3 font-medium">Patient</th><th className="px-5 py-3 font-medium">Department</th><th className="px-5 py-3 font-medium">Date & time</th><th className="px-5 py-3 font-medium">Clinician</th><th className="px-5 py-3 font-medium">Status</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100">{appointments.map((item) => (
                  <tr key={item.id}><td className="px-5 py-3 font-medium text-slate-800">{item.patientName}</td><td className="px-5 py-3 text-slate-600">{item.department}</td><td className="px-5 py-3 text-slate-600">{item.scheduledDate} · {item.scheduledTime}</td><td className="px-5 py-3 text-slate-600">{item.clinicianName}</td><td className="px-5 py-3 text-slate-600">{item.status}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="p-5"><EmptyState title="No visits recorded yet" detail="Visits will appear here when appointments are added to the workspace." /></div>}
        </section>
      )}

      {view === 'records' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">Patient medical records</h3><p className="mt-1 text-xs text-slate-500">Select a patient to open their clinical record and notes.</p></div>
          {patients.length ? <div className="divide-y divide-slate-100">{patients.map((patient) => (
            <button key={patient.id} type="button" onClick={() => onSelectPatient(patient)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50">
              <span><span className="block text-sm font-medium text-slate-800">{patient.fullName}</span><span className="mt-0.5 block text-xs text-slate-500">{patient.mrn} · {patient.department} · {patient.status}</span></span><span className="text-xs font-medium text-[var(--cg-primary)]">Open record →</span>
            </button>
          ))}</div> : <div className="p-5"><EmptyState title="No patient records yet" detail="Patient records will appear after a patient is registered." /></div>}
        </section>
      )}

      {view === 'reports' && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Registered patients', patients.length, Users],
            ['Active inpatients', patients.filter((p) => p.status === 'Admitted').length, Activity],
            ['Appointments', appointments.length, CalendarDays],
            ['Clinical staff', staff.length, ClipboardList],
          ].map(([label, value, Icon]) => {
            const MetricIcon = Icon as typeof Users;
            return <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-5"><MetricIcon className="mb-3 h-5 w-5 text-[var(--cg-primary)]" /><p className="text-xs text-slate-500">{String(label)}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{Number(value)}</p></div>;
          })}
        </div>
      )}

      {view === 'notifications' && (
        <section className="space-y-3">
          {activePatients.filter((p) => p.triageLevel === 'Critical' || p.triageLevel === 'Urgent').map((patient) => (
            <button key={patient.id} type="button" onClick={() => onSelectPatient(patient)} className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:bg-slate-50">
              <AlertCircle className="mt-0.5 h-4 w-4 text-[var(--cg-error)]" /><span><strong className="block text-sm text-slate-800">{patient.triageLevel} triage · {patient.fullName}</strong><span className="mt-1 block text-xs text-slate-500">{patient.department} · Select to review patient record.</span></span>
            </button>
          ))}
          {activeAppointments.filter((a) => a.status === 'Scheduled').map((appointment) => (
            <div key={appointment.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4"><Bell className="mt-0.5 h-4 w-4 text-[var(--cg-primary)]" /><span><strong className="block text-sm text-slate-800">Upcoming appointment · {appointment.patientName}</strong><span className="mt-1 block text-xs text-slate-500">{appointment.scheduledDate} at {appointment.scheduledTime} · {appointment.department}</span></span></div>
          ))}
          {!activePatients.some((p) => p.triageLevel === 'Critical' || p.triageLevel === 'Urgent') && !activeAppointments.some((a) => a.status === 'Scheduled') && <EmptyState title="You’re all caught up" detail="No urgent triage alerts or scheduled appointment reminders are currently available." />}
        </section>
      )}

      {view === 'laboratory' && <EmptyState title="Laboratory workspace is ready for setup" detail="The current database does not yet contain laboratory orders or results. This screen keeps the existing CareGrid layout without displaying invented test data." />}
      {view === 'pharmacy' && <EmptyState title="Pharmacy workspace is ready for setup" detail="Medication inventory and prescription records are not yet part of the current database. No sample medicines or stock counts are shown." />}
      {view === 'settings' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Workspace overview</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Authentication</p><p className="mt-1 text-sm font-medium text-slate-800">Google sign-in</p></div><div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Data workspace</p><p className="mt-1 text-sm font-medium text-slate-800">Hospital clinical records</p></div></div>
          <p className="mt-4 text-xs text-slate-500">Security credentials and database connection settings are managed through the server environment, not exposed in this screen.</p>
        </section>
      )}
    </div>
  );
}
