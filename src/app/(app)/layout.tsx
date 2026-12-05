import { Suspense } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { SideNav } from "@/components/layout/SideNav";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="app-frame">
      <Suspense fallback={null}>
        <SideNav />
      </Suspense>
      <div className="app-shell">
        <InstallPrompt />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
      </div>
    </div>
  );
}
