import type { ReactNode } from "react";
import { PageHead } from "./ui.js";

interface PageLayoutProps {
  title: string;
  subtitle?: string;
  metadata?: ReactNode;
  headerControls?: ReactNode;
  actions?: ReactNode;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  /** An empty state is centered in the content area. */
  empty?: ReactNode;
  children?: ReactNode;
}

export function PageLayout({
  title,
  subtitle,
  metadata,
  headerControls,
  actions,
  toolbarStart,
  toolbarEnd,
  empty,
  children,
}: PageLayoutProps) {
  return (
    <div className="hu-page">
      {headerControls ? (
        <header className="hu-page-head">
          {headerControls}
          {actions && <div className="hu-page-actions">{actions}</div>}
        </header>
      ) : (
        <PageHead title={title} {...(subtitle ? { description: subtitle } : {})} actions={actions}>
          {metadata}
        </PageHead>
      )}
      {headerControls || toolbarStart || toolbarEnd ? (
        <div className="hu-toolbar">
          <div className="hu-toolbar-start">
            {headerControls && <h1 className="hu-page-toolbar-title">{title}</h1>}
            {toolbarStart}
          </div>
          <div className="hu-toolbar-end">{toolbarEnd}</div>
        </div>
      ) : null}
      <div className="hu-page-body" data-empty={empty ? true : undefined}>
        {empty ?? children}
      </div>
    </div>
  );
}

export function PageSection({
  title,
  metadata,
  children,
}: {
  title: string;
  metadata?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="hu-section">
      <h2>
        {title} {metadata}
      </h2>
      {children}
    </section>
  );
}

export function Card({
  title,
  metadata,
  actions,
  children,
}: {
  title: string;
  metadata?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="hu-card">
      <header className="hu-card-head">
        <h3>{title}</h3>
        {metadata}
      </header>
      <div className="hu-card-body">{children}</div>
      {actions ? <footer className="hu-card-foot">{actions}</footer> : null}
    </article>
  );
}
