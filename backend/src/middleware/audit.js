import { query } from '../config/db.js';

export async function recordAudit(
  dbClient,
  { user, action, module, entityType, entityId, previousValue = null, updatedValue = null }
) {
  const executor = dbClient || { query };
  const userId = user?.id || null;
  const userName = user?.full_name || 'System';
  const userRole = user?.role || 'SYSTEM';

  await executor.query(
    `INSERT INTO audit_logs
      (user_id, user_name, user_role, action, module, entity_type, entity_id, previous_value, updated_value)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      userId,
      userName,
      userRole,
      action,
      module,
      entityType || null,
      entityId != null ? String(entityId) : null,
      previousValue ? JSON.stringify(previousValue) : null,
      updatedValue ? JSON.stringify(updatedValue) : null,
    ]
  );
}
