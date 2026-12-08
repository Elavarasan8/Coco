import { createContext, useContext, type ReactNode } from "react";
import type { Book, Catalog, DayBook, InsightSection } from "./api";
import type { Lang } from "./i18n";

export type TabName = "home" | "farms" | "pay" | "buyers";
export type Segs = {
  home: "overview" | "charts";
  farms: "farms" | "farmers" | "harvest" | "map";
  pay: "workers" | "truck";
  buyers: "buyers" | "market";
};
export type Detail = null | { kind: "farm" | "farmer" | "slip" | "buyer"; id: string };
export type SheetName = null | "more" | "settings" | "alerts" | "explain";
export type LockScope = "farm" | "harvest" | "buyer" | "pay";

export interface HeldLock {
  id: string;
  scope: LockScope;
  version: number;
  subject: Record<string, string | number>;
}

export interface Phone {
  lang: Lang;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setLang: (lang: Lang) => void;
  book: Book;
  cat: Catalog;
  day: DayBook;
  insights: Record<string, InsightSection>;
  refreshBook: () => Promise<void>;
  tab: TabName;
  segs: Segs;
  detail: Detail;
  setSeg: (tab: TabName, seg: string) => void;
  goTab: (tab: TabName) => void;
  open: (kind: "farm" | "farmer" | "slip" | "buyer", id: string) => void;
  back: () => void;
  sheet: SheetName;
  explain: string | null;
  openSheet: (sheet: SheetName, explain?: string) => void;
  closeSheet: () => void;
  heroMonths: 6 | 12;
  setHeroMonths: (n: 6 | 12) => void;
  span: "month" | "quarter" | "year" | "all";
  setSpan: (span: "month" | "quarter" | "year" | "all") => void;
  mapFarm: string | null;
  setMapFarm: (id: string | null) => void;
  mapCluster: boolean;
  setMapCluster: (on: boolean) => void;
  q: string;
  setQ: (q: string) => void;
  look: "photo" | "sketch";
  setLook: (look: "photo" | "sketch") => void;
  logo: string;
  cycleLogo: () => void;
  theme: string;
  cycleTheme: () => void;
  mark: string;
  signOut: () => void;
  lock: HeldLock | null;
  flash: string | null;
  notice: string | null;
  formKey: number;
  beginEdit: (scope: LockScope, subject: Record<string, string | number>) => Promise<void>;
  finishEdit: () => void;
  cancelDraft: () => void;
  afterSave: (kind: string) => Promise<void>;
  failSave: (error: unknown) => Promise<void>;
  payDays: 10 | 15;
  setPayDays: (days: 10 | 15) => void;
  reducedMotion: boolean;
  homePlay: boolean;
  profitPlay: boolean;
  chartsDraw: boolean;
  burst: string | null;
  pulseMotion: (kind: string) => void;
  alertsMotion: boolean;
}

const Ctx = createContext<Phone | null>(null);

export function PhoneProvider({ value, children }: { value: Phone; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePhone() {
  const value = useContext(Ctx);
  if (!value) throw new Error("phone");
  return value;
}
