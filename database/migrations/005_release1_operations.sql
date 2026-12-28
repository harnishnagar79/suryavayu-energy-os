-- Release 1: Customer Operations, Guest Booking Reference, Dynamic Service Tickets, Customer Support
ALTER TABLE bookings ADD COLUMN booking_reference VARCHAR(50) DEFAULT NULL;

ALTER TABLE service_requests ADD COLUMN ticket_number VARCHAR(50) DEFAULT NULL;
ALTER TABLE service_requests ADD COLUMN category VARCHAR(100) DEFAULT NULL;
ALTER TABLE service_requests ADD COLUMN priority ENUM('low', 'medium', 'high', 'emergency') DEFAULT 'medium';
ALTER TABLE service_requests ADD COLUMN technician_diagnosis TEXT DEFAULT NULL;
ALTER TABLE service_requests ADD COLUMN parts_used TEXT DEFAULT NULL;
ALTER TABLE service_requests ADD COLUMN technician_notes TEXT DEFAULT NULL;
ALTER TABLE service_requests ADD COLUMN resolved_at TIMESTAMP NULL DEFAULT NULL;

CREATE TABLE IF NOT EXISTS support_tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_ref VARCHAR(50) NOT NULL UNIQUE,
  user_id INT DEFAULT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  email VARCHAR(150) DEFAULT NULL,
  category ENUM('booking', 'installation', 'subsidy', 'billing', 'technical', 'general') DEFAULT 'general',
  priority ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium',
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('open', 'in_progress', 'resolved', 'closed') DEFAULT 'open',
  assigned_to INT DEFAULT NULL,
  assigned_name VARCHAR(100) DEFAULT NULL,
  resolution_notes TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_support_phone (phone),
  INDEX idx_support_ref (ticket_ref)
) ENGINE=InnoDB;
