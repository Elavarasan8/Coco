import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { beginMotionVisit, useReducedMotion } from "./motion";
import { acquireLock, ApiFail, dropLock, forgot, loadBook, loadInsights, openSample, signIn, signOut as endSession, type Book, type Catalog, type DayBook, type InsightSection } from "./api";
import { LanguageProvider, translate, type Lang } from "./i18n";
import { groveSrc, Ic, logoSrc, LOGOS, THEMES } from "./icons";
import { PhoneProvider, type Detail, type HeldLock, type LockScope, type Segs, type SheetName, type TabName } from "./phone";
import { Screen } from "./screens";
import { Sheets } from "./sheets";
import { catFarm, farmerOf } from "./model";

function readStored(key: string, allowed: string[], fallback: string) {
  try {
    const value = localStorage.getItem(key);
    if (value && allowed.includes(value)) return value;
  } catch {
    /* keep the fallback */
  }
  return fallback;
}

const EMPTY_SEGS: Segs = { home: "overview", farms: "farms", pay: "workers", buyers: "buyers" };

export function App() {
  const [lang, setLangState] = useState<Lang>(readStored("coconut-lease-lang", ["en", "ta"], "en") as Lang);
  const [theme, setTheme] = useState(readStored("coconut-lease-theme", THEMES, "forest"));
  const [logo, setLogo] = useState(readStored("coconut-lease-logo", LOGOS, "classic"));
  const [look, setLookState] = useState<"photo" | "sketch">(readStored("coconut-lease-look", ["photo", "sketch"], "photo") as "photo" | "sketch");
  const [book, setBook] = useState<Book | null>(null);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [day, setDay] = useState<DayBook | null>(null);
  const [insights, setInsights] = useState<Record<string, InsightSection>>({});
  const [who, setWho] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [hint, setHint] = useState(false);
  const [tab, setTab] = useState<TabName>("home");
  const [segs, setSegs] = useState<Segs>(EMPTY_SEGS);
  const [detail, setDetail] = useState<Detail>(null);
  const [stack, setStack] = useState<{ tab: TabName; segs: Segs; detail: Detail; y: number }[]>([]);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [explain, setExplain] = useState<string | null>(null);
  const [heroMonths, setHeroMonths] = useState<6 | 12>(12);
  const [span, setSpan] = useState<"month" | "quarter" | "year" | "all">("year");
  const [mapFarm, setMapFarm] = useState<string | null>(null);
  const [mapCluster, setMapCluster] = useState(false);
  const [q, setQ] = useState("");
  const [lock, setLock] = useState<HeldLock | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [payDays, setPayDays] = useState<10 | 15>(10);
  const [viewNav, setViewNav] = useState<"" | "fwd" | "back">("");
  const [homePlayActive, setHomePlayActive] = useState(false);
  const [chartsDraw, setChartsDraw] = useState(false);
  const [profitEpoch, setProfitEpoch] = useState(0);
  const [burst, setBurst] = useState<string | null>(null);
  const [alertsMotion, setAlertsMotion] = useState(false);
  const homePlayedRef = useRef(false);
  const chartsPlayedRef = useRef(false);
  const alertsPlayedRef = useRef(false);
  const reducedMotion = useReducedMotion();

  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);

  function pulseMotion(kind: string) {
    if (reducedMotion) return;
    setBurst(kind);
    window.setTimeout(() => setBurst(null), 650);
  }
  const mark = logoSrc(logo);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = translate(lang, "v4.appName");
    try { localStorage.setItem("coconut-lease-lang", lang); } catch { /* ignore */ }
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("coconut-lease-theme", theme); } catch { /* ignore */ }
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.look = look;
    try { localStorage.setItem("coconut-lease-look", look); } catch { /* ignore */ }
  }, [look]);
  useEffect(() => {
    try { localStorage.setItem("coconut-lease-logo", logo); } catch { /* ignore */ }
  }, [logo]);
  useEffect(() => {
    document.body.classList.toggle("app-on", !!book);
  }, [book]);

  useLayoutEffect(() => {
    const mq = window.matchMedia("(min-width: 960px)");
    const apply = () => document.documentElement.classList.toggle("desk-app", mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useLayoutEffect(() => {
    const key = sheet === "more" ? "more" : detail ? (detail.kind === "slip" ? "pay" : detail.kind === "buyer" ? "buyers" : "farms") : tab;
    function measure() {
      const top = document.getElementById("top");
      if (top && top.offsetHeight) document.documentElement.style.setProperty("--top", top.offsetHeight + "px");
      const tabs = document.getElementById("tabs");
      const ind = document.getElementById("tab-ind");
      if (!tabs || !ind) return;
      const btn = tabs.querySelector(`[data-tab="${key}"]`) as HTMLElement | null;
      if (!btn) return;
      ind.style.width = btn.offsetWidth + "px";
      ind.style.transform = "translateX(" + btn.offsetLeft + "px)";
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  async function enter(kind: "sample" | "form") {
    setError("");
    if (kind === "form" && (!who.trim() || !pass.trim())) {
      setError(t("login.error"));
      return;
    }
    try {
      const user = kind === "sample" ? await openSample() : await signIn(who.trim(), pass.trim());
      const saved = readStored("coconut-lease-lang", ["en", "ta"], "");
      if (!saved && (user.locale === "en" || user.locale === "ta")) setLangState(user.locale);
      const [nextBook, nextCat, nextDay] = await loadBook();
      const nextInsights = await loadInsights();
      setBook(nextBook);
      setCat(nextCat);
      setDay(nextDay);
      setInsights(nextInsights);
      setTab("home");
      setSegs(EMPTY_SEGS);
      setDetail(null);
      setStack([]);
      setSheet(null);
      window.scrollTo(0, 0);
      beginMotionVisit();
      homePlayedRef.current = false;
      chartsPlayedRef.current = false;
      alertsPlayedRef.current = false;
      setHomePlayActive(false);
      setChartsDraw(false);
      setProfitEpoch(0);
    } catch {
      setError(t("login.error"));
    }
  }

  useEffect(() => {
    if (!book || reducedMotion) return;
    if (tab === "home" && segs.home === "overview" && !detail && !homePlayedRef.current) {
      homePlayedRef.current = true;
      setHomePlayActive(true);
      const id = window.setTimeout(() => setHomePlayActive(false), 1200);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [book, tab, segs.home, detail, reducedMotion]);

  useEffect(() => {
    if (!book || reducedMotion) return;
    if (tab === "home" && segs.home === "charts" && !chartsPlayedRef.current) {
      chartsPlayedRef.current = true;
      setChartsDraw(true);
      const id = window.setTimeout(() => setChartsDraw(false), 900);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [book, tab, segs.home, reducedMotion]);

  async function refreshBook() {
    const [nextBook, nextCat, nextDay] = await loadBook();
    const nextInsights = await loadInsights();
    setBook(nextBook);
    setCat(nextCat);
    setDay(nextDay);
    setInsights(nextInsights);
  }

  async function releaseLock(current: HeldLock | null = lock) {
    if (!current) return;
    setLock(null);
    setFlash(null);
    try { await dropLock(current.id); } catch { /* a save already closed it */ }
  }

  const phone = useMemo(() => {
    if (!book || !cat || !day) return null;
    return {
      lang,
      t,
      setLang: (next: Lang) => setLangState(next),
      book,
      cat,
      day,
      insights,
      refreshBook,
      tab,
      segs,
      detail,
      setSeg: (nextTab: TabName, seg: string) => {
        void releaseLock();
        setViewNav("");
        setSegs((current) => ({ ...current, [nextTab]: seg }));
        setDetail(null);
        setSheet(null);
        window.scrollTo(0, 0);
      },
      goTab: (next: TabName) => {
        void releaseLock();
        setViewNav("");
        setStack([]);
        setDetail(null);
        setTab(next);
        setSheet(null);
        setExplain(null);
        window.scrollTo(0, 0);
      },
      open: (kind: "farm" | "farmer" | "slip" | "buyer", id: string) => {
        void releaseLock();
        setViewNav(reducedMotion ? "" : "fwd");
        setStack((current) => [...current, { tab, segs, detail, y: window.scrollY }]);
        setDetail({ kind, id });
        if (kind === "farm" || kind === "farmer") setTab("farms");
        if (kind === "slip") setTab("pay");
        if (kind === "buyer") setTab("buyers");
        setSheet(null);
        window.scrollTo(0, 0);
        window.setTimeout(() => setViewNav(""), 280);
      },
      back: () => {
        void releaseLock();
        setViewNav(reducedMotion ? "" : "back");
        setStack((current) => {
          const next = current.slice();
          const was = next.pop();
          if (was) {
            setTab(was.tab);
            setSegs(was.segs);
            setDetail(was.detail);
            window.scrollTo(0, was.y);
          } else setDetail(null);
          return next;
        });
        setSheet(null);
        window.setTimeout(() => setViewNav(""), 280);
      },
      sheet,
      explain,
      openSheet: (next: SheetName, key?: string) => {
        if (next === "alerts" && !reducedMotion && !alertsPlayedRef.current) {
          alertsPlayedRef.current = true;
          setAlertsMotion(true);
          window.setTimeout(() => setAlertsMotion(false), 400);
        }
        setSheet(next);
        setExplain(key || null);
      },
      closeSheet: () => { setSheet(null); setExplain(null); },
      heroMonths,
      setHeroMonths: (next: 6 | 12) => {
        setHeroMonths((current) => {
          if (current !== next) setProfitEpoch((epoch) => epoch + 1);
          return next;
        });
      },
      span,
      setSpan,
      mapFarm,
      setMapFarm,
      mapCluster,
      setMapCluster,
      q,
      setQ,
      look,
      setLook: setLookState,
      logo,
      cycleLogo: () => setLogo((current) => LOGOS[(LOGOS.indexOf(current) + 1) % LOGOS.length]),
      theme,
      cycleTheme: () => setTheme((current) => THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]),
      mark,
      lock,
      flash,
      notice,
      formKey,
      beginEdit: async (scope: LockScope, subject: Record<string, string | number>) => {
        setNotice(null);
        setFlash(null);
        if (lock) {
          try { await dropLock(lock.id); } catch { /* already closed */ }
          setLock(null);
        }
        try {
          const got = await acquireLock({ scope, ...subject });
          setLock({ id: got.id, scope, version: got.version_seen ?? 0, subject: got.subject || subject });
          setFormKey((n) => n + 1);
        } catch (err) {
          if (err instanceof ApiFail && err.status === 409) {
            if (err.payload.holder) setNotice(err.payload.holder);
            setLock(null);
            await refreshBook().catch(() => undefined);
          }
        }
      },
      finishEdit: () => { void releaseLock(); },
      cancelDraft: () => setFormKey((n) => n + 1),
      afterSave: async (kind: string) => {
        setLock(null);
        setFlash(kind);
        await refreshBook();
        if (kind === "load" || kind === "cycle") pulseMotion(kind === "cycle" ? "harvest" : kind);
      },
      failSave: async (error: unknown) => {
        if (!(error instanceof ApiFail) || error.status !== 409) return;
        if (error.payload.holder) setNotice(error.payload.holder);
        setLock(null);
        setFlash(null);
        await refreshBook().catch(() => undefined);
      },
      payDays,
      setPayDays,
      reducedMotion,
      homePlay: homePlayActive,
      profitPlay: homePlayActive || profitEpoch > 0,
      chartsDraw,
      burst,
      pulseMotion,
      alertsMotion,
      signOut: () => {
        void releaseLock();
        endSession().catch(() => undefined);
        setBook(null);
        setCat(null);
        setDay(null);
        setPass("");
        setSheet(null);
        window.scrollTo(0, 0);
      },
    };
  }, [lang, book, cat, day, insights, tab, segs, detail, sheet, explain, heroMonths, span, mapFarm, mapCluster, q, look, logo, theme, mark, stack, lock, flash, notice, formKey, payDays, reducedMotion, homePlayActive, chartsDraw, profitEpoch, burst, alertsMotion]);

  let crumb = "";
  if (book && cat) {
    if (detail?.kind === "farm") crumb = catFarm(cat, detail.id)?.name || "";
    else if (detail?.kind === "farmer") crumb = farmerOf(cat, detail.id)?.name || "";
    else if (detail?.kind === "slip") crumb = cat.workers.find((worker) => worker.id === detail.id)?.name || "";
    else if (detail?.kind === "buyer") crumb = cat.buyers.find((buyer) => buyer.id === detail.id)?.name || "";
    else crumb = t("seg." + segs[tab]);
  }
  const tabKey = sheet === "more" ? "more" : detail ? (detail.kind === "slip" ? "pay" : detail.kind === "buyer" ? "buyers" : "farms") : tab;
  const pageKey = detail ? detail.kind : tab + ":" + segs[tab];

  return (
    <LanguageProvider lang={lang}>
      {!book ? <section id="login" data-view="Sign in">
        <div className="login-wrap">
          <header className="login-top">
            <div className="login-brand">
              <span className="mark-wrap login-mark"><img src={mark} alt="" id="login-mark" /></span>
              <div className="login-titles">
                <span className="word">{t("v4.appName")}</span>
                <span className="logo-name">{t("v4.logo." + logo)}</span>
              </div>
            </div>
            <div className="seg" role="group" aria-label={t("lang.group")}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLangState("en")}>EN</button>
              <button type="button" aria-pressed={lang === "ta"} onClick={() => setLangState("ta")}>தமிழ்</button>
            </div>
          </header>
          <div className="login-pic" id="login-pic" role="img" aria-label="" style={{ backgroundImage: `url("${groveSrc(look)}")` }}>
            <span className="login-chip">{t("v3.chip")}</span>
          </div>
          <form className="login-body" autoComplete="off" onSubmit={(event) => { event.preventDefault(); enter("form"); }}>
            <h1>{t("v3.welcome")}</h1>
            <p className="login-tag">{t("v3.tagline")}</p>
            <label><span>{t("login.who")}</span>
              <input id="who" name="who" type="text" inputMode="email" autoCapitalize="off" autoComplete="off" value={who} onChange={(event) => setWho(event.target.value)} />
            </label>
            <label><span>{t("login.pass")}</span>
              <input id="pass" name="pass" type="password" autoComplete="off" value={pass} onChange={(event) => setPass(event.target.value)} />
            </label>
            <p className="login-error" id="login-error" hidden={!error}>{error}</p>
            <div className="login-prefs">
              <button className="btn pref logo-cycle" type="button" onClick={() => setLogo((current) => LOGOS[(LOGOS.indexOf(current) + 1) % LOGOS.length])}>{t("v4.logo")}: {t("v4.logo." + logo)}</button>
              <button className="btn pref theme-cycle" type="button" onClick={() => setTheme((current) => THEMES[(THEMES.indexOf(current) + 1) % THEMES.length])}>{t("v4.theme")}: {t("v4.theme." + theme)}</button>
            </div>
            <button className="btn lime" type="submit">{t("login.submit")}</button>
            <button className="btn" type="button" id="sample" onClick={() => enter("sample")}>{t("login.sample")}</button>
            <div className="login-foot">
              <button className="login-link" type="button" aria-expanded={hint} aria-controls="forgot-note" onClick={() => { setHint((open) => !open); forgot().catch(() => undefined); }}>{t("login.forgot")}</button>
              <button className="look-swap" type="button" aria-pressed={look === "sketch"} onClick={() => setLookState(look === "sketch" ? "photo" : "sketch")}>{t("v2.lookSwap")}</button>
            </div>
            <p className="login-hint" id="forgot-note" hidden={!hint}>{t("login.hint")}</p>
          </form>
        </div>
      </section> : null}

      {phone && book && cat ? (
        <PhoneProvider value={phone}>
          <div id="app">
            <header id="top">
              <button className="brand" type="button" data-tab="home" aria-label={t("v4.appName")} onClick={() => phone.goTab("home")}>
                <span className="mark-wrap"><img className="mark" src={mark} alt="" /></span>
                <span className="word">{t("v4.appName")}</span>
              </button>
              <span className="crumb" id="top-title">{crumb}</span>
              <button className="rb" type="button" id="bell" aria-label={t("alert.bell")} aria-expanded={sheet === "alerts"} onClick={() => phone.openSheet("alerts")}>
                <Ic name="bell" />{book.alerts.length > 0 ? <span id="bell-count">{book.alerts.length}</span> : null}
              </button>
              <button className="rb" type="button" id="find" aria-label={t("v2.search")} onClick={() => phone.openSheet("more")}><Ic name="search" /></button>
              <button className="rb" type="button" id="gear" aria-label={t("v3.settings")} onClick={() => phone.openSheet("settings")}><Ic name="gear" /></button>
            </header>
            <main
              id="view"
              className={[viewNav, homePlayActive ? "play" : ""].filter(Boolean).join(" ") || undefined}
              data-page={pageKey}
              tabIndex={-1}
            >
              {notice ? <div className="banner">{notice}</div> : null}
              <Screen />
            </main>
            <nav id="tabs" aria-label="Sections">
              <div className="side-brand">
                <span className="mark-wrap"><img src={mark} alt="" /></span>
                <span className="word">{t("v4.appName")}</span>
              </div>
              <span className="tab-ind" id="tab-ind" aria-hidden="true" />
              {(["home", "farms", "pay", "buyers", "more"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  data-tab={name}
                  aria-current={tabKey === name ? "page" : undefined}
                  onClick={() => (name === "more" ? phone.openSheet("more") : phone.goTab(name))}
                >
                  <Ic name={name} />
                  <span>{t("tab." + name)}</span>
                </button>
              ))}
            </nav>
            <Sheets />
          </div>
        </PhoneProvider>
      ) : null}
    </LanguageProvider>
  );
}
