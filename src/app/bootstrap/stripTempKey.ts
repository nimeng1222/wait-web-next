// review-2026-12-10 W-M3: strip ?temp_key= synchronously before React mounts
// so sensitive share tokens never linger in address bar, history, or Referer headers.
export function stripTempKeyFromUrl(): void {
  if (typeof window === "undefined") {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  if (!params.has("temp_key")) {
    return;
  }

  params.delete("temp_key");
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  window.history.replaceState({}, document.title, next);
}
