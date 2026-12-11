import { AlertTriangle, CheckCircle2, Clock, MinusCircle, ShieldAlert } from 'lucide-react';
import type {
  AppointmentStatus,
  BedStatus,
  MutuelStatus,
  PatientStatus,
  ShiftStatus,
  TriageLevel,
} from '../types/healthcare';

export function TriageLabel({ level }: { level: TriageLevel }) {
  const styles: Record<TriageLevel, string> = {
    Critical: 'text-[var(--cg-error)] font-semibold',
    Urgent: 'text-[var(--cg-warning)] font-semibold',
    Observation: 'text-[var(--cg-info)] font-medium',
    Routine: 'text-slate-600 font-medium',
  };

  const Icon =
    level === 'Critical'
      ? ShieldAlert
      : level === 'Urgent'
        ? AlertTriangle
        : level === 'Observation'
          ? Clock
          : CheckCircle2;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${styles[level]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{level}</span>
    </span>
  );
}

export function PatientStatusLabel({ status }: { status: PatientStatus }) {
  const styles: Record<PatientStatus, string> = {
    Admitted: 'text-slate-900 font-medium',
    Emergency: 'text-[var(--cg-error)] font-semibold',
    Outpatient: 'text-[var(--cg-info)] font-medium',
    Discharged: 'text-slate-500 font-normal',
  };

  return (
    <span className={`text-xs whitespace-nowrap ${styles[status]}`}>
      {status}
    </span>
  );
}

export function BedStatusLabel({ status }: { status: BedStatus }) {
  const styles: Record<BedStatus, string> = {
    Available: 'text-[var(--cg-success)] font-medium',
    Occupied: 'text-slate-900 font-medium',
    Cleaning: 'text-[var(--cg-warning)] font-medium',
  };

  const Icon =
    status === 'Available'
      ? CheckCircle2
      : status === 'Cleaning'
        ? Clock
        : MinusCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${styles[status]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function AppointmentStatusLabel({ status }: { status: AppointmentStatus }) {
  const styles: Record<AppointmentStatus, string> = {
    Scheduled: 'text-slate-700 font-medium',
    'Checked In': 'text-[var(--cg-info)] font-semibold',
    'In Consultation': 'text-[var(--cg-warning)] font-semibold',
    Completed: 'text-[var(--cg-success)] font-medium',
    Cancelled: 'text-slate-500 font-normal line-through',
  };

  return (
    <span className={`text-xs whitespace-nowrap ${styles[status]}`}>
      {status}
    </span>
  );
}

export function ShiftStatusLabel({ status }: { status: ShiftStatus }) {
  const styles: Record<ShiftStatus, string> = {
    'On Duty': 'text-[var(--cg-success)] font-medium',
    'In Surgery': 'text-[var(--cg-warning)] font-medium',
    'On Call': 'text-[var(--cg-info)] font-medium',
    'Off Duty': 'text-slate-500 font-normal',
  };

  return (
    <span className={`text-xs whitespace-nowrap ${styles[status]}`}>
      {status}
    </span>
  );
}

export function MutuelStatusLabel({ status }: { status: MutuelStatus }) {
  const styles: Record<MutuelStatus, string> = {
    'Pending Verification': 'text-[var(--cg-info)] font-medium',
    'Verified - Awaiting 250 RWF': 'text-[var(--cg-warning)] font-semibold',
    'Paid & Cleared': 'text-[var(--cg-success)] font-semibold',
    Rejected: 'text-[var(--cg-error)] font-medium',
  };

  const Icon =
    status === 'Paid & Cleared'
      ? CheckCircle2
      : status === 'Verified - Awaiting 250 RWF'
        ? AlertTriangle
        : status === 'Rejected'
          ? MinusCircle
          : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${styles[status]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
