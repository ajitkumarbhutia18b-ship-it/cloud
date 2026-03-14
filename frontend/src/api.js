function resolveApiBaseUrl() {
  const envBase = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (envBase) return envBase.replace(/\/+$/, "");
  // Fallback: same-origin path (expects a reverse proxy or Vite dev proxy on /api)
  return "";
}

const API_BASE_URL = resolveApiBaseUrl();
// Optional: log once to help diagnose environment misconfiguration
if (typeof window !== "undefined" && !window.__pc_api_base_logged) {
  window.__pc_api_base_logged = true;
  // eslint-disable-next-line no-console
  console.info("API base:", API_BASE_URL || "<same-origin /api>");
}

export function getToken() {
  return localStorage.getItem("pc_token");
}

export function setToken(token) {
  if (!token) localStorage.removeItem("pc_token");
  else localStorage.setItem("pc_token", token);
}

function buildUrl(path) {
  return path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
}

function wrapNetworkError(e, url) {
  const err = new Error(
    `Network error contacting API (${url}). If you are using Vite proxy, ensure the backend is running on http://localhost:8080.`
  );
  err.cause = e;
  throw err;
}

export async function apiFetch(path, { method = "GET", token, headers, body } = {}) {
  const url = buildUrl(path);
  const isForm = body instanceof FormData;
  const hasBody = body != null;
  const isJsonBody = hasBody && !isForm;

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        ...(isJsonBody ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers || {})
      },
      body: isForm ? body : isJsonBody ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    wrapNetworkError(e, url);
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (!res.ok) {
    const msg =
      (payload && payload.error) || (typeof payload === "string" && payload.trim() ? payload : "Request failed");
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return payload;
}

export async function downloadWithAuth(path, token, filenameHint) {
  const url = buildUrl(path);
  let res;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch (e) {
    wrapNetworkError(e, url);
  }

  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const urlObj = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = urlObj;
  a.download = filenameHint || "download";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(urlObj);
}

export async function apiFetchBlob(path, { token } = {}) {
  const url = buildUrl(path);
  let res;
  try {
    res = await fetch(url, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
  } catch (e) {
    wrapNetworkError(e, url);
  }

  if (!res.ok) {
    const contentType = res.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");
    const msg =
      (payload && payload.error) || (typeof payload === "string" && payload.trim() ? payload : "Request failed");
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const blob = await res.blob();
  return {
    blob,
    contentType: res.headers.get("content-type") || ""
  };
}