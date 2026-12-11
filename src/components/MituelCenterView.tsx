import { CheckCircle2, ExternalLink, Search, ShieldCheck, Smartphone, Wallet } from 'lucide-react';
import { useState } from 'react';
import type { MutuelStatus, MutuelSubmission } from '../types/healthcare';
import {
  computeMutuelMetrics,
  filterMutuelSubmissions,
  maskNationalId,
  MUTUEL_FEE_RWF,
} from '../utils/clinicalLogic';
import { MutuelStatusLabel } from './StatusText';

interface MituelCenterViewProps {
  submissions: MutuelSubmission[];
  onVerifySubmission: (submissionId: string) => Promise<void> | void;
  onRejectSubmission: (submissionId: string, reason: string) => Promise<void> | void;
  onMarkPaidCleared: (submissionId: string) => Promise<void> | void;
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
  onVerifySubmission,
  onRejectSubmission,
  onMarkPaidCleared,
  onOpenPublicPortal,
}: MituelCenterViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MutuelStatus | 'All'>('All');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const metrics = computeMutuelMetrics(submissions);
  const filtered = filterMutuelSubmissions(submissions, search, statusFilter);
  const postedNotices = submissions.filter((s) => s.postedNotice && s.paymentCode);

  const handleConfirmReject = async (id: string) => {
    const clean = rejectReason.trim();
    if (clean.length < 2) {
      setRejectError('Andika impamvu (nibura inyuguti 2).');
      return;
    }
    setRejectError('');
    await onRejectSubmission(id, clean);
    setRejectingId(null);
    setRejectReason('');
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Mituel Center KPI Strip */}
      <section aria-label="Mituel Center metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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
              From /rebeshaMituel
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
            onClick={onOpenPublicPortal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--cg-primary)] hover:bg-[var(--cg-primary-hover)] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open /rebeshaMituel</span>
          </button>
        </div>
      </div>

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
              <span>Submit on /rebeshaMituel</span>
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
                        {sub.patientNationalId ? `Patient: ${sub.patientNationalId}` : 'Patient: Child / No ID'}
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
                            placeholder="Reason..."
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

      {/* Posted Outdoor Notice Board (Kode Zimanitse Hanze) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Outdoor Posted Payment Board (Kode Zimanitse Hanze)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Public display board outside Mituel Center so citizens without SMS access can view their 250 RWF payment code.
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
                    <div className="text-sm font-semibold text-slate-900">{item.citizenName}</div>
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
    </div>
  );
}
