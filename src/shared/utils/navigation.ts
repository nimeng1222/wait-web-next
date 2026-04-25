export function sanitizeAppRedirect(redirectTo?: string | null, fallback = "/") {
  if (!redirectTo) {
    return fallback;
  }

  try {
    const url = new URL(redirectTo, window.location.origin);
    if (url.origin !== window.location.origin) {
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
