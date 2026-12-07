const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function group(digits: string) {
  let out = digits;
  if (digits.length > 3) {
    out = digits.slice(-3);
    let rest = digits.slice(0, -3);
    while (rest.length > 2) {
      out = rest.slice(-2) + "," + out;
      rest = rest.slice(0, -2);
    }
    if (rest) out = rest + "," + out;
  }
  return out;
}

/** Paise to rupees with Indian grouping. Minus sign is −. */
export function rupees(paise: number) {
  const sign = paise < 0 ? "−" : "";
  return sign + "₹" + group(String(Math.abs(Math.round(paise / 100))));
}

/** Paise that need a rupee-and-paise figure, such as ₹12.71. */
export function rupeesDec(paise: number) {
  const sign = paise < 0 ? "−" : "";
  const v = Math.abs(Math.round(paise));
  return sign + "₹" + group(String(Math.floor(v / 100))) + "." + String(v % 100).padStart(2, "0");
}

export function signed(paise: number) {
  if (paise < 0) return "− " + rupees(-paise);
  return rupees(paise);
}

export function num(n: number) {
  return group(String(Math.abs(Math.round(n))));
}

export function shareText(part: number, whole: number) {
  if (!whole) return "0%";
  const p = Math.round((part / whole) * 1000) / 10;
  return (Math.round(p) === p ? String(p) : p.toFixed(1)) + "%";
}

/** Dates stay in the book’s English shape, including in Tamil. */
export function showDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function daysBetween(from: string, to: string) {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86400000);
}

export function eachDay(start: string, end: string) {
  const out: string[] = [];
  const [y, m, d] = start.split("-").map(Number);
  const cur = new Date(Date.UTC(y, m - 1, d));
  const last = end;
  while (true) {
    const iso = cur.toISOString().slice(0, 10);
    out.push(iso);
    if (iso >= last) break;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

export function roleKey(role: string) {
  return "role." + role.charAt(0).toUpperCase() + role.slice(1);
}

export function genderKey(gender: string) {
  return "gender." + gender.charAt(0).toUpperCase() + gender.slice(1);
}

export function methodKey(method: string) {
  return method === "cash" ? "method.By hand" : "method.Bank";
}

export function plainRate(paise: number) {
  return "₹" + group(String(Math.abs(Math.round(paise / 100))));
}
