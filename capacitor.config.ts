import type { CapacitorConfig } from '@capacitor/cli'
import native from './native.config.json' with { type: 'json' }

const config: CapacitorConfig = {
  appId: native.appId,
  appName: native.appName,
  webDir: 'dist',
  backgroundColor: '#f4f2ee',
  ios: { contentInset: 'never', scheme: 'App' },
  plugins: {
    SplashScreen: { launchShowDuration: 3000, backgroundColor: '#f4f2ee', showSpinner: false },
    Keyboard: { resize: 'native' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'banner', 'list'] },
  },
}

export default config
