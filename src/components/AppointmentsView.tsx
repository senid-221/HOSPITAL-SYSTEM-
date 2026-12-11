import { PhoneCall, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  ConsultationMode,
  Department,
  Patient,
  StaffMember,
} from '../types/healthcare';
import {
  DEPARTMENTS,
  filterAppointments,
  validateAppointmentInput,
} from '../utils/clinicalLogic';
import { AppointmentStatusLabel } from './StatusText';

interface AppointmentsViewProps {
  appointments: Appointment[];
  patients: Patient[];
  staff: StaffMember[];
  onCreateAppointment: (
    apt: Omit<Appointment, 'id' | 'ownerId'>,
  ) => Promise<void> | void;
  onUpdateStatus: (id: string, status: AppointmentStatus) => Promise<void> | void;
}

const STATUS_TABS: Array<AppointmentStatus | 'All'> = [
  'All',
  'Scheduled',
  'Checked In',
  'In Consultation',
  'Completed',
  'Cancelled',
];

export function AppointmentsView({
  appointments,
  patients,
  staff,
  onCreateAppointment,
  onUpdateStatus,
}: AppointmentsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'All'>('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [patientName, setPatientName] = useState('');
  const [patientMrn, setPatientMrn] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [consultationMode, setConsultationMode] =
    useState<ConsultationMode>('In-Person');
  const [clinicianName, setClinicianName] = useState(
    staff[0]?.fullName ?? 'Dr. Elena Vance',
  );
  const [department, setDepartment] = useState<Department>('Cardiology');
  const [appointmentType, setAppointmentType] =
    useState<AppointmentType>('Consultation');
  const [scheduledDate, setScheduledDate] = useState('2026-12-11');
  const [scheduledTime, setScheduledTime] = useState('14:30');
  const [room, setRoom] = useState('Suite 204');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = filterAppointments(appointments, search, statusFilter);

  const openModal = () => {
    setPatientName('');
    setPatientMrn('');
    setPatientPhone('');
    setConsultationMode('In-Person');
    setClinicianName(staff[0]?.fullName ?? 'Dr. Elena Vance');
    setDepartment('Cardiology');
    setAppointmentType('Consultation');
    setScheduledDate('2026-12-11');
    setScheduledTime('14:30');
    setRoom('Suite 204');
    setNotes('');
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateAppointmentInput({
      patientName,
      clinicianName,
      scheduledDate,
      scheduledTime,
      room,
      notes,
      consultationMode,
      patientPhone,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const matchedPatient = patients.find(
      (p) => p.fullName.toLowerCase() === patientName.trim().toLowerCase(),
    );

    await onCreateAppointment({
      patientName: patientName.trim(),
      patientMrn: patientMrn.trim() || matchedPatient?.mrn || '',
      patientPhone: patientPhone.replace(/\s+/g, ''),
      consultationMode,
      clinicianName: clinicianName.trim(),
      department,
      appointmentType,
      scheduledDate: scheduledDate.trim(),
      scheduledTime: scheduledTime.trim(),
      room: room.trim(),
      status: 'Scheduled',
      notes: notes.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="apt-search" className="sr-only">
              Search appointments
            </label>
            <input
              id="apt-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, doctor, room..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>
          <button
            type="button"
            onClick={openModal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Schedule Appointment</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No appointments match your current filter.
            </p>
            <button
              type="button"
              onClick={openModal}
              className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Schedule Appointment</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-4">Date & Time</th>
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-4">Clinician & Dept</th>
                  <th className="py-2.5 px-4">Type & Room</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                      {apt.scheduledDate} · {apt.scheduledTime}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{apt.patientName}</div>
                      {apt.patientMrn && (
                        <div className="text-xs text-slate-500 font-mono-tabular">
                          {apt.patientMrn}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">{apt.clinicianName}</div>
                      <div className="text-xs text-slate-500">{apt.department}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900 inline-flex items-center gap-1.5">
                        {apt.consultationMode === 'Phone Call' && (
                          <PhoneCall
                            className="w-3.5 h-3.5 text-[var(--cg-primary)]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{apt.appointmentType}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {apt.consultationMode === 'Phone Call' && apt.patientPhone
                          ? `Call ${apt.patientPhone} · ${apt.room}`
                          : apt.room}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <AppointmentStatusLabel status={apt.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {apt.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(apt.id, 'Checked In')}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                          >
                            Check In
                          </button>
                        )}
                        {apt.status === 'Checked In' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(apt.id, 'In Consultation')}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md whitespace-nowrap"
                          >
                            Start Consult
                          </button>
                        )}
                        {apt.status === 'In Consultation' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(apt.id, 'Completed')}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 rounded-md whitespace-nowrap"
                          >
                            Complete
                          </button>
                        )}
                        {(apt.status === 'Scheduled' || apt.status === 'Checked In') && (
                          <button
                            type="button"
                            onClick={() => void onUpdateStatus(apt.id, 'Cancelled')}
                            className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-[var(--cg-error)] whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Schedule Appointment Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apt-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="apt-modal-title" className="text-base font-semibold text-slate-900">
                Schedule Clinical Appointment
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close schedule appointment modal"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="apt-patient" className="block text-xs font-medium text-slate-700 mb-1">
                    Patient Name *
                  </label>
                  <input
                    id="apt-patient"
                    type="text"
                    list="patient-suggestions"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <datalist id="patient-suggestions">
                    {patients.map((p) => (
                      <option key={p.id} value={p.fullName} />
                    ))}
                  </datalist>
                  {errors.patientName && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.patientName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="apt-mrn" className="block text-xs font-medium text-slate-700 mb-1">
                    MRN (Optional)
                  </label>
                  <input
                    id="apt-mrn"
                    type="text"
                    value={patientMrn}
                    onChange={(e) => setPatientMrn(e.target.value)}
                    placeholder="MRN-4106"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apt-clinician" className="block text-xs font-medium text-slate-700 mb-1">
                    Clinician *
                  </label>
                  <input
                    id="apt-clinician"
                    type="text"
                    list="apt-clinician-list"
                    value={clinicianName}
                    onChange={(e) => setClinicianName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <datalist id="apt-clinician-list">
                    {staff.map((s) => (
                      <option key={s.id} value={s.fullName} />
                    ))}
                  </datalist>
                  {errors.clinicianName && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.clinicianName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="apt-dept" className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    id="apt-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as Department)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="apt-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    id="apt-type"
                    value={appointmentType}
                    onChange={(e) => {
                      const nextType = e.target.value as AppointmentType;
                      setAppointmentType(nextType);
                      if (nextType === 'Phone Consultation') {
                        setConsultationMode('Phone Call');
                        setRoom('Teleconsultation Line');
                      } else {
                        setConsultationMode('In-Person');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Consultation">Consultation</option>
                    <option value="Phone Consultation">Phone Consultation</option>
                    <option value="Follow-up">Follow-up</option>
                    <option value="Surgery">Surgery</option>
                    <option value="Lab Review">Lab Review</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="apt-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Date *
                  </label>
                  <input
                    id="apt-date"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {errors.scheduledDate && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.scheduledDate}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="apt-time" className="block text-xs font-medium text-slate-700 mb-1">
                    Time *
                  </label>
                  <input
                    id="apt-time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {errors.scheduledTime && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.scheduledTime}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apt-room" className="block text-xs font-medium text-slate-700 mb-1">
                    Room / Teleconsult Line *
                  </label>
                  <input
                    id="apt-room"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  {errors.room && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.room}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="apt-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Patient Phone {consultationMode === 'Phone Call' ? '*' : '(Optional)'}
                  </label>
                  <input
                    id="apt-phone"
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="0788123456"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {errors.patientPhone && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.patientPhone}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="apt-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Clinical Notes
                </label>
                <textarea
                  id="apt-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preparation instructions or reason for visit..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {errors.notes && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">{errors.notes}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
