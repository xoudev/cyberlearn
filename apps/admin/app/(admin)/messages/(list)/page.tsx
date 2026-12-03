import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { messageRepository } from "@cyberlearn/db";
import { Card, EmptyState, PageHeader, Tag } from "../../_components/admin-ui";
import { MESSAGES_HEADER } from "../_components/headers";
import { requireAdminPage } from "@/lib/auth";
import { consoleDateFormat } from "@/lib/console-time";

export const metadata: Metadata = { title: "Messages" };

const PAGE_SIZE = 50;

function stamp(date: Date): string {
  return consoleDateFormat({ dateStyle: "short", timeStyle: "short" }).format(date);
}

/**
 * The learners' conversations with the team, newest first. A conversation
 * whose last message is the learner's, after the team last read it, waits for
 * the team: it is marked, and counted in the sidebar.
 *
 * Only these conversations: two learners' messages are theirs, and reach the
 * console only through a report (Signalements).
 */
export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; unread?: string }>;
}): Promise<React.ReactElement> {
  await requireAdminPage();
  const { page: rawPage, q: rawQ, unread: rawUnread } = await searchParams;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
  const query = (rawQ ?? "").trim().toLowerCase();
  const unreadOnly = rawUnread === "1";
  const { total, rows: allRows } = await messageRepository.teamInbox({
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const rows = allRows.filter((row) => {
    if (unreadOnly && !row.unread) return false;
    if (query === "") return true;
    const haystack = [
      row.learner.displayName,
      row.learner.username ?? "",
      row.learner.email,
      row.lastMessage?.body ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isFiltered = query !== "" || unreadOnly;

  return (
    <main className="a-page">
      <PageHeader
        crumbs={MESSAGES_HEADER.crumbs}
        title={MESSAGES_HEADER.title}
        description={MESSAGES_HEADER.description}
      />
      <div className="a-stack">
        <Card title={`Conversations · ${String(isFiltered ? rows.length : total)}`}>
          <form role="search" method="get" action="/messages" className="a-toolbar">
            <label className="a-search">
              <input
                type="search"
                name="q"
                defaultValue={rawQ ?? ""}
                placeholder="Rechercher un élève, un @pseudo ou un message…"
                aria-label="Rechercher une conversation"
              />
            </label>
            <label className="a-filter-check">
              <input type="checkbox" name="unread" value="1" defaultChecked={unreadOnly} />
              <span>À lire uniquement</span>
            </label>
            <button type="submit" className="a-btn a-btn--ghost a-btn--sm">
              Filtrer
            </button>
            {isFiltered && (
              <Link href="/messages" className="a-toolbar-reset">
                Réinitialiser
              </Link>
            )}
          </form>
          {rows.length === 0 ? (
            isFiltered ? (
              <EmptyState
                title="Aucune conversation trouvée"
                text="Rien ne correspond à ces filtres sur cette page."
                action={
                  <Link href="/messages" className="a-btn a-btn--ghost a-btn--sm">
                    Effacer les filtres
                  </Link>
                }
              />
            ) : (
              <EmptyState
                title="Aucune conversation"
                text="Écris à un compte depuis sa page dans Utilisateurs : la conversation apparaîtra ici."
              />
            )
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {rows.map((row) => {
                const name =
                  row.learner.displayName.trim() !== ""
                    ? row.learner.displayName
                    : (row.learner.username ?? row.learner.email);
                const last = row.lastMessage;
                return (
                  <li key={row.id} style={{ borderTop: "1px solid var(--a-border)" }}>
                    <Link
                      href={`/messages/${row.id}`}
                      className="a-row-link"
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px 16px",
                        alignItems: "center",
                        padding: "14px 18px",
                        width: "100%",
                        textDecoration: "none",
                        color: "inherit",
                      }}
                    >
                      <span style={{ flex: "1 1 220px", minWidth: 0 }}>
                        <span
                          className="a-row-link-title"
                          style={{ display: "block", fontWeight: row.unread ? 700 : 500 }}
                        >
                          {name}
                          {row.learner.username !== null && (
                            <span className="a-field-hint" style={{ marginLeft: 8 }}>
                              @{row.learner.username}
                            </span>
                          )}
                        </span>
                        <span
                          className="a-field-hint"
                          style={{
                            display: "block",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {last === null ? "" : `${last.fromTeam ? "Équipe : " : ""}${last.body}`}
                        </span>
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        {row.unread && <Tag tone="warning">À lire</Tag>}
                        {/* The team spoke last: has the learner seen it yet? */}
                        {row.lastMessage?.fromTeam === true &&
                          (row.seenAt !== null ? (
                            <Tag tone="success">Vu</Tag>
                          ) : (
                            <Tag tone="neutral">Pas encore vu</Tag>
                          ))}
                        <span className="mono a-field-hint">{stamp(row.lastMessageAt)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        {pages > 1 && (
          <nav className="a-row-actions" aria-label="Pages">
            {page > 1 && (
              <Link className="a-btn a-btn--ghost" href={`/messages?page=${String(page - 1)}`}>
                Précédente
              </Link>
            )}
            <span className="a-field-hint">
              Page {page} sur {pages}
            </span>
            {page < pages && (
              <Link className="a-btn a-btn--ghost" href={`/messages?page=${String(page + 1)}`}>
                Suivante
              </Link>
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
