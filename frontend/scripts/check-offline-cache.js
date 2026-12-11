import assert from "node:assert/strict";
import { apiFetch } from "../src/api/client.js";

const storage = new Map();
const events = [];
let activeToken = null;
globalThis.localStorage = {
  getItem: (key) => key === "agromate_token" ? activeToken : storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options) {
    this.type = type;
    this.detail = options?.detail;
  }
};
globalThis.window = {
  dispatchEvent: (event) => {
    events.push(event);
    return true;
  },
};

const expected = { jobs: [{ id: 21, title: "Offline cached job" }] };
globalThis.fetch = async () => ({
  ok: true,
  json: async () => expected,
});
assert.deepEqual(await apiFetch("/jobs"), expected);

globalThis.fetch = async () => {
  throw new TypeError("Network unavailable");
};
assert.deepEqual(await apiFetch("/jobs"), expected);
assert(events.some((event) => event.type === "agromate:cached-data"));

activeToken = "worker-token";
const profile = { user: { id: 8, name: "Cached worker" } };
globalThis.fetch = async () => ({ ok: true, json: async () => profile });
assert.deepEqual(await apiFetch("/auth/me"), profile);
globalThis.fetch = async () => {
  throw new TypeError("Network unavailable");
};
assert.deepEqual(await apiFetch("/auth/me"), profile);

activeToken = "different-user-token";
await assert.rejects(apiFetch("/auth/me"), /Network unavailable/);

activeToken = null;
events.length = 0;
globalThis.fetch = async () => {
  await new Promise((resolve) => setTimeout(resolve, 3200));
  return { ok: true, json: async () => ({ status: "slow-response" }) };
};
await apiFetch("/slow-response");
assert(events.some((event) => event.type === "agromate:slow-network-change" && event.detail.slow));
assert(events.some((event) => event.type === "agromate:slow-network-change" && !event.detail.slow));

console.log("Offline cache fallback and slow-network detection passed.");
