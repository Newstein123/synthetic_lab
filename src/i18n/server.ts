import "server-only";
import { lang } from "next/root-params";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { messagesFor } from "./messages";

/** The UI language of the current request (from the [lang] root segment). */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Dictionary for the current request, for Server Components. */
export async function getMessages() {
  return messagesFor(await getLocale());
}
