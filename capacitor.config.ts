import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.yiyun.mobile',
  appName: 'yiyunmusic',
  webDir: 'dist-mobile',
  android: {
    allowMixedContent: true
  },
  plugins: {
    // 原生 HTTP：绕过 WebView 的跨域限制，直连网易云
    CapacitorHttp: {
      enabled: true
    }
  },
  server: {
    androidScheme: 'https'
  }
}

export default config
