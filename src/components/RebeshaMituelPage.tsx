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
import type { MutuelSubmission } from '../types/healthcare';
import {
  autoVerifyMutuelByHeadNid,
  maskNationalId,
  MUTUEL_FEE_RWF,
  validateMutuelSubmissionInput,
} from '../utils/clinicalLogic';
import { MutuelStatusLabel } from './StatusText';

interface RebeshaMituelPageProps {
  submissions: MutuelSubmission[];
  onSubmitMutuel: (input: {
    citizenName: string;
    patientNationalId: string;
    nationalId: string;
    phoneNumber: string;
    sector: string;
    coverageYear: string;
    householdSize: number;
    autoVerified: boolean;
  }) => Promise<MutuelSubmission>;
  onComplete250Payment: (submissionId: string) => Promise<void> | void;
  onNavigateDashboard: () => void;
  onOpenMituelCenter: () => void;
}

export function RebeshaMituelPage({
  submissions,
  onSubmitMutuel,
  onComplete250Payment,
  onNavigateDashboard,
  onOpenMituelCenter,
}: RebeshaMituelPageProps) {
  const [citizenName, setCitizenName] = useState('');
  const [patientNationalId, setPatientNationalId] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [sector, setSector] = useState('');
  const [coverageYear, setCoverageYear] = useState('2026-2027');
  const [householdSize, setHouseholdSize] = useState('4');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitNotice, setSubmitNotice] = useState('');
  const [isAutoVerifying, setIsAutoVerifying] = useState(false);

  const [activeId, setActiveId] = useState<string>(() => submissions[0]?.id ?? '');
  const [lookupQuery, setLookupQuery] = useState('');
  const [boardQuery, setBoardQuery] = useState('');
  const [enteredCode, setEnteredCode] = useState('');
  const [payError, setPayError] = useState('');

  useEffect(() => {
    if (!activeId && submissions.length > 0) {
      setActiveId(submissions[0].id);
    }
  }, [activeId, submissions]);

  const autoVerifyResult = autoVerifyMutuelByHeadNid(nationalId, submissions);

  useEffect(() => {
    const clean = nationalId.replace(/\s+/g, '');
    if (clean.length === 16) {
      setIsAutoVerifying(true);
      const timer = window.setTimeout(() => {
        setIsAutoVerifying(false);
        const res = autoVerifyMutuelByHeadNid(clean, submissions);
        if (res.matchedSector) {
          setSector((prev) => (prev.trim() ? prev : res.matchedSector ?? ''));
        }
        if (res.matchedPhone) {
          setPhoneNumber((prev) => (prev.trim() ? prev : res.matchedPhone ?? ''));
        }
      }, 220);
      return () => window.clearTimeout(timer);
    }
    setIsAutoVerifying(false);
    return undefined;
  }, [nationalId, submissions]);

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
    const parsedSize = householdSize.trim() === '' ? Number.NaN : Number(householdSize);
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
    const verifyStatus = autoVerifyMutuelByHeadNid(nationalId, submissions);
    const created = await onSubmitMutuel({
      citizenName: citizenName.trim(),
      patientNationalId: patientNationalId.replace(/\s+/g, ''),
      nationalId: nationalId.replace(/\s+/g, ''),
      phoneNumber: phoneNumber.replace(/\s+/g, ''),
      sector: sector.trim(),
      coverageYear,
      householdSize: Math.round(parsedSize),
      autoVerified: verifyStatus.autoVerified,
    });

    setActiveId(created.id);
    setEnteredCode(created.paymentCode || '');
    setPayError('');
    setSubmitNotice(
      created.autoVerified
        ? `Mutuelle ya ${created.citizenName} yemejwe mu buryo bwikora (Auto-verified). Kode yo kwishyura ${MUTUEL_FEE_RWF} RWF ni ${created.paymentCode}.`
        : `Ubusabe bwa ${created.citizenName} bwoherejwe muri Mituel Center kugira ngo bwemezwe.`,
    );
    setCitizenName('');
    setPatientNationalId('');
    setNationalId('');
    setPhoneNumber('');
    setSector('');
    setHouseholdSize('4');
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
        `Kode wanditse (${cleanCode || 'ubusa'}) ntihura na kode yatanzwe (${activeSubmission.paymentCode}).`,
      );
      return;
    }
    setPayError('');
    await onComplete250Payment(activeSubmission.id);
  };

  return (
    <div className="min-h-screen bg-[var(--cg-surface)] text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar */}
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

          <nav aria-label="Mutuelle verification sections" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#rebesha-form" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Ohereza Mutuelle
            </a>
            <a href="#momo-sms" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Message ya MoMo
            </a>
            <a href="#posted-board" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Kode Zimanitse Hanze
            </a>
            <button
              type="button"
              onClick={onOpenMituelCenter}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Mituel Center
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
            /rebeshaMituel · CBHI Verification &amp; {MUTUEL_FEE_RWF} RWF Mobile Money Clearance
          </div>

          <form onSubmit={handleLookup} className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="rebesha-lookup" className="sr-only">
                Shakisha ubusabe bwawe
              </label>
              <input
                id="rebesha-lookup"
                type="search"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Shakisha ID, telefoni, kode..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
            >
              Reba Ubusabe
            </button>
          </form>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Submission Form + Active Verification & 250 RWF Payment */}
          <div className="xl:col-span-2 space-y-6">
            {/* Step 1: Submit Mutuelle Payment Info */}
            <section id="rebesha-form" className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  1. Ohereza ko Wishyuye Mutuelle muri System
                </h2>
                <ShieldCheck className="w-5 h-5 text-[var(--cg-primary)] shrink-0" aria-hidden="true" />
              </div>

              {submitNotice && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[var(--cg-success)]">{submitNotice}</p>
                  <button
                    type="button"
                    onClick={onOpenMituelCenter}
                    className="text-xs font-medium text-[var(--cg-primary)] hover:underline whitespace-nowrap"
                  >
                    Reba muri Mituel Center
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  {/* Left Stack: Patient Full Name + Patient National ID directly underneath */}
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="mutuel-name" className="block text-xs font-medium text-slate-700 mb-1">
                        Amazina Yose (Full Name) *
                      </label>
                      <input
                        id="mutuel-name"
                        type="text"
                        value={citizenName}
                        onChange={(e) => setCitizenName(e.target.value)}
                        placeholder="urugero: Jean Claude Mugisha"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {errors.citizenName && (
                        <p className="text-xs text-[var(--cg-error)] mt-1">{errors.citizenName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="mutuel-patient-nid" className="block text-xs font-medium text-slate-700 mb-1">
                        Nimero y’Indangamuntu (National ID) y&apos;umurwayi
                      </label>
                      <input
                        id="mutuel-patient-nid"
                        type="text"
                        value={patientNationalId}
                        onChange={(e) => setPatientNationalId(e.target.value)}
                        placeholder="1200880012345678 (cyangwa ubusa ku mwana)"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {errors.patientNationalId && (
                        <p className="text-xs text-[var(--cg-error)] mt-1">{errors.patientNationalId}</p>
                      )}
                    </div>
                  </div>

                  {/* Right Stack: Household Head National ID with Instant Auto-Verifying */}
                  <div className="space-y-2">
                    <div>
                      <label htmlFor="mutuel-nid" className="block text-xs font-medium text-slate-700 mb-1">
                        Nimero y’Indangamuntu (National ID) y&apos;uhagarariye urugo *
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
                        <p className="text-xs text-[var(--cg-error)] mt-1">{errors.nationalId}</p>
                      )}
                    </div>

                    {/* Live Auto-Verifying Status Feedback */}
                    {isAutoVerifying && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cg-info)]"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Auto verifying...</span>
                      </div>
                    )}

                    {!isAutoVerifying && autoVerifyResult.state === 'incomplete' && (
                      <div className="text-xs text-slate-500 font-mono-tabular">
                        {autoVerifyResult.message}
                      </div>
                    )}

                    {!isAutoVerifying && autoVerifyResult.state === 'verified' && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-xs font-medium text-[var(--cg-success)]"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{autoVerifyResult.message}</span>
                      </div>
                    )}

                    {!isAutoVerifying &&
                      (autoVerifyResult.state === 'invalid' || autoVerifyResult.state === 'unverified') && (
                        <div className="text-xs font-medium text-[var(--cg-error)]">
                          {autoVerifyResult.message}
                        </div>
                      )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="mutuel-phone" className="block text-xs font-medium text-slate-700 mb-1">
                      Telefoni ya Mobile Money *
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
                      <p className="text-xs text-[var(--cg-error)] mt-1">{errors.phoneNumber}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mutuel-sector" className="block text-xs font-medium text-slate-700 mb-1">
                      Akarere &amp; Umurenge *
                    </label>
                    <input
                      id="mutuel-sector"
                      type="text"
                      value={sector}
                      onChange={(e) => setSector(e.target.value)}
                      placeholder="Gasabo · Kimironko"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    {errors.sector && (
                      <p className="text-xs text-[var(--cg-error)] mt-1">{errors.sector}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label htmlFor="mutuel-year" className="block text-xs font-medium text-slate-700 mb-1">
                      Umwaka wa Mutuelle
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
                    <label htmlFor="mutuel-household" className="block text-xs font-medium text-slate-700 mb-1">
                      Abagize Umuryango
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
                      <p className="text-xs text-[var(--cg-error)] mt-1">{errors.householdSize}</p>
                    )}
                  </div>

                  <div className="sm:text-right">
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ohereza muri Mituel Center</span>
                    </button>
                  </div>
                </div>
              </form>
            </section>

            {/* Step 2 & 3: Active Verification Tracker + 250 RWF Payment Execution */}
            {activeSubmission && (
              <section aria-label="Active Mutuelle status and 250 RWF payment" className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {activeSubmission.citizenName}
                    </h2>
                    <div className="text-xs text-slate-500 font-mono-tabular mt-1">
                      Head ID: {activeSubmission.nationalId} · Patient ID: {activeSubmission.patientNationalId || 'Umwana / Nta ID'}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                      MoMo: {activeSubmission.phoneNumber} · {activeSubmission.sector}
                    </div>
                  </div>
                  <MutuelStatusLabel status={activeSubmission.status} />
                </div>

                {activeSubmission.status === 'Pending Verification' && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-medium text-slate-900">
                        Bitegereje kwemezwa na Mituel Center y’ibitaro
                      </div>
                      <p className="text-xs text-slate-600">
                        Umukozi wa Mituel Center namara kwemeza ko wishyuye Mutuelle, urabona ubutumwa bwa Mobile Money bwo kwishyura 250 RWF burimo kode.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenMituelCenter}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg whitespace-nowrap shrink-0"
                    >
                      Open Mituel Center
                    </button>
                  </div>
                )}

                {activeSubmission.status === 'Verified - Awaiting 250 RWF' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          Mutuelle yemejwe — Ishyura {activeSubmission.feeAmountRwf} RWF
                        </span>
                        <span className="text-xs font-mono-tabular font-semibold text-[var(--cg-warning)]">
                          Kode: {activeSubmission.paymentCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Ubutumwa bwoherejwe kuri Mobile Money ({activeSubmission.phoneNumber}):
                      </p>
                      <div className="p-3 rounded-md bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed">
                        {activeSubmission.momoSmsText}
                      </div>
                    </div>

                    <form onSubmit={handlePayWithCode} className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1">
                          <label htmlFor="momo-pay-code" className="block text-xs font-medium text-slate-700 mb-1">
                            Injiza Kode yo kwishyura 250 RWF (cyangwa iyirebe hanze ku kibaho)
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
                          Uzuza kode ({activeSubmission.paymentCode})
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ishyura 250 RWF kuri MoMo</span>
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
                        <span>250 RWF Yishyuwe Neza — Wemerewe Kwakirwa kwa Muganga</span>
                      </div>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        MoMo Tx: {activeSubmission.momoTxRef} · Kode: {activeSubmission.paymentCode} · Yishyuwe: {activeSubmission.paidAt}
                      </p>
                    </div>
                  </div>
                )}

                {activeSubmission.status === 'Rejected' && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-sm font-semibold text-[var(--cg-error)]">
                      Mutuelle ntiyemejwe na Mituel Center
                    </div>
                    <p className="text-xs text-slate-600">
                      Impamvu: {activeSubmission.rejectionReason || 'Amakuru yo kwishyura ntabwo aboneka.'}
                    </p>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Mobile Money SMS Inbox + Outdoor Posted Notice Board */}
          <div className="space-y-6">
            {/* Mobile Money Message Box */}
            <section id="momo-sms" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--cg-info)]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Message ya Mobile Money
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
                          Fungura iyi kode
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Posted Outdoor Notice Board */}
            <section id="posted-board" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[var(--cg-primary)]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Kode Zimanitse Hanze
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
                    Shakisha kode imanitse hanze
                  </label>
                  <input
                    id="posted-board-search"
                    type="search"
                    value={boardQuery}
                    onChange={(e) => setBoardQuery(e.target.value)}
                    placeholder="Shakisha izina cyangwa kode..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {postedBoardItems.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {postedBoardItems.map((item) => (
                    <li key={item.id} className="p-4 flex items-center justify-between gap-3">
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
                          Hitamo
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
