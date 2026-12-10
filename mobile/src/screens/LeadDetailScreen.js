import { ScrollView, View, TouchableOpacity } from 'react-native';
import { getStatusBadgeStyle, formatShortDate, formatStatusLabel, DETAIL_TABLE_LOOK, buildDetailRows } from '../utils/leadHelpers';
import { FadeSlideIn } from '../ui/motion';
import { Text } from '../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { QuickActions } from '../ui/QuickActions';
import { callPhone } from '../utils/contact';
import { SECTIONS } from '../constants/leadSections';
import { InfoTable } from '../ui/InfoTable';
import { Button } from '../ui/Button';
import { StyleSheet, Platform } from 'react-native';
import { useState } from 'react';
import { MobileQuotationModal } from '../components/quotations/MobileQuotationModal';

export function LeadDetailScreen({ activeFields, getBadgeStyle, handleEditCustomer, openWhatsApp, selectedCustomer, setLoggingFollowupItem }) {
  const [showQuotes, setShowQuotes] = useState(false);
  return (
<>
<ScrollView style={styles.detailScrollView} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
          {(() => {
            const data = selectedCustomer.data instanceof Map
              ? Object.fromEntries(selectedCustomer.data)
              : (selectedCustomer.data || selectedCustomer);
            const initial = (data.customerName || 'C').charAt(0).toUpperCase();
            const badgeStyle = getBadgeStyle(data.customerType);
            const statusStyle = getStatusBadgeStyle(data.status);
            const phone = data.mobilePhone || data.phone || '';

            // Registered date
            const regDate = selectedCustomer.createdAt || selectedCustomer.entryDate || data.entryDate;
            const regDateStr = regDate ? formatShortDate(regDate) : 'Recent';

            // Parse discussion history to construct a vertical activity timeline
            const notesStr = data.notes || '';
            const lines = notesStr.split('\n');
            const activityTimeline = [];
            lines.forEach((line) => {
              if (!line.trim()) return;
              const match = line.match(/^\[([\d-]+)\]\s*(.*?):\s*(.*)$/);
              if (match) {
                activityTimeline.push({
                  date: match[1],
                  outcome: match[2],
                  notes: match[3],
                });
              } else {
                activityTimeline.push({
                  date: '',
                  outcome: 'Activity Logged',
                  notes: line,
                });
              }
            });
            activityTimeline.reverse();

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
              <FadeSlideIn key={`profile-${selectedCustomer.customerId}`} from="right">
                <View style={{ height: 12 }} />
                {/* 2. Hero Customer Identity Card (Web CRM Inspired) */}
                <View style={styles.detailHeroCard}>
                  <View style={styles.detailHeroHeaderRow}>
                    <View style={styles.detailAvatar}>
                      <Text style={styles.detailAvatarText}>{initial}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailCustomerName} numberOfLines={3}>
                        {data.customerName || 'Customer Profile'}
                      </Text>
                      <View style={styles.detailIdLocationRow}>
                        <View style={styles.detailIdPill}>
                          <Text style={styles.detailIdPillText}>#{selectedCustomer.customerId || 'CUS-000000'}</Text>
                        </View>
                        {data.location ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <Ionicons name="location-outline" size={12} color="#64748B" />
                            <Text style={styles.detailLocationText} numberOfLines={1}>{data.location}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.heroEditBtn}
                      onPress={() => handleEditCustomer(selectedCustomer)}
                      accessibilityRole="button"
                      accessibilityLabel="Edit customer"
                    >
                      <Ionicons name="create-outline" size={19} color="#2563EB" />
                    </TouchableOpacity>
                  </View>

                  {/* Classification & Status Badges */}
                  <View style={styles.detailBadgesRow}>
                    <View style={[styles.typePill, { backgroundColor: badgeStyle.bg, borderColor: badgeStyle.border }]}>
                      <Text style={[styles.typePillText, { color: badgeStyle.text }]}>
                        {data.customerType || 'Building Owner'}
                      </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusStyle.dot }]} />
                      <Text style={[styles.statusPillText, { color: statusStyle.text }]}>
                        {formatStatusLabel(data.status)}
                      </Text>
                    </View>
                  </View>

                  {/* Subtitle Details Line */}
                  <View style={styles.detailSubtitleRow}>
                    <Text style={styles.detailSubtitleText}>
                      Registered: <Text style={styles.detailSubtitleBold}>{regDateStr}</Text>
                      {'  •  '}
                      Staff: <Text style={styles.detailSubtitleBold}>{data.salesperson || 'Showroom Team'}</Text>
                    </Text>
                  </View>

                  <QuickActions
                    style={{ marginTop: 14 }}
                    actions={[
                      ...(phone
                        ? [
                            { key: 'call', label: 'Call', icon: 'call', color: 'blue', onPress: () => callPhone(phone) },
                            { key: 'wa', label: 'WhatsApp', icon: 'logo-whatsapp', color: 'green', onPress: () => openWhatsApp({ ...data, phone, customerId: selectedCustomer.customerId }) },
                          ]
                        : []),
                      { key: 'quote', label: 'Quotation', icon: 'document-text', color: 'blue', onPress: () => setShowQuotes(true) },
                      { key: 'log', label: 'Log Activity', icon: 'create', color: 'teal', onPress: () => setLoggingFollowupItem(selectedCustomer) },
                    ]}
                  />
                </View>

                {/* 4. Details tables, generated from the published form (same fields as the desktop) */}
                {SECTIONS.map((section) => (
                  <InfoTable
                    key={section.id}
                    title={section.title}
                    {...DETAIL_TABLE_LOOK[section.id]}
                    style={{ marginHorizontal: 12 }}
                    rows={buildDetailRows(section, activeFields, data)}
                  />
                ))}

                {/* Section C: Activity Timeline (Vertical History List) */}
                <View style={styles.cleanDetailSectionCard}>
                  <View style={styles.cleanSectionHeader}>
                    <View style={[styles.cleanSectionIconBadge, { backgroundColor: '#EFF6FF' }]}>
                      <Ionicons name="time-outline" size={15} color="#2563EB" />
                    </View>
                    <Text style={styles.cleanSectionTitle}>Activity Timeline</Text>
                  </View>

                  {activityTimeline.length > 0 ? (
                    <View style={styles.timelineContainer}>
                      <View style={styles.timelineVerticalLine} />

                      {activityTimeline.map((act, index) => {
                        const outcomeLower = act.outcome.toLowerCase();
                        const isPositive = outcomeLower.includes('won') || outcomeLower.includes('confirmed') || outcomeLower.includes('order');
                        const isNegative = outcomeLower.includes('lost') || outcomeLower.includes('postponed');
                        const dotColor = isPositive ? '#2563EB' : isNegative ? '#DC2626' : '#2563EB';
                        const dotBg = isPositive ? '#EFF6FF' : isNegative ? '#FEF2F2' : '#EFF6FF';

                        return (
                          <View key={index} style={styles.timelineItem}>
                            <View style={[styles.timelineBullet, { backgroundColor: dotBg, borderColor: dotColor }]}>
                              <View style={[styles.timelineBulletInner, { backgroundColor: dotColor }]} />
                            </View>

                            <View style={styles.timelineContent}>
                              <View style={styles.timelineHeaderRow}>
                                <Text style={[styles.timelineTitle, { color: dotColor }]}>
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
                    <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                      <Text style={{ fontSize: 11.5, color: '#94A3B8', fontStyle: 'italic' }}>
                        No history notes logged yet. Log callbacks or visits to begin your customer activity timeline.
                      </Text>
                    </View>
                  )}

                  {data.lastReason && data.lastReason.trim() !== '' && (
                    <View style={styles.timelineObjectiveBox}>
                      <Text style={styles.timelineObjectiveLabel}>Latest Target Objective:</Text>
                      <Text style={styles.timelineObjectiveVal}>
                        {data.lastReason.split(': ').slice(1).join(': ') || data.lastReason}
                      </Text>
                    </View>
                  )}
                </View>

                <Button
                  title="Edit customer"
                  icon="create-outline"
                  onPress={() => handleEditCustomer(selectedCustomer)}
                  fullWidth
                  style={{ marginHorizontal: 12, marginTop: 4 }}
                />
              </FadeSlideIn>
            );
          })()}
        </ScrollView>
<MobileQuotationModal visible={showQuotes} customer={selectedCustomer} onClose={() => setShowQuotes(false)} />
</>
  );
}

const styles = StyleSheet.create({
  heroEditBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  // Customer Detail Screen Styles — Ultra-Modern Mobile Overhaul
  // ── Detail Screen ──
  detailScrollView: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  detailHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  detailHeroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  detailAvatar: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  detailAvatarText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2563EB',
  },
  detailCustomerName: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.4,
    lineHeight: 22,
  },
  detailIdLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
    flexWrap: 'wrap',
  },
  detailIdPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  detailIdPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  detailLocationText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  detailBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  detailSubtitleRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  detailSubtitleText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  detailSubtitleBold: {
    color: '#0F172A',
    fontWeight: '700',
  },
  typePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  typePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  // ── Detail Section Cards ──
  cleanDetailSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1.5,
  },
  cleanSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cleanSectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanSectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    flex: 1,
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
