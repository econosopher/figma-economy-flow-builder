import { beforeEach, describe, it, expect, vi } from "vitest";
import { blankDocument } from "../src/core/document";
import {
  saveLocal,
  readSaved,
  listLocal,
  localKey,
  removeLocal,
  storagePrefix,
} from "../src/lib/storage";
class MemoryStorage {
  [key: string]: unknown;
  getItem(key: string) {
    return typeof this[key] === "string" ? this[key] : null;
  }
  setItem(key: string, value: string) {
    this[key] = value;
  }
  removeItem(key: string) {
    delete this[key];
  }
}
beforeEach(() => vi.stubGlobal("localStorage", new MemoryStorage()));
describe("local recovery and conflicts", () => {
  it("does not overwrite a more recent tab revision", () => {
    const d = blankDocument();
    saveLocal(d, 0);
    const later = { ...d, name: "Edited in other tab" };
    saveLocal(later, 1);
    expect(() => saveLocal({ ...d, name: "Stale tab" }, 1)).toThrow(
      "another tab",
    );
    expect(readSaved(d.id)?.document.name).toBe(later.name);
  });
  it("keeps a recovery copy, restores exact settings and isolates account libraries", () => {
    const d = blankDocument();
    const first = saveLocal(d, 0, "alice");
    saveLocal(
      { ...d, settings: { ...d.settings, spacing: "compact" } },
      first.revision,
      "alice",
    );
    expect(readSaved(d.id, "alice")?.document.settings.spacing).toBe("compact");
    expect(readSaved(d.id, "bob")).toBeNull();
    expect(listLocal("alice")).toHaveLength(1);
    expect(listLocal("bob")).toHaveLength(0);
  });
  it("deletes a diagram with its recovery copy and leaves other accounts' copies", () => {
    const d = blankDocument();
    const first = saveLocal(d, 0, "alice");
    saveLocal({ ...d, name: "Second save" }, first.revision, "alice");
    saveLocal(d, 0, "bob");
    removeLocal(d.id, "alice");
    expect(listLocal("alice")).toHaveLength(0);
    expect(localStorage.getItem(`${localKey(d.id, "alice")}:recovery`)).toBe(
      null,
    );
    expect(readSaved(d.id, "bob")?.document.id).toBe(d.id);
  });
  it.each([
    ["the open diagram when this browser has a copy of it", true, "open"],
    ["the newest remaining copy when the open diagram has none", false, "kept"],
  ])(
    "reopens %s after the last-saved diagram is deleted",
    (_label, openIsSaved, expected) => {
      const ids = {
        older: blankDocument(),
        kept: blankDocument(),
        open: blankDocument(),
        gone: blankDocument(),
      };
      // Saved a minute apart, oldest first, so "newest remaining" is decided.
      vi.useFakeTimers();
      for (const [minute, key] of (
        ["open", "older", "kept", "gone"] as const
      ).entries()) {
        vi.setSystemTime(new Date(Date.UTC(2026, 0, 1, 0, minute)));
        if (key !== "open" || openIsSaved) saveLocal(ids[key], 0, "alice");
      }
      vi.useRealTimers();
      removeLocal(ids.gone.id, "alice", ids.open.id);
      expect(localStorage.getItem(`${storagePrefix}last:alice`)).toBe(
        ids[expected as "open" | "kept"].id,
      );
    },
  );
  it("clears the reopen pointer only when no copy is left", () => {
    const only = blankDocument();
    saveLocal(only, 0, "alice");
    removeLocal(only.id, "alice", blankDocument().id);
    expect(localStorage.getItem(`${storagePrefix}last:alice`)).toBeNull();
    const [kept, open] = [blankDocument(), blankDocument()];
    saveLocal(kept, 0, "alice");
    saveLocal(open, 0, "alice");
    removeLocal(open.id, "alice", open.id);
    expect(localStorage.getItem(`${storagePrefix}last:alice`)).toBe(kept.id);
  });
});
