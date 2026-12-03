"use client";

import React, { useActionState, useState } from "react";
import Link from "next/link";
import { createChallengeAction } from "../../_actions/challenge-admin-actions";
import type { ChallengeFormState } from "../../_actions/challenge-admin-actions";
import { keepFormInput } from "@/lib/form-input";
import {
  ChallengeFormFields,
  type ChallengeOption,
  type ChallengeTypeValue,
} from "../../_components/challenge-form-fields";

export type { ChallengeOption };

interface Props {
  prerequisites: ChallengeOption[];
}

const INITIAL: ChallengeFormState = {};

export function NewChallengeForm({ prerequisites }: Props): React.ReactElement {
  const [state, action, pending] = useActionState(createChallengeAction, INITIAL);
  const [type, setType] = useState<ChallengeTypeValue>("CTF");
  const fe = state.fieldErrors ?? {};

  return (
    <form
      action={action}
      onReset={keepFormInput}
      style={{ display: "flex", flexDirection: "column", gap: 24 }}
    >
      {state.error !== undefined && (
        <p className="a-form-error" role="alert">
          {state.error}
        </p>
      )}

      <ChallengeFormFields
        type={type}
        onTypeChange={setType}
        prerequisites={prerequisites}
        fieldErrors={fe}
      />

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, paddingTop: 8 }}>
        <Link href="/challenges" className="a-btn a-btn--ghost">
          Annuler
        </Link>
        <button type="submit" disabled={pending} className="a-btn a-btn--primary">
          {pending ? "Création..." : "Créer le challenge"}
        </button>
      </div>
    </form>
  );
}
