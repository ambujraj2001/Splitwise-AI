"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import type { Group, GroupType } from "@/types/database";

export default function GroupsPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [mode, setMode] = useState<"create" | "join" | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<GroupType>("other");
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data: memberships } = await supabase
      .from("group_members")
      .select("groups(*)")
      .eq("user_id", user.id);
    setGroups(
      (memberships ?? [])
        .map((m) => m.groups as unknown as Group)
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  useEffect(() => {
    void load();
  }, []);

  async function createGroup() {
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !name.trim()) return;
    const { data, error: err } = await supabase
      .from("groups")
      .insert({ name: name.trim(), type, created_by: user.id })
      .select("*")
      .single();
    if (err || !data) {
      setError(err?.message || "Failed");
      return;
    }
    await supabase.from("group_members").insert({
      group_id: data.id,
      user_id: user.id,
      role: "owner",
    });
    await supabase.from("activities").insert({
      actor_id: user.id,
      type: "group_created",
      entity_type: "group",
      entity_id: data.id,
      group_id: data.id,
      summary: `Created group "${data.name}"`,
    });
    setName("");
    setMode(null);
    await load();
  }

  async function joinGroup() {
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !joinCode.trim()) return;
    const { data: group } = await supabase
      .from("groups")
      .select("id, name")
      .eq("invite_code", joinCode.trim().toLowerCase())
      .maybeSingle();
    if (!group) {
      setError("Invalid invite code");
      return;
    }
    const { error: err } = await supabase.from("group_members").insert({
      group_id: group.id,
      user_id: user.id,
      role: "member",
    });
    if (err) setError(err.message);
    else {
      setJoinCode("");
      setMode(null);
      await load();
    }
  }

  return (
    <>
      <AppHeader title="Groups" />
      <div className="app-content">
        <div className="grid grid-cols-2 gap-2 px-4 pt-4">
          <button
            type="button"
            className={mode === "create" ? "btn btn-primary" : "btn btn-secondary"}
            onClick={() => setMode((m) => (m === "create" ? null : "create"))}
          >
            Create
          </button>
          <button
            type="button"
            className={mode === "join" ? "btn btn-primary" : "btn btn-secondary"}
            onClick={() => setMode((m) => (m === "join" ? null : "join"))}
          >
            Join
          </button>
        </div>

        {mode === "create" && (
          <div className="flex flex-col gap-3 px-4 py-4">
            <input
              className="field"
              placeholder="Group name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <select
              className="field"
              value={type}
              onChange={(e) => setType(e.target.value as GroupType)}
            >
              <option value="home">Home</option>
              <option value="trip">Trip</option>
              <option value="couple">Couple</option>
              <option value="other">Other</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={() => void createGroup()}>
              Create group
            </button>
          </div>
        )}

        {mode === "join" && (
          <div className="flex flex-col gap-3 px-4 py-4">
            <input
              className="field"
              placeholder="Invite code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
            />
            <button type="button" className="btn btn-primary" onClick={() => void joinGroup()}>
              Join group
            </button>
          </div>
        )}

        {error && (
          <p className="px-4 pb-2 text-[14px] text-[var(--danger)]">{error}</p>
        )}

        <div className="section-label">Your groups</div>
        {groups.length === 0 && (
          <div className="px-6 py-10 text-center">
            <p className="font-bold">No groups yet</p>
            <p className="mt-1 text-sm text-[var(--sw-text-muted)]">
              Create a trip, home, or couple group to share expenses.
            </p>
          </div>
        )}
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className="list-row">
            <Avatar
              name={g.name}
              url={g.avatar_url}
              peers={groups.map((x) => x.name)}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{g.name}</div>
              <div className="text-xs capitalize text-[var(--sw-text-muted)]">
                {g.type}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
