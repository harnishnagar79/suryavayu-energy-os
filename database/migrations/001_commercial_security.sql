-- Additive commercial migration. Applied explicitly by scripts/migrate.js.
ALTER TABLE users ADD COLUMN auth_version INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN city VARCHAR(100) DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN state VARCHAR(100) DEFAULT 'Gujarat';
ALTER TABLE bookings ADD COLUMN pincode VARCHAR(10) DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN property_type VARCHAR(50) DEFAULT 'Residential';
ALTER TABLE bookings ADD COLUMN electricity_bill DECIMAL(10,2) DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN solar_requirement VARCHAR(100) DEFAULT NULL;
ALTER TABLE iot_devices ADD COLUMN device_key_hash CHAR(64) DEFAULT NULL;
CREATE TABLE IF NOT EXISTS sessions (session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY, expires INT UNSIGNED NOT NULL, data MEDIUMTEXT COLLATE utf8mb4_bin NOT NULL) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS request_limits (bucket_key CHAR(64) PRIMARY KEY, hits INT UNSIGNED NOT NULL DEFAULT 1, expires_at BIGINT NOT NULL, INDEX idx_limit_expiry(expires_at)) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS otp_challenges (phone VARCHAR(15) NOT NULL, purpose VARCHAR(20) NOT NULL, code_hash CHAR(64) NOT NULL, expires_at BIGINT NOT NULL, attempts INT NOT NULL DEFAULT 0, PRIMARY KEY(phone,purpose)) ENGINE=InnoDB;
-- Single-row mutex makes the existing one-appointment-per-slot rule atomic without deleting or altering old bookings.
CREATE TABLE IF NOT EXISTS booking_mutex (id INT PRIMARY KEY) ENGINE=InnoDB;
INSERT IGNORE INTO booking_mutex(id) VALUES (1);
CREATE TABLE IF NOT EXISTS private_documents (id CHAR(36) PRIMARY KEY, application_id INT NOT NULL, doc_type VARCHAR(15) NOT NULL, owner_id INT NOT NULL, storage_name VARCHAR(80) NOT NULL, original_name VARCHAR(150) NOT NULL, mime_type VARCHAR(60) NOT NULL, byte_size INT NOT NULL, sha256 CHAR(64) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_document_application(application_id)) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS installation_company (id INT PRIMARY KEY, company_name VARCHAR(150) NOT NULL, contact_email VARCHAR(150), support_email VARCHAR(150), installation_id CHAR(36) NOT NULL UNIQUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS software_licenses (id CHAR(36) PRIMARY KEY, company_id INT NOT NULL, plan_name VARCHAR(100) NOT NULL, license_status ENUM('active','expired','suspended','trial') DEFAULT 'trial', activated_on DATE, expires_on DATE, support_tier VARCHAR(100), software_version VARCHAR(30) NOT NULL, renewal_due_on DATE, agreement_reference VARCHAR(150), updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS maintenance_agreements (id INT AUTO_INCREMENT PRIMARY KEY, company_id INT NOT NULL, agreement_reference VARCHAR(150), starts_on DATE, ends_on DATE, support_hours VARCHAR(100), response_target VARCHAR(100), notes TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
