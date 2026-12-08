import { useEffect, useState } from "react";
import { fetchExplain, type ExplainPayload } from "./api";
import { Ic } from "./icons";
import { usePhone } from "./phone";
import { num, rupees, rupeesDec, showDate, signed } from "./format";
import { farmerOf } from "./model";
import { Av, Li, Note, Sum } from "./ui";

export function Sheets() {
  const phone = usePhone();
  const { sheet, explain, closeSheet, t } = phone;
  if (!sheet) return null;
  return (
    <>
      <div id="scrim" onClick={closeSheet} />
      <section id="sheet" role="dialog" aria-modal="true" data-sheet-kind={sheet} aria-label={t("v3.settings")}>
        {sheet === "alerts" ? <Alerts /> : null}
        {sheet === "more" ? <More /> : null}
        {sheet === "settings" ? <Settings /> : null}
        {sheet === "explain" && explain ? <Explain k={explain} /> : null}
      </section>
    </>
  );
}

function Close() {
  const { closeSheet, t } = usePhone();
  return <button className="rb" type="button" onClick={closeSheet} aria-label={t("k.close")}><Ic name="x" /></button>;
}

function formatPayRange(start?: string, end?: string) {
  if (!start || !end) return "";
  return [start, end].map((iso) => {
    const date = new Date(iso + "T12:00:00");
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }).join("–");
}

function Alerts() {
  const { book, t, open, goTab, closeSheet, setSeg, alertsMotion } = usePhone();
  const openAlert = (kind: string, id?: string) => {
    closeSheet();
    if (kind === "late_harvest") { goTab("farms"); setSeg("farms", "harvest"); }
    else if (kind === "farmer_payment" && id) open("farm", id);
    else if (kind === "buyer_balance" && id) open("buyer", id);
    else if (kind === "stock_truck") goTab("home");
    else if (kind === "pay_ready") { goTab("pay"); setSeg("pay", "workers"); }
  };
  return (
    <>
      <div className="grab" />
      <header className="sheet-head"><div><h2>{t("alert.bell")}</h2><span className="fig">{book.alerts.length}</span></div><Close /></header>
      <div className="sheet-body">
        <div id="alert-list" className={alertsMotion ? "motion-in" : undefined}>
          {book.alerts.map((item, i) => {
            const icon = item.kind === "late_harvest" ? "harvest" : item.kind === "farmer_payment" ? "bank" : item.kind === "buyer_balance" ? "buyers" : item.kind === "stock_truck" ? "stock" : "wallet";
            const tone = item.kind === "stock_truck" ? "lime" : item.kind === "buyer_balance" ? "info" : "warn";
            const title = item.kind === "late_harvest" ? t("alert.late") : item.kind === "farmer_payment" ? t("alert.farmer") : item.kind === "buyer_balance" ? t("alert.buyer") : item.kind === "stock_truck" ? t("alert.stock") : t("alert.pay");
            let detail = "";
            if (item.kind === "late_harvest") detail = t("alert.lateDetail", { farm: item.name || "", n: item.cycle_n || "", days: item.days ?? "" });
            if (item.kind === "farmer_payment") detail = t("alert.farmerDetail", { farm: item.name || "", date: item.due_on ? showDate(item.due_on) : "", amount: rupees(item.amount_paise || 0) });
            if (item.kind === "buyer_balance") detail = t("alert.buyerDetail", { name: item.name || "", amount: rupees(item.amount_paise || 0) });
            if (item.kind === "stock_truck") detail = t("alert.stockDetail", { nuts: num(item.stock_nuts || 0), truck: num(item.truck_size || 0) });
            if (item.kind === "pay_ready") detail = t("alert.payDetail", { range: formatPayRange(item.start, item.end), amount: rupees(item.net_paise || 0) });
            return (
              <button key={i} type="button" className="alert" onClick={() => openAlert(item.kind, item.farm_id || item.buyer_id)}>
                <Av icon={icon} tone={tone} />
                <span><strong>{title}</strong><span className="d">{detail}</span></span>
                <Ic name="chev" />
              </button>
            );
          })}
        </div>
        <Note>{t("alert.rules")}</Note>
      </div>
    </>
  );
}

function More() {
  const phone = usePhone();
  const { t, q, setQ, cat, goTab, setSeg, open, closeSheet, tab, segs, detail } = phone;
  const query = q.trim().toLowerCase();
  const hits: { kind: string; label: string; sub: string; run: () => void }[] = [];
  if (query) {
    cat.farmers.forEach((farmer) => {
      if ((farmer.name + " " + farmer.place).toLowerCase().includes(query)) hits.push({ kind: t("kind.Farmer"), label: farmer.name, sub: farmer.place, run: () => open("farmer", farmer.id) });
    });
    cat.farms.forEach((farm) => {
      const farmer = farmerOf(cat, farm.farmer_id);
      if ((farm.name + " " + farm.place + " " + farm.address + " " + (farmer?.name || "")).toLowerCase().includes(query)) {
        hits.push({ kind: t("kind.Farm"), label: farm.name, sub: (farmer?.name || "") + " · " + farm.trees + " " + t("k.treesWord"), run: () => open("farm", farm.id) });
      }
    });
    cat.workers.forEach((worker) => {
      if ((worker.name + " " + worker.role + " " + worker.gender).toLowerCase().includes(query)) {
        hits.push({ kind: t("kind.Worker"), label: worker.name, sub: t(worker.role), run: () => open("slip", worker.id) });
      }
    });
    cat.buyers.forEach((buyer) => {
      const broker = buyer.broker?.name || "";
      if ((buyer.name + " " + buyer.address + " " + broker).toLowerCase().includes(query)) {
        hits.push({ kind: t("kind.Buyer"), label: buyer.name, sub: broker, run: () => open("buyer", buyer.id) });
      }
    });
  }
  const jump = (tabName: "home" | "farms" | "pay" | "buyers", seg: string) => {
    closeSheet();
    goTab(tabName);
    setSeg(tabName, seg);
  };
  const on = (tabName: typeof tab, seg: string) => !detail && tab === tabName && segs[tabName] === seg;
  return (
    <>
      <div className="grab" />
      <header className="sheet-head"><div><h2>{t("v3.everyPage")}</h2></div><Close /></header>
      <div className="sheet-body">
        <label className="search">
          <span className="sr">{t("v2.search")}</span>
          <Ic name="search" />
          <input id="q" type="search" autoComplete="off" value={q} placeholder={t("search.ph")} aria-label={t("search.aria")} onChange={(event) => setQ(event.target.value)} />
        </label>
        <div id="results">
          {query && hits.length === 0 ? <Note>{t("k.searchNone")}</Note> : null}
          {hits.slice(0, 8).map((hit) => (
            <button key={hit.kind + hit.label} type="button" onClick={() => { closeSheet(); hit.run(); }}>
              <small>{hit.kind}</small>{hit.label}<small>{hit.sub}</small>
            </button>
          ))}
        </div>
        <div className="quick">
          <button type="button" onClick={() => jump("pay", "workers")}><Ic name="workers" /><span>{t("nav.pay")}</span></button>
          <button type="button" onClick={() => jump("farms", "harvest")}><Ic name="harvest" /><span>{t("seg.harvest")}</span></button>
          <button type="button" onClick={() => jump("farms", "map")}><Ic name="map" /><span>{t("seg.map")}</span></button>
        </div>
        <div className="pages">
          <div className="pg">
            <button type="button" className="pg-h" aria-current={on("home", "overview") ? "page" : undefined} onClick={() => jump("home", "overview")}><Av icon="home" tone="lime" />{t("tab.home")}</button>
            <div className="chips">
              <button type="button" className="chip" aria-current={on("home", "overview") ? "page" : undefined} onClick={() => jump("home", "overview")}>{t("seg.overview")}</button>
              <button type="button" className="chip" aria-current={on("home", "charts") ? "page" : undefined} onClick={() => jump("home", "charts")}>{t("seg.charts")}</button>
            </div>
          </div>
          <div className="pg">
            <button type="button" className="pg-h" aria-current={tab === "farms" || detail?.kind === "farm" || detail?.kind === "farmer" ? "page" : undefined} onClick={() => jump("farms", "farms")}><Av icon="farms" tone="lime" />{t("tab.farms")}</button>
            <div className="chips">
              <button type="button" className="chip" onClick={() => jump("farms", "farms")}>{t("seg.farms")}</button>
              <button type="button" className="chip" onClick={() => jump("farms", "farmers")}>{t("seg.farmers")}</button>
              <button type="button" className="chip" onClick={() => jump("farms", "harvest")}>{t("seg.harvest")}</button>
              <button type="button" className="chip" onClick={() => jump("farms", "map")}>{t("seg.map")}</button>
            </div>
          </div>
          <div className="pg">
            <button type="button" className="pg-h" onClick={() => jump("pay", "workers")}><Av icon="pay" tone="lime" />{t("tab.pay")}</button>
            <div className="chips">
              <button type="button" className="chip" onClick={() => jump("pay", "workers")}>{t("seg.workers")}</button>
              <button type="button" className="chip" onClick={() => jump("pay", "truck")}>{t("seg.truck")}</button>
            </div>
          </div>
          <div className="pg">
            <button type="button" className="pg-h" onClick={() => jump("buyers", "buyers")}><Av icon="buyers" tone="lime" />{t("tab.buyers")}</button>
            <div className="chips">
              <button type="button" className="chip" onClick={() => jump("buyers", "buyers")}>{t("seg.buyers")}</button>
              <button type="button" className="chip" onClick={() => jump("buyers", "market")}>{t("seg.market")}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Settings() {
  const { t, lang, setLang, look, setLook, logo, cycleLogo, theme, cycleTheme, mark, signOut } = usePhone();
  return (
    <>
      <div className="grab" />
      <header className="sheet-head"><div><h2>{t("v3.settings")}</h2></div><Close /></header>
      <div className="sheet-body">
        <div className="set-row"><span>{t("lang.group")}</span>
          <div className="seg" role="group">
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
            <button type="button" aria-pressed={lang === "ta"} onClick={() => setLang("ta")}>தமிழ்</button>
          </div>
        </div>
        <div className="set-row"><span>{t("v2.look")}</span>
          <div className="seg" role="group">
            <button type="button" aria-pressed={look === "photo"} onClick={() => setLook("photo")}>{t("v2.photos")}</button>
            <button type="button" aria-pressed={look === "sketch"} onClick={() => setLook("sketch")}>{t("v2.sketches")}</button>
          </div>
        </div>
        <div className="set-logo-row"><span className="mark-wrap"><img src={mark} alt="" /></span><span className="logo-name">{t("v4.logo." + logo)}</span></div>
        <button className="btn wide logo-cycle" type="button" onClick={cycleLogo}>{t("v4.logo")}: {t("v4.logo." + logo)}</button>
        <p className="caption">{t("v4.logoHint")}</p>
        <button className="btn wide theme-cycle" type="button" onClick={cycleTheme}>{t("v4.theme")}: {t("v4.theme." + theme)}</button>
        <p className="caption">{t("v4.themeHint")}</p>
        <button className="btn wide signout" type="button" onClick={signOut}><Ic name="out" /><span>{t("signout")}</span></button>
      </div>
    </>
  );
}

function figureOf(data: ExplainPayload, t: (key: string) => string) {
  if (data.figure_kind === "nuts") return num(Number(data.figure_text || 0));
  if (data.figure_kind === "text") return data.figure_text || "";
  if (data.figure_paise == null) return "—";
  if (data.key.startsWith("m:") && data.figure_paise === 0) return "—";
  if (data.key === "cost" || data.title_key === "k.nutCost") return rupeesDec(data.figure_paise);
  if (data.key.startsWith("m:")) return signed(data.figure_paise);
  return rupees(data.figure_paise);
}

function lineValue(line: ExplainPayload["lines"][number], t: (key: string) => string) {
  if (line.value_text != null) return line.value_text;
  if (line.value_paise == null) return "";
  const paise = line.value_paise;
  if (line.label_key === "k.nutCost") return rupeesDec(Math.abs(paise));
  if (paise < 0) return "− " + rupees(-paise);
  return rupees(paise);
}

function Explain({ k }: { k: string }) {
  const { t } = usePhone();
  const [data, setData] = useState<ExplainPayload | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    fetchExplain(k)
      .then((payload) => { if (!cancelled) setData(payload); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [k]);
  if (failed) return <Note>{t("k.need")}</Note>;
  if (!data) return null;
  const title = data.title_key.includes(".") ? t(data.title_key) : data.title_key;
  const figure = figureOf(data, t);
  return (
    <>
      <div className="grab" />
      <header className="sheet-head"><div><h2>{title}</h2><span className="fig">{figure}</span></div><Close /></header>
      <div className="sheet-body">
        <Sum>
          {data.lines.map((line) => (
            <Li
              key={line.label_key + String(line.value_paise) + String(line.value_text)}
              label={line.label_key.includes(".") || line.label_key.startsWith("k.") || line.label_key.startsWith("v2.") || line.label_key.startsWith("recon.") || line.label_key.startsWith("method.") || line.label_key.startsWith("owner.") ? t(line.label_key) : line.label_key}
              value={lineValue(line, t)}
              kind={line.kind || undefined}
            />
          ))}
        </Sum>
        {k === "profit" ? <Note>{t("v2.tap")}</Note> : null}
      </div>
    </>
  );
}