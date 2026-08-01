-- PostgreSQL schema for Parish Inventory Management

CREATE TABLE IF NOT EXISTS users (
  user_id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) CHECK (role IN ('contributor','approver','admin')) NOT NULL,
  created_at TIMESTAMP DEFAULT now(),
  is_active BOOLEAN DEFAULT true
);

-- AUTH ONLY: Default admin auth record for the parish inventory login.
-- The backend login route authenticates against this users table row.
-- Username: SOCCOM
-- Password: SOCCOM123
INSERT INTO users (full_name, username, email, password_hash, role, is_active)
VALUES (
  'SOCCOM',
  'SOCCOM',
  'soccom@parish.org',
  '525bf44111f7aad74be444a7dd9a14391e8a670f161528a737441eabd524e7a5',
  'admin',
  true
)
ON CONFLICT (email) DO UPDATE SET
  username = EXCLUDED.username,
  full_name = EXCLUDED.full_name,
  password_hash = EXCLUDED.password_hash,
  role = EXCLUDED.role,
  is_active = EXCLUDED.is_active;

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);

CREATE TABLE IF NOT EXISTS inventory_items (
  item_id SERIAL PRIMARY KEY,
  item_name VARCHAR(200) NOT NULL,
  category VARCHAR(100),
  description TEXT,
  condition VARCHAR(50),
  location VARCHAR(150),
  custodian_id INT REFERENCES users(user_id),
  date_acquired DATE,
  status VARCHAR(20) CHECK (status IN ('pending','approved','rejected')) DEFAULT 'pending',
  qr_code_value TEXT,
  submitted_by INT REFERENCES users(user_id),
  approved_by INT REFERENCES users(user_id),
  rejected_reason TEXT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_status_created_at ON inventory_items(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_items_category ON inventory_items(category);
CREATE INDEX IF NOT EXISTS idx_inventory_items_submitted_by ON inventory_items(submitted_by);
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_items_qr_code_value ON inventory_items(qr_code_value) WHERE qr_code_value IS NOT NULL;

CREATE TABLE IF NOT EXISTS item_images (
  image_id SERIAL PRIMARY KEY,
  item_id INT REFERENCES inventory_items(item_id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  uploaded_by INT REFERENCES users(user_id),
  uploaded_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_item_images_item_id_uploaded_at ON item_images(item_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS inventory_ledger (
  ledger_id SERIAL PRIMARY KEY,
  item_id INT REFERENCES inventory_items(item_id) ON DELETE CASCADE,
  action_type VARCHAR(30) NOT NULL,
  performed_by INT REFERENCES users(user_id),
  notes TEXT,
  previous_value JSONB,
  new_value JSONB,
  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_ledger_item_created_at ON inventory_ledger(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_ledger_created_at ON inventory_ledger(created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(user_id),
  type VARCHAR(30) CHECK (type IN ('approval','rejection','announcement')) NOT NULL,
  title VARCHAR(150),
  message TEXT,
  is_read BOOLEAN DEFAULT false,
  related_item_id INT REFERENCES inventory_items(item_id),
  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created_at ON notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS announcements (
  announcement_id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  posted_by INT REFERENCES users(user_id),
  is_pinned BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_announcements_pinned_created_at ON announcements(is_pinned, created_at DESC);

CREATE TABLE IF NOT EXISTS rejection_tickets (
  ticket_id SERIAL PRIMARY KEY,
  item_id INT REFERENCES inventory_items(item_id) ON DELETE CASCADE,
  rejected_by INT REFERENCES users(user_id),
  reason TEXT NOT NULL,
  status VARCHAR(20) CHECK (status IN ('open','resubmitted','resolved')) DEFAULT 'open',
  created_at TIMESTAMP DEFAULT now(),
  resolved_at TIMESTAMP,
  deleted_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rejection_tickets_item_status_created_at ON rejection_tickets(item_id, status, created_at DESC);
