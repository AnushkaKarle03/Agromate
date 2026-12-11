const BASE_URL = import.meta.env?.VITE_API_URL || "/api";
const CACHE_PREFIX = "agromate:api-cache:v1:";
const SLOW_REQUEST_THRESHOLD_MS = 3000;
let slowRequestCount = 0;

function emit(name, detail) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

async function getCacheKey(path, token) {
  let scope = "public";
  if (token) {
    if (!globalThis.crypto?.subtle) return null;
    try {
      const digest = await globalThis.crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(token)
      );
      scope = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    } catch (error) {
      console.warn("Could not create a private offline cache key.", error);
      return null;
    }
  }
  return `${CACHE_PREFIX}${scope}:${encodeURIComponent(`${BASE_URL}${path}`)}`;
}

function readCachedResponse(key) {
  if (!key) return null;
  const cached = localStorage.getItem(key);
  if (!cached) return null;
  try {
    return JSON.parse(cached);
  } catch (error) {
    console.warn("Removing an unreadable offline API cache entry.", error);
    localStorage.removeItem(key);
    return null;
  }
}

function writeCachedResponse(key, data) {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch (error) {
    console.warn("Could not save this response for offline viewing.", error);
  }
}

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("agromate_token");
  const method = (options.method || "GET").toUpperCase();
  const cacheKey = method === "GET" ? await getCacheKey(path, token) : null;
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let requestWasSlow = false;
  const slowTimer = setTimeout(() => {
    requestWasSlow = true;
    slowRequestCount += 1;
    emit("agromate:slow-network-change", { slow: true });
  }, SLOW_REQUEST_THRESHOLD_MS);
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (error) {
    if (method === "GET") {
      const cached = readCachedResponse(cacheKey);
      if (cached && Object.hasOwn(cached, "data")) {
        emit("agromate:cached-data");
        return cached.data;
      }
    }
    throw error;
  } finally {
    clearTimeout(slowTimer);
    if (requestWasSlow) {
      slowRequestCount = Math.max(0, slowRequestCount - 1);
      emit("agromate:slow-network-change", { slow: slowRequestCount > 0 });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) {
      localStorage.removeItem("agromate_token");
      emit("agromate:auth-expired");
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  if (method === "GET") {
    writeCachedResponse(cacheKey, data);
  }
  emit("agromate:api-success");
  return data;
}
