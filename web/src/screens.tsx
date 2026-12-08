import type { ReactNode } from "react";
import { usePhone } from "./phone";
import { AttendEditor, EditingBand, HarvestForm, HeaderLock, LoadForm, PaymentForm, PayRunForm } from "./edit";
import { LineChart } from "./chart";
import { Ic, truckSrc } from "./icons";
import { Av, BarRow, Card, Initial, Kpi, Li, Note, Path, Phead, Pill, Row, Rows, Seg, Sms, Sum, Tag, Utabs } from "./ui";
import { advanceInvoice } from "./api";
import { eachDay, genderKey, methodKey, num, plainRate, roleKey, rupees, rupeesDec, shareText, showDate, signed } from "./format";
import { agreedTrucks, bookFarm, buyerRoll, catFarm, farmerOf, feedOf, loadedTrucks, loadAmount, timing } from "./model";
import { OwnerInsightCard, OwnerInsightRows } from "./owner";
import { StockCountForm } from "./edit";
import { ProfitCount } from "./motion";

function farmCount(n: number, t: (k: string) => string) {
  return n + " " + (n === 1 ? t("k.farmOne") : t("k.farmMany"));
}

function stateTag(tag: string, t: (k: string) => string) {
  const cls = tag === "due" ? "bad" : tag === "cut" ? "ok" : "soft";
  return <Tag className={cls}>{t("state." + tag)}</Tag>;
}

export function Screen() {
  const phone = usePhone();
  const { detail, tab, segs } = phone;
  if (detail?.kind === "farm") return <FarmPage id={detail.id} />;
  if (detail?.kind === "farmer") return <FarmerPage id={detail.id} />;
  if (detail?.kind === "slip") return <SlipPage id={detail.id} />;
  if (detail?.kind === "buyer") return <BuyerPage id={detail.id} />;
  if (tab === "home" && segs.home === "charts") return <ChartsPage />;
  if (tab === "home") return <HomePage />;
  if (tab === "farms" && segs.farms === "farmers") return <FarmersPage />;
  if (tab === "farms" && segs.farms === "harvest") return <HarvestPage />;
  if (tab === "farms" && segs.farms === "map") return <MapPage />;
  if (tab === "farms") return <LeasePage />;
  if (tab === "pay" && segs.pay === "truck") return <TruckPage />;
  if (tab === "pay") return <PayPage />;
  if (tab === "buyers" && segs.buyers === "market") return <MarketPage />;
  return <BuyersPage />;
}

function HomeHead() {
  const { book, t, openSheet } = usePhone();
  const n = book.alerts.length;
  const need = n === 1 ? t("v2.needOne") : t("v2.need", { n });
  return (
    <>
      <Phead
        title={t("hello")}
        lede={<>{t("date.line")}{n ? <> · <button className="lk" type="button" onClick={() => openSheet("alerts")}>{need}</button></> : null}</>}
        acts={
          <>
            <button className="btn" type="button" onClick={() => openSheet("more")}><Ic name="search" /><span>{t("v2.search")}</span></button>
            <button className="btn lime grow" type="button" onClick={() => openSheet("explain", "profit")}><Ic name="sum" /><span>{t("v2.seeSum")}</span></button>
          </>
        }
      />
      <Utabs tab="home" list={["overview", "charts"]} counts={{ charts: 12 }} />
    </>
  );
}

function HomePage() {
  const phone = usePhone();
  const { book, cat, day, t, heroMonths, setHeroMonths, open, profitPlay, homePlay } = phone;
  const months = book.months.map((month) => ({ name: month.name, profit: month.profit_paise / 100, sales: month.sales / 100 }));
  const shown = heroMonths === 6 ? months.slice(-6) : months;
  const profitTone = book.profit_paise < 0 ? "bad" : book.profit_paise > 0 ? "ok" : "";
  const prev = shown.length > 1 ? shown[shown.length - 2] : null;
  const cur = shown.length ? shown[shown.length - 1] : null;
  let change = null;
  if (prev && cur) {
    const pct = prev.profit ? Math.round(((cur.profit - prev.profit) / Math.abs(prev.profit)) * 100) : 0;
    const chg = (pct > 0 ? "+" : "") + pct + "%";
    change = (
      <>
        <span className="hero-prev">{t("v3.prevPeriod", { period: t("mo." + prev.name), prev: rupees(prev.profit * 100), chg })}</span>
        <span className={"hero-chg " + (pct >= 0 ? "up" : "down")}>{t("mo." + cur.name)} {signed((cur.profit - prev.profit) * 100)} · {chg}</span>
      </>
    );
  }
  const paidPct = book.paid_percent;
  const trucksAll = agreedTrucks(cat);
  const trucksDone = loadedTrucks(cat);
  const dueFarm = cat.farms.find((farm) => farm.tag === "due");
  const stockMax = Math.max(1, ...book.farms.map((farm) => farm.stock_nuts));
  const parts = [
    { cls: "c-lease", label: t("recon.lease"), value: book.lease_paid_paise, key: "due" },
    { cls: "c-wage", label: t("k.wages"), value: book.wages_paise, key: "wages" },
    { cls: "c-truck", label: t("k.truckSpend"), value: book.truck_spend_paise, key: "truck" },
    { cls: "c-profit", label: t("k.profit"), value: book.profit_paise, key: "profit" },
  ];
  const whole = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  const prices = cat.regions.map((region) => plainRate(region.with_top_paise || 0)).join(" · ");
  const bestPer = Math.max(...book.farms.map((farm) => Number(farm.nuts_per_tree) || 0));
  const weak = cat.farms.find((farm) => {
    const fig = bookFarm(book, farm.id);
    const per = Number(fig?.nuts_per_tree || 0);
    return bestPer && per < bestPer * 0.75 && timing(cat, farm, book.as_of).late;
  });
  const topBuyer = [...cat.buyers].map((buyer) => ({ buyer, nuts: buyer.agreements.reduce((sum, ag) => sum + ag.loads.reduce((inner, load) => inner + load.count, 0), 0) }))
    .sort((a, b) => b.nuts - a.nuts)[0];
  const nutTotal = cat.buyers.reduce((sum, buyer) => sum + buyer.agreements.reduce((inner, ag) => inner + ag.loads.reduce((n, load) => n + load.count, 0), 0), 0);
  const feedIcon: Record<string, [string, string]> = { Payment: ["bank", "ok"], Harvest: ["harvest", "lime"], Truck: ["truck", "warn"], Advance: ["wallet", "info"], Settlement: ["workers", "info"] };
  return (
    <>
      <HomeHead />
      <section className="card hero" id="profit-card">
        <button className="hero-fig" type="button" onClick={() => phone.openSheet("explain", "profit")}>
          <span className="kick">{t("k.profitYear")}</span>
          <span className={"big" + (profitTone ? " tone-" + profitTone : "")}>
            <ProfitCount paise={book.profit_paise} play={profitPlay} reduced={phone.reducedMotion} />
          </span>
        </button>
        <p className="hero-sub">
          <Pill kind={book.profit_paise >= 0 ? "ok" : "bad"}>{shareText(Math.abs(book.profit_paise), book.nut_sales_paise)} {t("v3.margin")}</Pill>
          {change}
          <span>{t("v3.profitSub", { earn: rupees(book.nut_sales_paise) })}</span>
        </p>
        <Seg className="" value={heroMonths} onChange={(value) => setHeroMonths(Number(value) === 6 ? 6 : 12)} options={[{ value: 6, label: t("v3.m6") }, { value: 12, label: t("v3.m12") }]} />
        <LineChart months={shown} draw={profitPlay} />
      </section>
      <section className="card owner decision-desk">
        <header className="card-h"><div><h2>{t("owner.decision")}</h2><p>{t("owner.decisionSub")}</p></div><Pill kind="lime">{t("v4.ownerPill")}</Pill></header>
        <div className="kpis">
          <Kpi className="lime" explain="cost" icon="sum" label={t("k.nutCost")} value={rupeesDec(book.cost_per_nut_paise)} sub={t("owner.row.nutCost")} />
          <Kpi className={book.cash_15.cash_paise < 0 ? "bad" : "lime"} tone={book.cash_15.cash_paise < 0 ? "bad" : "lime"} explain="cash" icon="wallet" label={t("owner.row.cash15")} value={rupees(book.cash_15.cash_paise)} sub={rupees(book.cash_15.collect_paise) + " " + t("v2.toGet") + " · " + rupees(book.cash_15.pay_farmers_paise + book.cash_15.pay_wages_paise) + " " + t("v2.toGive")} />
          <Kpi className={book.dependence.warn ? "warn" : "lime"} tone={book.dependence.warn ? "warn" : "ok"} explain="buyer" icon="buyers" label={t("owner.row.buyerDepend")} value={book.dependence.share} sub={book.dependence.name || ""} />
          <Kpi className={book.renewal.stop > 0 ? "warn" : "okish"} tone={book.renewal.stop > 0 ? "warn" : "ok"} explain="renew" icon="farms" label={t("owner.row.renewScore")} value={book.renewal.renew + "/" + cat.farms.length} sub={book.renewal.stop + " " + t("k.terminate")} />
        </div>
        <OwnerInsightRows section="overview" />
      </section>
      <Card title={t("v3.health")} sub={t("v3.healthSub")}>
        <div className="health">
          <button className={"ring" + (homePlay ? " ring-sweep" : "")} type="button" onClick={() => phone.openSheet("explain", "due")} aria-label={paidPct + "% " + t("v3.leasePaid")}>
            <svg viewBox="0 0 120 120">
              <circle className="trk" cx="60" cy="60" r="50" />
              <circle className="arc" cx="60" cy="60" r="50" pathLength={100} strokeDasharray={`${paidPct} 100`} style={{ ["--p" as string]: paidPct }} transform="rotate(-90 60 60)" />
            </svg>
            <span className="ring-c"><strong>{paidPct}%</strong><small>{t("v3.leasePaid")}</small></span>
          </button>
          <ul className="stats">
            <li><span>{t("k.cyclesDone")}</span><Pill kind="warn">{book.cycles_done} {t("k.of")} {book.cycles_expected}</Pill></li>
            <li><span>{t("v3.trucksLoaded")}</span><Pill kind={trucksDone < trucksAll ? "warn" : "ok"}>{trucksDone} {t("k.of")} {trucksAll}</Pill></li>
            <li><span>{t("k.onHand")}</span><Pill kind="ok">{num(book.stock_nuts)}</Pill></li>
          </ul>
        </div>
        <h3 className="sub-h">{t("v3.nextUp")}</h3>
        {book.alerts.length === 0 ? <Note>{t("v3.nothing")}</Note> : (
          <>
            <Rows>
              {book.alerts.slice(0, 3).map((item) => (
                <Row key={item.kind} lead={<Av icon={item.kind === "late_harvest" ? "harvest" : item.kind === "stock_truck" ? "stock" : "bank"} tone="warn" />} title={item.kind === "late_harvest" ? t("alert.late") : item.kind === "farmer_payment" ? t("alert.farmer") : item.kind === "buyer_balance" ? t("alert.buyer") : item.kind === "stock_truck" ? t("alert.stock") : t("alert.pay")} sub={[item.name || ""]} onClick={() => phone.openSheet("alerts")} />
              ))}
            </Rows>
            {book.alerts.length > 3 ? <button className="btn wide" type="button" onClick={() => phone.openSheet("alerts")}>{t("v3.allAlerts")} · {book.alerts.length}</button> : null}
          </>
        )}
      </Card>
      <div className="kpis">
        <Kpi id="stock-total" className="lime wide" explain="stock" icon="stock" label={t("k.onHand")} value={num(book.stock_nuts)} unit={t("k.nutsWord")} tone="ok" sub={num(book.available_nuts) + " " + t("k.available") + " · " + num(book.promised_nuts) + " " + t("k.committed")} extra={<span className="cols" aria-hidden="true">{book.farms.map((farm) => <i key={farm.id} className={farm.stock_nuts === stockMax ? "top" : undefined} style={{ height: Math.max(8, Math.round(farm.stock_nuts / stockMax * 100)) + "%" }} />)}</span>} />
        <Kpi explain="buyer" icon="buyers" label={t("v2.getFrom")} value={rupees(book.buyer_balance_paise)} tone="ok" sub={(book.dependence.name ? book.dependence.name + " · " : "") + t("v2.notProfit")} />
        <Kpi explain="due" icon="bank" label={t("v2.giveTo")} value={rupees(book.farmer_due_paise)} tone="bad" sub={t("cap.due", { amt: rupees(book.contract_paise) })} />
        <Kpi explain="earn" icon="harvest" label={t("k.earn")} value={rupees(book.nut_sales_paise)} tone="ok" sub={t("cap.earn", { nuts: num(book.harvested_nuts) })} />
        <Kpi explain="wages" icon="workers" label={t("k.wages")} value={rupees(book.wages_paise)} tone="warn" sub={t("cap.wage", { amt: rupees(book.open_advance_paise) })} />
        <Kpi explain="truck" icon="truck" label={t("k.truckSpend")} value={rupees(book.truck_spend_paise)} tone="warn" sub={cat.truck_spend.length + " × " + t("k.fuel")} />
        <Kpi explain="cycles" icon="clock" label={t("k.cyclesDone")} value={<>{book.cycles_done} {t("k.of")} {book.cycles_expected}</>} tone={dueFarm ? "warn" : "ok"} sub={dueFarm ? t("cap.dueFarm", { farm: dueFarm.name }) : ""} />
        <Kpi icon="farms" label={t("k.treesContract")} value={num(book.trees)} sub={t("cap.contract", { trees: num(book.trees) })} />
        <Kpi icon="file" label={t("k.contract")} value={rupees(book.contract_paise)} sub={farmCount(cat.farms.length, t)} />
      </div>
      <Card title={t("v2.rupee")} sub={t("v3.rupeeSub", { earn: rupees(book.nut_sales_paise) })}>
        <div className="split" role="img" aria-label={t("v2.rupee")}>
          {parts.map((part) => {
            const w = whole ? Math.max(0, part.value) / whole * 100 : 0;
            return w ? <span key={part.key} className={part.cls} style={{ flex: w.toFixed(2) + " 1 0" }} /> : null;
          })}
        </div>
        <Rows>
          {parts.map((part) => (
            <Row key={part.key} explain={part.key} title={<><i className={"dot " + part.cls} />{part.label}</>} amt={rupees(part.value)} amtCls={part.key === "profit" ? "get" : "give"} amtSmall={shareText(Math.max(0, part.value), whole)} />
          ))}
        </Rows>
      </Card>
      <Card title={t("k.stockFarm")} sub={t("v3.stockSub")}>
        <Rows>
          {[...book.farms].sort((a, b) => b.stock_nuts - a.stock_nuts).map((farm, i) => (
            <BarRow key={farm.id} explain={"stk:" + farm.id} name={farm.name} value={num(farm.stock_nuts)} pct={(farm.stock_nuts / stockMax) * 100} lead={i === 0} />
          ))}
        </Rows>
      </Card>
      <OwnerInsightCard section="stock" />
      <StockCountForm />
      <section className="card ai" id="ai-insights">
        <header className="card-h"><div><h2>{t("ai.label")}</h2></div><Pill kind="lime">{t("v3.aiPill")}</Pill></header>
        <ol>
          <li><Av icon="spark" tone="lime" /><span>{t("ai.cost", { cost: rupeesDec(book.cost_per_nut_paise), price: prices })}</span></li>
          <li><Av icon="spark" tone="lime" /><span>{t("ai.weak", { farm: weak?.name || "" })}</span></li>
          <li><Av icon="spark" tone="lime" /><span>{t("ai.loads", { buyer: topBuyer?.buyer.name || "", share: shareText(topBuyer?.nuts || 0, nutTotal), buyers: rupees(book.buyer_balance_paise), farmers: rupees(book.farmer_due_paise) })}</span></li>
        </ol>
        <p className="caption">{t("ai.note")}</p>
      </section>
      <Card title={t("k.recent")} sub={t("v3.activitySub")}>
        <Rows>
          {feedOf(cat).map((row, i) => {
            const look = feedIcon[row.kind] || ["file", ""];
            const sub = row.kind === "Payment" ? [row.who + " · " + row.farm + " · " + t(methodKey(row.method || "")), showDate(row.date)]
              : row.kind === "Harvest" ? [row.farm + " · " + t("k.cycle") + " " + row.cycle, showDate(row.date)]
              : row.kind === "Truck" ? [(row.note === "Fuel" ? t("k.fuel") : row.note || "") + " · " + row.truck, showDate(row.date)]
              : [row.detail || "", showDate(row.date)];
            return <Row key={i} lead={<Av icon={look[0]} tone={look[1]} />} title={t("kind." + row.kind)} sub={sub} amt={row.nuts != null ? num(row.nuts) : rupees(row.amount_paise || 0)} amtCls={row.kind === "Harvest" ? "get" : "give"} amtSmall={row.nuts != null ? t("k.nutsWord") : ""} />;
          })}
        </Rows>
      </Card>
      <p className="foot-note"><Ic name="info" /><span>{t("v2.tap")}</span></p>
    </>
  );
}

function ChartsPage() {
  const { book, cat, t, span, setSpan, open, openSheet, chartsDraw } = usePhone();
  const months = book.months.map((month) => ({ ...month, name: month.name, profit: month.profit_paise / 100, sales: month.sales / 100 }));
  let best = months[0];
  let worst = months[0];
  months.forEach((month) => {
    if (month.profit_paise > best.profit_paise) best = month;
    if (month.profit_paise < worst.profit_paise) worst = month;
  });
  const maxFarm = Math.max(1, ...book.farms.map((farm) => Math.abs(farm.profit_paise)));
  const maxFarmer = Math.max(1, ...book.farmers.map((farmer) => Math.abs(farmer.profit_paise)));
  const buyers = book.dependence.buyers;
  const maxBuyer = Math.max(1, ...buyers.map((buyer) => buyer.sales_paise));
  const climbers = cat.workers.filter((worker) => worker.pay_basis === "tree").map((worker) => ({
    ...worker,
    trees: cat.settlements.filter((row) => row.worker_id === worker.id).reduce((sum, row) => sum + row.qty, 0),
  }));
  const maxClimb = Math.max(1, ...climbers.map((worker) => worker.trees));
  const shares = cat.buyers.map((buyer) => ({ id: buyer.id, name: buyer.name, value: buyer.agreements.reduce((sum, ag) => sum + ag.loads.reduce((n, load) => n + load.count, 0), 0) }));
  const shareTotal = shares.reduce((sum, row) => sum + row.value, 0);
  const late = cat.farms.filter((farm) => timing(cat, farm, book.as_of).late);
  return (
    <>
      <HomeHead />
      <section className="card chart" id="chart-months">
        <header className="card-h"><div><h2>{t("k.byMonth")}</h2><p>{t("v2.monthLine", { a: t("mo." + best.name), av: rupees(best.profit_paise), b: t("mo." + worst.name), bv: signed(worst.profit_paise) })}</p></div><Pill kind="plain">{t("k.thisYear")}</Pill></header>
        <LineChart months={months} draw={chartsDraw} />
      </section>
      <Card title={t("v3.numbers")} sub={t("v3.numbersSub")} className="chart">
        <Rows>
          {book.months.map((month) => (
            <button key={month.name} type="button" className={"mo-row" + (month.profit_paise === 0 ? " none" : "")} onClick={() => openSheet("explain", "m:" + month.name)}>
              <i className={"dot " + (month.profit_paise === 0 ? "c-mut" : month.profit_paise < 0 ? "c-truck" : "c-profit")} />
              <span>{t("mo." + month.name)} {book.book_year}</span>
              <span className={"val" + (month.profit_paise < 0 ? " neg" : "")}>{month.profit_paise === 0 ? "—" : signed(month.profit_paise)}</span>
            </button>
          ))}
        </Rows>
      </Card>
      <Card title={t("v3.compare")} sub={t("v3.compareSub")}>
        <Seg className="full tall" value={span} onChange={(value) => setSpan(value as "month" | "quarter" | "year" | "all")} options={["month", "quarter", "year", "all"].map((item) => ({ value: item, label: t("span." + item) }))} />
      </Card>
      <Card title={t("k.byBuyer")} sub={buyers[0] ? t("v2.lead", { name: buyers[0].name, value: rupees(buyers[0].sales_paise) }) : t("k.emptySpan")} className="chart">
        <Rows>
          {buyers.map((buyer, i) => <BarRow key={buyer.buyer_id} explain={"by:" + buyer.buyer_id} name={buyer.name} value={rupees(buyer.sales_paise)} pct={(buyer.sales_paise / maxBuyer) * 100} lead={i === 0} tag={i === 0 ? <Tag className="lead">{t("k.top")}</Tag> : undefined} />)}
        </Rows>
      </Card>
      <Card title={t("k.byClimber")} className="chart">
        <Rows>
          {climbers.sort((a, b) => b.trees - a.trees).map((worker, i) => (
            <BarRow key={worker.id} name={worker.name} value={num(worker.trees) + " " + t("k.treesWord")} pct={(worker.trees / maxClimb) * 100} lead={i === 0} />
          ))}
        </Rows>
      </Card>
      <Card title={t("k.byFarmer")} className="chart">
        <Rows>
          {[...book.farmers].sort((a, b) => b.profit_paise - a.profit_paise).map((farmer, i) => (
            <BarRow key={farmer.id} explain={"fa:" + farmer.id} name={farmer.name} value={rupees(farmer.profit_paise)} pct={(Math.abs(farmer.profit_paise) / maxFarmer) * 100} neg={farmer.profit_paise < 0} lead={i === 0 && farmer.profit_paise > 0} />
          ))}
        </Rows>
      </Card>
      <Card title={t("k.byFarm")} className="chart">
        <Rows>
          {[...book.farms].sort((a, b) => b.profit_paise - a.profit_paise).map((farm, i) => (
            <BarRow key={farm.id} explain={"fm:" + farm.id} name={farm.name} value={rupees(farm.profit_paise)} pct={(Math.abs(farm.profit_paise) / maxFarm) * 100} neg={farm.profit_paise < 0} lead={i === 0 && farm.profit_paise > 0} />
          ))}
        </Rows>
      </Card>
      <Card title={t("k.byBuyer")} sub={t("v2.shareLine", { name: shares[0]?.name || "", share: shareText(shares[0]?.value || 0, shareTotal) })}>
        <div className="split" role="img">
          {shares.map((row, i) => <span key={row.id} className={["c-profit", "c-wage", "c-lease"][i] || "c-mut"} style={{ flex: (shareTotal ? row.value / shareTotal * 100 : 0).toFixed(2) + " 1 0" }} />)}
        </div>
        <Rows>
          {shares.map((row) => <Row key={row.id} title={row.name} amt={num(row.value)} amtSmall={shareText(row.value, shareTotal)} amtCls="mut" onClick={() => open("buyer", row.id)} />)}
        </Rows>
      </Card>
      <Card title={t("v3.trucksLoaded")} sub={t("v2.truckLine", { done: loadedTrucks(cat), all: agreedTrucks(cat) })}>
        <Note>{loadedTrucks(cat)} {t("k.of")} {agreedTrucks(cat)}</Note>
      </Card>
      <Card title={t("k.perTreeYear")}>
        <Rows>
          {book.farms.map((farm) => <Row key={farm.id} explain={"nut:" + farm.id} title={farm.name} sub={[num(farm.harvested_nuts) + " " + t("k.nutsWord") + " · " + farm.trees + " " + t("k.treesWord")]} amt={farm.nuts_per_tree} amtCls="mut" />)}
        </Rows>
      </Card>
      <Card title={t("k.nutCost")}>
        <Row explain="cost" title={t("k.nutCost")} amt={rupeesDec(book.cost_per_nut_paise)} amtCls="mut" />
      </Card>
      <Card title={t("k.lateHarvest")} sub={late.length ? t("v2.lateLine", { names: late.map((farm) => farm.name).join(", ") }) : t("v2.lateNone")}>
        <Rows>
          {late.map((farm) => <Row key={farm.id} title={<>{farm.name} <Tag className="bad">{t("k.late")}</Tag></>} sub={[t("k.cycle") + " " + timing(cat, farm, book.as_of).missed]} onClick={() => open("farm", farm.id)} />)}
        </Rows>
      </Card>
      <Card title={t("k.treesContract")} sub={num(book.trees) + " · " + book.cycles_done + " " + t("k.of") + " " + book.cycles_expected}>
        <Note>{t("date.line")}</Note>
      </Card>
    </>
  );
}

function FarmsHead({ acts }: { acts?: ReactNode }) {
  const { book, cat, t } = usePhone();
  return (
    <>
      <Phead title={t("tab.farms")} lede={t("v2.farmsLede", { farms: cat.farms.length, trees: num(book.trees) })} acts={acts} />
      <Utabs tab="farms" list={["farms", "farmers", "harvest", "map"]} counts={{ farms: cat.farms.length }} />
    </>
  );
}

function LeasePage() {
  const { book, cat, t, open } = usePhone();
  return (
    <>
      <FarmsHead />
      <Card title={t("seg.farms")} sub={t("k.leaseBook")}>
        <Rows>
          {cat.farms.map((farm) => {
            const fig = bookFarm(book, farm.id);
            const when = timing(cat, farm, book.as_of);
            const due = fig?.balance_paise || 0;
            return (
              <Row
                key={farm.id}
                lead={<Av icon="farms" tone={when.late ? "warn" : "lime"} />}
                title={<>{farm.name} {stateTag(farm.tag, t)}{when.late ? <Tag className="bad">{t("k.late")}</Tag> : null}</>}
                sub={[
                  (farmerOf(cat, farm.farmer_id)?.name || "") + " · " + farm.trees + " " + t("k.treesWord") + (when.days != null ? " · " + t("k.daysSince", { n: when.days }) : ""),
                  t("k.next") + " " + showDate(farm.next_due_on) + " · " + rupees(farm.next_due_paise),
                ]}
                amt={due > 0 ? rupees(due) : t("v2.settled")}
                amtCls={due > 0 ? "give" : "mut"}
                amtSmall={due > 0 ? t("k.balance") : ""}
                onClick={() => open("farm", farm.id)}
              />
            );
          })}
        </Rows>
      </Card>
      <Card title={t("k.perTreeYear")}>
        <Rows>
          {book.farms.map((farm) => (
            <Row key={farm.id} explain={"nut:" + farm.id} title={farm.name} sub={[num(farm.harvested_nuts) + " " + t("k.nutsWord") + " · " + farm.trees + " " + t("k.treesWord")]} amt={farm.nuts_per_tree} amtCls="mut" />
          ))}
        </Rows>
      </Card>
      <OwnerInsightCard section="farms" />
    </>
  );
}

function FarmersPage() {
  const { book, cat, t, open } = usePhone();
  return (
    <>
      <FarmsHead />
      <Kpi className="lime wide" explain="due" icon="bank" label={t("v2.giveTo")} value={rupees(book.farmer_due_paise)} tone="bad" sub={t("v2.farmerSub", { paid: rupees(book.lease_paid_paise), all: rupees(book.contract_paise) })} />
      <Card title={t("seg.farmers")} sub={t("k.stillOwed")}>
        <Rows>
          {cat.farmers.map((farmer) => {
            const farms = cat.farms.filter((farm) => farm.farmer_id === farmer.id);
            const due = farms.reduce((sum, farm) => sum + (bookFarm(book, farm.id)?.balance_paise || 0), 0);
            const trees = farms.reduce((sum, farm) => sum + farm.trees, 0);
            const places = [...new Set(farms.map((farm) => farm.place))].join(" · ");
            return (
              <div key={farmer.id}>
                <Row lead={<Av icon="bank" tone="info" />} title={farmer.name} sub={[places, farmCount(farms.length, t) + " · " + trees + " " + t("k.treesWord") + " · " + t("k.farmer360")]} amt={due > 0 ? rupees(due) : t("v2.settled")} amtCls={due > 0 ? "give" : "mut"} amtSmall={due > 0 ? t("v2.toGive") : ""} onClick={() => open("farmer", farmer.id)} />
                <div className="chips">
                  {farms.map((farm) => <button key={farm.id} type="button" className="chip" onClick={() => open("farm", farm.id)}><b>{farm.name}</b> {rupees(bookFarm(book, farm.id)?.balance_paise || 0)}</button>)}
                </div>
              </div>
            );
          })}
        </Rows>
      </Card>
    </>
  );
}

function HarvestPage() {
  const { book, cat, t, open, lock, flash, burst } = usePhone();
  const next = cat.cycles.find((cycle) => !cycle.done)?.n ?? cat.cycles[cat.cycles.length - 1]?.n ?? 1;
  const fillCycle = burst === "harvest" && flash === "cycle" ? book.cycles_done : 0;
  const editing = lock?.scope === "harvest" && Number(lock.subject.cycle_n) === next;
  const ahead = cat.cycles.filter((cycle) => !cycle.done).map((cycle) => cycle.n);
  const late = cat.farms.filter((farm) => timing(cat, farm, book.as_of).late);
  return (
    <>
      {editing ? <EditingBand /> : null}
      <FarmsHead acts={<HeaderLock scope="harvest" subject={{ cycle_n: next }} />} />
      {editing ? <HarvestForm cycle={next} farms={cat.farms} /> : null}
      {flash === "cycle" ? <p className="saved">{t("k.saved")}</p> : null}
      <Note>{t("harvest.lede", { done: book.cycles_done, all: book.cycles_expected, nuts: num(book.harvested_nuts) })}</Note>
      <Card>
        <div className="cyc" role="img" aria-label={book.cycles_done + " " + t("k.of") + " " + book.cycles_expected}>
          {cat.cycles.map((cycle) => (
            <div key={cycle.n} className={cycle.done ? "done" + (cycle.n === fillCycle ? " motion-fill" : "") : undefined}><b>{cycle.n}</b><small>{cycle.cycle_date ? showDate(cycle.cycle_date).split(" ").slice(0, 2).join(" ") : "—"}</small></div>
          ))}
        </div>
        <Note>{ahead.length ? t("cap.ahead", { list: ahead.join(", ") }) : t("cap.allCut")}</Note>
      </Card>
      {late.length ? (
        <Card title={t("k.lateHarvest")}>
          <Rows>
            {late.map((farm) => {
              const when = timing(cat, farm, book.as_of);
              return <Row key={farm.id} title={<>{farm.name} <Tag className="bad">{t("k.late")}</Tag></>} sub={[t("k.missed") + " " + t("k.cycle") + " " + (when.missed || "") + " · " + t("k.daysSince", { n: when.days || 0 })]} onClick={() => open("farm", farm.id)} />;
            })}
          </Rows>
        </Card>
      ) : null}
      {cat.cycles.filter((cycle) => cycle.done && cycle.lines.length).map((cycle) => {
        const nuts = cycle.lines.reduce((sum, line) => sum + (line.rain_hold ? 0 : line.nuts), 0);
        return (
          <Card key={cycle.n} title={t("k.cycle") + " " + cycle.n + " · " + showDate(cycle.cycle_date)} sub={num(nuts) + " " + t("k.nutsWord")}>
            <Rows>
              {cycle.lines.filter((line) => !line.rain_hold).map((line) => {
                const farm = catFarm(cat, line.farm_id);
                return (
                  <Row
                    key={line.farm_id}
                    title={<button className="link" type="button" onClick={() => open("farm", line.farm_id)}>{farm?.name}</button>}
                    sub={[farm ? farm.trees + " " + t("k.treesWord") + (line.show_per_tree && farm.trees ? " · " + (line.nuts / farm.trees) + " " + t("k.perTree") : "") : ""]}
                    amt={num(line.nuts)}
                    amtCls="mut"
                    amtSmall={t("k.nutsWord")}
                  />
                );
              })}
            </Rows>
          </Card>
        );
      })}
      <OwnerInsightCard section="harvest" />
    </>
  );
}

function MapPage() {
  const { book, cat, t, mapFarm, setMapFarm, mapCluster, setMapCluster, open } = usePhone();
  const picked = mapFarm && !mapCluster ? catFarm(cat, mapFarm) : null;
  const pinPx = (trees: number) => Math.round(44 + Math.max(0, Math.min(1, (trees - 70) / 180)) * 24);
  return (
    <>
      <FarmsHead />
      <Note>{t("v2.mapLede")}</Note>
      <Card>
        <div className="map" id="map-stage">
          <svg className="land" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="100" height="120" fill="#cfe3ee" />
            <path d="M16 20 C28 14 52 13 72 18 C80 28 84 48 76 66 C66 86 56 104 46 112 C36 104 26 86 20 66 C12 48 10 32 16 20Z" fill="#ece5c8" stroke="#12241a" strokeWidth=".6" />
            <path d="M22 36 C40 40 58 48 74 58" fill="none" stroke="#7fb0c8" strokeWidth="1" />
          </svg>
          <span className="place" style={{ left: "7%", top: "50%" }}>Pollachi</span>
          <span className="place" style={{ left: "54%", top: "58%" }}>Pattukkottai</span>
          <span className="you" style={{ left: cat.business.home_x_pct + "%", top: cat.business.home_y_pct + "%" }}>{t("k.you")}</span>
          {mapCluster ? (
            <button className="cluster" type="button" style={{ left: "46%", top: "36%" }} onClick={() => setMapCluster(false)}>{farmCount(cat.farms.length, t)} · {num(book.trees)} {t("k.treesWord")}</button>
          ) : cat.farms.map((farm) => {
            const size = pinPx(farm.trees);
            return (
              <span key={farm.id}>
                <button className={"pin " + farm.tag} type="button" aria-pressed={mapFarm === farm.id} style={{ left: farm.x_pct + "%", top: farm.y_pct + "%", width: size, height: size }} aria-label={farm.name + ", " + farm.trees + " " + t("k.treesWord")} onClick={() => setMapFarm(mapFarm === farm.id ? null : farm.id)}>
                  <span className="t">{farm.trees}</span>
                </button>
                {mapFarm === farm.id ? <span className="pin-name" style={{ left: farm.x_pct + "%", top: "calc(" + farm.y_pct + "% + " + (size / 2 + 8) + "px)" }}>{farm.name}</span> : null}
              </span>
            );
          })}
          <button className="zoom" type="button" onClick={() => setMapCluster(!mapCluster)}>{mapCluster ? t("k.separate") : t("k.cluster")}</button>
        </div>
        <p className="legend"><span><i className="dot c-profit" />{t("state.cut")}</span><span><i className="dot" style={{ background: "var(--warn)" }} />{t("state.soon")}</span><span><i className="dot" style={{ background: "var(--bad)" }} />{t("state.due")}</span></p>
        {picked ? (
          <div className="selected" id="map-pick">
            <Row title={<>{picked.name} {stateTag(picked.tag, t)}</>} sub={[farmerOf(cat, picked.farmer_id)?.name || "", picked.address, picked.trees + " " + t("k.treesWord")]} amt={rupees(bookFarm(book, picked.id)?.balance_paise || 0)} amtCls="give" amtSmall={t("k.balance")} />
            <button className="btn lime wide" type="button" onClick={() => open("farm", picked.id)}>{t("k.openLease")}</button>
          </div>
        ) : null}
      </Card>
    </>
  );
}

function FarmPage({ id }: { id: string }) {
  const { book, cat, t, open, lock, flash } = usePhone();
  const farm = catFarm(cat, id);
  const fig = bookFarm(book, id);
  if (!farm || !fig) return null;
  const farmer = farmerOf(cat, farm.farmer_id);
  const pct = fig.contract_paise ? (fig.lease_paid_paise / fig.contract_paise) * 100 : 0;
  const editing = lock?.scope === "farm" && lock.subject.farm_id === id;
  const when = timing(cat, farm, book.as_of);
  const choice = farm.decision?.choice || "renew";
  const price = fig.harvested_nuts ? Math.round(fig.nut_sales_paise / fig.harvested_nuts / 100) : 0;
  return (
    <>
      {editing ? <EditingBand /> : null}
      <Phead back kicker={t("k.leaseBook")} title={farm.name} lede={<>{t("state." + farm.tag)}{when.days != null ? " · " + t("k.daysSince", { n: when.days }) : ""} · {farm.place}</>} acts={<HeaderLock scope="farm" subject={{ farm_id: id }} />} />
      {editing ? <PaymentForm farmId={id} payee={farmer?.name || ""} /> : null}
      <section className="card book" id="lease-book">
        <div className="book-head">
          <p className="kicker">{t("k.yearLease")}</p>
          <span className="fig">{farm.trees} × {plainRate(farm.rate_paise || 0)} = {rupees(fig.contract_paise)}</span>
          <p className="sub">{showDate(farm.starts_on)} – {showDate(farm.ends_on)} · {t("k.paidTo")} {farmer?.name}</p>
        </div>
        <div className="meter"><span style={{ width: pct + "%" }} /></div>
        {flash === "payment" ? <p className="saved">{t("k.saved")}</p> : null}
        <p className="caption">{t("k.paid")} {rupees(fig.lease_paid_paise)} / {rupees(fig.contract_paise)}</p>
        <p className="kicker">{t("k.partPay")}</p>
        {farm.installments.map((pay) => (
          <div className="line" key={pay.paid_on + pay.amount_paise}>
            <span><strong>{showDate(pay.paid_on)}</strong><small>{pay.payee} · {t(methodKey(pay.method))}</small></span>
            <span><strong>{rupees(pay.amount_paise)}</strong></span>
          </div>
        ))}
        <div className="due"><span>{t("k.balance")}</span><strong>{rupees(fig.balance_paise)}</strong></div>
        <p className="kicker">{t("k.rentDue")}</p>
        <p className="txt"><strong>{showDate(farm.next_due_on)} · {rupees(farm.next_due_paise)}</strong></p>
        <p className="kicker">{t("k.renewOrEnd")}</p>
        <p className="txt"><strong>{choice === "terminate" ? t("k.terminate") : t("k.renew")}</strong><br />{farm.decision?.reason || t("k.noReason")}</p>
      </section>
      {farmer ? <button className="btn wide" type="button" onClick={() => open("farmer", farmer.id)}>{t("k.farmer360")} · {farmer.name}</button> : null}
      <Card title={t("k.performance")} sub={t("k.thisYear")}>
        <Sum>
          <Li label={t("k.revenue") + " · " + num(fig.harvested_nuts) + " × ₹" + price} value={rupees(fig.nut_sales_paise)} />
          <Li label={t("k.lease")} value={"− " + rupees(fig.lease_paid_paise)} />
          <Li label={t("k.wagesAttr")} value={"− " + rupees(fig.attributed_wages_paise)} />
          <Li label={t("k.profit")} value={rupees(fig.profit_paise)} kind="sum" />
        </Sum>
        <Note>{t("cap.wageSplit")}</Note>
      </Card>
    </>
  );
}

function FarmerPage({ id }: { id: string }) {
  const { book, cat, t, open } = usePhone();
  const person = farmerOf(cat, id);
  if (!person) return null;
  const farms = cat.farms.filter((farm) => farm.farmer_id === id);
  const due = farms.reduce((sum, farm) => sum + (bookFarm(book, farm.id)?.balance_paise || 0), 0);
  const trees = farms.reduce((sum, farm) => sum + farm.trees, 0);
  const years = [...new Set(cat.history.filter((row) => farms.some((farm) => farm.id === row.farm_id)).map((row) => row.year))];
  return (
    <>
      <Phead back kicker={t("k.farmer360")} title={person.name} />
      <Kpi className="lime wide" icon="bank" label={t("k.stillOwed")} value={rupees(due)} sub={farmCount(farms.length, t) + " · " + trees + " " + t("k.treesWord")} />
      <Card title={t("v2.bank")}>
        <Sum>
          <Li label={t("k.places")} value={[...new Set(farms.map((farm) => farm.place))].join(" · ")} />
          <Li label={t("k.home")} value={person.place} />
          <Li label={t("method.Bank")} value={person.bank} />
          <Li label={t("k.account")} value={person.account} />
          <Li label={t("k.ifsc")} value={person.ifsc} />
          <Li label={t("k.share")} value={rupees(person.wage_share_paise || 0)} />
        </Sum>
      </Card>
      <Card title={"2026 · " + t("k.thisYear")} sub={farmCount(farms.length, t)}>
        {farms.map((farm) => {
          const fig = bookFarm(book, farm.id);
          return (
            <div key={farm.id}>
              <Row title={<>{farm.name} {stateTag(farm.tag, t)}</>} sub={[farm.place + " · " + farm.address, t("k.openLease")]} amt={rupees(fig?.balance_paise || 0)} amtCls="give" amtSmall={t("k.balance")} onClick={() => open("farm", farm.id)} />
              <Sum>
                <Li label={farm.trees + " " + t("k.treesWord") + " · " + t("k.contract")} value={rupees(fig?.contract_paise || 0)} />
                <Li label={t("k.nuts")} value={num(fig?.harvested_nuts || 0)} />
                <Li label={t("k.profit")} value={rupees(fig?.profit_paise || 0)} kind="sum" />
                <Li label={t("k.next") + " · " + showDate(farm.next_due_on)} value={rupees(farm.next_due_paise)} />
                {farm.installments.map((pay) => <Li key={pay.paid_on} label={showDate(pay.paid_on) + " · " + pay.payee + " · " + t(methodKey(pay.method))} value={rupees(pay.amount_paise)} />)}
              </Sum>
            </div>
          );
        })}
      </Card>
      {years.map((year) => {
        const rows = cat.history.filter((row) => row.year === year && farms.some((farm) => farm.id === row.farm_id));
        const profit = rows.reduce((sum, row) => sum + row.revenue_paise - row.lease_paid_paise - row.wage_paise, 0);
        return (
          <Card key={year} title={year + " · " + t("k.prior")} sub={t("k.profit") + " " + rupees(profit)}>
            {rows.map((row) => {
              const farm = catFarm(cat, row.farm_id);
              const contract = row.trees * row.rate_paise;
              return (
                <div key={row.farm_id}>
                  <Row title={farm?.name || row.farm_id} amt={rupees(row.revenue_paise - row.lease_paid_paise - row.wage_paise)} amtCls="mut" amtSmall={t("k.profit")} />
                  <Sum>
                    <Li label={row.trees + " " + t("k.treesWord") + " × " + plainRate(row.rate_paise) + " · " + t("k.contract")} value={rupees(contract)} />
                    <Li label={t("k.cycles")} value={row.cycles_done + " / " + row.cycles_expected} />
                    <Li label={t("k.nuts")} value={num(row.nuts)} />
                    <Li label={t("k.revenue")} value={rupees(row.revenue_paise)} />
                    <Li label={t("k.lease")} value={"− " + rupees(row.lease_paid_paise)} />
                    <Li label={t("k.wages")} value={"− " + rupees(row.wage_paise)} />
                    <Li label={t("k.balance")} value={rupees(contract - row.lease_paid_paise)} />
                  </Sum>
                </div>
              );
            })}
            <Note>{t("cap.notThisYear")}</Note>
          </Card>
        );
      })}
    </>
  );
}

function PayHead({ acts }: { acts?: ReactNode }) {
  const { t } = usePhone();
  return <><Phead title={t("tab.pay")} lede={t("nav.pay")} acts={acts} /><Utabs tab="pay" list={["workers", "truck"]} /></>;
}

function PayPage() {
  const { book, cat, t, open, lock, payDays, flash } = usePhone();
  const run = payDays === 15 ? book.pay_run_15 : book.pay_run;
  const openAdv = cat.advances.filter((row) => row.open);
  const carry = openAdv.length > 0 && openAdv.every((row) => row.mode === "carry");
  const dates = eachDay(run.start, run.end);
  const range = payDays === 15 ? t("range15") : t("range10");
  const editing = lock?.scope === "pay";
  return (
    <>
      {editing ? <EditingBand /> : null}
      <PayHead acts={<HeaderLock scope="pay" subject={{}} />} />
      {editing ? <PayRunForm /> : null}
      {flash === "advance" || flash === "pay" ? <p className="saved">{t("k.saved")}</p> : null}
      <Kpi className="lime wide" icon="workers" label={t("k.settlement") + " · " + range} value={rupees(run.net_paise)} sub={run.posted ? t("k.postedNet") : t("cap.november")} />
      <Note>{payDays} {t("k.days")} · {range}{openAdv.length ? " · " + (carry ? t("k.carry") : t("k.deduct")) : ""} · {t("cap.table", { amt: rupees(book.wages_paise) })}</Note>
      <Card id="pay-run" title={t("k.thisRun")}>
        <Sum>
          <Li label={t("k.gross")} value={rupees(run.gross_paise)} />
          <Li label={carry ? t("k.carried") : t("k.deducted")} value={(carry ? "" : "− ") + rupees(carry ? book.open_advance_paise : run.take_paise)} />
          <Li label={t("k.net")} value={rupees(run.net_paise)} kind="sum" />
        </Sum>
        <Rows>
          {run.rows.map((row) => {
            const worker = cat.workers.find((item) => item.id === row.worker_id);
            if (!worker) return null;
            const advance = openAdv.find((item) => item.worker_id === worker.id);
            return (
              <Row
                key={row.worker_id}
                lead={<Initial name={worker.name} />}
                title={<>{worker.name}{advance ? <Tag className="bad">{t("k.advance")} {rupees(advance.amount_paise)}</Tag> : null}</>}
                sub={[
                  t(roleKey(worker.role)) + " · " + t(genderKey(worker.gender)) + " · " + (worker.pay_basis === "tree" ? ((payDays === 15 ? worker.qty_15 : worker.qty_10) || 0) + " " + t("k.treesWord") + " × " + plainRate(worker.rate_paise || 0) : row.present_days + " " + t("k.dayMany") + " × " + plainRate(worker.rate_paise || 0)),
                  t("k.attendance") + " " + row.present_days + " " + t("k.of") + " " + dates.length + " · " + t("k.employee360"),
                ]}
                amt={rupees(row.net_paise)}
                amtCls="give"
                amtSmall={t("k.net")}
                onClick={() => open("slip", worker.id)}
              />
            );
          })}
        </Rows>
      </Card>
      <Card title={t("k.attendance")} sub={range}>
        <p className="legend"><span><i className="pre" />{t("k.present")}</span><span><i className="abs" />{t("k.absent")}</span></p>
        {cat.workers.map((worker) => {
          const row = run.rows.find((item) => item.worker_id === worker.id);
          const present = row?.present_days || 0;
          return (
            <div className="attend" key={worker.id}>
              <div className="hd"><strong>{worker.name}</strong><span>{present} {t("k.of")} {dates.length}</span></div>
              <div className="days">
                {dates.map((day) => {
                  const absent = cat.attendance.some((item) => item.worker_id === worker.id && item.day === day && item.absent);
                  return <span key={day} className={"day" + (absent ? " abs" : "")} aria-label={showDate(day) + " " + (absent ? t("k.absent") : t("k.present"))}>{Number(day.slice(8))}</span>;
                })}
              </div>
              <p className="caption">{worker.pay_basis === "tree" ? t("k.attendBeside", { n: (payDays === 15 ? worker.qty_15 : worker.qty_10) || 0 }) : t("k.attendDays", { n: present })}</p>
            </div>
          );
        })}
      </Card>
      <Card title={t("k.rates")} sub={t("v3.ratesSub")}>
        <Sum>
          <Li label={t("k.role") + " · " + t("k.paidBy")} value={t("k.women") + " / " + t("k.men")} kind="head" />
          {["climber", "collector", "driver"].map((role) => {
            const group = cat.workers.filter((worker) => worker.role === role);
            const show = (gender: string) => {
              const rates = [...new Set(group.filter((worker) => worker.gender === gender).map((worker) => plainRate(worker.rate_paise || 0)))];
              return rates.length ? rates.join(", ") : "—";
            };
            const basis = group[0]?.pay_basis === "tree" ? t("k.perTree") : t("k.perDay");
            return <Li key={role} label={t(roleKey(role)) + " · " + basis} value={show("female") + " / " + show("male")} />;
          })}
        </Sum>
      </Card>
      <OwnerInsightCard section="pay" />
    </>
  );
}

function SlipPage({ id }: { id: string }) {
  const { book, cat, t, lock, payDays, flash, formKey, refreshBook, burst, pulseMotion } = usePhone();
  const run = payDays === 15 ? book.pay_run_15 : book.pay_run;
  const worker = cat.workers.find((item) => item.id === id);
  const row = run.rows.find((item) => item.worker_id === id);
  if (!worker || !row) return null;
  const advance = cat.advances.find((item) => item.worker_id === id && item.open);
  const dates = eachDay(run.start, run.end);
  const range = payDays === 15 ? t("range15") : t("range10");
  const past = cat.settlements.filter((item) => item.worker_id === id);
  const posted = past.reduce((sum, item) => sum + item.net_paise, 0);
  const climbed = past.reduce((sum, item) => sum + item.qty, 0);
  const nuts = past.reduce((sum, item) => sum + item.nuts, 0);
  const gross = past.reduce((sum, item) => sum + item.gross_paise, 0);
  const perNut = nuts ? Math.round(gross / nuts) : 0;
  const editing = lock?.scope === "pay";
  let advanceLine = t("k.none");
  if (advance && advance.mode === "carry") advanceLine = rupees(advance.amount_paise) + " · " + t("k.carried");
  if (advance && advance.mode !== "carry") advanceLine = "− " + rupees(advance.amount_paise) + " · " + t("k.deducted");
  return (
    <>
      {editing ? <EditingBand /> : null}
      <Phead back kicker={t("k.employee360")} title={worker.name} lede={t(roleKey(worker.role)) + " · " + t(genderKey(worker.gender)) + " · " + plainRate(worker.rate_paise || 0) + " " + (worker.pay_basis === "tree" ? t("k.perTree") : t("k.perDay"))} acts={<HeaderLock scope="pay" subject={{}} />} />
      <Kpi className="lime wide" icon="wallet" label={t("k.net") + " · " + t("k.thisRun")} value={rupees(row.net_paise)} sub={t("slip.period", { range, days: payDays })} />
      <Card id="pay-slip">
        <Sum>
          <Li label={t("k.thisRun")} value={rupees(row.gross_paise)} />
          <Li label={t("k.advance")} value={advanceLine} />
          <Li label={t("k.net")} value={rupees(row.net_paise)} kind="sum" />
          <Li label={t("k.account")} value={worker.bank + " · " + worker.account} kind="aside" />
        </Sum>
      </Card>
      <Sms
        phone={worker.phone}
        message={t("sms.pay", { name: worker.name, amount: rupees(row.net_paise) })}
        subjectType="wage_slip"
        subjectId={worker.id}
        share={cat.shares?.["wage_slip:" + worker.id]}
      />
      <Card title={t("k.invoice")}>
        <Path
          invoice={"slip:" + worker.id}
          state={worker.invoice_status}
          canAdvance={editing}
          motionStep={burst === "invoice"}
          onAdvance={() => advanceInvoice({ subject_type: "wage_slip", subject_id: worker.id }).then(() => refreshBook()).then(() => pulseMotion("invoice"))}
        />
      </Card>
      <Card title={t("k.attendance")} sub={range}>
        {flash === "attendance" ? <p className="saved">{t("k.saved")}</p> : null}
        {editing ? <AttendEditor key={formKey} workerId={worker.id} dates={dates} /> : (
          <div className="attend">
            <div className="hd"><strong>{worker.name}</strong><span>{row.present_days} {t("k.of")} {dates.length}</span></div>
            <div className="days">
              {dates.map((day) => {
                const absent = cat.attendance.some((item) => item.worker_id === worker.id && item.day === day && item.absent);
                return <span key={day} className={"day" + (absent ? " abs" : "")}>{Number(day.slice(8))}</span>;
              })}
            </div>
            <p className="caption">{worker.pay_basis === "tree" ? t("k.attendBeside", { n: (payDays === 15 ? worker.qty_15 : worker.qty_10) || 0 }) : t("k.attendDays", { n: row.present_days })}</p>
          </div>
        )}
      </Card>
      <Card title={t("v3.past")} sub={t("cap.past")}>
        <Sum>
          {past.map((item) => <Li key={item.settled_on + item.period_label} label={showDate(item.settled_on) + " · " + item.period_label + " · " + t("th.gross") + " " + rupees(item.gross_paise)} value={rupees(item.net_paise)} />)}
          <Li label={t("k.postedNet")} value={rupees(posted)} kind="sum" />
          {advance ? <Li label={t("k.given") + " " + showDate(advance.given_on) + " · " + t("k.stillOpen")} value={rupees(advance.amount_paise)} kind="aside" /> : null}
        </Sum>
      </Card>
      <Card title={t("k.performance")}>
        <p className="note">{t(worker.pay_basis === "tree" ? "perf.trees" : "perf.days", { n: num(climbed), nuts: num(nuts) })}</p>
        <p className="note">{t("owner.row.wagePerNut")} · {worker.name} · {rupeesDec(perNut)}</p>
        <p className="note">{t("owner.row.climberFarm")} · {t("k.none")}</p>
      </Card>
    </>
  );
}

function TruckPage() {
  const { book, cat, t, look } = usePhone();
  return (
    <>
      <PayHead />
      <Kpi className="lime wide" explain="truck" icon="truck" label={t("k.truckSpend")} value={rupees(book.truck_spend_paise)} sub={cat.truck_spend.length + " × " + t("k.fuel")} />
      <Card title={t("seg.truck")}>
        <Rows>
          {cat.truck_spend.map((spend) => (
            <Row key={spend.id} lead={<Av icon="truck" tone="warn" />} title={(spend.note === "Fuel" ? t("k.fuel") : spend.note) + " · " + spend.truck_no} sub={[showDate(spend.spent_on)]} amt={rupees(spend.amount_paise)} amtCls="give" />
          ))}
        </Rows>
      </Card>
      <img className="truck-art" src={truckSrc(look)} alt="" />
    </>
  );
}

function BuyersHead() {
  const { t } = usePhone();
  return <><Phead title={t("tab.buyers")} lede={t("buyers.lede")} /><Utabs tab="buyers" list={["buyers", "market"]} /></>;
}

function BuyersPage() {
  const { book, cat, t, open, look } = usePhone();
  const rolls = cat.buyers.map((buyer) => ({ buyer, ...buyerRoll(buyer) }));
  const amount = rolls.reduce((sum, row) => sum + row.amount, 0);
  const advance = rolls.reduce((sum, row) => sum + row.advance, 0);
  return (
    <>
      <BuyersHead />
      <div className="kpis">
        <Kpi className="lime wide nocols" explain="buyer" icon="buyers" label={t("v2.getFrom")} value={rupees(book.buyer_balance_paise)} tone="ok" sub={t("v2.buyerSub", { amt: rupees(amount), adv: rupees(advance) })} />
        <Kpi id="stock-on-hand" explain="stock" icon="stock" label={t("k.onHand")} value={num(book.stock_nuts)} unit={t("k.nutsWord")} sub={t("v2.stockSub", { h: num(book.harvested_nuts), l: num(book.loaded_nuts) })} />
      </div>
      <OwnerInsightCard section="buyers" />
      <Card title={t("v3.directory")} sub={t("recon.buyerShort")}>
        <Rows>
          {rolls.map(({ buyer, balance, loads }) => (
            <Row key={buyer.id} lead={<Av icon="buyers" tone="lime" />} title={buyer.name} sub={[buyer.address, t("k.broker") + " " + (buyer.broker?.name || t("k.none")) + " · " + t("v2.loadsN", { n: loads })]} amt={balance > 0 ? rupees(balance) : t("v2.settled")} amtCls={balance > 0 ? "get" : "mut"} amtSmall={balance > 0 ? t("k.balance") : ""} onClick={() => open("buyer", buyer.id)} />
          ))}
        </Rows>
      </Card>
      <img className="truck-art" src={truckSrc(look)} alt="" />
    </>
  );
}

function BuyerPage({ id }: { id: string }) {
  const { book, cat, t, look, lock, flash, refreshBook, burst, pulseMotion } = usePhone();
  const buyer = cat.buyers.find((item) => item.id === id);
  if (!buyer) return null;
  const roll = buyerRoll(buyer);
  const phone = buyer.broker?.phone || buyer.contact;
  const agreement = buyer.agreements[0];
  const editing = Boolean(agreement && lock?.scope === "buyer" && lock.subject.agreement_id === agreement.id);
  return (
    <>
      {editing ? <EditingBand /> : null}
      <Phead back kicker={t("kind.Buyer")} title={buyer.name} lede={buyer.address} acts={agreement ? <HeaderLock scope="buyer" subject={{ agreement_id: agreement.id }} /> : undefined} />
      {editing && agreement ? <LoadForm agreementId={agreement.id} price={plainRate(agreement.price_paise || 0)} /> : null}
      <div className="kpis">
        <Kpi className="lime wide nocols" icon="buyers" label={t("recon.buyerShort")} value={rupees(roll.balance)} sub={t("v2.buyerSub", { amt: rupees(roll.amount), adv: rupees(roll.advance) })} />
      </div>
      <Sms
        phone={phone}
        message={t("sms.buyer", { name: buyer.name, amount: rupees(roll.balance) })}
        subjectType="buyer"
        subjectId={buyer.id}
        share={cat.shares?.["buyer:" + buyer.id]}
      />
      <Card title={t("k.contact")} sub={t("v3.contactSub")}>
        <Sum>
          <Li label={t("k.contact")} value={buyer.contact} />
          <Li label={t("method.Bank")} value={buyer.bank} />
          <Li label={t("k.account")} value={buyer.account} />
          <Li label={t("k.ifsc")} value={buyer.ifsc} />
          <Li label={t("k.broker")} value={buyer.broker?.name || t("k.none")} />
          <Li label={t("k.broker") + " · " + t("k.phone")} value={buyer.broker?.phone || "—"} />
        </Sum>
      </Card>
      <Kpi id="stock-on-hand" explain="stock" icon="stock" label={t("k.onHand")} value={num(book.stock_nuts)} unit={t("k.nutsWord")} />
      {flash === "load" ? <p className="saved">{t("k.saved")}</p> : null}
      {buyer.agreements.map((agreement) => {
        const done = agreement.loads.length;
        const pct = agreement.trucks ? Math.min(100, done / agreement.trucks * 100) : 0;
        const sales = agreement.loads.reduce((sum, load) => sum + loadAmount(load.count, load.price_paise), 0);
        const advance = agreement.loads.reduce((sum, load) => sum + (load.advance_paise || 0), 0);
        return (
          <Card key={agreement.id} title={t("k.agreement") + " · " + plainRate(agreement.price_paise || 0)} sub={t("v3.agreementSub", { done, all: agreement.trucks })}>
            <div className={"meter striped" + (burst === "load" && flash === "load" ? " motion-grow" : "")}><span style={{ width: pct + "%" }} /></div>
            <div className="items">
              {agreement.loads.map((load) => {
                const bal = loadAmount(load.count, load.price_paise) - (load.advance_paise || 0);
                const region = cat.regions[0];
                return (
                  <div className={"item" + (burst === "load" && flash === "load" && load.id === agreement.loads[agreement.loads.length - 1]?.id ? " motion-settle" : "")} key={load.id}>
                    <span className="v">{rupees(loadAmount(load.count, load.price_paise))}</span>
                    <strong>{load.truck_no}</strong>
                    <small>{showDate(load.loaded_on)} · {load.marks} {t("k.marks")}</small>
                    <small>{num(load.count)} × {plainRate(load.price_paise || 0)} · {t("k.advanceIn")} {rupees(load.advance_paise || 0)}</small>
                    {bal > 0 ? <Pill kind="warn">{rupees(bal)}</Pill> : <Pill kind="ok">{t("v2.settled")}</Pill>}
                    <p className="caption owner-load-note">{t("owner.row.truckPhoto")} · {plainRate(load.price_paise || 0)} vs {plainRate(region?.with_top_paise || 0)} {t("k.withTop")}</p>
                  </div>
                );
              })}
            </div>
            <div className="totals">
              <div><small>{t("v3.sales")}</small><strong>{rupees(sales)}</strong></div>
              <div><small>{t("k.advanceIn")}</small><strong>{rupees(advance)}</strong></div>
              <div className="hot"><small>{t("k.balance")}</small><strong>{rupees(sales - advance)}</strong></div>
            </div>
            <Note>{t("cap.marks")}</Note>
            <Path
              invoice={agreement.id}
              state={agreement.invoice_status}
              canAdvance={editing}
              motionStep={burst === "invoice"}
              onAdvance={() => advanceInvoice({ subject_type: "agreement", subject_id: agreement.id }).then(() => refreshBook()).then(() => pulseMotion("invoice"))}
            />
          </Card>
        );
      })}
      <img className="truck-art" src={truckSrc(look)} alt="" />
    </>
  );
}

function MarketPage() {
  const { book, cat, t, open } = usePhone();
  const avg = (() => {
    let nuts = 0;
    let paise = 0;
    cat.buyers.forEach((buyer) => buyer.agreements.forEach((agreement) => agreement.loads.forEach((load) => {
      nuts += load.count;
      paise += load.count * (load.price_paise || 0);
    })));
    return nuts ? Math.round(paise / nuts) : 0;
  })();
  const market = cat.regions[0]?.with_top_paise || 0;
  return (
    <>
      <BuyersHead />
      <Kpi className="lime wide" explain="buyer" icon="market" label={t("v2.getFrom")} value={rupees(book.buyer_balance_paise)} tone="ok" />
      <OwnerInsightCard section="market" />
      <Note>{t("market.lede")}</Note>
      {cat.regions.map((region) => {
        const names = cat.farms.filter((farm) => farm.region_id === region.id).map((farm) => farm.name).join(" · ");
        return (
          <Card key={region.id} title={region.name} sub={t("k.noted") + " " + showDate(region.noted_on)}>
            <Sum>
              <Li label={t("k.farm")} value={names || "—"} kind="aside" />
              <Li label={t("k.withTop") + " · " + t("k.perNut")} value={plainRate(region.with_top_paise || 0)} kind="sum" />
              <Li label={t("k.without") + " · " + t("k.perNut")} value={plainRate(region.without_top_paise || 0)} />
            </Sum>
          </Card>
        );
      })}
      <Card title={t("k.buyerPrice")} sub={t("v3.priceSub")}>
        <Rows>
          <Row explain="cost" title={t("k.nutCost")} sub={[t("k.costSpend")]} amt={rupeesDec(book.cost_per_nut_paise)} amtCls="mut" />
          {cat.buyers.flatMap((buyer) => buyer.agreements.map((agreement) => (
            <Row key={agreement.id} title={buyer.name} sub={[t("cap.trucks", { done: agreement.loads.length, all: agreement.trucks })]} amt={plainRate(agreement.price_paise || 0)} amtCls="mut" amtSmall={t("k.perNut")} onClick={() => open("buyer", buyer.id)} />
          )))}
        </Rows>
      </Card>
    </>
  );
}
