import { Suspense } from "react";
import { DocumentView } from "./view";

export default function DocumentPage() {
  return (
    <Suspense fallback={null}>
      <DocumentView />
    </Suspense>
  );
}
