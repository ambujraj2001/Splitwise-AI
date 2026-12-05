"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Sparkles,
  Plus,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/chat", label: "Split AI", icon: Sparkles },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/groups", label: "Groups", icon: UsersRound },
  { href: "/add-expense", label: "Add", icon: Plus },
  { href: "/activity", label: "Activity", icon: Activity },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="bottom-nav" aria-label="Primary">
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("nav-item", active && "active")}
          >
            <Icon size={18} strokeWidth={1.5} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
