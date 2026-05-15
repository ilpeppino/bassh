import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Returns true when the software keyboard is visible.
 * When a hardware keyboard is connected the software keyboard never shows,
 * so this will be false — the caller hides the accessory bar in that case.
 */
export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return visible;
}
