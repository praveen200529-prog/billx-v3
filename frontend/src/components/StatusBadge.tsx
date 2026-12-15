import { AlertCircle, CheckCircle2 } from 'lucide-react';

export function StatusBadge({ label, tone = 'slate' }: { label: string; tone?: 'slate' | 'emerald' | 'amber' | 'red' | 'blue' }) {
  const styles = {
    slate: 'bg-slate-100 text-slate-800 border-slate-300',
    emerald: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    amber: 'bg-amber-50 text-amber-900 border-amber-300',
    red: 'bg-red-50 text-red-900 border-red-300',
    blue: 'bg-blue-50 text-blue-900 border-blue-300',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${styles[tone]}`}>
      {label}
    </span>
  );
}

export function FormAlert({ type, message }: { type: 'error' | 'success'; message: string }) {
  if (!message) return null;
  const isError = type === 'error';
  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-sm font-medium ${
        isError
          ? 'bg-red-50 border-red-300 text-red-900'
          : 'bg-emerald-50 border-emerald-300 text-emerald-900'
      }`}
    >
      {isError ? (
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
      )}
      <span>{message}</span>
    </div>
  );
}
