import { useEffect, useState } from "react";

function getMatches(query: string, defaultMatches: boolean) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return defaultMatches;
  }

  return window.matchMedia(query).matches;
}

export function useMediaQuery(query: string, defaultMatches = false) {
  const [matches, setMatches] = useState(() => getMatches(query, defaultMatches));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const mediaQueryList = window.matchMedia(query);
    const update = () => {
      setMatches(mediaQueryList.matches);
    };

    update();
    mediaQueryList.addEventListener("change", update);
    return () => mediaQueryList.removeEventListener("change", update);
  }, [query]);

  return matches;
}

export function useIsMobile(maxWidth = 767) {
  return useMediaQuery(`(max-width: ${maxWidth}px)`);
}
