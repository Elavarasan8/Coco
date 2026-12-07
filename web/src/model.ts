import type { Book, Catalog, CatalogFarm } from "./api";
import { daysBetween, showDate } from "./format";

export function bookFarm(book: Book, id: string) {
  return book.farms.find((farm) => farm.id === id);
}

export function catFarm(cat: Catalog, id: string) {
  return cat.farms.find((farm) => farm.id === id);
}

export function farmerOf(cat: Catalog, id: string) {
  return cat.farmers.find((farmer) => farmer.id === id);
}

export function lastCut(cat: Catalog, farmId: string) {
  let date = "";
  let n = 0;
  for (const cycle of cat.cycles) {
    if (!cycle.done || !cycle.cycle_date) continue;
    if (cycle.lines.some((line) => line.farm_id === farmId && !line.rain_hold)) {
      date = cycle.cycle_date;
      n = cycle.n;
    }
  }
  return { date, n };
}

export function timing(cat: Catalog, farm: CatalogFarm, asOf: string) {
  const latest = [...cat.cycles].reverse().find((cycle) => cycle.done && cycle.cycle_date);
  const onLatest = !!latest && latest.lines.some((line) => line.farm_id === farm.id && !line.rain_hold);
  const late = !!(latest && latest.cycle_date && !onLatest && latest.cycle_date <= asOf);
  const cut = lastCut(cat, farm.id);
  return { late, days: cut.date ? daysBetween(cut.date, asOf) : null, missed: late && latest ? latest.n : null };
}

export interface FeedItem {
  date: string;
  kind: string;
  amount_paise?: number;
  nuts?: number;
  who?: string;
  farm?: string;
  method?: string;
  cycle?: number;
  note?: string;
  truck?: string;
  detail?: string;
}

export function feedOf(cat: Catalog): FeedItem[] {
  const names = new Map(cat.farms.map((farm) => [farm.id, farm.name]));
  const items: FeedItem[] = [];
  for (const farm of cat.farms) {
    for (const pay of farm.installments) {
      if (!pay.in_feed) continue;
      items.push({ date: pay.paid_on, kind: "Payment", amount_paise: pay.amount_paise, who: pay.payee, farm: farm.name, method: pay.method });
    }
  }
  for (const cycle of cat.cycles) {
    if (!cycle.cycle_date) continue;
    for (const line of cycle.lines) {
      if (!line.in_feed || line.rain_hold) continue;
      items.push({ date: cycle.cycle_date, kind: "Harvest", nuts: line.nuts, farm: names.get(line.farm_id), cycle: cycle.n });
    }
  }
  for (const spend of cat.truck_spend) {
    if (!spend.in_feed) continue;
    items.push({ date: spend.spent_on, kind: "Truck", amount_paise: spend.amount_paise, note: spend.note, truck: spend.truck_no });
  }
  for (const post of cat.wage_posts) {
    if (!post.in_feed) continue;
    items.push({
      date: post.posted_on,
      kind: post.kind === "advance" ? "Advance" : "Settlement",
      amount_paise: post.amount_paise,
      detail: post.label,
    });
  }
  items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return items.slice(0, 6);
}

export function showWhen(iso: string | null) {
  if (!iso) return "—";
  return showDate(iso).split(" ").slice(0, 2).join(" ");
}

export function loadAmount(count: number, price: number | null) {
  return count * (price || 0);
}

export function buyerRoll(buyer: Catalog["buyers"][number]) {
  let amount = 0;
  let advance = 0;
  let loads = 0;
  for (const agreement of buyer.agreements) {
    for (const load of agreement.loads) {
      amount += loadAmount(load.count, load.price_paise);
      advance += load.advance_paise || 0;
      loads += 1;
    }
  }
  return { amount, advance, balance: amount - advance, loads };
}

export function agreedTrucks(cat: Catalog) {
  return cat.buyers.reduce((sum, buyer) => sum + buyer.agreements.reduce((inner, agreement) => inner + agreement.trucks, 0), 0);
}

export function loadedTrucks(cat: Catalog) {
  return cat.buyers.reduce((sum, buyer) => sum + buyer.agreements.reduce((inner, agreement) => inner + agreement.loads.length, 0), 0);
}
