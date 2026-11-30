// review-2026-11-30 P3: reject protocol-relative (//) and backslash redirect targets to prevent open redirects.
export function sanitizeAppRedirect(redirectTo?: string | null, fallback = "/") {
  if (!redirectTo || redirectTo.includes("\\")) {
    return fallback;
  }

  try {
    const url = new URL(redirectTo, window.location.origin);
    if (
      url.origin !== window.location.origin ||
      url.pathname.startsWith("//") ||
      url.pathname.includes("\\")
    ) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function navigateToAppRedirect(redirectTo?: string | null, fallback = "/") {
  window.location.href = sanitizeAppRedirect(redirectTo, fallback);
}
