"use client";

import { useState } from "react";
import { useInstallApp } from "@/components/pwa/install";

export function InstallPrompt() {
  const { canPrompt, ios, standalone, promptInstall } = useInstallApp();
  const [dismissed, setDismissed] = useState(false);

  if (standalone || dismissed) return null;
  if (!canPrompt && !ios) return null;

  return (
    <div className="install-banner">
      <div>
        <strong>Install Splitwise AI</strong>
        <div className="text-[12px] text-[var(--muted)]">
          {ios
            ? "Tap Share, then Add to Home Screen"
            : "Add this app to your home screen"}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {canPrompt && (
          <button
            type="button"
            className="btn btn-primary !px-3 !py-2 text-xs"
            onClick={() => void promptInstall()}
          >
            Install
          </button>
        )}
        <button
          type="button"
          className="text-xs text-[var(--muted)]"
          onClick={() => setDismissed(true)}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
