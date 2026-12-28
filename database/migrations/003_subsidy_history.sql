-- Local subsidy assistance record, never a government-system integration.
ALTER TABLE subsidy_applications ADD COLUMN state VARCHAR(100) NOT NULL DEFAULT 'Gujarat';
CREATE TABLE IF NOT EXISTS subsidy_events (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 application_id INT NOT NULL,
 actor_id INT NOT NULL,
 event_type VARCHAR(50) NOT NULL,
 details JSON NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_subsidy_event(application_id,id)
) ENGINE=InnoDB;
