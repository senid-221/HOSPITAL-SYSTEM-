import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Hospital,
  Loader2,
  PhoneCall,
  Send,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AiTriageSession,
  Appointment,
  Department,
  SexOption,
  StaffMember,
} from '../types/healthcare';
import {
  matchExpertClinicians,
  validateAppointmentInput,
  validateSymptomIntakeInput,
} from '../utils/clinicalLogic';

interface AiSymptomTriageViewProps {
  sessions: AiTriageSession[];
  staff: StaffMember[];
  onAnalyzeSymptoms: (input: {
    patientName: string;
    patientAge: number;
    patientSex: SexOption;
    patientPhone: string;
    symptomsText: string;
  }) => Promise<AiTriageSession>;
  onBookPhoneConsultation: (
    apt: Omit<Appointment, 'id' | 'ownerId'> & { triageSessionId?: string },
  ) => Promise<void>;
  onNavigateAppointments: () => void;
}

export function AiSymptomTriageView({
  sessions,
  staff,
  onAnalyzeSymptoms,
  onBookPhoneConsultation,
  onNavigateAppointments,
}: AiSymptomTriageViewProps) {
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('32');
  const [patientSex, setPatientSex] = useState<SexOption>('Female');
  const [patientPhone, setPatientPhone] = useState('');
  const [symptomsText, setSymptomsText] = useState('');
  const [intakeErrors, setIntakeErrors] = useState<Record<string, string>>({});
  const [analyzeError, setAnalyzeError] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => sessions[0]?.id ?? '',
  );

  useEffect(() => {
    if (!activeSessionId && sessions.length > 0) {
      setActiveSessionId(sessions[0].id);
    }
  }, [activeSessionId, sessions]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const matchedExperts = activeSession
    ? matchExpertClinicians(staff, activeSession.recommendedDepartment)
    : staff;

  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingDate, setBookingDate] = useState('2026-12-11');
  const [bookingTime, setBookingTime] = useState('15:00');
  const [bookingErrors, setBookingErrors] = useState<Record<string, string>>({});
  const [bookingNotice, setBookingNotice] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [isBooking, setIsBooking] = useState(false);

  useEffect(() => {
    if (!activeSession) return;
    const ranked = matchExpertClinicians(staff, activeSession.recommendedDepartment);
    setSelectedDoctor(
      ranked[0]?.fullName ??
        `On-Call ${activeSession.recommendedSpecialistRole}`,
    );
    setBookingPhone(activeSession.patientPhone || '');
    setBookingNotice('');
    setBookingError('');
    setBookingErrors({});
  }, [activeSession?.id, staff]);

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyzeError('');

    const parsedAge =
      patientAge.trim() === '' ? Number.NaN : Number(patientAge);
    const validation = validateSymptomIntakeInput({
      patientName,
      patientAge: parsedAge,
      symptomsText,
      patientPhone,
    });

    if (!validation.valid) {
      setIntakeErrors(validation.errors);
      return;
    }

    setIntakeErrors({});
    setIsAnalyzing(true);
    try {
      const created = await onAnalyzeSymptoms({
        patientName: patientName.trim(),
        patientAge: Math.round(parsedAge),
        patientSex,
        patientPhone: patientPhone.replace(/\s+/g, ''),
        symptomsText: symptomsText.trim(),
      });
      setActiveSessionId(created.id);
      setPatientName('');
      setSymptomsText('');
    } catch (err) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Unable to run AI symptom assessment.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleBookPhoneCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setBookingError('');
    setBookingNotice('');

    const matchedDocObj = staff.find(
      (s) => s.fullName.toLowerCase() === selectedDoctor.trim().toLowerCase(),
    );
    const targetDept: Department =
      matchedDocObj?.department ?? activeSession.recommendedDepartment;
    const roomLabel = matchedDocObj?.extension
      ? `Phone Ext ${matchedDocObj.extension}`
      : 'Teleconsultation Line';

    const clinicalSummaryNote = `[AI Triage: ${activeSession.urgencyLevel}] ${activeSession.clinicalSummary}`.slice(
      0,
      490,
    );

    const validation = validateAppointmentInput({
      patientName: activeSession.patientName,
      clinicianName: selectedDoctor,
      scheduledDate: bookingDate,
      scheduledTime: bookingTime,
      room: roomLabel,
      notes: clinicalSummaryNote,
      consultationMode: 'Phone Call',
      patientPhone: bookingPhone,
    });

    if (!validation.valid) {
      setBookingErrors(validation.errors);
      return;
    }

    setBookingErrors({});
    setIsBooking(true);
    try {
      await onBookPhoneConsultation({
        patientName: activeSession.patientName,
        patientMrn: '',
        patientPhone: bookingPhone.replace(/\s+/g, ''),
        consultationMode: 'Phone Call',
        clinicianName: selectedDoctor.trim(),
        department: targetDept,
        appointmentType: 'Phone Consultation',
        scheduledDate: bookingDate.trim(),
        scheduledTime: bookingTime.trim(),
        room: roomLabel,
        status: 'Scheduled',
        notes: clinicalSummaryNote,
        triageSessionId: activeSession.id,
      });
      setBookingNotice(
        `Phone consultation booked with ${selectedDoctor.trim()} for ${bookingDate} at ${bookingTime}. The doctor will call ${bookingPhone.replace(/\s+/g, '')}.`,
      );
    } catch (err) {
      setBookingError(
        err instanceof Error
          ? err.message
          : 'Failed to schedule phone consultation.',
      );
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Symptom Checker + AI Assessment + Phone Doctor Booking */}
        <div className="xl:col-span-2 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AI Symptom Assessment &amp; Care Routing
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Describe patient symptoms to evaluate urgency, receive immediate self-care or hospital guidance, and book an expert doctor phone consultation.
                </p>
              </div>
              <Sparkles
                className="w-5 h-5 text-[var(--cg-primary)] shrink-0"
                aria-hidden="true"
              />
            </div>

            {analyzeError && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[var(--cg-error)]">
                {analyzeError}
              </div>
            )}

            <form
              onSubmit={(e) => void handleAnalyzeSubmit(e)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="triage-patient-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Patient Full Name *
                  </label>
                  <input
                    id="triage-patient-name"
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Claire Uwera"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  {intakeErrors.patientName && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">
                      {intakeErrors.patientName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="triage-patient-age"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Age *
                  </label>
                  <input
                    id="triage-patient-age"
                    type="number"
                    min={0}
                    max={130}
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
                  />
                  {intakeErrors.patientAge && (
                    <p className="text-xs text-[var(--cg-error)] mt-1">
                      {intakeErrors.patientAge}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="triage-patient-sex"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Sex
                  </label>
                  <select
                    id="triage-patient-sex"
                    value={patientSex}
                    onChange={(e) => setPatientSex(e.target.value as SexOption)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="triage-patient-phone"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Patient Callback Phone Number (for doctor phone consultation)
                </label>
                <input
                  id="triage-patient-phone"
                  type="tel"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  placeholder="0788123456"
                  className="w-full sm:w-72 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                {intakeErrors.patientPhone && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">
                    {intakeErrors.patientPhone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="triage-symptoms"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Describe Symptoms, Duration &amp; Severity *
                </label>
                <textarea
                  id="triage-symptoms"
                  rows={3}
                  value={symptomsText}
                  onChange={(e) => setSymptomsText(e.target.value)}
                  placeholder="Describe what you feel, how long it has lasted, fever temperature if known, and any chronic conditions..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                {intakeErrors.symptomsText && (
                  <p className="text-xs text-[var(--cg-error)] mt-1">
                    {intakeErrors.symptomsText}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <p className="text-xs text-slate-500">
                  AI provides clinical triage guidance and does not replace an emergency examination.
                </p>
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="px-4 py-2.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-50 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Analyzing Symptoms...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Analyze Symptoms with AI</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Active AI Assessment Result + Direct Phone Consultation Booking */}
          {activeSession && (
            <section
              aria-label="AI clinical assessment and doctor booking"
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
            >
              {/* Urgency / Hospital Advisory Header */}
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  activeSession.shouldGoToHospital
                    ? 'bg-red-50/70 border-red-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div
                    className={`inline-flex items-center gap-2 text-sm font-semibold ${
                      activeSession.shouldGoToHospital
                        ? 'text-[var(--cg-error)]'
                        : 'text-slate-900'
                    }`}
                  >
                    {activeSession.shouldGoToHospital ? (
                      <Hospital className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Stethoscope className="w-4 h-4 shrink-0 text-[var(--cg-primary)]" aria-hidden="true" />
                    )}
                    <span>{activeSession.urgencyLevel}</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {activeSession.clinicalSummary}
                  </p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <div className="text-xs text-slate-500">Recommended Specialty</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {activeSession.recommendedSpecialistRole}
                  </div>
                  <div className="text-xs text-[var(--cg-info)] font-medium">
                    {activeSession.recommendedDepartment}
                  </div>
                </div>
              </div>

              {/* Clinical Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Possible Considerations
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {activeSession.possibleConditions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    What To Do Now
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {activeSession.whatToDo.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--cg-error)] inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Go to Hospital If</span>
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {activeSession.warningSigns.map((flag, idx) => (
                      <li key={idx}>{flag}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Book Expert Doctor Phone Consultation */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                      <PhoneCall
                        className="w-4 h-4 text-[var(--cg-primary)]"
                        aria-hidden="true"
                      />
                      <span>Book Expert Doctor by Phone</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeSession.shouldGoToHospital
                        ? 'Proceed to the hospital immediately and optionally schedule an urgent specialist callback.'
                        : `Schedule a phone consultation so a ${activeSession.recommendedSpecialistRole} can call and treat the patient directly.`}
                    </p>
                  </div>

                  {activeSession.bookedAppointmentId && (
                    <button
                      type="button"
                      onClick={onNavigateAppointments}
                      className="text-xs font-medium text-[var(--cg-success)] inline-flex items-center gap-1.5 hover:underline"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Phone Consultation Booked · View Schedule</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {bookingNotice && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-medium text-[var(--cg-success)]">
                      {bookingNotice}
                    </p>
                    <button
                      type="button"
                      onClick={onNavigateAppointments}
                      className="text-xs font-medium text-[var(--cg-primary)] hover:underline whitespace-nowrap"
                    >
                      Open Appointments
                    </button>
                  </div>
                )}

                {bookingError && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[var(--cg-error)]">
                    {bookingError}
                  </div>
                )}

                <form
                  onSubmit={(e) => void handleBookPhoneCall(e)}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                >
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label
                      htmlFor="book-doctor-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Expert Doctor *
                    </label>
                    <input
                      id="book-doctor-select"
                      type="text"
                      list="matched-expert-doctors"
                      value={selectedDoctor}
                      onChange={(e) => setSelectedDoctor(e.target.value)}
                      placeholder="Select or enter doctor"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                    <datalist id="matched-expert-doctors">
                      {matchedExperts.map((doc) => (
                        <option key={doc.id} value={doc.fullName}>
                          {doc.department} · {doc.specialty} ({doc.shiftStatus})
                        </option>
                      ))}
                    </datalist>
                    {bookingErrors.clinicianName && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">
                        {bookingErrors.clinicianName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="book-patient-phone"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Patient Phone *
                    </label>
                    <input
                      id="book-patient-phone"
                      type="tel"
                      value={bookingPhone}
                      onChange={(e) => setBookingPhone(e.target.value)}
                      placeholder="0788123456"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
                    />
                    {bookingErrors.patientPhone && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">
                        {bookingErrors.patientPhone}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="book-date"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Date *
                      </label>
                      <input
                        id="book-date"
                        type="date"
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="book-time"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Time *
                      </label>
                      <input
                        id="book-time"
                        type="time"
                        value={bookingTime}
                        onChange={(e) => setBookingTime(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div>
                    <button
                      type="submit"
                      disabled={isBooking}
                      className="w-full px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isBooking ? 'Booking...' : 'Book Phone Consult'}
                      </span>
                    </button>
                  </div>
                </form>

                {matchedExperts.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {matchedExperts.slice(0, 4).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setSelectedDoctor(doc.fullName)}
                        className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                          selectedDoctor === doc.fullName
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {doc.fullName} · {doc.department} ({doc.shiftStatus})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Recent AI Triage History */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Saved Triage Assessments
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {sessions.length} total
            </span>
          </div>

          {sessions.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Calendar className="w-6 h-6 text-slate-300 mx-auto" aria-hidden="true" />
              <p className="text-xs text-slate-500 leading-relaxed">
                No AI symptom assessments recorded yet. Enter patient symptoms on the left to get instant triage guidance and phone consultation routing.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sessions.map((item) => {
                const selected = activeSession?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSessionId(item.id)}
                      className={`w-full text-left p-4 space-y-1.5 transition-colors ${
                        selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {item.patientName} ({item.patientAge}y)
                        </span>
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${
                            item.shouldGoToHospital
                              ? 'text-[var(--cg-error)]'
                              : 'text-[var(--cg-info)]'
                          }`}
                        >
                          {item.recommendedDepartment}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {item.symptomsText}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">{item.urgencyLevel}</span>
                        {item.bookedAppointmentId && (
                          <span className="text-[var(--cg-success)] font-medium shrink-0">
                            Booked
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
