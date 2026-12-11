import { Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import type {
  Department,
  Patient,
  ShiftStatus,
  StaffMember,
  StaffRole,
} from '../types/healthcare';
import {
  computeStaffPatientLoad,
  DEPARTMENTS,
  validateStaffInput,
} from '../utils/clinicalLogic';

interface StaffViewProps {
  staff: StaffMember[];
  patients: Patient[];
  onCreateStaff: (member: Omit<StaffMember, 'id' | 'ownerId'>) => Promise<void> | void;
  onUpdateShift: (id: string, shiftStatus: ShiftStatus) => Promise<void> | void;
}

const ROLES: StaffRole[] = [
  'Attending Physician',
  'Surgeon',
  'Resident',
  'Charge Nurse',
  'Nurse Practitioner',
];

const SHIFTS: ShiftStatus[] = ['On Duty', 'In Surgery', 'On Call', 'Off Duty'];

export function StaffView({
  staff,
  patients,
  onCreateStaff,
  onUpdateShift,
}: StaffViewProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<Department | 'All'>('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<StaffRole>('Attending Physician');
  const [department, setDepartment] = useState<Department>('ICU');
  const [specialty, setSpecialty] = useState('');
  const [licenseCode, setLicenseCode] = useState('');
  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('On Duty');
  const [extension, setExtension] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = staff.filter((member) => {
    if (deptFilter !== 'All' && member.department !== deptFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      member.fullName.toLowerCase().includes(q) ||
      member.specialty.toLowerCase().includes(q) ||
      member.licenseCode.toLowerCase().includes(q) ||
      member.role.toLowerCase().includes(q)
    );
  });

  const openModal = () => {
    setFullName('');
    setRole('Attending Physician');
    setDepartment('ICU');
    setSpecialty('');
    setLicenseCode('');
    setShiftStatus('On Duty');
    setExtension('');
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateStaffInput({
      fullName,
      specialty,
      licenseCode,
      extension,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    await onCreateStaff({
      fullName: fullName.trim(),
      role,
      department,
      specialty: specialty.trim(),
      licenseCode: licenseCode.trim(),
      shiftStatus,
      extension: extension.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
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
            All Staff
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="staff-search" className="sr-only">
              Search clinicians
            </label>
            <input
              id="staff-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or specialty..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>
          <button
            type="button"
            onClick={openModal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Clinician</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            No clinical staff match your active filter.
          </p>
          <button
            type="button"
            onClick={openModal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Clinician</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-4">Clinician</th>
                  <th className="py-2.5 px-4">Role & Specialty</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">License · Ext</th>
                  <th className="py-2.5 px-4 text-right">Active Load</th>
                  <th className="py-2.5 px-4">Shift Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((member) => {
                  const activeLoad = computeStaffPatientLoad(member.fullName, patients);
                  const shiftColorClass =
                    member.shiftStatus === 'On Duty'
                      ? 'text-[var(--cg-success)] border-slate-200 bg-white'
                      : member.shiftStatus === 'In Surgery'
                        ? 'text-[var(--cg-warning)] border-slate-200 bg-white'
                        : member.shiftStatus === 'On Call'
                          ? 'text-[var(--cg-info)] border-slate-200 bg-white'
                          : 'text-slate-600 border-slate-200 bg-white';
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {member.fullName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-slate-900">{member.role}</div>
                        <div className="text-xs text-slate-500">{member.specialty}</div>
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-700 whitespace-nowrap">{member.department}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        {member.licenseCode} · {member.extension}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-800 whitespace-nowrap">
                        {activeLoad === 1 ? '1 patient' : `${activeLoad} patients`}
                      </td>
                      <td className="py-3 px-4">
                        <label htmlFor={`shift-${member.id}`} className="sr-only">
                          Update shift status for {member.fullName}
                        </label>
                        <select
                          id={`shift-${member.id}`}
                          value={member.shiftStatus}
                          onChange={(e) =>
                            void onUpdateShift(member.id, e.target.value as ShiftStatus)
                          }
                          className={`px-2.5 py-1.5 text-xs font-medium border rounded-md ${shiftColorClass}`}
                        >
                          {SHIFTS.map((s) => (
                            <option key={s} value={s} className="text-slate-900 bg-white">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Clinician Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="staff-modal-title" className="text-base font-semibold text-slate-900">
                Add Clinical Staff Member
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close add clinician modal"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="staff-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name & Credentials *
                </label>
                <input
                  id="staff-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Dr. Marcus Chen"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {errors.fullName && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">{errors.fullName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="staff-role" className="block text-xs font-medium text-slate-700 mb-1">
                    Clinical Role
                  </label>
                  <select
                    id="staff-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="staff-dept" className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    id="staff-dept"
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

              <div>
                <label htmlFor="staff-specialty" className="block text-xs font-medium text-slate-700 mb-1">
                  Specialty *
                </label>
                <input
                  id="staff-specialty"
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="e.g. Emergency Trauma Surgery"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {errors.specialty && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">{errors.specialty}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="staff-license" className="block text-xs font-medium text-slate-700 mb-1">
                    License Code *
                  </label>
                  <input
                    id="staff-license"
                    type="text"
                    value={licenseCode}
                    onChange={(e) => setLicenseCode(e.target.value)}
                    placeholder="MD-88210"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {errors.licenseCode && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.licenseCode}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="staff-ext" className="block text-xs font-medium text-slate-700 mb-1">
                    Pager / Ext *
                  </label>
                  <input
                    id="staff-ext"
                    type="text"
                    value={extension}
                    onChange={(e) => setExtension(e.target.value)}
                    placeholder="x4412"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {errors.extension && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{errors.extension}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="staff-shift" className="block text-xs font-medium text-slate-700 mb-1">
                    Initial Shift
                  </label>
                  <select
                    id="staff-shift"
                    value={shiftStatus}
                    onChange={(e) => setShiftStatus(e.target.value as ShiftStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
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
                  Add to Roster
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
