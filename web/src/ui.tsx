import { useState } from "react";
import type { ReactNode } from "react";
import { postShare, type ShareRow } from "./api";
import { Ic } from "./icons";
import { usePhone, type TabName } from "./phone";

export function Pill({ children, kind }: { children: ReactNode; kind?: string }) {
  return <span className={"pill " + (kind || "")}>{children}</span>;
}

export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={"tag " + (className || "")}>{children}</span>;
}

export function Av({ icon, tone }: { icon: string; tone?: string }) {
  return <span className={"av " + (tone || "")}><Ic name={icon} /></span>;
}

export function Initial({ name }: { name: string }) {
  return <span className="av">{name.charAt(0)}</span>;
}

export function Phead({ title, lede, kicker, back, acts }: { title: ReactNode; lede?: ReactNode; kicker?: ReactNode; back?: boolean; acts?: ReactNode }) {
  const { back: goBack, t } = usePhone();
  return (
    <header className={"phead" + (back ? " detail" : "")}>
      <div className="ph-row">
        {back ? <button className="rb lg" type="button" onClick={goBack} aria-label={t("v2.back")}><Ic name="back" /></button> : null}
        <div className="ph-t">
          {kicker ? <p className="kick">{kicker}</p> : null}
          <h1>{title}</h1>
        </div>
      </div>
      {lede ? <p className="lede">{lede}</p> : null}
      {acts ? <div className="acts">{acts}</div> : null}
    </header>
  );
}

export function Utabs({ tab, list, counts }: { tab: TabName; list: string[]; counts?: Record<string, number> }) {
  const { segs, setSeg, t } = usePhone();
  return (
    <div className="utabs" role="tablist">
      {list.map((seg) => (
        <button key={seg} type="button" role="tab" aria-selected={segs[tab] === seg} onClick={() => setSeg(tab, seg)}>
          {t("seg." + seg)}
          {counts && counts[seg] != null ? <span className="cnt">{counts[seg]}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Card({ title, sub, side, children, className, id }: { title?: ReactNode; sub?: ReactNode; side?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  return (
    <section className={"card" + (className ? " " + className : "")} id={id}>
      {title ? <header className="card-h"><div><h2>{title}</h2>{sub ? <p>{sub}</p> : null}</div>{side}</header> : null}
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <div className="rows">{children}</div>;
}

export function Row({ lead, title, sub, amt, amtCls, amtSmall, onClick, explain }: {
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode[];
  amt?: ReactNode;
  amtCls?: string;
  amtSmall?: ReactNode;
  onClick?: () => void;
  explain?: string;
}) {
  const { openSheet } = usePhone();
  const click = explain ? () => openSheet("explain", explain) : onClick;
  const body = (
    <>
      {lead}
      <span className="main">
        <strong>{title}</strong>
        {(sub || []).map((line, i) => <small key={i}>{line}</small>)}
      </span>
      {amt != null ? (
        <span className={"amt " + (amtCls || "")}>{amt}{amtSmall ? <small>{amtSmall}</small> : null}</span>
      ) : click ? <span className="go"><Ic name="arrow" /></span> : <span />}
    </>
  );
  if (click) {
    return <button className="row" type="button" data-explain={explain} onClick={click}>{body}</button>;
  }
  return <div className="row">{body}</div>;
}

export function Kpi({ label, value, unit, sub, icon, tone, className, explain, id, extra }: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  icon?: string;
  tone?: string;
  className?: string;
  explain?: string;
  id?: string;
  extra?: ReactNode;
}) {
  const { openSheet } = usePhone();
  const inner = (
    <>
      <span className="kpi-top"><span className="kpi-l">{label}</span>{icon ? <span className="kpi-ic"><Ic name={icon} /></span> : null}</span>
      <span className={"kpi-v" + (tone ? " tone-" + tone : "")}>{value}{unit ? <small>{unit}</small> : null}</span>
      {sub ? <span className="kpi-s">{sub}</span> : null}
      {extra}
    </>
  );
  if (explain) {
    return <button className={"kpi" + (className ? " " + className : "")} id={id} type="button" data-explain={explain} onClick={() => openSheet("explain", explain)}>{inner}</button>;
  }
  return <div className={"kpi" + (className ? " " + className : "")} id={id}>{inner}</div>;
}

export function Seg({ children, active, onClick }: { children: ReactNode; active?: boolean; onClick?: () => void }) {
  if (onClick) return <button className={"seg" + (active ? " on" : "")} type="button" onClick={onClick}>{children}</button>;
  return <span className={"seg" + (active ? " on" : "")}>{children}</span>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>;
}

export function Sum({ children }: { children: ReactNode }) {
  return <div className="sum">{children}</div>;
}

export function Li({ label, value, kind }: { label: ReactNode; value: ReactNode; kind?: string }) {
  return (
    <div className={"li" + (kind ? " " + kind : "")}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function BarRow({ label, value, pct, cls, neg, explain }: {
  label: ReactNode;
  value: ReactNode;
  pct: number;
  cls?: string;
  neg?: boolean;
  explain?: string;
}) {
  const { openSheet } = usePhone();
  const inner = (
    <>
      <span className="lbl">{label}</span>
      <span className="ln">
        <span className={"bar " + cls}><b style={{ width: Math.max(0, Math.min(100, pct)).toFixed(1) + "%" }} /></span>
        <span className={"val" + (neg ? " neg" : "")}>{value}</span>
      </span>
    </>
  );
  if (explain) return <button className="bar-row" type="button" data-explain={explain} onClick={() => openSheet("explain", explain)}>{inner}</button>;
  return <div className="bar-row">{inner}</div>;
}

export function Path({
  invoice,
  state = "estimate",
  canAdvance,
  onAdvance,
  motionStep,
}: {
  invoice: string;
  state?: string;
  canAdvance?: boolean;
  onAdvance?: () => void;
  motionStep?: boolean;
}) {
  const { t } = usePhone();
  const steps = ["estimate", "sent", "paid"];
  const at = Math.max(0, steps.indexOf(state));
  const next = at < steps.length - 1;
  return (
    <>
      <div className={"path" + (motionStep ? " motion-step" : "")} data-invoice-path={invoice} data-invoice-state={steps[at]}>
        {steps.map((step, i) => {
          const cls = "step" + (i === at ? " on" : "") + (i < at ? " done" : "");
          if (canAdvance && i === at && next && onAdvance) {
            return (
              <button key={step} type="button" className={cls} onClick={onAdvance} aria-label={t("inv." + step)}>
                <span className="n">{i + 1}</span>
                <span>{t("inv." + step)}</span>
              </button>
            );
          }
          return (
            <span key={step} className={cls}>
              <span className="n">{i + 1}</span>
              <span>{t("inv." + step)}</span>
            </span>
          );
        })}
      </div>
      <Note>{t("inv.path")}</Note>
    </>
  );
}

export function Sms({
  phone,
  message,
  subjectType,
  subjectId,
  share,
}: {
  phone: string;
  message: string;
  subjectType: "buyer" | "wage_slip";
  subjectId: string;
  share?: ShareRow | null;
}) {
  const { t, refreshBook, pulseMotion, burst, reducedMotion } = usePhone();
  const [busy, setBusy] = useState("");
  const [slow, setSlow] = useState(false);
  const dial = phone.trim();
  async function send(channel: "sms" | "whatsapp") {
    if (!dial || busy) return;
    setBusy(channel);
    setSlow(false);
    const wait = window.setTimeout(() => setSlow(true), 300);
    try {
      await postShare({ channel, subject_type: subjectType, subject_id: subjectId });
      await refreshBook();
      pulseMotion("sms");
    } catch {
      /* share refused */
    } finally {
      window.clearTimeout(wait);
      setSlow(false);
      setBusy("");
    }
  }
  const bubble = share ? (
    <div className={"sms-sent" + (!reducedMotion && burst === "sms" ? " motion-in" : "")} data-share-sent="1">
      <p className="to">{share.phone} · {share.channel === "whatsapp" ? t("k.whatsapp") : t("k.sms")}</p>
      <p>{share.body}</p>
      <span className="saved"><Ic name="check" /> {t("k.saved")}</span>
    </div>
  ) : null;
  return (
    <div className="sms-box">
      <button className="sms-btn" type="button" disabled={!dial || Boolean(busy)} onClick={() => void send("sms")}>
        <Ic name="sms" />
        <span>{busy === "sms" && slow ? t("k.sending") : t("k.sms")}</span>
      </button>
      <button className="sms-btn" type="button" disabled={!dial || Boolean(busy)} onClick={() => void send("whatsapp")} style={{ marginTop: 8 }}>
        <Ic name="whatsapp" />
        <span>{busy === "whatsapp" && slow ? t("k.sending") : t("k.whatsapp")}</span>
      </button>
      <p className="caption">{phone} · {message}</p>
      {bubble}
    </div>
  );
}