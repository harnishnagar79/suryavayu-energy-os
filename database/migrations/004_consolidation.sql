-- Ported schema only. No production sample facts. Existing duplicates/invalid references stop migration for reviewed reconciliation.
CREATE TABLE IF NOT EXISTS customer_properties (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  property_name    VARCHAR(150) NOT NULL,
  property_type    ENUM('residential', 'shop', 'office', 'factory', 'farm', 'commercial', 'other') DEFAULT 'residential',
  address          TEXT NOT NULL,
  city             VARCHAR(100) NOT NULL,
  state            VARCHAR(100) DEFAULT 'Gujarat',
  pincode          VARCHAR(10) NOT NULL,
  roof_area_sqft   INT DEFAULT NULL,
  monthly_bill     DECIMAL(10,2) DEFAULT NULL,
  consumer_no      VARCHAR(50) DEFAULT NULL,
  discom           VARCHAR(100) DEFAULT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── TABLE 17: field_visits ─────────────────────
-- Tracks field engineer site visits, check-in/out, inspection checklists and technical measurements
CREATE TABLE IF NOT EXISTS field_visits (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  booking_id       INT NOT NULL,
  user_id          INT NOT NULL,
  property_id      INT DEFAULT NULL,
  emp_id           INT NOT NULL,
  scheduled_date   DATE NOT NULL,
  scheduled_time   VARCHAR(20) NOT NULL,
  status           ENUM('assigned', 'accepted', 'traveling', 'arrived', 'inspecting', 'report_submitted', 'completed', 'cancelled', 'postponed', 'unsuccessful') DEFAULT 'assigned',
  checkin_time     TIMESTAMP NULL DEFAULT NULL,
  checkout_time    TIMESTAMP NULL DEFAULT NULL,
  visit_purpose    VARCHAR(150) DEFAULT 'Site Solar Feasibility & Structural Audit',
  roof_type        VARCHAR(100) DEFAULT NULL,
  roof_condition   ENUM('good', 'fair', 'needs_repair') DEFAULT NULL,
  shading_analysis TEXT DEFAULT NULL,
  azimuth_degrees  DECIMAL(5,2) DEFAULT NULL,
  structural_capacity_kw DECIMAL(5,2) DEFAULT NULL,
  required_materials TEXT DEFAULT NULL,
  safety_hazards   TEXT DEFAULT NULL,
  customer_notes   TEXT DEFAULT NULL,
  followup_recommendation TEXT DEFAULT NULL,
  site_photos      JSON DEFAULT NULL,
  customer_acknowledged BOOLEAN DEFAULT FALSE,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (emp_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (property_id) REFERENCES customer_properties(id) ON DELETE SET NULL
);

-- ── TABLE 18: field_expenses ───────────────────
-- Field expenses linked to site visits with admin review and approval
CREATE TABLE IF NOT EXISTS field_expenses (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  visit_id         INT DEFAULT NULL,
  emp_id           INT NOT NULL,
  category         ENUM('fuel', 'travel_km', 'parking', 'toll', 'food', 'materials', 'other') NOT NULL,
  amount           DECIMAL(10,2) NOT NULL,
  distance_km      DECIMAL(6,2) DEFAULT 0.00,
  description      VARCHAR(255) NOT NULL,
  receipt_url      VARCHAR(255) DEFAULT NULL,
  status           ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  review_notes     TEXT DEFAULT NULL,
  approved_by      INT DEFAULT NULL,
  approved_at      TIMESTAMP NULL DEFAULT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (visit_id) REFERENCES field_visits(id) ON DELETE SET NULL,
  FOREIGN KEY (emp_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- ── TABLE 19: customer_notes ───────────────────
-- Customer 360 internal notes and activity log with author and timestamp
CREATE TABLE IF NOT EXISTS customer_notes (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  customer_id      INT NOT NULL,
  author_id        INT DEFAULT NULL,
  author_name      VARCHAR(100) DEFAULT 'Staff',
  note_text        TEXT NOT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── TABLE 20: deals ───────────────────────────
-- Solar CRM Deals Pipeline
CREATE TABLE IF NOT EXISTS deals (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  lead_id             INT DEFAULT NULL,
  customer_id         INT DEFAULT NULL,
  title               VARCHAR(150) NOT NULL,
  deal_value          DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  proposed_kw         DECIMAL(6,2) NOT NULL DEFAULT 3.00,
  stage               ENUM('lead_captured', 'site_audit_scheduled', 'site_audit_completed', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost') DEFAULT 'lead_captured',
  assigned_rep_id     INT DEFAULT NULL,
  loss_reason         VARCHAR(255) DEFAULT NULL,
  next_followup_date  DATE DEFAULT NULL,
  notes               TEXT DEFAULT NULL,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_rep_id) REFERENCES employees(id) ON DELETE SET NULL
);

-- ── TABLE 21: quotations ──────────────────────
-- Dynamic Solar Quotation & Proposals Generator
CREATE TABLE IF NOT EXISTS quotations (
  id                        INT AUTO_INCREMENT PRIMARY KEY,
  quotation_no              VARCHAR(50) NOT NULL UNIQUE,
  customer_id               INT NOT NULL,
  property_id               INT DEFAULT NULL,
  booking_id                INT DEFAULT NULL,
  system_size_kw            DECIMAL(6,2) NOT NULL,
  panel_type                VARCHAR(100) DEFAULT 'Mono PERC Half-Cut 550W (DCR Approved)',
  panel_count               INT DEFAULT 6,
  inverter_spec             VARCHAR(100) DEFAULT 'Grid-Tied String Inverter (IP65)',
  structure_type            VARCHAR(100) DEFAULT 'Hot-Dip Galvanized Elevated Structure (1.5m)',
  gross_amount              DECIMAL(12,2) NOT NULL,
  subsidy_amount            DECIMAL(12,2) DEFAULT 0.00,
  net_payable               DECIMAL(12,2) NOT NULL,
  estimated_annual_units_kwh INT DEFAULT NULL,
  estimated_annual_savings  DECIMAL(10,2) DEFAULT NULL,
  payback_years             DECIMAL(4,1) DEFAULT NULL,
  status                    ENUM('draft', 'sent', 'accepted', 'rejected', 'expired') DEFAULT 'draft',
  valid_until               DATE DEFAULT NULL,
  notes                     TEXT DEFAULT NULL,
  created_at                TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at                TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (property_id) REFERENCES customer_properties(id) ON DELETE SET NULL
);

-- ── TABLE 22: projects ────────────────────────
-- Solar Project Execution Engine
CREATE TABLE IF NOT EXISTS projects (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  project_code           VARCHAR(50) NOT NULL UNIQUE,
  customer_id            INT NOT NULL,
  property_id            INT DEFAULT NULL,
  quotation_id           INT DEFAULT NULL,
  system_size_kw         DECIMAL(6,2) NOT NULL,
  project_manager_id     INT NOT NULL,
  status                 ENUM('planning', 'discom_liaisoning', 'procurement', 'structure_civil', 'electrical_install', 'discom_inspection', 'commissioned', 'on_hold', 'cancelled') DEFAULT 'planning',
  progress_pct           INT DEFAULT 0,
  start_date             DATE DEFAULT NULL,
  target_completion_date DATE DEFAULT NULL,
  actual_completion_date DATE DEFAULT NULL,
  notes                  TEXT DEFAULT NULL,
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (property_id) REFERENCES customer_properties(id) ON DELETE SET NULL,
  FOREIGN KEY (project_manager_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- ── TABLE 23: project_milestones ──────────────
-- 8 Industrial Solar Milestones
CREATE TABLE IF NOT EXISTS project_milestones (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  project_id             INT NOT NULL,
  milestone_order        INT NOT NULL,
  milestone_name         VARCHAR(150) NOT NULL,
  status                 ENUM('pending', 'in_progress', 'completed', 'blocked') DEFAULT 'pending',
  target_date            DATE DEFAULT NULL,
  completed_at           TIMESTAMP NULL DEFAULT NULL,
  notes                  TEXT DEFAULT NULL,
  verified_by            VARCHAR(100) DEFAULT NULL,
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- ── TABLE 24: inventory_items ─────────────────
-- Warehouse Stock Catalog
CREATE TABLE IF NOT EXISTS inventory_items (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  sku                    VARCHAR(50) NOT NULL UNIQUE,
  item_name              VARCHAR(150) NOT NULL,
  category               ENUM('solar_module', 'inverter', 'structure_gi', 'solar_cable', 'switchgear_box', 'earthing_kit', 'accessories') NOT NULL,
  brand                  VARCHAR(100) NOT NULL,
  specification          VARCHAR(255) DEFAULT NULL,
  stock_qty              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  min_threshold_qty      DECIMAL(10,2) NOT NULL DEFAULT 10.00,
  unit                   VARCHAR(20) DEFAULT 'Nos',
  unit_cost              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  warehouse_location     VARCHAR(100) DEFAULT 'Main Central Warehouse (Ahmedabad)',
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ── TABLE 25: inventory_transactions ──────────
-- Inventory Inward & Project Allocation Log
CREATE TABLE IF NOT EXISTS inventory_transactions (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  item_id                INT NOT NULL,
  project_id             INT DEFAULT NULL,
  tx_type                ENUM('stock_in', 'allocated_to_project', 'consumed', 'returned') NOT NULL,
  qty                    DECIMAL(10,2) NOT NULL,
  notes                  VARCHAR(255) DEFAULT NULL,
  created_by             INT DEFAULT NULL,
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

-- ── TABLE 26: payments ────────────────────────
-- Payment Milestones & Digital Receipts
CREATE TABLE IF NOT EXISTS payments (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  project_id             INT NOT NULL,
  customer_id            INT NOT NULL,
  milestone_name         ENUM('advance_token', 'material_dispatch', 'installation_complete', 'net_metering_commissioning') NOT NULL,
  amount                 DECIMAL(12,2) NOT NULL,
  payment_mode           ENUM('upi', 'neft', 'rtgs', 'cheque', 'cash') DEFAULT 'upi',
  transaction_ref        VARCHAR(100) DEFAULT NULL,
  payment_date           DATE DEFAULT NULL,
  status                 ENUM('pending', 'received', 'verified', 'failed') DEFAULT 'pending',
  receipt_no             VARCHAR(50) DEFAULT NULL,
  verified_by            INT DEFAULT NULL,
  notes                  VARCHAR(255) DEFAULT NULL,
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── TABLE 27: amc_contracts ───────────────────
-- Annual Maintenance & Preventative Care Contracts
CREATE TABLE IF NOT EXISTS amc_contracts (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  customer_id            INT NOT NULL,
  solar_system_id        INT DEFAULT NULL,
  plan_name              VARCHAR(100) DEFAULT 'Gold Shield Comprehensive',
  start_date             DATE NOT NULL,
  end_date               DATE NOT NULL,
  annual_fee             DECIMAL(10,2) NOT NULL DEFAULT 4999.00,
  visits_per_year        INT DEFAULT 4,
  visits_completed       INT DEFAULT 0,
  next_scheduled_visit   DATE DEFAULT NULL,
  status                 ENUM('active', 'expired', 'renewed') DEFAULT 'active',
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (solar_system_id) REFERENCES solar_systems(id) ON DELETE SET NULL
);


ALTER TABLE users ADD COLUMN email VARCHAR(150) DEFAULT NULL;
ALTER TABLE customer_properties ADD COLUMN archived_at DATETIME DEFAULT NULL;
ALTER TABLE deals ADD COLUMN archived_at DATETIME DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN property_id INT DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN audit_type VARCHAR(50) NOT NULL DEFAULT 'new_audit';
ALTER TABLE bookings ADD COLUMN admin_review_status VARCHAR(50) NOT NULL DEFAULT 'not_required';
ALTER TABLE bookings ADD COLUMN admin_review_reason TEXT DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN audit_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00;
ALTER TABLE bookings ADD COLUMN is_duplicate_warning BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN admin_review_by INT DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN admin_review_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE field_visits ADD COLUMN reviewed_by INT DEFAULT NULL;
ALTER TABLE field_visits ADD COLUMN reviewed_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE field_visits ADD COLUMN review_notes TEXT DEFAULT NULL;
ALTER TABLE field_visits ADD CONSTRAINT uq_field_booking UNIQUE (booking_id);
ALTER TABLE bookings ADD CONSTRAINT fk_booking_property FOREIGN KEY (property_id) REFERENCES customer_properties(id);

CREATE TABLE IF NOT EXISTS field_documents (id CHAR(36) PRIMARY KEY,visit_id INT NOT NULL,owner_id INT NOT NULL,doc_type VARCHAR(20) NOT NULL,storage_name VARCHAR(80) NOT NULL,original_name VARCHAR(150) NOT NULL,mime_type VARCHAR(60) NOT NULL,byte_size INT NOT NULL,sha256 CHAR(64) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX idx_field_document(visit_id),CONSTRAINT fk_field_document_visit FOREIGN KEY(visit_id) REFERENCES field_visits(id));
