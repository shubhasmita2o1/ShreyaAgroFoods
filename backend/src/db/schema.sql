-- Shreya Agro Foods Ltd. - Integrated FMCG Inventory & Workforce Management System
-- PostgreSQL Relational Schema

-- ==========================================
-- 1. ORGANIZATION & NETWORK LOCATIONS
-- ==========================================

CREATE TABLE IF NOT EXISTS locations (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  type VARCHAR(16) NOT NULL CHECK (type IN ('CNF', 'SS', 'PLANT')),
  business_name VARCHAR(180) NOT NULL,
  gstin VARCHAR(20),
  contact_person VARCHAR(100) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(120),
  address TEXT NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  pin_code VARCHAR(10) NOT NULL,
  territory VARCHAR(120),
  warehouse_area_sqft INTEGER DEFAULT 10000,
  capacity_cartons INTEGER DEFAULT 25000,
  parent_cnf_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  outstanding_balance NUMERIC(14, 2) DEFAULT 0,
  credit_limit NUMERIC(14, 2) DEFAULT 0,
  latitude NUMERIC(10, 6),
  longitude NUMERIC(10, 6),
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS distributors (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  business_name VARCHAR(180) NOT NULL,
  gstin VARCHAR(20) NOT NULL,
  contact_person VARCHAR(100) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(120),
  address TEXT NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  pin_code VARCHAR(10) NOT NULL,
  territory VARCHAR(120) NOT NULL,
  assigned_ss_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  assigned_cnf_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  price_tier VARCHAR(32) NOT NULL DEFAULT 'STANDARD' CHECK (price_tier IN ('STANDARD', 'GOLD', 'WHOLESALE')),
  credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 500000,
  outstanding_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_terms VARCHAR(64) NOT NULL DEFAULT '30 Days Credit',
  latitude NUMERIC(10, 6),
  longitude NUMERIC(10, 6),
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'HOLD', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 2. HRMS & EMPLOYEES
-- ==========================================

CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  employee_code VARCHAR(32) UNIQUE NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  photo_url TEXT,
  department VARCHAR(64) NOT NULL,
  category VARCHAR(48) NOT NULL CHECK (category IN (
    'Sales Executive', 'Sales Manager', 'Marketing Executive',
    'Marketing Manager', 'HR', 'Administration', 'Operations'
  )),
  designation VARCHAR(80) NOT NULL,
  reporting_manager_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  assigned_territory VARCHAR(120),
  state VARCHAR(80),
  city VARCHAR(80),
  joining_date DATE NOT NULL,
  employment_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 3. USERS & RBAC
-- ==========================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN (
    'SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER', 'SS_MANAGER',
    'DISTRIBUTOR', 'HR_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE'
  )),
  location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  distributor_id INTEGER REFERENCES distributors(id) ON DELETE SET NULL,
  employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 4. CENTRAL INVENTORY ENGINE
-- ==========================================

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  brand VARCHAR(80) NOT NULL,
  pack_size VARCHAR(40) NOT NULL,
  uom VARCHAR(24) NOT NULL,
  carton_config VARCHAR(64) NOT NULL,
  units_per_carton INTEGER NOT NULL DEFAULT 12,
  distributor_price NUMERIC(12, 2) NOT NULL,
  wholesale_price NUMERIC(12, 2) NOT NULL,
  retail_price NUMERIC(12, 2) NOT NULL,
  gst_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  minimum_stock INTEGER NOT NULL DEFAULT 100,
  batch_tracking BOOLEAN NOT NULL DEFAULT TRUE,
  expiry_tracking BOOLEAN NOT NULL DEFAULT TRUE,
  shelf_life_days INTEGER NOT NULL DEFAULT 180,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_batches (
  id SERIAL PRIMARY KEY,
  batch_number VARCHAR(64) NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  mfg_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  source_type VARCHAR(40) NOT NULL CHECK (source_type IN (
    'SELF_MANUFACTURING', 'JOB_WORK', 'DIRECT_PURCHASE', 'TRANSFER', 'OPENING_STOCK', 'RETURN'
  )),
  source_reference VARCHAR(100),
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN (
    'AVAILABLE', 'RESERVED', 'QUALITY_HOLD', 'DAMAGED', 'EXPIRED', 'IN_TRANSIT'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (batch_number, product_id, location_id, status)
);

CREATE TABLE IF NOT EXISTS inventory_ledger (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
  batch_number VARCHAR(64),
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  movement_type VARCHAR(32) NOT NULL CHECK (movement_type IN (
    'GRN', 'STOCK_INWARD', 'STOCK_OUTWARD', 'TRANSFER_OUT', 'TRANSFER_IN',
    'RESERVATION', 'RELEASE_RESERVATION', 'DISPATCH', 'ADJUSTMENT',
    'VERIFICATION', 'RETURN', 'RECONCILIATION'
  )),
  quantity_change INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_type VARCHAR(48),
  reference_code VARCHAR(64),
  remarks TEXT,
  performed_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id SERIAL PRIMARY KEY,
  transfer_number VARCHAR(40) UNIQUE NOT NULL,
  from_location_id INTEGER NOT NULL REFERENCES locations(id),
  to_location_id INTEGER NOT NULL REFERENCES locations(id),
  status VARCHAR(24) NOT NULL DEFAULT 'IN_TRANSIT' CHECK (status IN ('DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED')),
  dispatch_date TIMESTAMPTZ DEFAULT NOW(),
  received_date TIMESTAMPTZ,
  vehicle_no VARCHAR(32),
  driver_name VARCHAR(80),
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id SERIAL PRIMARY KEY,
  transfer_id INTEGER NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_id INTEGER REFERENCES inventory_batches(id),
  batch_number VARCHAR(64),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  received_qty INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS replenishment_requests (
  id SERIAL PRIMARY KEY,
  request_number VARCHAR(40) UNIQUE NOT NULL,
  ss_location_id INTEGER NOT NULL REFERENCES locations(id),
  cnf_location_id INTEGER NOT NULL REFERENCES locations(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  requested_qty INTEGER NOT NULL CHECK (requested_qty > 0),
  approved_qty INTEGER,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'FULFILLED', 'REJECTED')),
  notes TEXT,
  requested_by VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_verifications (
  id SERIAL PRIMARY KEY,
  verification_number VARCHAR(40) UNIQUE NOT NULL,
  location_id INTEGER NOT NULL REFERENCES locations(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_id INTEGER REFERENCES inventory_batches(id),
  system_qty INTEGER NOT NULL,
  physical_qty INTEGER NOT NULL,
  variance_qty INTEGER NOT NULL,
  reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  remarks TEXT,
  verified_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 5. PROCUREMENT & SOURCING
-- ==========================================

CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  supplier_type VARCHAR(32) NOT NULL CHECK (supplier_type IN ('RAW_MATERIAL', 'JOB_WORK', 'FINISHED_GOODS')),
  gstin VARCHAR(20),
  contact_person VARCHAR(100) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(120),
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  monthly_capacity_units INTEGER DEFAULT 50000,
  rating NUMERIC(3, 2) DEFAULT 4.5,
  on_time_rate NUMERIC(5, 2) DEFAULT 94.0,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_requests (
  id SERIAL PRIMARY KEY,
  pr_number VARCHAR(40) UNIQUE NOT NULL,
  location_id INTEGER NOT NULL REFERENCES locations(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  requested_qty INTEGER NOT NULL CHECK (requested_qty > 0),
  required_by DATE,
  priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'URGENT')),
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'CONVERTED_TO_PO', 'REJECTED')),
  requested_by VARCHAR(100),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY,
  po_number VARCHAR(40) UNIQUE NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  destination_location_id INTEGER NOT NULL REFERENCES locations(id),
  sourcing_method VARCHAR(32) NOT NULL DEFAULT 'DIRECT_PURCHASE' CHECK (sourcing_method IN ('DIRECT_PURCHASE', 'RAW_MATERIAL')),
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN (
    'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'
  )),
  remarks TEXT,
  created_by VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id SERIAL PRIMARY KEY,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
  received_qty INTEGER NOT NULL DEFAULT 0,
  unit_price NUMERIC(12, 2) NOT NULL,
  line_total NUMERIC(14, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS grns (
  id SERIAL PRIMARY KEY,
  grn_number VARCHAR(40) UNIQUE NOT NULL,
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('DIRECT_PURCHASE', 'SELF_MANUFACTURING', 'JOB_WORK')),
  reference_id INTEGER,
  reference_number VARCHAR(40),
  supplier_id INTEGER REFERENCES suppliers(id),
  location_id INTEGER NOT NULL REFERENCES locations(id),
  qc_status VARCHAR(24) NOT NULL DEFAULT 'PASSED' CHECK (qc_status IN ('PENDING', 'PASSED', 'PARTIAL_HOLD', 'FAILED')),
  received_by VARCHAR(100) NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks TEXT
);

CREATE TABLE IF NOT EXISTS grn_items (
  id SERIAL PRIMARY KEY,
  grn_id INTEGER NOT NULL REFERENCES grns(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_number VARCHAR(64) NOT NULL,
  mfg_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  received_qty INTEGER NOT NULL CHECK (received_qty > 0),
  accepted_qty INTEGER NOT NULL CHECK (accepted_qty >= 0),
  rejected_qty INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bom_headers (
  id SERIAL PRIMARY KEY,
  bom_code VARCHAR(32) UNIQUE NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id),
  raw_materials JSONB NOT NULL,
  standard_batch_qty INTEGER NOT NULL DEFAULT 500,
  expected_wastage_pct NUMERIC(5, 2) DEFAULT 2.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS production_orders (
  id SERIAL PRIMARY KEY,
  prod_order_number VARCHAR(40) UNIQUE NOT NULL,
  bom_id INTEGER REFERENCES bom_headers(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  plant_location_id INTEGER NOT NULL REFERENCES locations(id),
  planned_qty INTEGER NOT NULL CHECK (planned_qty > 0),
  produced_qty INTEGER NOT NULL DEFAULT 0,
  wastage_qty INTEGER NOT NULL DEFAULT 0,
  raw_material_consumed JSONB,
  status VARCHAR(24) NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'RECEIVED_TO_INVENTORY')),
  batch_number VARCHAR(64),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  completion_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_work_orders (
  id SERIAL PRIMARY KEY,
  jw_number VARCHAR(40) UNIQUE NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  destination_location_id INTEGER NOT NULL REFERENCES locations(id),
  material_issued TEXT NOT NULL,
  material_qty_kg NUMERIC(12, 2) NOT NULL,
  ordered_units INTEGER NOT NULL CHECK (ordered_units > 0),
  received_units INTEGER NOT NULL DEFAULT 0,
  job_charge_per_unit NUMERIC(10, 2) NOT NULL DEFAULT 8.50,
  status VARCHAR(24) NOT NULL DEFAULT 'MATERIAL_ISSUED' CHECK (status IN (
    'MATERIAL_ISSUED', 'IN_PRODUCTION', 'COMPLETED', 'RECEIVED_TO_INVENTORY'
  )),
  batch_number VARCHAR(64),
  expected_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 6. SALES & DISTRIBUTION (O2C)
-- ==========================================

CREATE TABLE IF NOT EXISTS sales_orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(40) UNIQUE NOT NULL,
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  fulfilling_location_id INTEGER NOT NULL REFERENCES locations(id),
  sales_executive_id INTEGER REFERENCES employees(id),
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_check_status VARCHAR(24) NOT NULL DEFAULT 'PASSED' CHECK (credit_check_status IN ('PASSED', 'WARNING_LIMIT', 'HOLD')),
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN (
    'PENDING_APPROVAL', 'APPROVED', 'RESERVED', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'
  )),
  payment_status VARCHAR(24) NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id SERIAL PRIMARY KEY,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0,
  dispatched_qty INTEGER NOT NULL DEFAULT 0,
  unit_price NUMERIC(12, 2) NOT NULL,
  discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14, 2) NOT NULL,
  fefo_allocations JSONB DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS dispatches (
  id SERIAL PRIMARY KEY,
  dispatch_number VARCHAR(40) UNIQUE NOT NULL,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id),
  from_location_id INTEGER NOT NULL REFERENCES locations(id),
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  transporter_name VARCHAR(120),
  vehicle_number VARCHAR(32),
  lr_number VARCHAR(48),
  dispatch_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_delivery_date DATE,
  delivered_at TIMESTAMPTZ,
  pod_signed_by VARCHAR(100),
  pod_remarks TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'DISPATCHED' CHECK (status IN ('DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'DELAYED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dispatch_items (
  id SERIAL PRIMARY KEY,
  dispatch_id INTEGER NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
  sales_order_item_id INTEGER REFERENCES sales_order_items(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_id INTEGER REFERENCES inventory_batches(id),
  batch_number VARCHAR(64),
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number VARCHAR(40) UNIQUE NOT NULL,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id),
  dispatch_id INTEGER REFERENCES dispatches(id),
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  total_amount NUMERIC(14, 2) NOT NULL,
  paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIAL', 'PAID', 'OVERDUE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  payment_number VARCHAR(40) UNIQUE NOT NULL,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_mode VARCHAR(32) NOT NULL CHECK (payment_mode IN ('NEFT', 'RTGS', 'UPI', 'CHEQUE', 'DEMO_SETTLEMENT')),
  reference_utr VARCHAR(64),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_returns (
  id SERIAL PRIMARY KEY,
  return_number VARCHAR(40) UNIQUE NOT NULL,
  sales_order_id INTEGER REFERENCES sales_orders(id),
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  location_id INTEGER NOT NULL REFERENCES locations(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  batch_number VARCHAR(64),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason VARCHAR(120) NOT NULL,
  credit_note_number VARCHAR(40),
  credit_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'RESTOCKED', 'DAMAGED_WRITEOFF')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- 7. HRMS ATTENDANCE, LEAVES & FIELD VISITS
-- ==========================================

CREATE TABLE IF NOT EXISTS attendance_records (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  punch_in_at TIMESTAMPTZ,
  punch_out_at TIMESTAMPTZ,
  latitude NUMERIC(10, 6),
  longitude NUMERIC(10, 6),
  location_accuracy NUMERIC(8, 2),
  punch_out_lat NUMERIC(10, 6),
  punch_out_lng NUMERIC(10, 6),
  verification_status VARCHAR(40) NOT NULL DEFAULT 'SIMULATED_FACE_VERIFIED',
  face_snapshot_captured BOOLEAN NOT NULL DEFAULT FALSE,
  consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  attendance_status VARCHAR(24) NOT NULL DEFAULT 'PRESENT' CHECK (attendance_status IN (
    'PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'MISSED_PUNCH_OUT'
  )),
  late_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  early_departure BOOLEAN NOT NULL DEFAULT FALSE,
  working_hours NUMERIC(5, 2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id SERIAL PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  leave_type VARCHAR(32) NOT NULL CHECK (leave_type IN ('CASUAL', 'SICK', 'EARNED', 'FIELD_COMP_OFF')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_count INTEGER NOT NULL CHECK (days_count > 0),
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS field_visits (
  id SERIAL PRIMARY KEY,
  visit_code VARCHAR(40) UNIQUE NOT NULL,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  visit_sequence INTEGER NOT NULL DEFAULT 1,
  customer_name VARCHAR(150) NOT NULL,
  shop_address TEXT NOT NULL,
  city VARCHAR(80),
  state VARCHAR(80),
  territory VARCHAR(120),
  purpose VARCHAR(80) NOT NULL,
  sales_pitch TEXT,
  visit_notes TEXT,
  outcome VARCHAR(48) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (outcome IN (
    'IN_PROGRESS', 'ORDER_GENERATED', 'FOLLOW_UP_REQUIRED', 'NO_REQUIREMENT', 'DEMO_COMPLETED'
  )),
  order_value NUMERIC(12, 2) DEFAULT 0,
  latitude NUMERIC(10, 6),
  longitude NUMERIC(10, 6),
  location_accuracy NUMERIC(8, 2),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED'))
);

-- ==========================================
-- 8. NOTIFICATIONS & AUDIT LOGS
-- ==========================================

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  category VARCHAR(40) NOT NULL CHECK (category IN (
    'LOW_STOCK', 'NEAR_EXPIRY', 'EXPIRED_STOCK', 'PENDING_PO',
    'PENDING_SO', 'DISPATCH_DELAY', 'ATTENDANCE_EXCEPTION',
    'MISSED_PUNCH_OUT', 'PENDING_VISIT', 'ACTIVITY_ALERT'
  )),
  severity VARCHAR(16) NOT NULL DEFAULT 'WARNING' CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  target_role VARCHAR(32) DEFAULT 'ALL',
  link_path VARCHAR(120),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name VARCHAR(120) NOT NULL,
  user_role VARCHAR(32) NOT NULL,
  action VARCHAR(64) NOT NULL,
  module VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64),
  entity_id VARCHAR(64),
  previous_value JSONB,
  updated_value JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_product_loc ON inventory_batches(product_id, location_id, status, expiry_date);
CREATE INDEX IF NOT EXISTS idx_ledger_created ON inventory_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status, order_date);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(attendance_date, employee_id);
CREATE INDEX IF NOT EXISTS idx_field_visits_date ON field_visits(visit_date, employee_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
