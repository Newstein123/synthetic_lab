import "server-only";
import type { Page } from "playwright";

export interface ElementInfo {
  id: string;
  tag: string;
  role: string;
  type: string | null;
  label: string;
  value: string | null;
  placeholder: string | null;
  href: string | null;
  options: { value: string; text: string; selected: boolean }[] | null;
  disabled: boolean;
  required: boolean;
  checked: boolean | null;
  /** The site marks the field as invalid (aria-invalid, :invalid after input, or an error class). */
  invalid: boolean;
  inViewport: boolean;
  autocomplete: string | null;
}

export interface Observation {
  url: string;
  title: string;
  headings: string[];
  alerts: string[];
  text: string;
  elements: ElementInfo[];
  scroll: { y: number; height: number; viewport: number };
}

const MAX_ELEMENTS = 120;
/** Options read from a dropdown (country lists run to ~250); the prompt shows only the first few. */
const MAX_OPTIONS = 600;
const SHOWN_OPTIONS = 25;

/**
 * Runs in the page. Tags visible interactive elements with data-sl-id handles
 * that the planner must reference; it cannot target anything else.
 */
function extract({ maxElements, maxOptions }: { maxElements: number; maxOptions: number }): Observation {
  const clean = (s: string | null | undefined, n = 120) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  document.querySelectorAll("[data-sl-id]").forEach((el) => el.removeAttribute("data-sl-id"));

  const selector = [
    "a[href]",
    "button",
    "input:not([type=hidden])",
    "select",
    "textarea",
    "summary",
    "[role=button]",
    "[role=link]",
    "[role=checkbox]",
    "[role=radio]",
    "[role=tab]",
    "[role=menuitem]",
    "[role=option]",
    "[role=switch]",
    "[contenteditable=true]",
  ].join(",");

  // Sites often make native dropdowns, checkboxes and radios transparent and lay custom styling
  // underneath; users still click the real control, so opacity is ignored for those.
  const transparentControl = (el: Element) =>
    el.tagName === "SELECT" || (el.tagName === "INPUT" && ["checkbox", "radio"].includes((el as HTMLInputElement).type));
  const visible = (el: Element) => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return transparentControl(el) || Number(style.opacity) > 0.05;
  };

  const labelFor = (el: HTMLElement) => {
    const aria = el.getAttribute("aria-label");
    if (aria) return clean(aria);
    const labelledby = el.getAttribute("aria-labelledby");
    if (labelledby) {
      const text = labelledby
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText ?? "")
        .join(" ");
      if (text.trim()) return clean(text);
    }
    if ("labels" in el) {
      const labels = (el as HTMLInputElement).labels;
      if (labels && labels.length) {
        // Use the label's own text, excluding nested control values.
        const label = labels[0].cloneNode(true) as HTMLElement;
        label.querySelectorAll("input,select,textarea").forEach((c) => c.remove());
        const t = clean(label.innerText || label.textContent);
        if (t) return t;
      }
    }
    const text = clean(el.innerText || el.textContent);
    if (text) return text;
    const img = el.querySelector("img[alt]");
    if (img) return clean(img.getAttribute("alt"));
    return clean(el.getAttribute("title") || el.getAttribute("placeholder") || el.getAttribute("name"));
  };

  const vh = window.innerHeight;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => visible(el) && !el.closest("[inert],[aria-hidden=true]"),
  );
  candidates.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const ia = ra.bottom > 0 && ra.top < vh ? 0 : 1;
    const ib = rb.bottom > 0 && rb.top < vh ? 0 : 1;
    return ia - ib;
  });

  const elements: ElementInfo[] = [];
  for (const el of candidates.slice(0, maxElements)) {
    const id = `e${elements.length + 1}`;
    el.setAttribute("data-sl-id", id);
    const tag = el.tagName.toLowerCase();
    const input = el as HTMLInputElement;
    const type = tag === "input" ? (input.type || "text").toLowerCase() : null;
    const rect = el.getBoundingClientRect();
    let value: string | null = null;
    if (tag === "input" || tag === "textarea") value = type === "password" ? (input.value ? "•".repeat(Math.min(input.value.length, 12)) : "") : clean(input.value, 200);
    elements.push({
      id,
      tag,
      role: el.getAttribute("role") ?? (tag === "a" ? "link" : tag === "button" ? "button" : tag),
      type,
      label: labelFor(el),
      value,
      placeholder: el.getAttribute("placeholder"),
      href: tag === "a" ? (el as HTMLAnchorElement).href : null,
      options:
        tag === "select"
          ? Array.from((el as HTMLSelectElement).options)
              .slice(0, maxOptions)
              .map((o) => ({ value: o.value, text: clean(o.text, 80), selected: o.selected }))
          : null,
      disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true",
      required: input.required === true || el.getAttribute("aria-required") === "true",
      checked: type === "checkbox" || type === "radio" ? input.checked : null,
      invalid:
        el.getAttribute("aria-invalid") === "true" ||
        ((tag === "input" || tag === "textarea" || tag === "select") && Boolean(input.value) && el.matches(":invalid")) ||
        /(^|[\s_-])(is-invalid|invalid|field-error|has-error|error)([\s_-]|$)/i.test(el.className && typeof el.className === "string" ? el.className : ""),
      inViewport: rect.bottom > 0 && rect.top < vh,
      autocomplete: el.getAttribute("autocomplete"),
    });
  }

  return {
    url: location.href,
    title: document.title,
    headings: Array.from(document.querySelectorAll("h1,h2,h3"))
      .filter(visible)
      .slice(0, 15)
      .map((h) => clean((h as HTMLElement).innerText, 120)),
    alerts: Array.from(document.querySelectorAll("[role=alert],[aria-live=assertive],[aria-live=polite]"))
      .filter(visible)
      .map((a) => clean((a as HTMLElement).innerText, 200))
      .filter(Boolean),
    text: clean(document.body?.innerText, 3000),
    elements,
    scroll: { y: Math.round(window.scrollY), height: document.documentElement.scrollHeight, viewport: vh },
  };
}

export async function observe(page: Page): Promise<Observation> {
  return page.evaluate(extract, { maxElements: MAX_ELEMENTS, maxOptions: MAX_OPTIONS });
}

export async function captureScreenshot(page: Page) {
  return page.screenshot({ type: "jpeg", quality: 60, fullPage: false });
}

export function describeElement(el: ElementInfo) {
  const kind = el.type ? `${el.tag}[type=${el.type}]` : el.role;
  return `${kind} "${el.label || el.placeholder || "(unlabeled)"}"`;
}

/** Compact text rendering of the observation for the planner prompt. */
export function formatObservation(obs: Observation) {
  const lines = obs.elements.map((el) => {
    const parts = [`[${el.id}] ${describeElement(el)}`];
    if (el.value !== null) parts.push(`value="${el.value}"`);
    if (el.placeholder && el.placeholder !== el.label) parts.push(`placeholder="${el.placeholder}"`);
    if (el.options) {
      const selected = el.options.find((o) => o.selected);
      const shown = el.options.slice(0, SHOWN_OPTIONS).map((o) => (o.selected ? `*${o.text}` : o.text));
      if (selected && !el.options.slice(0, SHOWN_OPTIONS).includes(selected)) shown.push(`*${selected.text}`);
      const more = el.options.length - SHOWN_OPTIONS;
      parts.push(`options=${JSON.stringify(shown)}${more > 0 ? ` (+${more} more; choose any option by its exact text)` : ""}`);
    }
    if (el.checked !== null) parts.push(el.checked ? "checked" : "unchecked");
    if (el.href) {
      try {
        parts.push(`→ ${new URL(el.href).pathname}`);
      } catch {}
    }
    if (el.required) parts.push("required");
    if (el.disabled) parts.push("disabled");
    if (el.invalid) parts.push("MARKED INVALID by the site");
    if (!el.inViewport) parts.push("(off-screen; scroll to see)");
    return parts.join(" ");
  });
  const below = obs.scroll.height - (obs.scroll.y + obs.scroll.viewport);
  return [
    `URL: ${obs.url}`,
    `Title: ${obs.title}`,
    `Scroll: ${obs.scroll.y}px from top, ${Math.max(0, below)}px more below`,
    obs.headings.length ? `Headings: ${obs.headings.join(" | ")}` : null,
    obs.alerts.length ? `Alerts/messages: ${obs.alerts.join(" | ")}` : null,
    `Interactive elements (${obs.elements.length}):`,
    ...lines,
    `Visible text (truncated): ${obs.text}`,
  ]
    .filter(Boolean)
    .join("\n");
}
