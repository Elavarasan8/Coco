export interface MonthRow {
  month: number;
  name: string;
  sales: number;
  lease: number;
  wages: number;
  truck: number;
  commission: number;
  profit_paise: number;
}

export interface BookFarm {
  id: string;
  name: string;
  farmer_id: string;
  trees: number;
  harvested_nuts: number;
  loaded_nuts: number;
  stock_nuts: number;
  missing_nuts: number;
  nut_sales_paise: number;
  lease_paid_paise: number;
  contract_paise: number;
  balance_paise: number;
  attributed_wages_paise: number;
  profit_paise: number;
  nuts_per_tree: string;
  yield_under: boolean;
  suggestion: string;
}

export interface BookFarmer {
  id: string;
  name: string;
  nut_sales_paise: number;
  lease_paid_paise: number;
  wage_share_paise: number;
  profit_paise: number;
}

export interface PayRow {
  worker_id: string;
  name: string;
  present_days: number;
  qty: number;
  gross_paise: number;
  take_paise: number;
  net_paise: number;
}

export interface PayRun {
  days: number;
  start: string;
  end: string;
  posted: boolean;
  gross_paise: number;
  take_paise: number;
  net_paise: number;
  rows: PayRow[];
}

export interface AlertRow {
  kind: string;
  farm_id?: string;
  name?: string;
  cycle_n?: number;
  days?: number;
  due_on?: string;
  amount_paise?: number;
  buyer_id?: string;
  stock_nuts?: number;
  truck_size?: number;
  start?: string;
  end?: string;
  net_paise?: number;
}

export interface Book {
  as_of: string;
  book_year: number;
  nut_sales_paise: number;
  lease_paid_paise: number;
  wages_paise: number;
  truck_spend_paise: number;
  commission_paise: number;
  profit_paise: number;
  harvested_nuts: number;
  loaded_nuts: number;
  missing_nuts: number;
  stock_nuts: number;
  contract_paise: number;
  farmer_due_paise: number;
  buyer_balance_paise: number;
  trees: number;
  cycles_done: number;
  cycles_expected: number;
  paid_percent: number;
  open_advance_count: number;
  open_advance_paise: number;
  months: MonthRow[];
  farmers: BookFarmer[];
  farms: BookFarm[];
  cost_per_nut_paise: number;
  cash_15: { collect_paise: number; pay_farmers_paise: number; pay_wages_paise: number; cash_paise: number };
  dependence: {
    name: string | null;
    share: string;
    warn: boolean;
    buyers: { buyer_id: string; name: string; sales_paise: number; share: string }[];
  };
  truck_size: number;
  loads_left: number;
  promised_nuts: number;
  available_nuts: number;
  pay_run: PayRun;
  pay_run_15: PayRun;
  renewal: { renew: number; stop: number; renegotiate: number };
  alerts: AlertRow[];
  week: { from: string; through: string; in_paise: number; out_paise: number };
  due_7: { farm_id: string; due_on: string; amount_paise: number }[];
}

export interface InsightSection {
  section: string;
  summary_key: string;
  summary_args: Record<string, string | number>;
  rows: { label_key: string; value: string }[];
}

export interface ExplainLine {
  label_key: string;
  value_paise?: number | null;
  value_text?: string | null;
  kind?: string | null;
}

export interface ExplainPayload {
  key: string;
  title_key: string;
  figure_paise: number | null;
  figure_text: string | null;
  figure_kind: "money" | "nuts" | "text";
  lines: ExplainLine[];
}

export interface Installment {
  paid_on: string;
  amount_paise: number;
  payee: string;
  method: string;
  in_feed: number;
}

export interface CatalogFarm {
  id: string;
  name: string;
  place: string;
  address: string;
  tag: string;
  x_pct: number;
  y_pct: number;
  farmer_id: string;
  region_id: string;
  trees: number;
  starts_on: string;
  ends_on: string;
  next_due_on: string | null;
  next_due_paise: number;
  rate_paise?: number;
  installments: Installment[];
  decision: { choice: string; reason?: string } | null;
}

export interface Catalog {
  business: {
    name_en: string;
    name_ta: string;
    as_of: string;
    book_year: number;
    home_x_pct: number;
    home_y_pct: number;
    home_label: string;
    settlement_days: number;
    weak_trees: number;
  };
  regions: { id: string; name: string; noted_on: string; with_top_paise?: number; without_top_paise?: number }[];
  farmers: { id: string; name: string; place: string; bank: string; account: string; ifsc: string; wage_share_paise?: number }[];
  farms: CatalogFarm[];
  history: {
    farm_id: string;
    year: number;
    trees: number;
    rate_paise: number;
    revenue_paise: number;
    wage_paise: number;
    lease_paid_paise: number;
    nuts: number;
    cycles_done: number;
    cycles_expected: number;
  }[];
  cycles: {
    n: number;
    cycle_date: string | null;
    done: number;
    lines: { farm_id: string; nuts: number; show_per_tree: number; rain_hold: number; in_feed: number }[];
  }[];
  workers: {
    id: string;
    name: string;
    phone: string;
    role: string;
    gender: string;
    pay_basis: string;
    bank: string;
    account: string;
    rate_paise?: number;
    qty_10?: number;
    qty_15?: number;
    invoice_status: string;
    invoice_version: number;
  }[];
  attendance: { worker_id: string; day: string; absent: number }[];
  advances: { worker_id: string; given_on: string; amount_paise: number; mode: string; open: number }[];
  settlements: {
    worker_id: string;
    settled_on: string;
    period_label: string;
    qty: number;
    gross_paise: number;
    advance_paise: number;
    mode: string | null;
    net_paise: number;
    nuts: number;
  }[];
  buyers: {
    id: string;
    name: string;
    address: string;
    contact: string;
    bank: string;
    account: string;
    ifsc: string;
    broker: { name: string; phone: string } | null;
    agreements: {
      id: string;
      trucks: number;
      ends_on: string | null;
      price_paise: number | null;
      loads: {
        id: string;
        truck_no: string;
        marks: number;
        count: number;
        price_paise: number | null;
        advance_paise: number | null;
        loaded_on: string;
      }[];
      invoice_status: string;
      invoice_version: number;
    }[];
  }[];
  truck_spend: { id: string; spent_on: string; truck_no: string; note: string; amount_paise: number; in_feed: number }[];
  wage_posts: { posted_on: string; amount_paise: number; kind: string; label: string; in_feed: number; worker_id: string | null }[];
  shares: Record<string, ShareRow>;
}

export interface ShareRow {
  channel: string;
  phone: string;
  body: string;
  sent_at: string;
}

export interface InvoiceStep {
  subject_type: string;
  subject_id: string;
  status: string;
  version: number;
}

export interface DayBook {
  cash_out_paise: number;
  bank_out_paise: number;
  cash_in_paise: number;
  bank_in_paise: number;
  gap_wage_paise: number;
  gap_truck_paise: number;
  gap_load_in_paise: number;
}

export interface SessionUser {
  id: string;
  role: string;
  name: string;
  locale: LangCode;
}

type LangCode = "en" | "ta";

export interface LockView {
  id: string;
  scope: string;
  subject: Record<string, string | number>;
  fields: unknown;
  version_seen: number | null;
  holder: string;
  at: string;
}

export class ApiFail extends Error {
  status: number;
  payload: { error?: string; holder?: string; at?: string };

  constructor(status: number, payload: { error?: string; holder?: string; at?: string }) {
    super(payload.error || "error");
    this.status = status;
    this.payload = payload;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiFail(res.status, body || {});
  return body as T;
}

function writeHeaders(version: number) {
  return { "If-Match": String(version), "Idempotency-Key": crypto.randomUUID() };
}

export function openSample() {
  return call<SessionUser>("/session/sample", { method: "POST" });
}

export function signIn(who: string, password: string) {
  const body = who.includes("@") ? { email: who, password } : { phone: who, password };
  return call<SessionUser>("/session", { method: "POST", body: JSON.stringify(body) });
}

export function forgot() {
  return call<{ ok: boolean }>("/session/forgot", { method: "POST", body: "{}" });
}

export function signOut() {
  return call<{ ok: boolean }>("/session", { method: "DELETE" });
}

export function loadBook() {
  return Promise.all([call<Book>("/book"), call<Catalog>("/catalog"), call<DayBook>("/day-book")]);
}

const INSIGHT_SECTIONS = ["overview", "farms", "harvest", "pay", "buyers", "market", "stock"] as const;

export async function loadInsights() {
  const rows = await Promise.all(
    INSIGHT_SECTIONS.map(async (section) => [section, await call<InsightSection>("/insights/" + section)] as const),
  );
  return Object.fromEntries(rows) as Record<(typeof INSIGHT_SECTIONS)[number], InsightSection>;
}

export function fetchExplain(key: string) {
  return call<ExplainPayload>("/explain?key=" + encodeURIComponent(key));
}

export function saveStockCount(body: { counted_on: string; nuts: number; farm_id?: string | null }) {
  return call<{ id: string; nuts: number }>("/stock-counts", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(body),
  });
}

export function acquireLock(body: Record<string, string | number>) {
  return call<LockView>("/locks", { method: "POST", body: JSON.stringify(body) });
}

export function dropLock(id: string) {
  return call<{ ok: boolean }>("/locks/" + id, { method: "DELETE" });
}

export function saveInstallment(farmId: string, version: number, body: { paid_on: string; amount_paise: number; payee: string; method: string }) {
  return call<{ version: number; lease_paid_paise: number }>("/farms/" + farmId + "/installments", {
    method: "POST",
    headers: writeHeaders(version),
    body: JSON.stringify(body),
  });
}

export function saveHarvestLine(cycle: number, version: number, body: { farm_id: string; nuts: number; cut_on?: string; show_per_tree?: boolean }) {
  return call<{ version: number; nuts: number }>("/cycles/" + cycle + "/lines", {
    method: "POST",
    headers: writeHeaders(version),
    body: JSON.stringify({ ...body, rain_hold: false }),
  });
}

export function saveAttendance(workerId: string, days: { date: string; absent: number }[]) {
  return call<{ worker_id: string; days: number }>("/workers/" + workerId + "/attendance", {
    method: "PUT",
    body: JSON.stringify({ days }),
  });
}

export function saveAdvanceMode(mode: "deduct" | "carry") {
  return call<{ mode: string }>("/pay-runs/advance-mode", { method: "PUT", body: JSON.stringify({ mode }) });
}

export function postPayRun(days: number, method: "bank" | "cash") {
  return call<{ gross_paise: number; net_paise: number; method: string }>("/pay-runs", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ days, method }),
  });
}

export function saveLoad(agreementId: string, version: number, body: { truck_no: string; marks: number; count: number; advance_paise: number; loaded_on: string }) {
  return call<{ version: number; price_paise: number; count: number }>("/agreements/" + agreementId + "/loads", {
    method: "POST",
    headers: writeHeaders(version),
    body: JSON.stringify(body),
  });
}

export function postShare(body: { channel: "sms" | "whatsapp"; subject_type: "buyer" | "wage_slip"; subject_id: string }) {
  return call<ShareRow & { id: string; subject_type: string; subject_id: string }>("/share", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function advanceInvoice(body: { subject_type: "wage_slip" | "agreement"; subject_id: string }) {
  return call<InvoiceStep>("/invoice-steps/advance", { method: "POST", body: JSON.stringify(body) });
}
