import { usePhone } from "./phone";

function r1(v: number) {
  return (Math.round(v * 10) / 10).toString();
}

function smoothPath(pts: number[][]) {
  const n = pts.length;
  if (n < 2) return "";
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  let p = "M" + r1(pts[0][0]) + " " + r1(pts[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const h = (pts[i + 1][0] - pts[i][0]) / 3;
    p += "C" + r1(pts[i][0] + h) + " " + r1(pts[i][1] + m[i] * h) + " " + r1(pts[i + 1][0] - h) + " " + r1(pts[i + 1][1] - m[i + 1] * h) + " " + r1(pts[i + 1][0]) + " " + r1(pts[i + 1][1]);
  }
  return p;
}

function compact(v: number) {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  const cut = (n: number) => String(Math.round(n * 10) / 10);
  if (a >= 100000) return sign + "₹" + cut(a / 100000) + "L";
  if (a >= 1000) return sign + "₹" + cut(a / 1000) + "K";
  return sign + "₹" + a;
}

export interface ChartMonth {
  name: string;
  profit: number;
  sales: number;
}

/** Finished line. Profit and sales are rupees, matching the preview scale. */
export function LineChart({ months, draw = false }: { months: ChartMonth[]; draw?: boolean }) {
  const { t, openSheet } = usePhone();
  const W = 340, H = 196, L = 46, R = 10, T = 10, B = 26;
  let lo = 0, hi = 1;
  months.forEach((m) => { lo = Math.min(lo, m.profit); hi = Math.max(hi, m.profit, m.sales); });
  const steps = [10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000, 2000000, 5000000];
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    if ((hi - lo) / candidate <= 5) { step = candidate; break; }
  }
  const top = Math.ceil(hi / step) * step;
  const bot = Math.floor(lo / step) * step;
  const fx = (i: number) => L + (months.length > 1 ? (i * (W - L - R)) / (months.length - 1) : 0);
  const fy = (v: number) => T + ((top - v) / (top - bot)) * (H - T - B);
  const grid = [];
  for (let v = bot; v <= top + step / 10; v += step) {
    grid.push(
      <g key={v}>
        <line className={v === 0 ? "zero" : "grid"} x1={L} x2={W - R} y1={r1(fy(v))} y2={r1(fy(v))} />
        <text x="0" y={r1(fy(v) + 3.5)}>{compact(v)}</text>
      </g>,
    );
  }
  const main = months.map((m, i) => [fx(i), fy(m.profit)]);
  const alt = months.map((m, i) => [fx(i), fy(m.sales)]);
  const line = smoothPath(main);
  const y0 = r1(fy(0));
  const area = line + "L" + r1(fx(months.length - 1)) + " " + y0 + "L" + r1(fx(0)) + " " + y0 + "Z";
  const every = months.length > 6 ? 2 : 1;
  const lastP = months.length ? months[months.length - 1].profit : 0;
  const half = months.length > 1 ? (W - L - R) / (months.length - 1) / 2 : 10;
  return (
    <div className={"lc" + (lastP < 0 ? " risk-loss" : " risk-profit") + (draw ? " lc-draw" : "")}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("k.byMonth")}>
        <defs>
          <clipPath id="lc-up"><rect x="0" y="0" width={W} height={y0} /></clipPath>
          <clipPath id="lc-dn"><rect x="0" y={y0} width={W} height={H} /></clipPath>
        </defs>
        {grid}
        <path className="area-up" clipPath="url(#lc-up)" d={area} />
        <path className="area-dn" clipPath="url(#lc-dn)" d={area} />
        <path className="ln-alt" d={smoothPath(alt)} />
        <path className="ln-main" pathLength={1} d={line} />
        {months.map((m, i) => (!m.profit && !m.sales ? null : (
          <circle key={m.name} className={"pt" + (m.profit < 0 ? " neg" : " pos")} cx={r1(fx(i))} cy={r1(fy(m.profit))} r="3.2" />
        )))}
        {months.map((m, i) => {
          const last = i === months.length - 1;
          if (i % every !== 0 && !last) return null;
          if (every === 2 && months.length % 2 === 0 && i === months.length - 2) return null;
          return <text key={m.name} x={r1(fx(i))} y={H - 6} textAnchor={i === 0 ? "start" : last ? "end" : "middle"}>{t("mo." + m.name)}</text>;
        })}
      </svg>
      <div className="lc-hits" style={{ left: ((L - half) / W * 100).toFixed(2) + "%", right: ((R - half) / W * 100).toFixed(2) + "%" }}>
        {months.map((m) => (
          <button key={m.name} type="button" aria-label={t("mo." + m.name)} onClick={() => openSheet("explain", "m:" + m.name)} />
        ))}
      </div>
      <p className="legend"><span><i />{t("k.profit")}</span><span><i className="alt" />{t("k.earn")}</span></p>
    </div>
  );
}
