// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createIndexedDbHistoryStore } from "./historyStore";

const entries = [
  { id: "b", text: '{"b":2}', savedAt: 2 },
  { id: "a", text: '{"a":1}', savedAt: 1 },
];

describe("IndexedDB history store", () => {
  it("loads nothing before anything is saved", async () => {
    await expect(createIndexedDbHistoryStore(new IDBFactory()).load()).resolves.toEqual([]);
  });

  it("keeps saved entries for the next popup", async () => {
    const factory = new IDBFactory();
    await createIndexedDbHistoryStore(factory).save(entries);

    await expect(createIndexedDbHistoryStore(factory).load()).resolves.toEqual(entries);
  });

  it("clears every entry", async () => {
    const store = createIndexedDbHistoryStore(new IDBFactory());
    await store.save(entries);
    await store.clear();

    await expect(store.load()).resolves.toEqual([]);
  });

  it("rejects when IndexedDB is unavailable", async () => {
    const store = createIndexedDbHistoryStore(undefined);
    await expect(store.load()).rejects.toThrow("IndexedDB is unavailable");
    await expect(store.save(entries)).rejects.toThrow("IndexedDB is unavailable");
  });
});
