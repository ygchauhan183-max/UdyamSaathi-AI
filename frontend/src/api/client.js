let csrfToken = "";

const BACKEND_UNREACHABLE_MSG =
  "Cannot reach the UdyamSaathi backend on port 5000. Run start_app.bat (or start backend/run.py), then try again.";

export function setCsrfToken(token) {
  if (token) {
    csrfToken = token;
  }
}

export function clearCsrfToken() {
  csrfToken = "";
}

function normalizeApiPath(path) {
  if (typeof path !== "string") return path;
  // Ensure relative /api paths with no accidental trailing slash redirect
  const [pathname, query] = path.split("?");
  const cleanedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return query ? `${cleanedPath}?${query}` : cleanedPath;
}

function createNetworkError(originalErr, path) {
  console.error(`[API network error] ${path}:`, originalErr);
  const err = new Error(BACKEND_UNREACHABLE_MSG);
  err.status = 0;
  err.isNetworkError = true;
  err.cause = originalErr;
  return err;
}

export async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  let res;
  try {
    res = await fetch("/api/auth/csrf", { credentials: "include" });
  } catch (err) {
    throw createNetworkError(err, "/api/auth/csrf");
  }
  if (!res.ok) {
    const contentType = res.headers.get("content-type") || "";
    const msg =
      res.status >= 500 && res.status <= 504 && !contentType.includes("application/json")
        ? BACKEND_UNREACHABLE_MSG
        : `Could not initialize security token (HTTP ${res.status}).`;
    const err = new Error(msg);
    err.status = res.status;
    console.error(`[API CSRF error] HTTP ${res.status}`);
    throw err;
  }
  const data = await res.json();
  csrfToken = data.csrf_token || "";
  return csrfToken;
}

export async function apiRequest(path, options = {}) {
  const targetPath = normalizeApiPath(path);
  const method = (options.method || "GET").toUpperCase();
  const headers = {
    ...(options.headers || {}),
  };

  if (options.body !== undefined && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const token = await ensureCsrfToken();
    if (token) {
      headers["X-CSRF-Token"] = token;
    }
  }

  let response;
  try {
    response = await fetch(targetPath, {
      ...options,
      method,
      headers,
      credentials: "include",
      body:
        options.body !== undefined && typeof options.body !== "string"
          ? JSON.stringify(options.body)
          : options.body,
    });
  } catch (err) {
    throw createNetworkError(err, targetPath);
  }

  const contentType = response.headers.get("content-type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  } else {
    const rawText = await response.text().catch(() => "");
    data = { error: rawText };
  }

  if (data && data.csrf_token) {
    csrfToken = data.csrf_token;
  }

  if (!response.ok) {
    let message = data?.error && typeof data.error === "string" ? data.error.trim() : "";
    if (!message) {
      if (response.status >= 500 && response.status <= 504 && !contentType.includes("application/json")) {
        message = BACKEND_UNREACHABLE_MSG;
      } else {
        message = `Request failed (HTTP ${response.status}). Please try again.`;
      }
    }
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
