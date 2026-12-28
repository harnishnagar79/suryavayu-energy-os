-- ============================================
-- SURYAVAYU DATABASE SCHEMA
-- HOW TO USE:
--   1. Open MySQL Workbench or phpMyAdmin
--   2. Run this entire file
--   3. Database + all tables will be created
-- TO ADD A NEW COLUMN:
--   ALTER TABLE table_name ADD column_name datatype;
-- ============================================

-- Step 1: Create the database



-- ── TABLE 1: users ──────────────────────────
-- Stores all users: customers, employees, bosses
-- TO ADD A COLUMN: ALTER TABLE users ADD column_name VARCHAR(100);
CREATE TABLE IF NOT EXISTS users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(15)  DEFAULT NULL UNIQUE,
  email      VARCHAR(150) DEFAULT NULL UNIQUE,
  role       ENUM('customer','employee','boss') DEFAULT 'customer',
  password   VARCHAR(255) DEFAULT NULL,
  state      VARCHAR(50)  DEFAULT 'Gujarat',
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

-- ── TABLE 2: bookings ───────────────────────
-- Stores all site visit booking requests
CREATE TABLE IF NOT EXISTS bookings (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT          NOT NULL,
  user_name     VARCHAR(100) NOT NULL,
  user_phone    VARCHAR(15)  NOT NULL,
  user_email    VARCHAR(320) DEFAULT NULL,
  service       VARCHAR(100) NOT NULL,
  visit_date    VARCHAR(30)  NOT NULL,
  visit_time    VARCHAR(20)  NOT NULL,
  address       TEXT,
  notes         TEXT,
  status        ENUM('pending','approved','assigned','completed','rejected') DEFAULT 'pending',
  assigned_to   INT          DEFAULT NULL,
  assigned_name VARCHAR(100) DEFAULT NULL,
  created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── TABLE 3: employees ──────────────────────
-- Stores employee details (only for role=employee users)
CREATE TABLE IF NOT EXISTS employees (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT          DEFAULT NULL,
  name        VARCHAR(100) NOT NULL,
  phone       VARCHAR(15)  NOT NULL,
  email       VARCHAR(150) DEFAULT NULL,
  department  VARCHAR(100) DEFAULT NULL,
  designation VARCHAR(100) DEFAULT 'Field Engineer',
  city        VARCHAR(50)  DEFAULT 'Ahmedabad',
  salary      INT          DEFAULT 0,
  sal_paid    BOOLEAN      DEFAULT FALSE,
  active      BOOLEAN      DEFAULT TRUE,
  must_change_password BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
-- If employees already existed from a previous deploy, run these once:
-- ALTER TABLE employees ADD COLUMN email VARCHAR(150) DEFAULT NULL;
-- ALTER TABLE employees ADD COLUMN department VARCHAR(100) DEFAULT NULL;
-- ALTER TABLE employees ADD COLUMN active BOOLEAN DEFAULT TRUE;
-- ALTER TABLE employees ADD COLUMN must_change_password BOOLEAN DEFAULT TRUE;

-- ── TABLE 4: tasks ──────────────────────────
-- Boss assigns tasks to employees
CREATE TABLE IF NOT EXISTS tasks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  emp_id      INT          NOT NULL,
  emp_name    VARCHAR(100) NOT NULL,
  title       VARCHAR(200) NOT NULL,
  description TEXT,
  due_date    DATE         DEFAULT NULL,
  status      ENUM('pending','in_progress','completed') DEFAULT 'pending',
  created_by  INT          NOT NULL,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ── TABLE 5: service_requests ───────────────
-- Customer service/maintenance requests
-- NOTE: extended with assignment + source tracking so this table can be
-- reused by both the customer "Book Service" flow AND auto-generated
-- solar performance maintenance alerts (no duplicate tables).
CREATE TABLE IF NOT EXISTS service_requests (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT          NOT NULL,
  user_name       VARCHAR(100) NOT NULL,
  user_phone      VARCHAR(15)  DEFAULT NULL,
  user_email      VARCHAR(150) DEFAULT NULL,
  type            VARCHAR(100) NOT NULL,
  description     TEXT,
  address         TEXT         DEFAULT NULL,
  preferred_date  DATE         DEFAULT NULL,
  preferred_time  VARCHAR(20)  DEFAULT NULL,
  status          ENUM('pending','assigned','accepted','in_progress','on_hold','completed','cancelled') DEFAULT 'pending',
  source          ENUM('customer','performance_alert') DEFAULT 'customer',
  assigned_to     INT          DEFAULT NULL,
  assigned_name   VARCHAR(100) DEFAULT NULL,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
-- If service_requests already existed from a previous deploy, run these once:
-- ALTER TABLE service_requests ADD COLUMN user_phone VARCHAR(15) DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN user_email VARCHAR(150) DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN address TEXT DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN preferred_date DATE DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN preferred_time VARCHAR(20) DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN source ENUM('customer','performance_alert') DEFAULT 'customer';
-- ALTER TABLE service_requests ADD COLUMN assigned_to INT DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN assigned_name VARCHAR(100) DEFAULT NULL;
-- ALTER TABLE service_requests ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
-- ALTER TABLE service_requests MODIFY status ENUM('pending','assigned','accepted','in_progress','on_hold','completed','cancelled') DEFAULT 'pending';

-- ── TABLE 6: leads ──────────────────────────
-- Free audit / contact form submissions
CREATE TABLE IF NOT EXISTS leads (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(15)  NOT NULL,
  email      VARCHAR(150) DEFAULT NULL,
  state      VARCHAR(50)  DEFAULT 'Gujarat',
  status     ENUM('new','contacted','scheduled','completed','rejected') DEFAULT 'new',
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
-- If leads already existed from a previous deploy, run these once:
-- ALTER TABLE leads ADD COLUMN email VARCHAR(150) DEFAULT NULL;
-- ALTER TABLE leads ADD COLUMN status ENUM('new','contacted','scheduled','completed','rejected') DEFAULT 'new';
-- ALTER TABLE leads ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

-- ============================================
-- SOLAR PERFORMANCE MONITORING MODULE
-- Added for: Solar Performance Monitoring & Maintenance Alerts
-- Reuses existing users/employees/service_requests tables — no duplication.
-- ============================================

-- ── TABLE 7: solar_systems ──────────────────
-- One row per customer's installed solar system
CREATE TABLE IF NOT EXISTS solar_systems (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  customer_id        INT           NOT NULL,
  capacity_kw        DECIMAL(6,2)  NOT NULL,
  install_date       DATE          DEFAULT NULL,
  expected_daily_kwh DECIMAL(8,2)  NOT NULL DEFAULT 0, -- baseline used for performance comparison
  status             ENUM('active','inactive') DEFAULT 'active',
  created_at         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_customer_system (customer_id)
);

-- ── TABLE 8: solar_readings ──────────────────
-- Daily production/consumption readings.
-- source = 'manual' today; 'inverter_api' / 'iot' reserved for future integrations.
CREATE TABLE IF NOT EXISTS solar_readings (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  solar_system_id  INT           NOT NULL,
  reading_date     DATE          NOT NULL,
  production_kwh   DECIMAL(8,2)  NOT NULL DEFAULT 0,
  consumption_kwh  DECIMAL(8,2)  NOT NULL DEFAULT 0,
  source           ENUM('manual','inverter_api','iot') DEFAULT 'manual',
  recorded_by      INT           DEFAULT NULL,
  created_at       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (solar_system_id) REFERENCES solar_systems(id) ON DELETE CASCADE,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uniq_system_date (solar_system_id, reading_date)
);

-- ── TABLE 9: performance_alerts ──────────────
-- Created automatically when average performance falls below the
-- configured threshold for the configured window. Never claims a fault —
-- see wording in routes/solar.js.
CREATE TABLE IF NOT EXISTS performance_alerts (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  solar_system_id     INT           NOT NULL,
  performance_pct     DECIMAL(5,2)  NOT NULL,
  threshold_pct       DECIMAL(5,2)  NOT NULL,
  window_days         INT           NOT NULL DEFAULT 5,
  message             TEXT          NOT NULL,
  status              ENUM('open','notified','service_booked','resolved') DEFAULT 'open',
  service_request_id  INT           DEFAULT NULL,
  created_at          TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  resolved_at         TIMESTAMP     NULL DEFAULT NULL,
  FOREIGN KEY (solar_system_id) REFERENCES solar_systems(id) ON DELETE CASCADE,
  FOREIGN KEY (service_request_id) REFERENCES service_requests(id) ON DELETE SET NULL
);

-- ── TABLE 10: customer_engineer_assignments ──
-- Persistent assignment: which employee(s) are authorized to see a customer.
CREATE TABLE IF NOT EXISTS customer_engineer_assignments (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  customer_id  INT       NOT NULL,
  employee_id  INT       NOT NULL,
  assigned_by  INT       DEFAULT NULL,
  status       ENUM('active','ended') DEFAULT 'active',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ended_at     TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);
-- NOTE: the old UNIQUE KEY(customer_id, employee_id) was removed so the same
-- customer+employee pair can have a new 'active' row after a previous one ended
-- (keeping assignment history instead of overwriting it).
-- If this table already existed from a previous deploy, run these once:
-- ALTER TABLE customer_engineer_assignments ADD COLUMN status ENUM('active','ended') DEFAULT 'active';
-- ALTER TABLE customer_engineer_assignments ADD COLUMN ended_at TIMESTAMP NULL DEFAULT NULL;
-- ALTER TABLE customer_engineer_assignments DROP INDEX uniq_customer_employee;

-- ── TABLE 11: notifications ──────────────────
-- Generic in-app notification, used here for customer maintenance alerts.
CREATE TABLE IF NOT EXISTS notifications (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  user_id             INT           NOT NULL,
  type                VARCHAR(50)   NOT NULL DEFAULT 'general',
  title               VARCHAR(200)  NOT NULL,
  message             TEXT,
  related_alert_id    INT           DEFAULT NULL,
  service_request_id  INT           DEFAULT NULL,
  read_at             TIMESTAMP     NULL DEFAULT NULL,
  created_at          TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (related_alert_id) REFERENCES performance_alerts(id) ON DELETE SET NULL,
  FOREIGN KEY (service_request_id) REFERENCES service_requests(id) ON DELETE SET NULL
);

-- ── TABLE 12: settings ────────────────────────
-- Simple key/value store so Admin can configure the performance threshold.
CREATE TABLE IF NOT EXISTS settings (
  setting_key   VARCHAR(100) PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL
);
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES ('performance_alert_threshold_pct', '80');
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES ('performance_alert_window_days', '5');

-- ── TABLE 13: iot_devices ────────────────────────
-- Stores IoT telemetry devices (supports both simulation and physical ESP32 hardware)
CREATE TABLE IF NOT EXISTS iot_devices (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  device_id        VARCHAR(50) NOT NULL UNIQUE,
  device_key       VARCHAR(100) NOT NULL,
  solar_system_id  INT DEFAULT NULL,
  customer_id      INT DEFAULT NULL,
  label            VARCHAR(100) DEFAULT 'Main Solar Array',
  mode             ENUM('simulation','hardware') DEFAULT 'simulation',
  status           ENUM('online','warning','offline') DEFAULT 'online',
  capacity_kw      DECIMAL(5,2) DEFAULT 5.00,
  voltage          DECIMAL(6,2) DEFAULT 230.00,
  current_amps     DECIMAL(6,2) DEFAULT 18.50,
  power_kw         DECIMAL(8,3) DEFAULT 4.250,
  energy_today_kwh DECIMAL(8,2) DEFAULT 18.40,
  energy_total_kwh DECIMAL(10,2) DEFAULT 12450.00,
  grid_import_kw   DECIMAL(8,3) DEFAULT 0.000,
  grid_export_kw   DECIMAL(8,3) DEFAULT 1.720,
  battery_soc      DECIMAL(5,2) DEFAULT 91.00,
  panel_temp       DECIMAL(5,2) DEFAULT 42.50,
  inverter_temp    DECIMAL(5,2) DEFAULT 48.00,
  health           ENUM('optimal','warning','fault','offline') DEFAULT 'optimal',
  last_seen        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (solar_system_id) REFERENCES solar_systems(id) ON DELETE SET NULL
);

-- ── TABLE 14: iot_telemetry_logs ──────────────────
-- High-frequency telemetry log for ESP32 and inverter sensor readings
CREATE TABLE IF NOT EXISTS iot_telemetry_logs (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  device_id        VARCHAR(50) NOT NULL,
  voltage          DECIMAL(6,2),
  current_amps     DECIMAL(6,2),
  power_kw         DECIMAL(8,3),
  energy_today_kwh DECIMAL(8,2),
  grid_import_kw   DECIMAL(8,3),
  grid_export_kw   DECIMAL(8,3),
  battery_soc      DECIMAL(5,2),
  panel_temp       DECIMAL(5,2),
  inverter_temp    DECIMAL(5,2),
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dev_time (device_id, created_at)
);

-- ── TABLE 15: subsidy_applications ────────────────
-- PM Surya Ghar Muft Bijli Yojana & GEDA application tracking and documentation
CREATE TABLE IF NOT EXISTS subsidy_applications (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  application_no   VARCHAR(50) DEFAULT NULL,
  consumer_no      VARCHAR(50) NOT NULL,
  discom           VARCHAR(100) NOT NULL DEFAULT 'UGVCL',
  sanctioned_load_kw DECIMAL(5,2) DEFAULT 3.00,
  proposed_kw      DECIMAL(5,2) DEFAULT 3.00,
  category         VARCHAR(50) DEFAULT 'residential',
  stage            ENUM(
    'eligibility_checked',
    'documents_uploaded',
    'document_review',
    'portal_application',
    'technical_feasibility',
    'installation_commissioning',
    'meter_installation',
    'subsidy_claimed',
    'disbursed',
    'rejected'
  ) DEFAULT 'eligibility_checked',
  doc_bill         VARCHAR(255) DEFAULT NULL,
  doc_bill_status  ENUM('missing','uploaded','verified','rejected') DEFAULT 'missing',
  doc_aadhaar      VARCHAR(255) DEFAULT NULL,
  doc_aadhaar_status ENUM('missing','uploaded','verified','rejected') DEFAULT 'missing',
  doc_passbook     VARCHAR(255) DEFAULT NULL,
  doc_passbook_status ENUM('missing','uploaded','verified','rejected') DEFAULT 'missing',
  doc_tax          VARCHAR(255) DEFAULT NULL,
  doc_tax_status   ENUM('missing','uploaded','verified','rejected') DEFAULT 'missing',
  estimated_subsidy INT DEFAULT 78000,
  approved_subsidy INT DEFAULT NULL,
  review_notes     TEXT DEFAULT NULL,
  assigned_emp_id  INT DEFAULT NULL,
  assigned_emp_name VARCHAR(100) DEFAULT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── TABLE 17: support_tickets ──────────────────
-- Customer support and help desk tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  ticket_ref       VARCHAR(50) NOT NULL UNIQUE,
  user_id          INT DEFAULT NULL,
  name             VARCHAR(100) NOT NULL,
  phone            VARCHAR(15) NOT NULL,
  email            VARCHAR(150) DEFAULT NULL,
  category         ENUM('booking', 'installation', 'subsidy', 'billing', 'technical', 'general') DEFAULT 'general',
  priority         ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium',
  subject          VARCHAR(200) NOT NULL,
  message          TEXT NOT NULL,
  status           ENUM('open', 'in_progress', 'resolved', 'closed') DEFAULT 'open',
  assigned_to      INT DEFAULT NULL,
  assigned_name    VARCHAR(100) DEFAULT NULL,
  resolution_notes TEXT DEFAULT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ── TABLE 18: pending_signups ──────────────────
-- Holds customer signup details until the email OTP is verified.
CREATE TABLE IF NOT EXISTS pending_signups (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  phone         VARCHAR(15) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  token_hash    CHAR(64) NOT NULL,
  expires_at    BIGINT NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pending_signups_email (email),
  UNIQUE KEY uq_pending_signups_phone (phone)
);

-- ── TABLE 19: employee_work_entries ────────────
-- Real work entries saved by staff and shown to the boss per employee.
CREATE TABLE IF NOT EXISTS employee_work_entries (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  emp_id         INT NOT NULL,
  user_id        INT NOT NULL,
  entry_type     ENUM('site_visit','work_note','booking','customer','payment','petrol') NOT NULL,
  title          VARCHAR(200) NOT NULL,
  customer_name  VARCHAR(150) DEFAULT NULL,
  customer_phone VARCHAR(20) DEFAULT NULL,
  description    TEXT NOT NULL,
  amount         DECIMAL(12,2) DEFAULT NULL,
  distance_km    DECIMAL(10,2) DEFAULT NULL,
  work_date      DATE NOT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_work_entries_emp (emp_id, work_date),
  KEY idx_work_entries_date (work_date),
  FOREIGN KEY (emp_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
