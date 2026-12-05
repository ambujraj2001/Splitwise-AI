import Link from "next/link";

export function AuthScreen({
  title,
  hint,
  hintHref,
  hintLink,
  children,
}: {
  title: string;
  hint: string;
  hintHref: string;
  hintLink: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth-screen">
      <section className="auth-aside" aria-hidden>
        <div className="text-[15px] text-[var(--ink-2)]">Splitwise</div>
        <p className="mt-4 max-w-[16ch] text-[36px] leading-[1.1] font-medium tracking-[-0.02em] text-[var(--ink)]">
          See who owes what, in rupees.
        </p>
        <div className="mt-10 w-full max-w-[320px] rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5">
          <div className="text-[13px] text-[var(--muted)]">You are owed</div>
          <div className="mt-2 tabular text-[28px] leading-none font-medium text-[var(--good)]">
            ₹1,240.00
          </div>
        </div>
      </section>
      <section className="auth-panel">
        <div className="w-full max-w-[360px]">
          <Link href="/" className="text-[15px] text-[var(--ink-2)]">
            Splitwise
          </Link>
          <h1 className="mt-6 text-[28px] leading-[1.15] font-medium text-[var(--ink)]">
            {title}
          </h1>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-[14px] text-[var(--muted)]">
            {hint}{" "}
            <Link href={hintHref} className="text-[var(--accent)]">
              {hintLink}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
