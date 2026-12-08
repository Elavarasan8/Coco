"""Owner insights and explain lines for ThennanThoopu.

Templates stay in the client catalog; this module returns keys, interpolation
args, and formatted values derived from the book.
"""

from __future__ import annotations

import sqlite3
from decimal import Decimal

import book

SECTIONS = {
    "overview",
    "farms",
    "harvest",
    "pay",
    "buyers",
    "market",
    "stock",
    "load",
}

RUPEE_KEYS = {"profit", "due", "earn", "buyer", "wages", "truck", "cost", "cash", "day", "lease", "lease_paid"}


def _rows(con: sqlite3.Connection, sql: str, params=()) -> list[sqlite3.Row]:
    return con.execute(sql, params).fetchall()


def _weak_trees(con: sqlite3.Connection, business_id: str) -> int:
  total = con.execute(
      "SELECT COALESCE(SUM(dead_count + weak_count), 0) FROM tree_condition WHERE business_id = ?",
      (business_id,),
  ).fetchone()[0]
  return int(total)


def _best_worst_cycle(con: sqlite3.Connection, business_id: str, year: int) -> tuple[int, int]:
    cycles = _rows(
        con,
        """
        SELECT c.n, COALESCE(SUM(CASE WHEN hl.rain_hold = 0 THEN hl.nuts ELSE 0 END), 0) AS nuts
        FROM harvest_cycle AS c
        LEFT JOIN harvest_line AS hl ON hl.cycle_id = c.id AND hl.business_id = c.business_id
        WHERE c.business_id = ? AND c.year = ?
        GROUP BY c.n
        """,
        (business_id, year),
    )
    if not cycles:
        return 1, 1
    ordered = sorted(cycles, key=lambda row: (-int(row["nuts"]), int(row["n"])))
    best = int(ordered[0]["n"])
    worst = int(sorted(cycles, key=lambda row: (int(row["nuts"]), int(row["n"])))[0]["n"])
    return best, worst


def _wage_per_nut_top(con: sqlite3.Connection, business_id: str) -> tuple[str, str]:
    rows = _rows(
        con,
        """
        SELECT w.name,
               COALESCE(SUM(sl.gross_paise), 0) AS gross,
               COALESCE(SUM(sl.nuts), 0) AS nuts
        FROM settlement_line AS sl
        JOIN worker AS w ON w.id = sl.worker_id AND w.business_id = sl.business_id
        WHERE sl.business_id = ? AND sl.nuts > 0 AND w.role = 'climber'
        GROUP BY w.id, w.name
        ORDER BY (1.0 * SUM(sl.gross_paise) / SUM(sl.nuts)) DESC, w.id
        LIMIT 1
        """,
        (business_id,),
    )
    if not rows:
        return "", "0"
    row = rows[0]
    nuts = int(row["nuts"])
    if not nuts:
        return row["name"], "0"
    paise_each = book.js_round_div(int(row["gross"]), nuts)
    each = (Decimal(paise_each) / Decimal(100)).quantize(Decimal("0.01"))
    return row["name"], f"{each:.2f}"


def _avg_load_price(con: sqlite3.Connection, business_id: str) -> int:
    row = con.execute(
        """
        SELECT AVG(price_paise) AS avg_price
        FROM load
        WHERE business_id = ?
        """,
        (business_id,),
    ).fetchone()
    if row is None or row["avg_price"] is None:
        return 0
    return int(row["avg_price"] // 100)


def _loads_left(con: sqlite3.Connection, business_id: str) -> tuple[int, str]:
    rows = _rows(
        con,
        """
        SELECT a.trucks, COUNT(l.id) AS done, a.ends_on
        FROM sale_agreement AS a
        LEFT JOIN load AS l ON l.agreement_id = a.id AND l.business_id = a.business_id
        WHERE a.business_id = ?
        GROUP BY a.id
        """,
        (business_id,),
    )
    left = 0
    end = ""
    for row in rows:
        left += max(0, int(row["trucks"]) - int(row["done"]))
        if row["ends_on"]:
            end = row["ends_on"]
    return left, end or "—"


def _broker_total(con: sqlite3.Connection, business_id: str) -> int:
    return int(
        con.execute(
            "SELECT COALESCE(SUM(amount_paise), 0) FROM broker_commission WHERE business_id = ?",
            (business_id,),
        ).fetchone()[0]
    )


def _due_7_text(data: dict, none_label: str) -> str:
    if not data.get("due_7"):
        return none_label
    return " · ".join(book.format_rupees(item["amount_paise"]) for item in data["due_7"])


def _market_top_paise(con: sqlite3.Connection, business_id: str) -> int:
    row = con.execute(
        """
        SELECT with_top_paise FROM market_quote
        WHERE business_id = ? AND region_id = 'pollachi'
        """,
        (business_id,),
    ).fetchone()
    return int(row["with_top_paise"]) if row and row["with_top_paise"] is not None else 0


def _buyer_price_rupees(con: sqlite3.Connection, business_id: str) -> int:
    row = con.execute(
        """
        SELECT price_paise FROM sale_agreement WHERE business_id = ? ORDER BY id LIMIT 1
        """,
        (business_id,),
    ).fetchone()
    return int(row["price_paise"] // 100) if row else 20


def _rain_hold_line(con: sqlite3.Connection, business_id: str, year: int) -> str:
    row = con.execute(
        """
        SELECT COUNT(*) FROM harvest_line AS hl
        JOIN harvest_cycle AS c ON c.id = hl.cycle_id AND c.business_id = hl.business_id
        WHERE hl.business_id = ? AND c.year = ? AND hl.rain_hold = 1
        """,
        (business_id, year),
    ).fetchone()[0]
    return str(int(row))


def _part_pay_gaps(con: sqlite3.Connection, business_id: str) -> int:
    return int(
        con.execute(
            """
            SELECT COUNT(*) FROM lease_installment AS i
            JOIN lease_contract AS c ON c.id = i.contract_id
            WHERE c.business_id = ? AND (i.paid_on IS NULL OR i.method IS NULL)
            """,
            (business_id,),
        ).fetchone()[0]
    )


def _assignment_line(con: sqlite3.Connection, business_id: str) -> bool:
    return (
        con.execute(
            "SELECT COUNT(*) FROM work_assignment WHERE business_id = ?",
            (business_id,),
        ).fetchone()[0]
        > 0
    )


def insights(
    con: sqlite3.Connection,
    business_id: str,
    section: str,
    load_id: str | None = None,
    day_book: dict | None = None,
) -> dict:
    if section not in SECTIONS:
        raise ValueError("unknown_section")
    data = book.compute(con, business_id)
    year = int(data["book_year"])
    weak = _weak_trees(con, business_id)
    best, worst = _best_worst_cycle(con, business_id, year)
    wpn_name, wpn = _wage_per_nut_top(con, business_id)
    avg_load = _avg_load_price(con, business_id)
    loads_left, lock_end = _loads_left(con, business_id)
    broker = _broker_total(con, business_id)
    mkt = _market_top_paise(con, business_id) // 100
    buyer_price = _buyer_price_rupees(con, business_id)
    c15 = data["cash_15"]
    dep = data["dependence"]
    week = data["week"]
    none = "None"
    if day_book is None:
        day_book = _day_book(con, business_id)

    summary_key = f"owner.ins.{section}"
    summary_args: dict[str, str | int] = {}

    rows: list[dict] = []

    def row(label_key: str, value: str) -> None:
        rows.append({"label_key": label_key, "value": value})

    if section == "overview":
        give = c15["pay_farmers_paise"] + c15["pay_wages_paise"]
        summary_args = {
            "cost": data["cost_per_nut_rupees"],
            "get": book.format_rupees(c15["collect_paise"]),
            "give": book.format_rupees(give),
        }
        row("owner.row.nutCost", f'{book.format_rupees(data["cost_per_nut_paise"])} · ₹{buyer_price}')
        row(
            "owner.row.cash15",
            f'{book.format_rupees(c15["collect_paise"])} collect · {book.format_rupees(give)} pay',
        )
        row("owner.row.buyerDepend", f'{dep.get("name") or ""} · {dep.get("share", "0%")}')
        row("owner.row.yoy", book.format_rupees(data["profit_paise"]))
        row(
            "owner.row.weekCash",
            f'{book.format_rupees(week["in_paise"])} in · {book.format_rupees(week["out_paise"])} out',
        )
        row(
            "owner.row.dayBook",
            f'{book.format_rupees(day_book["cash_out_paise"])} { "cash out"} · {book.format_rupees(day_book["bank_out_paise"])} bank out',
        )
        due7 = _due_7_text(data, none)
        row("owner.row.due7", due7 if due7 != none else none)
        row("owner.row.roles", "Owner sees all; field marks attendance and loads.")
        row("owner.row.whatsapp", "SMS · WhatsApp share for slips and bills")

    elif section == "farms":
        rc = data["renewal"]
        summary_args = {"weak": weak, "renew": rc["renew"], "stop": rc["stop"]}
        row("owner.row.weakTrees", f"{weak} trees")
        row("owner.row.renewScore", f'{rc["renew"]} renew · {rc["stop"]} terminate')
        per = " · ".join(f'{farm["name"]} {farm["nuts_per_tree"]}' for farm in data["farms"])
        row("owner.row.nutsPerTree", per)
        holds = int(_rain_hold_line(con, business_id, year))
        row("owner.row.rainHold", none if not holds else f"{holds} rain hold")
        row("owner.row.partPayGap", f'{_part_pay_gaps(con, business_id)} gaps')
        row("owner.row.yoy", "Farmer 360")

    elif section == "harvest":
        farm_dues = _rows(
                con,
                """
                SELECT f.name, c.next_due_on
                FROM farm AS f
                JOIN lease_contract AS c ON c.farm_id = f.id AND c.year = ? AND c.business_id = f.business_id
                WHERE f.business_id = ?
                ORDER BY f.rowid
                """,
                (year, business_id),
            )
        summary_args = {
            "next": ", ".join(f'{row["name"]} {row["next_due_on"] or "—"}' for row in farm_dues),
            "gap": data["missing_nuts"],
            "best": best,
        }
        nexts = " · ".join(
            f'{row["name"]} · {row["next_due_on"] or "—"}'
            for row in farm_dues
        )
        row("owner.row.cycleCal", nexts)
        row(
            "owner.row.yieldVsTrees",
            f'{data["harvested_nuts"]} / {data["trees"]} trees',
        )
        row("owner.row.bestWorst", f"Cycle {best} / {worst}")
        row("owner.row.groveLoss", f'{data["missing_nuts"]} nuts')

    elif section == "pay":
        summary_args = {
            "adv": book.format_rupees(data["open_advance_paise"]),
            "wpn": wpn,
            "name": wpn_name or none,
        }
        row("owner.row.wagePerNut", f'{wpn_name or none} · ₹{wpn}')
        row("owner.row.openAdvance", book.format_rupees(data["open_advance_paise"]))
        row("owner.row.harvestAbsence", none)
        row("owner.row.climberFarm", none if not _assignment_line(con, business_id) else "Recorded")
        row("owner.row.whatsapp", "SMS")

    elif section == "buyers":
        summary_args = {
            "buyer": dep.get("name") or "",
            "share": dep.get("share", "0%"),
            "aged": book.format_rupees(data["buyer_balance_paise"]),
        }
        row("owner.row.buyerDepend", f'{dep.get("name") or ""} · {dep.get("share", "0%")}')
        row("owner.row.agedBalance", book.format_rupees(data["buyer_balance_paise"]))
        row("owner.row.loadsLeft", f"{loads_left} loads · {lock_end}")
        row("owner.row.brokerComm", book.format_rupees(broker))
        row(
            "owner.row.promisedStock",
            f'{data["promised_nuts"]} vs {data["stock_nuts"]}',
        )

    elif section == "market":
        summary_args = {"avg": avg_load, "mkt": mkt}
        row("owner.row.avgVsMarket", f"₹{avg_load} vs ₹{mkt} with-top")
        row(
            "owner.row.promisedStock",
            f'{data["promised_nuts"]} / {data["stock_nuts"]}',
        )

    elif section == "stock":
        summary_args = {
            "left": data["stock_nuts"],
            "promised": data["promised_nuts"],
        }
        row("owner.row.groveLoss", f'{data["missing_nuts"]} nuts')
        row("owner.row.promisedStock", f'{data["promised_nuts"]} promised')

    elif section == "load":
        summary_key = "owner.ins.load"
        if load_id:
            ld = con.execute(
                "SELECT l.*, a.price_paise AS agree_price FROM load AS l JOIN sale_agreement AS a ON a.id = l.agreement_id WHERE l.id = ? AND l.business_id = ?",
                (load_id, business_id),
            ).fetchone()
            if ld:
                row("owner.row.truckPhoto", "Truck photo kept with the tally")
                row(
                    "owner.row.rateVsMarket",
                    f'₹{int(ld["price_paise"]) // 100} vs ₹{mkt} with-top',
                )
                short = ""
                if ld["count"] and data.get("truck_size"):
                    gap = int(data["truck_size"]) - int(ld["count"])
                    if gap > 0:
                        short = f"Short {gap}"
                row("owner.row.shortTruck", short or none)
        else:
            row("owner.row.truckPhoto", "Truck photo kept with the tally")
            row("owner.row.rateVsMarket", f"₹{buyer_price} vs ₹{mkt} with-top")
            row("owner.row.shortTruck", none)

    return {
        "section": section,
        "summary_key": summary_key,
        "summary_args": summary_args,
        "rows": rows,
    }


def _day_book(con: sqlite3.Connection, business_id: str) -> dict:
    rows = _rows(
        con,
        """
        SELECT direction, method, amount_paise, source_type
        FROM ledger_post
        WHERE business_id = ?
        """,
        (business_id,),
    )

    def total(direction: str, method: str) -> int:
        return sum(int(row["amount_paise"]) for row in rows if row["direction"] == direction and row["method"] == method)

    def gap(source_type: str, direction: str | None = None) -> int:
        amount = 0
        for row in rows:
            if row["source_type"] != source_type or row["method"] is not None:
                continue
            if direction and row["direction"] != direction:
                continue
            amount += int(row["amount_paise"])
        return amount

    return {
        "cash_out_paise": total("out", "cash"),
        "bank_out_paise": total("out", "bank"),
        "gap_wage_paise": gap("wage_post"),
        "gap_truck_paise": gap("truck_spend"),
        "gap_load_in_paise": gap("load", "in"),
    }


def explain(con: sqlite3.Connection, business_id: str, key: str, day_book: dict | None = None) -> dict:
    data = book.compute(con, business_id)
    lines: list[dict] = []
    title_key = "k.profit"
    figure_paise: int | None = data["profit_paise"]
    figure_text: str | None = None
    figure_kind = "money"

    def add(label_key: str, paise: int | None = None, text: str | None = None, kind: str | None = None) -> None:
        lines.append({"label_key": label_key, "value_paise": paise, "value_text": text, "kind": kind})

    if key == "profit":
        add("k.earn", data["nut_sales_paise"])
        add("recon.lease", -data["lease_paid_paise"])
        add("k.wages", -data["wages_paise"])
        add("k.truckSpend", -data["truck_spend_paise"])
        if data["commission_paise"]:
            add("owner.row.brokerComm", -data["commission_paise"])
        add("k.profit", data["profit_paise"], kind="sum")
    elif key == "due":
        title_key = "v2.giveTo"
        figure_paise = data["farmer_due_paise"]
        add("k.contract", data["contract_paise"])
        add("k.paid", data["lease_paid_paise"])
        add("k.balance", data["farmer_due_paise"], kind="sum")
    elif key == "earn":
        title_key = "k.earn"
        figure_paise = data["nut_sales_paise"]
        add("k.nuts", text=str(data["harvested_nuts"]))
        figure_kind = "nuts"
        add("k.earn", data["nut_sales_paise"], kind="sum")
    elif key == "buyer":
        title_key = "v2.getFrom"
        figure_paise = data["buyer_balance_paise"]
        for row in _rows(
            con,
            """
            SELECT b.name,
                   COALESCE(SUM(l.count * l.price_paise - l.advance_paise), 0) AS balance_paise
            FROM buyer AS b
            LEFT JOIN sale_agreement AS a ON a.buyer_id = b.id AND a.business_id = b.business_id
            LEFT JOIN load AS l ON l.agreement_id = a.id AND l.business_id = b.business_id
            WHERE b.business_id = ?
            GROUP BY b.id, b.name
            ORDER BY b.name
            """,
            (business_id,),
        ):
            add(row["name"], int(row["balance_paise"]))
    elif key == "wages":
        title_key = "k.wages"
        figure_paise = data["wages_paise"]
        add("k.wages", data["wages_paise"], kind="sum")
        add("k.advance", data["open_advance_paise"])
    elif key == "truck":
        title_key = "k.truckSpend"
        figure_paise = data["truck_spend_paise"]
        for row in _rows(
            con,
            "SELECT spent_on, truck_no, amount_paise, note FROM truck_spend WHERE business_id = ? ORDER BY spent_on, id",
            (business_id,),
        ):
            add(f'{row["spent_on"]} · {row["truck_no"]}', int(row["amount_paise"]))
    elif key == "stock":
        title_key = "k.onHand"
        figure_paise = None
        figure_text = str(data["stock_nuts"])
        figure_kind = "nuts"
        add("k.nuts", text=str(data["harvested_nuts"]))
        add("k.loaded", text=str(data["loaded_nuts"]))
        if data["missing_nuts"]:
            add("owner.row.groveLoss", text=str(data["missing_nuts"]))
        add("k.onHand", text=str(data["stock_nuts"]), kind="sum")
        add("k.available", text=str(data["available_nuts"]))
        add("k.committed", text=str(data["promised_nuts"]))
    elif key == "cost":
        title_key = "k.nutCost"
        figure_paise = data["cost_per_nut_paise"]
        add("k.lease", data["lease_paid_paise"])
        add("k.wages", data["wages_paise"])
        add("k.truckSpend", data["truck_spend_paise"])
        add("k.nuts", text=str(data["harvested_nuts"]))
        add("k.nutCost", data["cost_per_nut_paise"], kind="sum")
    elif key == "cash":
        title_key = "owner.row.cash15"
        c15 = data["cash_15"]
        figure_paise = c15["cash_paise"]
        add("v2.toGet", c15["collect_paise"])
        add("v2.giveTo", c15["pay_farmers_paise"])
        add("k.wages", c15["pay_wages_paise"])
        add("owner.row.cash15", c15["cash_paise"], kind="sum")
    elif key == "renew":
        title_key = "owner.row.renewScore"
        figure_paise = None
        figure_text = f'{data["renewal"]["renew"]}/{len(data["farms"])}'
        figure_kind = "text"
        add("k.renew", text=str(data["renewal"]["renew"]))
        add("k.terminate", text=str(data["renewal"]["stop"]))
    elif key == "day":
        title_key = "owner.row.dayBook"
        figure_kind = "money"
        if day_book is None:
            day_book = _day_book(con, business_id)
        figure_paise = day_book["cash_out_paise"] + day_book["bank_out_paise"]
        add("method.By hand", day_book["cash_out_paise"])
        add("method.Bank", day_book["bank_out_paise"])
        if day_book.get("gap_wage_paise"):
            add("owner.row.partPayGap", text=book.format_rupees(day_book["gap_wage_paise"]) + " wages (no method)")
        if day_book.get("gap_truck_paise"):
            add("k.truckSpend", text=book.format_rupees(day_book["gap_truck_paise"]) + " fuel (no method)")
        if day_book.get("gap_load_in_paise"):
            add("v2.toGet", text=book.format_rupees(day_book["gap_load_in_paise"]) + " load advances (no method)")
    elif key.startswith("m:"):
        month_name = key[2:].capitalize()
        month = next((m for m in data["months"] if m["name"].lower() == month_name.lower()), None)
        title_key = f"mo.{month_name}"
        if month is None:
            figure_paise = 0
        else:
            figure_paise = month["profit_paise"]
            add("k.earn", month["sales"])
            add("recon.lease", month["lease"])
            add("k.wages", month["wages"])
            add("k.truckSpend", month["truck"])
            add("k.profit", month["profit_paise"], kind="sum")
    elif key.startswith("stk:") or key.startswith("nut:") or key.startswith("fm:"):
        farm_id = key.split(":", 1)[1]
        farm = next((f for f in data["farms"] if f["id"] == farm_id), None)
        if farm:
            title_key = farm["name"]
            if key.startswith("nut:"):
                figure_text = farm["nuts_per_tree"]
                figure_kind = "text"
                add("k.nuts", text=str(farm["harvested_nuts"]))
                add("k.onHand", text=str(farm["stock_nuts"]))
            elif key.startswith("stk:"):
                figure_text = str(farm["stock_nuts"])
                figure_kind = "nuts"
                add("k.nuts", text=str(farm["harvested_nuts"]))
                add("k.onHand", text=str(farm["stock_nuts"]))
            else:
                figure_paise = farm["profit_paise"]
                add("k.nuts", text=str(farm["harvested_nuts"]))
                add("k.onHand", text=str(farm["stock_nuts"]))
                add("k.profit", farm["profit_paise"], kind="sum")
    elif key.startswith("fa:"):
        farmer_id = key[3:]
        farmer = next((f for f in data["farmers"] if f["id"] == farmer_id), None)
        if farmer:
            title_key = farmer["name"]
            figure_paise = farmer["profit_paise"]
            add("k.profit", farmer["profit_paise"], kind="sum")
    elif key.startswith("by:"):
        buyer_id = key[3:]
        buyer = next((b for b in data["dependence"]["buyers"] if b["buyer_id"] == buyer_id), None)
        if buyer:
            title_key = buyer["name"]
            bal = con.execute(
                """
                SELECT COALESCE(SUM(l.count * l.price_paise - l.advance_paise), 0)
                FROM load AS l
                JOIN sale_agreement AS a ON a.id = l.agreement_id
                WHERE a.buyer_id = ? AND l.business_id = ?
                """,
                (buyer_id, business_id),
            ).fetchone()[0]
            figure_paise = int(bal)
            add("k.balance", figure_paise, kind="sum")
    elif key in {"lease", "lease_paid"}:
        title_key = "v3.leasePaid"
        figure_paise = None
        figure_text = f'{data["paid_percent"]}%'
        figure_kind = "text"
        add("k.paid", data["lease_paid_paise"])
        add("k.contract", data["contract_paise"])
    else:
        raise ValueError("unknown_key")

    return {
        "key": key,
        "title_key": title_key,
        "figure_paise": figure_paise,
        "figure_text": figure_text,
        "figure_kind": figure_kind,
        "lines": lines,
    }