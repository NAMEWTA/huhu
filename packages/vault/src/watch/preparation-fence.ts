/** An already-owned native ordinary creation batch can renew its event fence
 * exactly once. A renewal is only a new private preparation opportunity,
 * never an authorization, a source observation or a publication receipt. */
export type WatchPreparationRenewal = () => (() => boolean) | undefined;

export function preparationFence(
  revision: () => number,
  eligible: () => boolean,
  renewable: boolean,
): { current: () => boolean; renew: WatchPreparationRenewal; retire: () => void } {
  const at = revision();
  let active = true;
  const current = () => active && revision() === at && eligible();
  let consumed = false;
  return {
    current,
    retire: () => {
      active = false;
    },
    renew: () => {
      if (!active || !renewable || consumed || current() || !eligible()) return;
      consumed = true;
      const next = revision();
      return () => active && revision() === next && eligible();
    },
  };
}
