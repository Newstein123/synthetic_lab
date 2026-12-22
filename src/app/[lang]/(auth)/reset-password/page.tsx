import type { Metadata } from "next";
import { getMessages } from "@/i18n/server";
import { NewPasswordForm } from "@/components/password-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.newPasswordTitle };
}

export default function Page() {
  return <NewPasswordForm />;
}
