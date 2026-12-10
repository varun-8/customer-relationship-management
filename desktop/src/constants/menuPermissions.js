export const ALL_DESKTOP_MENUS = [
  { id: 'dashboard', label: 'Executive Dashboard', group: 'Core Workspace' },
  { id: 'customers', label: 'Customers & Leads', group: 'Core Workspace' },
  { id: 'quotations', label: 'Quotations', group: 'Core Workspace' },
  { id: 'reports', label: 'Reports & PDF Center', group: 'Core Workspace' },
  { id: 'kpi', label: 'Daily Showroom KPI', group: 'Core Workspace' },
  { id: 'followups', label: 'Follow-up Sheet', group: 'Core Workspace' },
  { id: 'lost', label: 'Lost Sales Intel', group: 'Core Workspace' },
  { id: 'referrers', label: 'Referrers & Commission', group: 'Core Workspace' },
  { id: 'employees', label: 'Showroom Staff', group: 'Management' },
  { id: 'mobile-pairing', label: 'Mobile App Scanner', group: 'Management' },
  { id: 'settings', label: 'Settings & Config', group: 'Management' },
];

export const ALL_DESKTOP_MENU_IDS = ALL_DESKTOP_MENUS.map((m) => m.id);

export const DEFAULT_EMPLOYEE_MENUS = ['customers', 'quotations', 'followups', 'mobile-pairing', 'lost'];

/**
 * Resolve the list of tab IDs the current user is allowed to access.
 * - Owners / Admins always have access to every menu.
 * - Employees get their configured `allowedMenus` array (or DEFAULT_EMPLOYEE_MENUS if not yet set).
 */
export const getEffectiveAllowedMenus = (user) => {
  if (!user) return [];
  if (user.role === 'owner' || user.role === 'admin') {
    return ALL_DESKTOP_MENU_IDS;
  }
  if (Array.isArray(user.allowedMenus)) {
    return user.allowedMenus.filter((id) => ALL_DESKTOP_MENU_IDS.includes(id));
  }
  return DEFAULT_EMPLOYEE_MENUS;
};

/**
 * Check if a user can access a specific tab ID (including settings sub-tabs).
 */
export const canUserAccessTab = (user, tabId) => {
  if (!user) return false;
  if (user.role === 'owner' || user.role === 'admin') return true;
  const allowed = getEffectiveAllowedMenus(user);
  // anyone who can work with customers can quote them (so staff set up before this menu existed still have it)
  if (tabId === 'quotations') return allowed.includes('quotations') || allowed.includes('customers');
  if (tabId === 'builder' || tabId === 'sequence' || tabId === 'versions') {
    return allowed.includes('settings');
  }
  return allowed.includes(tabId);
};
