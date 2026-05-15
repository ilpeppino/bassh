import { useCallback, useRef } from 'react';
import WebView, { WebViewMessageEvent } from 'react-native-webview';

// Messages flowing WebView → RN
export type WebViewMessage =
  | { type: 'ready'; cols: number; rows: number }
  | { type: 'input'; data: string }
  | { type: 'resize'; cols: number; rows: number };

// Messages flowing RN → WebView (dispatched via window.rnMessage)
type RNMessage =
  | { type: 'output'; data: string; encoding?: 'base64' }
  | { type: 'clear' }
  | { type: 'focus' }
  | { type: 'resize' }
  | { type: 'setFontSize'; size: number }
  | { type: 'setTheme'; name: string }
  | { type: 'setCursorStyle'; style: string }
  | { type: 'setScrollback'; size: number }
  | { type: 'applySettings'; theme?: string; fontSize?: number; cursorStyle?: string; scrollback?: number };

export interface TerminalBridgeHandlers {
  onReady?: (cols: number, rows: number) => void;
  onInput?: (data: string) => void;
  onResize?: (cols: number, rows: number) => void;
}

export function useTerminalBridge(handlers: TerminalBridgeHandlers) {
  const webViewRef = useRef<WebView>(null);

  const send = useCallback((msg: RNMessage) => {
    const js = `window.rnMessage(${JSON.stringify(JSON.stringify(msg))}); true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  // Plain string write (local echo, demo banners)
  const writeToTerminal = useCallback(
    (data: string) => send({ type: 'output', data }),
    [send],
  );

  // Base64-encoded binary write (SSH output from the native layer)
  const writeBase64ToTerminal = useCallback(
    (data: string) => send({ type: 'output', data, encoding: 'base64' }),
    [send],
  );

  const clearTerminal = useCallback(() => send({ type: 'clear' }), [send]);

  const focusTerminal = useCallback(() => send({ type: 'focus' }), [send]);

  const setFontSize = useCallback(
    (size: number) => send({ type: 'setFontSize', size }),
    [send],
  );

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let msg: WebViewMessage;
      try {
        msg = JSON.parse(event.nativeEvent.data) as WebViewMessage;
      } catch {
        return;
      }
      if (msg.type === 'ready') {
        handlers.onReady?.(msg.cols, msg.rows);
      } else if (msg.type === 'input') {
        handlers.onInput?.(msg.data);
      } else if (msg.type === 'resize') {
        handlers.onResize?.(msg.cols, msg.rows);
      }
    },
    [handlers],
  );

  const applySettings = useCallback(
    (s: { theme?: string; fontSize?: number; cursorStyle?: string; scrollback?: number }) =>
      send({ type: 'applySettings', ...s }),
    [send],
  );

  const triggerRefit = useCallback(() => send({ type: 'resize' }), [send]);

  return { webViewRef, onMessage, writeToTerminal, writeBase64ToTerminal, clearTerminal, focusTerminal, setFontSize, applySettings, triggerRefit };
}
