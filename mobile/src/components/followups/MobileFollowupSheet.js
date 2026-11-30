import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Platform,
  Modal,
  Animated,
  Easing,
} from 'react-native';
import { Text, TextInput } from '../../ui/Text';
import { LinearGradient } from 'expo-linear-gradient';
import { callPhone } from '../../utils/contact';
import { ContactButtons } from '../../ui/ContactButtons';
import { InfoTable } from '../../ui/InfoTable';
import { ListItemIn } from '../../ui/motion';
import { accents } from '../../theme/accents';
import { StatStrip } from '../../ui/StatStrip';
import { isSameStaff, formatDay } from '../../utils/records';
import Ionicons from '@expo/vector-icons/Ionicons';
import { typography } from '../../theme/typography';

const formatRelativeUrgency = (nextFollowUp) => {
  if (!nextFollowUp) {
    return { label: 'No Date', color: '#64748B', bg: '#F1F5F9', border: '#E2E8F0', dot: '#94A3B8', isOverdue: false, isToday: false };
  }
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(nextFollowUp);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
    const look = (name, label, isOverdue = false, isToday = false) => {
      const a = accents[name];
      return { label, color: a.strong, bg: a.soft, border: a.line, dot: a.solid, accent: a.solid, isOverdue, isToday };
    };
    if (diffDays < 0) return look('red', `${Math.abs(diffDays)}d overdue`, true);
    if (diffDays === 0) return look('amber', 'Today', false, true);
    if (diffDays === 1) return look('blue', 'Tomorrow');
    return look('blue', `In ${diffDays}d (${nextFollowUp.split('-').slice(1).join('/')})`);
  } catch (e) {
    return { label: nextFollowUp, color: '#64748B', bg: '#F1F5F9', border: '#E2E8F0', dot: '#94A3B8', accent: '#CBD5E1', isOverdue: false, isToday: false };
  }
};

// customer type is information, not a status: one neutral style, only the icon differs
const TYPE_ICONS = { 'Building Owner': 'home-outline', Architect: 'business-outline', Mason: 'hammer-outline', Contractor: 'construct-outline', Engineer: 'compass-outline' };
const getCustomerTypeColors = (type) => ({ bg: '#F1F5F9', text: '#334155', border: '#E2E8F0', icon: TYPE_ICONS[type] || 'person-outline' });

const getRequirementChipStyle = (val) => {
  const v = (val || '').toLowerCase();
  if (v.includes('tile')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB' };
  if (v.includes('sanitary') || v.includes('bath') || v.includes('toilet') || v.includes('basin')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB' };
  if (v.includes('cp') || v.includes('tap') || v.includes('faucet') || v.includes('shower')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB' };
  if (v.includes('adhesive') || v.includes('grout')) return { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569' };
  return { bg: '#F8FAFC', border: '#E2E8F0', text: '#334155' };
};

export function MobileFollowupSheet({
  followups,
  customers = [],
  counts,
  loading,
  refreshing,
  onRefresh,
  activeTab,
  onTabChange,
  currentProfile,
  onLogActivity,
  onRecordLost,
  openWhatsApp,
  isOnline = true,
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [selectedDetailItem, setSelectedDetailItem] = useState(null);
  const [detailTab, setDetailTab] = useState('overview'); // 'overview' | 'specs' | 'timeline'

  // Smooth detail modal animations
  const detailFadeAnim = useRef(new Animated.Value(0)).current;
  const detailSlideAnim = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    if (selectedDetailItem) {
      Animated.parallel([
        Animated.timing(detailFadeAnim, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(detailSlideAnim, {
          toValue: 0,
          duration: 250,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      detailFadeAnim.setValue(0);
      detailSlideAnim.setValue(40);
    }
  }, [selectedDetailItem]);

  const handleCloseDetail = () => {
    Animated.parallel([
      Animated.timing(detailFadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(detailSlideAnim, {
        toValue: 40,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setSelectedDetailItem(null);
    });
  };

  const handleTabSwitch = (tab) => {
    setDetailTab(tab);
  };

  // Check if active profile is an employee / sales person
  const isEmployee = Boolean(
    currentProfile && currentProfile.role !== 'owner' && currentProfile.name
  );
  const staffName = currentProfile?.name ? currentProfile.name.trim().toLowerCase() : '';

  // Filter leads to only active follow-ups and logged-in salesperson's records if employee
  const staffScopedFollowups = useMemo(() => {
    if (!followups || followups.length === 0) return [];

    // Strictly exclude Order Confirmed, Won, and Lost Sales leads from active queue
    const activeOnly = followups.filter((f) => {
      const st = (f.status || '').toLowerCase();
      const isConfirmed =
        f.status === 'Order Confirmed' ||
        st === 'order confirmed' ||
        st.includes('confirmed') ||
        st.includes('won');
      const isLost = st.includes('lost');
      return !isConfirmed && !isLost && st !== 'archived';
    });

    if (!isEmployee || !staffName) return activeOnly;
    return activeOnly.filter((f) => isSameStaff(f.salesperson, staffName));
  }, [followups, isEmployee, staffName]);

  // Compute dynamic counts strictly for the active user's scope
  const activeCounts = useMemo(() => {
    if (counts && (counts.today !== undefined || counts.overdue !== undefined || counts.upcoming !== undefined)) {
      return counts;
    }
    // Fallback: calculate from staffScopedFollowups
    let today = 0;
    let upcoming = 0;
    let overdue = 0;
    staffScopedFollowups.forEach((f) => {
      if (f.bucket === 'today') today += 1;
      else if (f.bucket === 'overdue') overdue += 1;
      else upcoming += 1;
    });
    return {
      today,
      upcoming,
      overdue,
      total: staffScopedFollowups.length,
    };
  }, [counts, staffScopedFollowups]);

  // Filter followups based on search text
  const displayedFollowups = useMemo(() => {
    const baseList = staffScopedFollowups || [];
    if (!localSearch.trim()) return baseList;
    const q = localSearch.toLowerCase().trim();
    return baseList.filter((f) => {
      const name = String(f.customerName || '').toLowerCase();
      const phone = String(f.phone || '').toLowerCase();
      const id = String(f.customerId || '').toLowerCase();
      const req = (typeof f.requirement === 'string' ? f.requirement : Array.isArray(f.requirement) ? f.requirement.join(' ') : '').toLowerCase();
      return name.includes(q) || phone.includes(q) || id.includes(q) || req.includes(q);
    });
  }, [staffScopedFollowups, localSearch]);

  // Match selected detail item with full customer record from parent list
  const fullDetailItem = useMemo(() => {
    if (!selectedDetailItem) return null;
    const match = (customers || []).find(
      (c) => c.customerId === selectedDetailItem.customerId || c._id === selectedDetailItem._id
    );
    if (!match) return selectedDetailItem;
    const d = match.data instanceof Map ? Object.fromEntries(match.data) : (match.data || match);
    return {
      ...selectedDetailItem,
      ...d,
    };
  }, [selectedDetailItem, customers]);

  const detailUrgency = fullDetailItem ? formatRelativeUrgency(fullDetailItem.nextFollowUp) : null;
  const detailTypeColors = fullDetailItem ? getCustomerTypeColors(fullDetailItem.customerType) : null;
  const detailReqText = fullDetailItem
    ? Array.isArray(fullDetailItem.requirement)
      ? fullDetailItem.requirement.join(', ')
      : (fullDetailItem.requirement || 'Tiles & Sanitary Wares')
    : '';

  const reqItems = useMemo(() => {
    if (!fullDetailItem?.requirement) return [];
    if (Array.isArray(fullDetailItem.requirement)) return fullDetailItem.requirement;
    return String(fullDetailItem.requirement)
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }, [fullDetailItem?.requirement]);

  const tempPill = useMemo(() => {
    const t = String(fullDetailItem?.leadTemperature || 'Hot').toLowerCase();
    if (t === 'hot') return { bg: '#FFFFFF', border: '#DC2626', text: '#DC2626', icon: 'flame' };
    if (t === 'warm') return { bg: '#FFFFFF', border: '#B45309', text: '#B45309', icon: 'flash' };
    return { bg: '#FFFFFF', border: '#2563EB', text: '#2563EB', icon: 'calendar' };
  }, [fullDetailItem?.leadTemperature]);

  // Parse discussion history to construct a vertical activity timeline
  const activityTimeline = useMemo(() => {
    if (!fullDetailItem?.notes || !fullDetailItem.notes.trim()) return [];
    const lines = fullDetailItem.notes.split('\n');
    const list = [];
    lines.forEach((line) => {
      if (!line.trim()) return;
      // Match format: [YYYY-MM-DD] Outcome: DiscussionNotes
      const match = line.match(/^\[([\d-]+)\]\s*(.*?):\s*(.*)$/);
      if (match) {
        list.push({
          date: match[1],
          outcome: match[2],
          notes: match[3],
        });
      } else {
        list.push({
          date: '',
          outcome: 'Activity Logged',
          notes: line,
        });
      }
    });
    return list.reverse(); // Newest first
  }, [fullDetailItem?.notes]);

  const formatTimelineDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const monthIndex = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        if (months[monthIndex]) {
          return `${day} ${months[monthIndex]} ${parts[0]}`;
        }
      }
      return dateStr;
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <View style={styles.container}>
      {/* Offline Status & Cloud Reconnect Banner */}
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <View style={styles.offlineDot} />
            <Text style={styles.offlineBannerText}>
              Offline Mode • Showing {displayedFollowups.length} local leads
            </Text>
          </View>
          <TouchableOpacity
            style={styles.offlineRetryBtn}
            onPress={onRefresh}
            activeOpacity={0.7}
          >
            <Text style={styles.offlineRetryBtnText}>Sync Now</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Screen Header & Executive Quick Stats Summary ── */}
      <View style={styles.sheetHeaderWrapper}>
        <View style={styles.sheetTopTitleRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Text style={styles.sheetTopTitle}>
                  {isEmployee ? 'Follow-ups' : 'Showroom Follow-ups'}
                </Text>
                <View style={styles.sheetTopCountBadge}>
                  <Text style={styles.sheetTopCountBadgeText}>{activeCounts?.total || 0}</Text>
                </View>
              </View>
              <Text style={styles.sheetTopSubtitle}>
                {isEmployee
                  ? 'Active callback queue & scheduled reminders'
                  : 'Showroom active customer follow-ups & callbacks'}
              </Text>
            </View>

          </View>
        </View>

        {/* Modern Compact Interactive Stat Filter Cards */}
        <View style={styles.headerStatGrid}>
          {(() => {
            const statItems = [
              {
                id: 'today',
                label: 'Due Today',
                icon: 'time',
                count: activeCounts?.today || 0,
                accentColor: '#2563EB',
                activeBorder: '#2563EB',
                activeBg: '#EFF6FF',
                iconBg: '#DBEAFE',
                valBg: '#F1F5F9',
                subText: (activeCounts?.today || 0) > 0 ? `${activeCounts.today} Pending` : 'All Clear',
              },
              {
                id: 'overdue',
                label: 'Overdue',
                icon: 'alert-circle',
                count: activeCounts?.overdue || 0,
                accentColor: (activeCounts?.overdue || 0) > 0 ? '#DC2626' : '#64748B',
                activeBorder: '#DC2626',
                activeBg: '#FEF2F2',
                iconBg: (activeCounts?.overdue || 0) > 0 ? '#FEF2F2' : '#F1F5F9',
                valBg: (activeCounts?.overdue || 0) > 0 ? '#FEF2F2' : '#F1F5F9',
                subText: (activeCounts?.overdue || 0) > 0 ? `${activeCounts.overdue} Action Req.` : 'Zero Backlog',
              },
              {
                id: 'upcoming',
                label: 'Upcoming',
                icon: 'calendar',
                count: activeCounts?.upcoming || 0,
                accentColor: '#2563EB',
                activeBorder: '#2563EB',
                activeBg: '#EFF6FF',
                iconBg: '#DBEAFE',
                valBg: '#F1F5F9',
                subText: (activeCounts?.upcoming || 0) > 0 ? `${activeCounts.upcoming} Scheduled` : 'None Due',
              },
              {
                id: 'all',
                label: 'All Leads',
                icon: 'layers',
                count: activeCounts?.total || 0,
                accentColor: '#334155',
                activeBorder: '#475569',
                activeBg: '#F8FAFC',
                iconBg: '#E2E8F0',
                valBg: '#F1F5F9',
                subText: `${activeCounts?.total || 0} Total Active`,
              },
            ];

            // four equal columns that double as the filter tabs
            const SHORT_LABEL = { today: 'Due today', overdue: 'Overdue', upcoming: 'Upcoming', all: 'All' };
            return (
              <StatStrip
                items={statItems.map((tab) => ({
                  key: tab.id,
                  label: SHORT_LABEL[tab.id] || tab.label,
                  value: String(tab.count),
                  color: { today: 'amber', overdue: 'red', upcoming: 'blue' }[tab.id] || 'teal',
                  selected: activeTab === tab.id,
                  onPress: () => onTabChange(tab.id),
                }))}
              />
            );
          })()}
        </View>
      </View>

      {/* In-List Search Toolbar */}
      <View style={styles.filterToolbar}>
        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search follow-ups by customer name, phone or ID..."
            placeholderTextColor="#94A3B8"
            value={localSearch}
            onChangeText={setLocalSearch}
          />
          {localSearch ? (
            <TouchableOpacity onPress={() => setLocalSearch('')} style={styles.clearSearchBtn}>
              <Text style={{ fontSize: 12, color: '#64748B', fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* 3. Follow-up Cards List */}
      {loading && (!displayedFollowups || displayedFollowups.length === 0) ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color="#2563EB" />
          <Text style={styles.loadingText}>Fetching your follow-ups schedule...</Text>
        </View>
      ) : (
        <FlatList
          data={displayedFollowups || []}
          keyExtractor={(item, index) => item._id || item.customerId || `fu_${item.phone}_${index}`}
          extraData={{ activeTab, refreshing, isEmployee, staffName }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 16, paddingTop: 4 }}
          refreshControl={
            <RefreshControl refreshing={refreshing || (loading && displayedFollowups.length > 0)} onRefresh={onRefresh} tintColor="#2563EB" />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>
                {localSearch
                  ? 'No matching leads found'
                  : isEmployee
                  ? `No leads scheduled in this section`
                  : 'Follow-up Queue is Clear!'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {localSearch
                  ? `No leads match "${localSearch}" in your pipeline.`
                  : activeTab === 'today'
                  ? 'All scheduled calls for today are cleared. Great job!'
                  : activeTab === 'overdue'
                  ? 'Zero overdue leads in your pipeline.'
                  : 'No scheduled reminders in this section.'}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const urgency = formatRelativeUrgency(item.nextFollowUp);
            const initial = (item.customerName || 'C').charAt(0).toUpperCase();
            const typeColors = getCustomerTypeColors(item.customerType);

            const accentBorderColor = urgency.dot;

            return (
              <ListItemIn index={index}>
              <TouchableOpacity
                style={[styles.card, { borderLeftColor: accentBorderColor, borderLeftWidth: 3 }]}
                activeOpacity={0.75}
                onPress={() => {
                  setDetailTab('overview');
                  setSelectedDetailItem(item);
                }}
              >
                {/* Header Row: Avatar, Customer Name & Relative Urgency Pill */}
                <View style={styles.cardHeader}>
                  <View style={[styles.avatarCircle, { backgroundColor: urgency.bg, borderColor: urgency.border }]}>
                    <Text style={[styles.avatarText, { color: urgency.color }]}>{initial}</Text>
                  </View>

                  <View style={{ flex: 1, marginLeft: 10, marginRight: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <Text style={styles.customerName} numberOfLines={2}>
                        {item.customerName || 'Unnamed Lead'}
                      </Text>
                      {item.customerId && (
                        <View style={styles.idBadge}>
                          <Text style={styles.idBadgeText}>#{item.customerId}</Text>
                        </View>
                      )}
                    </View>

                    {item.phone || item.location ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                        {item.phone ? (
                          <Text style={styles.metaPhone} numberOfLines={1}>
                            {item.phone}
                          </Text>
                        ) : null}
                        {item.phone && item.location ? <Text style={styles.metaDot}>•</Text> : null}
                        {item.location ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name="location" size={10.5} color="#2563EB" style={{ marginRight: 2 }} />
                            <Text style={styles.metaLocation} numberOfLines={1}>
                              {item.location}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>

                  {/* Relative Urgency Pill */}
                  <View style={[styles.urgencyBadge, { backgroundColor: urgency.bg, borderColor: urgency.border }]}>
                    <Text style={[styles.urgencyLabel, { color: urgency.color }]}>
                      {urgency.label}
                    </Text>
                  </View>
                </View>

                {/* Middle Info Strip: Customer Type Badge & Requirement Tag */}
                <View style={styles.cardMiddleRow}>
                  {item.customerType ? (
                    <View style={[styles.cardTypePill, { backgroundColor: typeColors.bg, borderColor: typeColors.border }]}>
                      <Ionicons name={typeColors.icon || 'person-outline'} size={11} color={typeColors.text} style={{ marginRight: 3.5 }} />
                      <Text style={[styles.cardTypePillText, { color: typeColors.text }]}>
                        {item.customerType}
                      </Text>
                    </View>
                  ) : null}

                  {item.requirement ? (
                    <View style={styles.cardReqTag}>
                      <Text style={styles.cardReqTagText} numberOfLines={1}>
                        {Array.isArray(item.requirement) ? item.requirement.join(', ') : item.requirement}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Footer Strip: Valuation & Tap Chevron */}
                <View style={styles.cardFooterStrip}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {item.quotationValue ? (
                      <View style={styles.valuationBadge}>
                        <Text style={styles.footerValuationText}>
                          ₹{Number(item.quotationValue || 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.footerValuationMuted}>Quote Pending</Text>
                    )}
                  </View>

                  <ContactButtons phone={item.phone} name={item.customerName} onWhatsApp={() => openWhatsApp(item)} size={36} />
                </View>
              </TouchableOpacity>
              </ListItemIn>
            );
          }}
        />
      )}

      {/* 4. Professional Lead Detail Sheet */}
      {/* 4. Professional Lead Detail Sheet */}
      <Modal
        visible={Boolean(selectedDetailItem)}
        transparent
        animationType="none"
        onRequestClose={handleCloseDetail}
      >
        <Animated.View style={[styles.modalOverlay, { opacity: detailFadeAnim }]}>
          <Animated.View
            style={[
              styles.detailSheet,
              {
                transform: [{ translateY: detailSlideAnim }],
              },
            ]}
          >
            {/* Drag Handle */}
            <View style={styles.sheetHandleWrapper}>
              <View style={styles.sheetHandle} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>

              {/* ── Hero Header: Name, Type, Location, ID ── */}
              <View style={styles.dHeroSection}>
                <View style={styles.dHeroTop}>
                  <LinearGradient
                    colors={['#2563EB', '#2563EB']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.dHeroAvatarBox}
                  >
                    <Text style={styles.dHeroAvatarLetter}>
                      {(fullDetailItem?.customerName || 'C').charAt(0).toUpperCase()}
                    </Text>
                  </LinearGradient>

                  <View style={{ flex: 1 }}>
                    <View style={styles.dHeroNameRow}>
                      <Text style={styles.dHeroName} numberOfLines={2}>
                        {fullDetailItem?.customerName || 'Customer'}
                      </Text>
                      {fullDetailItem?.customerId && (
                        <View style={styles.dHeroIdPill}>
                          <Text style={styles.dHeroIdPillText}>#{fullDetailItem.customerId}</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.dHeroMetaRow}>
                      {fullDetailItem?.customerType && (
                        <View style={[styles.dHeroTypePill, { backgroundColor: detailTypeColors?.bg || '#FFFBEB', borderColor: detailTypeColors?.border || '#FDE68A' }]}>
                          <Ionicons name={detailTypeColors?.icon || 'person-outline'} size={12} color={detailTypeColors?.text || '#B45309'} style={{ marginRight: 4 }} />
                          <Text style={[styles.dHeroTypePillText, { color: detailTypeColors?.text || '#B45309' }]}>
                            {fullDetailItem.customerType}
                          </Text>
                        </View>
                      )}

                      {fullDetailItem?.phone && (
                        <View style={styles.dHeroPhoneBadge}>
                          <Ionicons name="call-outline" size={11} color="#2563EB" style={{ marginRight: 3 }} />
                          <Text style={styles.dHeroPhoneText}>{fullDetailItem.phone}</Text>
                        </View>
                      )}

                      {fullDetailItem?.location && (
                        <View style={styles.dHeroLocationBadge}>
                          <Ionicons name="location" size={12} color="#2563EB" style={{ marginRight: 3 }} />
                          <Text style={styles.dHeroLocation} numberOfLines={1}>
                            {fullDetailItem.location}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleCloseDetail}
                    style={styles.dCloseBtn}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={18} color="#64748B" />
                  </TouchableOpacity>
                </View>

                {/* Follow-up Status Ribbon */}
                {detailUrgency && (
                  <View style={[styles.dStatusRibbon, { backgroundColor: detailUrgency.bg, borderColor: detailUrgency.border }]}>
                    <View style={[styles.dStatusDot, { backgroundColor: detailUrgency.dot || detailUrgency.accent }]} />
                    <Text style={[styles.dStatusText, { color: detailUrgency.color, fontWeight: '700' }]}>
                      {detailUrgency.label}
                    </Text>
                    {fullDetailItem?.nextFollowUp && (
                      <Text style={styles.dStatusDateText}>
                        • Next Due: {formatDay(fullDetailItem.nextFollowUp, true)}
                      </Text>
                    )}
                  </View>
                )}
              </View>

              {/* ── Segmented Tabs ── */}
              <View style={styles.dSegmentTrack}>
                <TouchableOpacity
                  style={[styles.dSegmentBtn, detailTab === 'overview' && styles.dSegmentBtnActive]}
                  onPress={() => handleTabSwitch('overview')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dSegmentBtnText, detailTab === 'overview' && styles.dSegmentBtnTextActive]}>
                    Overview
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.dSegmentBtn, detailTab === 'specs' && styles.dSegmentBtnActive]}
                  onPress={() => handleTabSwitch('specs')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dSegmentBtnText, detailTab === 'specs' && styles.dSegmentBtnTextActive]}>
                    Specs & Site
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.dSegmentBtn, detailTab === 'timeline' && styles.dSegmentBtnActive]}
                  onPress={() => handleTabSwitch('timeline')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dSegmentBtnText, detailTab === 'timeline' && styles.dSegmentBtnTextActive]}>
                    Timeline{activityTimeline.length > 0 ? ` (${activityTimeline.length})` : ''}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.dTabContentWrapper}>
                {/* ── TAB 1: OVERVIEW ── */}
                {detailTab === 'overview' && (
                  <View>
                    {/* 1-Tap Action Call & WhatsApp Buttons */}
                    {fullDetailItem?.phone ? (
                      <View style={styles.detailHeroActionsRow}>
                        <TouchableOpacity
                          style={styles.detailActionBtnCall}
                          onPress={() => callPhone(fullDetailItem.phone)}
                          accessibilityRole="button"
                          accessibilityLabel="Call"
                          activeOpacity={0.8}
                        >
                          <View style={styles.detailActionIconCircleCall}>
                            <Ionicons name="call" size={15} color="#1D4ED8" />
                          </View>
                          <Text style={styles.detailActionBtnCallText}>Call</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.detailActionBtnWhatsApp}
                          onPress={() => openWhatsApp(fullDetailItem)}
                          accessibilityRole="button"
                          accessibilityLabel="WhatsApp"
                          activeOpacity={0.8}
                        >
                          <View style={styles.detailActionIconCircleWA}>
                            <Ionicons name="logo-whatsapp" size={17} color="#047857" />
                          </View>
                          <Text style={styles.detailActionBtnWhatsAppText}>WhatsApp</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}

                    {/* Deal Valuation & Pipeline Banner (Clean Pure White Card) */}
                    <View style={styles.dValuationBanner}>
                      <View style={styles.dValuationTopRow}>
                        <View>
                          <Text style={styles.dValuationLabel}>Quotation Value</Text>
                          <Text style={styles.dValuationAmount}>
                            ₹ {Number(fullDetailItem?.quotationValue || 0).toLocaleString('en-IN')}
                          </Text>
                        </View>

                        <View style={styles.dValuationBadgesCol}>
                          <View style={[styles.dPriorityPill, { backgroundColor: '#FFFFFF', borderColor: tempPill.border }]}>
                            <Ionicons name={tempPill.icon} size={13} color={tempPill.text} style={{ marginRight: 4 }} />
                            <Text style={[styles.dPriorityPillText, { color: tempPill.text }]}>
                              {fullDetailItem?.leadTemperature || 'Hot'}
                            </Text>
                          </View>
                          {fullDetailItem?.status ? (
                            <View style={styles.dStagePill}>
                              <Text style={styles.dStagePillText}>{fullDetailItem.status}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      {fullDetailItem?.tileBudget ? (
                        <View style={styles.dBudgetChip}>
                          <Ionicons name="wallet-outline" size={14} color="#2563EB" />
                          <Text style={styles.dBudgetChipText}>
                            Tile Budget: ₹ {Number(fullDetailItem.tileBudget).toLocaleString('en-IN')}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Next Reminder & Target Objective Card */}
                    {detailUrgency && (
                      <View style={[styles.dReminderCard, { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }]}>
                        <View style={styles.dReminderHead}>
                          <View style={styles.dReminderLeft}>
                            <View style={[styles.dStatusDot, { backgroundColor: detailUrgency.dot || detailUrgency.accent }]} />
                            <Text style={[styles.dReminderTitle, { color: detailUrgency.color }]}>
                              {detailUrgency.label}
                            </Text>
                          </View>
                          {fullDetailItem?.nextFollowUp && (
                            <Text style={[styles.dReminderDate, { color: '#0F172A' }]}>
                              {formatDay(fullDetailItem.nextFollowUp, true)}
                            </Text>
                          )}
                        </View>

                        {fullDetailItem?.lastReason && fullDetailItem.lastReason.trim() !== '' ? (
                          <View style={styles.dObjectiveBox}>
                            <Text style={styles.dObjectiveLabel}>
                              TARGET OBJECTIVE
                            </Text>
                            <Text style={styles.dObjectiveText}>
                              {fullDetailItem.lastReason.split(': ').slice(1).join(': ') || fullDetailItem.lastReason}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    )}

                    {/* Requirement Snapshot Card */}
                    <View style={styles.dSection}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="cube-outline" size={16} color="#2563EB" />
                          <Text style={styles.dSectionTitle}>Requirement Snapshot</Text>
                        </View>
                        <TouchableOpacity onPress={() => handleTabSwitch('specs')} activeOpacity={0.7} style={styles.dSectionLinkBtn}>
                          <Text style={styles.dSectionLinkText}>All Specs ›</Text>
                        </TouchableOpacity>
                      </View>

                      {reqItems.length > 0 ? (
                        <View style={styles.dTagRow}>
                          {reqItems.map((req, idx) => {
                            return (
                              <View
                                key={idx}
                                style={[
                                  styles.dTagChip,
                                  { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' },
                                ]}
                              >
                                <Text style={[styles.dTagChipText, { color: '#0F172A' }]}>{req}</Text>
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        <Text style={styles.dNotesEmpty}>No specific tile requirement tagged yet.</Text>
                      )}

                      {fullDetailItem?.approxQuantity ? (
                        <View style={styles.dMetricHighlightChip}>
                          <Text style={styles.dMetricHighlightText}>
                            {fullDetailItem.approxQuantity} sq.ft flooring coverage
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Recent Activity Card */}
                    <View style={styles.dSection}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="chatbubbles-outline" size={16} color="#2563EB" />
                          <Text style={styles.dSectionTitle}>Recent Interaction</Text>
                        </View>
                        {activityTimeline.length > 0 && (
                          <TouchableOpacity onPress={() => handleTabSwitch('timeline')} activeOpacity={0.7} style={styles.dSectionLinkBtn}>
                            <Text style={styles.dSectionLinkText}>Timeline ({activityTimeline.length}) ›</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {activityTimeline.length > 0 ? (
                        <View style={styles.dRecentActivityBox}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={styles.dRecentOutcomeBadge}>
                              <Text style={styles.dRecentOutcomeText}>{activityTimeline[0].outcome}</Text>
                            </View>
                            {activityTimeline[0].date ? (
                              <Text style={styles.timelineDate}>{formatTimelineDate(activityTimeline[0].date)}</Text>
                            ) : null}
                          </View>
                          <Text style={styles.timelineNotes}>"{activityTimeline[0].notes.trim()}"</Text>
                        </View>
                      ) : (
                        <Text style={styles.dNotesEmpty}>
                          No activity logged yet. Tap "Log Activity" below after speaking with the customer.
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                {/* ── TAB 2: SPECS & SITE ── */}
                {detailTab === 'specs' && (
                  <View style={{ paddingHorizontal: 14 }}>
                    <InfoTable
                      title="Material requirements"
                      icon="cube-outline"
                      accent="blue"
                      rows={[
                        { key: 'req', label: 'Requirement', value: reqItems },
                        { key: 'qty', label: 'Approx. quantity', value: fullDetailItem?.approxQuantity ? `${fullDetailItem.approxQuantity} sq.ft` : '' },
                        { key: 'san', label: 'Sanitary ware', value: String(fullDetailItem?.sanitaryRequirement || '') },
                        { key: 'adh', label: 'Adhesives & grouts', value: String(fullDetailItem?.adhesiveRequirement || '') },
                        { key: 'cross', label: 'Cross-sell interest', value: Array.isArray(fullDetailItem?.crossSell) ? fullDetailItem.crossSell : String(fullDetailItem?.crossSell || '') },
                      ]}
                    />
                    <InfoTable
                      title="Site progress"
                      icon="construct-outline"
                      accent="amber"
                      rows={[
                        { key: 'stage', label: 'Construction phase', value: String(fullDetailItem?.houseStage || '') },
                        { key: 'loc', label: 'Site location', value: String(fullDetailItem?.location || '') },
                      ]}
                    />
                    <InfoTable
                      title="Sales & contact"
                      icon="people-outline"
                      accent="teal"
                      rows={[
                        { key: 'staff', label: 'Assigned staff', value: String(fullDetailItem?.salesperson || '') },
                        { key: 'source', label: 'Enquiry source', value: String(fullDetailItem?.leadSource || '') },
                        { key: 'phone', label: 'Phone', value: String(fullDetailItem?.phone || ''), emphasis: true },
                      ]}
                    />
                  </View>
                )}

                {/* ── TAB 3: TIMELINE ── */}
                {detailTab === 'timeline' && (
                  <View style={styles.dSection}>
                    <View style={styles.dSectionHead}>
                      <Ionicons name="time-outline" size={16} color="#2563EB" />
                      <Text style={styles.dSectionTitle}>Customer Activity Timeline</Text>
                    </View>

                    {activityTimeline.length > 0 ? (
                      <View style={styles.timelineContainer}>
                        <View style={styles.timelineVerticalLine} />

                        {activityTimeline.map((act, index) => {
                          const outcomeLower = act.outcome.toLowerCase();
                          const isPositive = outcomeLower.includes('won') || outcomeLower.includes('confirmed') || outcomeLower.includes('order');
                          const isNegative = outcomeLower.includes('lost') || outcomeLower.includes('postponed');
                          const dotColor = isPositive ? '#2563EB' : isNegative ? '#DC2626' : '#2563EB';

                          return (
                            <View key={index} style={styles.timelineItem}>
                              <View style={[styles.timelineBullet, { backgroundColor: '#FFFFFF', borderColor: dotColor }]}>
                                <View style={[styles.timelineBulletInner, { backgroundColor: dotColor }]} />
                              </View>

                              <View style={styles.timelineContent}>
                                <View style={styles.timelineHeaderRow}>
                                  <Text style={[styles.timelineTitle, { color: dotColor, fontWeight: '700' }]}>
                                    {act.outcome}
                                  </Text>
                                  {act.date ? (
                                    <Text style={styles.timelineDate}>
                                      {formatTimelineDate(act.date)}
                                    </Text>
                                  ) : null}
                                </View>
                                <Text style={styles.timelineNotes}>"{act.notes.trim()}"</Text>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={{ paddingVertical: 18, alignItems: 'center' }}>
                        <Text style={styles.dNotesEmpty}>
                          No history notes logged yet. Log callbacks or visits to begin your customer activity timeline.
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>

            </ScrollView>

            {/* ── Action Footer ── */}
            <View style={styles.dActionFooter}>
              <TouchableOpacity
                style={styles.dLogActivityBtn}
                onPress={() => {
                  const item = selectedDetailItem;
                  handleCloseDetail();
                  onLogActivity(item);
                }}
                activeOpacity={0.85}
              >
                <View style={styles.dLogActivityGradient}>
                  <Ionicons name="create-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.dLogActivityText}>Log Activity</Text>
                </View>
              </TouchableOpacity>


              <TouchableOpacity
                style={styles.dMarkLostBtn}
                onPress={() => {
                  const item = selectedDetailItem;
                  handleCloseDetail();
                  onRecordLost(item);
                }}
                activeOpacity={0.85}
              >
                <View style={styles.dMarkLostGradient}>
                  <Ionicons name="close-circle-outline" size={16} color="#DC2626" style={{ marginRight: 4 }} />
                  <Text style={styles.dMarkLostText}>Lost</Text>
                </View>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  sheetTopTitleRow: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  sheetTopTitle: {
    fontFamily: typography.fontHeading,
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  sheetTopCountBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  sheetTopCountBadgeText: {
    fontFamily: typography.fontHeading,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563EB',
    fontVariant: ['tabular-nums'],
  },
  sheetTopSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: '#64748B',
    marginTop: 2.5,
    fontWeight: '500',
  },
  employeeIdentityChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  employeeIdentityChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  filterTabBar: {
    marginBottom: 8,
  },
  filterTabBarContent: {
    gap: 8,
    paddingVertical: 2,
    paddingHorizontal: 14,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  filterTabActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  filterTabText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '700',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterTabBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 22,
    alignItems: 'center',
  },
  filterTabBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  filterTabBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterTabBadgeTextActive: {
    color: '#FFFFFF',
  },
  filterToolbar: {
    paddingHorizontal: 14,
    marginBottom: 8,
    gap: 6,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '500',
    paddingVertical: 0,
  },
  clearSearchBtn: {
    padding: 4,
  },
  employeeIdentityBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
  },
  employeeIdentityText: {
    fontSize: 11,
    color: '#2563EB',
    fontWeight: '600',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  offlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#DC2626',
  },
  offlineBannerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  offlineRetryBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  offlineRetryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  emptyBox: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2563EB',
  },
  customerName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  idBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  idBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  metaPhone: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  metaDot: {
    fontSize: 11,
    color: '#CBD5E1',
  },
  metaLocation: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  urgencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  urgencyLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  sheetHeaderWrapper: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
    marginBottom: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  headerIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerStatGrid: {
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 8,
    gap: 8,
  },
  headerStatRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'stretch',
  },
  headerStatCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 58,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  headerStatCardActive: {
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  headerStatLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    marginRight: 6,
  },
  headerStatIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerStatTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  headerStatLabel: {
    fontFamily: typography.fontHeading,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  headerStatSubText: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
    letterSpacing: -0.1,
  },
  headerStatValWrapper: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerStatVal: {
    fontFamily: typography.fontHeading,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  activeStatIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
  },
  cardMiddleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  cardTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  cardTypePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardReqTag: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 1,
  },
  cardReqTagText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  valuationBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cardFooterStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerValuationText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  footerValuationMuted: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  tapToViewText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  chevronIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: '#94A3B8',
    marginLeft: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  detailSheet: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '93%',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 12,
  },
  sheetHandleWrapper: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },

  /* ── Hero Header ── */
  dHeroSection: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 8,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  dHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dHeroAvatarBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  dHeroAvatarLetter: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dHeroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  dHeroName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  dHeroIdPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dHeroIdPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  dHeroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
    flexWrap: 'wrap',
  },
  dHeroTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  dHeroTypePillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  dHeroLocationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    maxWidth: 220,
  },
  dHeroLocation: {
    fontSize: 11.5,
    color: '#2563EB',
    fontWeight: '700',
  },
  dHeroPhoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  dHeroPhoneText: {
    fontSize: 11.5,
    color: '#2563EB',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dCloseBtnText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '700',
  },
  dStatusRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 12,
  },
  dStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  dStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dStatusDateText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },

  /* ── 1-Tap Action Call & WhatsApp Buttons ── */
  detailHeroActionsRow: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginTop: 12,
    gap: 10,
  },
  detailActionBtnCall: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 5,
    elevation: 0,
    minHeight: 50,
  },
  detailActionIconCircleCall: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
  detailActionBtnCallText: {
    fontFamily: typography.fontHeading,
    color: '#1D4ED8',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: -0.2,
  },
  detailActionBtnWhatsApp: {
    flex: 1,
    backgroundColor: '#ECFDF5',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    shadowColor: '#047857',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 5,
    elevation: 0,
    minHeight: 50,
  },
  detailActionIconCircleWA: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
    shadowRadius: 2,
    elevation: 0,
  },
  detailActionBtnWhatsAppText: {
    fontFamily: typography.fontHeading,
    color: '#047857',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: -0.2,
  },

  /* ── Modern Lightweight Segmented Tabs ── */
  dSegmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 14,
    marginTop: 12,
    gap: 4,
  },
  dSegmentBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dSegmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  dSegmentBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  dSegmentBtnTextActive: {
    fontWeight: '700',
    color: '#2563EB',
  },
  dTabContentWrapper: {
    flex: 1,
  },

  /* ── Deal Valuation & Pipeline Banner ── */
  dValuationBanner: {
    backgroundColor: '#EFF6FF',
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1.2,
    borderColor: '#BFDBFE',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  dValuationTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  dValuationLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  dValuationAmount: {
    fontSize: 26,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: -0.5,
    marginTop: 3,
  },
  dValuationBadgesCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  dPriorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  dPriorityPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dStagePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  dStagePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  dBudgetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#DBEAFE',
  },
  dBudgetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563EB',
  },

  /* ── Reminder & Objective Card ── */
  dReminderCard: {
    marginHorizontal: 14,
    marginTop: 10,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  dReminderHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dReminderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dReminderTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  dReminderDate: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  dObjectiveBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  dObjectiveLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  dObjectiveText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 16,
  },

  /* ── Tag Chips & Metric Highlights ── */
  dTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  dTagChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 7,
  },
  dTagChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  dSectionLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  dSectionLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  dMetricHighlightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
  },
  dMetricHighlightText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  dRecentActivityBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 9,
    padding: 10,
    marginTop: 4,
  },
  dRecentOutcomeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  dRecentOutcomeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },

  /* ── Info Grid Tiles (legacy fallback) ── */
  dInfoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: 14,
    marginTop: 10,
    gap: 8,
  },
  dInfoTile: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: '46%',
    flexGrow: 1,
  },
  dInfoTileHighlight: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: '46%',
    flexGrow: 1,
  },
  dInfoTileLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  dInfoTileValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  dInfoTileValueGreen: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#2563EB',
  },

  /* ── Info Sections ── */
  dSection: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  dSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  dSectionIconBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dSectionIcon: {
    fontSize: 13,
  },
  dSectionIconLetter: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.2,
  },
  dSectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.1,
  },
  dSectionBody: {
    fontSize: 13.5,
    color: '#334155',
    fontWeight: '600',
    lineHeight: 19,
  },
  dSectionMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    marginVertical: 2,
  },
  dSectionMetaLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  dSectionMetaVal: {
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '700',
    maxWidth: '65%',
    textAlign: 'right',
  },

  /* ── Notes Card ── */
  dNotesCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dNotesBubble: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderLeftWidth: 3,
    borderLeftColor: '#B45309',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 2,
  },
  dNotesQuote: {
    fontSize: 13,
    color: '#B45309',
    fontStyle: 'italic',
    lineHeight: 19,
    fontWeight: '500',
  },
  dNotesEmpty: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
    lineHeight: 18,
    marginTop: 2,
  },
  dNotesTimestamp: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 8,
  },

  /* ── Action Footer ── */
  dActionFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 3,
  },
  dLogActivityBtn: {
    flex: 2,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  dLogActivityGradient: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    backgroundColor: '#2563EB',
  },
  dLogActivityIcon: {
    fontSize: 16,
    color: '#2563EB',
    fontWeight: '700',
  },
  dLogActivityText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },

  dMarkLostBtn: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    shadowColor: '#FECACA',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 1,
  },
  dMarkLostGradient: {
    height: 50,
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  dMarkLostIcon: {
    fontSize: 14,
    color: '#DC2626',
    fontWeight: '700',
  },
  dMarkLostText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
    letterSpacing: -0.1,
  },

  /* ── Activity Timeline Styles ── */
  timelineContainer: {
    marginTop: 8,
    position: 'relative',
  },
  timelineVerticalLine: {
    position: 'absolute',
    left: 9,
    top: 10,
    bottom: 10,
    width: 2,
    backgroundColor: '#E2E8F0',
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  timelineBullet: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    marginRight: 10,
  },
  timelineBulletInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timelineContent: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  timelineTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  timelineDate: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '700',
  },
  timelineNotes: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
    lineHeight: 18,
  },
  timelineObjectiveBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FFFBEB',
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#B45309',
  },
  timelineObjectiveLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
    letterSpacing: 0.1,
    marginBottom: 2,
  },
  timelineObjectiveVal: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
    lineHeight: 17,
  },
});

