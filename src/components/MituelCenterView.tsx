import {
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  CbhiHouseholdRecord,
  MutuelStatus,
  MutuelSubmission,
} from '../types/healthcare';
import {
  computeMutuelMetrics,
  filterMutuelSubmissions,
  maskNationalId,
  MUTUEL_FEE_RWF,
  parseRwandaNationalId,
  RWANDA_PHONE_PATTERN,
} from '../utils/clinicalLogic';
import { MutuelStatusLabel } from './StatusText';

interface MituelCenterViewProps {
  submissions: MutuelSubmission[];
  cbhiRegistry: CbhiHouseholdRecord[];
  onVerifySubmission: (submissionId: string) => Promise<void> | void;
  onRejectSubmission: (submissionId: string, reason: string) => Promise<void> | void;
  onMarkPaidCleared: (submissionId: string) => Promise<void> | void;
  onEnrollCbhiHousehold: (input: {
    headNationalId: string;
    headFullName: string;
    sector: string;
    phoneNumber: string;
    coverageYear: string;
    householdSize: number;
    mutuelPaid: boolean;
  }) => Promise<CbhiHouseholdRecord>;
  onOpenPublicPortal: () => void;
}

const STATUS_TABS: Array<MutuelStatus | 'All'> = [
  'All',
  'Pending Verification',
  'Verified - Awaiting 250 RWF',
  'Paid & Cleared',
  'Rejected',
];

export function MituelCenterView({
  submissions,
  cbhiRegistry,
  onVerifySubmission,
  onRejectSubmission,
  onMarkPaidCleared,
  onEnrollCbhiHousehold,
  onOpenPublicPortal,
}: MituelCenterViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MutuelStatus | 'All'>('All');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [headNationalId, setHeadNationalId] = useState('');
  const [headFullName, setHeadFullName] = useState('');
  const [sector, setSector] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [coverageYear, setCoverageYear] = useState('2026-2027');
  const [householdSize, setHouseholdSize] = useState('4');
  const [mutuelPaid, setMutuelPaid] = useState(true);
  const [enrollError, setEnrollError] = useState('');
  const [enrollSaving, setEnrollSaving] = useState(false);

  const metrics = computeMutuelMetrics(submissions);
  const filtered = filterMutuelSubmissions(submissions, search, statusFilter);
  const postedNotices = submissions.filter((s) => s.postedNotice && s.paymentCode);

  const handleConfirmReject = async (id: string) => {
    const clean = rejectReason.trim();
    if (clean.length < 2) {
      setRejectError('Enter rejection reason (minimum 2 characters).');
      return;
    }
    setRejectError('');
    await onRejectSubmission(id, clean);
    setRejectingId(null);
    setRejectReason('');
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError('');
    const parsedNid = parseRwandaNationalId(headNationalId);
    if (!parsedNid.valid) {
      setEnrollError(parsedNid.reason || 'Invalid Household Head National ID.');
      return;
    }
    const cleanPhone = phoneNumber.replace(/\s+/g, '');
    if (!RWANDA_PHONE_PATTERN.test(cleanPhone)) {
      setEnrollError(
        'Mobile Money phone must be a 10-digit Rwanda number starting with 078, 079, 072, or 073.',
      );
      return;
    }
    if (headFullName.trim().length < 2 || sector.trim().length < 2) {
      setEnrollError('Household head name and sector are required.');
      return;
    }

    setEnrollSaving(true);
    try {
      await onEnrollCbhiHousehold({
        headNationalId: parsedNid.normalized,
        headFullName: headFullName.trim(),
        sector: sector.trim(),
        phoneNumber: cleanPhone,
        coverageYear,
        householdSize: Math.max(1, Math.min(20, Math.round(Number(householdSize) || 1))),
        mutuelPaid,
      });
      setHeadNationalId('');
      setHeadFullName('');
      setSector('');
      setPhoneNumber('');
      setHouseholdSize('4');
      setMutuelPaid(true);
      setEnrollOpen(false);
    } catch (err) {
      setEnrollError(
        err instanceof Error ? err.message : 'Failed to enroll CBHI household.',
      );
    } finally {
      setEnrollSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Mutuelle Center KPI Strip */}
      <section
        aria-label="Mutuelle Center metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mutuelle Submissions</span>
            <ShieldCheck className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.totalSubmissions}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {cbhiRegistry.length} CBHI households
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Pending Verification</span>
            <Search className="w-4 h-4 text-[var(--cg-info)]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.pendingCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              Awaiting officer check
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Awaiting 250 RWF MoMo</span>
            <Smartphone className="w-4 h-4 text-[var(--cg-warning)]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.awaitingPaymentCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              SMS &amp; board codes active
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">250 RWF Collected</span>
            <Wallet className="w-4 h-4 text-[var(--cg-success)]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums font-display">
              {metrics.collectedRwf.toLocaleString()}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              RWF · {metrics.paidClearedCount} cleared
            </span>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="mituel-search" className="sr-only">
              Search Mutuelle submissions
            </label>
            <input
              id="mituel-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, phone, code..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setEnrollOpen((prev) => !prev)}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Enroll CBHI Household</span>
          </button>

          <button
            type="button"
            onClick={onOpenPublicPortal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open /mutuelle-portal</span>
          </button>
        </div>
      </div>

      {/* CBHI Household Registry Enrollment Form */}
      {enrollOpen && (
        <section
          aria-label="Enroll CBHI household"
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Enroll CBHI Household in Verification Registry
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Registered households with active contributions are verified automatically when submitting a 16-digit Rwanda National ID.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnrollOpen(false)}
              aria-label="Close enrollment form"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {enrollError && (
            <p className="text-xs font-medium text-[var(--cg-error)]">{enrollError}</p>
          )}

          <form onSubmit={(e) => void handleEnrollSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="cbhi-nid" className="block text-xs font-medium text-slate-700 mb-1">
                Household Head National ID *
              </label>
              <input
                id="cbhi-nid"
                type="text"
                value={headNationalId}
                onChange={(e) => setHeadNationalId(e.target.value)}
                placeholder="1199080012345678"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>

            <div>
              <label htmlFor="cbhi-name" className="block text-xs font-medium text-slate-700 mb-1">
                Household Head Full Name *
              </label>
              <input
                id="cbhi-name"
                type="text"
                value={headFullName}
                onChange={(e) => setHeadFullName(e.target.value)}
                placeholder="e.g. Jean Bosco Habimana"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="cbhi-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Mobile Money Phone *
              </label>
              <input
                id="cbhi-phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="0788123456"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>

            <div>
              <label htmlFor="cbhi-sector" className="block text-xs font-medium text-slate-700 mb-1">
                District &amp; Sector *
              </label>
              <input
                id="cbhi-sector"
                type="text"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                placeholder="Gasabo - Kimironko"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cbhi-year" className="block text-xs font-medium text-slate-700 mb-1">
                  Coverage Year
                </label>
                <select
                  id="cbhi-year"
                  value={coverageYear}
                  onChange={(e) => setCoverageYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="2026-2027">2026-2027</option>
                  <option value="2025-2026">2025-2026</option>
                </select>
              </div>
              <div>
                <label htmlFor="cbhi-size" className="block text-xs font-medium text-slate-700 mb-1">
                  Members
                </label>
                <input
                  id="cbhi-size"
                  type="number"
                  min={1}
                  max={20}
                  value={householdSize}
                  onChange={(e) => setHouseholdSize(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mutuelPaid}
                  onChange={(e) => setMutuelPaid(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>CBHI Contribution Active</span>
              </label>

              <button
                type="submit"
                disabled={enrollSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] disabled:opacity-50 rounded-lg whitespace-nowrap"
              >
                {enrollSaving ? 'Saving...' : 'Save Household'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Verification Queue Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Mutuelle Verification &amp; {MUTUEL_FEE_RWF} RWF Clearance Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify CBHI payment to issue a 250 RWF Mobile Money SMS code and post it on the outdoor notice board.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} of {submissions.length} records
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No Mutuelle submissions match your active filter.
            </p>
            <button
              type="button"
              onClick={onOpenPublicPortal}
              className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Submit on /mutuelle-portal</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-2.5">Applicant</th>
                  <th className="py-2.5 px-2.5">Head &amp; Patient ID</th>
                  <th className="py-2.5 px-2.5">MoMo</th>
                  <th className="py-2.5 px-2.5">Status</th>
                  <th className="py-2.5 px-2.5">250 RWF Code</th>
                  <th className="py-2.5 px-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{sub.citizenName}</div>
                      <div className="text-xs text-slate-500">
                        {sub.sector} · {sub.householdSize} mbrs
                      </div>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div className="font-mono-tabular text-xs font-medium text-slate-900">
                        Head: {sub.nationalId}
                      </div>
                      <div className="font-mono-tabular text-xs text-slate-500">
                        {sub.patientNationalId
                          ? `Patient: ${sub.patientNationalId}`
                          : 'Patient: Minor / No ID'}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                      {sub.phoneNumber}
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <MutuelStatusLabel status={sub.status} />
                      {sub.status === 'Rejected' && sub.rejectionReason && (
                        <div className="text-xs text-[var(--cg-error)] mt-0.5 max-w-[160px] truncate">
                          {sub.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      {sub.paymentCode ? (
                        <div>
                          <div className="font-mono-tabular text-sm font-semibold text-slate-900">
                            {sub.paymentCode}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-tabular">
                            {sub.momoTxRef ? sub.momoTxRef : `*182*8*1*${sub.paymentCode}*250#`}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">Not issued</span>
                      )}
                    </td>
                    <td className="py-3 px-2.5 text-right whitespace-nowrap">
                      {sub.status === 'Pending Verification' && rejectingId !== sub.id && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void onVerifySubmission(sub.id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-md transition-colors whitespace-nowrap"
                          >
                            Verify &amp; Send
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(sub.id);
                              setRejectReason('CBHI payment not found');
                              setRejectError('');
                            }}
                            className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-[var(--cg-error)] whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {sub.status === 'Pending Verification' && rejectingId === sub.id && (
                        <div className="inline-flex items-center gap-1.5">
                          <label htmlFor={`reject-${sub.id}`} className="sr-only">
                            Rejection reason for {sub.citizenName}
                          </label>
                          <input
                            id={`reject-${sub.id}`}
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Enter reason..."
                            className="w-32 px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleConfirmReject(sub.id)}
                            className="px-2 py-1 text-xs font-medium text-white bg-[var(--cg-error)] rounded-md"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectError('');
                            }}
                            className="px-1.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {sub.status === 'Verified - Awaiting 250 RWF' && (
                        <button
                          type="button"
                          onClick={() => void onMarkPaidCleared(sub.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[var(--cg-success)] hover:opacity-90 rounded-md transition-opacity whitespace-nowrap"
                        >
                          Mark Paid
                        </button>
                      )}

                      {sub.status === 'Paid & Cleared' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--cg-success)]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cleared {sub.paidAt}</span>
                        </span>
                      )}

                      {sub.status === 'Rejected' && (
                        <span className="text-xs text-slate-500">Closed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rejectError && (
              <p className="px-5 py-2 text-xs text-[var(--cg-error)] border-t border-slate-100">
                {rejectError}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Posted Outdoor Notice Board */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Outdoor Posted Payment Board
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Public display board outside Mutuelle Center so patients without SMS access can view their 250 RWF payment code.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
            {postedNotices.length} posted codes
          </span>
        </div>

        {postedNotices.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No payment codes posted outside yet. Verify a pending Mutuelle submission above to post its code.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">
            {postedNotices.map((item) => (
              <article
                key={item.id}
                className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-2.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">
                      {item.citizenName}
                    </div>
                    <MutuelStatusLabel status={item.status} />
                  </div>
                  <div className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap">
                    ID: {maskNationalId(item.nationalId)}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">Payment Code</div>
                    <div className="text-lg font-semibold text-slate-900 font-mono-tabular">
                      {item.paymentCode}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Fee</div>
                    <div className="text-sm font-semibold text-slate-900 font-mono-tabular">
                      {item.feeAmountRwf} RWF
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 font-mono-tabular">
                  MoMo USSD: *182*8*1*{item.paymentCode}*{item.feeAmountRwf}#
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Enrolled CBHI Registry Directory */}
      {cbhiRegistry.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--cg-primary)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Registered CBHI Households ({cbhiRegistry.length})
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Used by live National ID auto-verification
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-4">Household Head</th>
                  <th className="py-2.5 px-4">Head National ID</th>
                  <th className="py-2.5 px-4">Sector</th>
                  <th className="py-2.5 px-4">Phone</th>
                  <th className="py-2.5 px-4">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {cbhiRegistry.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {row.headFullName} ({row.householdSize} mbrs)
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-700">
                      {row.headNationalId}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{row.sector}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-700">
                      {row.phoneNumber}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium">
                      <span
                        className={
                          row.mutuelPaid
                            ? 'text-[var(--cg-success)]'
                            : 'text-[var(--cg-warning)]'
                        }
                      >
                        {row.coverageYear} · {row.mutuelPaid ? 'Active' : 'Unpaid'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
