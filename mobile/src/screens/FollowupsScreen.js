import { FadeSlideIn } from '../ui/motion';
import { MobileFollowupSheet } from '../components/followups/MobileFollowupSheet';

export function FollowupsScreen({ queue, currentProfile, customers, followupCounts, followupTab, followups, isOnline, loadFollowups, loadingFollowups, onRefresh, openWhatsApp, refreshing, setFollowupTab, setLoggingFollowupItem, setMarkingLostItem }) {
  return (
<FadeSlideIn key="screen-followups" from="right" duration={220} style={{ flex: 1 }}>
        <MobileFollowupSheet
          queue={queue}
          followups={queue.pending || queue.error ? [] : followups}
          customers={customers}
          counts={followupCounts}
          loading={loadingFollowups}
          refreshing={refreshing}
          onRefresh={onRefresh}
          activeTab={followupTab}
          onTabChange={(tab) => {
            setFollowupTab(tab);
            loadFollowups(tab);
          }}
          currentProfile={currentProfile}
          onLogActivity={(item) => setLoggingFollowupItem(item)}
          onRecordLost={(item) => setMarkingLostItem(item)}
          openWhatsApp={openWhatsApp}
          isOnline={isOnline}
        />
        </FadeSlideIn>
  );
}
