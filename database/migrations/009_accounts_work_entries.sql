-- Customer password signup pending records and employee work entries.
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
