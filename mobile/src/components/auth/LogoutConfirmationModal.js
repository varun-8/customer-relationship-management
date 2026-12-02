import { View, Modal } from 'react-native';
import { Text } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { StyleSheet } from 'react-native';

// Professional Vector Logout Icon (Door Frame + Exit Arrow)
export function LogoutVectorIcon({ size = 20, color = '#DC2626' }) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* Door frame */}
      <View
        style={{
          position: 'absolute',
          left: 1,
          top: 1,
          bottom: 1,
          width: size * 0.45,
          borderWidth: 1.8,
          borderColor: color,
          borderRightWidth: 0,
          borderRadius: 2.5,
        }}
      />
      {/* Arrow stem */}
      <View
        style={{
          position: 'absolute',
          left: size * 0.28,
          width: size * 0.52,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
      {/* Arrow top head */}
      <View
        style={{
          position: 'absolute',
          right: 1.5,
          top: size * 0.5 - 4.5,
          width: 5.5,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {/* Arrow bottom head */}
      <View
        style={{
          position: 'absolute',
          right: 1.5,
          bottom: size * 0.5 - 4.5,
          width: 5.5,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

// Executive Logout Confirmation Modal Component
export function LogoutConfirmationModal({ visible, currentProfile, onClose, onConfirmLogout }) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.logoutModalOverlay}>
        <View style={styles.logoutModalCard}>
          <View style={styles.logoutModalIconBadge}>
            <LogoutVectorIcon size={24} color="#DC2626" />
          </View>

          <Text style={styles.logoutModalTitle}>Sign Out</Text>
          <Text style={styles.logoutModalSubtitle}>
            Are you sure you want to end your current session? You will need your credentials to sign in again.
          </Text>

          {currentProfile ? (
            <View style={styles.logoutModalProfileCard}>
              <View style={styles.profileAvatarMini}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#2563EB' }}>{String(currentProfile.name || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logoutModalProfileName} numberOfLines={1}>
                  {currentProfile.name}
                </Text>
                <Text style={styles.logoutModalProfileRole}>
                  {currentProfile.roleTitle || (currentProfile.role === 'owner' ? 'Showroom Owner' : 'Sales Executive')}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.logoutModalActionsRow}>
            <Button title="Cancel" variant="outline" tone="neutral" onPress={onClose} style={{ flex: 1 }} />

            <Button title="Log Out" icon="log-out-outline" tone="danger" onPress={onConfirmLogout} style={{ flex: 1.3 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  profileAvatarMini: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Executive Logout Confirmation Modal Styles
  logoutModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoutModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logoutModalIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoutModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  logoutModalSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  logoutModalProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    width: '100%',
    marginBottom: 18,
  },
  logoutModalProfileName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  logoutModalProfileRole: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  logoutModalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
});
