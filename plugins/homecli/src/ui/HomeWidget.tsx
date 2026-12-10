import { Button } from "@huhu/ui";
import type { HomeWidgetContribution } from "@huhu/workbench";
import { ArrowRight } from "lucide-react";
import type { ComponentProps } from "react";

export function HomecliEntryHomeWidget({ onNavigate }: ComponentProps<HomeWidgetContribution["component"]>) {
  return (
    <Button variant="ghost" type="button" className="hu-card-footer-link" onClick={() => onNavigate("homecli")}>
      管理 CLI 会话 <ArrowRight size={14} aria-hidden />
    </Button>
  );
}
