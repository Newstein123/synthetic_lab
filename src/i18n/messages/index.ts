import type { Locale } from "../config";
import en from "./en";
import ja from "./ja";

export type Messages = typeof en;

const MESSAGES: Record<Locale, Messages> = { en, ja };

export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale];
}
