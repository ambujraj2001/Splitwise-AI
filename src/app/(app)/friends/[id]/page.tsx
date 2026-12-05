import { Suspense } from "react";
import { FriendDetailPage } from "./friend-detail";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading</div>}>
      <FriendDetailPage />
    </Suspense>
  );
}
