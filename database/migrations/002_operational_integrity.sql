-- Append-only operational events; no destructive cleanup of old records.
CREATE TABLE IF NOT EXISTS operational_events (id BIGINT AUTO_INCREMENT PRIMARY KEY, entity_type VARCHAR(30) NOT NULL, entity_id INT NOT NULL, actor_id INT NOT NULL, event_type VARCHAR(40) NOT NULL, details JSON NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_operational_entity(entity_type,entity_id,id)) ENGINE=InnoDB;
-- Invalid legacy references stop this migration for operator review; none are deleted.
ALTER TABLE employees ADD CONSTRAINT uq_employee_user UNIQUE (user_id);
ALTER TABLE bookings ADD CONSTRAINT fk_booking_employee FOREIGN KEY (assigned_to) REFERENCES employees(id);
ALTER TABLE tasks ADD CONSTRAINT fk_task_employee FOREIGN KEY (emp_id) REFERENCES employees(id);
ALTER TABLE service_requests ADD CONSTRAINT fk_service_employee FOREIGN KEY (assigned_to) REFERENCES employees(id);
