import type { WorkspaceName } from "@/lib/workspace";
import { useCallback, useEffect, useRef, useState } from "react";

// Notifications carry no order data. Every tab reads the authoritative API.
export function useOrderSync(workspace: WorkspaceName) {
  const [revision, setRevision] = useState(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(refresh, 40);
    }
    function onReturn() {
      if (document.visibilityState === "visible") schedule();
    }
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    try {
      if (typeof window.BroadcastChannel === "function") {
        channel.current = new window.BroadcastChannel("papertrail-orders-" + workspace);
        channel.current.onmessage = (event) => {
          if (event.data === "changed") schedule();
        };
      }
    } catch {
      /* Restricted browser contexts still refresh on focus. */
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
      channel.current?.close();
      channel.current = null;
    };
  }, [refresh, workspace]);
  function changed() {
    refresh();
    channel.current?.postMessage("changed");
  }
  return { revision, refresh, changed };
}
