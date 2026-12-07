export async function createNotification(
  client,
  { category, severity = 'WARNING', title, message, targetRole = 'ALL', linkPath = null }
) {
  await client.query(
    `INSERT INTO notifications (category, severity, title, message, target_role, link_path)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [category, severity, title, message, targetRole, linkPath]
  );
}

export async function generateLowStockAlertIfNeeded(client, productId, locationId) {
  const { rows } = await client.query(
    `SELECT p.name, p.sku, p.minimum_stock, l.name AS location_name,
            COALESCE(SUM(CASE WHEN b.status = 'AVAILABLE' THEN b.quantity - b.reserved_qty ELSE 0 END), 0)::int AS available_qty
     FROM products p
     CROSS JOIN locations l
     LEFT JOIN inventory_batches b ON b.product_id = p.id AND b.location_id = l.id
     WHERE p.id = $1 AND l.id = $2
     GROUP BY p.id, l.id`,
    [productId, locationId]
  );

  if (rows.length === 0) return;
  const info = rows[0];
  if (info.available_qty < info.minimum_stock) {
    await createNotification(client, {
      category: 'LOW_STOCK',
      severity: info.available_qty === 0 ? 'CRITICAL' : 'WARNING',
      title: `Low Stock Alert: ${info.name}`,
      message: `${info.sku} at ${info.location_name} is at ${info.available_qty} units (min threshold: ${info.minimum_stock}).`,
      targetRole: 'INVENTORY_MANAGER',
      linkPath: '/inventory',
    });
  }
}
