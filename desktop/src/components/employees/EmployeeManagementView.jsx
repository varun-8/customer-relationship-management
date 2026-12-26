import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  UserPlus,
  Briefcase,
  Search,
  Edit2,
  Trash2,
  RefreshCw,
  Mail,
  Phone,
  Copy,
  Check,
  Crown,
  Download,
  KeyRound,
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { exportToCSV } from '../../utils/reportPdfGenerator';
import { EmployeeFormModal } from './EmployeeFormModal';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { useSafeTimeout } from '../../hooks/useSafeTimeout';
import { copyText } from '../../utils/clipboard';

export const EmployeeManagementView = () => {
  const toast = useToast();
  const { setSafeTimeout } = useSafeTimeout();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [resetUser, setResetUser] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  useEscapeKey(Boolean(resetUser), () => {
    if (!resettingPw) setResetUser(null);
  });

  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getUsers({ withStats: 1 });
      if (res && res.success) {
        setUsers(res.data || []);
      } else {
        const msg = res?.message || 'Failed to load showroom employees';
        setError(msg);
        if (users.length > 0) toast.warning(msg, 'Staff Directory');
      }
    } catch (err) {
      console.warn('Error fetching users:', err.message);
      const msg = err.message || 'Error connecting to backend server';
      setError(msg);
      if (users.length > 0) toast.warning(msg, 'Connection Issue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);
  useLiveEvents(['users', 'customers', 'quotations'], () => fetchUsers());
  useEffect(() => {
    const onRefresh = () => fetchUsers();
    window.addEventListener('vasantham_manual_refresh', onRefresh);
    return () => window.removeEventListener('vasantham_manual_refresh', onRefresh);
  }, []);

  const handleToggleStatus = async (user) => {
    try {
      const updatedActive = !user.active;
      const res = await api.updateUser(user._id, { active: updatedActive });
      if (res && res.success) {
        setUsers((prev) => prev.map((u) => (u._id === user._id ? { ...u, active: updatedActive } : u)));
        toast.success(
          `Staff member "${user.name}" is now ${updatedActive ? 'Active' : 'Inactive'}`,
          'Status Updated'
        );
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update status', 'Update Error');
    }
  };

  const handleDeleteUser = (user) => {
    if (user.email === 'owner@vasantham.com' || user.role === 'owner') {
      toast.warning('Cannot delete the primary showroom owner account.', 'Action Blocked');
      return;
    }
    setPendingDeleteUser(user);
  };

  const confirmDeleteUser = async () => {
    if (!pendingDeleteUser) return;
    setDeletingUser(true);
    try {
      const res = await api.deleteUser(pendingDeleteUser._id);
      if (res && res.success) {
        setUsers((prev) => prev.filter((u) => u._id !== pendingDeleteUser._id));
        toast.info(
          res.message || `Staff member "${pendingDeleteUser.name}" removed and leads reassigned to Showroom Owner.`,
          'Staff Removed'
        );
        setPendingDeleteUser(null);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete user', 'Delete Error');
    } finally {
      setDeletingUser(false);
    }
  };

  const handleCopyText = (text, id) => {
    copyText(text);
    setCopiedId(id);
    setSafeTimeout(() => setCopiedId(null), 2000);
    toast.info(`Copied "${text}" to clipboard`, 'Copied');
  };

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        search.trim() === '' ||
        (u.name && u.name.toLowerCase().includes(search.toLowerCase())) ||
        (u.email && u.email.toLowerCase().includes(search.toLowerCase())) ||
        (u.phone && u.phone.includes(search));

      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  // Analytics Metrics
  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.active !== false).length;
  const ownerCount = users.filter((u) => u.role === 'owner').length;
  const employeeCount = users.filter((u) => u.role === 'employee').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      
      {/* Minimalist Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '16px', fontWeight: '800', color: '#0F172A', margin: 0, letterSpacing: '-0.01em' }}>
            Team Directory
          </div>
          <p style={{ fontSize: '12.5px', color: '#64748B', margin: '3px 0 0', fontWeight: '500' }}>
            {totalUsers} team members • {activeUsers} active mobile logins
          </p>
        </div>

        <div className="staff-header-actions">
          <button
            type="button"
            className="staff-btn"
            onClick={fetchUsers}
            title="Refresh list"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="staff-btn"
            onClick={() => {
              if (!filteredUsers.length) {
                toast.warning('No staff records to export');
                return;
              }
              exportToCSV(
                [
                  { header: 'Name', dataKey: 'name' },
                  { header: 'Email', dataKey: 'email' },
                  { header: 'Role', dataKey: 'role' },
                  { header: 'Phone', dataKey: 'phone' },
                  { header: 'Active', dataKey: 'active' },
                  { header: 'Leads', dataKey: 'leads' },
                  { header: 'Quotes', dataKey: 'quotes' },
                  { header: 'Orders', dataKey: 'orders' },
                  { header: 'Overdue Follow-ups', dataKey: 'overdue' },
                  { header: 'Last Login', dataKey: 'lastLogin' },
                ],
                filteredUsers.map((u) => ({
                  name: u.name || '',
                  email: u.email || '',
                  role: u.role || '',
                  phone: u.phone || '',
                  active: u.active === false ? 'Inactive' : 'Active',
                  leads: u.stats?.leads ?? 0,
                  quotes: u.stats?.quotes ?? 0,
                  orders: u.stats?.orders ?? 0,
                  overdue: u.stats?.overdueFollowups ?? 0,
                  lastLogin: u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never',
                })),
                `Showroom_Staff_${new Date().toISOString().split('T')[0]}.csv`
              );
              toast.success('Staff spreadsheet exported');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            className="staff-btn primary"
            onClick={() => {
              setEditingEmployee(null);
              setShowModal(true);
            }}
          >
            <UserPlus size={15} />
            <span>Add Staff Member</span>
          </button>
        </div>
      </div>

      {/* Minimal Filter & Controls Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: '#FFFFFF',
          padding: '12px 16px',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
        }}
      >
        {/* Search Bar */}
        <div style={{ position: 'relative', width: '100%', maxWidth: '340px', display: 'flex', alignItems: 'center' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', color: '#94A3B8' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, email, or phone..."
            style={{
              width: '100%',
              padding: '8px 12px 8px 34px',
              borderRadius: '10px',
              fontSize: '13px',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              color: '#0F172A',
              fontWeight: '500',
              outline: 'none',
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{ position: 'absolute', right: '10px', border: 'none', background: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: '12px' }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Filter Pills & View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '4px', background: '#F1F5F9', padding: '3px', borderRadius: '10px' }}>
            {[
              { id: 'all', label: 'All', count: totalUsers },
              { id: 'employee', label: 'Sales Execs', count: employeeCount },
              { id: 'owner', label: 'Owners', count: ownerCount },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRoleFilter(r.id)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: roleFilter === r.id ? '#FFFFFF' : 'transparent',
                  color: roleFilter === r.id ? '#0F172A' : '#64748B',
                  fontSize: '12.5px',
                  fontWeight: roleFilter === r.id ? '700' : '500',
                  cursor: 'pointer',
                  boxShadow: roleFilter === r.id ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                {r.label} ({r.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Staff Content Section */}
      {error && users.length === 0 ? (
        <div style={{ background: '#FFFFFF', borderRadius: '14px', padding: '24px', border: '1px solid #E2E8F0' }}>
          <ConnectionErrorState
            title="Unable to Load Staff Directory"
            message={error}
            onRetry={fetchUsers}
            isRetrying={loading}
          />
        </div>
      ) : loading ? (
        <div className="staff-table-card">
          <div className="staff-table-scroll">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Staff Name</th>
                  <th>Login Email</th>
                  <th>Role</th>
                  <th>Phone</th>
                  <th>Activity</th>
                  <th>Last Login</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3].map((r) => (
                  <tr key={r}>
                    {[140, 150, 90, 96, 170, 92, 72, 160].map((w, c) => (
                      <td key={c}>
                        <div className="table-skeleton-pill" style={{ width: w, height: 14, borderRadius: 6 }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            padding: '44px 20px',
            textAlign: 'center',
            border: '1px solid #E2E8F0',
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: '#F1F5F9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
              color: '#94A3B8',
            }}
          >
            <Users size={24} />
          </div>
          <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#0F172A', margin: 0 }}>
            No staff records found
          </h3>
          <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 14px 0' }}>
            {search || roleFilter !== 'all'
              ? 'No staff members match your filter settings.'
              : 'Add staff members to grant mobile CRM access.'}
          </p>
          {(search || roleFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRoleFilter('all');
              }}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#1E293B',
                fontSize: '12.5px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        /* FORMATTED STAFF TABLE VIEW */
        <div className="staff-table-card">
          <div className="staff-table-scroll">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Staff Name</th>
                  <th>Login Email</th>
                  <th>Role</th>
                  <th>Phone</th>
                  <th>Activity</th>
                  <th>Last Login</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isOwner = u.role === 'owner';
                  const isPrimaryAdmin = u.email === 'owner@vasantham.com';
                  const isActive = u.active !== false;
                  const initial = (u.name || 'S').charAt(0).toUpperCase();
                  const overdueCount = u.stats?.overdueFollowups ?? 0;

                  return (
                    <tr key={u._id}>
                      {/* Name */}
                      <td>
                        <div className="staff-name-cell">
                          <div className={`staff-avatar ${isOwner ? 'owner' : 'exec'}`}>{initial}</div>
                          <span className="staff-name-text">{u.name}</span>
                        </div>
                      </td>

                      {/* Email */}
                      <td>
                        <span className="staff-email">{u.email}</span>
                      </td>

                      {/* Role */}
                      <td>
                        <span className={`staff-role ${isOwner ? 'owner' : 'exec'}`}>
                          {isOwner ? <Crown size={12} /> : <Briefcase size={12} />}
                          {isOwner ? 'Owner' : 'Sales Executive'}
                        </span>
                      </td>

                      {/* Phone */}
                      <td>
                        <span className="staff-phone">{u.phone || '—'}</span>
                      </td>

                      {/* Activity metrics */}
                      <td>
                        <div className="staff-metrics">
                          <span className="staff-metric-pill"><b>{u.stats?.leads ?? 0}</b> leads</span>
                          <span className="staff-metric-pill"><b>{u.stats?.quotes ?? 0}</b> quotes</span>
                          <span className="staff-metric-pill won"><b>{u.stats?.orders ?? 0}</b> won</span>
                          {overdueCount > 0 && (
                            <span className="staff-metric-pill overdue"><b>{overdueCount}</b> overdue</span>
                          )}
                        </div>
                      </td>

                      {/* Last Login */}
                      <td>
                        <span className="staff-login-time">
                          {u.lastLoginAt
                            ? new Date(u.lastLoginAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                            : 'Never'}
                        </span>
                      </td>

                      {/* Status */}
                      <td>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          className={`staff-status-btn ${isActive ? 'active' : 'inactive'}`}
                          title={isActive ? 'Click to deactivate login' : 'Click to activate login'}
                        >
                          <span className="staff-status-dot" />
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td>
                        <div className="staff-actions">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmployee(u);
                              setShowModal(true);
                            }}
                            className="staff-act"
                            title="Edit staff profile & permissions"
                          >
                            <Edit2 size={13} />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setResetUser(u);
                              setResetPasswordVal('');
                            }}
                            className="staff-act warn"
                            title="Quick password reset"
                          >
                            <KeyRound size={13} />
                            <span>Reset</span>
                          </button>

                          {!isPrimaryAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="staff-act danger"
                              title="Remove staff member & reassign leads"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register / Edit Staff Modal */}
      {showModal && (
        <EmployeeFormModal
          employee={editingEmployee}
          onClose={() => {
            setShowModal(false);
            setEditingEmployee(null);
          }}
          onSuccess={(saved) => {
            setShowModal(false);
            setEditingEmployee(null);
            fetchUsers();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteUser)}
        title="Remove Showroom Staff"
        message={`Are you sure you want to remove staff member "${pendingDeleteUser?.name || ''}"?\n\nAll active leads and follow-ups assigned to ${pendingDeleteUser?.name || 'this staff member'} will automatically be reassigned to the Showroom Owner.`}
        confirmLabel="Remove & Reassign"
        tone="danger"
        loading={deletingUser}
        onCancel={() => !deletingUser && setPendingDeleteUser(null)}
        onConfirm={confirmDeleteUser}
      />

      {resetUser && createPortal(
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100025,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(6px)',
          }}
          onClick={(e) => { if (e.target === e.currentTarget && !resettingPw) setResetUser(null); }}
        >
          <div className="modal-card" style={{ width: '100%', maxWidth: 400, padding: 20, background: '#fff', borderRadius: 14, border: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <KeyRound size={18} color="#2563EB" />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0F172A' }}>Reset Password: {resetUser.name}</h3>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#64748B' }}>
              Enter a new password (min 6 characters). All existing sessions for this login will be signed out.
            </p>
            <input
              type="password"
              value={resetPasswordVal}
              onChange={(e) => setResetPasswordVal(e.target.value)}
              placeholder="New password"
              autoFocus
              style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13, marginBottom: 14 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" disabled={resettingPw} onClick={() => setResetUser(null)} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #CBD5E1', background: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button
                type="button"
                disabled={resettingPw || resetPasswordVal.trim().length < 6}
                onClick={async () => {
                  setResettingPw(true);
                  try {
                    const res = await api.resetUserPassword(resetUser._id, resetPasswordVal.trim());
                    toast.success(res.message || 'Password updated');
                    setResetUser(null);
                  } catch (err) {
                    toast.error(err.message || 'Failed to reset password');
                  } finally {
                    setResettingPw(false);
                  }
                }}
                style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#2563EB', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', opacity: resettingPw || resetPasswordVal.trim().length < 6 ? 0.6 : 1 }}
              >
                {resettingPw ? 'Updating...' : 'Reset Password'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
