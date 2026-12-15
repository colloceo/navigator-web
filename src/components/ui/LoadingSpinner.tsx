import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label, className = '' }: { label?: string; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-12 text-muted ${className}`}>
      <Loader2 className="h-6 w-6 animate-spin text-accent" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}
