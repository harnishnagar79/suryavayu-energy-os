-- Platform v3: subsidy rates, languages, role permissions and demo labels.
CREATE TABLE IF NOT EXISTS platform_languages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(12) NOT NULL UNIQUE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS platform_translations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lang_code VARCHAR(12) NOT NULL,
  trans_key VARCHAR(120) NOT NULL,
  trans_value VARCHAR(1000) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_platform_translation (lang_code, trans_key)
);
CREATE TABLE IF NOT EXISTS employee_permissions (
  emp_id INT NOT NULL,
  work_area VARCHAR(40) NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by INT DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (emp_id, work_area),
  FOREIGN KEY (emp_id) REFERENCES employees(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS settings_changes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(100) NOT NULL,
  old_value VARCHAR(255) DEFAULT NULL,
  new_value VARCHAR(255) DEFAULT NULL,
  changed_by INT DEFAULT NULL,
  changed_by_name VARCHAR(100) DEFAULT NULL,
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE employees ADD COLUMN work_role VARCHAR(40) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN email VARCHAR(150) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN city VARCHAR(100) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN monthly_bill DECIMAL(10,2) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN roof_type VARCHAR(50) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN next_step VARCHAR(255) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN applicant_name VARCHAR(100) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN applicant_phone VARCHAR(15) DEFAULT NULL;
ALTER TABLE subsidy_applications ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE employees ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE service_requests ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE support_tickets ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE projects ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE payments ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE field_visits ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE field_expenses ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE inventory_items ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE iot_devices ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE solar_systems ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE performance_alerts ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE notifications ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE customer_properties ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE employee_work_entries ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE tasks ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE deals ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE amc_contracts ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE solar_readings ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
ALTER TABLE project_milestones ADD COLUMN is_demo BOOLEAN DEFAULT FALSE;
DELETE FROM leads WHERE (phone='9000000091' AND name='Buffy Test Audit') OR (phone='9000000092' AND name='2') OR (phone='9000000093' AND name='3');
UPDATE employees SET work_role = CASE
  WHEN LOWER(COALESCE(designation,'')) LIKE '%subsidy%' THEN 'subsidy_officer'
  WHEN LOWER(COALESCE(designation,'')) LIKE '%sales%' THEN 'sales_executive'
  WHEN LOWER(COALESCE(designation,'')) LIKE '%service%' OR LOWER(COALESCE(designation,'')) LIKE '%technician%' THEN 'service_technician'
  WHEN LOWER(COALESCE(designation,'')) LIKE '%operation%' OR LOWER(COALESCE(designation,'')) LIKE '%project%' THEN 'operations_manager'
  WHEN LOWER(COALESCE(designation,'')) LIKE '%account%' OR LOWER(COALESCE(designation,'')) LIKE '%finance%' THEN 'accountant'
  ELSE 'field_engineer' END
WHERE work_role IS NULL OR work_role = '';
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
 ('subsidy_rate_1kw','30000'),('subsidy_rate_2kw','60000'),('subsidy_rate_3kw','78000'),
 ('subsidy_scheme_name','PM Surya Ghar'),('subsidy_effective_date','2026-04-01'),('subsidy_updated_at','2026-04-01');
INSERT IGNORE INTO platform_languages (name, code, enabled, is_default) VALUES
 ('English','en',TRUE,TRUE),('Hindi','hi',TRUE,FALSE),('Gujarati','gu',TRUE,FALSE);
INSERT IGNORE INTO platform_translations (lang_code, trans_key, trans_value) VALUES
 ('en','home','Home'),('hi','home','होम'),('gu','home','હોમ'),
 ('en','calculator','Calculator'),('hi','calculator','कैलकुलेटर'),('gu','calculator','કેલ્ક્યુ.'),
 ('en','subsidy','Subsidy'),('hi','subsidy','सब्सिडी'),('gu','subsidy','સબસિડી'),
 ('en','bookVisit','Book Visit'),('hi','bookVisit','बुकिंग'),('gu','bookVisit','બુકિંગ'),
 ('en','emi','EMI/Pay'),('hi','emi','EMI/Pay'),('gu','emi','EMI/Pay'),
 ('en','service','Service'),('hi','service','सर्विस'),('gu','service','સર્વિસ'),
 ('en','support','Support'),('hi','support','सपोर्ट'),('gu','support','સપોર્ટ'),
 ('en','login','Sign in'),('hi','login','साइन इन'),('gu','login','સાઇન ઇન'),
 ('en','bookSiteVisit','Book site visit'),('hi','bookSiteVisit','साइट विज़िट बुक करें'),('gu','bookSiteVisit','સાઇટ મુલાકાત બુક કરો'),
 ('en','logout','Logout'),('hi','logout','लॉगआउट'),('gu','logout','સાઇન આઉટ');

