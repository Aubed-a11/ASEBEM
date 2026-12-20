// Configuration dynamique : ajoute Firebase seulement quand ses fichiers sont fournis.
// En local : placer les fichiers dans mobile/firebase/ (dossier ignoré par Git).
// Sur EAS : déclarer GOOGLE_SERVICES_JSON et GOOGLE_SERVICE_INFO_PLIST comme variables de type fichier.
const fs = require('fs');

module.exports = ({ config }) => {
  const androidFile = process.env.GOOGLE_SERVICES_JSON || './firebase/google-services.json';
  const iosFile = process.env.GOOGLE_SERVICE_INFO_PLIST || './firebase/GoogleService-Info.plist';
  const hasAndroid = fs.existsSync(androidFile);
  const hasIos = fs.existsSync(iosFile);
  if (!hasAndroid && !hasIos) return config; // mode démo ou build sans push

  return {
    ...config,
    android: {
      ...config.android,
      ...(hasAndroid && { googleServicesFile: androidFile }),
      permissions: [...(config.android?.permissions ?? []), 'POST_NOTIFICATIONS'],
    },
    ios: {
      ...config.ios,
      ...(hasIos && { googleServicesFile: iosFile }),
      entitlements: { ...(config.ios?.entitlements ?? {}), 'aps-environment': 'production' },
      infoPlist: { ...(config.ios?.infoPlist ?? {}), UIBackgroundModes: ['remote-notification'] },
    },
    plugins: [
      ...(config.plugins ?? []),
      '@react-native-firebase/app',
      '@react-native-firebase/messaging',
      // React Native Firebase exige des frameworks statiques sur iOS
      ['expo-build-properties', { ios: { useFrameworks: 'static' } }],
    ],
  };
};
