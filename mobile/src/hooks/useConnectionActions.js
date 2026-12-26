import { apiClient } from '../api/client';
import { Alert } from 'react-native';

export function useConnectionActions({ currentProfile, initData, loadBranding, loadCustomers, loadFormSchema, loadStaffProfiles, serverHost, setAutoDetecting, setConnectionStatus, setIsOnline, setIsPairedState, setServerHost, setShowQrScanner, setShowSettingsModal, setTestingConn }) {
const handleTestConnection = async () => {
    setTestingConn(true);
    setConnectionStatus(null);
    try {
      const res = await apiClient.testConnection(serverHost);
      if (res?.success) {
        setConnectionStatus({ success: true, message: 'Connected to Desktop Server!' });
        setIsOnline(true);
        setIsPairedState(true);
        setShowQrScanner(false);
        await apiClient.setApiBase(res.host || serverHost);
        await apiClient.setPairedStatus(true);
        apiClient.sendDeviceHeartbeat(currentProfile, 'Manual Connection');
        await Promise.allSettled([loadFormSchema(), loadCustomers(), loadBranding(), loadStaffProfiles()]);
      } else {
        setConnectionStatus({
          success: false,
          message: `Could not connect: ${res?.error || 'Server unreachable'}. Verify your PC is on the same Wi-Fi.`,
        });
        setIsOnline(false);
      }
    } catch (e) {
      setConnectionStatus({
        success: false,
        message: `Could not connect: ${e?.message || 'Unexpected connection error'}.`,
      });
      setIsOnline(false);
    } finally {
      setTestingConn(false);
    }
  };

  const handleQrConnected = async (scannedUrl) => {
    const resolvedUrl = Array.isArray(scannedUrl) ? scannedUrl[0] : scannedUrl;
    if (!resolvedUrl || typeof resolvedUrl !== 'string') return;
    try {
      setServerHost(resolvedUrl);
      await apiClient.setApiBase(resolvedUrl);
      await apiClient.setPairedStatus(true);
      setIsPairedState(true);
      setIsOnline(true);
      setShowQrScanner(false);
      setShowSettingsModal(false);
      setConnectionStatus({ success: true, message: `Connected to Desktop Server at ${resolvedUrl}!` });
      apiClient.sendDeviceHeartbeat(currentProfile, 'Paired via QR Code');
      Alert.alert(
        'Paired Successfully',
        `Mobile CRM is now connected to your Desktop server at:\n${resolvedUrl}\n\nConnection saved. You will connect automatically next time!`,
        [{ text: 'Great!', style: 'default' }]
      );
      await initData(true);
    } catch (e) {
      setConnectionStatus({ success: false, message: e?.message || 'Could not save desktop connection.' });
      Alert.alert('Pairing Error', e?.message || 'Could not save desktop connection. Please scan again.');
    }
  };

  const handleAutoDetect = async () => {
    setAutoDetecting(true);
    setConnectionStatus({ success: false, message: 'Scanning the Wi-Fi network for the desktop CRM...' });
    try {
      const res = await apiClient.autoDetectServer((statusText) => {
        setConnectionStatus({ success: false, message: statusText });
      });
      if (res.success) {
        setServerHost(res.host);
        await apiClient.setApiBase(res.host);
        await apiClient.setPairedStatus(true);
        setIsOnline(true);
        setIsPairedState(true);
        setShowQrScanner(false);
        setShowSettingsModal(false);
        setConnectionStatus({ success: true, message: `Connected to Desktop CRM at ${res.host}!` });
        apiClient.sendDeviceHeartbeat(currentProfile, 'Auto-Discovered & Paired');
        Alert.alert(
          'Desktop CRM Found',
          `Automatically connected to CRM server at:\n${res.host}\n\nConnection saved!`,
          [{ text: 'Sync Now', onPress: () => initData(true) }]
        );
        await initData(true);
      } else {
        setConnectionStatus({ success: false, message: res.error || 'Desktop server not found on Wi-Fi.' });
        Alert.alert(
          'Auto-Detection Result',
          'Could not find the Desktop server on this subnet. Please open Desktop CRM and scan the pairing QR code.',
          [
            { text: 'Scan QR Code', onPress: () => { setShowSettingsModal(false); setShowQrScanner(true); } },
            { text: 'OK', style: 'cancel' },
          ]
        );
      }
    } catch (e) {
      setConnectionStatus({ success: false, message: e.message || 'Auto-detection failed.' });
    } finally {
      setAutoDetecting(false);
    }
  };

  return { handleAutoDetect, handleQrConnected, handleTestConnection };
}
