import { useEffect, useState } from 'react';

import { useLocalData } from '@/data/localRepository';
import { useProfile } from '@/stores/profile';
import { useSettings } from '@/stores/settings';

const stores = [useSettings, useProfile, useLocalData] as const;

/** True once every persisted store has loaded from device storage. */
export function useHydration(): boolean {
  const [hydrated, setHydrated] = useState(() => stores.every((s) => s.persist.hasHydrated()));
  useEffect(() => {
    if (hydrated) return;
    const check = () => setHydrated(stores.every((s) => s.persist.hasHydrated()));
    const unsubscribers = stores.map((s) => s.persist.onFinishHydration(check));
    check();
    return () => unsubscribers.forEach((u) => u());
  }, [hydrated]);
  return hydrated;
}
