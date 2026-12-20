/** Un navigateur ne permet pas d'empêcher la capture d'écran. */
export function preventCapture(): () => void {
  return () => undefined;
}
