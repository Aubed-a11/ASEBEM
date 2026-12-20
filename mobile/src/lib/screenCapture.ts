import * as ScreenCapture from 'expo-screen-capture';

/** Bloque la capture d'écran tant que l'écran sensible est affiché (§18.1). */
export function preventCapture(): () => void {
  void ScreenCapture.preventScreenCaptureAsync();
  return () => void ScreenCapture.allowScreenCaptureAsync();
}
