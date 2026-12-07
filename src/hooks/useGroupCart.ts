import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { groupAction } from "@/services/groupCart";
import type { GroupCart } from "@/lib/group-cart";

export function useGroupCart(token: string | null) {
  const { user } = useAuth();
  const [group, setGroup] = useState<GroupCart | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    if (!token || !user) return;
    const current = generation.current;
    try {
      const next = await groupAction({ p_action: "read", p_token: token });
      if (current === generation.current) { setGroup(next); setError(""); }
    } catch (e) {
      if (current === generation.current) setError(e instanceof Error ? e.message : "Impossible de charger le groupe");
    } finally { if (current === generation.current) setLoading(false); }
  }, [token, user?.id]);
  useEffect(() => {
    generation.current += 1;
    setGroup(null); setError(""); setLoading(Boolean(token && user));
    void refresh();
    const timer = token && user ? window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000) : undefined;
    return () => { generation.current += 1; if (timer !== undefined) window.clearInterval(timer); };
  }, [refresh]);
  return { group, setGroup, loading, error, refresh };
}