import type { ReactNode } from "react";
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

export function Sum({ children }: { children: ReactNode }) {
  return <ul className="sum">{children}</ul>;
}

export function Li({ label, value, kind }: { label: ReactNode; value: ReactNode; kind?: string }) {
  return <li className={kind || undefined}><span>{label}</span><span>{value}</span></li>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>;
}

export function Seg({ value, options, onChange, className }: {
  value: string | number;
  options: { value: string | number; label: ReactNode }[];
  onChange: (value: string | number) => void;
  className?: string;
}) {
  return (
    <div className={"seg " + (className || "")} role="group">
      {options.map((option) => (
        <button key={String(option.value)} type="button" aria-pressed={String(value) === String(option.value)} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function BarRow({ name, value, pct, neg, lead, explain, tag }: {
  name: ReactNode;
  value: ReactNode;
  pct: number;
  neg?: boolean;
  lead?: boolean;
  explain?: string;
  tag?: ReactNode;
}) {
  const { openSheet } = usePhone();
  const cls = neg ? "neg" : lead ? "lead" : "";
  const inner = (
    <>
      <span className="hd"><strong>{name}{tag}</strong></span>
      <span className="ln">
        <span className={"bar " + cls}><b style={{ width: Math.max(0, Math.min(100, pct)).toFixed(1) + "%" }} /></span>
        <span className={"val" + (neg ? " neg" : "")}>{value}</span>
      </span>
    </>
  );
  if (explain) return <button className="bar-row" type="button" data-explain={explain} onClick={() => openSheet("explain", explain)}>{inner}</button>;
  return <div className="bar-row">{inner}</div>;
}

export function Path({ invoice, state = "estimate" }: { invoice: string; state?: string }) {
  const { t } = usePhone();
  const steps = ["estimate", "sent", "paid"];
  const at = Math.max(0, steps.indexOf(state));
  return (
    <>
      <div className="path" data-invoice-path={invoice} data-invoice-state={steps[at]}>
        {steps.map((step, i) => (
          <span key={step} className={"step" + (i === at ? " on" : "") + (i < at ? " done" : "")}>
            <span className="n">{i + 1}</span>
            <span>{t("inv." + step)}</span>
          </span>
        ))}
      </div>
      <Note>{t("inv.path")}</Note>
    </>
  );
}

export function Sms({ phone, message }: { phone: string; message: string }) {
  const { t } = usePhone();
  return (
    <div className="sms-box">
      <button className="sms-btn" type="button">
        <Ic name="sms" />
        <span>{t("k.sms")}</span>
      </button>
      <p className="caption">{phone} · {message}</p>
    </div>
  );
}
