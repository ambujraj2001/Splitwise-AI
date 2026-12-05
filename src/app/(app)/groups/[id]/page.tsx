import { Suspense } from "react";
import { GroupDetailPage } from "./group-detail";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading</div>}>
      <GroupDetailPage />
    </Suspense>
  );
}
