import { Suspense } from "react";
import { SettlePage } from "./settle-form";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading</div>}>
      <SettlePage />
    </Suspense>
  );
}
