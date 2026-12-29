import { isNetworkFailure, parseResponseMessage } from '../utils/errorHelpers';

const getApiBaseUrl = () => {
  if (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      !window.location.hostname ||
      (navigator.userAgent && navigator.userAgent.toLowerCase().includes('electron')))
  ) {
    return 'http://127.0.0.1:5000/api';
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return '/api';
};

const API_BASE = getApiBaseUrl();

// The app already requires sign-in on every launch. Keep the credential in this tab only.
let sessionToken = null;
export const setSessionToken = (token) => { sessionToken = token || null; };

export const getEventsStreamUrl = async () => {
  if (!sessionToken) return null;
  const { ticket } = await request('/events/ticket', { method: 'POST' });
  return `${API_BASE}/events?ticket=${encodeURIComponent(ticket)}`;
};

const getAuthHeaders = () => {
  const token = sessionToken;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

/**
 * Resilient Central Request Handler with Timeout, Network Error Translation & Structured Errors
 */
const request = async (endpoint, options = {}) => {
  const url = `${API_BASE}${endpoint}`;
  const timeoutMs = options.timeout || 30000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const authHeaders = options.skipAuth ? { 'Content-Type': 'application/json' } : getAuthHeaders();
    const finalHeaders = {
      ...authHeaders,
      ...(options.headers || {}),
    };

    const res = await fetch(url, {
      ...options,
      headers: finalHeaders,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    // 401 on a request that was signed in: the sign-in is no longer valid (expired, password changed, account off)
    if (res.status === 401 && !options.skipAuth && finalHeaders.Authorization) {
      if (finalHeaders.Authorization !== `Bearer ${sessionToken}`) throw new Error('Session changed');
      setSessionToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('vasantham_unauthorized'));
      }
    }

    let data;
    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text();
    if (contentType.includes('application/json')) {
      if (!rawText.trim()) {
        data = { success: res.ok, message: res.ok ? '' : parseResponseMessage(res.status, contentType, '') };
      } else {
        try {
          data = JSON.parse(rawText);
        } catch {
          if (res.ok) {
            const parseErr = new Error('Received an invalid JSON response from the CRM server. Please try again.');
            parseErr.status = res.status;
            parseErr.isParseError = true;
            throw parseErr;
          }
          data = { success: false, message: parseResponseMessage(res.status, '', rawText) };
        }
      }
    } else {
      data = {
        success: res.ok,
        message: res.ok ? rawText : parseResponseMessage(res.status, contentType, rawText),
      };
    }

    if (!res.ok) {
      const errMsg = data?.message || parseResponseMessage(res.status, contentType, '');
      const err = new Error(errMsg);
      err.status = res.status;
      err.data = data;
      err.errors = data?.errors;
      throw err;
    }

    return data;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs / 1000}s. Server response delayed.`);
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    if (isNetworkFailure(error)) {
      const netErr = new Error(`Cannot reach CRM backend server (${API_BASE}). Please ensure the server is active.`);
      netErr.isNetworkError = true;
      throw netErr;
    }
    throw error;
  }
};

export const api = {
  // Health Diagnostic
  async checkHealth() {
    try {
      const data = await request('/health', { timeout: 10000, skipAuth: true });
      return { online: true, data };
    } catch (e) {
      return { online: false, message: e.message };
    }
  },

  // Auth
  async login(email, password) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    });
  },

  async getMe() {
    return request('/auth/me');
  },

  // Form Builder
  async getActiveForm() {
    return request('/customer-form');
  },

  async getDraftForm() {
    return request('/customer-form/draft');
  },

  async saveDraftForm(fields, name) {
    return request('/customer-form/draft', {
      method: 'POST',
      body: JSON.stringify({ fields, name }),
    });
  },

  async deleteDraftForm() {
    return request('/customer-form/draft', {
      method: 'DELETE',
    });
  },

  async publishForm(changelog = '') {
    return request('/customer-form/publish', {
      method: 'POST',
      body: JSON.stringify({ changelog }),
    });
  },

  async addField(fieldData) {
    return request('/customer-form/fields', {
      method: 'POST',
      body: JSON.stringify(fieldData),
    });
  },

  async updateField(fieldId, fieldData) {
    return request(`/customer-form/fields/${fieldId}`, {
      method: 'PUT',
      body: JSON.stringify(fieldData),
    });
  },

  async deleteField(fieldId) {
    return request(`/customer-form/fields/${fieldId}`, {
      method: 'DELETE',
    });
  },

  async reorderFields(fieldIds) {
    return request('/customer-form/reorder', {
      method: 'PUT',
      body: JSON.stringify({ fieldIds }),
    });
  },

  async getFormVersions() {
    return request('/customer-form/versions');
  },

  // Customers
  async getCustomers(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '' && val !== 'all' && val !== 'undefined' && val !== 'null') {
        cleanParams[key] = val;
      }
    });
    const query = new URLSearchParams(cleanParams).toString();
    return request(`/customers${query ? `?${query}` : ''}`);
  },

  /** Every customer, however many there are (the server hands them out 500 at a time). */
  async getAllCustomers(params = {}) {
    const all = [];
    for (let page = 1; ; page += 1) {
      const res = await this.getCustomers({ ...params, page, limit: 500, summary: 0 });
      if (!res?.success || !Array.isArray(res.data)) throw new Error(res?.message || 'Could not load the customer list');
      all.push(...res.data);
      if (page >= (res.pagination?.pages || 1)) return { success: true, data: all, pagination: res.pagination };
    }
  },

  async getCustomerById(id) {
    return request(`/customers/${id}`);
  },

  async createCustomer(customerData, notes = '') {
    return request('/customers', {
      method: 'POST',
      body: JSON.stringify({ data: customerData, notes }),
    });
  },

  async bulkUpdateCustomers(payload) {
    return request('/customers/bulk-update', { method: 'POST', body: JSON.stringify(payload) });
  },

  async getDuplicateCustomers() {
    return request('/customers/duplicates');
  },

  async mergeCustomers(primaryId, duplicateId) {
    return request('/customers/merge', { method: 'POST', body: JSON.stringify({ primaryId, duplicateId }) });
  },

  async bulkImportCustomers(rows = []) {
    return request('/customers/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
      timeout: 30000,
    });
  },

  async updateCustomer(id, customerData, notes = '', status) {
    return request(`/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ data: customerData, notes, status }),
    });
  },

  async deleteCustomer(id) {
    return request(`/customers/${id}`, {
      method: 'DELETE',
    });
  },

  async lookupCustomerByPhone(phone) {
    const cleanPhone = String(phone).replace(/[^0-9]/g, '');
    return request(`/customers/lookup-phone/${cleanPhone}`);
  },

  // Sequence Config
  async getSequenceConfig() {
    return request('/sequence/customer-id');
  },

  async updateSequenceConfig(config) {
    return request('/sequence/customer-id', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  // Branding
  // Catalog & quotations
  async getCatalog() { return request('/catalog'); },
  async getCatalogCategories(includeInactive = true) { return request(`/catalog/categories?includeInactive=${includeInactive}`); },
  async createCatalogCategory(body) { return request('/catalog/categories', { method: 'POST', body: JSON.stringify(body) }); },
  async updateCatalogCategory(id, body) { return request(`/catalog/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }); },
  async reorderCatalogCategories(ids) { return request('/catalog/categories/reorder', { method: 'PUT', body: JSON.stringify({ ids }) }); },
  async deleteCatalogCategory(id) { return request(`/catalog/categories/${id}`, { method: 'DELETE' }); },
  async getCatalogItems(params = {}) { const q = new URLSearchParams({ includeInactive: 'true', ...params }).toString(); return request(`/catalog/items?${q}`); },
  async createCatalogItem(body) { return request('/catalog/items', { method: 'POST', body: JSON.stringify(body) }); },
  async updateCatalogItem(id, body) { return request(`/catalog/items/${id}`, { method: 'PUT', body: JSON.stringify(body) }); },
  async deleteCatalogItem(id) { return request(`/catalog/items/${id}`, { method: 'DELETE' }); },
  async importCatalogItems(rows) { return request('/catalog/items/import', { method: 'POST', body: JSON.stringify({ rows }) }); },
  async getQuotationSettings() { return request('/quotations/settings'); },
  async getQuotationTemplateSchema() { return request('/quotations/template-schema'); },
  async updateQuotationSettings(body) { return request('/quotations/settings', { method: 'PUT', body: JSON.stringify(body) }); },
  async getQuotations(params = {}) { const q = new URLSearchParams(params).toString(); return request(`/quotations${q ? `?${q}` : ''}`); },
  async getQuotation(id) { return request(`/quotations/${id}`); },
  async createQuotation(body) { return request('/quotations', { method: 'POST', body: JSON.stringify(body) }); },
  async importQuotation(body) { return request('/quotations/import', { method: 'POST', body: JSON.stringify(body) }); },
  async updateQuotation(id, body) { return request(`/quotations/${id}`, { method: 'PUT', body: JSON.stringify(body) }); },
  async deleteQuotation(id) { return request(`/quotations/${id}`, { method: 'DELETE' }); },
  async decideQuotationApproval(id, decision, note = '') { return request(`/quotations/${id}/approval`, { method: 'POST', body: JSON.stringify({ decision, note }) }); },
  async setQuotationStatus(id, status) { return request(`/quotations/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }); },
  async reviseQuotation(id) { return request(`/quotations/${id}/revise`, { method: 'POST' }); },
  async confirmOrderFromQuotation(id, body) { return request(`/quotations/${id}/confirm-order`, { method: 'POST', body: JSON.stringify(body) }); },
  async getQuotationPrintLink(id) { return request(`/quotations/${id}/print-link`); },

  async getWhatsAppTemplates() {
    return request('/settings/whatsapp-templates');
  },

  async updateWhatsAppTemplates(templates) {
    return request('/settings/whatsapp-templates', {
      method: 'PUT',
      body: JSON.stringify({ templates }),
    });
  },

  async getBranding() {
    return request('/branding');
  },

  async updateBranding(brandingData) {
    return request('/branding', {
      method: 'PUT',
      body: JSON.stringify(brandingData),
    });
  },

  // Daily KPI
  async getDailyKPI(date, salesperson) {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (salesperson) params.append('salesperson', salesperson);
    return request(`/kpi?${params.toString()}`);
  },

  async createOrUpdateKPI(kpiData) {
    return request('/kpi', {
      method: 'POST',
      body: JSON.stringify(kpiData),
    });
  },

  async getKPISummary(params = {}) {
    const query = typeof params === 'string' ? `period=${params}` : new URLSearchParams(params).toString();
    return request(`/kpi/summary${query ? `?${query}` : ''}`);
  },

  async getDayPerformance(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/kpi/day-performance${query ? `?${query}` : ''}`);
  },

  async getDailyTrends(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/kpi/daily-trends${query ? `?${query}` : ''}`);
  },

  async getKPIAutoFill(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/kpi/auto-fill${query ? `?${query}` : ''}`);
  },

  // Lost Sales
  // ---- Referrers & commission ----
  async getReferrerOptions() {
    return request('/referrers/options');
  },
  async getReferrers(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/referrers${query ? `?${query}` : ''}`);
  },
  async getReferrer(code) {
    return request(`/referrers/${encodeURIComponent(code)}`);
  },
  async createReferrer(body) {
    return request('/referrers', { method: 'POST', body: JSON.stringify(body) });
  },
  async updateReferrer(code, body) {
    return request(`/referrers/${encodeURIComponent(code)}`, { method: 'PUT', body: JSON.stringify(body) });
  },
  async getReferrerSummary() {
    return request('/referrers/summary');
  },
  async getUnassignedReferralLeads() {
    return request('/referrers/unassigned-leads');
  },
  async getCommissions(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/referrers/commissions${query ? `?${query}` : ''}`);
  },
  async approveCommissions(body) {
    return request('/referrers/commissions/approve', { method: 'POST', body: JSON.stringify(body) });
  },
  async unapproveCommission(id, note = '') {
    return request(`/referrers/commissions/${id}/unapprove`, { method: 'POST', body: JSON.stringify({ note }) });
  },
  async setCommissionAmount(id, body) {
    return request(`/referrers/commissions/${id}/amount`, { method: 'PUT', body: JSON.stringify(body) });
  },
  async createReferrerPayout(code, body) {
    return request(`/referrers/${encodeURIComponent(code)}/payouts`, { method: 'POST', body: JSON.stringify(body) });
  },
  async voidReferrerPayout(id, reason) {
    return request(`/referrers/payouts/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  async getCommissionSettings() {
    return request('/referrers/settings');
  },
  async updateCommissionSettings(body) {
    return request('/referrers/settings', { method: 'PUT', body: JSON.stringify(body) });
  },

  async getLostSales(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/lost-sales${query ? `?${query}` : ''}`);
  },

  async getLostSalesList(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/lost-sales${query ? `?${query}` : ''}`);
  },

  async createLostSale(lostSaleData) {
    return request('/lost-sales', {
      method: 'POST',
      body: JSON.stringify(lostSaleData),
    });
  },

  async updateLostSale(id, lostSaleData) {
    return request(`/lost-sales/${id}`, {
      method: 'PUT',
      body: JSON.stringify(lostSaleData),
    });
  },

  async deleteLostSale(id) {
    return request(`/lost-sales/${id}`, {
      method: 'DELETE',
    });
  },

  async reopenLostSale(id, payload = {}) {
    const body = typeof payload === 'string' ? { winBackNotes: payload } : payload;
    return request(`/lost-sales/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getLostSalesAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/lost-sales/analytics${query ? `?${query}` : ''}`);
  },

  // Dashboard
  async getExecutiveDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/dashboard/metrics${query ? `?${query}` : ''}`);
  },

  async getDashboardMetrics(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/dashboard/metrics${query ? `?${query}` : ''}`);
  },

  async getYearlyDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/dashboard/yearly${query ? `?${query}` : ''}`);
  },

  async getTargetProgress(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/dashboard/target-progress${query ? `?${query}` : ''}`);
  },

  async updateYearlyTarget(payload) {
    return request('/dashboard/yearly-target', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async updateSalesTargets(targetData) {
    return request('/dashboard/targets', {
      method: 'PUT',
      body: JSON.stringify(targetData),
    });
  },

  // Followups
  async getFollowupsList(params = {}) {
    const cleanParams = {};
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && (k === 'tab' || v !== 'all')) {
        cleanParams[k] = v;
      }
    });
    const query = new URLSearchParams(cleanParams).toString();
    return request(`/followups${query ? `?${query}` : ''}`);
  },

  async logFollowupActivity(id, activityData) {
    return request(`/followups/${id}/log`, {
      method: 'POST',
      body: JSON.stringify(activityData),
    });
  },

  // Users & Staff Management
  async getUsers(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/users${query ? `?${query}` : ''}`);
  },

  async resetUserPassword(id, password) {
    return request(`/users/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) });
  },

  async createUser(userData) {
    return request('/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  },

  async updateUser(id, userData) {
    const res = await request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(userData),
    });
    // changing your own password returns a new sign-in for this device (all others are signed out)
    if (res?.token) {
      setSessionToken(res.token);
      window.dispatchEvent(new CustomEvent('vasantham_password_changed'));
    }
    return res;
  },

  async deleteUser(id) {
    return request(`/users/${id}`, {
      method: 'DELETE',
    });
  },

  // Developer Database Wipe
  async wipeAllData(devKey) {
    return request('/settings/wipe-data', {
      method: 'POST',
      body: JSON.stringify({ devKey }),
    });
  },

  // Mobile App QR Pairing & Network Info
  async getMobilePairingInfo() {
    return request('/settings/mobile-pairing');
  },

  // Connected Mobile Devices Tracking
  async getConnectedDevices() {
    return request('/settings/connected-devices');
  },

  async disconnectDevice(deviceId) {
    return request(`/settings/connected-devices/${deviceId}`, {
      method: 'DELETE',
    });
  },

  // Daily Auto-Backup & Retention Policy APIs
  async getBackupConfig() {
    return request('/backup/config');
  },

  async updateBackupConfig(data) {
    return request('/backup/config', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async runAutoBackup(force = false) {
    return request('/backup/run', {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  // the complete backup, built by the server (all customers, lost sales, KPI history, forms, targets)
  async exportBackup() {
    return request('/backup/export', { timeout: 120000 });
  },

  async restoreBackup(backupData) {
    return request('/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ backupData }),
    });
  },

  async openBackupFolder() {
    return request('/backup/open-folder', {
      method: 'POST',
    });
  },

  // AI Strategic Lost Sales Intelligence Reports APIs
  async getAiReportStatus(params = {}) {
    const query = new URLSearchParams();
    if (params.month) query.append('month', params.month);
    if (params.year) query.append('year', params.year);
    const qs = query.toString();
    return request(`/ai-reports/status${qs ? `?${qs}` : ''}`);
  },

  async generateAiReport(reportType = 'monthly', period) {
    return request('/ai-reports/generate', {
      method: 'POST',
      body: JSON.stringify({ reportType, period }),
      timeout: 70000,
    });
  },

  async getAiReportsHistory() {
    return request('/ai-reports/history');
  },

  async getAiReportById(id) {
    return request(`/ai-reports/${id}`);
  },

  async getChatGptPrompt(params = {}) {
    const query = new URLSearchParams();
    if (params.reportType) query.append('reportType', params.reportType);
    if (params.period) query.append('period', params.period);
    query.append('provider', 'chatgpt');
    const qs = query.toString();
    return request(`/ai-reports/chatgpt-prompt${qs ? `?${qs}` : ''}`);
  },

  async getGeminiPrompt(params = {}) {
    const query = new URLSearchParams();
    if (params.reportType) query.append('reportType', params.reportType);
    if (params.period) query.append('period', params.period);
    query.append('provider', 'gemini');
    const qs = query.toString();
    return request(`/ai-reports/gemini-prompt${qs ? `?${qs}` : ''}`);
  },

  // AI Developer Configuration APIs
  async getResourceProfile() {
    return request('/settings/resource-profile');
  },

  async updateResourceProfile(mode) {
    return request('/settings/resource-profile', { method: 'PUT', body: JSON.stringify({ mode }) });
  },

  async getAiConfig() {
    return request('/settings/ai-config');
  },

  async updateAiConfig(data) {
    return request('/settings/ai-config', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async testAiConfig(data) {
    return request('/settings/ai-config/test', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

