import type { ReactNode } from 'react';

export function PropertyAddFooter({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex items-center gap-1"><span aria-hidden className="h-7 w-4 shrink-0" />{children}</div>;
}
