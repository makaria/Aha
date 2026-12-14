import type { ReactNode } from "react";

export interface GameHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function GameHeader({ title, subtitle, actions }: GameHeaderProps) {
  return (
    <div className="mb-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
      <div className="text-center sm:text-left">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}
