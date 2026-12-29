import { useCallback, useRef, useState } from 'react';
import { apiClient } from '../api/client';

export function useDataLoaders({ currentProfile, followupTab, searchRef, setBranding, setCurrentProfile, setCustomers, setFollowupCounts, setFollowups, setFormSchema, setIsOnline, setLoading, setLoadingFollowups, setProfiles, sigRef, staffOptionsRef }) {
const loadBranding = useCallback(async () => {
    try {
      const b = await apiClient.getBranding(true);
      if (b && b.appName) {
        const sig = JSON.stringify(b);
        if (sig !== sigRef.current.branding) {
          sigRef.current.branding = sig;
          setBranding(b);
        }
      }
    } catch (e) {
      console.warn('Branding fetch warning:', e.message);
    }
  }, []);

  const loadFormSchema = useCallback(async () => {
    try {
      const schema = await apiClient.getActiveForm(true);
      if (!schema) {
        // Server unreachable: keep the current live schema, never fall back mid-session
        setIsOnline(false);
        return;
      }
      if (schema.fields && schema.fields.length > 0) {
        const sig = JSON.stringify(schema);
        if (sig !== sigRef.current.schema) {
          sigRef.current.schema = sig;
          const uniqueFields = schema.fields
            .filter((f, idx, self) => self.findIndex((x) => x.name === f.name) === idx)
            .map((f) =>
              f.name === 'salesperson' && staffOptionsRef.current.length > 0
                ? { ...f, options: staffOptionsRef.current }
                : f
            );
          setFormSchema({ ...schema, fields: uniqueFields });
        }
        setIsOnline(true);
      }
    } catch (e) {
      console.warn('Schema fetch warning:', e.message);
      setIsOnline(false);
    }
  }, []);

  const loadCustomers = useCallback(async (searchQuery = '') => {
    try {
      const list = await apiClient.getCustomers(searchQuery);
      if (list === null) {
        // Network failure: keep the list on screen and flag offline instead of wiping data
        setIsOnline(false);
        return;
      }
      if (list === sigRef.current.customerList) {
        setIsOnline(true);
        return;
      }
      sigRef.current.customerList = list;
      const sig = `${searchQuery}|${JSON.stringify(list)}`;
      if (sig !== sigRef.current.customers) {
        sigRef.current.customers = sig;
        setCustomers(list);
      }
      if (list.length === 0 && !searchQuery) {
        setFollowups([]);
        setFollowupCounts({ today: 0, upcoming: 0, overdue: 0, hot: 0, total: 0, totalPipelineValue: 0 });
      }
      setIsOnline(true);
    } catch (e) {
      console.warn('Customers fetch warning:', e.message);
      setIsOnline(false);
    }
  }, []);

  const sequence = useRef(0);
  const [queue, setQueue] = useState({});
  const queueScope = JSON.stringify([currentProfile?._id, currentProfile?.name, followupTab]);
  const loadFollowups = useCallback(async (
    tab = followupTab,
    temp = 'all',
    staff = (currentProfile?.role === 'owner' ? 'all' : (currentProfile?.name || 'all')),
    silent = false
  ) => {
    const id = ++sequence.current;
    const scope = JSON.stringify([currentProfile?._id, currentProfile?.name, tab]);
    if (!silent) setLoadingFollowups(true);
    try {
      const params = { tab };
      if (temp && temp !== 'all') params.temperature = temp;
      if (staff && staff !== 'all') params.salesperson = staff;
      const res = await apiClient.getFollowupsList(params);
      if (id !== sequence.current) return;
      if (!res?.success || !Array.isArray(res.data) || !res.counts) {
        if (res?.offline) setIsOnline(false);
        throw new Error(res?.message || 'Unable to load follow-ups');
      }
      setQueue({ scope, updated: new Date().toLocaleTimeString() });
      if (res && res.success) {
        // Ensure closed/won and lost sales are hidden from the active follow-up queue
        const activeList = (res.data || []).filter((f) => {
          const s = (f.status || '').toLowerCase();
          const isConfirmed = f.status === 'Order Confirmed' || s === 'order confirmed' || s === 'confirmed' || s === 'won';
          const isLost = s.includes('lost');
          return !isConfirmed && !isLost && s !== 'archived';
        });
        const sig = JSON.stringify([tab, temp, staff, activeList, res.counts]);
        if (sig !== sigRef.current.followups) {
          sigRef.current.followups = sig;
          setFollowups(activeList);
          if (res.counts) setFollowupCounts(res.counts);
        }
        if (res.offline !== undefined) {
          setIsOnline(!res.offline);
        }
      }
    } catch (e) {
      if (id !== sequence.current) return;
      setQueue(old => ({ scope, error: e.message, updated: old.scope === scope ? old.updated : null }));
      sigRef.current.followups = null;
      setFollowups([]);
      setFollowupCounts({ today: 0, overdue: 0, unavailable: true });
    } finally {
      if (sequence.current === id) setLoadingFollowups(false);
    }
  }, [followupTab, currentProfile]);

  const loadStaffProfiles = useCallback(async () => {
    try {
      const res = await apiClient.getUsers();
      if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        const rawUsers = res.data;
        const colorPalette = [
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#475569', bg: '#F1F5F9', border: '#CBD5E1' },
          { color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
        ];

        const mappedProfiles = [];

        // 1. Ensure Showroom Owner is at the top
        const ownerUser = rawUsers.find((u) => u.role === 'owner');
        mappedProfiles.push({
          id: ownerUser ? ownerUser._id : 'owner',
          name: ownerUser ? ownerUser.name : 'Showroom Owner',
          email: ownerUser ? ownerUser.email : 'owner@vasantham.com',
          role: 'owner',
          icon: '👑',
          roleTitle: 'Showroom Owner',
          subtitle: 'All Showroom Leads & Team Control',
          color: '#B45309',
          bg: '#FFFBEB',
          border: '#FDE68A',
        });

        // 2. Add all active employees
        const employeeUsers = rawUsers.filter((u) => u.role !== 'owner' && u.active !== false);
        employeeUsers.forEach((u, idx) => {
          const theme = colorPalette[idx % colorPalette.length];
          mappedProfiles.push({
            id: u._id,
            name: u.name,
            email: u.email,
            role: 'employee',
            icon: '👤',
            roleTitle: 'Sales Executive',
            subtitle: u.phone || 'Assigned Pipeline',
            color: theme.color,
            bg: theme.bg,
            border: theme.border,
          });
        });

        setProfiles(mappedProfiles);

        // If current profile was updated or deleted
        setCurrentProfile((prev) => {
          if (!prev) return mappedProfiles[0];
          const matched = mappedProfiles.find(
            (p) => p.id === prev.id || p.email === prev.email || p.name === prev.name
          );
          if (!matched) return mappedProfiles[0];
          if (prev.id === matched.id && prev.name === matched.name && prev.role === matched.role) {
            return prev;
          }
          return matched;
        });

        // Dynamically update salesperson options in form schema
        const staffOptions = [...new Set(employeeUsers.map((u) => u.name))].map((name) => ({ label: name, value: name }));
        if (staffOptions.length > 0) {
          staffOptionsRef.current = staffOptions;
          setFormSchema((prevSchema) => {
            if (!prevSchema || !prevSchema.fields) return prevSchema;
            const updatedFields = prevSchema.fields.map((field) => {
              if (field.name === 'salesperson') {
                return {
                  ...field,
                  options: staffOptions,
                };
              }
              return field;
            });
            return { ...prevSchema, fields: updatedFields };
          });
        }
      }
    } catch (e) {
      console.warn('Staff profiles fetch warning:', e.message);
    }
  }, []);

  const initData = useCallback(async (showFullLoader = false) => {
    if (showFullLoader) setLoading(true);
    try {
      await Promise.allSettled([
        loadBranding(),
        loadFormSchema(),
        loadStaffProfiles(),
        loadCustomers(searchRef.current),
        loadFollowups(),
      ]);
      // Online/offline state is owned by the individual loaders (they flag failures themselves)
    } catch (err) {
      console.warn('Background sync warning:', err.message);
    } finally {
      setLoading(false);
    }
  }, [loadBranding, loadFormSchema, loadStaffProfiles, loadCustomers, loadFollowups]);

  return { queue: queue.scope === queueScope ? queue : { pending: true }, initData, loadBranding, loadCustomers, loadFollowups, loadFormSchema, loadStaffProfiles };
}
