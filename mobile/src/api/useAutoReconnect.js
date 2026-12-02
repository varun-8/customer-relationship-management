import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { apiClient } from './client';

const MAX_WAIT_MS = 20000;
const SETTLE_MS = 15000;

/**
 * While `active`, calls `onChange` shortly after the phone switches network (another Wi-Fi, or Wi-Fi back on).
 * Without this a switch is only noticed when the next refresh times out.
 */
export function useNetworkWatch(active, onChange) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!active) return undefined;
    let timer = null;
    let subscription = null;
    try {
      subscription = Network.addNetworkStateListener?.(() => {
        clearTimeout(timer);
        timer = setTimeout(() => onChangeRef.current(), 1500);
      });
    } catch (e) {}
    return () => {
      clearTimeout(timer);
      subscription?.remove?.();
    };
  }, [active]);
}

/**
 * Connects to the desktop CRM by itself while `enabled` (not connected yet, or offline).
 * It retries with growing pauses, immediately when the app is reopened or the phone changes network,
 * and does nothing in the background or after the user chose "Disconnect".
 */
export function useAutoReconnect(enabled, onConnected) {
  const [status, setStatus] = useState({ searching: false, message: '' });
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;
  const lastSuccessRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setStatus({ searching: false, message: '' });
      return undefined;
    }
    let stopped = false;
    let timer = null;
    let running = false;
    let attempt = 0;

    const schedule = (delay) => {
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(run, delay);
    };

    async function run() {
      if (stopped || running) return;
      if (AppState.currentState !== 'active') return; // resumed by the AppState listener
      running = true;
      try {
        if (!(await apiClient.isManualDisconnect())) {
          setStatus({ searching: true, message: 'Looking for your desktop CRM…' });
          const result = await apiClient.findDesktopServer({
            // every other retry only checks known addresses, to save battery
            fullScan: attempt % 2 === 0,
            shouldStop: () => stopped,
            onProgress: (message) => !stopped && setStatus({ searching: true, message }),
          });
          if (stopped) return;
          if (result.success) {
            lastSuccessRef.current = Date.now();
            setStatus({ searching: false, message: '' });
            onConnectedRef.current(result.host);
            return;
          }
          setStatus({ searching: false, message: 'Not found yet. Trying again automatically.' });
        }
      } finally {
        running = false;
      }
      attempt += 1;
      schedule(Math.min(MAX_WAIT_MS, 5000 * attempt));
    }

    const retryNow = (delay = 300) => {
      attempt = 0;
      schedule(delay);
    };

    // If the server answered moments ago but data still fails (e.g. database starting), don't hammer it
    schedule(Date.now() - lastSuccessRef.current < SETTLE_MS ? SETTLE_MS : 1200);

    const appSub = AppState.addEventListener('change', (state) => state === 'active' && retryNow());
    let netSub = null;
    try {
      netSub = Network.addNetworkStateListener?.((state) => state?.isConnected && retryNow(800));
    } catch (e) {}

    return () => {
      stopped = true;
      clearTimeout(timer);
      appSub.remove();
      netSub?.remove?.();
    };
  }, [enabled]);

  return status;
}
