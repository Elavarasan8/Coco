-- ThennanThoopu lease book, SQLite.
-- Paise are INTEGER. Dates and timestamps are ISO TEXT.
-- Enums are TEXT checks. JSON payloads are TEXT. Flags are INTEGER 0 or 1.
-- cycle_date is the harvest cycle date. spent_on is the truck-spend date.
-- before_json and after_json are the audit payloads.
-- The loader turns on foreign keys. This file does not.

CREATE TABLE business (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ta TEXT NOT NULL,
  as_of TEXT NOT NULL CHECK (as_of GLOB '????-??-??'),
  book_year INTEGER NOT NULL,
  settlement_days INTEGER NOT NULL CHECK (settlement_days IN (10, 15)),
  home_x_pct REAL NOT NULL CHECK (home_x_pct BETWEEN 0 AND 100),
  home_y_pct REAL NOT NULL CHECK (home_y_pct BETWEEN 0 AND 100),
  home_label TEXT NOT NULL,
  is_sample INTEGER NOT NULL CHECK (is_sample IN (0, 1)),
  standard_truck_nuts INTEGER CHECK (standard_truck_nuts IS NULL OR standard_truck_nuts > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE app_user (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'field')),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  password_hash TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ta')),
  disabled_at TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE UNIQUE INDEX app_user_phone
  ON app_user (business_id, phone)
  WHERE phone IS NOT NULL;

CREATE UNIQUE INDEX app_user_email
  ON app_user (business_id, email)
  WHERE email IS NOT NULL;

CREATE TABLE region (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  name TEXT NOT NULL,
  name_ta TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE market_quote (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  region_id TEXT NOT NULL UNIQUE REFERENCES region(id),
  with_top_paise INTEGER NOT NULL CHECK (with_top_paise > 0),
  without_top_paise INTEGER NOT NULL CHECK (without_top_paise > 0),
  noted_on TEXT NOT NULL CHECK (noted_on GLOB '????-??-??'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE market_quote_revision (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  region_id TEXT NOT NULL REFERENCES region(id),
  with_top_paise INTEGER NOT NULL CHECK (with_top_paise > 0),
  without_top_paise INTEGER NOT NULL CHECK (without_top_paise > 0),
  noted_on TEXT NOT NULL CHECK (noted_on GLOB '????-??-??'),
  actor_id TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE TABLE farmer (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  bank TEXT NOT NULL,
  account TEXT NOT NULL,
  ifsc TEXT NOT NULL,
  wage_share_paise INTEGER NOT NULL CHECK (wage_share_paise >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE farm (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  farmer_id TEXT NOT NULL REFERENCES farmer(id),
  region_id TEXT NOT NULL REFERENCES region(id),
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  address TEXT NOT NULL,
  tag TEXT NOT NULL CHECK (tag IN ('due', 'soon', 'cut')),
  x_pct REAL NOT NULL CHECK (x_pct BETWEEN 0 AND 100),
  y_pct REAL NOT NULL CHECK (y_pct BETWEEN 0 AND 100),
  lat REAL,
  lng REAL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE lease_contract (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  farm_id TEXT NOT NULL REFERENCES farm(id),
  year INTEGER NOT NULL,
  trees INTEGER NOT NULL CHECK (trees > 0),
  rate_paise INTEGER NOT NULL CHECK (rate_paise > 0),
  starts_on TEXT NOT NULL CHECK (starts_on GLOB '????-??-??'),
  ends_on TEXT NOT NULL CHECK (ends_on GLOB '????-??-??'),
  next_due_on TEXT CHECK (next_due_on IS NULL OR next_due_on GLOB '????-??-??'),
  next_due_paise INTEGER CHECK (next_due_paise IS NULL OR next_due_paise > 0),
  hist_revenue_paise INTEGER CHECK (hist_revenue_paise IS NULL OR hist_revenue_paise >= 0),
  hist_wage_paise INTEGER CHECK (hist_wage_paise IS NULL OR hist_wage_paise >= 0),
  hist_lease_paid_paise INTEGER CHECK (hist_lease_paid_paise IS NULL OR hist_lease_paid_paise >= 0),
  hist_nuts INTEGER CHECK (hist_nuts IS NULL OR hist_nuts >= 0),
  hist_cycles_done INTEGER CHECK (hist_cycles_done IS NULL OR hist_cycles_done >= 0),
  hist_cycles_expected INTEGER CHECK (hist_cycles_expected IS NULL OR hist_cycles_expected >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (farm_id, year)
);

CREATE TABLE lease_installment (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  contract_id TEXT NOT NULL REFERENCES lease_contract(id),
  paid_on TEXT NOT NULL CHECK (paid_on GLOB '????-??-??'),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  payee TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('bank', 'cash')),
  in_feed INTEGER NOT NULL CHECK (in_feed IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX lease_installment_contract_paid
  ON lease_installment (contract_id, paid_on);

CREATE TABLE renewal_decision (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  farm_id TEXT NOT NULL UNIQUE REFERENCES farm(id),
  choice TEXT NOT NULL CHECK (choice IN ('renew', 'renegotiate', 'terminate')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE tree_condition (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  farm_id TEXT NOT NULL REFERENCES farm(id),
  noted_on TEXT NOT NULL CHECK (noted_on GLOB '????-??-??'),
  dead_count INTEGER NOT NULL CHECK (dead_count >= 0),
  weak_count INTEGER NOT NULL CHECK (weak_count >= 0),
  note TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE harvest_cycle (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  year INTEGER NOT NULL,
  n INTEGER NOT NULL CHECK (n BETWEEN 1 AND 12),
  cycle_date TEXT CHECK (cycle_date IS NULL OR cycle_date GLOB '????-??-??'),
  done INTEGER NOT NULL CHECK (done IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (business_id, year, n),
  CHECK (
    (done = 1 AND cycle_date IS NOT NULL)
    OR (done = 0 AND cycle_date IS NULL)
  )
);

CREATE TABLE harvest_line (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  cycle_id TEXT NOT NULL REFERENCES harvest_cycle(id),
  farm_id TEXT NOT NULL REFERENCES farm(id),
  nuts INTEGER NOT NULL CHECK (nuts > 0),
  show_per_tree INTEGER NOT NULL DEFAULT 0 CHECK (show_per_tree IN (0, 1)),
  rain_hold INTEGER NOT NULL DEFAULT 0 CHECK (rain_hold IN (0, 1)),
  in_feed INTEGER NOT NULL DEFAULT 0 CHECK (in_feed IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (cycle_id, farm_id)
);

CREATE INDEX harvest_line_farm ON harvest_line (farm_id);

CREATE TABLE worker (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('climber', 'collector', 'driver')),
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  pay_basis TEXT NOT NULL CHECK (pay_basis IN ('tree', 'day')),
  rate_paise INTEGER NOT NULL CHECK (rate_paise > 0),
  qty_10 INTEGER NOT NULL CHECK (qty_10 >= 0),
  qty_15 INTEGER NOT NULL CHECK (qty_15 >= 0),
  bank TEXT NOT NULL,
  account TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE attendance_day (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  worker_id TEXT NOT NULL REFERENCES worker(id),
  day TEXT NOT NULL CHECK (day GLOB '????-??-??'),
  absent INTEGER NOT NULL CHECK (absent IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (worker_id, day)
);

CREATE TABLE wage_advance (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  worker_id TEXT NOT NULL REFERENCES worker(id),
  given_on TEXT NOT NULL CHECK (given_on GLOB '????-??-??'),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  mode TEXT NOT NULL CHECK (mode IN ('deduct', 'carry')),
  open INTEGER NOT NULL CHECK (open IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE settlement_line (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  worker_id TEXT NOT NULL REFERENCES worker(id),
  settled_on TEXT NOT NULL CHECK (settled_on GLOB '????-??-??'),
  period_label TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  gross_paise INTEGER NOT NULL CHECK (gross_paise > 0),
  advance_paise INTEGER NOT NULL CHECK (advance_paise >= 0),
  mode TEXT CHECK (mode IS NULL OR mode IN ('deduct', 'carry')),
  net_paise INTEGER NOT NULL CHECK (net_paise >= 0 AND net_paise <= gross_paise),
  nuts INTEGER NOT NULL CHECK (nuts >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE work_assignment (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  worker_id TEXT NOT NULL REFERENCES worker(id),
  farm_id TEXT NOT NULL REFERENCES farm(id),
  cycle_id TEXT NOT NULL REFERENCES harvest_cycle(id),
  trees_climbed INTEGER NOT NULL CHECK (trees_climbed >= 0),
  nuts_cut INTEGER NOT NULL CHECK (nuts_cut >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE wage_post (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  posted_on TEXT NOT NULL CHECK (posted_on GLOB '????-??-??'),
  month_bucket TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  kind TEXT NOT NULL CHECK (kind IN ('settlement', 'advance')),
  worker_id TEXT REFERENCES worker(id),
  in_feed INTEGER NOT NULL CHECK (in_feed IN (0, 1)),
  label TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX wage_post_business_posted
  ON wage_post (business_id, posted_on);

CREATE TABLE buyer (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  contact TEXT NOT NULL,
  bank TEXT NOT NULL,
  account TEXT NOT NULL,
  ifsc TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE broker (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  buyer_id TEXT NOT NULL UNIQUE REFERENCES buyer(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  rate_bps INTEGER CHECK (rate_bps IS NULL OR rate_bps >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE sale_agreement (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  buyer_id TEXT NOT NULL REFERENCES buyer(id),
  price_paise INTEGER NOT NULL CHECK (price_paise > 0),
  trucks INTEGER NOT NULL CHECK (trucks > 0),
  ends_on TEXT CHECK (ends_on IS NULL OR ends_on GLOB '????-??-??'),
  terms_days INTEGER NOT NULL DEFAULT 14 CHECK (terms_days > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE load (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  agreement_id TEXT NOT NULL REFERENCES sale_agreement(id),
  truck_no TEXT NOT NULL,
  marks INTEGER NOT NULL CHECK (marks >= 0),
  count INTEGER NOT NULL CHECK (count > 0),
  price_paise INTEGER NOT NULL CHECK (price_paise > 0),
  advance_paise INTEGER NOT NULL CHECK (advance_paise >= 0),
  loaded_on TEXT NOT NULL CHECK (loaded_on GLOB '????-??-??'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  CHECK (advance_paise <= count * price_paise)
);

CREATE INDEX load_agreement_loaded ON load (agreement_id, loaded_on);
CREATE INDEX load_truck_no ON load (truck_no);

CREATE TABLE load_photo (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  load_id TEXT NOT NULL REFERENCES load(id),
  storage_key TEXT NOT NULL,
  taken_on TEXT NOT NULL CHECK (taken_on GLOB '????-??-??'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE broker_commission (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  load_id TEXT NOT NULL UNIQUE REFERENCES load(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  posted_on TEXT NOT NULL CHECK (posted_on GLOB '????-??-??'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE truck_spend (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  spent_on TEXT NOT NULL CHECK (spent_on GLOB '????-??-??'),
  truck_no TEXT NOT NULL,
  note TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  in_feed INTEGER NOT NULL CHECK (in_feed IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE ledger_post (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  source_type TEXT NOT NULL CHECK (
    source_type IN (
      'lease_installment', 'wage_advance', 'wage_post', 'truck_spend', 'load'
    )
  ),
  source_id TEXT NOT NULL,
  posted_on TEXT NOT NULL CHECK (posted_on GLOB '????-??-??'),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  method TEXT CHECK (method IS NULL OR method IN ('bank', 'cash')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  party_label TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (source_type, source_id)
);

CREATE INDEX ledger_post_business_posted_method
  ON ledger_post (business_id, posted_on, method);

CREATE TABLE stock_count (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  farm_id TEXT REFERENCES farm(id),
  counted_on TEXT NOT NULL CHECK (counted_on GLOB '????-??-??'),
  nuts INTEGER NOT NULL CHECK (nuts >= 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE invoice_step (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('wage_slip', 'agreement')),
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('estimate', 'sent', 'paid')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (subject_type, subject_id)
);

CREATE TABLE share_message (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp')),
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE TABLE edit_lock (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  scope TEXT NOT NULL CHECK (
    scope IN ('farm', 'harvest', 'pay', 'employee', 'buyers', 'buyer', 'market')
  ),
  user_id TEXT NOT NULL REFERENCES app_user(id),
  released_at TEXT,
  draft TEXT,
  version_seen INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  created_by TEXT NOT NULL DEFAULT 'owner',
  updated_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

CREATE UNIQUE INDEX edit_lock_open_user
  ON edit_lock (business_id, scope, user_id)
  WHERE released_at IS NULL;

CREATE INDEX edit_lock_open_scope
  ON edit_lock (business_id, scope)
  WHERE released_at IS NULL;

CREATE TABLE idempotency_key (
  user_id TEXT NOT NULL REFERENCES app_user(id),
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response TEXT,
  created_at TEXT NOT NULL DEFAULT '2026-12-06T00:00:00+05:30',
  PRIMARY KEY (user_id, key)
);

CREATE TABLE audit_event (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES business(id),
  actor_id TEXT NOT NULL,
  at TEXT NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('create', 'update', 'void', 'lock', 'unlock', 'share')
  ),
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  version INTEGER,
  before_json TEXT,
  after_json TEXT,
  request_id TEXT
);

CREATE INDEX audit_event_entity
  ON audit_event (entity, entity_id, at DESC);

CREATE TABLE label (
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ta')),
  message_key TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (locale, message_key)
);

CREATE TRIGGER lease_installment_ceiling_ins
BEFORE INSERT ON lease_installment
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'installment sum exceeds contract')
  WHERE NEW.amount_paise + COALESCE((
    SELECT SUM(amount_paise) FROM lease_installment WHERE contract_id = NEW.contract_id
  ), 0) > (
    SELECT trees * rate_paise FROM lease_contract WHERE id = NEW.contract_id
  );
END;

CREATE TRIGGER lease_installment_ceiling_upd
BEFORE UPDATE ON lease_installment
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'installment sum exceeds contract')
  WHERE NEW.amount_paise + COALESCE((
    SELECT SUM(amount_paise) FROM lease_installment
    WHERE contract_id = NEW.contract_id AND id <> NEW.id
  ), 0) > (
    SELECT trees * rate_paise FROM lease_contract WHERE id = NEW.contract_id
  );
END;

CREATE TRIGGER lease_contract_ceiling_upd
BEFORE UPDATE OF trees, rate_paise ON lease_contract
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'trees below money already paid')
  WHERE NEW.trees * NEW.rate_paise < COALESCE((
    SELECT SUM(amount_paise) FROM lease_installment WHERE contract_id = NEW.id
  ), 0);
END;

CREATE TRIGGER tree_condition_within_trees
BEFORE INSERT ON tree_condition
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'dead and weak exceed trees')
  WHERE NEW.dead_count + NEW.weak_count > COALESCE((
    SELECT trees FROM lease_contract
    WHERE farm_id = NEW.farm_id
      AND year = (SELECT book_year FROM business WHERE id = NEW.business_id)
  ), -1);
END;

CREATE TRIGGER lease_contract_no_delete
BEFORE DELETE ON lease_contract
BEGIN
  SELECT RAISE(ABORT, 'a contract is not deleted');
END;

CREATE TRIGGER lease_installment_no_delete
BEFORE DELETE ON lease_installment
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER wage_post_no_delete
BEFORE DELETE ON wage_post
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER wage_advance_no_delete
BEFORE DELETE ON wage_advance
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER ledger_post_no_delete
BEFORE DELETE ON ledger_post
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER truck_spend_no_delete
BEFORE DELETE ON truck_spend
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER broker_commission_no_delete
BEFORE DELETE ON broker_commission
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;

CREATE TRIGGER load_no_delete
BEFORE DELETE ON load
BEGIN
  SELECT RAISE(ABORT, 'a money row is not deleted');
END;
