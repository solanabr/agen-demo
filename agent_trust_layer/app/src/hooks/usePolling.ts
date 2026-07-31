import { useEffect } from "react";

/** Runs `refresh` on mount and on an interval, but skips ticks while the tab is
 * hidden and catches up immediately when it becomes visible again — so a
 * backgrounded Explorer/Studio tab stops hammering the RPC. */
export function usePolling(refresh: () => void | Promise<void>, ms: number) {
  useEffect(() => {
    void refresh();
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const id = setInterval(tick, ms);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, ms]);
}
