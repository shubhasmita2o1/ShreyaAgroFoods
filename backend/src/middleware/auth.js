import jwt from 'jsonwebtoken';
import config from '../config/env.js';

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  CNF_MANAGER: 'CNF_MANAGER',
  SS_MANAGER: 'SS_MANAGER',
  DISTRIBUTOR: 'DISTRIBUTOR',
  HR_MANAGER: 'HR_MANAGER',
  SALES_MANAGER: 'SALES_MANAGER',
  SALES_EXECUTIVE: 'SALES_EXECUTIVE',
};

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      location_id: user.location_id,
      distributor_id: user.distributor_id,
      employee_id: user.employee_id,
    },
    config.jwtSecret,
    { expiresIn: '24h' }
  );
}

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role === ROLES.SUPER_ADMIN || allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied for role ${req.user.role}. Required: ${allowedRoles.join(', ')}`,
    });
  };
}
