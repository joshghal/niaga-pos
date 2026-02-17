'use client';

export function SavingOverlay({ message = 'Menyimpan...' }: { message?: string }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/60">
      <div className="flex items-center gap-2 rounded-lg border bg-card px-6 py-3 shadow-lg">
        <svg className="h-5 w-5 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <span className="text-sm font-medium">{message}</span>
      </div>
    </div>
  );
}
