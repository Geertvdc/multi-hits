import { useEffect, useState } from 'react';

import { isOnlyForThisDevice } from './address';

/**
 * The address to share with others. When this page was opened on the computer that runs the server,
 * its own address means nothing to a phone, so the server is asked for the one on the network.
 */
export function useShareOrigin(origin: string | null): {
  readonly origin: string | null;
  /** False when no address was found that other devices can use. */
  readonly works: boolean;
} {
  const mustAsk = origin !== null && isOnlyForThisDevice(origin);
  const [found, setFound] = useState<{ for: string; origin: string | null } | null>(null);

  useEffect(() => {
    if (!mustAsk) return;
    let current = true;
    void askNetworkOrigin(origin).then((answer) => {
      if (current) setFound({ for: origin, origin: answer });
    });
    return () => {
      current = false;
    };
  }, [origin, mustAsk]);

  if (!mustAsk) return { origin, works: origin !== null };
  const answer = found?.for === origin ? found : null;
  // While the answer is on its way there is nothing to warn about yet.
  return { origin: answer?.origin ?? origin, works: answer === null || answer.origin !== null };
}

async function askNetworkOrigin(origin: string): Promise<string | null> {
  try {
    const response = await fetch(`${origin}/api/addresses`);
    const body = (await response.json()) as { origins?: unknown };
    const [first] = Array.isArray(body.origins) ? body.origins : [];
    return typeof first === 'string' ? first : null;
  } catch {
    return null;
  }
}
