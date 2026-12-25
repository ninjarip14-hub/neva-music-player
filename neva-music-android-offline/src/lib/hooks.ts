"use client";
import { useCallback, useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

const subscribeHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
export const useHash = () => useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");

/** Off when the visitor's system asks for less motion, or the admin turned animations off. */
export const motionAllowed = () =>
  document.documentElement.dataset.motion !== "off" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
