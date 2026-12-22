import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.createAccountTitle };
}

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
