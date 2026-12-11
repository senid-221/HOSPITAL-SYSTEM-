import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { verifyNationalIdApi } from '../services/apiClient';
import type {
  MutuelSubmission,
  NationalIdVerificationResult,
} from '../types/healthcare';
import {
  maskNationalId,
  MUTUEL_FEE_RWF,
  parseRwandaNationalId,
  validateMutuelSubmissionInput,
} from '../utils/clinicalLogic';
import { MutuelStatusLabel } from './StatusText';

interface MutuellePortalPageProps {
  submissions: MutuelSubmission[];
  onSubmitMutuel: (input: {
    citizenName: string;
    patientNationalId: string;
    nationalId: string;
    phoneNumber: string;
    sector: string;
    coverageYear: string;
    householdSize: number;
  }) => Promise<{
    submission: MutuelSubmission;
    verification: NationalIdVerificationResult;
  }>;
  onComplete250Payment: (
    submissionId: string,
    paymentCode?: string,
    officerOverride?: boolean,
  ) => Promise<void>;
  onNavigateDashboard: () => void;
  onOpenMutuelleCenter: () => void;
}

export function MutuellePortalPage({
  submissions,
  onSubmitMutuel,
  onComplete250Payment,
  onNavigateDashboard,
  onOpenMutuelleCenter,
}: MutuellePortalPageProps) {
  const [citizenName, setCitizenName] = useState('');
  const [patientNationalId, setPatientNationalId] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [sector, setSector] = useState('');
  const [coverageYear, setCoverageYear] = useState('2026-2027');
  const [householdSize, setHouseholdSize] = useState('4');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitNotice, setSubmitNotice] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isVerifyingId, setIsVerifyingId] = useState(false);
  const [idVerification, setIdVerification] =
    useState<NationalIdVerificationResult | null>(null);
  const [idVerificationError, setIdVerificationError] = useState('');

  const [activeId, setActiveId] = useState<string>(() => submissions[0]?.id ?? '');
  const [lookupQuery, setLookupQuery] = useState('');
  const [boardQuery, setBoardQuery] = useState('');
  const [enteredCode, setEnteredCode] = useState('');
  const [payError, setPayError] = useState('');
  const [isPaying, setIsPaying] = useState(false);

  useEffect(() => {
    if (!activeId && submissions.length > 0) {
      setActiveId(submissions[0].id);
    }
  }, [activeId, submissions]);

  const cleanHeadNid = nationalId.replace(/\s+/g, '');
  const parsedHeadNid = parseRwandaNationalId(cleanHeadNid);

  useEffect(() => {
    if (cleanHeadNid.length !== 16) {
      setIsVerifyingId(false);
      setIdVerification(null);
      setIdVerificationError('');
      return undefined;
    }

    if (!parsedHeadNid.valid) {
      setIsVerifyingId(false);
      setIdVerification(null);
      setIdVerificationError(parsedHeadNid.reason || 'Invalid Rwanda National ID.');
      return undefined;
    }

    let cancelled = false;
    setIsVerifyingId(true);
    setIdVerificationError('');

    const timer = window.setTimeout(() => {
      void verifyNationalIdApi(cleanHeadNid)
        .then((res) => {
          if (cancelled) return;
          setIdVerification(res);
          if (res.matchedSector) {
            setSector((prev) => (prev.trim() ? prev : res.matchedSector ?? ''));
          }
          if (res.matchedPhone) {
            setPhoneNumber((prev) => (prev.trim() ? prev : res.matchedPhone ?? ''));
          }
          if (res.householdSize && res.householdSize > 0) {
            setHouseholdSize((prev) =>
              prev === '4' || !prev.trim() ? String(res.householdSize) : prev,
            );
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setIdVerification(null);
          setIdVerificationError(
            err instanceof Error ? err.message : 'Unable to verify National ID.',
          );
        })
        .finally(() => {
          if (!cancelled) {
            setIsVerifyingId(false);
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cleanHeadNid, parsedHeadNid.valid, parsedHeadNid.reason]);

  const activeSubmission =
    submissions.find((s) => s.id === activeId) ?? submissions[0] ?? null;

  const smsMessages = submissions.filter((s) => s.momoSmsText.length > 0);

  const postedBoardItems = submissions.filter((s) => {
    if (!s.postedNotice || !s.paymentCode) return false;
    const q = boardQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.citizenName.toLowerCase().includes(q) ||
      s.nationalId.toLowerCase().includes(q) ||
      s.patientNationalId.toLowerCase().includes(q) ||
      s.paymentCode.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitNotice('');

    const parsedSize =
      householdSize.trim() === '' ? Number.NaN : Number(householdSize);
    const validation = validateMutuelSubmissionInput({
      citizenName,
      patientNationalId,
      nationalId,
      phoneNumber,
      sector,
      householdSize: parsedSize,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    try {
      const { submission } = await onSubmitMutuel({
        citizenName: citizenName.trim(),
        patientNationalId: patientNationalId.replace(/\s+/g, ''),
        nationalId: cleanHeadNid,
        phoneNumber: phoneNumber.replace(/\s+/g, ''),
        sector: sector.trim(),
        coverageYear,
        householdSize: Math.round(parsedSize),
      });

      setActiveId(submission.id);
      setEnteredCode(submission.paymentCode || '');
      setPayError('');
      setSubmitNotice(
        submission.autoVerified
          ? `CBHI coverage confirmed automatically for ${submission.citizenName}. Your ${MUTUEL_FEE_RWF} RWF payment code is ${submission.paymentCode}.`
          : `Submission for ${submission.citizenName} was sent to Mutuelle Center for officer verification.`,
      );
      setCitizenName('');
      setPatientNationalId('');
      setNationalId('');
      setPhoneNumber('');
      setSector('');
      setHouseholdSize('4');
      setIdVerification(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Failed to submit Mutuelle verification request.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return;
    const found = submissions.find(
      (s) =>
        s.nationalId.toLowerCase().includes(q) ||
        s.patientNationalId.toLowerCase().includes(q) ||
        s.phoneNumber.toLowerCase().includes(q) ||
        s.paymentCode.toLowerCase().includes(q) ||
        s.citizenName.toLowerCase().includes(q),
    );
    if (found) {
      setActiveId(found.id);
      setEnteredCode('');
      setPayError('');
    }
  };

  const handlePayWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmission) return;
    const cleanCode = enteredCode.trim();
    if (cleanCode !== activeSubmission.paymentCode) {
      setPayError(
        `Entered code (${cleanCode || 'empty'}) does not match issued payment code (${activeSubmission.paymentCode}).`,
      );
      return;
    }
    setPayError('');
    setIsPaying(true);
    try {
      await onComplete250Payment(activeSubmission.id, cleanCode, false);
    } catch (err) {
      setPayError(
        err instanceof Error
          ? err.message
          : 'Failed to process Mobile Money payment.',
      );
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--cg-surface)] text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateDashboard();
            }}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            <Activity className="w-5 h-5 text-[var(--cg-primary)]" aria-hidden="true" />
            <span>CareGrid Health</span>
          </a>

          <nav
            aria-label="Mutuelle portal sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#mutuelle-form"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Submit Verification
            </a>
            <a
              href="#momo-sms"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Mobile Money SMS
            </a>
            <a
              href="#posted-board"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Posted Notice Board
            </a>
            <button
              type="button"
              onClick={onOpenMutuelleCenter}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Mutuelle Center
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hospital Dashboard</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Route Bar & Lookup Search */}
        <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="text-xs font-medium text-[var(--cg-info)]">
            /mutuelle-portal · National ID Verification &amp; {MUTUEL_FEE_RWF} RWF Mobile Money Clearance
          </div>

          <form
            onSubmit={handleLookup}
            className="flex items-center gap-2 w-full sm:w-auto shrink-0"
          >
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="mutuelle-lookup" className="sr-only">
                Search Mutuelle request
              </label>
              <input
                id="mutuelle-lookup"
                type="search"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Search ID, phone, payment code..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
            >
              Look Up
            </button>
          </form>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Submission Form + Active Status & 250 RWF Payment */}
          <div className="xl:col-span-2 space-y-6">
            <section
              id="mutuelle-form"
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  1. Submit Mutuelle de Santé Verification
                </h2>
                <ShieldCheck
                  className="w-5 h-5 text-[var(--cg-primary)] shrink-0"
                  aria-hidden="true"
                />
              </div>

              {submitNotice && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[var(--cg-success)]">
                    {submitNotice}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenMutuelleCenter}
                    className="text-xs font-medium text-[var(--cg-primary)] hover:underline whitespace-nowrap"
                  >
                    View in Mutuelle Center
                  </button>
                </div>
              )}

              {submitError && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[var(--cg-error)]">
                  {submitError}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  {/* Left Stack: Patient Full Name + Patient National ID directly underneath */}
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="mutuel-name"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Patient Full Name *
                      </label>
                      <input
                        id="mutuel-name"
                        type="text"
                        value={citizenName}
                        onChange={(e) => setCitizenName(e.target.value)}
                        placeholder="e.g. Jean Claude Mugisha"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {errors.citizenName && (
                        <p className="text-xs text-[var(--cg-error)] mt-1">
                          {errors.citizenName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="mutuel-patient-nid"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Patient National ID
                      </label>
                      <input
                        id="mutuel-patient-nid"
                        type="text"
                        value={patientNationalId}
                        onChange={(e) => setPatientNationalId(e.target.value)}
                        placeholder="1200880012345678 (leave blank if minor)"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {errors.patientNationalId && (
                        <p className="text-xs text-[var(--cg-error)] mt-1">
                          {errors.patientNationalId}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Stack: Household Head National ID with Real API Auto-Verification */}
                  <div className="space-y-2">
                    <div>
                      <label
                        htmlFor="mutuel-nid"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Household Head National ID *
                      </label>
                      <input
                        id="mutuel-nid"
                        type="text"
                        value={nationalId}
                        onChange={(e) => setNationalId(e.target.value)}
                        placeholder="1199080012345678"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {errors.nationalId && (
                        <p className="text-xs text-[var(--cg-error)] mt-1">
                          {errors.nationalId}
                        </p>
                      )}
                    </div>

                    {isVerifyingId && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cg-info)]"
                      >
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Verifying National ID &amp; CBHI API...</span>
                      </div>
                    )}

                    {!isVerifyingId &&
                      cleanHeadNid.length > 0 &&
                      cleanHeadNid.length < 16 && (
                        <div className="text-xs text-slate-500 font-mono-tabular">
                          Enter all 16 digits ({cleanHeadNid.length}/16) to run live National ID &amp; CBHI lookup.
                        </div>
                      )}

                    {!isVerifyingId && idVerificationError && (
                      <div className="text-xs font-medium text-[var(--cg-error)]">
                        {idVerificationError}
                      </div>
                    )}

                    {!isVerifyingId && idVerification && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs"
                      >
                        <div
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            idVerification.cbhiVerified
                              ? 'text-[var(--cg-success)]'
                              : 'text-[var(--cg-info)]'
                          }`}
                        >
                          <CheckCircle2
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{idVerification.verificationSource}</span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">
                          {idVerification.message}
                        </p>
                        {idVerification.birthYear && idVerification.gender && (
                          <div className="text-slate-500 font-mono-tabular">
                            NIDA Parsed: Born {idVerification.birthYear} · {idVerification.gender}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="mutuel-phone"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Mobile Money Phone Number *
                    </label>
                    <input
                      id="mutuel-phone"
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0788123456"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    {errors.phoneNumber && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">
                        {errors.phoneNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mutuel-sector"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      District &amp; Sector *
                    </label>
                    <input
                      id="mutuel-sector"
                      type="text"
                      value={sector}
                      onChange={(e) => setSector(e.target.value)}
                      placeholder="Gasabo - Kimironko"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    {errors.sector && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">
                        {errors.sector}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="mutuel-year"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      CBHI Coverage Year
                    </label>
                    <select
                      id="mutuel-year"
                      value={coverageYear}
                      onChange={(e) => setCoverageYear(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="2026-2027">2026-2027</option>
                      <option value="2025-2026">2025-2026</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mutuel-household"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Household Members
                    </label>
                    <input
                      id="mutuel-household"
                      type="number"
                      min={1}
                      max={20}
                      value={householdSize}
                      onChange={(e) => setHouseholdSize(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
                    />
                    {errors.householdSize && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">
                        {errors.householdSize}
                      </p>
                    )}
                  </div>

                  <div className="sm:text-right">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isSubmitting ? 'Submitting...' : 'Submit to Mutuelle Center'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </section>

            {/* Step 2 & 3: Active Verification Tracker + 250 RWF Payment Execution */}
            {activeSubmission && (
              <section
                aria-label="Active Mutuelle status and 250 RWF payment"
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {activeSubmission.citizenName}
                    </h2>
                    <div className="text-xs text-slate-500 font-mono-tabular mt-1">
                      Head ID: {activeSubmission.nationalId} · Patient ID:{' '}
                      {activeSubmission.patientNationalId || 'Minor / Not Provided'}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                      MoMo: {activeSubmission.phoneNumber} · {activeSubmission.sector} ·{' '}
                      {activeSubmission.idVerificationSource}
                    </div>
                  </div>
                  <MutuelStatusLabel status={activeSubmission.status} />
                </div>

                {activeSubmission.status === 'Pending Verification' && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-medium text-slate-900">
                        Awaiting Hospital Mutuelle Center Verification
                      </div>
                      <p className="text-xs text-slate-600">
                        Once an officer confirms active CBHI contribution, a 250 RWF Mobile Money payment code will be delivered via SMS and posted to the outdoor board.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenMutuelleCenter}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg whitespace-nowrap shrink-0"
                    >
                      Open Mutuelle Center
                    </button>
                  </div>
                )}

                {activeSubmission.status === 'Verified - Awaiting 250 RWF' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          Mutuelle Verified — Pay {activeSubmission.feeAmountRwf} RWF Copay
                        </span>
                        <span className="text-xs font-mono-tabular font-semibold text-[var(--cg-warning)]">
                          Code: {activeSubmission.paymentCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        SMS dispatched to Mobile Money ({activeSubmission.phoneNumber}):
                      </p>
                      <div className="p-3 rounded-md bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed">
                        {activeSubmission.momoSmsText}
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => void handlePayWithCode(e)}
                      className="space-y-3 pt-1"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1">
                          <label
                            htmlFor="momo-pay-code"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Enter 250 RWF Payment Code
                          </label>
                          <input
                            id="momo-pay-code"
                            type="text"
                            value={enteredCode}
                            onChange={(e) => setEnteredCode(e.target.value)}
                            placeholder={activeSubmission.paymentCode}
                            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEnteredCode(activeSubmission.paymentCode);
                            setPayError('');
                          }}
                          className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                        >
                          Use Code ({activeSubmission.paymentCode})
                        </button>
                        <button
                          type="submit"
                          disabled={isPaying}
                          className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isPaying ? 'Processing...' : 'Pay 250 RWF via MoMo'}</span>
                        </button>
                      </div>
                      {payError && (
                        <p className="text-xs text-[var(--cg-error)]">{payError}</p>
                      )}
                    </form>
                  </div>
                )}

                {activeSubmission.status === 'Paid & Cleared' && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--cg-success)]">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>250 RWF Paid — Cleared for Clinical Consultation</span>
                      </div>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        MoMo Tx: {activeSubmission.momoTxRef} · Code:{' '}
                        {activeSubmission.paymentCode} · Paid: {activeSubmission.paidAt}
                      </p>
                    </div>
                  </div>
                )}

                {activeSubmission.status === 'Rejected' && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-sm font-semibold text-[var(--cg-error)]">
                      Mutuelle Coverage Not Confirmed
                    </div>
                    <p className="text-xs text-slate-600">
                      Reason:{' '}
                      {activeSubmission.rejectionReason ||
                        'Active CBHI contribution record was not found.'}
                    </p>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Mobile Money SMS Inbox + Outdoor Posted Notice Board */}
          <div className="space-y-6">
            <section
              id="momo-sms"
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare
                    className="w-4 h-4 text-[var(--cg-info)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-slate-900">
                    Mobile Money SMS Inbox
                  </h2>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {smsMessages.length} SMS
                </span>
              </div>

              {smsMessages.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {smsMessages.map((msg) => (
                    <li key={msg.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 font-mono-tabular">
                          {msg.phoneNumber}
                        </span>
                        <span className="text-slate-500 font-mono-tabular">
                          {msg.verifiedAt}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {msg.momoSmsText}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <MutuelStatusLabel status={msg.status} />
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(msg.id);
                            setEnteredCode(msg.paymentCode);
                            setPayError('');
                          }}
                          className="text-xs font-medium text-[var(--cg-primary)] hover:underline whitespace-nowrap"
                        >
                          Select code
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              id="posted-board"
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList
                      className="w-4 h-4 text-[var(--cg-primary)]"
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-semibold text-slate-900">
                      Posted Outdoor Payment Board
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {postedBoardItems.length} codes
                  </span>
                </div>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="posted-board-search" className="sr-only">
                    Search posted payment board
                  </label>
                  <input
                    id="posted-board-search"
                    type="search"
                    value={boardQuery}
                    onChange={(e) => setBoardQuery(e.target.value)}
                    placeholder="Search name or payment code..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {postedBoardItems.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {postedBoardItems.map((item) => (
                    <li
                      key={item.id}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {item.citizenName}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-tabular">
                          {maskNationalId(item.nationalId)} · {item.feeAmountRwf} RWF
                        </div>
                        <div className="mt-1">
                          <MutuelStatusLabel status={item.status} />
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-base font-semibold text-slate-900 font-mono-tabular">
                          {item.paymentCode}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(item.id);
                            setEnteredCode(item.paymentCode);
                            setPayError('');
                          }}
                          className="text-xs font-medium text-[var(--cg-info)] hover:underline whitespace-nowrap"
                        >
                          Select
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
