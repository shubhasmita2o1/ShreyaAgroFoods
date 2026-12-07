export function formatINR(value, decimals = 0) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(num);
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value || 0));
}

export function formatDateIN(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeIN(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export const ROLE_META = {
  SUPER_ADMIN: {
    label: 'Super Admin',
    badge: 'Executive Control',
    home: '/dashboard',
    description: 'Pan-India visibility across inventory, distribution, HRMS & field sales.',
  },
  INVENTORY_MANAGER: {
    label: 'Inventory Manager',
    badge: 'Supply Chain',
    home: '/inventory',
    description: 'Central FEFO inventory engine, batches, transfers, procurement & GRNs.',
  },
  CNF_MANAGER: {
    label: 'C&F Manager',
    badge: 'Regional Depot',
    home: '/cnf',
    description: 'C&F inward receipts, outward SS transfers, depot stock & ledger.',
  },
  SS_MANAGER: {
    label: 'SS Manager',
    badge: 'Super Stockist',
    home: '/ss',
    description: 'Super Stockist stock allocation, replenishments & distributor fulfillment.',
  },
  DISTRIBUTOR: {
    label: 'Distributor',
    badge: 'Channel Partner',
    home: '/distributors',
    description: 'Catalogue ordering, order tracking, invoices, payments & returns.',
  },
  HR_MANAGER: {
    label: 'HR Manager',
    badge: 'People & Compliance',
    home: '/hrms',
    description: 'Employee master, attendance monitoring, leaves & productivity reports.',
  },
  SALES_MANAGER: {
    label: 'Sales Manager',
    badge: 'Field & Revenue',
    home: '/field-force',
    description: 'Sales approvals, territory coverage, field visit tracking & analytics.',
  },
  SALES_EXECUTIVE: {
    label: 'Sales Executive',
    badge: 'Field Operations',
    home: '/face-attendance',
    description: 'Face+GPS attendance punch-in, customer shop visits & secondary orders.',
  },
};

export function hasAnyRole(user, allowedRoles) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(user.role);
}
