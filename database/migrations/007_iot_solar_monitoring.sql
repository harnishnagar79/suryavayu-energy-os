-- IoT solar monitoring (ESP32 + INA219 low-voltage DC sensor)
-- Extends the existing iot_devices table and reuses the existing solar_readings
-- table for high-frequency IoT rows. Manual daily rows stay unchanged: IoT rows
-- have device_id + reading_timestamp and leave solar_system_id/reading_date NULL.
ALTER TABLE iot_devices ADD COLUMN device_name VARCHAR(100) DEFAULT NULL;
ALTER TABLE iot_devices ADD COLUMN connection_status VARCHAR(20) NOT NULL DEFAULT 'disconnected';
ALTER TABLE solar_readings MODIFY COLUMN solar_system_id INT NULL;
ALTER TABLE solar_readings MODIFY COLUMN reading_date DATE NULL;
ALTER TABLE solar_readings ADD COLUMN device_id VARCHAR(50) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN voltage DECIMAL(10,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN current DECIMAL(12,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN power DECIMAL(14,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN energy_wh DECIMAL(16,6) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN reading_timestamp TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE solar_readings ADD INDEX idx_sr_device_ts (device_id, reading_timestamp);
ALTER TABLE solar_readings ADD UNIQUE KEY uq_sr_device_ts (device_id, reading_timestamp);
