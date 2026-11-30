/**
 * Text and TextInput in the desktop's typeface (Plus Jakarta Sans).
 *
 * A custom font on Android has no synthetic bold, so every weight is its own font file: this picks the file that
 * matches the style's fontWeight. Until the fonts are loaded (or if they fail to load) the phone's own font is used.
 * Monospace text (customer IDs, addresses) keeps its monospace font.
 */
import React, { forwardRef, useContext } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, StyleSheet } from 'react-native';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';

export const appFonts = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
};

const FAMILY_BY_WEIGHT = {
  100: 'PlusJakartaSans_400Regular',
  200: 'PlusJakartaSans_400Regular',
  300: 'PlusJakartaSans_400Regular',
  400: 'PlusJakartaSans_400Regular',
  normal: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_700Bold',
  bold: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
  900: 'PlusJakartaSans_800ExtraBold',
};

let fontsReady = false;
export const setAppFontsReady = (ready) => {
  fontsReady = ready;
};

const InsideText = React.createContext(false);

const withAppFont = (style, nested) => {
  if (!fontsReady) return style;
  const flat = StyleSheet.flatten(style) || {};
  if (flat.fontFamily && /mono|menlo|courier/i.test(flat.fontFamily)) return style;
  // a nested piece of text with no weight of its own keeps its parent's font
  if (nested && !flat.fontWeight && !flat.fontFamily) return style;
  const fontFamily = FAMILY_BY_WEIGHT[flat.fontWeight || 400] || FAMILY_BY_WEIGHT[400];
  return [style, { fontFamily, fontWeight: 'normal' }];
};

export const Text = forwardRef(function AppText({ style, children, ...props }, ref) {
  const nested = useContext(InsideText);
  return (
    <NativeText ref={ref} {...props} style={withAppFont(style, nested)}>
      <InsideText.Provider value>{children}</InsideText.Provider>
    </NativeText>
  );
});

export const TextInput = forwardRef(function AppTextInput({ style, ...props }, ref) {
  return <NativeTextInput ref={ref} {...props} style={withAppFont(style, false)} />;
});
