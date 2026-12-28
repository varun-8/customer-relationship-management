import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, NativeModules } from 'react-native';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';
import { discoverServer, raceHosts, normalizeApiBase, isPrivateIPv4, isSafeApiBase, probe } from './discovery';

// Real app version, kept in sync with the repo root by scripts/version.js
let APP_VERSION = '1.0.0';
try {
  APP_VERSION = require('../../app.json').expo.version || APP_VERSION;
} catch (e) {}
export { APP_VERSION };

const HOST_STORAGE_KEY = 'vasantham_api_host_url';
const TOKEN_KEY = 'vasantham_mobile_jwt';
const USER_STORAGE_KEY = 'vasantham_mobile_user';
const DEVICE_ID_STORAGE_KEY = 'vasantham_mobile_device_id';
let cachedDeviceId = null;
let cachedWorkingHost = null;
const SERVER_ID_KEY = 'vasantham_server_id';
const KNOWN_HOSTS_KEY = 'vasantham_server_addresses';
// Addresses written into a build (mobile/.env) or taken from the Expo dev server are for development only.
// In an installed app they would be whatever address the PC happened to have on the day it was built.
const useDevelopmentHosts = (typeof __DEV__ !== 'undefined' && __DEV__) || Platform.OS === 'web';
const MANUAL_DISCONNECT_KEY = 'vasantham_manual_disconnect';
let activeSearch = null;

// The phone's own Wi-Fi address tells us which network to search.
// Skipped on web, where expo-network would ask an internet service for the public address instead.
const getDeviceIp = async () => {
  if (Platform.OS === 'web') return null;
  try {
    const ip = await Network.getIpAddressAsync();
    return ip && ip !== '0.0.0.0' ? ip : null;
  } catch (e) {
    return null;
  }
};

/* ---------------------------------------------------------------- the sign-in key is kept encrypted on the phone */
const canEncrypt = Platform.OS !== 'web';

const readToken = async () => {
  if (canEncrypt) {
    try {
      const secure = await SecureStore.getItemAsync(TOKEN_KEY);
      if (secure) return secure;
    } catch (e) {}
  }
  // web preview, or a sign-in saved by an older version of the app: move it into encrypted storage
  const legacy = await AsyncStorage.getItem(TOKEN_KEY);
  if (legacy && canEncrypt) {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, legacy);
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }
  return legacy;
};

const writeToken = async (token) => {
  if (!canEncrypt) return AsyncStorage.setItem(TOKEN_KEY, token);
  // A locked/unavailable keychain must never downgrade to plaintext storage.
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await AsyncStorage.removeItem(TOKEN_KEY);
};

const deleteToken = async () => {
  if (canEncrypt) {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch (e) {}
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
};

/* ---------------------------------------------------------------- requests */
const authListeners = new Set();
// lists are only re-downloaded when they changed ("not modified" answers carry no data)
/** Plain words for a failed request, instead of "Network request failed". */
const friendlyError = (e) => {
  const m = String(e?.message || '');
  if (e?.name === 'SyntaxError' || /json parse error|unexpected token|unexpected character/i.test(m)) {
    return 'Received an invalid response from the desktop CRM. Please try again.';
  }
  if (e?.name === 'AbortError' || /network request failed|failed to fetch|timeout|timed out|aborted|network/i.test(m)) {
    return "Can't reach the desktop CRM. Check that it is running and that this phone is on the same Wi-Fi. Nothing was lost.";
  }
  return m || 'Something went wrong. Please try again.';
};

const safeReadJson = async (res) => {
  const text = await res.text();
  if (!text || !text.trim()) {
    return res.ok
      ? { success: true }
      : {
          success: false,
          message: res.status >= 500
            ? `Server error (HTTP ${res.status}). Please try again.`
            : `Request failed (HTTP ${res.status}).`,
        };
  }
  try {
    return JSON.parse(text);
  } catch {
    return {
      success: false,
      message: res.status >= 500
        ? `Server error (HTTP ${res.status}). Please ensure the desktop CRM is running.`
        : 'Received an unexpected response from the desktop CRM. Please try again.',
    };
  }
};

const listCache = new Map();

/**
 * fetch with a time limit. If the desktop says this sign-in is no longer valid (expired, password changed,
 * account switched off) the app is told, once, so it can ask the person to sign in again.
 */
const request = async (url, options = {}, timeoutMs = 15000) => {
  const controller = options.signal ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const isRead = !options.method || String(options.method).toUpperCase() === 'GET';
    let res;
    try {
      res = await fetch(url, controller ? { ...options, signal: controller.signal } : options);
    } catch (err) {
      // A read that fails instantly (Wi-Fi hiccup) is tried once more; a timeout is not retried
      if (!isRead || (controller && controller.signal.aborted)) throw err;
      await new Promise((r) => setTimeout(r, 700));
      res = await fetch(url, controller ? { ...options, signal: controller.signal } : options);
    }
    const sent = options.headers?.Authorization;
    if (res.status === 401 && sent && sent === `Bearer ${await readToken()}`) {
      let message = 'Please sign in again.';
      try {
        message = (await res.clone().json()).message || message;
      } catch (e) {}
      await deleteToken();
      listCache.clear();
      authListeners.forEach((listener) => listener(message));
    }
    return res;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const getJsonIfChanged = async (url, headers, timeoutMs) => {
  const cached = listCache.get(url);
  const res = await request(url, { headers: cached ? { ...headers, 'If-None-Match': cached.etag } : headers }, timeoutMs);
  if (res.status === 304 && cached) return { body: cached.body, unchanged: true };
  const body = await safeReadJson(res);
  const etag = res.headers?.get?.('etag');
  if (listCache.size > 40) listCache.clear();
  if (res.ok && etag) listCache.set(url, { etag, body });
  else listCache.delete(url);
  return { body, unchanged: false };
};

let lastCustomerList = { query: null, list: null };

// Only plain local-network CRM addresses are worth keeping
const cleanAddressList = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((url) => {
      const match = /^http:\/\/(\d+\.\d+\.\d+\.\d+):\d+\/api$/.exec(String(url));
      return Boolean(match) && isPrivateIPv4(match[1]);
    })
    .slice(0, 6);

const readKnownHosts = async () => {
  try {
    return cleanAddressList(JSON.parse((await AsyncStorage.getItem(KNOWN_HOSTS_KEY)) || '[]'));
  } catch (e) {
    return [];
  }
};

// Remember where the desktop is, which desktop it is, and its other addresses
const rememberServer = async (hit) => {
  if (!isSafeApiBase(hit.host)) throw new Error('Use a LAN address or HTTPS.');
  const previousId = await AsyncStorage.getItem(SERVER_ID_KEY);
  if (previousId && previousId !== hit.serverId) {
    await deleteToken();
    listCache.clear();
  }
  const addresses = cleanAddressList(hit.data?.addresses);
  if (addresses.length > 0) await AsyncStorage.setItem(KNOWN_HOSTS_KEY, JSON.stringify(addresses));
  cachedWorkingHost = hit.host;
  await AsyncStorage.setItem(HOST_STORAGE_KEY, hit.host);
  await AsyncStorage.setItem('vasantham_is_paired', 'true');
  await AsyncStorage.removeItem(MANUAL_DISCONNECT_KEY);
  if (hit.serverId) await AsyncStorage.setItem(SERVER_ID_KEY, hit.serverId);
  else await AsyncStorage.removeItem(SERVER_ID_KEY);
};

// Purge any legacy cached data keys on startup
(async () => {
  try {
    await AsyncStorage.multiRemove([
      'vasantham_cached_form_schema',
      'vasantham_cached_customers',
      'vasantham_cached_staff_profiles',
      'vasantham_cached_followups',
      'vasantham_mobile_branding',
    ]);
  } catch (e) {}
})();

// Helper to dynamically extract host from Metro / Dev server bundle URL or Web window
const getMetroHost = () => {
  const scriptURL = NativeModules.SourceCode?.scriptURL;
  if (scriptURL) {
    try {
      const match = scriptURL.match(/https?:\/\/([^/:]+)/);
      if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
        return match[1];
      }
    } catch (e) {}
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    const hostname = window.location.hostname;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return hostname;
    }
  }
  return null;
};

// Dynamically determine default API host without any hardcoded IP
const getDynamicDefaultHost = () => {
  // 1. Check Expo public environment variables if provided (development only)
  if (useDevelopmentHosts && process.env.EXPO_PUBLIC_API_URL) {
    let clean = process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, '');
    if (!clean.endsWith('/api')) clean += '/api';
    return clean;
  }
  if (useDevelopmentHosts && process.env.EXPO_PUBLIC_SERVER_IP) {
    return `http://${process.env.EXPO_PUBLIC_SERVER_IP.trim()}:5000/api`;
  }

  // 2. Extract dynamically from Metro packager host IP
  const metroHost = getMetroHost();
  if (metroHost) {
    return `http://${metroHost}:5000/api`;
  }

  // 3. Android emulator alias
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api';
  }

  // 4. Default localhost loopback
  return 'http://localhost:5000/api';
};

// Candidate host list for automatic discovery (100% dynamic)
const getCandidateHosts = () => {
  const candidates = [];

  // 1. Dynamic host extracted from active Metro packager URL
  const metroHost = getMetroHost();
  if (metroHost) {
    candidates.push(`http://${metroHost}:5000/api`);
  }

  // 2. Env variables if configured (development only)
  if (useDevelopmentHosts && process.env.EXPO_PUBLIC_API_URL) {
    candidates.push(process.env.EXPO_PUBLIC_API_URL);
  }
  if (useDevelopmentHosts && process.env.EXPO_PUBLIC_SERVER_IP) {
    candidates.push(`http://${process.env.EXPO_PUBLIC_SERVER_IP}:5000/api`);
  }

  // 3. Dynamic default
  candidates.push(getDynamicDefaultHost());

  // 4. Platform-specific local candidates
  if (Platform.OS === 'android') {
    candidates.push('http://10.0.2.2:5000/api');
  }
  candidates.push('http://localhost:5000/api');
  candidates.push('http://127.0.0.1:5000/api');

  return [...new Set(candidates.filter(Boolean))];
};

// Fallback schema if network is unreachable
export const FALLBACK_SCHEMA = {
  name: 'Vasantham 23-Field CRM Form',
  version: 1,
  fields: [
    { id: 'field_customer_id', name: 'customerId', label: 'Customer ID', type: 'auto_number', active: true, order: 0 },
    { id: 'field_date', name: 'entryDate', label: 'Date', type: 'date', required: true, active: true, order: 1 },
    { id: 'field_customer_number', name: 'customerName', label: 'Customer Number / Name', type: 'text', required: true, active: true, order: 2 },
    { id: 'field_mobile_number', name: 'phone', label: 'Mobile Number', type: 'phone', required: true, active: true, order: 3 },
    { id: 'field_location', name: 'location', label: 'Location', type: 'text', active: true, order: 4 },
    {
      id: 'field_lead_source',
      name: 'leadSource',
      label: 'Lead Source',
      type: 'select',
      active: true,
      order: 5,
      options: [
        { label: 'Walk-in', value: 'Walk-in' },
        { label: 'Existing Customer', value: 'Existing Customer' },
        { label: 'Engineer', value: 'Engineer' },
        { label: 'Contractor', value: 'Contractor' },
        { label: 'Builder', value: 'Builder' },
        { label: 'Referral', value: 'Referral' },
        { label: 'Other', value: 'Other' },
      ],
    },
    {
      id: 'field_salesperson',
      name: 'salesperson',
      label: 'Salesperson',
      type: 'select',
      active: true,
      order: 6,
      options: [],
    },
    {
      id: 'field_customer_type',
      name: 'customerType',
      label: 'Customer Type',
      type: 'select',
      required: true,
      active: true,
      order: 7,
      options: [
        { label: 'Building Owner', value: 'Building Owner' },
        { label: 'Mason', value: 'Mason' },
        { label: 'Architect', value: 'Architect' },
      ],
    },
    {
      id: 'field_house_stage',
      name: 'houseStage',
      label: 'House Stage',
      type: 'select',
      active: true,
      order: 8,
      options: [
        { label: 'Foundation', value: 'Foundation' },
        { label: 'Brickwork', value: 'Brickwork' },
        { label: 'Plastering', value: 'Plastering' },
        { label: 'Painting', value: 'Painting' },
        { label: 'Building Completion', value: 'Building Completion' },
      ],
    },
    {
      id: 'field_requirement',
      name: 'requirement',
      label: 'Requirement',
      type: 'multiselect',
      active: true,
      order: 9,
      options: [
        { label: 'Tiles', value: 'Tiles' },
        { label: 'Sanitary', value: 'Sanitary' },
        { label: 'Adhesive / Epoxy', value: 'Adhesive / Epoxy' },
        { label: 'CP Fittings', value: 'CP Fittings' },
      ],
    },
    { id: 'field_approx_quantity', name: 'approxQuantity', label: 'Approx. Quantity (Sq.Ft / Units)', type: 'number', active: true, order: 10 },
    { id: 'field_tile_budget', name: 'tileBudget', label: 'Tile Budget', type: 'currency', active: true, order: 11 },
    { id: 'field_adhesive_req', name: 'adhesiveRequirement', label: 'Adhesive Requirement', type: 'radio', active: true, order: 12, options: [{ label: 'Yes', value: 'Yes' }, { label: 'No', value: 'No' }] },
    { id: 'field_quotation_val', name: 'quotationValue', label: 'Quotation Value', type: 'currency', active: true, order: 13 },
    { id: 'field_quotation_date', name: 'quotationDate', label: 'Quotation Date', type: 'date', active: true, order: 14 },
    {
      id: 'field_status',
      name: 'status',
      label: 'Pipeline Status',
      type: 'select',
      required: true,
      active: true,
      order: 15,
      options: [
        { label: 'New Lead', value: 'New Lead' },
        { label: 'Quotation', value: 'Quotation' },
        { label: 'Follow-up', value: 'Follow-up' },
        { label: 'Negotiation', value: 'Negotiation' },
        { label: 'Order Confirmed', value: 'Order Confirmed' },
        { label: 'Lost', value: 'Lost' },
        { label: 'Future Requirement', value: 'Future Requirement' },
      ],
    },
    { id: 'field_order_value', name: 'orderValue', label: 'Order Value', type: 'currency', active: true, order: 16 },
    {
      id: 'field_cross_sell',
      name: 'crossSell',
      label: 'Cross-sell Products',
      type: 'multiselect',
      active: true,
      order: 17,
      options: [
        { label: 'Grout & Epoxy', value: 'Grout & Epoxy' },
        { label: 'Tile Spacers & Levellers', value: 'Tile Spacers & Levellers' },
        { label: 'Waterproofing Chemicals', value: 'Waterproofing Chemicals' },
        { label: 'Bath Fittings & Faucets', value: 'Bath Fittings & Faucets' },
        { label: 'Kitchen Sinks', value: 'Kitchen Sinks' },
        { label: 'Mirror Cabinets & Vanity', value: 'Mirror Cabinets & Vanity' },
      ],
    },
    { id: 'field_next_follow_up', name: 'nextFollowUp', label: 'Next Follow-up', type: 'date', active: true, order: 18 },
    { id: 'field_last_follow_up', name: 'lastFollowUp', label: 'Last Follow-up', type: 'date', active: true, readOnly: true, order: 19 },
    { id: 'field_follow_up_count', name: 'followUpCount', label: 'Follow-up Count', type: 'number', active: true, readOnly: true, order: 20 },
    { id: 'field_last_reason', name: 'lastReason', label: 'Last Reason / Notes', type: 'text', active: true, order: 21 },
  ],
};

export const apiClient = {
  async getApiBase() {
    if (cachedWorkingHost) return cachedWorkingHost;

    try {
      const custom = await AsyncStorage.getItem(HOST_STORAGE_KEY);
      if (custom && custom.trim() !== '') {
        const cleanHost = custom.trim().replace(/\/+$/, '');
        const fullApiUrl = cleanHost.endsWith('/api') ? cleanHost : `${cleanHost}/api`;
        if (!isSafeApiBase(fullApiUrl)) throw new Error('Unsafe saved address');
        cachedWorkingHost = fullApiUrl;
        return fullApiUrl;
      }
    } catch (e) {}

    const dynamicHost = getDynamicDefaultHost();
    if (!isSafeApiBase(dynamicHost)) throw new Error('Use a LAN address or HTTPS.');
    cachedWorkingHost = dynamicHost;
    return dynamicHost;
  },

  async setApiBase(url) {
    const raw = Array.isArray(url) ? url[0] : url;
    if (!raw || typeof raw !== 'string') return null;
    let cleanUrl = raw.trim().replace(/\/+$/, '');
    if (!cleanUrl.endsWith('/api')) {
      cleanUrl += '/api';
    }
    if (!isSafeApiBase(cleanUrl)) throw new Error('Use a LAN address or HTTPS.');
    const previousHost = await AsyncStorage.getItem(HOST_STORAGE_KEY);
    if (previousHost && previousHost !== cleanUrl) {
      await deleteToken();
      listCache.clear();
    }
    cachedWorkingHost = cleanUrl;
    await AsyncStorage.setItem(HOST_STORAGE_KEY, cleanUrl);
    await AsyncStorage.setItem('vasantham_is_paired', 'true');
    await AsyncStorage.removeItem(MANUAL_DISCONNECT_KEY);
    // If switching to a different desktop address, clear the old server pin until verified
    if (previousHost && previousHost !== cleanUrl) {
      await AsyncStorage.removeItem(SERVER_ID_KEY);
    }
    raceHosts([cleanUrl], { concurrency: 1, timeoutMs: 3000 })
      .then((hit) => (hit ? rememberServer(hit) : null))
      .catch(() => {});
    return cleanUrl;
  },

  async setToken(token) {
    await writeToken(token);
  },

  async getToken() {
    return await readToken();
  },

  async removeToken() {
    await deleteToken();
  },

  /** `listener(message)` runs when the desktop no longer accepts this phone's sign-in. */
  onAuthRequired(listener) {
    authListeners.add(listener);
    return () => authListeners.delete(listener);
  },

  async login(identifier, password, hasRetried = false) {
    let timeoutId = null;
    try {
      const base = await this.getApiBase();
      const deviceId = await this.getDeviceId();
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await fetch(`${base}/auth/login`, {
        redirect: 'error',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': deviceId,
        },
        body: JSON.stringify({
          username: (identifier || '').trim(),
          email: (identifier || '').trim(),
          password: password || '',
        }),
        signal: controller.signal,
      });

      const data = await safeReadJson(res);
      if (res.ok && data.success && data.data?.token) {
        listCache.clear();
        lastCustomerList = { query: null, list: null };
        try {
          await this.setToken(data.data.token);
        } catch {
          return { success: false, message: 'Cannot save the sign-in securely. Unlock your phone and try again.' };
        }
        const { token, ...profile } = data.data; // the key is stored only in the encrypted place
        await this.setSavedUser(profile);
        const role = (data.data.role === 'owner' || data.data.role === 'admin') ? 'owner' : 'employee';
        await this.setSavedAuthRole(role);
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message || 'Invalid username or password' };
    } catch (e) {
      if (!hasRetried) {
        const before = await this.getApiBase();
        const found = await this.findDesktopServer();
        if (found.success && found.host !== before) {
          return { success: false, message: 'Desktop address changed. Verify the connection and sign in again.' };
        }
      }
      return { success: false, message: 'Cannot reach the desktop CRM. Check that it is open and on the same Wi-Fi.' };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  },

  async getSavedUser() {
    try {
      const raw = await AsyncStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  async setSavedUser(user) {
    try {
      if (user) {
        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      } else {
        await AsyncStorage.removeItem(USER_STORAGE_KEY);
      }
    } catch (e) {}
  },

  async logout() {
    try {
      listCache.clear();
      lastCustomerList = { query: null, list: null };
      await this.removeToken();
      await this.setSavedUser(null);
      await this.setSavedAuthRole(null);
    } catch (e) {}
  },

  async getDeviceId() {
    if (cachedDeviceId) return cachedDeviceId;
    let id = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!id) {
      id = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
      await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    }
    cachedDeviceId = id;
    return id;
  },

  getDeviceName() {
    if (Platform.OS === 'ios') {
      return `Apple iPhone (${Platform.isPad ? 'iPad' : 'iOS'})`;
    }
    return `Android Smartphone (${Platform.constants?.Brand || 'Device'})`;
  },

  async getHeaders() {
    let token = await this.getToken();
    const deviceId = await this.getDeviceId();
    return {
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  },

  // Record live Mobile Device Heartbeat on Desktop CRM
  async sendDeviceHeartbeat(userProfile = null, action = 'Active Session') {
    let timeoutId = null;
    try {
      const base = await this.getApiBase();
      const deviceId = await this.getDeviceId();
      const deviceName = this.getDeviceName();
      const headers = await this.getHeaders();

      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 4000);

      const res = await request(`${base}/settings/device-heartbeat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          deviceId,
          deviceName,
          platform: Platform.OS || 'android',
          appVersion: APP_VERSION,
          userProfile: userProfile ? {
            name: userProfile.name,
            role: userProfile.role,
            icon: userProfile.icon,
            email: userProfile.email || '',
          } : null,
          action,
        }),
        signal: controller.signal,
      });

      const data = await safeReadJson(res);
      return data;
    } catch (e) {
      return { success: false, error: friendlyError(e) };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  },

  // Parse QR code payload safely
  parsePairingPayload(payloadStr) {
    if (!payloadStr || typeof payloadStr !== 'string') return null;
    const trimmed = payloadStr.trim();

    // 1. Check if JSON payload from Desktop QR
    try {
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed.allHostUrls) && parsed.allHostUrls.length > 0) {
          return parsed.allHostUrls;
        }
        if (parsed.apiBaseUrl) {
          return parsed.apiBaseUrl;
        }
        if (parsed.serverIp) {
          const port = parsed.port || 5000;
          return `http://${parsed.serverIp}:${port}/api`;
        }
      }
    } catch (e) {}

    // 2. Check if direct URL
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      let cleanUrl = trimmed;
      if (!cleanUrl.endsWith('/api') && !cleanUrl.includes('/api/')) {
        cleanUrl = cleanUrl.replace(/\/+$/, '') + '/api';
      }
      return cleanUrl;
    }

    // 3. Check if IP:Port string (e.g. "192.168.1.5:5000" or "192.168.1.5")
    const ipMatch = trimmed.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(?::(\d+))?$/);
    if (ipMatch) {
      const ip = ipMatch[1];
      const port = ipMatch[2] || '5000';
      return `http://${ip}:${port}/api`;
    }

    return null;
  },

  async isManualDisconnect() {
    return (await AsyncStorage.getItem(MANUAL_DISCONNECT_KEY)) === 'true';
  },

  /**
   * Find the desktop CRM on this network: saved address first, then (fullScan) every address on the phone's network.
   * userInitiated also accepts a different desktop, e.g. after the showroom PC was replaced.
   */
  async findDesktopServer({ onProgress, shouldStop, fullScan = true, userInitiated = false } = {}) {
    // one search at a time: overlapping scans would only slow each other down
    if (activeSearch) {
      const running = await activeSearch;
      // a tap on "Find automatically" still gets its own, wider search if the background one found nothing
      if (running.success || !userInitiated) return running;
    }
    activeSearch = (async () => {
      try {
        const [stored, pinnedId, deviceIp, knownHosts] = await Promise.all([
          AsyncStorage.getItem(HOST_STORAGE_KEY),
          AsyncStorage.getItem(SERVER_ID_KEY),
          getDeviceIp(),
          readKnownHosts(),
        ]);
        const options = { storedHost: stored, extraHosts: [...knownHosts, ...getCandidateHosts()], deviceIp, fullScan, onProgress, shouldStop };
        let hit = await discoverServer({ ...options, pinnedId });
        if (!hit && userInitiated && pinnedId) hit = await discoverServer({ ...options, pinnedId: null });
        if (!hit) {
          return { success: false, error: 'Desktop CRM not found. Open it on the PC and keep both on the same Wi-Fi.' };
        }
        if (shouldStop && shouldStop()) return { success: false, error: 'Search cancelled' };
        await rememberServer(hit);
        return { success: true, host: hit.host, data: hit.data };
      } catch (e) {
        return { success: false, error: friendlyError(e) };
      } finally {
        activeSearch = null;
      }
    })();
    return activeSearch;
  },

  // Startup check. Gives up after 15s so the connect screen appears (searching continues from there).
  async checkIsPairedAndOnline(onProgress) {
    if (await this.isManualDisconnect()) return { isPaired: false, host: null, reason: 'Disconnected by user' };
    const deadline = Date.now() + 15000;
    const found = await this.findDesktopServer({ onProgress, shouldStop: () => Date.now() > deadline });
    if (found.success) return { isPaired: true, host: found.host, data: found.data };
    return { isPaired: false, host: null, reason: 'Server unreachable' };
  },

  async setPairedStatus(isPaired) {
    if (isPaired) {
      await AsyncStorage.setItem('vasantham_is_paired', 'true');
    } else {
      await AsyncStorage.removeItem('vasantham_is_paired');
    }
  },

  async getSavedAuthRole() {
    try {
      return await AsyncStorage.getItem('vasantham_auth_role');
    } catch (e) {
      return null;
    }
  },

  async setSavedAuthRole(role) {
    try {
      if (role) {
        await AsyncStorage.setItem('vasantham_auth_role', role);
      } else {
        await AsyncStorage.removeItem('vasantham_auth_role');
      }
    } catch (e) {}
  },

  async clearPairing() {
    try {
      cachedWorkingHost = null;
      await AsyncStorage.removeItem(HOST_STORAGE_KEY);
      await AsyncStorage.removeItem(SERVER_ID_KEY);
      await AsyncStorage.removeItem(KNOWN_HOSTS_KEY);
      // the user chose to disconnect: don't silently reconnect until they pair or search again
      await AsyncStorage.setItem(MANUAL_DISCONNECT_KEY, 'true');
      await AsyncStorage.removeItem('vasantham_is_paired');
      await AsyncStorage.removeItem('vasantham_auth_role');
      await deleteToken();
      listCache.clear();
    } catch (e) {}
  },

  // Check specific addresses (typed address or QR code): the first one that answers wins
  async testConnection(customBase = null) {
    let candidates = (Array.isArray(customBase) ? customBase : [customBase]).filter((u) => typeof u === 'string' && u.trim());
    if (candidates.length === 0) {
      candidates = [await AsyncStorage.getItem(HOST_STORAGE_KEY), ...getCandidateHosts()].filter(Boolean);
    }
    const urls = [...new Set(candidates.map(normalizeApiBase))];
    const hit = await raceHosts(urls, { concurrency: urls.length || 1, timeoutMs: 4000 });
    if (hit) {
      await rememberServer(hit);
      return { success: true, host: hit.host, data: hit.data };
    }
    return { success: false, error: 'Cannot reach the desktop CRM at that address. Check that it is open on the PC.' };
  },

  /** A quick "is the desktop still where it was?" check, used when the phone changes network. */
  async isServerReachable(timeoutMs = 3500) {
    return Boolean(await probe(await this.getApiBase(), { timeoutMs }));
  },

  // "Find automatically" button
  async autoDetectServer(onProgress) {
    await AsyncStorage.removeItem(MANUAL_DISCONNECT_KEY);
    return this.findDesktopServer({ onProgress, userInitiated: true });
  },

  // Fetch active form configuration live from server
  // `strict` = return null on network failure instead of FALLBACK_SCHEMA, so background syncs
  // never overwrite a good live schema with the offline fallback.
  async getActiveForm(strict = false) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/customer-form`, { headers }, 5000);
      const data = await safeReadJson(res);
      if (data.success && data.data) {
        return data.data;
      }
    } catch (e) {}

    return strict ? null : FALLBACK_SCHEMA;
  },

  // Fetch customers list LIVE from server (no local cache)
  // Returns `null` when the server cannot be reached (so callers keep their current list and
  // can show the offline state) and an array (possibly empty) on a successful response.
  async getCustomers(search = '') {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const all = [];
      let unchanged = true;

      // every page, however many customers there are
      for (let page = 1; ; page += 1) {
        const url = `${base}/customers?search=${encodeURIComponent(search)}&limit=500&summary=0&page=${page}`;
        const res = await getJsonIfChanged(url, headers, 15000);
        if (!res.body?.success || !Array.isArray(res.body.data)) return null;
        unchanged = unchanged && res.unchanged;
        all.push(...res.body.data);
        if (page >= (res.body.pagination?.pages || 1)) break;
      }

      // nothing changed: hand back the very same list so the screen does no extra work
      if (unchanged && lastCustomerList.query === search && lastCustomerList.list?.length === all.length) {
        return lastCustomerList.list;
      }
      lastCustomerList = { query: search, list: all };
      return all;
    } catch (e) {
      return null;
    }
  },

  // Create customer LIVE on server
  async createCustomer(formData) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/customers`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ data: formData }),
      }, 8000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Catalog and quotations. The catalog is read live, so whatever the owner sets up in the desktop's Settings
  // (categories, items, prices, rules) shows up here the next time the screen opens.
  async quoteCall(path, method = 'GET', body) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }, 20000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },
  getCatalog() { return this.quoteCall('/catalog'); },
  getCustomerQuotations(customerRef) { return this.quoteCall(`/quotations?customerRef=${encodeURIComponent(customerRef)}`); },
  createQuotation(body) { return this.quoteCall('/quotations', 'POST', body); },
  updateQuotation(id, body) { return this.quoteCall(`/quotations/${id}`, 'PUT', body); },
  setQuotationStatus(id, status) { return this.quoteCall(`/quotations/${id}/status`, 'POST', { status }); },
  // A signed link to the printable quotation (opens in the phone's browser, where it can be saved as a PDF)
  async getQuotationPrintUrl(id) {
    const res = await this.quoteCall(`/quotations/${id}/print-link`);
    if (!res.success) return null;
    const base = await this.getApiBase();
    return `${base.replace(/\/api\/?$/, '')}${res.data.path}`;
  },

  // The referrers a lead can be linked to (names only, no rates)
  async getReferrerOptions() {
    try {
      const base = await this.getApiBase();
      const res = await request(`${base}/referrers/options`, { headers: await this.getHeaders() }, 8000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Add a referrer from the lead form. Returns the server's answer, including { existing } when the number is already listed.
  async createReferrer(body) {
    try {
      const base = await this.getApiBase();
      const res = await request(`${base}/referrers`, { method: 'POST', headers: await this.getHeaders(), body: JSON.stringify(body) }, 10000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Update customer LIVE on server
  async updateCustomer(id, formData, notes = '') {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/customers/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ data: formData, notes }),
      }, 8000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Fetch dynamic branding & logo LIVE from server
  async getBranding(strict = false) {
    try {
      const base = await this.getApiBase();
      const res = await request(`${base}/branding`, {}, 4000);
      const data = await safeReadJson(res);
      if (data.success && data.data) {
        return data.data;
      }
    } catch (e) {}

    if (strict) return null;
    return {
      appName: 'Vasantham CRM',
      appShortName: 'Vasantham',
      tagline: 'Tiles & Sanitary Wares CRM',
      logoType: 'icon',
      logoIcon: 'Box',
      logoImage: '',
      primaryColor: '#2563EB',
    };
  },

  async getWhatsAppTemplates() {
    const cacheKey = 'vasantham_crm_wa_status_templates';
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/settings/whatsapp-templates`, { headers }, 4000);
      const data = await safeReadJson(res);
      if (data?.success && data.data) {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(data.data)).catch(() => {});
        return data.data;
      }
    } catch (e) {}
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return null;
  },

  // Daily KPI Tracking LIVE
  async createOrUpdateKPI(kpiData) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/kpi`, {
        method: 'POST',
        headers,
        body: JSON.stringify(kpiData),
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async getKPISummary(params = {}) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const query = new URLSearchParams(params).toString();
      const res = await request(`${base}/kpi/summary${query ? `?${query}` : ''}`, {
        headers,
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async getKPIAutoFill(params = {}) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const query = new URLSearchParams(params).toString();
      const res = await request(`${base}/kpi/auto-fill?${query}`, { headers }, 6000);
      const data = await safeReadJson(res);
      if (data && data.success) {
        return data;
      }
      return { success: false, message: data?.message || 'Could not fetch KPI' };
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async getKPIList(params = {}) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const query = new URLSearchParams(params).toString();
      const res = await request(`${base}/kpi${query ? `?${query}` : ''}`, {
        headers,
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Lost Sales Tracking LIVE
  async createLostSale(lostSaleData) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/lost-sales`, {
        method: 'POST',
        headers,
        body: JSON.stringify(lostSaleData),
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async getLostSalesList(params = {}) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const query = new URLSearchParams(params).toString();
      const res = await request(`${base}/lost-sales${query ? `?${query}` : ''}`, {
        headers,
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async updateLostSale(id, data) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/lost-sales/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(data),
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async reopenLostSale(id, winBackNotes = '') {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/lost-sales/${id}/reopen`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ winBackNotes }),
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  async deleteLostSale(id) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/lost-sales/${id}`, {
        method: 'DELETE',
        headers,
      });
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Follow-up Queue LIVE from server (no offline cache)
  async getFollowupsList(params = {}) {
    const empty = { data: [], counts: { today: 0, upcoming: 0, overdue: 0, hot: 0, total: 0, totalPipelineValue: 0 } };
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const query = new URLSearchParams(params).toString();
      const { body } = await getJsonIfChanged(`${base}/followups${query ? `?${query}` : ''}`, headers, 10000);
      if (body?.success) {
        return { ...body, offline: false };
      }
      // the desktop answered with an error: keep what is on screen
      return { success: false, ...empty, offline: false, message: body?.message };
    } catch (e) {
      return { success: false, ...empty, offline: true, message: 'Server unreachable' };
    }
  },

  // Log Follow-up Activity LIVE
  async logFollowupActivity(id, activityData) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/followups/${id}/log`, {
        method: 'POST',
        headers,
        body: JSON.stringify(activityData),
      }, 7000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },

  // Lookup existing customer by mobile number LIVE
  async lookupCustomerByPhone(phone) {
    const cleanPhone = String(phone).replace(/[^0-9]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      return { success: true, exists: false };
    }

    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/customers/lookup-phone/${cleanPhone}`, { headers }, 3500);
      const data = await safeReadJson(res);
      if (data && data.success) {
        return data;
      }
    } catch (e) {}

    return { success: true, exists: false };
  },

  // Get live showroom employees LIVE from server
  async getUsers() {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/users`, { headers }, 5000);
      const data = await safeReadJson(res);
      if (data.success && Array.isArray(data.data)) {
        return data;
      }
      return { success: false, data: [], message: data?.message || 'Could not load staff profiles' };
    } catch (e) {
      return { success: false, data: [], message: friendlyError(e) };
    }
  },

  // Save / Submit Daily Shift KPI LIVE
  async submitDailyKPI(kpiData) {
    try {
      const base = await this.getApiBase();
      const headers = await this.getHeaders();
      const res = await request(`${base}/kpi`, {
        method: 'POST',
        headers,
        body: JSON.stringify(kpiData),
      }, 8000);
      return await safeReadJson(res);
    } catch (e) {
      return { success: false, message: friendlyError(e) };
    }
  },
};
