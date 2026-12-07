import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False during SSR and before hydration, true after. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
