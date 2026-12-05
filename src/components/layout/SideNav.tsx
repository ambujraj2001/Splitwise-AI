"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Plus,
  Settings,
  Sparkles,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/chat", label: "Split AI", icon: Sparkles },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/groups", label: "Groups", icon: UsersRound },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/account", label: "Account", icon: Settings },
];

export function SideNav() {
  const pathname = usePathname();

  return (
    <aside className="side-nav" aria-label="Primary">
      <div className="mb-8 flex items-center gap-2 px-3 text-[16px] font-medium text-[var(--ink)]">
        <Sparkles size={16} strokeWidth={1.75} className="text-[var(--accent)]" />
        Splitwise
      </div>
      <nav className="flex flex-col">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("side-link", active && "active")}
            >
              <Icon size={18} strokeWidth={1.5} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Link href="/add-expense" className="btn btn-primary mt-8">
        <Plus size={16} strokeWidth={1.5} />
        Add expense
      </Link>
    </aside>
  );
}
