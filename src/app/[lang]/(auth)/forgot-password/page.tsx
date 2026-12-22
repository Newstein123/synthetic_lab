import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/password-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.resetTitle };
}

export default function Page() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}
