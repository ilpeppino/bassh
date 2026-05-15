import React, { forwardRef, useCallback, useImperativeHandle } from 'react';
import { LayoutChangeEvent, StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import { xtermHtml } from './xterm-bundle/xtermHtml';
import { useTerminalBridge, TerminalBridgeHandlers } from '@/hooks/useTerminalBridge';

export interface TerminalSettings {
  theme?: string;
  fontSize?: number;
  cursorStyle?: string;
  scrollback?: number;
}

export interface TerminalHandle {
  /** Write a plain string (local echo, banners). */
  write: (data: string) => void;
  /** Write SSH output base64-encoded by the native layer. */
  writeBase64: (base64: string) => void;
  clear: () => void;
  focus: () => void;
  setFontSize: (size: number) => void;
  /** Batch-apply theme/font/cursor/scrollback settings. */
  applySettings: (s: TerminalSettings) => void;
  /** Force xterm FitAddon to recompute cols×rows (e.g. after keyboard appears). */
  triggerRefit: () => void;
}

interface Props extends TerminalBridgeHandlers {
  style?: object;
}

const TerminalWebView = forwardRef<TerminalHandle, Props>(function TerminalWebView(
  { style, onReady, onInput, onResize },
  ref,
) {
  const {
    webViewRef,
    onMessage,
    writeToTerminal,
    writeBase64ToTerminal,
    clearTerminal,
    focusTerminal,
    setFontSize,
    applySettings,
    triggerRefit,
  } = useTerminalBridge({ onReady, onInput, onResize });

  useImperativeHandle(ref, () => ({
    write: writeToTerminal,
    writeBase64: writeBase64ToTerminal,
    clear: clearTerminal,
    focus: focusTerminal,
    setFontSize,
    applySettings,
    triggerRefit,
  }));

  // Refit whenever the WebView's on-screen dimensions change (keyboard show/hide, rotation).
  const onLayout = useCallback(
    (_: LayoutChangeEvent) => {
      triggerRefit();
    },
    [triggerRefit],
  );

  return (
    <WebView
      ref={webViewRef}
      style={[styles.webview, style]}
      source={{ html: xtermHtml, baseUrl: 'about:blank' }}
      originWhitelist={['*']}
      onMessage={onMessage}
      onLayout={onLayout}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      keyboardDisplayRequiresUserAction={false}
    />
  );
});

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: '#1e1e1e',
  },
});

export default TerminalWebView;
