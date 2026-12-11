import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  BloodType,
  Department,
  Patient,
  PatientStatus,
  SexOption,
  StaffMember,
  TriageLevel,
  WardBed,
} from '../types/healthcare';
import {
  DEPARTMENTS,
  nextMrn,
  validatePatientInput,
} from '../utils/clinicalLogic';

interface AdmitPatientModalProps {
  open: boolean;
  patients: Patient[];
  staff: StaffMember[];
  availableBeds: WardBed[];
  onClose: () => void;
  onSubmit: (
    patient: Omit<Patient, 'id' | 'ownerId'>,
    assignedBedId: string,
  ) => Promise<void> | void;
}

const BLOOD_TYPES: BloodType[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function AdmitPatientModal({
  open,
  patients,
  staff,
  availableBeds,
  onClose,
  onSubmit,
}: AdmitPatientModalProps) {
  const [fullName, setFullName] = useState('');
  const [mrn, setMrn] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<SexOption>('Female');
  const [bloodType, setBloodType] = useState<BloodType>('O+');
  const [department, setDepartment] = useState<Department>('ICU');
  const [status, setStatus] = useState<PatientStatus>('Admitted');
  const [triageLevel, setTriageLevel] = useState<TriageLevel>('Urgent');
  const [diagnosis, setDiagnosis] = useState('');
  const [attendingPhysician, setAttendingPhysician] = useState('');
  const [allergies, setAllergies] = useState('');
  const [heartRate, setHeartRate] = useState('84');
  const [bloodPressure, setBloodPressure] = useState('124/80');
  const [spo2, setSpo2] = useState('97');
  const [tempC, setTempC] = useState('37.0');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setFullName('');
      setMrn(nextMrn(patients));
      setAge('');
      setSex('Female');
      setBloodType('O+');
      setDepartment('ICU');
      setStatus('Admitted');
      setTriageLevel('Urgent');
      setDiagnosis('');
      setAttendingPhysician(staff[0]?.fullName ?? '');
      setAllergies('None reported');
      setHeartRate('84');
      setBloodPressure('124/80');
      setSpo2('97');
      setTempC('37.0');
      setSelectedBedId('');
      setErrors({});
    }
  }, [open, patients, staff]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = age.trim() === '' ? Number.NaN : Number(age);
    const parsedHr = Number(heartRate);
    const parsedSpo2 = Number(spo2);
    const parsedTemp = Number(tempC);

    const validation = validatePatientInput({
      fullName,
      mrn,
      age: parsedAge,
      diagnosis,
      attendingPhysician,
      heartRate: parsedHr,
      bloodPressure,
      spo2: parsedSpo2,
      tempC: parsedTemp,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const assignedBed = availableBeds.find((b) => b.id === selectedBedId);
    const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

    await onSubmit(
      {
        mrn: mrn.trim(),
        fullName: fullName.trim(),
        age: Math.round(parsedAge),
        sex,
        bloodType,
        department,
        status,
        triageLevel,
        diagnosis: diagnosis.trim(),
        attendingPhysician: attendingPhysician.trim(),
        bedCode: assignedBed ? assignedBed.bedCode : '',
        vitals: {
          heartRate: Math.round(parsedHr),
          bloodPressure: bloodPressure.trim(),
          spo2: Math.round(parsedSpo2),
          tempC: Number(parsedTemp.toFixed(1)),
        },
        allergies: allergies.trim() || 'None reported',
        admittedAt: nowStamp,
      },
      selectedBedId,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admit-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="admit-modal-title" className="text-base font-semibold text-slate-900">
              Admit / Register Patient
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Record patient demographics, triage acuity, initial vitals, and bed assignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admit patient dialog"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="admit-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                id="admit-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amara Okafor"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              {errors.fullName && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="admit-mrn" className="block text-xs font-medium text-slate-700 mb-1">
                MRN *
              </label>
              <input
                id="admit-mrn"
                type="text"
                value={mrn}
                onChange={(e) => setMrn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.mrn && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.mrn}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="admit-age" className="block text-xs font-medium text-slate-700 mb-1">
                Age *
              </label>
              <input
                id="admit-age"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="42"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.age && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.age}</p>
              )}
            </div>

            <div>
              <label htmlFor="admit-sex" className="block text-xs font-medium text-slate-700 mb-1">
                Sex
              </label>
              <select
                id="admit-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as SexOption)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="admit-blood" className="block text-xs font-medium text-slate-700 mb-1">
                Blood Type
              </label>
              <select
                id="admit-blood"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value as BloodType)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="admit-triage" className="block text-xs font-medium text-slate-700 mb-1">
                Triage Acuity
              </label>
              <select
                id="admit-triage"
                value={triageLevel}
                onChange={(e) => setTriageLevel(e.target.value as TriageLevel)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Critical">Critical</option>
                <option value="Urgent">Urgent</option>
                <option value="Observation">Observation</option>
                <option value="Routine">Routine</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="admit-dept" className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <select
                id="admit-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="admit-status" className="block text-xs font-medium text-slate-700 mb-1">
                Care Status
              </label>
              <select
                id="admit-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PatientStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Admitted">Admitted</option>
                <option value="Emergency">Emergency</option>
                <option value="Outpatient">Outpatient</option>
              </select>
            </div>

            <div>
              <label htmlFor="admit-bed" className="block text-xs font-medium text-slate-700 mb-1">
                Ward Bed (Optional)
              </label>
              <select
                id="admit-bed"
                value={selectedBedId}
                onChange={(e) => setSelectedBedId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Unassigned</option>
                {availableBeds.map((bed) => (
                  <option key={bed.id} value={bed.id}>
                    {bed.bedCode} · {bed.department}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="admit-physician" className="block text-xs font-medium text-slate-700 mb-1">
                Attending Clinician *
              </label>
              <input
                id="admit-physician"
                type="text"
                list="clinician-suggestions"
                value={attendingPhysician}
                onChange={(e) => setAttendingPhysician(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <datalist id="clinician-suggestions">
                {staff.map((s) => (
                  <option key={s.id} value={s.fullName} />
                ))}
              </datalist>
              {errors.attendingPhysician && (
                <p className="text-xs text-[var(--cg-error)] mt-1">
                  {errors.attendingPhysician}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="admit-allergies" className="block text-xs font-medium text-slate-700 mb-1">
                Allergies
              </label>
              <input
                id="admit-allergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admit-diagnosis" className="block text-xs font-medium text-slate-700 mb-1">
              Primary Diagnosis / Chief Complaint *
            </label>
            <input
              id="admit-diagnosis"
              type="text"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Acute hypoxemic respiratory distress"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {errors.diagnosis && (
              <p className="text-xs text-[var(--cg-error)] mt-1">{errors.diagnosis}</p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 border-t border-slate-200">
            <div>
              <label htmlFor="admit-hr" className="block text-xs font-medium text-slate-700 mb-1">
                Heart Rate (bpm)
              </label>
              <input
                id="admit-hr"
                type="number"
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.heartRate && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.heartRate}</p>
              )}
            </div>

            <div>
              <label htmlFor="admit-bp" className="block text-xs font-medium text-slate-700 mb-1">
                Blood Pressure
              </label>
              <input
                id="admit-bp"
                type="text"
                value={bloodPressure}
                onChange={(e) => setBloodPressure(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.bloodPressure && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.bloodPressure}</p>
              )}
            </div>

            <div>
              <label htmlFor="admit-spo2" className="block text-xs font-medium text-slate-700 mb-1">
                SpO2 (%)
              </label>
              <input
                id="admit-spo2"
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.spo2 && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.spo2}</p>
              )}
            </div>

            <div>
              <label htmlFor="admit-temp" className="block text-xs font-medium text-slate-700 mb-1">
                Temp (°C)
              </label>
              <input
                id="admit-temp"
                type="number"
                step="0.1"
                value={tempC}
                onChange={(e) => setTempC(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
              {errors.tempC && (
                <p className="text-xs text-[var(--cg-error)] mt-1">{errors.tempC}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg transition-colors"
            >
              Confirm Admission
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
