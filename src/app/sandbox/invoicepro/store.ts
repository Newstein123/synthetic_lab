"use client";

import { useSyncExternalStore } from "react";

// InvoicePro sandbox: a deliberately imperfect demo app used as an authorized
// test target. State lives in localStorage, so every Playwright context is isolated.

export interface Contact {
  id: string;
  name: string;
  email: string;
}
export interface Doc {
  id: string;
  number: string;
  type: "invoice" | "quote";
  status: "draft" | "issued";
  client: string;
  description: string;
  quantity: number;
  rate: number;
  due: string;
  created_at: string;
}
export interface State {
  user: { name: string; email: string; password: string; company: string } | null;
  signedIn: boolean;
  contacts: Contact[];
  documents: Doc[];
}

const KEY = "invoicepro-sandbox";
const EMPTY: State = { user: null, signedIn: false, contacts: [], documents: [] };
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: State } | null = null;

export function load(): State {
  const raw = localStorage.getItem(KEY);
  if (cache && cache.raw === raw) return cache.state;
  let state = EMPTY;
  try {
    state = { ...EMPTY, ...JSON.parse(raw ?? "{}") };
  } catch {}
  cache = { raw, state };
  return state;
}

export function save(update: (s: State) => State) {
  const next = update(load());
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
  return next;
}

export function reset() {
  localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Sandbox state, or null during server rendering. */
export function useSandbox(): State | null {
  return useSyncExternalStore(subscribe, load, () => null);
}

