"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { ApiError } from "@/lib/api/client";
import type { MembershipMe, MembershipPlan, MembershipPlanCode } from "@/lib/api/types";
import { useMembershipMe, useMembershipPlans, useOpenPortal, useStartCheckout } from "@/hooks/useMemberships";
import { hardNavigate } from "@/lib/navigation/hardNavigate";
import { FALLBACK_PLANS, formatPlanPrice, hasActiveSubscription } from "@/lib/memberships/plans";

function bodyCode(error: unknown): string | undefined {
  if (error instanceof ApiError && error.body && typeof error.body === "object") {
    const code = (error.body as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/** Solo se sigue una URL https (la de Stripe); cualquier otra cosa es un fallo. */
function isHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://");
}

const TERMS_URL = "https://popyplan.com/terms";

type Notice = "alreadySubscribed" | "checkoutError" | "portalError" | "noCustomer" | "exempt" | null;

export function SubscriptionPanel({ initialPlan }: { initialPlan: MembershipPlanCode | null }) {
  const t = useTranslations("cuenta.suscripcion");
  const locale = useLocale();
  const meQuery = useMembershipMe();
  const plansQuery = useMembershipPlans();
  const checkout = useStartCheckout();
  const portal = useOpenPortal();
  const [notice, setNotice] = useState<Notice>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const plans: MembershipPlan[] = plansQuery.data && plansQuery.data.length > 0 ? plansQuery.data : FALLBACK_PLANS;
  const me = meQuery.data;
  const subscribed = hasActiveSubscription(me);
  const busy = checkout.isPending || portal.isPending || redirecting;

  function follow(url: unknown, failure: Notice) {
    if (isHttpsUrl(url)) {
      setRedirecting(true);
      hardNavigate(url);
    } else {
      setNotice(failure);
    }
  }

  function subscribe(plan: MembershipPlanCode) {
    if (!accepted) return;
    setNotice(null);
    checkout.mutate(plan, {
      onSuccess: (data) => follow(data?.url, "checkoutError"),
      onError: (error) => {
        const code = bodyCode(error);
        if (error instanceof ApiError && error.status === 409 && code === "already_subscribed") {
          setNotice("alreadySubscribed");
        } else if (error instanceof ApiError && error.status === 409 && code === "exempt") {
          setNotice("exempt");
        } else {
          setNotice("checkoutError");
        }
      },
    });
  }

  function manage() {
    setNotice(null);
    portal.mutate(undefined, {
      onSuccess: (data) => follow(data?.url, "portalError"),
      onError: (error) =>
        setNotice(error instanceof ApiError && error.status === 404 && bodyCode(error) === "no_customer" ? "noCustomer" : "portalError"),
    });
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
  const showManage = !exempt && (subscribed || notice === "alreadySubscribed");

  return (
    <div className="flex flex-col gap-4">
      {exempt ? (
        <Card title={t("exempt.title")}>
          <p className="text-[15px] text-text-base">{t("exempt.description")}</p>
        </Card>
      ) : null}

      {me && !exempt ? <StatusCard me={me} subscribed={subscribed} locale={locale} /> : null}

      {notice === "alreadySubscribed" ? (
        <p role="status" className="text-[15px] text-text-base">
          {t("notices.alreadySubscribed")}
        </p>
      ) : null}
      {notice === "checkoutError" || notice === "portalError" ? (
        <p role="alert" className="text-[15px] text-error">
          {t(`notices.${notice}`)}
        </p>
      ) : null}
      {notice === "noCustomer" ? (
        <p role="alert" className="text-[15px] text-error">
          {t("notices.noCustomer")}
        </p>
      ) : null}

      {showManage ? (
        <Card title={t("manage.title")}>
          <p className="mb-3 text-[15px] text-text-base">{t("manage.description")}</p>
          <Button onClick={manage} disabled={busy}>
            {portal.isPending || redirecting ? t("manage.opening") : t("manage.button")}
          </Button>
        </Card>
      ) : null}

      {!exempt && !subscribed ? (
        <section aria-labelledby="plans-heading" className="flex flex-col gap-3">
          <h2 id="plans-heading" className="text-base font-semibold text-text-base">
            {t("plans.heading")}
          </h2>
          <label className="flex items-start gap-2 text-[15px] text-text-base">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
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
                    onClick={() => subscribe(plan.code)}
                    disabled={busy || !accepted}
                    aria-label={t("plans.subscribeAria", { plan: t(`plans.${plan.code}.name`) })}
                  >
                    {checkout.isPending && checkout.variables === plan.code ? t("plans.redirecting") : t("plans.subscribe")}
                  </Button>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-text-secondary">{t("plans.cancelAnytime")}</p>
        </section>
      ) : null}
    </div>
  );
}

function StatusCard({ me, subscribed, locale }: { me: MembershipMe; subscribed: boolean; locale: string }) {
  const t = useTranslations("cuenta.suscripcion");
  if (!subscribed) {
    return (
      <Card title={t("status.title")}>
        <p className="text-[15px] text-text-base">
          {me.status === "none" ? t("status.none") : t("status.inactive")}
        </p>
      </Card>
    );
  }
  const date = me.current_period_end
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(me.current_period_end))
    : null;
  const plan = me.plan === "none" ? null : t(`plans.${me.plan}.name`);
  return (
    <Card title={t("status.title")}>
      <p className="text-[15px] font-semibold text-text-base">{t("status.currentPlan", { plan: plan ?? "" })}</p>
      {me.status === "past_due" ? (
        <p role="alert" className="mt-1 text-[15px] text-error">
          {t("status.pastDue")}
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
