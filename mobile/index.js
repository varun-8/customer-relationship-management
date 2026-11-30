import './src/devDiagnostics';
import { registerRootComponent } from 'expo';
import { useFonts } from 'expo-font';
import { appFonts, setAppFontsReady } from './src/ui/Text';
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './src/ui/Text';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from './App';
import { ToastProvider } from './src/ui/Toast';
import { Button } from './src/ui/Button';
import { colors } from './src/ui/tokens';

// Last line of defence: a render error shows a friendly recovery screen instead of a white screen / crash.
class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Root ErrorBoundary Caught]:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.emoji}>⚠️</Text>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.subtitle}>
              The app hit an unexpected problem. Your saved data on the desktop is safe.
            </Text>
            {this.state.error?.message ? (
              <Text style={styles.detail} numberOfLines={3}>
                {this.state.error.message}
              </Text>
            ) : null}
            <Button title="Reload App" icon="refresh" onPress={this.handleReload} fullWidth style={{ marginTop: 18 }} />
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  emoji: { fontSize: 38, marginBottom: 10 },
  title: { fontSize: 19, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  subtitle: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19, marginTop: 6 },
  detail: {
    fontSize: 11.5,
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    marginTop: 14,
    alignSelf: 'stretch',
    textAlign: 'center',
  },
});

function Root() {
  // wait for the typeface so text does not jump; if it cannot load, the phone's own font is used
  const [loaded, failed] = useFonts(appFonts);
  if (!loaded && !failed) return null;
  setAppFontsReady(Boolean(loaded));

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <ToastProvider>
          <App />
        </ToastProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

registerRootComponent(Root);
