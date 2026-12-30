import type { Answer, AskPerson } from "@/lib/ask";

// Jarvis's lists, kept on this device until they are X'd out by hand.
export interface PinnedList { id: string; title: string; answer: string; people: AskPerson[]; at: string }

const KEY = "jarvis-lists";
const listeners = new Set<() => void>();
let memory = ""; // used if the browser won't store anything

export function readPinned(): string {
  try { return localStorage.getItem(KEY) ?? memory; } catch { return memory; }
}

export function parsePinned(raw: string): PinnedList[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.filter((l) => l && typeof l.id === "string" && Array.isArray(l.people) && l.people.length > 0) : [];
  } catch {
    return [];
  }
}

function save(lists: PinnedList[]) {
  memory = lists.length ? JSON.stringify(lists) : "";
  try {
    if (memory) localStorage.setItem(KEY, memory);
    else localStorage.removeItem(KEY);
  } catch { /* private mode: lasts until the page is reloaded */ }
  listeners.forEach((f) => f());
}

export function subscribePinned(f: () => void) {
  const other = (e: StorageEvent) => { if (e.key === KEY || e.key === null) f(); };
  listeners.add(f);
  window.addEventListener("storage", other);
  return () => { listeners.delete(f); window.removeEventListener("storage", other); };
}

/** Newest first. Asking the same thing again refreshes that list instead of adding a copy. */
export function pinAnswer(title: string, reply: Answer) {
  if (reply.people.length === 0) return;
  const now = new Date();
  const rest = parsePinned(readPinned()).filter((l) => l.title.toLowerCase() !== title.toLowerCase());
  save([{ id: String(now.getTime()), title, answer: reply.answer, people: reply.people, at: now.toISOString() }, ...rest]);
}

export const removeList = (id: string) => save(parsePinned(readPinned()).filter((l) => l.id !== id));

/** X out one person. The list goes away with its last person. */
export const removePerson = (id: string, person: string) =>
  save(parsePinned(readPinned())
    .map((l) => (l.id === id ? { ...l, people: l.people.filter((p) => p.id !== person) } : l))
    .filter((l) => l.people.length > 0));

export const clearPinned = () => save([]);
