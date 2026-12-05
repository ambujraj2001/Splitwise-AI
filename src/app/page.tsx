import Link from "next/link";
import { Sparkles } from "lucide-react";

export default function HomePage() {
  return (
    <main className="app-frame min-h-dvh">
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col justify-center px-6 py-16 md:flex-row md:items-center md:gap-16">
        <div className="max-w-[28rem]">
          <div className="flex items-center gap-2 text-[15px] text-[var(--ink)]">
            <Sparkles size={16} strokeWidth={1.75} className="text-[var(--accent)]" />
            Splitwise
          </div>
          <h1 className="mt-4 text-[36px] leading-[1.08] font-medium tracking-[-0.02em] text-[var(--ink)] md:text-[48px]">
            Split the bill. See who owes what.
          </h1>
          <p className="mt-4 max-w-[36ch] text-[16px] leading-7 text-[var(--ink-2)]">
            Friends, groups and settlements in rupees. Ask in chat when you
            would rather not fill a form.
          </p>
          <div className="mt-8 flex items-center gap-4">
            <Link href="/signup" className="btn btn-primary">
              Sign up
            </Link>
            <Link href="/login" className="text-[15px] text-[var(--ink-2)]">
              Log in
            </Link>
          </div>
        </div>
        <div className="mt-12 w-full max-w-[360px] rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 md:mt-0">
          <div className="text-[13px] text-[var(--muted)]">You are owed</div>
          <div className="mt-2 text-[32px] leading-none font-medium text-[var(--good)] tabular">
            ₹1,240.00
          </div>
          <div className="mt-6 flex flex-col">
            {[
              ["Ananya", "owes you", "₹640.00"],
              ["Rahul", "you owe", "₹180.00"],
              ["Apartment", "settled", "₹0.00"],
            ].map(([name, note, amount]) => (
              <div
                key={name}
                className="flex items-center justify-between border-t border-[var(--line)] py-3 text-[14px]"
              >
                <div>
                  <div className="text-[var(--ink)]">{name}</div>
                  <div className="text-[13px] text-[var(--muted)]">{note}</div>
                </div>
                <div className="tabular text-[var(--ink)]">{amount}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
