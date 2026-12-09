import type { PlatformBusiness, PlatformCharge } from "@/lib/api/types";

export function buildPlatformBusiness(overrides: Partial<PlatformBusiness> = {}): PlatformBusiness {
  return {
    id: 11,
    slug: "gym-norte",
    name: "Gym Norte",
    cif: "B12345674",
    business_category: "sports",
    place: "Donostia/San Sebastián",
    business_review: "pending",
    active: true,
    plan: "business_plus",
    titular: { id: 5, public_name: "Ana" },
    created_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

export function buildPlatformCharge(overrides: Partial<PlatformCharge> = {}): PlatformCharge {
  return {
    id: 21,
    order: "2612AAAA0001",
    plan: "business_plus",
    kind: "initial",
    amount_cents: 6050,
    base_cents: 5000,
    vat_cents: 1050,
    processed_at: "2026-12-09T10:00:00Z",
    invoice_number: "",
    invoiced_at: null,
    has_invoice: false,
    event: null,
    business: {
      id: 11,
      name: "Gym Norte",
      cif: "B12345674",
      legal_name: "Gym Norte SL",
      billing_address: "Calle Mayor 1",
      billing_postal_code: "20001",
      billing_city: "Donostia",
      billing_email: "admin@gym.test",
    },
    ...overrides,
  };
}
