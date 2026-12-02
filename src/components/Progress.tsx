/** Progress for a batch review: fills as each message's review streams back. */
export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div role="status" aria-live="polite" className="w-full">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-neutral-900">Checking messages…</span>
        <span className="text-xs text-neutral-500 tabular-nums">
          {done} of {total}
        </span>
      </div>
      <div
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="h-full rounded-full bg-neutral-900 transition-[width] duration-300 ease-out" style={{ width: `${Math.max(pct, 3)}%` }} />
      </div>
    </div>
  );
}
