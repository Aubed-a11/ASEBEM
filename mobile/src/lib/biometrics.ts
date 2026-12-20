/** Déverrouillage biométrique (Face ID, empreinte) : ne fait que débloquer le jeton stocké. */
import * as LocalAuthentication from 'expo-local-authentication';

export const biometrics = {
  async available() {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  },
  async authenticate(promptMessage: string) {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Annuler', disableDeviceFallback: false });
    return res.success;
  },
};
