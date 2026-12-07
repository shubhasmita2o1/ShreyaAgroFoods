# Shreya Agro Foods Ltd. — Integrated FMCG Inventory & Workforce Management System

## 1. Proposed System Architecture

### Overview
A modular, three-tier enterprise ERP demonstration application built in **JavaScript** across the entire stack:

- **Presentation Layer (`frontend/`)**: React.js (Vite), Tailwind CSS, React Router v6, Lucide React icons, Recharts (analytics), and Leaflet + OpenStreetMap (geo-tagged attendance & field force checkpoint maps). Browser MediaDevices API (`getUserMedia`) and Browser Geolocation API (`navigator.geolocation`) are integrated with explicit consent prompts.
- **Application & API Layer (`backend/`)**: Node.js + Express.js REST APIs with JWT authentication, Role-Based Access Control (RBAC) middleware across 8 enterprise roles, centralized FEFO inventory engine, order-to-cash workflow service, and automatic audit logging.
- **Data Persistence Layer (`PostgreSQL`)**: Relational PostgreSQL schema connected via `pg` connection pool using `process.env.DATABASE_URL` (Replit PostgreSQL & standard PostgreSQL compatible).

### Logical Module Architecture

```
+-------------------------------------------------------------------------+
|                    React + Vite + Tailwind Enterprise UI                 |
|  [Auth & 8-Role Switcher] [Demo Guided Tour] [Global Search & Alerts]    |
|  [Master & Role Dashboards] [C&F | SS | Distributor] [Central Inventory] |
|  [Procurement / Mfg / JobWork] [Sales O2C] [HRMS & Face+GPS] [Field Map] |
+------------------------------------+------------------------------------+
                                     | REST / JSON + JWT + RBAC
+------------------------------------v------------------------------------+
|                      Express.js API & Domain Services                    |
|  - Auth & RBAC Middleware (8 Roles)   - Audit Trail Middleware           |
|  - Central Inventory Engine (FEFO, Batches, Ledger, Transfers, GRN)      |
|  - Sales & O2C Engine (Credit Check, Reserve, FEFO Pick, Dispatch, POD)  |
|  - Procurement Engine (Self-Mfg BOM, Job Work, Direct PO -> GRN)         |
|  - HRMS & Field Force Engine (Attendance, Checkpoint Haversine Metrics)  |
+------------------------------------+------------------------------------+
                                     | pg Pool (DATABASE_URL)
+------------------------------------v------------------------------------+
|                         PostgreSQL Database                              |
|  Core Masters | Inventory & Batches | Procurement | Sales O2C | HRMS     |
|  Field Visits | Notifications | Audit Logs                               |
+-------------------------------------------------------------------------+
```

---

## 2. Database Schema Summary

Defined in `backend/src/db/schema.sql`:

1. **Access & Governance**
   - `users`: Login accounts mapped to the 8 roles (`SUPER_ADMIN`, `INVENTORY_MANAGER`, `CNF_MANAGER`, `SS_MANAGER`, `DISTRIBUTOR`, `HR_MANAGER`, `SALES_MANAGER`, `SALES_EXECUTIVE`) and optional linked location/employee/distributor IDs.
   - `notifications`: Operational alerts (low stock, near expiry, pending approvals, missed punch-outs, dispatch delays).
   - `audit_logs`: Immutable trail capturing `user_id`, `user_name`, `role`, `action`, `module`, `entity_type`, `entity_id`, `previous_value` (JSONB), `updated_value` (JSONB), and `created_at`.

2. **Organization & Distribution Network**
   - `locations`: Unified master for `CNF` (5 C&F depots) and `SS` (10 Super Stockists), including code, GSTIN, state, city, PIN, capacity, parent C&F mapping for SS, and coordinates.
   - `distributors`: 30 distributors mapped to `assigned_ss_id` / `assigned_cnf_id`, GSTIN, territory, credit limit, outstanding balance, payment terms.

3. **Central Inventory Engine**
   - `products`: 30 FMCG SKUs with category, brand, pack size, UOM, carton config, distributor/wholesale/retail prices, minimum stock, batch/expiry flags.
   - `inventory_batches`: 50+ tracked batches across locations with `batch_number`, `mfg_date`, `expiry_date`, `quantity`, `reserved_qty`, `status` (`AVAILABLE`, `RESERVED`, `QUALITY_HOLD`, `DAMAGED`, `EXPIRED`, `IN_TRANSIT`), and `source_type`.
   - `inventory_ledger`: Full movement journal (`GRN`, `STOCK_INWARD`, `STOCK_OUTWARD`, `TRANSFER_OUT`, `TRANSFER_IN`, `RESERVATION`, `DISPATCH`, `ADJUSTMENT`, `VERIFICATION`, `RETURN`, `RECONCILIATION`).
   - `stock_transfers` & `stock_transfer_items`: Inter-warehouse transfers (C&F ↔ SS, Factory → C&F) with `IN_TRANSIT` tracking.
   - `replenishment_requests`: SS replenishment requests to parent C&F.
   - `stock_verifications`: Physical verification and reconciliation records.

4. **Procurement & Sourcing**
   - `suppliers`: 10 suppliers across `RAW_MATERIAL`, `JOB_WORK`, and `FINISHED_GOODS`.
   - `purchase_requests` & `purchase_orders` & `purchase_order_items`: Direct FG purchase workflow + supplier quotes/comparison.
   - `grns` & `grn_items`: Goods Receipt Notes with quality inspection status creating batches in the central inventory engine.
   - `bom_headers` & `production_orders`: Self-manufacturing BOMs, raw material consumption, wastage, and finished goods output.
   - `job_work_orders`: Third-party job work vendor capacity, material issued, status, and finished goods receipt.

5. **Sales & Distribution (Order-to-Cash)**
   - `sales_orders` & `sales_order_items`: Distributor orders with credit validation, discounts, tax, and FEFO picking allocations.
   - `dispatches` & `dispatch_items`: Full/partial dispatches with vehicle/LR details and Proof of Delivery (POD).
   - `invoices` & `payments`: GST invoicing and payment collection tracking.
   - `sales_returns`: Returns, claims, and credit notes.

6. **HRMS & Field Sales Force**
   - `employees`: 20 employees (10 Sales Executives + Sales Managers, Marketing, HR, Admin) with reporting manager, territory, joining date.
   - `attendance_records`: Daily attendance with `punch_in_at`, `punch_out_at`, `latitude`, `longitude`, `location_accuracy`, `verification_status` (clearly labelled simulated face verification), `attendance_status`, late/early flags, and working hours.
   - `leave_requests`: Leave applications and HR/Manager approval workflow.
   - `field_visits`: 30+ customer/shop visits with GPS checkpoints, shop details, visit purpose, sales pitch outcome, notes, order value generated, and visit sequence.

---

## 3. Development Milestones

- **Milestone 1: Architecture, PostgreSQL Schema & Seed Engine**
  - Relational schema (`schema.sql`), pool config (`db.js`), idempotent seed & reset script (`seed.js`) with Indian FMCG dataset.
- **Milestone 2: Backend Core, Auth/RBAC, Central Inventory Engine & Procurement APIs**
  - JWT + 8-role RBAC middleware, audit logger, FEFO allocator, C&F/SS/Distributor APIs, GRN/PO/Transfer/BOM/JobWork endpoints.
- **Milestone 3: Sales O2C, HRMS, Simulated Face+GPS Attendance, Field Force & Reporting APIs**
  - Complete Order-to-Delivery workflow, attendance punch-in/out, leave workflow, field visit checkpoints + Haversine distance, notifications, CSV reports, and Demo Reset endpoint.
- **Milestone 4: Enterprise Design System, Shell, Auth & Role-Based Dashboards**
  - Corporate navy/slate ERP shell, collapsible sidebar, breadcrumbs, global search, notification bell, demo role switcher, and dynamic Master & Role Dashboards.
- **Milestone 5: Inventory, C&F, SS, Distributor, Procurement & Sales Modules**
  - Interactive operational workspaces for C&F, SS, Distributors, Central Inventory (FEFO, Batches, Transfers, Adjustments), 3-mode Procurement, and full Order-to-Delivery workflow.
- **Milestone 6: HRMS, Simulated Face+GPS Attendance, Field Sales Force Map & Demo Walkthrough**
  - Camera preview + explicit consent + simulated face verification + Browser Geolocation + Leaflet/OSM checkpoint map, HR/Manager CSV reports, Audit Logs, and 10-step Guided Demo Walkthrough.
- **Milestone 7: End-to-End Integration Testing & Verification**
  - Verify database seeding, API workflows (O2C, FEFO deduction, transfers, attendance, visits, demo reset), frontend build, and live browser verification.

---

## 4. External Credentials & Integrations

| Integration | Status in MVP | External Credentials Required? | Notes |
|---|---|---|---|
| **PostgreSQL Database** | Required (`DATABASE_URL`) | Local/Replit `DATABASE_URL` env var | Standard PostgreSQL connection string (`PGHOST`/`PGUSER`/`PGPASSWORD`/`PGDATABASE` or `DATABASE_URL`). |
| **OpenStreetMap + Leaflet** | Active (Public OSM Tiles) | No API key required | Uses standard OpenStreetMap tile layer and Leaflet JS. |
| **Browser Camera & Geolocation** | Active (Browser Native) | No external credentials | Requires explicit user permission in browser (`https://` or `localhost`). |
| **Face Biometric Verification** | **Simulated (MVP Demo)** | Optional in production (e.g., AWS Rekognition / Azure Face / Face++ API) | Clearly labelled as simulated verification; no biometric claim is made. |
| **SMS / WhatsApp / Email Alerts** | Simulated in-app Notification Center | Optional in production (Twilio / Gupshup / SMTP) | Notifications persist in PostgreSQL `notifications` table. |
| **Payment Gateway / GST E-Invoice** | Simulated in-app O2C | Optional in production (Razorpay / NIC E-Invoice IRP) | Invoices & payments are tracked in ERP ledger without real money movement. |
