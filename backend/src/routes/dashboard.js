import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/summary', async (req, res, next) => {
  try {
    const [
      invAgg,
      lowStockRes,
      nearExpiryRes,
      expiredRes,
      locCounts,
      distCount,
      salesAgg,
      todayDispatches,
      empAttendance,
      fieldActive,
      todayVisits,
      territoryCoverage,
      invMovementChart,
      monthlySalesChart,
      distributionPerfChart,
      attendanceChart,
      stateSalesChart,
      recentActivities,
      criticalAlerts,
    ] = await Promise.all([
      query(`
        SELECT
          COALESCE(SUM(CASE WHEN b.status IN ('AVAILABLE','RESERVED','IN_TRANSIT') THEN b.quantity * p.distributor_price ELSE 0 END), 0)::numeric(14,2) AS total_inventory_value,
          COUNT(DISTINCT p.id)::int AS total_skus,
          COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN (b.quantity - b.reserved_qty) ELSE 0 END), 0)::int AS available_stock,
          COALESCE(SUM(b.reserved_qty), 0)::int AS reserved_stock,
          COALESCE(SUM(CASE WHEN b.status = 'IN_TRANSIT' THEN b.quantity ELSE 0 END), 0)::int AS in_transit_stock
        FROM products p
        LEFT JOIN inventory_batches b ON b.product_id = p.id
      `),
      query(`
        SELECT COUNT(*)::int AS cnt FROM (
          SELECT p.id, p.minimum_stock,
                 COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0) AS avail
          FROM products p
          LEFT JOIN inventory_batches b ON b.product_id = p.id
          GROUP BY p.id
          HAVING COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0) < p.minimum_stock * 1.5
        ) t
      `),
      query(`
        SELECT COUNT(DISTINCT id)::int AS cnt
        FROM inventory_batches
        WHERE status = 'AVAILABLE' AND quantity > 0
          AND expiry_date >= CURRENT_DATE AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'
      `),
      query(`
        SELECT COUNT(DISTINCT id)::int AS cnt
        FROM inventory_batches
        WHERE (status = 'EXPIRED' OR expiry_date < CURRENT_DATE) AND quantity > 0
      `),
      query(`
        SELECT
          COUNT(*) FILTER (WHERE type = 'CNF')::int AS total_cnf,
          COUNT(*) FILTER (WHERE type = 'SS')::int AS total_ss
        FROM locations WHERE status = 'ACTIVE'
      `),
      query(`SELECT COUNT(*)::int AS active_distributors FROM distributors WHERE status = 'ACTIVE'`),
      query(`
        SELECT
          COUNT(*) FILTER (WHERE status IN ('PENDING_APPROVAL','APPROVED','RESERVED'))::int AS pending_orders,
          COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('month', order_date) = DATE_TRUNC('month', CURRENT_DATE) AND status != 'CANCELLED'), 0)::numeric(14,2) AS monthly_sales,
          COALESCE(SUM(total_amount) FILTER (WHERE status != 'CANCELLED'), 0)::numeric(14,2) AS total_sales_pipeline
        FROM sales_orders
      `),
      query(`SELECT COUNT(*)::int AS cnt FROM dispatches WHERE dispatch_date::date = CURRENT_DATE`),
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM employees WHERE employment_status = 'ACTIVE') AS total_employees,
          COUNT(*) FILTER (WHERE attendance_date = CURRENT_DATE AND attendance_status IN ('PRESENT','LATE','MISSED_PUNCH_OUT'))::int AS present_today,
          COUNT(*) FILTER (WHERE attendance_date = CURRENT_DATE AND late_arrival = TRUE)::int AS late_today
        FROM attendance_records
      `),
      query(`
        SELECT COUNT(DISTINCT a.employee_id)::int AS on_duty
        FROM attendance_records a
        JOIN employees e ON e.id = a.employee_id
        WHERE a.attendance_date = CURRENT_DATE
          AND a.punch_in_at IS NOT NULL
          AND a.punch_out_at IS NULL
          AND e.category IN ('Sales Executive', 'Sales Manager')
      `),
      query(`
        SELECT
          COUNT(*)::int AS total_visits_today,
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_visits_today
        FROM field_visits WHERE visit_date = CURRENT_DATE
      `),
      query(`
        SELECT
          COUNT(DISTINCT v.territory)::int AS active_territories,
          (SELECT COUNT(DISTINCT assigned_territory)::int FROM employees WHERE category = 'Sales Executive') AS total_sales_territories
        FROM field_visits v
        WHERE v.visit_date >= CURRENT_DATE - INTERVAL '7 days'
      `),
      // Inventory movement chart (last 10 days)
      query(`
        SELECT TO_CHAR(created_at::date, 'DD/MM') AS day,
               created_at::date AS raw_date,
               COALESCE(SUM(CASE WHEN quantity_change > 0 THEN quantity_change ELSE 0 END), 0)::int AS inward,
               COALESCE(SUM(CASE WHEN quantity_change < 0 THEN ABS(quantity_change) ELSE 0 END), 0)::int AS outward
        FROM inventory_ledger
        GROUP BY created_at::date
        ORDER BY raw_date ASC
        LIMIT 12
      `),
      // Monthly / weekly sales trend
      query(`
        SELECT TO_CHAR(order_date, 'DD Mon') AS label,
               order_date,
               COALESCE(SUM(total_amount), 0)::numeric(14,2) AS revenue,
               COUNT(*)::int AS orders
        FROM sales_orders
        WHERE status != 'CANCELLED'
        GROUP BY order_date
        ORDER BY order_date ASC
        LIMIT 15
      `),
      // Distribution performance by channel/tier
      query(`
        SELECT l.name AS location_name, l.type,
               COALESCE(SUM(so.total_amount), 0)::numeric(14,2) AS sales_value,
               COUNT(so.id)::int AS order_count
        FROM locations l
        LEFT JOIN sales_orders so ON so.fulfilling_location_id = l.id AND so.status != 'CANCELLED'
        WHERE l.type IN ('SS', 'CNF')
        GROUP BY l.id
        ORDER BY sales_value DESC
        LIMIT 8
      `),
      // Attendance chart (last 10 days)
      query(`
        SELECT TO_CHAR(attendance_date, 'DD/MM') AS day,
               attendance_date,
               COUNT(*) FILTER (WHERE attendance_status = 'PRESENT')::int AS present,
               COUNT(*) FILTER (WHERE attendance_status = 'LATE')::int AS late,
               COUNT(*) FILTER (WHERE attendance_status IN ('ON_LEAVE','ABSENT','MISSED_PUNCH_OUT'))::int AS exceptions
        FROM attendance_records
        GROUP BY attendance_date
        ORDER BY attendance_date ASC
        LIMIT 12
      `),
      // State-wise sales performance
      query(`
        SELECT d.state,
               COALESCE(SUM(so.total_amount), 0)::numeric(14,2) AS sales_value,
               COUNT(DISTINCT d.id)::int AS distributors,
               COUNT(so.id)::int AS orders
        FROM distributors d
        LEFT JOIN sales_orders so ON so.distributor_id = d.id AND so.status != 'CANCELLED'
        GROUP BY d.state
        ORDER BY sales_value DESC
      `),
      // Recent activities from audit logs
      query(`
        SELECT id, user_name, user_role, action, module, entity_type, entity_id, created_at
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT 10
      `),
      // Critical alerts
      query(`
        SELECT id, category, severity, title, message, link_path, is_read, created_at
        FROM notifications
        WHERE is_read = FALSE
        ORDER BY CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'WARNING' THEN 2 ELSE 3 END, created_at DESC
        LIMIT 8
      `),
    ]);

    const inv = invAgg.rows[0];
    const att = empAttendance.rows[0];
    const cov = territoryCoverage.rows[0];
    const coveragePct =
      cov.total_sales_territories > 0
        ? Math.min(100, Math.round((cov.active_territories / cov.total_sales_territories) * 100))
        : 0;

    res.json({
      kpis: {
        totalInventoryValue: Number(inv.total_inventory_value),
        totalSkus: inv.total_skus,
        availableStock: inv.available_stock,
        reservedStock: inv.reserved_stock,
        stockInTransit: inv.in_transit_stock,
        lowStockProducts: lowStockRes.rows[0].cnt,
        nearExpiryProducts: nearExpiryRes.rows[0].cnt,
        expiredProducts: expiredRes.rows[0].cnt,
        totalCnfLocations: locCounts.rows[0].total_cnf,
        totalSsLocations: locCounts.rows[0].total_ss,
        activeDistributors: distCount.rows[0].active_distributors,
        pendingSalesOrders: salesAgg.rows[0].pending_orders,
        todaysDispatches: todayDispatches.rows[0].cnt,
        monthlySales: Number(salesAgg.rows[0].monthly_sales),
        totalSalesPipeline: Number(salesAgg.rows[0].total_sales_pipeline),
        totalEmployees: att.total_employees,
        presentToday: att.present_today,
        lateToday: att.late_today,
        fieldEmployeesOnDuty: fieldActive.rows[0].on_duty,
        todaysCustomerVisits: todayVisits.rows[0].total_visits_today,
        completedVisitsToday: todayVisits.rows[0].completed_visits_today,
        salesAreaCoveragePct: coveragePct,
        activeTerritories: cov.active_territories,
        totalTerritories: cov.total_sales_territories,
      },
      charts: {
        inventoryMovement: invMovementChart.rows,
        monthlySales: monthlySalesChart.rows.map((r) => ({
          ...r,
          revenue: Number(r.revenue),
        })),
        distributionPerformance: distributionPerfChart.rows.map((r) => ({
          ...r,
          sales_value: Number(r.sales_value),
        })),
        attendanceTrend: attendanceChart.rows,
        stateSales: stateSalesChart.rows.map((r) => ({
          ...r,
          sales_value: Number(r.sales_value),
        })),
      },
      recentActivities: recentActivities.rows,
      criticalAlerts: criticalAlerts.rows,
      viewerContext: {
        role: req.user.role,
        locationId: req.user.location_id,
        distributorId: req.user.distributor_id,
        employeeId: req.user.employee_id,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({ results: [] });
    }
    const like = `%${q}%`;
    const [products, locations, distributors, orders, employees] = await Promise.all([
      query(`SELECT id, sku AS code, name AS title, category AS subtitle FROM products WHERE name ILIKE $1 OR sku ILIKE $1 LIMIT 5`, [like]),
      query(`SELECT id, code, name AS title, type || ' • ' || city AS subtitle, type FROM locations WHERE name ILIKE $1 OR code ILIKE $1 OR city ILIKE $1 LIMIT 5`, [like]),
      query(`SELECT id, code, business_name AS title, city || ', ' || state AS subtitle FROM distributors WHERE business_name ILIKE $1 OR code ILIKE $1 LIMIT 5`, [like]),
      query(`SELECT id, order_number AS code, order_number AS title, status AS subtitle FROM sales_orders WHERE order_number ILIKE $1 LIMIT 5`, [like]),
      query(`SELECT id, employee_code AS code, full_name AS title, designation AS subtitle FROM employees WHERE full_name ILIKE $1 OR employee_code ILIKE $1 LIMIT 5`, [like]),
    ]);

    const results = [
      ...products.rows.map((r) => ({ ...r, kind: 'Product', path: '/inventory' })),
      ...locations.rows.map((r) => ({
        ...r,
        kind: r.type === 'CNF' ? 'C&F Depot' : r.type === 'SS' ? 'Super Stockist' : 'Plant',
        path: r.type === 'CNF' ? '/cnf' : r.type === 'SS' ? '/ss' : '/procurement',
      })),
      ...distributors.rows.map((r) => ({ ...r, kind: 'Distributor', path: '/distributors' })),
      ...orders.rows.map((r) => ({ ...r, kind: 'Sales Order', path: '/sales' })),
      ...employees.rows.map((r) => ({ ...r, kind: 'Employee', path: '/hrms' })),
    ];
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

export default router;
