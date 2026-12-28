-- Fix Pass 1: Staff access requests that need boss approval before first login
CREATE TABLE IF NOT EXISTS staff_access_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  email VARCHAR(150) DEFAULT NULL,
  city VARCHAR(50) DEFAULT NULL,
  password_hash VARCHAR(255) NOT NULL,
  requested_designation VARCHAR(100) DEFAULT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  decided_role VARCHAR(20) DEFAULT NULL,
  designation VARCHAR(100) DEFAULT NULL,
  department VARCHAR(100) DEFAULT NULL,
  assigned_city VARCHAR(50) DEFAULT NULL,
  reviewed_by INT DEFAULT NULL,
  reviewed_at TIMESTAMP NULL DEFAULT NULL,
  review_notes VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_access_phone (phone)
) ENGINE=InnoDB;
