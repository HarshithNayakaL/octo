/**
 * Lets the voice assistant see and operate Octo's interface the way a person
 * does: read what is on screen, then click, type, choose options, scroll and
 * press keys. Every action highlights the control it touches.
 */

const INTERACTIVE =
  'button, a[href], input:not([type="hidden"]), textarea, select, [role="tab"], [role="combobox"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"], [role="menuitem"], summary, label:has(> input[type="checkbox"])';

/** The assistant's own panel and button are not part of the app it controls. */
const OWN = ".voice-panel, .voice-fab";

let ids = new WeakMap<Element, number>();
let byId = new Map<number, Element>();
let next = 1;

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
};
const clean = (t: string | null | undefined, max = 80) =>
  (t ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The label a person would use for a control. */
export function labelOf(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return clean(aria);
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = labelledBy
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
    if (clean(text)) return clean(text);
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const own = el.id && document.querySelector(`label[for="${el.id}"]`);
    const wrap = el.closest("label");
    const text = clean(
      (own as HTMLElement | null)?.innerText ??
        (wrap
          ? [...wrap.childNodes]
              .filter((n) => n.nodeType === 3)
              .map((n) => n.textContent)
              .join(" ")
          : ""),
    );
    return text || clean(el.placeholder) || clean(el.name);
  }
  return clean((el as HTMLElement).innerText || el.getAttribute("title"));
}

const kind = (el: Element) => {
  const role = el.getAttribute("role");
  if (role) return role;
  if (el instanceof HTMLInputElement)
    return el.type === "checkbox" || el.type === "radio" ? el.type : "field";
  if (el instanceof HTMLTextAreaElement) return "field";
  if (el instanceof HTMLSelectElement) return "select";
  if (el.tagName === "A") return "link";
  if (el.tagName === "SUMMARY") return "section toggle";
  return "button";
};

const stateOf = (el: Element) => {
  const bits: string[] = [];
  if (
    el instanceof HTMLInputElement &&
    (el.type === "checkbox" || el.type === "radio")
  )
    bits.push(el.checked ? "checked" : "unchecked");
  else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
    bits.push(el.value ? `value "${clean(el.value, 60)}"` : "empty");
  else if (el instanceof HTMLSelectElement)
    bits.push(`value "${clean(el.selectedOptions[0]?.text, 60)}"`);
  if (el.getAttribute("role") === "combobox")
    bits.push(`value "${clean((el as HTMLElement).innerText, 60)}"`);
  for (const a of [
    "aria-selected",
    "aria-checked",
    "aria-pressed",
    "aria-expanded",
  ]) {
    const v = el.getAttribute(a);
    if (v === "true") bits.push(a.replace("aria-", ""));
  }
  if (
    (el as HTMLButtonElement).disabled ||
    el.getAttribute("aria-disabled") === "true"
  )
    bits.push("disabled");
  return bits.join(", ");
};

/** The open dialog, if any (not the assistant's own panel). */
const openDialog = () =>
  [
    ...document.querySelectorAll(
      '[role="dialog"], [role="listbox"], [role="menu"]',
    ),
  ].find((d) => !d.closest(OWN) && visible(d));

/**
 * What is on screen right now, as text for the assistant: the page, any open
 * dialog, the visible headings, and every visible control with a number.
 */
export function readScreen(): string {
  ids = new WeakMap();
  byId = new Map();
  next = 1;
  const dialog = openDialog();
  const scope: ParentNode = dialog ?? document;
  const heading = clean(
    (
      dialog?.querySelector("h1,h2,h3") ??
      document.querySelector("main h1, main h2")
    )?.textContent,
  );
  const crumbs = clean(
    document.querySelector(".breadcrumb, .topbar")?.textContent,
    120,
  );
  const lines: string[] = [];
  lines.push(
    `Page: ${crumbs || document.title}${heading ? ` · heading "${heading}"` : ""}`,
  );
  if (dialog)
    lines.push(
      `An open ${dialog.getAttribute("role") === "dialog" ? "dialog" : "menu"} covers the page; only its controls are listed.`,
    );
  const headings = [...scope.querySelectorAll("h1, h2, h3")]
    .filter((h) => visible(h) && !h.closest(OWN))
    .map((h) => clean(h.textContent, 60))
    .filter(Boolean)
    .slice(0, 12);
  if (headings.length) lines.push(`Headings: ${headings.join(" | ")}`);
  const alert = [...document.querySelectorAll('[role="alert"], .error-bar')]
    .filter((a) => visible(a) && !a.closest(OWN))
    .map((a) => clean(a.textContent, 160))
    .filter(Boolean);
  if (alert.length) lines.push(`Messages: ${alert.join(" | ")}`);
  lines.push("Controls (use the number to act on one):");
  const seen = new Set<string>();
  for (const el of scope.querySelectorAll(INTERACTIVE)) {
    if (el.closest(OWN) || !visible(el)) continue;
    // A label wrapping a checkbox stands in for the checkbox itself.
    if (
      el instanceof HTMLInputElement &&
      el.type === "checkbox" &&
      el.closest("label")
    )
      continue;
    const label = labelOf(el);
    if (!label && !(el instanceof HTMLInputElement)) continue;
    const id = next++;
    ids.set(el, id);
    byId.set(id, el);
    const state = stateOf(
      el.matches("label") ? el.querySelector("input")! : el,
    );
    const key = `${kind(el)}|${label}|${state}`;
    if (seen.has(key) && kind(el) === "link") continue;
    seen.add(key);
    lines.push(`[${id}] ${kind(el)} "${label}"${state ? ` (${state})` : ""}`);
    if (next > 160) {
      lines.push(
        "…more controls below; scroll down and read the screen again.",
      );
      break;
    }
  }
  return lines.join("\n");
}

/** Find a control by its number from readScreen, or by its label. */
function find(target: string | number): Element | undefined {
  const n = Number(target);
  if (Number.isInteger(n) && byId.has(n)) {
    const el = byId.get(n)!;
    if (el.isConnected) return el;
  }
  const want = clean(String(target)).toLowerCase();
  if (!want) return undefined;
  const dialog = openDialog();
  const pool = [...(dialog ?? document).querySelectorAll(INTERACTIVE)].filter(
    (el) => !el.closest(OWN) && visible(el),
  );
  const scored = pool
    .map((el) => {
      const label = labelOf(el).toLowerCase();
      const score =
        label === want
          ? 3
          : label.startsWith(want)
            ? 2
            : label.includes(want)
              ? 1
              : 0;
      return { el, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.el;
}

/** Briefly outline the control the assistant is acting on. */
function highlight(el: Element) {
  (el as HTMLElement).scrollIntoView?.({ block: "center", behavior: "smooth" });
  const r = el.getBoundingClientRect();
  const ring = document.createElement("div");
  ring.className = "voice-touch";
  ring.style.cssText = `left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`;
  document.body.append(ring);
  window.setTimeout(() => ring.remove(), 1200);
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** Pointer and click events in the order a real click produces them. */
function press(el: Element) {
  const opts = {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerType: "mouse",
  };
  el.dispatchEvent(new PointerEvent("pointerdown", opts));
  el.dispatchEvent(new MouseEvent("mousedown", opts));
  el.dispatchEvent(new PointerEvent("pointerup", opts));
  el.dispatchEvent(new MouseEvent("mouseup", opts));
  (el as HTMLElement).click();
}

const DESTRUCTIVE = /\bdelete\b|\bremove\b|\bclear\b|\bdiscard\b/i;

export interface ScreenAction {
  action: "click" | "type" | "choose" | "scroll" | "key";
  target?: string;
  text?: string;
  /** For type: press Enter afterwards. */
  submit?: boolean;
  /** The person confirmed a destructive action (delete, remove). */
  confirmed?: boolean;
}

/** Carry out one action on the interface and say what happened. */
export async function act(a: ScreenAction): Promise<string> {
  if (a.action === "key") {
    const key = a.text === "Esc" ? "Escape" : (a.text ?? "Escape");
    const el = document.activeElement ?? document.body;
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
    await wait(250);
    return `Pressed ${key}.`;
  }
  if (a.action === "scroll") {
    const el = a.target ? find(a.target) : undefined;
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    else {
      const down = !/up|top/i.test(a.text ?? "down");
      const box = openDialog()?.querySelector(".modal-body") ?? null;
      const amount = (down ? 1 : -1) * window.innerHeight * 0.8;
      if (box) box.scrollBy({ top: amount, behavior: "smooth" });
      else window.scrollBy({ top: amount, behavior: "smooth" });
    }
    await wait(450);
    return "Scrolled. Read the screen again to see what is now visible.";
  }
  const el = a.target === undefined ? undefined : find(a.target);
  if (!el)
    throw new Error(
      `No control matches "${a.target}". Read the screen again and use a number from the list.`,
    );
  const label = labelOf(el);
  if ((el as HTMLButtonElement).disabled)
    throw new Error(`"${label}" is disabled right now.`);
  highlight(el);
  await wait(250);
  if (a.action === "click") {
    if (DESTRUCTIVE.test(label) && !a.confirmed)
      throw new Error(
        `"${label}" deletes or removes something. Ask the person to confirm, then call again with confirmed=true.`,
      );
    press(el);
    await wait(400);
    return `Clicked "${label}".`;
  }
  if (a.action === "type") {
    const field =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el
        : el.querySelector("input, textarea");
    if (
      !(
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement
      )
    )
      throw new Error(`"${label}" is not a text field.`);
    field.focus();
    // React tracks input values itself, so set them through the native setter.
    const proto =
      field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(
      field,
      a.text ?? "",
    );
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    if (a.submit) {
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      field.form?.requestSubmit();
    }
    await wait(200);
    return `Typed into "${label}".`;
  }
  // choose: an option of a dropdown, radio group or native select.
  const want = clean(a.text).toLowerCase();
  if (!want) throw new Error("Say which option to choose.");
  if (el instanceof HTMLSelectElement) {
    const option = [...el.options].find((o) =>
      o.text.toLowerCase().includes(want),
    );
    if (!option) throw new Error(`"${label}" has no option like "${a.text}".`);
    Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    )!.set!.call(el, option.value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return `Chose "${option.text}" in "${label}".`;
  }
  // Dropdowns (Radix) open and select reliably through the keyboard, which
  // also closes them; synthetic pointer events can leave the menu open.
  const key = (target: Element, k: string) => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
    );
    target.dispatchEvent(
      new KeyboardEvent("keyup", { key: k, bubbles: true, cancelable: true }),
    );
  };
  const combobox = el.getAttribute("role") === "combobox";
  if (combobox) {
    (el as HTMLElement).focus();
    key(el, "Enter");
  } else press(el);
  await wait(350);
  const options = [
    ...document.querySelectorAll(
      '[role="option"], [role="menuitem"], [role="radio"]',
    ),
  ].filter((o) => visible(o) && !o.closest(OWN));
  const match =
    options.find((o) => labelOf(o).toLowerCase() === want) ??
    options.find((o) => labelOf(o).toLowerCase().includes(want));
  if (!match) {
    const list = options
      .map((o) => `"${labelOf(o)}"`)
      .slice(0, 12)
      .join(", ");
    key(document.activeElement ?? document.body, "Escape");
    throw new Error(
      `No option like "${a.text}" in "${label}". Options: ${list || "none visible"}.`,
    );
  }
  if (
    match.getAttribute("aria-disabled") === "true" ||
    match.hasAttribute("data-disabled")
  )
    throw new Error(`"${labelOf(match)}" is not available right now.`);
  highlight(match);
  if (combobox) {
    (match as HTMLElement).focus();
    key(match, "Enter");
  } else press(match);
  await wait(300);
  if (document.querySelector('[role="listbox"]'))
    key(document.activeElement ?? document.body, "Escape");
  return `Chose "${labelOf(match)}" in "${label}".`;
}
