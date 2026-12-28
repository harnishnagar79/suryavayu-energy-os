-- IoT solar monitoring (ESP32 + INA219 low-voltage DC sensor)
-- Extends the existing iot_devices table and reuses the existing solar_readings
-- table for high-frequency IoT rows. Manual daily rows stay unchanged: IoT rows
-- have device_id + reading_timestamp and leave solar_system_id/reading_date NULL.
SET search_path TO suryavayu, pg_catalog;

ALTER TABLE iot_devices ADD COLUMN IF NOT EXISTS device_name VARCHAR(100) DEFAULT NULL;
ALTER TABLE iot_devices ADD COLUMN IF NOT EXISTS connection_status VARCHAR(20) NOT NULL DEFAULT 'disconnected';
ALTER TABLE solar_readings ALTER COLUMN solar_system_id DROP NOT NULL;
ALTER TABLE solar_readings ALTER COLUMN reading_date DROP NOT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS device_id VARCHAR(50) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS voltage NUMERIC(10,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS current NUMERIC(12,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS power NUMERIC(14,3) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS energy_wh NUMERIC(16,6) DEFAULT NULL;
ALTER TABLE solar_readings ADD COLUMN IF NOT EXISTS reading_timestamp TIMESTAMP NULL DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_sr_device_ts ON solar_readings (device_id, reading_timestamp);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sr_device_ts ON solar_readings (device_id, reading_timestamp);
