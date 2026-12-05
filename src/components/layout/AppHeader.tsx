"use client";

import Link from "next/link";
import { Settings } from "lucide-react";

export function AppHeader({
  title,
  right,
  left,
}: {
  title: string;
  right?: React.ReactNode | null;
  left?: React.ReactNode;
}) {
  return (
    <header className="app-header">
      <div className="flex min-w-0 items-center gap-2">
        {left}
        <h1 className="truncate">{title}</h1>
      </div>
      <div className="flex items-center gap-1 text-[var(--ink-2)]">
        {right === undefined ? (
          <Link
            href="/account"
            className="grid h-9 w-9 place-items-center rounded-lg hover:bg-[var(--raised)]"
            aria-label="Account"
          >
            <Settings size={18} strokeWidth={1.5} />
          </Link>
        ) : (
          right
        )}
      </div>
    </header>
  );
}
