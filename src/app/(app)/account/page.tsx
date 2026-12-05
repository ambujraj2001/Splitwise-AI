"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { useInstallApp } from "@/components/pwa/install";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

export default function AccountPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [saved, setSaved] = useState(false);
  const [installNote, setInstallNote] = useState<string | null>(null);
  const { canPrompt, ios, standalone, promptInstall } = useInstallApp();

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      setProfile(data);
      setName(data?.full_name || "");
      setCurrency(data?.default_currency || "INR");
    }
    void load();
  }, []);

  async function save() {
    if (!profile) return;
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({ full_name: name, default_currency: currency })
      .eq("id", profile.id);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  async function install() {
    if (standalone) {
      setInstallNote("This app is already installed.");
      return;
    }
    if (canPrompt) {
      const accepted = await promptInstall();
      setInstallNote(accepted ? "Installed." : "Install was cancelled.");
      return;
    }
    setInstallNote(
      ios
        ? "Tap Share, then Add to Home Screen."
        : "Open the browser menu and choose Install app.",
    );
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      <AppHeader
        title="Account"
        right={
          <button type="button" className="split-ai-reset" onClick={() => void install()}>
            Install app
          </button>
        }
      />
      <div className="app-content px-4 py-6">
        {installNote && (
          <p className="mb-4 text-[14px] text-[var(--ink-2)]">{installNote}</p>
        )}
        <div className="mb-6 flex flex-col items-center">
          <Avatar name={name || "?"} url={profile?.avatar_url} size={80} />
          <div className="mt-2 text-sm text-[var(--sw-text-muted)]">
            {profile?.email}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <label className="text-sm font-bold">
            Full name
            <input
              className="field mt-1"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="text-sm font-bold">
            Default currency
            <select
              className="field mt-1"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {["INR", "USD", "EUR", "GBP", "CAD", "AUD"].map((c) => (
                <option key={c} value={c}>
                  {c === "INR" ? "INR (₹)" : c}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>
            {saved ? "Saved" : "Save"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void logout()}>
            Log out
          </button>
        </div>

      </div>
    </>
  );
}
