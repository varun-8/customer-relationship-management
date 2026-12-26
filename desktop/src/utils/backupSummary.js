/**
 * Pure helper that inspects any CRM JSON backup payload (v2, v1 wrapped, flat legacy, or bare customer array)
 * and produces a safe preview summary without mutating data.
 */
export const summarizeJsonBackup = (parsed) => {
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, summary: null, customersList: [] };
  }

  const isArr = Array.isArray(parsed);
  const dataSection = isArr
    ? { customers: parsed }
    : (parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed);

  const listCount = (...keys) => {
    for (const k of keys) {
      if (Array.isArray(dataSection?.[k])) return dataSection[k].length;
    }
    return 0;
  };

  const customersList = Array.isArray(dataSection?.customers)
    ? dataSection.customers
    : (Array.isArray(dataSection?.records)
      ? dataSection.records
      : (Array.isArray(dataSection?.leads) ? dataSection.leads : []));

  const summary = {
    format: isArr
      ? 'Old Basic Customers List'
      : (parsed?.schemaVersion >= 2 ? 'Full v2 Backup' : (parsed?.data ? 'Legacy v1 Backup' : 'Legacy Flat Backup')),
    customers: customersList.length,
    lostSales: listCount('lostSales', 'lost_sales'),
    dailyKpis: listCount('dailyKpis', 'dailyKPIs', 'kpis'),
    quotations: listCount('quotations'),
    catalogCategories: listCount('catalogCategories', 'categories'),
    catalogItems: listCount('catalogItems', 'items'),
    referrers: listCount('referrers'),
    commissions: listCount('commissions'),
    payouts: listCount('payouts'),
    salesTargets: listCount('salesTargets', 'targets'),
    yearlyTargets: listCount('yearlyTargets', 'yearly_targets'),
    aiReports: listCount('aiReports', 'ai_reports', 'reports'),
    customerForms:
      listCount('customerForms', 'forms') + (dataSection?.formSchema ? 1 : 0) + (dataSection?.customerForm ? 1 : 0),
    users: listCount('users'),
    hasBranding: Boolean(dataSection?.branding || (!isArr && parsed?.branding)),
    hasWhatsAppTemplates: Boolean(dataSection?.whatsappTemplates || (!isArr && parsed?.whatsappTemplates)),
    hasChecksum: Boolean(!isArr && parsed?.checksum),
  };

  const totalRecognized =
    summary.customers + summary.lostSales + summary.dailyKpis + summary.quotations +
    summary.catalogCategories + summary.catalogItems + summary.referrers + summary.commissions +
    summary.payouts + summary.salesTargets + summary.yearlyTargets + summary.aiReports +
    summary.customerForms + summary.users + (summary.hasBranding ? 1 : 0) + (summary.hasWhatsAppTemplates ? 1 : 0);

  return {
    valid: totalRecognized > 0,
    summary: totalRecognized > 0 ? summary : null,
    customersList,
  };
};
