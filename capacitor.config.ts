import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.yiyun.mobile',
  appName: 'yiyunmusic',
  webDir: 'dist-mobile',
  android: {
    allowMixedContent: true
  },
  server: {
    androidScheme: 'https'
  }
}

export default config
