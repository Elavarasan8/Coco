import { useState } from "react";
import { ApiFail, postPayRun, saveAdvanceMode, saveAttendance, saveHarvestLine, saveInstallment, saveLoad, saveStockCount } from "./api";
import { rupeePaise, toIso } from "./format";
import { usePhone } from "./phone";

function note(error: string, flash: string | null, kind: string, t: (key: string) => string) {
  if (error) return <p className="form-error">{t(error) === error ? t("k.need") : t(error)}</p>;
  if (flash === kind) return <p className="saved">{t("k.saved")}</p>;
  return null;
}

export function EditingBand() {
  const { t, finishEdit } = usePhone();
  return (
    <div className="editing">
      <span>{t("v2.editing")}</span>
      <button type="button" onClick={finishEdit}>{t("v2.done")}</button>
    </div>
  );
}

export function HeaderLock({ scope, subject }: { scope: "farm" | "harvest" | "buyer" | "pay"; subject: Record<string, string | number> }) {
  const { t, lock, beginEdit, finishEdit } = usePhone();
  const held = lock?.scope === scope && Object.entries(subject).every(([key, value]) => lock.subject[key] === value);
  if (held) return <button className="btn" type="button" onClick={finishEdit}><span>{t("v2.done")}</span></button>;
  if (lock) return null;
  return <button className="btn" type="button" onClick={() => beginEdit(scope, subject)}><span>{t("k.edit")}</span></button>;
}

export function PaymentForm({ farmId, payee }: { farmId: string; payee: string }) {
  const phone = usePhone();
  const { t, lock, flash, formKey, cancelDraft, afterSave, failSave } = phone;
  const [error, setError] = useState("");
  if (!lock || lock.scope !== "farm" || lock.subject.farm_id !== farmId) return null;
  return (
    <article className="thick" id="add-payment" key={formKey}>
      <h3>{t("k.addPayment")}</h3>
      <form
        className="form"
        id="payment-form"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const paid_on = toIso(String(data.get("date") || ""));
          const amount = rupeePaise(String(data.get("amount") || ""));
          const who = String(data.get("to") || "").trim();
          const method = String(data.get("method") || "");
          if (!paid_on) { setError("k.badDate"); return; }
          if (amount == null || amount <= 0) { setError("k.badAmount"); return; }
          if (!who || (method !== "bank" && method !== "cash")) { setError("k.need"); return; }
          setError("");
          saveInstallment(farmId, lock.version, { paid_on, amount_paise: amount, payee: who, method })
            .then(() => afterSave("payment"))
            .catch(async (err: unknown) => {
              if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
              setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
            });
        }}
      >
        {note(error, flash, "payment", t)}
        <label><span>{t("k.date")}</span><input name="date" placeholder={t("cap.dateHint")} defaultValue="" /></label>
        <label><span>{t("k.amount")}</span><input name="amount" inputMode="decimal" defaultValue="" /></label>
        <label><span>{t("k.paidTo")}</span><input name="to" defaultValue={payee} /></label>
        <label><span>{t("k.method")}</span>
          <select name="method" defaultValue="bank">
            <option value="bank">{t("method.Bank")}</option>
            <option value="cash">{t("method.By hand")}</option>
          </select>
        </label>
        <button className="primary" type="submit">{t("k.save")}</button>
        <button className="back" type="button" onClick={() => { setError(""); cancelDraft(); }}>{t("k.cancel")}</button>
        <p className="caption">{t("cap.parts")}</p>
      </form>
    </article>
  );
}

export function HarvestForm({ cycle, farms }: { cycle: number; farms: { id: string; name: string }[] }) {
  const { t, lock, flash, formKey, cancelDraft, afterSave, failSave } = usePhone();
  const [error, setError] = useState("");
  if (!lock || lock.scope !== "harvest" || Number(lock.subject.cycle_n) !== cycle) return null;
  return (
    <article className="thick" key={formKey}>
      <h3>{t("k.addCycle")}</h3>
      <form
        className="form"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const cut = toIso(String(data.get("date") || ""));
          const nuts = Number(String(data.get("nuts") || "").trim());
          const farm = String(data.get("farm") || "");
          if (!cut) { setError("k.badDate"); return; }
          if (!Number.isInteger(nuts) || nuts <= 0) { setError("k.badNuts"); return; }
          if (!farm) { setError("k.need"); return; }
          setError("");
          saveHarvestLine(cycle, lock.version, { farm_id: farm, nuts, cut_on: cut, show_per_tree: data.get("perTree") === "1" })
            .then(() => afterSave("cycle"))
            .catch(async (err: unknown) => {
              if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
              setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
            });
        }}
      >
        {note(error, flash, "cycle", t)}
        <label><span>{t("k.cycle")}</span><input name="n" value={String(cycle)} readOnly /></label>
        <label><span>{t("k.date")}</span><input name="date" placeholder={t("cap.dateHint")} defaultValue="" /></label>
        <label><span>{t("k.farm")}</span>
          <select name="farm" defaultValue={farms[0]?.id || ""}>
            {farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
          </select>
        </label>
        <label><span>{t("k.nuts")}</span><input name="nuts" inputMode="numeric" defaultValue="" /></label>
        <label className="checkline"><input type="checkbox" name="perTree" value="1" /> {t("k.perTreeCheck")}</label>
        <button className="primary" type="submit">{t("k.save")}</button>
        <button className="back" type="button" onClick={() => { setError(""); cancelDraft(); }}>{t("k.cancel")}</button>
      </form>
    </article>
  );
}

export function LoadForm({ agreementId, price }: { agreementId: string; price: string }) {
  const { t, lock, flash, formKey, cancelDraft, afterSave, failSave } = usePhone();
  const [error, setError] = useState("");
  if (!lock || lock.scope !== "buyer" || lock.subject.agreement_id !== agreementId) return null;
  return (
    <article className="thick" id={"add-load-" + agreementId} key={formKey}>
      <h3>{t("k.addLoad")}</h3>
      <form
        className="form"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const loaded_on = toIso(String(data.get("date") || ""));
          const truck = String(data.get("truck") || "").trim();
          const marks = Number(String(data.get("marks") || "").trim());
          const count = Number(String(data.get("count") || "").trim());
          const advanceText = String(data.get("advance") || "").trim();
          const advance = advanceText ? rupeePaise(advanceText) : 0;
          if (!loaded_on) { setError("k.badDate"); return; }
          if (!truck || !Number.isInteger(marks) || marks < 0 || !Number.isInteger(count) || count <= 0 || advance == null) { setError("k.need"); return; }
          setError("");
          saveLoad(agreementId, lock.version, { truck_no: truck, marks, count, advance_paise: advance, loaded_on })
            .then(() => afterSave("load"))
            .catch(async (err: unknown) => {
              if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
              setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
            });
        }}
      >
        {note(error, flash, "load", t)}
        <label><span>{t("k.truckNo")}</span><input name="truck" defaultValue="" /></label>
        <label><span>{t("k.marks")}</span><input name="marks" inputMode="numeric" defaultValue="" /></label>
        <label><span>{t("k.count")}</span><input name="count" inputMode="numeric" defaultValue="" /></label>
        <label><span>{t("k.advanceIn")}</span><input name="advance" inputMode="decimal" defaultValue="" /></label>
        <label><span>{t("k.date")}</span><input name="date" placeholder={t("cap.dateHint")} defaultValue="" /></label>
        <p className="caption">{t("cap.marks")}</p>
        <p className="caption">{t("cap.priceLock", { price })}</p>
        <button className="primary" type="submit">{t("k.save")}</button>
        <button className="back" type="button" onClick={() => { setError(""); cancelDraft(); }}>{t("k.cancel")}</button>
      </form>
    </article>
  );
}

export function PayRunForm() {
  const { t, lock, book, cat, payDays, setPayDays, afterSave, failSave } = usePhone();
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"bank" | "cash">("cash");
  if (!lock || lock.scope !== "pay") return null;
  const openAdv = cat.advances.filter((row) => row.open);
  const carry = openAdv.length > 0 && openAdv.every((row) => row.mode === "carry");
  const run = payDays === 15 ? book.pay_run_15 : book.pay_run;
  const named = openAdv.length === 1 ? cat.workers.find((worker) => worker.id === openAdv[0].worker_id) : null;
  const advLabel = named ? named.name : t("k.openAdvances");
  const applyMode = (mode: "deduct" | "carry") => {
    if ((mode === "carry") === carry) return;
    setError("");
    saveAdvanceMode(mode)
      .then(() => afterSave("advance"))
      .catch(async (err: unknown) => {
        if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
        setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
      });
  };
  return (
    <article className="thick" id="pay-run-edit">
      <h3>{t("v3.payRun")}</h3>
      {note(error, null, "pay", t)}
      <p className="kicker">{t("k.period")}</p>
      <div className="seg full" role="group" aria-label={t("k.period")}>
        <button type="button" aria-pressed={payDays === 10} onClick={() => setPayDays(10)}>10 {t("k.days")}</button>
        <button type="button" aria-pressed={payDays === 15} onClick={() => setPayDays(15)}>15 {t("k.days")}</button>
      </div>
      {openAdv.length ? (
        <>
          <p className="kicker">{advLabel}</p>
          <div className="seg full" role="group" aria-label={advLabel}>
            <button type="button" aria-pressed={!carry} onClick={() => applyMode("deduct")}>{t("k.deduct")}</button>
            <button type="button" aria-pressed={carry} onClick={() => applyMode("carry")}>{t("k.carry")}</button>
          </div>
        </>
      ) : <p className="caption">{t("cap.wageNone")}</p>}
      {run.posted ? null : (
        <form className="form" autoComplete="off" onSubmit={(event) => {
          event.preventDefault();
          setError("");
          postPayRun(payDays, method)
            .then(() => afterSave("pay"))
            .catch(async (err: unknown) => {
              if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
              setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
            });
        }}>
          <label><span>{t("k.method")}</span>
            <select name="method" value={method} onChange={(event) => setMethod(event.target.value === "bank" ? "bank" : "cash")}>
              <option value="cash">{t("method.By hand")}</option>
              <option value="bank">{t("method.Bank")}</option>
            </select>
          </label>
          <button className="primary" type="submit">{t("kind.Settlement")}</button>
        </form>
      )}
    </article>
  );
}

export function AttendEditor({ workerId, dates }: { workerId: string; dates: string[] }) {
  const { t, cat, lock, cancelDraft, afterSave, failSave } = usePhone();
  const [error, setError] = useState("");
  const [marks, setMarks] = useState<Record<string, boolean>>(() => {
    const next: Record<string, boolean> = {};
    dates.forEach((day) => {
      next[day] = cat.attendance.some((item) => item.worker_id === workerId && item.day === day && item.absent);
    });
    return next;
  });
  if (!lock || lock.scope !== "pay") return null;
  const present = dates.filter((day) => !marks[day]).length;
  return (
    <div className="attend">
      <div className="hd"><span>{present} {t("k.of")} {dates.length}</span></div>
      <div className="days">
        {dates.map((day) => {
          const absent = Boolean(marks[day]);
          return (
            <button
              key={day}
              type="button"
              className={"day" + (absent ? " abs" : "")}
              aria-pressed={absent}
              aria-label={day + " " + (absent ? t("k.absent") : t("k.present"))}
              onClick={() => setMarks((current) => ({ ...current, [day]: !current[day] }))}
            >{Number(day.slice(8))}</button>
          );
        })}
      </div>
      {note(error, null, "attendance", t)}
      <button className="primary" type="button" onClick={() => {
        setError("");
        saveAttendance(workerId, dates.map((day) => ({ date: day, absent: marks[day] ? 1 : 0 })))
          .then(() => afterSave("attendance"))
          .catch(async (err: unknown) => {
            if (err instanceof ApiFail && err.status === 409) { await failSave(err); return; }
            setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
          });
      }}>{t("k.save")}</button>
      <button className="back" type="button" onClick={() => { setError(""); cancelDraft(); }}>{t("k.cancel")}</button>
    </div>
  );
}

export function StockCountForm() {
  const { t, refreshBook, flash, afterSave } = usePhone();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [nuts, setNuts] = useState("");
  const [date, setDate] = useState("");
  if (!open) {
    return (
      <button className="btn wide" type="button" onClick={() => setOpen(true)}>
        {t("k.edit")} · {t("k.onHand")}
      </button>
    );
  }
  return (
    <article className="thick" id="stock-count-form">
      <h3>{t("owner.insight.stock")}</h3>
      <form
        className="form"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const counted_on = toIso(date);
          const whole = Number(nuts.replace(/\D/g, ""));
          if (!counted_on) { setError("k.badDate"); return; }
          if (!Number.isInteger(whole) || whole < 0) { setError("k.badNuts"); return; }
          setError("");
          saveStockCount({ counted_on, nuts: whole })
            .then(async () => {
              await refreshBook();
              setOpen(false);
              setNuts("");
              setDate("");
              await afterSave("stock");
            })
            .catch((err: unknown) => {
              setError(err instanceof ApiFail ? err.payload.error || "k.need" : "k.need");
            });
        }}
      >
        {note(error, flash, "stock", t)}
        <label><span>{t("k.date")}</span><input name="date" value={date} placeholder={t("cap.dateHint")} onChange={(event) => setDate(event.target.value)} /></label>
        <label><span>{t("k.nuts")}</span><input name="nuts" inputMode="numeric" value={nuts} onChange={(event) => setNuts(event.target.value)} /></label>
        <button className="primary" type="submit">{t("k.save")}</button>
        <button className="back" type="button" onClick={() => { setOpen(false); setError(""); }}>{t("k.cancel")}</button>
      </form>
    </article>
  );
}
