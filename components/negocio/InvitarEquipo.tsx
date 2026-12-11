"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useInvitations } from "@/hooks/useInvitations";
import { useInvite, type InviteInput } from "@/hooks/useInvite";
import { useResendInvitation } from "@/hooks/useResendInvitation";
import { useRevokeInvitation } from "@/hooks/useRevokeInvitation";
import type { EntityInvitation } from "@/lib/api/types";
import { BUSINESS_ROLE_LABEL_KEYS, enumLabel } from "@/lib/i18n/enumLabels";

type TeamRole = NonNullable<InviteInput["teamRole"]>;

/** Los tres roles de un negocio; `referente`/`voluntario`/`titular` los rechaza el backend (400). */
const TEAM_ROLES: readonly TeamRole[] = ["moderador", "dinamizador", "analista"];

/** Quién invita: un negocio o un ayuntamiento (administración); cambian la introducción y la ayuda de cada rol. */
export type InvitarEquipoVariant = "negocio" | "administracion";

const ROLE_HELP_KEYS: Record<InvitarEquipoVariant, Record<TeamRole, string>> = {
  negocio: {
    moderador: "negocio.equipo.roleHelp.moderador",
    dinamizador: "negocio.equipo.roleHelp.dinamizador",
    analista: "negocio.equipo.roleHelp.analista",
  },
  administracion: {
    moderador: "paraguas.equipo.roleHelp.moderador",
    dinamizador: "paraguas.equipo.roleHelp.dinamizador",
    analista: "paraguas.equipo.roleHelp.analista",
  },
};

const INTRO_KEYS: Record<InvitarEquipoVariant, string> = {
  negocio: "negocio.equipo.inviteIntro",
  administracion: "paraguas.equipo.inviteIntro",
};

const FIELD = "w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

/**
 * «Invitar al equipo» de un negocio o de un ayuntamiento (solo la persona titular): email, nombre
 * opcional y rol (`team_role`), más las invitaciones de equipo pendientes con
 * reenviar y revocar. La persona invitada tiene que aceptar en la app; el rol
 * se aplica al aceptar. Los mensajes de error del backend (ya tiene ese rol,
 * ya hay otra invitación pendiente…) salen literales.
 */
export function InvitarEquipo({ orgId, variant = "negocio" }: { orgId: number | string; variant?: InvitarEquipoVariant }) {
  const t = useTranslations();
  const invite = useInvite(orgId);
  const pending = useInvitations(orgId, "pending");
  const resend = useResendInvitation(orgId);
  const revoke = useRevokeInvitation(orgId);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<TeamRole>("dinamizador");
  const [revoking, setRevoking] = useState<EntityInvitation | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // El traspaso de titularidad (`team_role: 'titular'`) tiene su propia tarjeta.
  const teamInvitations = (pending.data ?? []).filter(
    (invitation) => invitation.team_role && invitation.team_role !== "titular",
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address || invite.isPending) return;
    setSentTo(null);
    invite.mutate(
      { email: address, displayName: name.trim(), teamRole: role },
      {
        onSuccess: () => {
          setSentTo(address);
          setEmail("");
          setName("");
        },
      },
    );
  }

  return (
    <Card title={t("negocio.equipo.inviteTitle")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <p className="text-[15px] text-text-base">{t(INTRO_KEYS[variant])}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="equipo-invite-email" className={LABEL}>
              {t("negocio.equipo.inviteEmail")}
            </label>
            <input id="equipo-invite-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
          </div>
          <div>
            <label htmlFor="equipo-invite-name" className={LABEL}>
              {t("negocio.equipo.inviteName")}
            </label>
            <input id="equipo-invite-name" type="text" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
          </div>
        </div>
        <div>
          <label htmlFor="equipo-invite-role" className={LABEL}>
            {t("negocio.equipo.inviteRole")}
          </label>
          <select id="equipo-invite-role" value={role} onChange={(e) => setRole(e.target.value as TeamRole)} className={FIELD} aria-describedby="equipo-invite-role-help">
            {TEAM_ROLES.map((value) => (
              <option key={value} value={value}>
                {enumLabel(BUSINESS_ROLE_LABEL_KEYS, value, t)}
              </option>
            ))}
          </select>
          <p id="equipo-invite-role-help" className="mt-1 text-xs text-text-secondary">
            {t(ROLE_HELP_KEYS[variant][role])}
          </p>
        </div>
        <div>
          <Button type="submit" disabled={invite.isPending || email.trim() === ""} className="w-full sm:w-auto">
            {invite.isPending ? t("negocio.equipo.inviting") : t("negocio.equipo.inviteButton")}
          </Button>
        </div>
        {invite.isError ? (
          <p role="alert" className="text-sm text-error">
            {invite.error.detail ?? t("negocio.equipo.inviteError")}
          </p>
        ) : null}
        {sentTo ? (
          <p role="status" className="text-sm text-success">
            {t("negocio.equipo.inviteSent", { email: sentTo })}
          </p>
        ) : null}
      </form>

      <section aria-labelledby="equipo-pending-heading" className="mt-5">
        <h3 id="equipo-pending-heading" className="mb-2 text-sm font-semibold text-text-secondary">
          {t("negocio.equipo.pendingTitle")}
        </h3>
        {pending.isError ? (
          <p role="alert" className="text-sm text-error">
            {t("negocio.equipo.pendingError")}
          </p>
        ) : !pending.data ? (
          <p className="text-sm text-text-secondary">{t("negocio.equipo.pendingLoading")}</p>
        ) : teamInvitations.length === 0 ? (
          <p className="text-sm text-text-secondary">{t("negocio.equipo.pendingEmpty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-light">
            {teamInvitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-[15px] text-text-base">
                  <p className="truncate font-medium">{invitation.display_name || invitation.email}</p>
                  {invitation.display_name ? <p className="truncate text-xs text-text-secondary">{invitation.email}</p> : null}
                  <p className="text-xs text-text-secondary">{enumLabel(BUSINESS_ROLE_LABEL_KEYS, invitation.team_role, t)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(invitation.id)}
                    aria-label={t("negocio.equipo.resendAria", { email: invitation.email })}
                  >
                    {t("negocio.equipo.resend")}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => {
                      revoke.reset();
                      setRevoking(invitation);
                    }}
                    aria-label={t("negocio.equipo.revokeAria", { email: invitation.email })}
                  >
                    {t("negocio.equipo.revoke")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {resend.isError ? (
          <p role="alert" className="mt-2 text-sm text-error">
            {resend.error.detail ?? t("negocio.equipo.resendError")}
          </p>
        ) : null}
        {resend.isSuccess ? (
          <p role="status" className="mt-2 text-sm text-success">
            {t("negocio.equipo.resent")}
          </p>
        ) : null}
      </section>

      <ConfirmDialog
        open={revoking !== null}
        title={t("negocio.equipo.revokeTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>{revoking ? t("negocio.equipo.revokeDescription", { email: revoking.email }) : ""}</p>
            {revoke.isError ? (
              <p role="alert" className="text-error">
                {revoke.error.detail ?? t("negocio.equipo.revokeError")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("negocio.equipo.revoke")}
        pending={revoke.isPending}
        onConfirm={() => {
          if (!revoking || revoke.isPending) return;
          revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) });
        }}
        onCancel={() => {
          if (revoke.isPending) return;
          revoke.reset();
          setRevoking(null);
        }}
      />
    </Card>
  );
}
