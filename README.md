# SHREYA AGRO FOODS LTD. — Integrated FMCG Inventory & Workforce Management System

> *"One integrated platform to manage inventory, distribution, workforce attendance and field sales operations across India."*

A full-stack, client-ready **Enterprise ERP MVP Demonstration Application** built for **Shreya Agro Foods Ltd.** using **React.js (JavaScript + Vite + Tailwind CSS + Recharts + Leaflet/OpenStreetMap)**, **Node.js + Express.js**, and **PostgreSQL**.

---

## Key Modules Implemented

1. **Master & Role-Based Dashboards (8 Roles)**: Real-time KPIs computed from PostgreSQL, Recharts analytics, critical alerts, and audit activity streams.
2. **C&F Management, SS Management & Distributor Management**: Separate operational workspaces connected to a unified inventory engine, GSTIN tracking, credit limits, replenishments, and ledgers.
3. **Central Inventory Engine (FEFO)**: 30 FMCG SKUs, 50+ tracked batches, FEFO (First Expiry First Out) stock reservation & picking, inventory statuses (`AVAILABLE`, `RESERVED`, `QUALITY_HOLD`, `DAMAGED`, `EXPIRED`, `IN_TRANSIT`), transfers, adjustments, physical verification & reconciliation.
4. **Procurement & Sourcing (3 Modes)**: Direct Finished Goods Purchase (`PR → PO → GRN`), Self-Manufacturing (`BOM → Production Order → FG Receipt`), and Third-Party Job Work (`Material Issued → FG Receipt`).
5. **Sales & Distribution (O2C)**: Distributor Catalogue → Sales Order → Credit Validation → FEFO Reservation → Full/Partial Dispatch → Delivery POD → GST Invoice → Payment Tracking & Returns/Credit Notes.
6. **HRMS & Simulated Face + GPS Attendance**: 20 employees across categories, leave management, explicit consent notice, webcam preview (simulated face verification), and browser Geolocation + OpenStreetMap checkpoint confirmation.
7. **Field Sales Force Tracking**: Salesperson visit workflow + Manager Field Force Dashboard with Leaflet/OpenStreetMap checkpoint & sequence mapping and actual checkpoint-to-checkpoint Haversine distance.
8. **Manager/HR Reporting & CSV Export**, **Notification Center**, **Audit Logs**, and **10-Step Guided Client Demo Walkthrough**.

---

## Demo Login Credentials (All 8 Roles)

Default password for every demo account: `Shreya@2026` (or use the **Quick Demo Role Selector** on `/login` and the **Role Switcher** in the top navigation bar).

| Role | Username | Email | Scope |
|---|---|---|---|
| **Super Admin** | `admin` | `admin@shreyaagro.in` | Pan-India Executive Control |
| **Inventory Manager** | `inventory` | `inventory@shreyaagro.in` | Central FEFO Engine & Procurement |
| **C&F Manager** | `cnf_manager` | `cnf@shreyaagro.in` | West India C&F — Bhiwandi |
| **SS Manager** | `ss_manager` | `ss@shreyaagro.in` | Sahyadri Super Stockist — Pune |
| **Distributor** | `distributor` | `distributor@shreyaagro.in` | Deccan Grocers Pvt Ltd — Pune |
| **HR Manager** | `hr_manager` | `hr@shreyaagro.in` | Workforce & Attendance |
| **Sales Manager** | `sales_manager` | `sales.mgr@shreyaagro.in` | Regional Sales & Field Force |
| **Sales Executive** | `sales_exec` | `sales.exec@shreyaagro.in` | Field Visits & Face/GPS Attendance |

---

## Setup & Deployment Instructions

### 1. Environment Variables
Copy `.env.example` to `.env` and configure `DATABASE_URL` and `JWT_SECRET`:

```bash
cp .env.example .env
```

### 2. Install Dependencies & Build Frontend
```bash
npm run install:all
npm run build
```

### 3. Initialize & Seed PostgreSQL Database
```bash
npm run seed
```
*(The backend also auto-initializes the schema and seeds demo records on startup if the database is empty.)*

### 4. Start Server
- **Full-Stack Development (runs both API `:5000` and Vite `:5173` in one terminal)**:
  ```bash
  npm run dev
  ```
- **Production / Replit (serves API + built React app on port `5000`)**:
  ```bash
  npm run build
  npm start
  ```

---

## Architecture & Schema Documentation
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete system architecture, database schema overview, milestones, and external credential notes.

---

## Deploying to Vercel
This repository includes [vercel.json](vercel.json) and [api/index.js](api/index.js) for full-stack Vercel deployment (Vite React SPA + Express Serverless API):
1. Push the latest changes (`package.json`, `package-lock.json`, `vercel.json`, `api/index.js`) to GitHub.
2. In **Vercel Project Settings → Environment Variables**, add:
   - `DATABASE_URL`: Cloud PostgreSQL connection string (e.g. Neon, Supabase, or Vercel Postgres)
   - `JWT_SECRET`: Strong random secret string
   - `DEMO_MODE`: `true`
3. Redeploy on Vercel. On the first `/api/*` request, the backend will auto-create all tables and seed the demo dataset.
