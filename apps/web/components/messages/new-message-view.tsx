"use client";

import React, { useEffect, useState, useTransition } from "react";
import { searchRecipientsAction } from "@/app/(app)/_actions/message-actions";
import { Avatar, BackIcon, personName, type Person } from "./messages-shared";

export function NewMessage({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (person: Person) => void;
}): React.JSX.Element {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<
    {
      id: string;
      username: string | null;
      displayName: string;
      photo: string | null;
      friend: boolean;
    }[]
  >([]);
  const [searching, setSearching] = useState(true);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setSearching(true);
    const handle = window.setTimeout(() => {
      startTransition(async () => {
        try {
          const res = await searchRecipientsAction(q);
          setPeople(res.ok ? res.people : []);
        } finally {
          setSearching(false);
        }
      });
    }, 200);
    return () => {
      window.clearTimeout(handle);
    };
  }, [q]);

  return (
    <>
      <header className="msg-head">
        <button type="button" className="msg-icon-btn" aria-label="Retour" onClick={onBack}>
          <BackIcon />
        </button>
        <div className="msg-head-title">
          <h2 className="msg-title" style={{ margin: 0 }}>
            Nouveau message
          </h2>
        </div>
      </header>
      <div className="msg-search">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
          }}
          placeholder="Un ami, ou un @pseudo"
          aria-label="À qui écrire"
          autoFocus
        />
      </div>
      <div className="msg-scroll">
        {people.map((p) => (
          <button
            key={p.id}
            type="button"
            className="msg-row"
            onClick={() => {
              onPick(p);
            }}
          >
            <Avatar person={p} />
            <span className="msg-row-main">
              <span className="msg-row-name" style={{ display: "block" }}>
                {personName(p, "")}
                {p.username && <span className="msg-row-handle">@{p.username}</span>}
              </span>
              <span className="msg-row-last" style={{ display: "block" }}>
                {p.friend ? "Ami" : "Pas encore ami : ton message sera une demande"}
              </span>
            </span>
          </button>
        ))}
        {searching && people.length === 0 && (
          <p className="msg-empty" role="status">
            Recherche…
          </p>
        )}
        {!searching && people.length === 0 && (
          <p className="msg-empty">
            {q.trim() === ""
              ? "Tes amis apparaissent ici. Pour écrire à quelqu'un d'autre, tape son @pseudo exact."
              : "Personne ne correspond. Un compte qui n'est pas ton ami se trouve par son @pseudo exact."}
          </p>
        )}
      </div>
    </>
  );
}
