import { useState } from 'react';
import type { BedStatus, Department, Patient, WardBed } from '../types/healthcare';
import { DEPARTMENTS } from '../utils/clinicalLogic';
import { BedStatusLabel, TriageLabel } from './StatusText';

interface WardsViewProps {
  beds: WardBed[];
  patients: Patient[];
  initialDeptFilter?: Department | 'All';
  onAssignBed: (patientId: string, bedId: string) => Promise<void> | void;
  onReleaseBed: (bedId: string) => Promise<void> | void;
  onChangeBedStatus: (bedId: string, status: BedStatus) => Promise<void> | void;
}

export function WardsView({
  beds,
  patients,
  initialDeptFilter = 'All',
  onAssignBed,
  onReleaseBed,
  onChangeBedStatus,
}: WardsViewProps) {
  const [deptFilter, setDeptFilter] = useState<Department | 'All'>(initialDeptFilter);
  const [statusFilter, setStatusFilter] = useState<BedStatus | 'All'>('All');
  const [assigningBedId, setAssigningBedId] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');

  const activeUnassignedPatients = patients.filter(
    (p) => p.status !== 'Discharged' && !p.bedCode,
  );
  const assignablePatients =
    activeUnassignedPatients.length > 0
      ? activeUnassignedPatients
      : patients.filter((p) => p.status !== 'Discharged');

  const filteredBeds = beds.filter((b) => {
    if (deptFilter !== 'All' && b.department !== deptFilter) return false;
    if (statusFilter !== 'All' && b.status !== statusFilter) return false;
    return true;
  });

  const handleConfirmAssign = async (bedId: string) => {
    if (!selectedPatientId) return;
    await onAssignBed(selectedPatientId, bedId);
    setAssigningBedId(null);
    setSelectedPatientId('');
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setDeptFilter('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              deptFilter === 'All'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Wards
          </button>
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDeptFilter(dept)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                deptFilter === dept
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          {(['All', 'Available', 'Occupied', 'Cleaning'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Ward Bed Grid */}
      {filteredBeds.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">
            No ward beds match your current selection.
          </p>
          <button
            type="button"
            onClick={() => {
              setDeptFilter('All');
              setStatusFilter('All');
            }}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Reset Ward Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBeds.map((bed) => (
            <article
              key={bed.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 font-mono-tabular">
                      {bed.bedCode}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {bed.department} · {bed.wing}
                    </p>
                  </div>
                  <BedStatusLabel status={bed.status} />
                </div>

                <div className="pt-2 border-t border-slate-100 min-h-[44px]">
                  {bed.status === 'Occupied' ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {bed.patientName}
                        </div>
                        <div className="text-xs text-slate-500">Assigned Inpatient</div>
                      </div>
                      {bed.acuity !== 'None' && <TriageLabel level={bed.acuity} />}
                    </div>
                  ) : bed.status === 'Cleaning' ? (
                    <p className="text-xs text-slate-500">
                      Sanitization turnaround in progress before next admission.
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Ready for immediate inpatient or transfer assignment.
                    </p>
                  )}
                </div>
              </div>

              {/* Bed Action Controls */}
              {assigningBedId === bed.id ? (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <label htmlFor={`assign-${bed.id}`} className="block text-xs font-medium text-slate-700">
                    Select patient for {bed.bedCode}
                  </label>
                  <select
                    id={`assign-${bed.id}`}
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="">Choose patient...</option>
                    {assignablePatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.mrn} · {p.triageLevel})
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAssigningBedId(null);
                        setSelectedPatientId('');
                      }}
                      className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!selectedPatientId}
                      onClick={() => void handleConfirmAssign(bed.id)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-40 rounded-md"
                    >
                      Confirm Assign
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  {bed.status === 'Available' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAssigningBedId(bed.id);
                          setSelectedPatientId(assignablePatients[0]?.id ?? '');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md transition-colors whitespace-nowrap"
                      >
                        Assign Patient
                      </button>
                      <button
                        type="button"
                        onClick={() => void onChangeBedStatus(bed.id, 'Cleaning')}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        Set Cleaning
                      </button>
                    </>
                  )}
                  {bed.status === 'Occupied' && (
                    <button
                      type="button"
                      onClick={() => void onReleaseBed(bed.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                    >
                      Release Bed
                    </button>
                  )}
                  {bed.status === 'Cleaning' && (
                    <button
                      type="button"
                      onClick={() => void onChangeBedStatus(bed.id, 'Available')}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 rounded-md transition-opacity whitespace-nowrap"
                    >
                      Mark Ready
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
