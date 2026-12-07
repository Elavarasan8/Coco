-- 2026 sample book for ThennanThoopu. As-of 2026-12-06, Asia/Kolkata.
-- Money is paise. 2025 harvest lines are not loaded; those contracts keep
-- hist_revenue_paise, hist_wage_paise, hist_lease_paid_paise, hist_nuts,
-- and the cycle counts. 2025 payments are that lease-paid total, not rows
-- in lease_installment, so the installment sum stays 30000000 paise.
--   Vellalore:     2025-01-15 bank 8000000, 2025-08-18 cash 6400000, Selvam R.
--   Aliyar:        2025-02-04 bank 4000000, 2025-09-12 cash 3200000, Selvam R.
--   Pattukkottai:  2025-01-20 bank 12000000, 2025-07-08 cash 7800000, Meenakshi K.
-- Wage settlements, both fuel lines, and the three load advances have a null
-- ledger method. Lakshmi's advance and the seven installments have a method.

INSERT INTO business (
  id, name_en, name_ta, as_of, book_year, settlement_days,
  home_x_pct, home_y_pct, home_label, is_sample, standard_truck_nuts
) VALUES (
  'thennanthoopu', 'ThennanThoopu', 'தென்னந்தோப்பு', '2026-12-06', 2026, 10,
  32, 66, 'You', 1, NULL
);

INSERT INTO app_user (
  id, business_id, role, name, phone, email, password_hash, locale
) VALUES (
  'owner', 'thennanthoopu', 'owner', 'Owner', NULL,
  'owner@thennanthoopu.local', 'sample-book-no-password', 'en'
);

INSERT INTO region (id, business_id, name) VALUES
  ('pollachi', 'thennanthoopu', 'Pollachi belt'),
  ('pattukkottai', 'thennanthoopu', 'Pattukkottai belt');

INSERT INTO market_quote (
  id, business_id, region_id, with_top_paise, without_top_paise, noted_on
) VALUES
  ('mq-pollachi', 'thennanthoopu', 'pollachi', 1600, 2400, '2026-12-01'),
  ('mq-pattukkottai', 'thennanthoopu', 'pattukkottai', 1500, 2200, '2026-12-01');

INSERT INTO market_quote_revision (
  id, business_id, region_id, with_top_paise, without_top_paise, noted_on, actor_id, at
) VALUES
  ('mqr-pollachi', 'thennanthoopu', 'pollachi', 1600, 2400, '2026-12-01', 'owner', '2026-12-01T00:00:00+05:30'),
  ('mqr-pattukkottai', 'thennanthoopu', 'pattukkottai', 1500, 2200, '2026-12-01', 'owner', '2026-12-01T00:00:00+05:30');

INSERT INTO farmer (
  id, business_id, name, place, bank, account, ifsc, wage_share_paise
) VALUES
  ('selvam', 'thennanthoopu', 'Selvam R.', 'Pollachi, Coimbatore', 'Indian Bank', '4021 8834 1120', 'IDIB000P042', 1800000),
  ('meenakshi', 'thennanthoopu', 'Meenakshi K.', 'Pattukkottai, Thanjavur', 'Canara Bank', '1188 4402 7761', 'CNRB0001188', 3000000);

INSERT INTO farm (
  id, business_id, farmer_id, region_id, name, place, address, tag, x_pct, y_pct
) VALUES
  (
    'vellalore', 'thennanthoopu', 'selvam', 'pollachi', 'Vellalore Grove', 'Pollachi',
    'S.F. 128, Vellalore tank road, Pollachi, Coimbatore 642001', 'due', 38, 38
  ),
  (
    'aliyar', 'thennanthoopu', 'selvam', 'pollachi', 'Aliyar East', 'Anaimalai',
    'East channel bund, Aliyar, Anaimalai, Coimbatore 642101', 'soon', 24, 26
  ),
  (
    'pattukkottai', 'thennanthoopu', 'meenakshi', 'pattukkottai', 'Pattukkottai South', 'Pattukkottai',
    'South tank street, Pattukkottai, Thanjavur 614601', 'cut', 74, 40
  );

INSERT INTO lease_contract (
  id, business_id, farm_id, year, trees, rate_paise, starts_on, ends_on,
  next_due_on, next_due_paise,
  hist_revenue_paise, hist_wage_paise, hist_lease_paid_paise,
  hist_nuts, hist_cycles_done, hist_cycles_expected
) VALUES
  (
    'lc-vellalore-2026', 'thennanthoopu', 'vellalore', 2026, 180, 95000,
    '2026-01-01', '2026-12-31', '2026-12-15', 3500000,
    NULL, NULL, NULL, NULL, NULL, NULL
  ),
  (
    'lc-aliyar-2026', 'thennanthoopu', 'aliyar', 2026, 90, 95000,
    '2026-01-01', '2026-12-31', '2027-01-10', 1500000,
    NULL, NULL, NULL, NULL, NULL, NULL
  ),
  (
    'lc-pattukkottai-2026', 'thennanthoopu', 'pattukkottai', 2026, 240, 95000,
    '2026-01-01', '2026-12-31', '2027-01-05', 4000000,
    NULL, NULL, NULL, NULL, NULL, NULL
  ),
  (
    'lc-vellalore-2025', 'thennanthoopu', 'vellalore', 2025, 160, 90000,
    '2025-01-01', '2025-12-31', NULL, NULL,
    15360000, 800000, 14400000, 9600, 5, 5
  ),
  (
    'lc-aliyar-2025', 'thennanthoopu', 'aliyar', 2025, 80, 90000,
    '2025-01-01', '2025-12-31', NULL, NULL,
    6400000, 400000, 7200000, 4000, 4, 5
  ),
  (
    'lc-pattukkottai-2025', 'thennanthoopu', 'pattukkottai', 2025, 220, 90000,
    '2025-01-01', '2025-12-31', NULL, NULL,
    21000000, 2000000, 19800000, 14000, 5, 5
  );

INSERT INTO lease_installment (
  id, business_id, contract_id, paid_on, amount_paise, payee, method, in_feed
) VALUES
  ('li-vellalore-2026-01-12', 'thennanthoopu', 'lc-vellalore-2026', '2026-01-12', 6000000, 'Selvam R.', 'bank', 0),
  ('li-vellalore-2026-05-18', 'thennanthoopu', 'lc-vellalore-2026', '2026-05-18', 4000000, 'Selvam R.', 'cash', 1),
  ('li-aliyar-2026-02-02', 'thennanthoopu', 'lc-aliyar-2026', '2026-02-02', 3000000, 'Selvam R.', 'bank', 0),
  ('li-aliyar-2026-07-20', 'thennanthoopu', 'lc-aliyar-2026', '2026-07-20', 2000000, 'Selvam R.', 'cash', 1),
  ('li-pattukkottai-2026-01-28', 'thennanthoopu', 'lc-pattukkottai-2026', '2026-01-28', 8000000, 'Meenakshi K.', 'bank', 0),
  ('li-pattukkottai-2026-04-10', 'thennanthoopu', 'lc-pattukkottai-2026', '2026-04-10', 4000000, 'Meenakshi K.', 'cash', 0),
  ('li-pattukkottai-2026-08-22', 'thennanthoopu', 'lc-pattukkottai-2026', '2026-08-22', 3000000, 'Meenakshi K.', 'bank', 1);

INSERT INTO ledger_post (
  id, business_id, source_type, source_id, posted_on, direction, method, amount_paise, party_label
) VALUES
  ('lg-li-vellalore-2026-01-12', 'thennanthoopu', 'lease_installment', 'li-vellalore-2026-01-12', '2026-01-12', 'out', 'bank', 6000000, 'Selvam R.'),
  ('lg-li-vellalore-2026-05-18', 'thennanthoopu', 'lease_installment', 'li-vellalore-2026-05-18', '2026-05-18', 'out', 'cash', 4000000, 'Selvam R.'),
  ('lg-li-aliyar-2026-02-02', 'thennanthoopu', 'lease_installment', 'li-aliyar-2026-02-02', '2026-02-02', 'out', 'bank', 3000000, 'Selvam R.'),
  ('lg-li-aliyar-2026-07-20', 'thennanthoopu', 'lease_installment', 'li-aliyar-2026-07-20', '2026-07-20', 'out', 'cash', 2000000, 'Selvam R.'),
  ('lg-li-pattukkottai-2026-01-28', 'thennanthoopu', 'lease_installment', 'li-pattukkottai-2026-01-28', '2026-01-28', 'out', 'bank', 8000000, 'Meenakshi K.'),
  ('lg-li-pattukkottai-2026-04-10', 'thennanthoopu', 'lease_installment', 'li-pattukkottai-2026-04-10', '2026-04-10', 'out', 'cash', 4000000, 'Meenakshi K.'),
  ('lg-li-pattukkottai-2026-08-22', 'thennanthoopu', 'lease_installment', 'li-pattukkottai-2026-08-22', '2026-08-22', 'out', 'bank', 3000000, 'Meenakshi K.');

INSERT INTO worker (
  id, business_id, name, phone, role, gender, pay_basis, rate_paise, qty_10, qty_15, bank, account
) VALUES
  ('arun', 'thennanthoopu', 'Arun M.', '98430 44110', 'climber', 'male', 'tree', 1200, 200, 280, 'State Bank of India', '3044 2218 9011'),
  ('lakshmi', 'thennanthoopu', 'Lakshmi S.', '98422 33018', 'climber', 'female', 'tree', 1100, 200, 270, 'Indian Bank', '5521 0098 3344'),
  ('karthik', 'thennanthoopu', 'Karthik P.', '98430 77221', 'collector', 'male', 'day', 45000, 10, 15, 'Canara Bank', '2201 7788 4410'),
  ('divya', 'thennanthoopu', 'Divya R.', '98422 66190', 'collector', 'female', 'day', 40000, 10, 14, 'Indian Overseas Bank', '6610 3344 2288'),
  ('murugan', 'thennanthoopu', 'Murugan T.', '98430 90814', 'driver', 'male', 'day', 70000, 10, 14, 'State Bank of India', '1190 4455 6677'),
  ('revathi', 'thennanthoopu', 'Revathi N.', '98422 55107', 'driver', 'female', 'day', 65000, 6, 10, 'Indian Bank', '7788 2211 0093');

INSERT INTO attendance_day (id, business_id, worker_id, day, absent) VALUES
  ('ad-arun-2026-11-26', 'thennanthoopu', 'arun', '2026-11-26', 1),
  ('ad-arun-2026-11-27', 'thennanthoopu', 'arun', '2026-11-27', 1),
  ('ad-arun-2026-11-28', 'thennanthoopu', 'arun', '2026-11-28', 1),
  ('ad-arun-2026-11-29', 'thennanthoopu', 'arun', '2026-11-29', 1),
  ('ad-arun-2026-11-30', 'thennanthoopu', 'arun', '2026-11-30', 1),
  ('ad-karthik-2026-12-02', 'thennanthoopu', 'karthik', '2026-12-02', 1),
  ('ad-karthik-2026-12-03', 'thennanthoopu', 'karthik', '2026-12-03', 1),
  ('ad-divya-2026-11-30', 'thennanthoopu', 'divya', '2026-11-30', 1),
  ('ad-divya-2026-11-21', 'thennanthoopu', 'divya', '2026-11-21', 1),
  ('ad-divya-2026-11-22', 'thennanthoopu', 'divya', '2026-11-22', 1),
  ('ad-murugan-2026-12-04', 'thennanthoopu', 'murugan', '2026-12-04', 1),
  ('ad-murugan-2026-11-23', 'thennanthoopu', 'murugan', '2026-11-23', 1),
  ('ad-revathi-2026-11-28', 'thennanthoopu', 'revathi', '2026-11-28', 1),
  ('ad-revathi-2026-11-29', 'thennanthoopu', 'revathi', '2026-11-29', 1),
  ('ad-revathi-2026-12-01', 'thennanthoopu', 'revathi', '2026-12-01', 1),
  ('ad-revathi-2026-12-05', 'thennanthoopu', 'revathi', '2026-12-05', 1),
  ('ad-revathi-2026-11-24', 'thennanthoopu', 'revathi', '2026-11-24', 1);

INSERT INTO wage_advance (
  id, business_id, worker_id, given_on, amount_paise, mode, open
) VALUES (
  'wa-lakshmi', 'thennanthoopu', 'lakshmi', '2026-10-20', 200000, 'deduct', 1
);

INSERT INTO wage_post (
  id, business_id, posted_on, month_bucket, amount_paise, kind, worker_id, in_feed, label
) VALUES
  ('wp-2026-02', 'thennanthoopu', '2026-02-28', 'Feb', 1600000, 'settlement', NULL, 0, 'February wages'),
  ('wp-2026-06', 'thennanthoopu', '2026-06-30', 'Jun', 1600000, 'settlement', NULL, 1, 'June wages'),
  ('wp-2026-10', 'thennanthoopu', '2026-10-31', 'Oct', 1400000, 'settlement', NULL, 1, 'October wages'),
  (
    'wp-lakshmi-2026-10-20', 'thennanthoopu', '2026-10-20', 'Oct', 200000, 'advance', 'lakshmi', 1,
    'Lakshmi S. · by hand · still open, inside the year wages'
  );

INSERT INTO ledger_post (
  id, business_id, source_type, source_id, posted_on, direction, method, amount_paise, party_label
) VALUES
  ('lg-wa-lakshmi', 'thennanthoopu', 'wage_advance', 'wa-lakshmi', '2026-10-20', 'out', 'cash', 200000, 'Lakshmi S.'),
  ('lg-wp-2026-02', 'thennanthoopu', 'wage_post', 'wp-2026-02', '2026-02-28', 'out', NULL, 1600000, 'February wages'),
  ('lg-wp-2026-06', 'thennanthoopu', 'wage_post', 'wp-2026-06', '2026-06-30', 'out', NULL, 1600000, 'June wages'),
  ('lg-wp-2026-10', 'thennanthoopu', 'wage_post', 'wp-2026-10', '2026-10-31', 'out', NULL, 1400000, 'October wages');

INSERT INTO settlement_line (
  id, business_id, worker_id, settled_on, period_label, qty,
  gross_paise, advance_paise, mode, net_paise, nuts
) VALUES
  ('sl-arun-2026-02', 'thennanthoopu', 'arun', '2026-02-28', '1–15 Feb', 200, 240000, 0, NULL, 240000, 900),
  ('sl-arun-2026-06', 'thennanthoopu', 'arun', '2026-06-30', '1–15 Jun', 180, 216000, 0, NULL, 216000, 800),
  ('sl-arun-2026-10', 'thennanthoopu', 'arun', '2026-10-31', '1–15 Oct', 150, 180000, 0, NULL, 180000, 650),
  ('sl-lakshmi-2026-02', 'thennanthoopu', 'lakshmi', '2026-02-28', '1–15 Feb', 180, 198000, 0, NULL, 198000, 800),
  ('sl-lakshmi-2026-06', 'thennanthoopu', 'lakshmi', '2026-06-30', '1–15 Jun', 160, 176000, 0, NULL, 176000, 720),
  ('sl-lakshmi-2026-10', 'thennanthoopu', 'lakshmi', '2026-10-31', '1–15 Oct', 140, 154000, 200000, 'carry', 154000, 600),
  ('sl-karthik-2026-02', 'thennanthoopu', 'karthik', '2026-02-28', '1–15 Feb', 10, 450000, 0, NULL, 450000, 1200),
  ('sl-karthik-2026-06', 'thennanthoopu', 'karthik', '2026-06-30', '1–15 Jun', 8, 360000, 0, NULL, 360000, 900),
  ('sl-karthik-2026-10', 'thennanthoopu', 'karthik', '2026-10-31', '1–15 Oct', 6, 270000, 0, NULL, 270000, 700),
  ('sl-divya-2026-02', 'thennanthoopu', 'divya', '2026-02-28', '1–15 Feb', 10, 400000, 0, NULL, 400000, 1000),
  ('sl-divya-2026-06', 'thennanthoopu', 'divya', '2026-06-30', '1–15 Jun', 8, 320000, 0, NULL, 320000, 800),
  ('sl-divya-2026-10', 'thennanthoopu', 'divya', '2026-10-31', '1–15 Oct', 6, 240000, 0, NULL, 240000, 600),
  ('sl-murugan-2026-02', 'thennanthoopu', 'murugan', '2026-02-28', '1–15 Feb', 10, 700000, 0, NULL, 700000, 2000),
  ('sl-murugan-2026-06', 'thennanthoopu', 'murugan', '2026-06-30', '1–15 Jun', 8, 560000, 0, NULL, 560000, 1600),
  ('sl-murugan-2026-10', 'thennanthoopu', 'murugan', '2026-10-31', '1–15 Oct', 6, 420000, 0, NULL, 420000, 1100),
  ('sl-revathi-2026-02', 'thennanthoopu', 'revathi', '2026-02-28', '1–15 Feb', 6, 390000, 0, NULL, 390000, 900),
  ('sl-revathi-2026-06', 'thennanthoopu', 'revathi', '2026-06-30', '1–15 Jun', 8, 520000, 0, NULL, 520000, 1200),
  ('sl-revathi-2026-10', 'thennanthoopu', 'revathi', '2026-10-31', '1–15 Oct', 6, 390000, 0, NULL, 390000, 800);

INSERT INTO buyer (
  id, business_id, name, address, contact, bank, account, ifsc
) VALUES
  (
    'kovai', 'thennanthoopu', 'Kovai Coconut Co.',
    '18 Avinashi road, Coimbatore 641004', 'Ramesh K. · 98430 22110',
    'HDFC Bank', '5020 1188 3344', 'HDFC0000261'
  ),
  (
    'noyyal', 'thennanthoopu', 'Noyyal Nuts',
    '14 Kangeyam road, Tiruppur 641604', 'Priya S. · 98422 11880',
    'Indian Bank', '6091 2200 4488', 'IDIB000T061'
  );

INSERT INTO broker (id, business_id, buyer_id, name, phone, rate_bps) VALUES
  ('br-kovai', 'thennanthoopu', 'kovai', 'Senthil M.', '98422 66710', NULL),
  ('br-noyyal', 'thennanthoopu', 'noyyal', 'Anbu R.', '98430 77521', NULL);

INSERT INTO sale_agreement (
  id, business_id, buyer_id, price_paise, trucks, ends_on, terms_days
) VALUES
  ('ag-20', 'thennanthoopu', 'kovai', 2000, 5, NULL, 14),
  ('ag-noyyal', 'thennanthoopu', 'noyyal', 2000, 1, NULL, 14);

INSERT INTO load (
  id, business_id, agreement_id, truck_no, marks, count, price_paise, advance_paise, loaded_on
) VALUES
  ('ld1', 'thennanthoopu', 'ag-20', 'TN 37 AB 2144', 48, 4800, 2000, 4000000, '2026-02-19'),
  ('ld2', 'thennanthoopu', 'ag-20', 'TN 37 CD 9081', 36, 3600, 2000, 5000000, '2026-06-14'),
  ('ld3', 'thennanthoopu', 'ag-noyyal', 'TN 39 EF 5520', 8, 800, 2000, 1600000, '2026-06-16');

INSERT INTO ledger_post (
  id, business_id, source_type, source_id, posted_on, direction, method, amount_paise, party_label
) VALUES
  ('lg-ld1', 'thennanthoopu', 'load', 'ld1', '2026-02-19', 'in', NULL, 4000000, 'Kovai Coconut Co.'),
  ('lg-ld2', 'thennanthoopu', 'load', 'ld2', '2026-06-14', 'in', NULL, 5000000, 'Kovai Coconut Co.'),
  ('lg-ld3', 'thennanthoopu', 'load', 'ld3', '2026-06-16', 'in', NULL, 1600000, 'Noyyal Nuts');

INSERT INTO truck_spend (
  id, business_id, spent_on, truck_no, note, amount_paise, in_feed
) VALUES
  ('ts1', 'thennanthoopu', '2026-02-19', 'TN 37 AB 2144', 'Fuel', 450000, 0),
  ('ts2', 'thennanthoopu', '2026-06-14', 'TN 37 CD 9081', 'Fuel', 350000, 1);

INSERT INTO ledger_post (
  id, business_id, source_type, source_id, posted_on, direction, method, amount_paise, party_label
) VALUES
  ('lg-ts1', 'thennanthoopu', 'truck_spend', 'ts1', '2026-02-19', 'out', NULL, 450000, 'Fuel'),
  ('lg-ts2', 'thennanthoopu', 'truck_spend', 'ts2', '2026-06-14', 'out', NULL, 350000, 'Fuel');

INSERT INTO harvest_cycle (id, business_id, year, n, cycle_date, done) VALUES
  ('hc-2026-1', 'thennanthoopu', 2026, 1, '2026-02-18', 1),
  ('hc-2026-2', 'thennanthoopu', 2026, 2, '2026-06-12', 1),
  ('hc-2026-3', 'thennanthoopu', 2026, 3, '2026-10-08', 1),
  ('hc-2026-4', 'thennanthoopu', 2026, 4, NULL, 0),
  ('hc-2026-5', 'thennanthoopu', 2026, 5, NULL, 0);

INSERT INTO harvest_line (
  id, business_id, cycle_id, farm_id, nuts, show_per_tree, rain_hold, in_feed
) VALUES
  ('hl-2026-1-vellalore', 'thennanthoopu', 'hc-2026-1', 'vellalore', 3600, 0, 0, 0),
  ('hl-2026-1-aliyar', 'thennanthoopu', 'hc-2026-1', 'aliyar', 1800, 0, 0, 0),
  ('hl-2026-1-pattukkottai', 'thennanthoopu', 'hc-2026-1', 'pattukkottai', 6000, 1, 0, 0),
  ('hl-2026-2-vellalore', 'thennanthoopu', 'hc-2026-2', 'vellalore', 3240, 0, 0, 0),
  ('hl-2026-2-aliyar', 'thennanthoopu', 'hc-2026-2', 'aliyar', 1620, 0, 0, 0),
  ('hl-2026-2-pattukkottai', 'thennanthoopu', 'hc-2026-2', 'pattukkottai', 5400, 0, 0, 0),
  ('hl-2026-3-aliyar', 'thennanthoopu', 'hc-2026-3', 'aliyar', 1740, 0, 0, 1),
  ('hl-2026-3-pattukkottai', 'thennanthoopu', 'hc-2026-3', 'pattukkottai', 4600, 0, 0, 1);

INSERT INTO renewal_decision (id, business_id, farm_id, choice, reason) VALUES
  (
    'rd-vellalore', 'thennanthoopu', 'vellalore', 'renew',
    'Cycle 4 is due and a balance remains, keep the grove for 2027.'
  ),
  (
    'rd-aliyar', 'thennanthoopu', 'aliyar', 'renew',
    'Yield held and the balance is the smaller one.'
  ),
  (
    'rd-pattukkottai', 'thennanthoopu', 'pattukkottai', 'terminate',
    'The lease cost is the heavy one. Stop it for 2027 unless the price moves.'
  );

INSERT INTO invoice_step (id, business_id, subject_type, subject_id, status) VALUES
  ('inv-ag-20', 'thennanthoopu', 'agreement', 'ag-20', 'sent'),
  ('inv-ag-noyyal', 'thennanthoopu', 'agreement', 'ag-noyyal', 'paid'),
  ('inv-slip-arun', 'thennanthoopu', 'wage_slip', 'arun', 'estimate'),
  ('inv-slip-lakshmi', 'thennanthoopu', 'wage_slip', 'lakshmi', 'estimate'),
  ('inv-slip-karthik', 'thennanthoopu', 'wage_slip', 'karthik', 'estimate'),
  ('inv-slip-divya', 'thennanthoopu', 'wage_slip', 'divya', 'estimate'),
  ('inv-slip-murugan', 'thennanthoopu', 'wage_slip', 'murugan', 'estimate'),
  ('inv-slip-revathi', 'thennanthoopu', 'wage_slip', 'revathi', 'estimate');
