import { Suspense } from "react";
import { ExpenseDetailPage } from "./expense-detail";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading</div>}>
      <ExpenseDetailPage />
    </Suspense>
  );
}
