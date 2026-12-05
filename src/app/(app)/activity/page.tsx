"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import type { Activity, Profile } from "@/types/database";
import { formatDistanceToNow } from "date-fns";

type Row = Activity & { actor?: Profile };

export default function ActivityPage() {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from("activities")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      const actorIds = [...new Set((data ?? []).map((a) => a.actor_id))];
      const { data: profiles } = actorIds.length
        ? await supabase.from("profiles").select("*").in("id", actorIds)
        : { data: [] };
      setRows(
        ((data as Activity[]) ?? []).map((a) => ({
          ...a,
          actor: (profiles as Profile[] | null)?.find((p) => p.id === a.actor_id),
        })),
      );
    }
    void load();
  }, []);

  return (
    <>
      <AppHeader title="Activity" />
      <div className="app-content">
        {rows.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="font-bold">No recent activity</p>
            <p className="mt-1 text-sm text-[var(--sw-text-muted)]">
              Expenses, groups, and settlements will show up here.
            </p>
          </div>
        )}
        {rows.map((r) => (
          <div key={r.id} className="list-row">
            <Avatar
              name={r.actor?.full_name || "?"}
              url={r.actor?.avatar_url}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm">
                <span className="font-bold">
                  {r.actor?.full_name || "Someone"}
                </span>{" "}
                {r.summary.replace(/^Added |^Created |^Paid /, (m) =>
                  m.toLowerCase(),
                )}
              </div>
              <div className="text-xs text-[var(--sw-text-muted)]">
                {formatDistanceToNow(new Date(r.created_at), {
                  addSuffix: true,
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
