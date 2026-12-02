import { FadeSlideIn } from '../ui/motion';
import { View, TouchableOpacity, ScrollView, FlatList, Platform, RefreshControl } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TextInput, Text } from '../ui/Text';
import { ClearButton } from '../ui/IconButton';
import { isSameStaff } from '../utils/records';
import { StatStrip } from '../ui/StatStrip';
import { LeadCardSkeleton } from '../components/leads/LeadCard';
import { leadTableStyles, LeadTableHeader } from '../components/leads/LeadTable';
import { colors } from '../theme/colors';
import { EmptyState } from '../ui/StateViews';
import { StyleSheet } from 'react-native';

export function LeadsListScreen({ changeLeadView, currentProfile, customers, filteredCustomers, followupCounts, handleSearchChange, handleSortLeads, isOnline, leadSort, leadView, loadCustomers, loadFollowups, loading, onRefresh, ownerStaffFilter, profiles, refreshing, renderLeadItem, renderLeadTableItem, search, searchRef, setActiveScreen, setOwnerStaffFilter, setSearch, setShowQrScanner, setShowSettingsModal, setTypeFilter, tableLeads, typeFilter }) {
  return (
<FadeSlideIn key="screen-list" from="left" duration={220} style={styles.screenBody}>

          {/* ── Search Bar ── */}
          <View style={styles.searchRow}>
            <View style={styles.searchInputContainer}>
              <Ionicons name="search" size={17} color="#94A3B8" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search name, phone, ID…"
                placeholderTextColor="#94A3B8"
                value={search}
                onChangeText={handleSearchChange}
              />
              {search ? (
                <ClearButton label="Clear search" onPress={() => { setSearch(''); searchRef.current = ''; loadCustomers(''); }} />
              ) : null}
            </View>
            <View style={styles.viewSwitch}>
              {[['table', 'list', 'Table view'], ['cards', 'grid', 'Card view']].map(([view, icon, label]) => (
                <TouchableOpacity
                  key={view}
                  style={[styles.viewSwitchBtn, leadView === view && styles.viewSwitchBtnActive]}
                  onPress={() => changeLeadView(view)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: leadView === view }}
                >
                  <Ionicons name={leadView === view ? icon : `${icon}-outline`} size={19} color={leadView === view ? '#FFFFFF' : '#64748B'} />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Enhanced Executive Stat Tiles (Preserving Brand Teal & Slate Theme) ── */}
          {(() => {
            const isOwner = currentProfile.role === 'owner';
            const roleCustomers = isOwner
              ? customers
              : customers.filter((c) => {
                  const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                  return isSameStaff(d.salesperson, currentProfile.name);
                });
            const displayPipeline = roleCustomers.reduce((sum, c) => {
              const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
              const val = Number(d.orderValue || d.quotationValue || d.tileBudget || 0);
              return sum + (isNaN(val) ? 0 : val);
            }, 0);
            const urgentCount = followupCounts.overdue + followupCounts.today;
            const inProgressCount = roleCustomers.filter((c) => {
              const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
              const s = (d.status || c.status || '').toLowerCase();
              return s.includes('quot') || s.includes('confirm') || s.includes('negot') || s.includes('contact');
            }).length;
            const pipelineStr = displayPipeline >= 100000
              ? `₹${(displayPipeline / 100000).toFixed(1)}L`
              : `₹${displayPipeline.toLocaleString('en-IN')}`;

            return (
              <StatStrip
                style={styles.statTileRow}
                items={[
                  { key: 'pipeline', label: 'Pipeline', value: pipelineStr, sub: `${roleCustomers.length} ${roleCustomers.length === 1 ? 'deal' : 'deals'}`, color: 'teal', icon: 'trending-up' },
                  { key: 'leads', label: 'Leads', value: String(roleCustomers.length), sub: `${inProgressCount} active`, color: 'blue', icon: 'people' },
                  {
                    key: 'due',
                    label: 'Due',
                    value: String(urgentCount),
                    sub: urgentCount > 0 ? (followupCounts.overdue > 0 ? `${followupCounts.overdue} overdue` : 'today') : 'All clear',
                    color: urgentCount === 0 ? 'green' : followupCounts.overdue > 0 ? 'red' : 'amber',
                    icon: urgentCount > 0 ? 'alarm' : 'checkmark-done',
                    onPress: () => {
                      setActiveScreen('followups');
                      loadFollowups();
                    },
                  },
                ]}
              />
            );
          })()}

          {/* ── Filter Tab Bar ── */}
          <View style={styles.filterTabBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabBarContent}>
              {currentProfile.role === 'owner' ? (
                [...new Set(['all', ...profiles.filter((p) => p.role === 'employee').map((p) => p.name)])].map((staff) => {
                  const isSelected = ownerStaffFilter === staff;
                  const count = staff === 'all'
                    ? customers.length
                    : customers.filter((c) => {
                        const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                        return isSameStaff(d.salesperson, staff);
                      }).length;
                  return (
                    <TouchableOpacity
                      key={staff}
                      onPress={() => setOwnerStaffFilter(staff)}
                      style={[styles.filterTab, isSelected && styles.filterTabActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterTabText, isSelected && styles.filterTabTextActive]}>
                        {staff === 'all' ? 'All Staff' : staff.split(' ')[0]}
                      </Text>
                      <View style={[styles.filterTabBadge, isSelected && styles.filterTabBadgeActive]}>
                        <Text style={[styles.filterTabBadgeText, isSelected && styles.filterTabBadgeTextActive]}>{count}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                [['all', 'All'], ['Building Owner', 'Owner'], ['Architect', 'Architect'], ['Mason', 'Mason']].map(([type, label]) => {
                  const isSelected = typeFilter === type;
                  const count = type === 'all'
                    ? filteredCustomers.length
                    : customers.filter((c) => {
                        const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                        return d.customerType === type
                          && isSameStaff(d.salesperson, currentProfile.name);
                      }).length;
                  return (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setTypeFilter(type)}
                      style={[styles.filterTab, isSelected && styles.filterTabActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterTabText, isSelected && styles.filterTabTextActive]}>{label}</Text>
                      <View style={[styles.filterTabBadge, isSelected && styles.filterTabBadgeActive]}>
                        <Text style={[styles.filterTabBadgeText, isSelected && styles.filterTabBadgeTextActive]}>{count}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>

          {/* ── Customer List ── */}
          {loading ? (
            <View style={{ paddingTop: 4 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <LeadCardSkeleton key={i} />
              ))}
            </View>
          ) : (
            <View style={leadView === 'table' ? leadTableStyles.frame : { flex: 1 }}>
            {leadView === 'table' && <LeadTableHeader sort={leadSort} onSort={handleSortLeads} />}
            <FlatList
              key={leadView}
              data={leadView === 'table' ? tableLeads : filteredCustomers}
              keyExtractor={(item, index) => item._id || item.customerId || String(index)}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 16 }}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              updateCellsBatchingPeriod={50}
              windowSize={9}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews={Platform.OS === 'android'}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
              }
              ListEmptyComponent={
                isOnline ? (
                  <EmptyState
                    icon={search ? 'search-outline' : 'people-outline'}
                    title={search ? 'No matches found' : 'No customers yet'}
                    message={search ? `Nothing matches "${search}". Try a name, phone or ID.` : 'Tap the + button to register your first customer.'}
                  />
                ) : (
                  <EmptyState
                    icon="cloud-offline-outline"
                    tone="danger"
                    title="Can't reach the desktop CRM"
                    message="Make sure the desktop app is running and both devices are on the same Wi-Fi."
                    actions={[
                      { label: 'Scan QR', icon: 'qr-code-outline', onPress: () => setShowQrScanner(true) },
                      { label: 'Server IP', icon: 'settings-outline', variant: 'outline', tone: 'neutral', onPress: () => setShowSettingsModal(true) },
                      { label: 'Retry', icon: 'refresh', variant: 'soft', onPress: onRefresh },
                    ]}
                  />
                )
              }
              renderItem={leadView === 'table' ? renderLeadTableItem : renderLeadItem}
            />
            </View>
          )}
        </FadeSlideIn>
  );
}

const styles = StyleSheet.create({
  screenBody: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingTop: 14,
    paddingHorizontal: 14,
  },
  // Search Bar
  viewSwitch: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 4,
    gap: 2,
    height: 48,
    alignItems: 'center',
  },
  viewSwitchBtn: { width: 36, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewSwitchBtnActive: { backgroundColor: '#2563EB' },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
    minWidth: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
    minWidth: 0,
  },
  // Executive Floating Stat Tiles (Teal & Slate Theme)
  statTileRow: {
    marginBottom: 12,
  },
  // Filter Tab Bar
  filterTabBar: {
    marginBottom: 12,
  },
  filterTabBarContent: {
    gap: 6,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterTabActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  filterTabText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterTabBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    minWidth: 18,
    alignItems: 'center',
  },
  filterTabBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  filterTabBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterTabBadgeTextActive: {
    color: '#FFFFFF',
  },
});
