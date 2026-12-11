import { ArrowRight, BedDouble, Calendar, ShieldAlert, Users } from 'lucide-react';
import type {
  ActiveView,
  Appointment,
  AppointmentStatus,
  Department,
  Patient,
  StaffMember,
  WardBed,
} from '../types/healthcare';
import {
  computeDashboardMetrics,
  computeDepartmentCapacity,
} from '../utils/clinicalLogic';
import { AppointmentStatusLabel, TriageLabel } from './StatusText';

interface OverviewViewProps {
  patients: Patient[];
  beds: WardBed[];
  appointments: Appointment[];
  staff: StaffMember[];
  onSelectPatient: (patient: Patient) => void;
  onNavigate: (view: ActiveView, deptFilter?: Department) => void;
  onAdvanceAppointment: (id: string, nextStatus: AppointmentStatus) => void;
}

export function OverviewView({
  patients,
  beds,
  appointments,
  staff,
  onSelectPatient,
  onNavigate,
  onAdvanceAppointment,
}: OverviewViewProps) {
  const metrics = computeDashboardMetrics(patients, beds, appointments, staff);
  const deptCapacity = computeDepartmentCapacity(beds);

  const priorityPatients = patients
    .filter((p) => p.status !== 'Discharged')
    .sort((a, b) => {
      const rank: Record<string, number> = {
        Critical: 0,
        Urgent: 1,
        Observation: 2,
        Routine: 3,
      };
      return rank[a.triageLevel] - rank[b.triageLevel];
    })
    .slice(0, 6);

  const upcomingAppointments = appointments
    .filter((a) => a.status !== 'Completed' && a.status !== 'Cancelled')
    .sort((a, b) =>
      `${a.scheduledDate}T${a.scheduledTime}`.localeCompare(
        `${b.scheduledDate}T${b.scheduledTime}`,
      ),
    )
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* 4-Column Clinical KPI Strip */}
      <section aria-label="Key hospital metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Inpatients</span>
            <Users className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.activeInpatients}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.emergencyCount} in Emergency
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Available Ward Beds</span>
            <BedDouble className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.availableBeds}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.occupancyRate}% of {metrics.totalBeds} occupied
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Appointments</span>
            <Calendar className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.activeAppointments}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.onDutyStaff} clinicians on shift
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Critical Triage Queue</span>
            <ShieldAlert className="w-4 h-4 text-[var(--cg-error)]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-[var(--cg-error)] tabular-nums font-display">
              {metrics.criticalCount}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Inspect queue</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Split: Priority Triage Table + Ward Capacity & Schedule */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Priority Admissions & Triage Queue */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Priority Admissions & Triage
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a patient row to inspect vitals, bed assignment, and clinical notes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>All patients</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {priorityPatients.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No active patients currently admitted.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4">Patient</th>
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-4">Triage</th>
                    <th className="py-2.5 px-4 text-right">HR / SpO2</th>
                    <th className="py-2.5 px-4 text-right">Bed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {priorityPatients.map((patient) => (
                    <tr
                      key={patient.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPatient(patient)}
                          className="text-left group focus-visible:outline-none focus-visible:underline"
                        >
                          <div className="font-medium text-slate-900 group-hover:text-[var(--cg-info)] transition-colors">
                            {patient.fullName}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap">
                            {patient.mrn} · {patient.age}y · {patient.sex}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-900 text-sm font-medium">
                          {patient.department}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[180px]">
                          {patient.attendingPhysician}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <TriageLabel level={patient.triageLevel} />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                        {patient.vitals.heartRate} bpm · {patient.vitals.spo2}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                        {patient.bedCode || 'Outpatient'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Ward Capacity + Upcoming Schedule */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Ward Bed Occupancy
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('wards')}
                className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Manage beds</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              {deptCapacity.map((dept) => (
                <div key={dept.department} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate('wards', dept.department)}
                      className="font-medium text-slate-800 hover:text-[var(--cg-info)] transition-colors text-left"
                    >
                      {dept.department}
                    </button>
                    <span className="text-slate-500 font-mono-tabular">
                      {dept.occupied}/{dept.total} occupied · {dept.available} open
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        dept.occupancyPct >= 85
                          ? 'bg-[var(--cg-error)]'
                          : dept.occupancyPct >= 60
                            ? 'bg-[var(--cg-warning)]'
                            : 'bg-[var(--cg-primary)]'
                      }`}
                      style={{ width: `${dept.occupancyPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Today&apos;s Clinical Queue
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {upcomingAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No active appointments remaining today.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcomingAppointments.map((apt) => (
                  <li key={apt.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {apt.patientName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        <span className="font-mono-tabular">{apt.scheduledTime}</span> · {apt.department} · {apt.room}
                      </div>
                      <div className="mt-1">
                        <AppointmentStatusLabel status={apt.status} />
                      </div>
                    </div>
                    <div className="shrink-0">
                      {apt.status === 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() => onAdvanceAppointment(apt.id, 'Checked In')}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                        >
                          Check In
                        </button>
                      )}
                      {apt.status === 'Checked In' && (
                        <button
                          type="button"
                          onClick={() => onAdvanceAppointment(apt.id, 'In Consultation')}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md transition-colors whitespace-nowrap"
                        >
                          Start
                        </button>
                      )}
                      {apt.status === 'In Consultation' && (
                        <button
                          type="button"
                          onClick={() => onAdvanceAppointment(apt.id, 'Completed')}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 rounded-md transition-opacity whitespace-nowrap"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
