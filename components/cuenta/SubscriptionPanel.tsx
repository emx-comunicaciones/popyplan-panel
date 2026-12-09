"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LinkButton } from "@/components/ui/LinkButton";
import { ApiError } from "@/lib/api/client";
import type { MembershipMe, MembershipPlan, MembershipPlanCode } from "@/lib/api/types";
import {
  useCancelSubscription,
  useChangePlan,
  useMembershipMe,
  useMembershipPlans,
  useResumeSubscription,
  useStartCheckout,
} from "@/hooks/useMemberships";
import { FALLBACK_PLANS, formatPlanPrice, hasActiveSubscription } from "@/lib/memberships/plans";
import { isTrialing, trialDaysLeft } from "@/lib/memberships/trial";
import { submitRedsysForm } from "@/lib/memberships/redsys";

function bodyCode(error: unknown): string | undefined {
  if (error instanceof ApiError && error.body && typeof error.body === "object") {
    const code = (error.body as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

const TERMS_URL = "https://popyplan.com/terms";

type Notice =
  | "alreadySubscribed"
  | "checkoutError"
  | "notConfigured"
  | "actionError"
  | "noSubscription"
  | "alreadyCanceled"
  | "notCanceled"
  | "samePlan"
  | "upgradeRequiresPayment"
  | "exempt"
  | "businessRequired"
  | null;

const CONFLICT_NOTICES: Record<string, Notice> = {
  already_subscribed: "alreadySubscribed",
  exempt: "exempt",
  business_required: "businessRequired",
  no_subscription: "noSubscription",
  already_canceled: "alreadyCanceled",
  not_canceled: "notCanceled",
  same_plan: "samePlan",
  upgrade_requires_payment: "upgradeRequiresPayment",
};

function formatDate(value: string | null | undefined, locale: string): string | null {
  return value ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(value)) : null;
}

function ConsentCheckbox({ accepted, onChange }: { accepted: boolean; onChange: (value: boolean) => void }) {
  const t = useTranslations("cuenta.suscripcion");
  return (
    <label className="flex items-start gap-2 text-[15px] text-text-base">
      <input
        type="checkbox"
        required
        checked={accepted}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0"
      />
      <span>
        {t("plans.consent")}{" "}
        <a
          href={TERMS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary-700 underline underline-offset-2"
        >
          {t("plans.consentLink")}
        </a>
      </span>
    </label>
  );
}

export function SubscriptionPanel({ initialPlan }: { initialPlan: MembershipPlanCode | null }) {
  const t = useTranslations("cuenta.suscripcion");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const meQuery = useMembershipMe();
  const plansQuery = useMembershipPlans();
  const checkout = useStartCheckout();
  const cancel = useCancelSubscription();
  const resume = useResumeSubscription();
  const changePlan = useChangePlan();
  const [notice, setNotice] = useState<Notice>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const plans: MembershipPlan[] = plansQuery.data && plansQuery.data.length > 0 ? plansQuery.data : FALLBACK_PLANS;
  const me = meQuery.data;
  const subscribed = hasActiveSubscription(me);
  // Durante el mes de prueba no hay nada que cancelar ni cambiar (no hay
  // tarjeta): se puede elegir tarifa y pagar (`checkout/` se admite).
  const trialing = isTrialing(me);
  const busy =
    checkout.isPending || cancel.isPending || resume.isPending || changePlan.isPending || redirecting;

  function handleError(error: unknown, fallback: Notice) {
    const code = bodyCode(error);
    if (error instanceof ApiError && error.status === 409 && code && CONFLICT_NOTICES[code]) {
      setNotice(CONFLICT_NOTICES[code]);
      // El estado que vemos ya no es el real: se vuelve a pedir.
      void queryClient.invalidateQueries({ queryKey: ["memberships", "me"] });
    } else if (error instanceof ApiError && error.status === 503 && code === "not_configured") {
      setNotice("notConfigured");
    } else {
      setNotice(fallback);
    }
  }

  function pay(plan: MembershipPlanCode) {
    if (!accepted) return;
    setNotice(null);
    checkout.mutate(plan, {
      onSuccess: (data) => {
        if (submitRedsysForm(data?.redsys)) setRedirecting(true);
        else setNotice("checkoutError");
      },
      onError: (error) => handleError(error, "checkoutError"),
    });
  }

  function doCancel() {
    setNotice(null);
    cancel.mutate(undefined, {
      onSuccess: () => setConfirmingCancel(false),
      onError: (error) => {
        setConfirmingCancel(false);
        handleError(error, "actionError");
      },
    });
  }

  function doResume() {
    setNotice(null);
    resume.mutate(undefined, { onError: (error) => handleError(error, "actionError") });
  }

  function doDowngrade() {
    setNotice(null);
    changePlan.mutate("business", { onError: (error) => handleError(error, "actionError") });
  }

  if (meQuery.isPending) {
    return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;
  }
  if (meQuery.isError) {
    return (
      <ErrorState
        title={t("loadError")}
        action={
          <Button variant="secondary" onClick={() => meQuery.refetch()} className="mt-2">
            {t("retry")}
          </Button>
        }
      />
    );
  }

  const exempt = me?.exempt === true || notice === "exempt";
  const showManage = !exempt && subscribed && !trialing && !!me;
  const noticeIsError = notice !== null && notice !== "alreadySubscribed";
  // Sin negocio no hay nada que cobrar: las personas usan Popyplan gratis y
  // la tarifa es del negocio (`business: null`; un backend antiguo que no
  // manda el campo deja `undefined` y no entra aquí).
  const needsBusiness = !exempt && (me?.business === null || notice === "businessRequired");

  return (
    <div className="flex flex-col gap-4">
      {exempt ? (
        <Card title={t("exempt.title")}>
          <p className="text-[15px] text-text-base">{t("exempt.description")}</p>
        </Card>
      ) : null}

      {me && !exempt && !needsBusiness ? <StatusCard me={me} subscribed={subscribed} locale={locale} /> : null}

      {notice && notice !== "exempt" && notice !== "businessRequired" ? (
        <p role={noticeIsError ? "alert" : "status"} className={`text-[15px] ${noticeIsError ? "text-error" : "text-text-base"}`}>
          {t(`notices.${notice}`)}
        </p>
      ) : null}

      {needsBusiness ? (
        <Card title={t("business.requiredTitle")}>
          <div className="flex flex-col gap-3">
            <p className="text-[15px] text-text-base">{t("business.requiredDescription")}</p>
            <LinkButton href="/negocio/alta" className="w-full sm:w-auto sm:self-start">
              {t("business.registerCta")}
            </LinkButton>
          </div>
        </Card>
      ) : null}

      {showManage && !needsBusiness && me ? (
        <ManageCard
          me={me}
          locale={locale}
          busy={busy}
          accepted={accepted}
          onAcceptedChange={setAccepted}
          confirmingCancel={confirmingCancel}
          onAskCancel={() => setConfirmingCancel(true)}
          onKeep={() => setConfirmingCancel(false)}
          onCancel={doCancel}
          onResume={doResume}
          onDowngrade={doDowngrade}
          onPay={pay}
          cancelling={cancel.isPending}
          resuming={resume.isPending}
          changing={changePlan.isPending}
          paying={checkout.isPending || redirecting}
          payingPlan={checkout.variables}
        />
      ) : null}

      {!exempt && !needsBusiness && (!subscribed || trialing) ? (
        <section aria-labelledby="plans-heading" className="flex flex-col gap-3">
          <h2 id="plans-heading" className="text-base font-semibold text-text-base">
            {t("plans.heading")}
          </h2>
          <ConsentCheckbox accepted={accepted} onChange={setAccepted} />
          <div className="grid gap-3 sm:grid-cols-2">
            {plans.map((plan) => {
              const selected = initialPlan === plan.code;
              return (
                <div
                  key={plan.code}
                  data-testid={`plan-${plan.code}`}
                  data-selected={selected ? "true" : "false"}
                  className={`flex flex-col rounded-lg border bg-white p-4 ${selected ? "border-primary-700 ring-2 ring-primary-700" : "border-border"}`}
                >
                  <h3 className="text-base font-semibold text-text-base">{t(`plans.${plan.code}.name`)}</h3>
                  {selected ? (
                    <p className="mt-0.5 text-xs font-medium text-primary-700">{t("plans.selected")}</p>
                  ) : null}
                  <p className="mt-2 text-[15px] text-text-base">
                    <span className="text-xl font-semibold">{formatPlanPrice(plan.price_cents, plan.currency, locale)}</span>{" "}
                    <span className="text-text-secondary">{t("plans.perMonth")}</span>
                  </p>
                  <p className="text-xs text-text-secondary">{plan.tax_included ? t("plans.taxIncluded") : null}</p>
                  <p className="mt-2 flex-1 text-[15px] text-text-base">{t(`plans.${plan.code}.description`)}</p>
                  <Button
                    className="mt-3 w-full"
                    variant={selected ? "primary" : "secondary"}
                    onClick={() => pay(plan.code)}
                    disabled={busy || !accepted}
                    aria-label={t("plans.subscribeAria", { plan: t(`plans.${plan.code}.name`) })}
                  >
                    {checkout.isPending && checkout.variables === plan.code ? t("plans.redirecting") : t("plans.subscribe")}
                  </Button>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-text-secondary">{t("plans.cardPayment")}</p>
          <p className="text-xs text-text-secondary">{t("plans.cancelAnytime")}</p>
        </section>
      ) : null}
    </div>
  );
}

interface ManageCardProps {
  me: MembershipMe;
  locale: string;
  busy: boolean;
  accepted: boolean;
  onAcceptedChange: (value: boolean) => void;
  confirmingCancel: boolean;
  onAskCancel: () => void;
  onKeep: () => void;
  onCancel: () => void;
  onResume: () => void;
  onDowngrade: () => void;
  onPay: (plan: MembershipPlanCode) => void;
  cancelling: boolean;
  resuming: boolean;
  changing: boolean;
  paying: boolean;
  payingPlan: MembershipPlanCode | undefined;
}

function ManageCard(props: ManageCardProps) {
  const { me, locale, busy, accepted, confirmingCancel } = props;
  const t = useTranslations("cuenta.suscripcion");
  const date = formatDate(me.current_period_end, locale) ?? "";
  const plan = me.plan === "none" ? null : me.plan;
  const failed = me.last_charge_failed === true;
  const canUpgrade = plan === "business";
  const canDowngrade = plan === "business_plus" && !me.pending_plan;
  const needsConsent = failed || canUpgrade;
  const upgradeWorking = props.paying && props.payingPlan === "business_plus";
  const payNowWorking = props.paying && props.payingPlan === plan;

  return (
    <Card title={t("manage.title")}>
      <div className="flex flex-col gap-4">
        {needsConsent ? <ConsentCheckbox accepted={accepted} onChange={props.onAcceptedChange} /> : null}

        {failed && plan ? (
          <div className="flex flex-col gap-2">
            <p className="text-[15px] text-text-base">{t("manage.payNow.description")}</p>
            <Button className="w-full sm:w-auto sm:self-start" onClick={() => props.onPay(plan)} disabled={busy || !accepted}>
              {payNowWorking ? t("plans.redirecting") : t("manage.payNow.button")}
            </Button>
          </div>
        ) : null}

        {canUpgrade ? (
          <div className="flex flex-col gap-2">
            <p className="text-[15px] font-medium text-text-base">{t("manage.upgrade.title")}</p>
            <p className="text-[15px] text-text-base">{t("manage.upgrade.description")}</p>
            <Button
              variant="secondary"
              className="w-full sm:w-auto sm:self-start"
              onClick={() => props.onPay("business_plus")}
              disabled={busy || !accepted}
            >
              {upgradeWorking ? t("plans.redirecting") : t("manage.upgrade.button")}
            </Button>
          </div>
        ) : null}

        {canDowngrade ? (
          <div className="flex flex-col gap-2">
            <p className="text-[15px] font-medium text-text-base">{t("manage.downgrade.title")}</p>
            <p className="text-[15px] text-text-base">{t("manage.downgrade.description")}</p>
            <Button variant="secondary" className="w-full sm:w-auto sm:self-start" onClick={props.onDowngrade} disabled={busy}>
              {props.changing ? t("manage.working") : t("manage.downgrade.button")}
            </Button>
          </div>
        ) : null}

        {plan === "business_plus" && me.pending_plan ? (
          <p role="status" className="text-[15px] text-text-base">
            {t("manage.pending", { date, plan: t(`plans.${me.pending_plan}.name`) })}
          </p>
        ) : null}

        {me.cancel_at_period_end ? (
          <div className="flex flex-col gap-2">
            <p className="text-[15px] text-text-base">{t("manage.resume.description", { date })}</p>
            <Button className="w-full sm:w-auto sm:self-start" onClick={props.onResume} disabled={busy}>
              {props.resuming ? t("manage.working") : t("manage.resume.button")}
            </Button>
          </div>
        ) : confirmingCancel ? (
          <div role="group" aria-label={t("manage.cancel.confirmTitle")} className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <p className="text-[15px] font-medium text-text-base">{t("manage.cancel.confirmTitle")}</p>
            <p className="text-[15px] text-text-base">{t("manage.cancel.confirmBody", { date })}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="danger" onClick={props.onCancel} disabled={busy}>
                {props.cancelling ? t("manage.working") : t("manage.cancel.confirmYes")}
              </Button>
              <Button variant="secondary" onClick={props.onKeep} disabled={busy}>
                {t("manage.cancel.confirmNo")}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" className="w-full sm:w-auto sm:self-start" onClick={props.onAskCancel} disabled={busy}>
            {t("manage.cancel.button")}
          </Button>
        )}
      </div>
    </Card>
  );
}

function StatusCard({ me, subscribed, locale }: { me: MembershipMe; subscribed: boolean; locale: string }) {
  const t = useTranslations("cuenta.suscripcion");
  const businessLine = me.business ? (
    <p className="text-[15px] font-semibold text-text-base">{t("status.business", { name: me.business.name })}</p>
  ) : null;
  if (!subscribed) {
    return (
      <Card title={t("status.title")}>
        {businessLine}
        {me.last_charge_failed ? (
          <p role="alert" className="text-[15px] text-error">
            {t("status.chargeFailed")}
          </p>
        ) : (
          <p className="text-[15px] text-text-base">
            {me.status === "none" ? t("status.none") : t("status.inactive")}
          </p>
        )}
      </Card>
    );
  }
  if (isTrialing(me)) {
    const days = trialDaysLeft(me.trial_ends_at) ?? 0;
    const trialDate = formatDate(me.trial_ends_at, locale) ?? "";
    const trialPlan = me.plan === "none" ? null : t(`plans.${me.plan}.name`);
    return (
      <Card title={t("status.title")}>
        {businessLine}
        <p className="text-[15px] font-semibold text-text-base">{t("status.trialTitle")}</p>
        <p role="status" className="mt-1 text-[15px] text-text-base">
          {days === 0 ? t("status.trialLastDay", { date: trialDate }) : t("status.trialRemaining", { count: days, date: trialDate })}
        </p>
        {trialPlan ? <p className="mt-1 text-[15px] text-text-base">{t("status.trialPlan", { plan: trialPlan })}</p> : null}
        <p className="mt-1 text-[15px] text-text-secondary">{t("status.trialChoose")}</p>
      </Card>
    );
  }
  const date = formatDate(me.current_period_end, locale);
  const plan = me.plan === "none" ? null : t(`plans.${me.plan}.name`);
  return (
    <Card title={t("status.title")}>
      {businessLine}
      <p className="text-[15px] font-semibold text-text-base">{t("status.currentPlan", { plan: plan ?? "" })}</p>
      {me.last_charge_failed ? (
        <p role="alert" className="mt-1 text-[15px] text-error">
          {t("status.chargeFailed")}
        </p>
      ) : null}
      {date ? (
        <p className="mt-1 text-[15px] text-text-base">
          {me.cancel_at_period_end ? t("status.endsOn", { date }) : t("status.renewsOn", { date })}
        </p>
      ) : null}
      {me.cancel_at_period_end ? (
        <p role="status" className="mt-1 text-[15px] text-text-secondary">
          {t("status.cancelNotice")}
        </p>
      ) : null}
    </Card>
  );
}
