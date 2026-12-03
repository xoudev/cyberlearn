"use client";

import React, { useActionState, useTransition } from "react";
import {
  addMembersAction,
  assignTeacherAction,
  removeMemberAction,
  revokeInvitationAction,
  unassignTeacherAction,
  type AddMembersState,
} from "../_actions/class-actions";
import { Card, EmptyState, UserAvatar } from "../../_components/admin-ui";
import { useAdminConfirmation } from "../../_components/admin-confirmation";
import { MemberPicker, type PickableUser } from "./member-picker";
import { Select } from "@cyberlearn/ui";
import { keepFormInput, useSuccessKey } from "@/lib/form-input";
import { notifyResult } from "@/lib/notify";

// Who teaches the class and who is in it, with every way to change both.
//
// Built from the console's kit rather than from its own constants. This file
// used to declare BORDER, MUTED, FG and DANGER and then nine style objects -
// PANEL, ROW, SMALL_BTN, INPUT, SUBMIT and the rest - which is why this screen
// did not look like the pages either side of it. It is .a-card, .a-table,
// .a-field and .a-btn now, the same ones the users list uses.

/** A teacher of the class, with the picture resolved on the server (lib/avatar.ts). */
export interface RosterTeacher {
  id: string;
  name: string;
  avatarSrc: string | null;
  subject: string | null;
}

/** A member of the class, with the picture resolved on the server (lib/avatar.ts). */
export interface RosterMember {
  id: string;
  name: string;
  avatarSrc: string | null;
  email: string;
  role: string;
  joinedAt: string;
}

/** An address holding a place in the class until it has an account. */
export interface PendingInvitation {
  id: string;
  email: string;
  invitedBy: string;
  expiresAt: string;
  expired: boolean;
}

export function ClassRoster({
  classId,
  teachers,
  members,
  teacherPool,
  candidates,
  invitations,
}: {
  classId: string;
  teachers: RosterTeacher[];
  members: RosterMember[];
  teacherPool: { id: string; label: string }[];
  candidates: PickableUser[];
  invitations: PendingInvitation[];
}): React.ReactElement {
  return (
    <div className="admin-roster-grid">
      <Teachers classId={classId} teachers={teachers} pool={teacherPool} />
      {/* The invitations sit under the members because they are the same list
          at an earlier stage - a place held for someone who has not arrived. */}
      <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
        <Members classId={classId} members={members} candidates={candidates} />
        <Invitations classId={classId} invitations={invitations} />
      </div>
    </div>
  );
}

function Teachers({
  classId,
  teachers,
  pool,
}: {
  classId: string;
  teachers: RosterTeacher[];
  pool: { id: string; label: string }[];
}): React.ReactElement {
  const [state, formAction, pending] = useActionState(assignTeacherAction, {});
  const formKey = useSuccessKey(state, (s) => s.ok === true);
  const [removing, startRemove] = useTransition();
  const confirm = useAdminConfirmation();

  return (
    <Card title={`Professeurs · ${String(teachers.length)}`} pad>
      {teachers.length === 0 ? (
        <EmptyState title="Aucun professeur" text="Assigne un compte ayant le rôle Professeur." />
      ) : (
        <div className="a-table-wrap" role="region" aria-label="Professeurs assignés" tabIndex={0}>
          <table className="a-table">
            <thead>
              <tr>
                <th scope="col">Professeur</th>
                <th scope="col">Matière</th>
                <th scope="col" style={{ textAlign: "right" }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {teachers.map((t) => (
                <tr key={t.id}>
                  <td>
                    <span className="a-person">
                      <UserAvatar src={t.avatarSrc} name={t.name} size={28} />
                      <span className="a-person-name">{t.name}</span>
                    </span>
                  </td>
                  <td>{t.subject ?? "Non précisée"}</td>
                  <td align="right">
                    <button
                      type="button"
                      disabled={removing}
                      onClick={() => {
                        void (async () => {
                          if (!(await confirm(`Retirer ${t.name} de cette classe ?`))) return;
                          startRemove(async () => {
                            const res = await unassignTeacherAction(classId, t.id);
                            notifyResult(res, {
                              success: "Professeur retiré de la classe.",
                              error: "Impossible de retirer ce professeur.",
                            });
                          });
                        })();
                      }}
                      className="a-btn a-btn--danger a-btn--sm"
                    >
                      Retirer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* A pool of zero is not a form to disable, it is a different situation:
          nothing can be assigned until an account holds the role, and the fix
          is on another page. */}
      {pool.length === 0 ? (
        <p className="a-form-notice">
          Aucun compte n&apos;a le rôle Professeur. Change un rôle depuis Utilisateurs.
        </p>
      ) : (
        <form
          key={formKey}
          action={formAction}
          onReset={keepFormInput}
          className="a-form"
          style={{ marginTop: 16 }}
        >
          <input type="hidden" name="classId" value={classId} />

          <label className="a-field">
            <span className="a-label">Professeur</span>
            <Select
              name="teacherId"
              required
              defaultValue={pool[0]?.id ?? ""}
              options={pool.map((p) => ({ value: p.id, label: p.label }))}
            />
          </label>

          <label className="a-field">
            <span className="a-label">
              Matière<span className="a-label-optional"> · optionnel</span>
            </span>
            <input name="subject" placeholder="Réseaux" className="a-input" />
            <span className="a-field-hint">
              C&apos;est la raison d&apos;être de plusieurs professeurs sur une classe : le roster
              se lit « Tina (Réseaux), Marc (Cybersécurité) ».
            </span>
          </label>

          <button type="submit" disabled={pending} className="a-btn a-btn--primary">
            {pending ? "…" : "Assigner"}
          </button>

          {state.error !== undefined && <p className="a-form-error">{state.error}</p>}
        </form>
      )}
    </Card>
  );
}

function Members({
  classId,
  members,
  candidates,
}: {
  classId: string;
  members: RosterMember[];
  candidates: PickableUser[];
}): React.ReactElement {
  const [state, formAction, pending] = useActionState<AddMembersState, FormData>(
    addMembersAction,
    {},
  );
  // The pasted list is emptied only when every entry in it found a place: a
  // refused one stays in the box, to be corrected rather than typed again.
  const formKey = useSuccessKey(
    state,
    (s) =>
      s.error === undefined &&
      (s.unknownHandles ?? []).length === 0 &&
      (s.invalid ?? []).length === 0,
  );
  const [removing, startRemove] = useTransition();
  const confirm = useAdminConfirmation();

  return (
    <Card title={`Élèves · ${String(members.length)}`} pad>
      {members.length === 0 ? (
        <EmptyState
          title="Aucun élève"
          text="Choisis des comptes existants, ou colle des adresses et des @pseudos."
        />
      ) : (
        <div
          className="a-table-wrap"
          role="region"
          aria-label="Élèves inscrits"
          tabIndex={0}
          style={{ maxHeight: 340, overflowY: "auto" }}
        >
          <table className="a-table">
            <thead>
              <tr>
                <th scope="col">Élève</th>
                <th scope="col" style={{ textAlign: "right" }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <span className="a-person">
                      <UserAvatar src={m.avatarSrc} name={m.name} size={28} />
                      <span className="a-person-text">
                        <span className="a-person-name">{m.name}</span>
                        <span className="a-person-meta a-mono">{m.email}</span>
                      </span>
                    </span>
                  </td>
                  <td align="right">
                    <button
                      type="button"
                      disabled={removing}
                      onClick={() => {
                        void (async () => {
                          if (!(await confirm(`Retirer ${m.name} (${m.email}) de cette classe ?`)))
                            return;
                          startRemove(async () => {
                            const res = await removeMemberAction(classId, m.id);
                            notifyResult(res, {
                              success: "Élève retiré de la classe.",
                              error: "Impossible de retirer cet élève.",
                            });
                          });
                        })();
                      }}
                      className="a-btn a-btn--danger a-btn--sm"
                    >
                      Retirer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <MemberPicker classId={classId} candidates={candidates} />
      </div>

      <form
        key={formKey}
        action={formAction}
        onReset={keepFormInput}
        className="a-form"
        style={{ marginTop: 22 }}
      >
        <input type="hidden" name="classId" value={classId} />

        <label className="a-field">
          <span className="a-label">Ou colle des adresses et des @pseudos</span>
          <textarea
            name="emails"
            rows={4}
            required
            placeholder={"eleve1@ecole.fr\n@amelie\neleve2@ecole.fr"}
            className="a-textarea"
          />
          <span className="a-field-hint">
            Une entrée par ligne. Une <strong>adresse</strong> qui a un compte rejoint la classe
            tout de suite ; sinon elle reçoit une invitation et prendra sa place à
            l&apos;inscription. Un <strong>@pseudo</strong> désigne un compte qui existe déjà : il
            ne peut pas être invité, puisqu&apos;on ne réserve pas un pseudo en s&apos;inscrivant.
          </span>
        </label>

        <button type="submit" disabled={pending} className="a-btn a-btn--primary">
          {pending ? "…" : "Ajouter ou inviter"}
        </button>

        {state.added !== undefined && state.added > 0 && (
          <p className="a-form-notice">
            {state.added} élève{state.added > 1 ? "s" : ""} ajouté{state.added > 1 ? "s" : ""}.
          </p>
        )}
        {state.invited !== undefined && state.invited.length > 0 && (
          <p className="a-form-notice">
            {state.invited.length} invitation{state.invited.length > 1 ? "s" : ""} envoyée
            {state.invited.length > 1 ? "s" : ""} : {state.invited.join(", ")}
          </p>
        )}
        {/* Renewals are not mailed. Re-pasting a roster is how the three missing
            students get added, and the seventeen already invited should not get
            the same message again for it. */}
        {state.renewed !== undefined && state.renewed.length > 0 && (
          <p className="a-form-notice">
            Déjà invité{state.renewed.length > 1 ? "s" : ""}, validité prolongée :{" "}
            {state.renewed.join(", ")}
          </p>
        )}
        {/* The place is held either way; what failed is the telling. */}
        {state.mailFailed !== undefined && state.mailFailed.length > 0 && (
          <p className="a-form-error">
            Invitation enregistrée mais e-mail non envoyé : {state.mailFailed.join(", ")}
          </p>
        )}
        {/* Said plainly rather than left to be inferred from a silence: a
            handle is not a place that can be held, so nothing was held. */}
        {state.unknownHandles !== undefined && state.unknownHandles.length > 0 && (
          <p className="a-form-error">
            Aucun compte pour {state.unknownHandles.map((h) => `@${h}`).join(", ")}. Rien n&apos;a
            été réservé. Vérifie le pseudo, ou ajoute la personne par son adresse.
          </p>
        )}
        {/* These used to become pending invitations addressed to themselves. */}
        {state.invalid !== undefined && state.invalid.length > 0 && (
          <p className="a-form-error">
            Ni une adresse ni un @pseudo, donc ignoré : {state.invalid.join(", ")}
          </p>
        )}
        {state.error !== undefined && <p className="a-form-error">{state.error}</p>}
      </form>
    </Card>
  );
}

function Invitations({
  classId,
  invitations,
}: {
  classId: string;
  invitations: PendingInvitation[];
}): React.ReactElement | null {
  const [revoking, startRevoke] = useTransition();
  const confirm = useAdminConfirmation();

  // Nothing pending is not an empty state worth a box: the way to create one is
  // in the card above, and an empty card here would only ask to be filled.
  if (invitations.length === 0) return null;

  return (
    <Card title={`Invitations en attente · ${String(invitations.length)}`} pad>
      <div className="a-table-wrap" role="region" aria-label="Invitations en attente" tabIndex={0}>
        <table className="a-table">
          <thead>
            <tr>
              <th scope="col">Adresse invitée</th>
              <th scope="col" style={{ textAlign: "right" }}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {invitations.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="mono">{i.email}</span>
                  <br />
                  <span className="a-field-hint">
                    {/* An expiry is a fact about the invitation, so a lapsed one
                        is shown rather than swept away - otherwise it looks like
                        it was never sent. */}
                    {i.expired ? "Expirée le" : "Valable jusqu'au"} {i.expiresAt} · par{" "}
                    {i.invitedBy}
                  </span>
                </td>
                <td align="right">
                  <button
                    type="button"
                    disabled={revoking}
                    onClick={() => {
                      void (async () => {
                        if (!(await confirm(`Révoquer l'invitation envoyée à ${i.email} ?`)))
                          return;
                        startRevoke(async () => {
                          const res = await revokeInvitationAction(classId, i.id);
                          notifyResult(res, {
                            success: "Invitation révoquée.",
                            error: "Impossible de révoquer cette invitation.",
                          });
                        });
                      })();
                    }}
                    className="a-btn a-btn--danger a-btn--sm"
                  >
                    Révoquer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
