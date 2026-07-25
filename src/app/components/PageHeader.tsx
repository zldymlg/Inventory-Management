import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] bg-white px-4 py-2.5 sm:px-6">
      <div>
        <h1 className="text-[18px] font-semibold text-[#111111]">{title}</h1>
        {subtitle && (
          <p className="text-[12px] text-[var(--muted-foreground)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </header>
  );
}
