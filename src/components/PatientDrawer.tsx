import { Activity, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ClinicalNote,
  NoteType,
  Patient,
  PatientVitals,
  TriageLevel,
  WardBed,
} from '../types/healthcare';
import { validateNoteInput } from '../utils/clinicalLogic';
import { PatientStatusLabel, TriageLabel } from './StatusText';

interface PatientDrawerProps {
  patient: Patient | null;
  notes: ClinicalNote[];
  availableBeds: WardBed[];
  onClose: () => void;
  onUpdateVitals: (
    patientId: string,
    vitals: PatientVitals,
    triageLevel: TriageLevel,
  ) => Promise<void> | void;
  onDischargePatient: (patientId: string) => Promise<void> | void;
  onAssignBed: (patientId: string, bedId: string) => Promise<void> | void;
  onAddNote: (
    patientId: string,
    authorName: string,
    noteType: NoteType,
    content: string,
  ) => Promise<void> | void;
}

export function PatientDrawer({
  patient,
  notes,
  availableBeds,
  onClose,
  onUpdateVitals,
  onDischargePatient,
  onAssignBed,
  onAddNote,
}: PatientDrawerProps) {
  const [editingVitals, setEditingVitals] = useState(false);
  const [heartRate, setHeartRate] = useState('');
  const [bloodPressure, setBloodPressure] = useState('');
  const [spo2, setSpo2] = useState('');
  const [tempC, setTempC] = useState('');
  const [triageLevel, setTriageLevel] = useState<TriageLevel>('Observation');
  const [vitalsError, setVitalsError] = useState('');

  const [selectedBedId, setSelectedBedId] = useState('');

  const [authorName, setAuthorName] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('Progress');
  const [noteContent, setNoteContent] = useState('');
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (patient) {
      setHeartRate(String(patient.vitals.heartRate));
      setBloodPressure(patient.vitals.bloodPressure);
      setSpo2(String(patient.vitals.spo2));
      setTempC(String(patient.vitals.tempC));
      setTriageLevel(patient.triageLevel);
      setAuthorName(patient.attendingPhysician);
      setEditingVitals(false);
      setVitalsError('');
      setNoteContent('');
      setNoteErrors({});
      setSelectedBedId('');
    }
  }, [patient]);

  if (!patient) return null;

  const isDischarged = patient.status === 'Discharged';

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    const hr = Number(heartRate);
    const sp = Number(spo2);
    const tmp = Number(tempC);
    if (
      Number.isNaN(hr) ||
      hr < 20 ||
      hr > 260 ||
      !/^[0-9]{2,3}\/[0-9]{2,3}$/.test(bloodPressure.trim()) ||
      Number.isNaN(sp) ||
      sp < 40 ||
      sp > 100 ||
      Number.isNaN(tmp) ||
      tmp < 30 ||
      tmp > 45
    ) {
      setVitalsError('Enter valid HR (20-260), BP (SYS/DIA), SpO2 (40-100), and Temp (30-45°C).');
      return;
    }
    setVitalsError('');
    await onUpdateVitals(
      patient.id,
      {
        heartRate: Math.round(hr),
        bloodPressure: bloodPressure.trim(),
        spo2: Math.round(sp),
        tempC: Number(tmp.toFixed(1)),
      },
      triageLevel,
    );
    setEditingVitals(false);
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNoteInput({
      authorName,
      content: noteContent,
    });
    if (!validation.valid) {
      setNoteErrors(validation.errors);
      return;
    }
    setNoteErrors({});
    await onAddNote(patient.id, authorName.trim(), noteType, noteContent.trim());
    setNoteContent('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-drawer-title"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 id="patient-drawer-title" className="text-lg font-semibold text-slate-900">
                {patient.fullName}
              </h2>
              <TriageLabel level={patient.triageLevel} />
            </div>
            <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
              {patient.mrn} · {patient.age}y · {patient.sex} · Blood {patient.bloodType} · Admitted {patient.admittedAt}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close patient chart"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Clinical Summary */}
          <section className="space-y-3 pb-5 border-b border-slate-200">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Department</div>
                <div className="font-medium text-slate-900 mt-0.5">{patient.department}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Status & Bed</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <PatientStatusLabel status={patient.status} />
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs font-mono-tabular text-slate-700">
                    {patient.bedCode || 'No bed assigned'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Attending Clinician</div>
                <div className="font-medium text-slate-900 mt-0.5">{patient.attendingPhysician}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Known Allergies</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {patient.allergies || 'None reported'}
                </div>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Primary Diagnosis</div>
              <div className="text-sm text-slate-900 mt-0.5">{patient.diagnosis}</div>
            </div>

            {!isDischarged && (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                {availableBeds.length > 0 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="drawer-bed-select" className="sr-only">
                      Assign available bed
                    </label>
                    <select
                      id="drawer-bed-select"
                      value={selectedBedId}
                      onChange={(e) => setSelectedBedId(e.target.value)}
                      className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800"
                    >
                      <option value="">Select available bed...</option>
                      {availableBeds.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bedCode} ({b.department})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedBedId}
                      onClick={() => {
                        if (selectedBedId) {
                          void onAssignBed(patient.id, selectedBedId);
                          setSelectedBedId('');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Assign Bed
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void onDischargePatient(patient.id)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap ml-auto"
                >
                  Discharge Patient
                </button>
              </div>
            )}
          </section>

          {/* Vitals */}
          <section className="space-y-3 pb-5 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">Vital Signs</h3>
              </div>
              {!isDischarged && (
                <button
                  type="button"
                  onClick={() => setEditingVitals(!editingVitals)}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 underline"
                >
                  {editingVitals ? 'Cancel' : 'Update Vitals'}
                </button>
              )}
            </div>

            {!editingVitals ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Heart Rate</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono-tabular mt-0.5">
                    {patient.vitals.heartRate} <span className="text-xs font-normal text-slate-500">bpm</span>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Blood Pressure</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono-tabular mt-0.5">
                    {patient.vitals.bloodPressure}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">SpO2</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono-tabular mt-0.5">
                    {patient.vitals.spo2}%
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Temp</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono-tabular mt-0.5">
                    {patient.vitals.tempC}°C
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveVitals} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label htmlFor="vital-hr" className="block text-xs font-medium text-slate-700 mb-1">
                      HR (bpm)
                    </label>
                    <input
                      id="vital-hr"
                      type="number"
                      value={heartRate}
                      onChange={(e) => setHeartRate(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="vital-bp" className="block text-xs font-medium text-slate-700 mb-1">
                      BP
                    </label>
                    <input
                      id="vital-bp"
                      type="text"
                      value={bloodPressure}
                      onChange={(e) => setBloodPressure(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="vital-spo2" className="block text-xs font-medium text-slate-700 mb-1">
                      SpO2 (%)
                    </label>
                    <input
                      id="vital-spo2"
                      type="number"
                      value={spo2}
                      onChange={(e) => setSpo2(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="vital-temp" className="block text-xs font-medium text-slate-700 mb-1">
                      Temp (°C)
                    </label>
                    <input
                      id="vital-temp"
                      type="number"
                      step="0.1"
                      value={tempC}
                      onChange={(e) => setTempC(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="vital-triage" className="block text-xs font-medium text-slate-700 mb-1">
                      Acuity
                    </label>
                    <select
                      id="vital-triage"
                      value={triageLevel}
                      onChange={(e) => setTriageLevel(e.target.value as TriageLevel)}
                      className="w-full px-2 py-1.5 text-sm bg-white border border-slate-200 rounded-md"
                    >
                      <option value="Critical">Critical</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Observation">Observation</option>
                      <option value="Routine">Routine</option>
                    </select>
                  </div>
                </div>
                {vitalsError && (
                  <p className="text-xs text-[var(--cg-error)]">{vitalsError}</p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md transition-colors"
                  >
                    Save Vitals
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Clinical Notes Timeline */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                Clinical Progress Notes ({notes.length})
              </h3>
            </div>

            <form onSubmit={handleSubmitNote} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="note-author" className="block text-xs font-medium text-slate-700 mb-1">
                    Authoring Clinician
                  </label>
                  <input
                    id="note-author"
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Dr. Elena Vance"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md"
                  />
                  {noteErrors.authorName && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">{noteErrors.authorName}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="note-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Note Type
                  </label>
                  <select
                    id="note-type"
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as NoteType)}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md"
                  >
                    <option value="Progress">Progress</option>
                    <option value="Triage">Triage</option>
                    <option value="Medication">Medication</option>
                    <option value="Discharge">Discharge</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="note-content" className="block text-xs font-medium text-slate-700 mb-1">
                  Clinical Observation
                </label>
                <textarea
                  id="note-content"
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Record assessment, lab findings, or medication updates..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md"
                />
                {noteErrors.content && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">{noteErrors.content}</p>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md transition-colors"
                >
                  Add Clinical Note
                </button>
              </div>
            </form>

            {notes.length === 0 ? (
              <p className="text-xs text-slate-500">
                No clinical progress notes recorded for this patient yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {notes.map((note) => (
                  <li
                    key={note.id}
                    className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-800">
                        {note.authorName} · {note.noteType}
                      </span>
                      <span className="font-mono-tabular">{note.recordedAt}</span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{note.content}</p>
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
