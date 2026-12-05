import { Suspense } from "react";
import { AddExpensePage } from "./add-expense-form";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading</div>}>
      <AddExpensePage />
    </Suspense>
  );
}
