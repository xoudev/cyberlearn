"use client";

import React from "react";
import type { ConversationView as ConversationSummary } from "@/lib/messages/messages";
import { Avatar, listTime, nameOf } from "./messages-shared";

export function ConversationRow({
  conversation: c,
  onOpen,
}: {
  conversation: ConversationSummary;
  onOpen: () => void;
}): React.JSX.Element {
  const team = c.kind === "TEAM";
  const classes = ["msg-row", team ? "msg-row-team" : "", c.unread ? "msg-row-unread" : ""].join(
    " ",
  );
  const preview =
    c.lastMessage === null ? "" : `${c.lastMessage.mine ? "Toi : " : ""}${c.lastMessage.body}`;
  return (
    <button type="button" className={classes} onClick={onOpen}>
      <Avatar person={c.other} team={team} />
      <span className="msg-row-main">
        <span className="msg-row-name" style={{ display: "block" }}>
          {nameOf(c)}
          {team ? (
            <span className="msg-tag">Officiel</span>
          ) : (
            c.other?.username && <span className="msg-row-handle">@{c.other.username}</span>
          )}
          {c.outgoingRequest && <span className="msg-tag">En attente</span>}
        </span>
        <span className="msg-row-last" style={{ display: "block" }}>
          {preview}
        </span>
      </span>
      <span className="msg-row-side">
        <span className="msg-meta">{listTime(c.lastMessageAt)}</span>
        {c.unread && <span className="msg-dot" aria-label="Non lu" />}
      </span>
    </button>
  );
}
