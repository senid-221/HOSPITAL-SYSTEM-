import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import type {
  Department,
  Patient,
  PatientStatus,
  TriageLevel,
} from '../types/healthcare';
import { DEPARTMENTS, filterPatients } from '../utils/clinicalLogic';
import { PatientStatusLabel, TriageLabel } from './StatusText';

interface PatientsViewProps {
  patients: Patient[];
  onSelectPatient: (patient: Patient) => void;
  onOpenAdmitModal: () => void;
}

const STATUS_TABS: Array<PatientStatus | 'All'> = [
  'All',
  'Admitted',
  'Emergency',
  'Outpatient',
  'Discharged',
];

export function PatientsView({
  patients,
  onSelectPatient,
  onOpenAdmitModal,
}: PatientsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PatientStatus | 'All'>('All');
  const [triageFilter, setTriageFilter] = useState<TriageLevel | 'All'>('All');
  const [deptFilter, setDeptFilter] = useState<Department | 'All'>('All');

  const filtered = filterPatients(
    patients,
    search,
    statusFilter,
    triageFilter,
    deptFilter,
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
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
            <label htmlFor="patient-search" className="sr-only">
              Search patients by name, MRN, diagnosis, or clinician
            </label>
            <input
              id="patient-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, MRN, diagnosis..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          <label htmlFor="triage-filter" className="sr-only">
            Filter by triage level
          </label>
          <select
            id="triage-filter"
            value={triageFilter}
            onChange={(e) => setTriageFilter(e.target.value as TriageLevel | 'All')}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          >
            <option value="All">All Acuity</option>
            <option value="Critical">Critical</option>
            <option value="Urgent">Urgent</option>
            <option value="Observation">Observation</option>
            <option value="Routine">Routine</option>
          </select>

          <label htmlFor="dept-filter" className="sr-only">
            Filter by department
          </label>
          <select
            id="dept-filter"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value as Department | 'All')}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          >
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Patient EHR Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Showing {filtered.length} of {patients.length} patient records
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No patient records match your active filters.
            </p>
            <p className="text-xs text-slate-500">
              Adjust your search terms or admit a new patient into the clinical registry.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              {(search || statusFilter !== 'All' || triageFilter !== 'All' || deptFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('All');
                    setTriageFilter('All');
                    setDeptFilter('All');
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAdmitModal}
                className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admit Patient</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-4">MRN</th>
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-4">Department & Diagnosis</th>
                  <th className="py-2.5 px-4">Triage</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Vitals</th>
                  <th className="py-2.5 px-4 text-right">Bed</th>
                  <th className="py-2.5 px-4 text-right">Chart</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((patient) => (
                  <tr key={patient.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {patient.mrn}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">
                        {patient.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {patient.age}y · {patient.sex} · {patient.bloodType}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-sm font-medium text-slate-900 whitespace-nowrap">
                        {patient.department} · {patient.attendingPhysician}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-[240px]">
                        {patient.diagnosis}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <TriageLabel level={patient.triageLevel} />
                    </td>
                    <td className="py-3 px-4">
                      <PatientStatusLabel status={patient.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                      {patient.vitals.heartRate} bpm · {patient.vitals.bloodPressure} · {patient.vitals.spo2}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                      {patient.bedCode || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectPatient(patient)}
                        aria-label={`Open chart for ${patient.fullName}`}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        Open Chart
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
