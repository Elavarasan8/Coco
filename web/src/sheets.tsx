import { Ic } from "./icons";
import { usePhone } from "./phone";
import { Av, Li, Note, Sum } from "./ui";
import { num, rupees, rupeesDec, shareText, showDate, signed } from "./format";
import { bookFarm, buyerRoll, farmerOf } from "./model";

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

function Alerts() {
  const { book, t, open, goTab, closeSheet, setSeg } = usePhone();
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
        <div id="alert-list">
          {book.alerts.map((item, i) => {
            const icon = item.kind === "late_harvest" ? "harvest" : item.kind === "farmer_payment" ? "bank" : item.kind === "buyer_balance" ? "buyers" : item.kind === "stock_truck" ? "stock" : "wallet";
            const tone = item.kind === "stock_truck" ? "lime" : item.kind === "buyer_balance" ? "info" : "warn";
            const title = item.kind === "late_harvest" ? t("alert.late") : item.kind === "farmer_payment" ? t("alert.farmer") : item.kind === "buyer_balance" ? t("alert.buyer") : item.kind === "stock_truck" ? t("alert.stock") : t("alert.pay");
            let detail = "";
            if (item.kind === "late_harvest") detail = t("alert.lateDetail", { farm: item.name || "", n: item.cycle_n || "", days: item.days ?? "" });
            if (item.kind === "farmer_payment") detail = t("alert.farmerDetail", { farm: item.name || "", date: showDate(item.due_on), amount: rupees(item.amount_paise || 0) });
            if (item.kind === "buyer_balance") detail = t("alert.buyerDetail", { name: item.name || "", amount: rupees(item.amount_paise || 0) });
            if (item.kind === "stock_truck") detail = t("alert.stockDetail", { nuts: num(item.stock_nuts || 0), truck: num(item.truck_size || 0) });
            if (item.kind === "pay_ready") detail = t("alert.payDetail", { range: t("range10"), amount: rupees(item.net_paise || 0) });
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

function Explain({ k }: { k: string }) {
  const { book, cat, t, day } = usePhone();
  let title = t("k.profit");
  let figure = rupees(book.profit_paise);
  const lines: { label: string; value: string; kind?: string }[] = [];
  const push = (label: string, value: string, kind?: string) => lines.push({ label, value, kind });
  if (k === "profit") {
    push(t("k.earn"), rupees(book.nut_sales_paise));
    push(t("recon.lease"), "− " + rupees(book.lease_paid_paise));
    push(t("k.wages"), "− " + rupees(book.wages_paise));
    push(t("k.truckSpend"), "− " + rupees(book.truck_spend_paise));
    push(t("k.profit"), rupees(book.profit_paise), "sum");
  } else if (k === "due") {
    title = t("v2.giveTo");
    figure = rupees(book.farmer_due_paise);
    push(t("k.contract"), rupees(book.contract_paise));
    push(t("k.paid"), rupees(book.lease_paid_paise));
    push(t("k.balance"), rupees(book.farmer_due_paise), "sum");
  } else if (k === "earn") {
    title = t("k.earn");
    figure = rupees(book.nut_sales_paise);
    push(t("k.nuts"), num(book.harvested_nuts));
    push(t("k.earn"), rupees(book.nut_sales_paise), "sum");
  } else if (k === "buyer") {
    title = t("v2.getFrom");
    figure = rupees(book.buyer_balance_paise);
    cat.buyers.forEach((buyer) => {
      const roll = buyerRoll(buyer);
      push(buyer.name, rupees(roll.balance));
    });
  } else if (k === "wages") {
    title = t("k.wages");
    figure = rupees(book.wages_paise);
    push(t("k.wages"), rupees(book.wages_paise), "sum");
    push(t("k.advance"), rupees(book.open_advance_paise));
  } else if (k === "truck") {
    title = t("k.truckSpend");
    figure = rupees(book.truck_spend_paise);
    cat.truck_spend.forEach((spend) => push(showDate(spend.spent_on) + " · " + spend.truck_no, rupees(spend.amount_paise)));
  } else if (k === "stock") {
    title = t("k.onHand");
    figure = num(book.stock_nuts);
    push(t("k.nuts"), num(book.harvested_nuts));
    push(t("k.loaded"), num(book.loaded_nuts));
    push(t("k.onHand"), num(book.stock_nuts), "sum");
    push(t("k.available"), num(book.available_nuts));
    push(t("k.committed"), num(book.promised_nuts));
  } else if (k === "cost") {
    title = t("k.nutCost");
    figure = rupeesDec(book.cost_per_nut_paise);
    push(t("k.lease"), rupees(book.lease_paid_paise));
    push(t("k.wages"), rupees(book.wages_paise));
    push(t("k.truckSpend"), rupees(book.truck_spend_paise));
    push(t("k.nuts"), num(book.harvested_nuts));
    push(t("k.nutCost"), rupeesDec(book.cost_per_nut_paise), "sum");
  } else if (k === "cash") {
    title = t("owner.row.cash15");
    figure = rupees(book.cash_15.cash_paise);
    push(t("v2.toGet"), rupees(book.cash_15.collect_paise));
    push(t("v2.giveTo"), rupees(book.cash_15.pay_farmers_paise));
    push(t("k.wages"), rupees(book.cash_15.pay_wages_paise));
    push(t("owner.row.cash15"), rupees(book.cash_15.cash_paise), "sum");
  } else if (k === "renew") {
    title = t("owner.row.renewScore");
    figure = book.renewal.renew + "/" + cat.farms.length;
    push(t("k.renew"), String(book.renewal.renew));
    push(t("k.terminate"), String(book.renewal.stop));
  } else if (k.startsWith("m:")) {
    const name = k.slice(2);
    const month = book.months.find((row) => row.name === name);
    title = t("mo." + name);
    figure = month && month.profit_paise ? signed(month.profit_paise) : "—";
    if (month) {
      push(t("k.earn"), rupees(month.sales));
      push(t("recon.lease"), rupees(month.lease));
      push(t("k.wages"), rupees(month.wages));
      push(t("k.truckSpend"), rupees(month.truck));
      push(t("k.profit"), month.profit_paise ? signed(month.profit_paise) : "—", "sum");
    }
  } else if (k.startsWith("stk:") || k.startsWith("nut:") || k.startsWith("fm:")) {
    const id = k.slice(k.indexOf(":") + 1);
    const farm = bookFarm(book, id);
    title = farm?.name || id;
    figure = k.startsWith("nut:") ? (farm?.nuts_per_tree || "") : rupees(farm?.profit_paise || 0);
    if (k.startsWith("stk:") && farm) figure = num(farm.stock_nuts);
    if (farm) {
      push(t("k.nuts"), num(farm.harvested_nuts));
      push(t("k.onHand"), num(farm.stock_nuts));
      push(t("k.profit"), rupees(farm.profit_paise), "sum");
    }
  } else if (k.startsWith("fa:")) {
    const farmer = book.farmers.find((row) => row.id === k.slice(3));
    title = farmer?.name || "";
    figure = rupees(farmer?.profit_paise || 0);
    if (farmer) push(t("k.profit"), rupees(farmer.profit_paise), "sum");
  } else if (k.startsWith("by:")) {
    const buyer = cat.buyers.find((row) => row.id === k.slice(3));
    const roll = buyer ? buyerRoll(buyer) : null;
    title = buyer?.name || "";
    figure = rupees(roll?.balance || 0);
    if (roll) push(t("k.balance"), rupees(roll.balance), "sum");
  } else if (k === "day") {
    title = t("owner.row.dayBook");
    figure = rupees(day.cash_out_paise + day.bank_out_paise);
    push(t("method.By hand"), rupees(day.cash_out_paise));
    push(t("method.Bank"), rupees(day.bank_out_paise));
  } else {
    figure = shareText(book.profit_paise, book.nut_sales_paise);
  }
  return (
    <>
      <div className="grab" />
      <header className="sheet-head"><div><h2>{title}</h2><span className="fig">{figure}</span></div><Close /></header>
      <div className="sheet-body">
        <Sum>{lines.map((line) => <Li key={line.label + line.value} label={line.label} value={line.value} kind={line.kind} />)}</Sum>
        {k === "profit" ? <Note>{t("v2.tap")}</Note> : null}
      </div>
    </>
  );
}
