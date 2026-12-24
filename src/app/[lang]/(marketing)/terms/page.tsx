import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).legal.terms.metaTitle };
}

export default function Page() {
  return <LegalPage doc="terms" />;
}
