import { ContentButton } from "@huhu/ui/controls";
import type { ArchiveTypeDto } from "@huhu/contracts";
import { Button, EmptyState } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { Folder, Plus } from "lucide-react";
import { useState } from "react";
import { archiveIcon } from "./icons.js";
import { a } from "./i18n.js";
import { TypeEditorDialog } from "./TypeEditorDialog.js";
import { message, useArchiveCall, useRefetchOnFocus } from "./archive-view-lifecycle.js";

// ---------------------------------------------------------------- 首页
export function ArchivesHome({ onOpenType }: { onOpenType(path: string): void }) {
  const call = useArchiveCall();
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  useRefetchOnFocus(types.refetch);
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = types.data ?? [];
  return (
    <section className="notes-document-area notes-archive-view" data-testid="archives-home">
      <header className="notes-archive-head">
        <div>
          <h2>{a.homeTitle}</h2>
          <p className="small muted">{a.homeHint}</p>
        </div>
        <div className="row">
          <Button variant="primary" icon={Plus} onClick={() => setDialog(true)} data-testid="archive-category-new">
            {a.newType}
          </Button>
        </div>
      </header>
      {list.length === 0 && !types.isLoading ? (
        <EmptyState
          icon={Folder}
          title={a.noTypes}
          hint={a.noTypesHint}
          action={
            <Button variant="primary" icon={Plus} onClick={() => setDialog(true)}>
              {a.newFirstType}
            </Button>
          }
        />
      ) : (
        <div className="notes-archive-cards">
          {list.map((t) => {
            const Icon = archiveIcon(t.icon);
            return (
              <ContentButton
                key={t.path}
                variant="card"
                data-testid="archive-category-card"
                onClick={() => onOpenType(t.path)}
              >
                <span className="notes-archive-card">
                  <Icon size={22} aria-hidden />
                  <strong>{t.name}</strong>
                  <small>{a.archiveCount(t.count)}</small>
                  {t.encodingIssue ? <small>{t.encodingIssue.message}</small> : null}
                </span>
              </ContentButton>
            );
          })}
        </div>
      )}
      {dialog ? (
        <TypeEditorDialog
          type={null}
          error={error}
          onClose={() => (setDialog(false), setError(null))}
          onSave={async (v) => {
            try {
              const created = await call<ArchiveTypeDto>("archives.types.save", {
                name: v.name,
                icon: v.icon,
                fields: v.fields,
              });
              setDialog(false);
              setError(null);
              onOpenType(created.path);
            } catch (e) {
              setError(message(e));
            }
          }}
        />
      ) : null}
    </section>
  );
}
