"""Derived figures for the ThennanThoopu book.

Money is integer paise. Dates are ISO. The sample book's today is the
business as-of date (2026-12-06, Asia/Kolkata), not the wall clock.

Nothing in this module is written back. Profit, stock, balances, cost per
nut, nuts per tree, and the 15-day cash window are computed on read.
"""

from __future__ import annotations

import sqlite3
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_DOWN, ROUND_HALF_UP

MONTHS = (
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
)


def js_round_div(numer: int, denom: int) -> int:
    """Round numer/denom the way JavaScript Math.round does.

    Positive halves go away from zero. Negative halves go toward +infinity.
    """
    if denom == 0:
        raise ZeroDivisionError("division by zero")
    if numer >= 0:
        return (numer + denom // 2) // denom
    quotient = Decimal(numer) / Decimal(denom)
    return int(quotient.quantize(Decimal("1"), rounding=ROUND_HALF_DOWN))


def one_dec(value: Decimal) -> str:
    """One decimal place, dropping a trailing .0, matching oneDec."""
    rounded = value.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP if value >= 0 else ROUND_HALF_DOWN)
    if rounded == rounded.to_integral_value():
        return str(int(rounded))
    return f"{rounded:.1f}"


def share_text(part: int, whole: int) -> str:
    """One decimal percent, matching shareText."""
    if not whole:
        return "0%"
    scaled = (Decimal(part) / Decimal(whole) * Decimal(1000)).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP if part >= 0 else ROUND_HALF_DOWN
    )
    shown = Decimal(int(scaled)) / Decimal(10)
    if shown == shown.to_integral_value():
        return f"{int(shown)}%"
    return f"{shown:.1f}%"


def format_rupees(paise: int) -> str:
    """Indian grouping. Whole rupees omit paise. The minus sign is −."""
    sign = "−" if paise < 0 else ""
    rupees, rest = divmod(abs(paise), 100)
    text = str(rupees)
    if len(text) > 3:
        head, tail = text[:-3], text[-3:]
        groups: list[str] = []
        while len(head) > 2:
            groups.append(head[-2:])
            head = head[:-2]
        if head:
            groups.append(head)
        text = ",".join(reversed(groups)) + "," + tail
    if rest:
        return f"{sign}₹{text}.{rest:02d}"
    return f"{sign}₹{text}"


def split_largest_remainder(total: int, parts: list[tuple[str, int]]) -> dict[str, int]:
    """Integer split by weight. Largest remainder, then id ascending, takes the leftover."""
    weight = sum(part_weight for _, part_weight in parts)
    if total <= 0 or weight <= 0:
        return {part_id: 0 for part_id, _ in parts}
    rows: list[list] = []
    used = 0
    for part_id, part_weight in parts:
        numer = total * part_weight
        base, rem = divmod(numer, weight)
        rows.append([part_id, base, rem])
        used += base
    left = total - used
    order = sorted(range(len(rows)), key=lambda index: (-rows[index][2], rows[index][0]))
    for extra in range(left):
        rows[order[extra % len(rows)]][1] += 1
    return {row[0]: row[1] for row in rows}


def attribute_wage_share(share_paise: int, siblings: list[dict]) -> dict[str, int]:
    """Split a farmer's wage share across farms by this year's nuts.

    Farms stay in creation order. Every farm but the last is rounded to the
    nearest rupee. The last farm takes the remainder, in paise.
    """
    out = {sibling["id"]: 0 for sibling in siblings}
    nuts_all = sum(sibling["nuts"] for sibling in siblings)
    if not siblings or nuts_all <= 0 or share_paise <= 0:
        return out
    share_rupees = share_paise // 100 if share_paise % 100 == 0 else js_round_div(share_paise, 100)
    used = 0
    last = siblings[-1]["id"]
    for sibling in siblings:
        if sibling["id"] == last:
            rupees = share_rupees - used
        else:
            rupees = js_round_div(share_rupees * sibling["nuts"], nuts_all)
            used += rupees
        out[sibling["id"]] = rupees * 100
    out[last] += share_paise - sum(out.values())
    return out


def _rows(con: sqlite3.Connection, sql: str, args: tuple = ()) -> list[sqlite3.Row]:
    return list(con.execute(sql, args))


def _iso(value: str) -> date:
    return date.fromisoformat(value)


def _month_index(iso_day: str) -> int:
    return int(iso_day[5:7])


def settlement_window(as_of: date, days: int) -> tuple[date, date]:
    """The run ends the day before as-of and covers `days` dates."""
    end = as_of - timedelta(days=1)
    start = end - timedelta(days=days - 1)
    return start, end


def _dates(start: date, end: date) -> list[date]:
    days = []
    cursor = start
    while cursor <= end:
        days.append(cursor)
        cursor += timedelta(days=1)
    return days


def compute(con: sqlite3.Connection, business_id: str | None = None) -> dict:
    """Compute the derived book for one business. The connection is read only by this function."""
    if business_id is None:
        found = con.execute(
            "SELECT id FROM business WHERE is_sample = 1 ORDER BY id LIMIT 1"
        ).fetchone()
        if found is None:
            found = con.execute("SELECT id FROM business ORDER BY id LIMIT 1").fetchone()
        if found is None:
            raise LookupError("no business in the database")
        business_id = found[0]

    business = con.execute("SELECT * FROM business WHERE id = ?", (business_id,)).fetchone()
    if business is None:
        raise LookupError(f"no business {business_id}")

    as_of = _iso(business["as_of"])
    year = int(business["book_year"])
    settlement_days = int(business["settlement_days"])

    quotes = {
        row["region_id"]: int(row["with_top_paise"])
        for row in _rows(
            con,
            "SELECT region_id, with_top_paise FROM market_quote WHERE business_id = ?",
            (business_id,),
        )
    }

    farms = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT f.id, f.name, f.farmer_id, f.region_id, f.rowid AS ord,
                   c.id AS contract_id, c.trees, c.rate_paise,
                   c.next_due_on, c.next_due_paise
            FROM farm AS f
            JOIN lease_contract AS c
              ON c.farm_id = f.id AND c.year = ? AND c.business_id = f.business_id
            WHERE f.business_id = ?
            ORDER BY f.rowid
            """,
            (year, business_id),
        )
    ]
    farm_by_id = {farm["id"]: farm for farm in farms}

    farmers = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT id, name, wage_share_paise
            FROM farmer
            WHERE business_id = ?
            ORDER BY rowid
            """,
            (business_id,),
        )
    ]

    cycles = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT id, n, cycle_date
            FROM harvest_cycle
            WHERE business_id = ? AND year = ? AND done = 1
            ORDER BY cycle_date, n
            """,
            (business_id, year),
        )
    ]
    cycle_by_id = {cycle["id"]: cycle for cycle in cycles}
    for cycle in cycles:
        cycle["lines"] = []

    for line in _rows(
        con,
        """
        SELECT hl.cycle_id, hl.farm_id, hl.nuts, hl.rain_hold
        FROM harvest_line AS hl
        JOIN harvest_cycle AS hc ON hc.id = hl.cycle_id
        WHERE hl.business_id = ? AND hc.year = ?
        ORDER BY hl.rowid
        """,
        (business_id, year),
    ):
        cycle = cycle_by_id.get(line["cycle_id"])
        if cycle is None:
            continue
        cycle["lines"].append(
            {
                "farm_id": line["farm_id"],
                "nuts": int(line["nuts"]),
                "rain_hold": int(line["rain_hold"]),
            }
        )

    harvested = {farm["id"]: 0 for farm in farms}
    nut_sales = {farm["id"]: 0 for farm in farms}
    months = [
        {"month": index, "name": MONTHS[index - 1], "sales": 0, "lease": 0, "wages": 0, "truck": 0, "commission": 0}
        for index in range(1, 13)
    ]

    def bucket(iso_day: str) -> dict | None:
        if not iso_day or int(iso_day[:4]) != year:
            return None
        return months[_month_index(iso_day) - 1]

    for cycle in cycles:
        for line in cycle["lines"]:
            if line["rain_hold"]:
                continue
            farm = farm_by_id.get(line["farm_id"])
            if farm is None:
                continue
            price = quotes[farm["region_id"]]
            amount = line["nuts"] * price
            harvested[farm["id"]] += line["nuts"]
            nut_sales[farm["id"]] += amount
            slot = bucket(cycle["cycle_date"])
            if slot is not None:
                slot["sales"] += amount

    lease_paid = {farm["id"]: 0 for farm in farms}
    for row in _rows(
        con,
        """
        SELECT c.farm_id, i.paid_on, i.amount_paise
        FROM lease_installment AS i
        JOIN lease_contract AS c ON c.id = i.contract_id
        WHERE i.business_id = ? AND c.year = ?
        """,
        (business_id, year),
    ):
        lease_paid[row["farm_id"]] += int(row["amount_paise"])
        slot = bucket(row["paid_on"])
        if slot is not None:
            slot["lease"] += int(row["amount_paise"])

    wages_paise = 0
    settlement_posted_on: list[str] = []
    for row in _rows(
        con,
        "SELECT posted_on, amount_paise, kind FROM wage_post WHERE business_id = ?",
        (business_id,),
    ):
        if int(row["posted_on"][:4]) != year:
            continue
        amount = int(row["amount_paise"])
        wages_paise += amount
        slot = bucket(row["posted_on"])
        if slot is not None:
            slot["wages"] += amount
        if row["kind"] == "settlement":
            settlement_posted_on.append(row["posted_on"])

    truck_paise = 0
    for row in _rows(
        con,
        "SELECT spent_on, amount_paise FROM truck_spend WHERE business_id = ?",
        (business_id,),
    ):
        if int(row["spent_on"][:4]) != year:
            continue
        amount = int(row["amount_paise"])
        truck_paise += amount
        slot = bucket(row["spent_on"])
        if slot is not None:
            slot["truck"] += amount

    commission_paise = 0
    for row in _rows(
        con,
        "SELECT posted_on, amount_paise FROM broker_commission WHERE business_id = ?",
        (business_id,),
    ):
        if int(row["posted_on"][:4]) != year:
            continue
        amount = int(row["amount_paise"])
        commission_paise += amount
        slot = bucket(row["posted_on"])
        if slot is not None:
            slot["commission"] += amount

    for slot in months:
        slot["profit_paise"] = (
            slot["sales"] - slot["lease"] - slot["wages"] - slot["truck"] - slot["commission"]
        )

    nuts_all = sum(harvested.values())
    sales_all = sum(nut_sales.values())
    lease_all = sum(lease_paid.values())
    contract_all = sum(int(farm["trees"]) * int(farm["rate_paise"]) for farm in farms)
    profit = sales_all - lease_all - wages_paise - truck_paise - commission_paise

    by_farmer: dict[str, list[dict]] = {}
    for farm in farms:
        by_farmer.setdefault(farm["farmer_id"], []).append(
            {"id": farm["id"], "nuts": harvested[farm["id"]]}
        )
    attributed: dict[str, int] = {}
    for farmer in farmers:
        attributed.update(
            attribute_wage_share(int(farmer["wage_share_paise"]), by_farmer.get(farmer["id"], []))
        )

    loads = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT l.id, l.count, l.price_paise, l.advance_paise, l.loaded_on,
                   a.id AS agreement_id, a.buyer_id, a.terms_days, a.trucks,
                   b.name AS buyer_name
            FROM load AS l
            JOIN sale_agreement AS a ON a.id = l.agreement_id
            JOIN buyer AS b ON b.id = a.buyer_id
            WHERE l.business_id = ?
            ORDER BY l.loaded_on, l.id
            """,
            (business_id,),
        )
    ]
    loaded = {farm["id"]: 0 for farm in farms}
    loaded_nuts = 0
    buyer_sales: dict[str, int] = {}
    buyer_balance: dict[str, int] = {}
    buyer_names: dict[str, str] = {}
    for load in loads:
        count = int(load["count"])
        amount = count * int(load["price_paise"])
        balance = amount - int(load["advance_paise"])
        loaded_nuts += count
        buyer_sales[load["buyer_id"]] = buyer_sales.get(load["buyer_id"], 0) + amount
        buyer_balance[load["buyer_id"]] = buyer_balance.get(load["buyer_id"], 0) + balance
        buyer_names[load["buyer_id"]] = load["buyer_name"]
        cycle = _cycle_for_load(cycles, load["loaded_on"])
        if cycle is not None:
            parts = [
                (line["farm_id"], line["nuts"])
                for line in cycle["lines"]
                if not line["rain_hold"] and line["farm_id"] in harvested
            ]
        else:
            parts = []
        if not parts:
            parts = [(farm["id"], harvested[farm["id"]]) for farm in farms if harvested[farm["id"]]]
        for farm_id, nuts in split_largest_remainder(count, parts).items():
            loaded[farm_id] = loaded.get(farm_id, 0) + nuts

    counts = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT farm_id, counted_on, nuts, id
            FROM stock_count
            WHERE business_id = ?
            ORDER BY counted_on, id
            """,
            (business_id,),
        )
    ]
    stock, missing, farm_stock, farm_missing = _apply_counts(harvested, loaded, counts)

    agreements = _rows(
        con,
        """
        SELECT a.id, a.trucks,
               (SELECT COUNT(*) FROM load AS l WHERE l.agreement_id = a.id) AS loads_done
        FROM sale_agreement AS a
        WHERE a.business_id = ?
        """,
        (business_id,),
    )
    loads_left = sum(max(0, int(row["trucks"]) - int(row["loads_done"])) for row in agreements)
    if business["standard_truck_nuts"]:
        truck_size = int(business["standard_truck_nuts"])
    elif loads:
        truck_size = min(int(load["count"]) for load in loads)
    else:
        truck_size = 0
    promised = loads_left * truck_size
    available = max(0, stock - promised)

    workers = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT id, name, pay_basis, rate_paise, qty_10, qty_15
            FROM worker
            WHERE business_id = ?
            ORDER BY rowid
            """,
            (business_id,),
        )
    ]
    absent = {}
    for row in _rows(
        con,
        """
        SELECT worker_id, day FROM attendance_day
        WHERE business_id = ? AND absent = 1
        """,
        (business_id,),
    ):
        absent.setdefault(row["worker_id"], set()).add(row["day"])
    advances = [
        dict(row)
        for row in _rows(
            con,
            """
            SELECT worker_id, amount_paise, mode
            FROM wage_advance
            WHERE business_id = ? AND open = 1
            """,
            (business_id,),
        )
    ]
    window_start, window_end = settlement_window(as_of, settlement_days)
    posted = any(posted_on >= window_end.isoformat() for posted_on in settlement_posted_on)
    pay_run = _pay_run(workers, absent, advances, as_of, settlement_days)
    pay_run["posted"] = posted
    if settlement_days == 15:
        pay_run_15 = pay_run
    else:
        pay_run_15 = _pay_run(workers, absent, advances, as_of, 15)
        posted_15 = any(posted_on >= pay_run_15["end"] for posted_on in settlement_posted_on)
        pay_run_15["posted"] = posted_15
    pay_wages = 0 if posted or window_end > as_of else pay_run["net_paise"]

    cash_end = as_of + timedelta(days=15)
    collect = 0
    for load in loads:
        balance = int(load["count"]) * int(load["price_paise"]) - int(load["advance_paise"])
        if balance <= 0:
            continue
        due_on = _iso(load["loaded_on"]) + timedelta(days=int(load["terms_days"]))
        if as_of > due_on or as_of <= due_on <= cash_end:
            collect += balance
    pay_farmers = 0
    for farm in farms:
        if not farm["next_due_on"] or not farm["next_due_paise"]:
            continue
        due_on = _iso(farm["next_due_on"])
        if as_of <= due_on <= cash_end:
            pay_farmers += int(farm["next_due_paise"])
    cash_15 = collect - pay_farmers - pay_wages

    due_7 = []
    week_end_7 = as_of + timedelta(days=7)
    for farm in farms:
        if not farm["next_due_on"] or not farm["next_due_paise"]:
            continue
        due_on = _iso(farm["next_due_on"])
        if as_of <= due_on <= week_end_7:
            due_7.append(
                {"farm_id": farm["id"], "due_on": farm["next_due_on"], "amount_paise": int(farm["next_due_paise"])}
            )

    week_start = as_of - timedelta(days=as_of.weekday())
    week_finish = week_start + timedelta(days=6)
    week_in = 0
    week_out = 0
    for row in _rows(
        con,
        """
        SELECT direction, amount_paise FROM ledger_post
        WHERE business_id = ? AND posted_on >= ? AND posted_on <= ?
        """,
        (business_id, week_start.isoformat(), week_finish.isoformat()),
    ):
        if row["direction"] == "in":
            week_in += int(row["amount_paise"])
        else:
            week_out += int(row["amount_paise"])

    invoice_paise = sum(int(load["count"]) * int(load["price_paise"]) for load in loads)
    sales_total = sum(buyer_sales.values())
    dependence_rows = []
    for buyer_id, amount in buyer_sales.items():
        dependence_rows.append(
            {
                "buyer_id": buyer_id,
                "name": buyer_names.get(buyer_id, buyer_id),
                "sales_paise": amount,
                "share": share_text(amount, sales_total),
            }
        )
    dependence_rows.sort(key=lambda row: (-row["sales_paise"], row["buyer_id"]))
    top = dependence_rows[0] if dependence_rows else None

    if nuts_all:
        each = (Decimal(lease_all + wages_paise + truck_paise) / Decimal(100) / Decimal(nuts_all)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
    else:
        each = Decimal("0.00")

    conditions: dict[str, sqlite3.Row] = {}
    for row in _rows(
        con,
        """
        SELECT farm_id, dead_count, weak_count
        FROM tree_condition
        WHERE business_id = ?
        ORDER BY noted_on, id
        """,
        (business_id,),
    ):
        conditions[row["farm_id"]] = row
    choices = {
        row["farm_id"]: row["choice"]
        for row in _rows(
            con,
            "SELECT farm_id, choice FROM renewal_decision WHERE business_id = ?",
            (business_id,),
        )
    }

    ratios = []
    for farm in farms:
        trees = int(farm["trees"])
        ratio = Decimal(harvested[farm["id"]]) / Decimal(trees) if trees else Decimal(0)
        ratios.append(ratio)
    best_ratio = max(ratios) if ratios else Decimal(0)

    farm_rows = []
    renew = stop = renegotiate = 0
    for farm, ratio in zip(farms, ratios):
        trees = int(farm["trees"])
        contract = trees * int(farm["rate_paise"])
        paid = lease_paid[farm["id"]]
        wages_attr = attributed.get(farm["id"], 0)
        under = bool(best_ratio) and ratio < best_ratio * Decimal("0.75")
        condition = conditions.get(farm["id"])
        dead = int(condition["dead_count"]) if condition else 0
        weak = int(condition["weak_count"]) if condition else 0
        choice = choices.get(farm["id"])
        suggestion = _suggestion(choice, ratio, contract - paid, dead, weak, under)
        if suggestion == "renew":
            renew += 1
        elif suggestion == "stop":
            stop += 1
        else:
            renegotiate += 1
        farm_rows.append(
            {
                "id": farm["id"],
                "name": farm["name"],
                "farmer_id": farm["farmer_id"],
                "trees": trees,
                "harvested_nuts": harvested[farm["id"]],
                "loaded_nuts": loaded.get(farm["id"], 0),
                "stock_nuts": farm_stock[farm["id"]],
                "missing_nuts": farm_missing[farm["id"]],
                "nut_sales_paise": nut_sales[farm["id"]],
                "lease_paid_paise": paid,
                "contract_paise": contract,
                "balance_paise": contract - paid,
                "attributed_wages_paise": wages_attr,
                "profit_paise": nut_sales[farm["id"]] - paid - wages_attr,
                "nuts_per_tree": one_dec(ratio),
                "yield_under": under,
                "suggestion": suggestion,
            }
        )

    farmer_rows = []
    for farmer in farmers:
        sales = sum(nut_sales[farm["id"]] for farm in farms if farm["farmer_id"] == farmer["id"])
        paid = sum(lease_paid[farm["id"]] for farm in farms if farm["farmer_id"] == farmer["id"])
        share = int(farmer["wage_share_paise"])
        farmer_rows.append(
            {
                "id": farmer["id"],
                "name": farmer["name"],
                "nut_sales_paise": sales,
                "lease_paid_paise": paid,
                "wage_share_paise": share,
                "profit_paise": sales - share - paid,
            }
        )

    settlement_gross = con.execute(
        "SELECT COALESCE(SUM(gross_paise), 0) FROM settlement_line WHERE business_id = ?",
        (business_id,),
    ).fetchone()[0]
    cycles_expected = con.execute(
        "SELECT COUNT(*) FROM harvest_cycle WHERE business_id = ? AND year = ?",
        (business_id, year),
    ).fetchone()[0]
    cycles_done = len(cycles)
    open_advance_paise = sum(int(row["amount_paise"]) for row in advances)

    alerts = _alerts(
        farms=farms,
        farm_rows=farm_rows,
        cycles=cycles,
        as_of=as_of,
        buyer_balance=buyer_balance,
        buyer_names=buyer_names,
        stock=stock,
        truck_size=truck_size,
        pay_wages=pay_wages,
        posted=posted,
        window_start=window_start,
        window_end=window_end,
    )

    paid_percent = js_round_div(lease_all * 100, contract_all) if contract_all else 0

    return {
        "business_id": business_id,
        "as_of": business["as_of"],
        "book_year": year,
        "nut_sales_paise": sales_all,
        "lease_paid_paise": lease_all,
        "wages_paise": wages_paise,
        "truck_spend_paise": truck_paise,
        "commission_paise": commission_paise,
        "profit_paise": profit,
        "harvested_nuts": nuts_all,
        "loaded_nuts": loaded_nuts,
        "missing_nuts": missing,
        "stock_nuts": stock,
        "contract_paise": contract_all,
        "farmer_due_paise": contract_all - lease_all,
        "buyer_balance_paise": sum(buyer_balance.values()),
        "load_invoices_paise": invoice_paise,
        "trees": sum(int(farm["trees"]) for farm in farms),
        "cycles_done": cycles_done,
        "cycles_expected": int(cycles_expected),
        "paid_percent": paid_percent,
        "open_advance_count": len(advances),
        "open_advance_paise": open_advance_paise,
        "settlement_gross_paise": int(settlement_gross),
        "months": months,
        "farmers": farmer_rows,
        "farms": farm_rows,
        "cost_per_nut_rupees": f"{each:.2f}",
        "cost_per_nut_paise": int(each * 100),
        "cash_15": {
            "collect_paise": collect,
            "pay_farmers_paise": pay_farmers,
            "pay_wages_paise": pay_wages,
            "cash_paise": cash_15,
            "from": as_of.isoformat(),
            "through": cash_end.isoformat(),
        },
        "due_7": due_7,
        "week": {
            "from": week_start.isoformat(),
            "through": week_finish.isoformat(),
            "in_paise": week_in,
            "out_paise": week_out,
        },
        "dependence": {
            "buyer_id": top["buyer_id"] if top else None,
            "name": top["name"] if top else None,
            "share": top["share"] if top else "0%",
            "sales_paise": top["sales_paise"] if top else 0,
            "total_paise": sales_total,
            "warn": bool(top) and _share_percent(top["sales_paise"], sales_total) >= Decimal("35"),
            "buyers": dependence_rows,
        },
        "truck_size": truck_size,
        "loads_left": loads_left,
        "promised_nuts": promised,
        "available_nuts": available,
        "pay_run": pay_run,
        "pay_run_15": pay_run_15,
        "renewal": {"renew": renew, "stop": stop, "renegotiate": renegotiate},
        "alerts": alerts,
    }


def _cycle_for_load(cycles: list[dict], loaded_on: str) -> dict | None:
    best = None
    for cycle in cycles:
        if cycle["cycle_date"] and cycle["cycle_date"] <= loaded_on:
            if best is None or cycle["cycle_date"] > best["cycle_date"]:
                best = cycle
    return best


def _apply_counts(harvested: dict[str, int], loaded: dict[str, int], counts: list[dict]):
    farm_stock = {farm_id: harvested[farm_id] - loaded.get(farm_id, 0) for farm_id in harvested}
    farm_missing = {farm_id: 0 for farm_id in harvested}
    latest_farm: dict[str, dict] = {}
    whole = None
    for count in counts:
        if count["farm_id"] is None:
            whole = count
        else:
            latest_farm[count["farm_id"]] = count
    for farm_id, count in latest_farm.items():
        if farm_id not in farm_stock:
            continue
        book_left = harvested[farm_id] - loaded.get(farm_id, 0)
        farm_stock[farm_id] = int(count["nuts"])
        farm_missing[farm_id] = book_left - int(count["nuts"])
    book_left = sum(harvested.values()) - sum(loaded.get(farm_id, 0) for farm_id in harvested)
    if whole is not None:
        stock = int(whole["nuts"])
        missing = book_left - stock
    else:
        stock = sum(farm_stock.values())
        missing = sum(farm_missing.values())
    return stock, missing, farm_stock, farm_missing


def _pay_run(workers: list[dict], absent: dict, advances: list[dict], as_of: date, days: int) -> dict:
    start, end = settlement_window(as_of, days)
    dates = {day.isoformat() for day in _dates(start, end)}
    deduct_by_worker: dict[str, int] = {}
    for advance in advances:
        if advance["mode"] != "deduct":
            continue
        worker_id = advance["worker_id"]
        deduct_by_worker[worker_id] = deduct_by_worker.get(worker_id, 0) + int(advance["amount_paise"])
    rows = []
    for worker in workers:
        present = sum(1 for day in dates if day not in absent.get(worker["id"], set()))
        if worker["pay_basis"] == "tree":
            qty = int(worker["qty_10"] if days == 10 else worker["qty_15"])
            gross = qty * int(worker["rate_paise"])
        else:
            qty = present
            gross = present * int(worker["rate_paise"])
        take = deduct_by_worker.get(worker["id"], 0)
        rows.append(
            {
                "worker_id": worker["id"],
                "name": worker["name"],
                "present_days": present,
                "qty": qty,
                "gross_paise": gross,
                "take_paise": take,
                "net_paise": gross - take,
            }
        )
    return {
        "days": days,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "posted": False,
        "rows": rows,
        "gross_paise": sum(row["gross_paise"] for row in rows),
        "take_paise": sum(row["take_paise"] for row in rows),
        "net_paise": sum(row["net_paise"] for row in rows),
    }


def _suggestion(choice: str | None, ratio: Decimal, due_paise: int, dead: int, weak: int, under: bool) -> str:
    """Stored renew, renegotiate, or terminate wins. The yield rules apply when nobody has chosen."""
    if choice == "terminate":
        return "stop"
    if choice == "renegotiate":
        return "renegotiate"
    if choice == "renew":
        return "renew"
    if ratio < 8 and due_paise > 0:
        return "stop"
    if dead + weak > 0 or under:
        return "renegotiate"
    return "renew"


def _share_percent(part: int, whole: int) -> Decimal:
    if not whole:
        return Decimal(0)
    return (Decimal(part) / Decimal(whole) * Decimal(100)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def _alerts(
    farms,
    farm_rows,
    cycles,
    as_of,
    buyer_balance,
    buyer_names,
    stock,
    truck_size,
    pay_wages,
    posted,
    window_start,
    window_end,
) -> list[dict]:
    alerts = []
    latest = None
    for cycle in cycles:
        if latest is None or cycle["cycle_date"] > latest["cycle_date"]:
            latest = cycle
    if latest is not None and _iso(latest["cycle_date"]) <= as_of:
        present = {
            line["farm_id"]
            for line in latest["lines"]
            if not line["rain_hold"]
        }
        held = {line["farm_id"] for line in latest["lines"] if line["rain_hold"]}
        days = (as_of - _iso(latest["cycle_date"])).days
        for farm in farms:
            if farm["id"] in present or farm["id"] in held:
                continue
            alerts.append(
                {
                    "kind": "late_harvest",
                    "farm_id": farm["id"],
                    "name": farm["name"],
                    "cycle_n": int(latest["n"]),
                    "cycle_date": latest["cycle_date"],
                    "days": days,
                }
            )

    soonest = None
    balances = {row["id"]: row["balance_paise"] for row in farm_rows}
    for farm in farms:
        if balances.get(farm["id"], 0) <= 0 or not farm["next_due_on"] or not farm["next_due_paise"]:
            continue
        days = (_iso(farm["next_due_on"]) - as_of).days
        if days > 14:
            continue
        candidate = {
            "kind": "farmer_payment",
            "farm_id": farm["id"],
            "name": farm["name"],
            "due_on": farm["next_due_on"],
            "amount_paise": int(farm["next_due_paise"]),
            "days": days,
        }
        if soonest is None or candidate["days"] < soonest["days"] or (
            candidate["days"] == soonest["days"] and candidate["farm_id"] < soonest["farm_id"]
        ):
            soonest = candidate
    if soonest is not None:
        alerts.append(soonest)

    open_buyers = [(buyer_id, amount) for buyer_id, amount in buyer_balance.items() if amount > 0]
    if open_buyers:
        buyer_id, amount = min(open_buyers, key=lambda item: (-item[1], item[0]))
        alerts.append(
            {
                "kind": "buyer_balance",
                "buyer_id": buyer_id,
                "name": buyer_names.get(buyer_id, buyer_id),
                "amount_paise": amount,
            }
        )

    if truck_size and stock >= truck_size:
        alerts.append({"kind": "stock_truck", "stock_nuts": stock, "truck_size": truck_size})

    if window_end <= as_of and not posted:
        alerts.append(
            {
                "kind": "pay_ready",
                "start": window_start.isoformat(),
                "end": window_end.isoformat(),
                "net_paise": pay_wages,
            }
        )
    return alerts
