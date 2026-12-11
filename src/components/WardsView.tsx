import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { BedStatus, Department, Patient, WardBed } from '../types/healthcare';
import { BED_CODE_PATTERN, DEPARTMENTS } from '../utils/clinicalLogic';
import { BedStatusLabel, TriageLabel } from './StatusText';

interface WardsViewProps {
  beds: WardBed[];
  patients: Patient[];
  initialDeptFilter?: Department | 'All';
  onAssignBed: (patientId: string, bedId: string) => Promise<void> | void;
  onReleaseBed: (bedId: string) => Promise<void> | void;
  onChangeBedStatus: (bedId: string, status: BedStatus) => Promise<void> | void;
  onAddBed: (bedCode: string, department: Department, wing: string) => Promise<WardBed>;
}

export function WardsView({
  beds,
  patients,
  initialDeptFilter = 'All',
  onAssignBed,
  onReleaseBed,
  onChangeBedStatus,
  onAddBed,
}: WardsViewProps) {
  const [deptFilter, setDeptFilter] = useState<Department | 'All'>(initialDeptFilter);
  const [statusFilter, setStatusFilter] = useState<BedStatus | 'All'>('All');
  const [assigningBedId, setAssigningBedId] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [bedCode, setBedCode] = useState('');
  const [department, setDepartment] = useState<Department>('ICU');
  const [wing, setWing] = useState('');
  const [addError, setAddError] = useState('');
  const [addingBed, setAddingBed] = useState(false);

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

  const handleCreateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    const cleanCode = bedCode.trim().toUpperCase();
    if (!BED_CODE_PATTERN.test(cleanCode)) {
      setAddError('Bed code must follow format e.g. ICU-101 or ER-204.');
      return;
    }
    if (wing.trim().length < 2) {
      setAddError('Ward wing or floor name is required (e.g. East Wing Floor 2).');
      return;
    }

    setAddingBed(true);
    try {
      await onAddBed(cleanCode, department, wing.trim());
      setBedCode('');
      setWing('');
      setShowAddForm(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add ward bed.');
    } finally {
      setAddingBed(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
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

        <div className="flex flex-wrap items-center gap-3 self-start xl:self-auto">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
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

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="px-3.5 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Ward Bed</span>
          </button>
        </div>
      </div>

      {/* Add Real Ward Bed Panel */}
      {showAddForm && (
        <section
          aria-label="Add ward bed"
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Register New Ward Bed
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close add ward bed form"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {addError && (
            <p className="text-xs font-medium text-[var(--cg-error)]">{addError}</p>
          )}

          <form
            onSubmit={(e) => void handleCreateBed(e)}
            className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label htmlFor="bed-code" className="block text-xs font-medium text-slate-700 mb-1">
                Bed Code *
              </label>
              <input
                id="bed-code"
                type="text"
                value={bedCode}
                onChange={(e) => setBedCode(e.target.value)}
                placeholder="ICU-101"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>

            <div>
              <label htmlFor="bed-dept" className="block text-xs font-medium text-slate-700 mb-1">
                Department *
              </label>
              <select
                id="bed-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bed-wing" className="block text-xs font-medium text-slate-700 mb-1">
                Ward Wing / Unit *
              </label>
              <input
                id="bed-wing"
                type="text"
                value={wing}
                onChange={(e) => setWing(e.target.value)}
                placeholder="North Critical Wing"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={addingBed}
                className="w-full px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-50 rounded-lg whitespace-nowrap"
              >
                {addingBed ? 'Saving...' : 'Create Ward Bed'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Ward Bed Grid */}
      {filteredBeds.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            {beds.length === 0
              ? 'No ward beds registered yet. Add a ward bed to begin capacity tracking.'
              : 'No ward beds match your current selection.'}
          </p>
          <div className="flex items-center justify-center gap-2">
            {beds.length === 0 ? (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Ward Bed</span>
              </button>
            ) : (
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
            )}
          </div>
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
                  <label
                    htmlFor={`assign-${bed.id}`}
                    className="block text-xs font-medium text-slate-700"
                  >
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
