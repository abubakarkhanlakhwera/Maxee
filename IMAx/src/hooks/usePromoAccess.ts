import { useCallback, useEffect, useState } from "react";

import { fetchPromoStatus, type PromoStatus } from "@/lib/api";

type PromoAccessState = {
  status: PromoStatus | null;
  loading: boolean;
  error: string | null;
  hasAccess: boolean;
  refresh: () => Promise<void>;
};

export const usePromoAccess = (): PromoAccessState => {
  const [status, setStatus] = useState<PromoStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPromoStatus();
      setStatus(data);
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : "Unable to load promo status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    status,
    loading,
    error,
    hasAccess: Boolean(status?.hasAccess ?? status?.redeemed),
    refresh,
  };
};
