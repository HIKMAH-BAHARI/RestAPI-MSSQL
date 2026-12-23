CREATE TABLE IF NOT EXISTS listung_snapshots (
  report_month CHAR(7) NOT NULL,
  kind ENUM('target', 'daily') NOT NULL,
  snapshot_key DATE NOT NULL,
  report_date DATE NOT NULL,
  margin_policy VARCHAR(64) NULL,
  groups_json LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_month, kind, snapshot_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS listung_settlement_days (
  report_date DATE NOT NULL,
  row_count INT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS listung_settlement_rows (
  report_date DATE NOT NULL,
  nokontrak VARCHAR(191) COLLATE utf8mb4_bin NOT NULL,
  row_order INT UNSIGNED NOT NULL,
  nama TEXT NOT NULL,
  kdloc CHAR(2) NOT NULL,
  kdaoh VARCHAR(191) COLLATE utf8mb4_bin NOT NULL,
  saldolunaspokok DOUBLE NULL,
  saldolunasmargin DOUBLE NOT NULL,
  saldolunas DOUBLE NULL,
  nom_diskon DOUBLE NULL,
  row_json LONGTEXT NOT NULL,
  PRIMARY KEY (report_date, nokontrak),
  KEY idx_settlement_office_ao (report_date, kdloc, kdaoh),
  FOREIGN KEY (report_date) REFERENCES listung_settlement_days(report_date)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS listung_reports (
  report_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_date DATE NOT NULL,
  kind ENUM('target', 'daily') NOT NULL,
  report_type ENUM('listung', 'settlement') NOT NULL,
  byte_size INT UNSIGNED NOT NULL,
  file_hash CHAR(64) NOT NULL,
  balances_ready TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (report_id),
  UNIQUE KEY uq_report (report_date, kind, report_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS listung_report_chunks (
  report_id BIGINT UNSIGNED NOT NULL,
  chunk_no INT UNSIGNED NOT NULL,
  file_content MEDIUMBLOB NOT NULL,
  PRIMARY KEY (report_id, chunk_no),
  FOREIGN KEY (report_id) REFERENCES listung_reports(report_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS listung_balance_rows (
  report_id BIGINT UNSIGNED NOT NULL,
  contract VARCHAR(191) COLLATE utf8mb4_bin NOT NULL,
  row_order INT UNSIGNED NOT NULL,
  name TEXT NOT NULL,
  office CHAR(2) NOT NULL,
  ao VARCHAR(191) COLLATE utf8mb4_bin NOT NULL,
  collectibility VARCHAR(16) NOT NULL,
  kol_order INT NOT NULL,
  balance_cents BIGINT NULL,
  arrears_cents BIGINT NULL,
  bill_cents BIGINT NULL,
  PRIMARY KEY (report_id, contract),
  KEY idx_balance_sort (report_id, kol_order, row_order),
  KEY idx_balance_office_ao (report_id, office, ao, kol_order, row_order),
  FOREIGN KEY (report_id) REFERENCES listung_reports(report_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
