#!/usr/bin/env python3
"""Create thennanthoopu.sqlite from schema.sql and seed.sql, then check the book."""

import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "thennanthoopu.sqlite"

CHECKS = [
    ("farmers", "SELECT COUNT(*) FROM farmer", 2),
    ("farms", "SELECT COUNT(*) FROM farm", 3),
    ("workers", "SELECT COUNT(*) FROM worker", 6),
    ("regions", "SELECT COUNT(*) FROM region", 2),
    (
        "contract_paise",
        "SELECT SUM(trees * rate_paise) FROM lease_contract WHERE year = 2026",
        48450000,
    ),
    (
        "installments_paise",
        "SELECT SUM(amount_paise) FROM lease_installment",
        30000000,
    ),
    (
        "farmer_due_paise",
        """
        SELECT
          (SELECT SUM(trees * rate_paise) FROM lease_contract WHERE year = 2026)
          - (SELECT SUM(amount_paise) FROM lease_installment)
        """,
        18450000,
    ),
    ("harvest_nuts", "SELECT SUM(nuts) FROM harvest_line", 28000),
    ("load_nuts", "SELECT SUM(count) FROM load", 9200),
    (
        "buyer_balance_paise",
        "SELECT SUM(count * price_paise - advance_paise) FROM load",
        7800000,
    ),
    ("wages_paise", "SELECT SUM(amount_paise) FROM wage_post", 4800000),
    ("truck_spend_paise", "SELECT SUM(amount_paise) FROM truck_spend", 800000),
    (
        "open_advances",
        "SELECT COUNT(*) FROM wage_advance WHERE open = 1",
        1,
    ),
    (
        "open_advance_paise",
        "SELECT SUM(amount_paise) FROM wage_advance WHERE open = 1",
        200000,
    ),
    ("broker_commission_rows", "SELECT COUNT(*) FROM broker_commission", 0),
    ("stock_count_rows", "SELECT COUNT(*) FROM stock_count", 0),
    ("rain_hold_lines", "SELECT COUNT(*) FROM harvest_line WHERE rain_hold = 1", 0),
    ("tree_condition_rows", "SELECT COUNT(*) FROM tree_condition", 0),
    ("work_assignment_rows", "SELECT COUNT(*) FROM work_assignment", 0),
    (
        "settlement_gross_paise",
        "SELECT SUM(gross_paise) FROM settlement_line",
        6184000,
    ),
    (
        "ledger_cash_out_paise",
        """
        SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_post
        WHERE direction = 'out' AND method = 'cash'
        """,
        10200000,
    ),
    (
        "ledger_bank_out_paise",
        """
        SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_post
        WHERE direction = 'out' AND method = 'bank'
        """,
        20000000,
    ),
    (
        "ledger_gap_wage_paise",
        """
        SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_post
        WHERE source_type = 'wage_post' AND method IS NULL
        """,
        4600000,
    ),
    (
        "ledger_gap_truck_paise",
        """
        SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_post
        WHERE source_type = 'truck_spend' AND method IS NULL
        """,
        800000,
    ),
    (
        "ledger_gap_load_in_paise",
        """
        SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_post
        WHERE source_type = 'load' AND direction = 'in' AND method IS NULL
        """,
        10600000,
    ),
]


def create(con: sqlite3.Connection) -> None:
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript((ROOT / "seed.sql").read_text(encoding="utf-8"))
    con.execute("PRAGMA foreign_keys = ON")
    con.commit()


def profit_columns(con: sqlite3.Connection) -> list[str]:
    rows = con.execute(
        """
        SELECT m.name || '.' || p.name
        FROM sqlite_master AS m, pragma_table_info(m.name) AS p
        WHERE m.type = 'table' AND lower(p.name) LIKE '%profit%'
        ORDER BY 1
        """
    ).fetchall()
    return [row[0] for row in rows]


def main() -> int:
    for sidecar in (DB_PATH, Path(str(DB_PATH) + "-wal"), Path(str(DB_PATH) + "-shm")):
        if sidecar.exists():
            sidecar.unlink()
    con = sqlite3.connect(DB_PATH)
    try:
        create(con)
        fk_on = con.execute("PRAGMA foreign_keys").fetchone()[0]
        fk_bad = con.execute("PRAGMA foreign_key_check").fetchall()
        integrity = con.execute("PRAGMA integrity_check").fetchone()[0]
        found = profit_columns(con)
        failed = False
        print(f"database\t{DB_PATH}")
        print(f"foreign_keys\t{fk_on}")
        print(f"foreign_key_check\t{len(fk_bad)}")
        print(f"integrity_check\t{integrity}")
        print(f"profit_columns\t{len(found)}")
        if fk_on != 1 or fk_bad or integrity != "ok" or found:
            failed = True
        for name, sql, expected in CHECKS:
            got = con.execute(sql).fetchone()[0]
            mark = "ok" if got == expected else "FAIL"
            if got != expected:
                failed = True
            print(f"{name}\t{got}\t{mark}")
        if failed:
            print("result\tFAIL")
            return 1
        print("result\tok")
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main())
