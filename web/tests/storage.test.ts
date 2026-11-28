import { beforeEach, describe, it, expect, vi } from "vitest";
import { blankDocument } from "../src/core/document";
import {
  saveLocal,
  readSaved,
  listLocal,
  localKey,
  removeLocal,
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
});
