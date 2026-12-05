import { Suspense } from "react";
import { LoginPage } from "./login-form";

export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="auth-screen">
          <section className="auth-panel text-[14px] text-[var(--muted)]">
            Loading
          </section>
        </main>
      }
    >
      <LoginPage />
    </Suspense>
  );
}
