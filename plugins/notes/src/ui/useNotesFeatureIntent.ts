import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { latestNotesFeatureIntent, type NotesFeature } from "./notes-feature-intent.js";
export function useNotesFeatureIntent(scope: string, setError: (message: string | null) => void) {
  const [intent] = useState(latestNotesFeatureIntent);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      intent.cancel();
    };
  }, [intent, scope]);
  return useMemo(
    () => ({
      pending: intent.pending,
      cancel: intent.cancel,
      run(feature: NotesFeature | null, commit: () => void) {
        if (!mounted.current) return;
        intent.run(feature, commit, (reason) => setError(reason instanceof Error ? reason.message : String(reason)));
      },
    }),
    [intent, setError],
  );
}
