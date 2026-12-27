'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Looks for the signatures when the customer comes back from the signing tab, and every 20 seconds. Each time is a
 * request to fynk, and a trial account has 20 a minute for all customers together. With more traffic, use a webhook.
 */
export function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const timer = setInterval(refresh, 20_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);

  return null;
}
