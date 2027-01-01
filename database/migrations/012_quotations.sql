-- Quotation feature: link quotes to field visits, line items, totals, creator, timestamps, EMI plan, demo flag.
ALTER TABLE quotations ADD COLUMN field_visit_id INT DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN created_by INT DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN created_by_name VARCHAR(150) DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN subtotal DECIMAL(12,2) DEFAULT 0.00;
ALTER TABLE quotations ADD COLUMN discount_amount DECIMAL(12,2) DEFAULT 0.00;
ALTER TABLE quotations ADD COLUMN gst_amount DECIMAL(12,2) DEFAULT 0.00;
ALTER TABLE quotations ADD COLUMN gst_percent DECIMAL(5,2) DEFAULT 0.00;
ALTER TABLE quotations ADD COLUMN total_amount DECIMAL(12,2) DEFAULT 0.00;
ALTER TABLE quotations ADD COLUMN sent_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN responded_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN emi_months INT DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN emi_monthly DECIMAL(12,2) DEFAULT NULL;
ALTER TABLE quotations ADD COLUMN is_demo TINYINT(1) DEFAULT 0;
CREATE TABLE IF NOT EXISTS quotation_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quotation_id INT NOT NULL,
  sort_order INT DEFAULT 1,
  item_name VARCHAR(200) NOT NULL,
  description VARCHAR(500) DEFAULT NULL,
  quantity DECIMAL(10,2) DEFAULT 1.00,
  unit VARCHAR(30) DEFAULT 'Nos',
  unit_price DECIMAL(12,2) NOT NULL,
  line_total DECIMAL(12,2) NOT NULL,
  is_demo TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE
);
