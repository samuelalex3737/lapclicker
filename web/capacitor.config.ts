import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The LapClicker Android app: the phone app built with `npm run build:android`, served inside the
 * app from http://localhost (the origin the laptop agent accepts, see docs/PROTOCOL.md).
 */
const config: CapacitorConfig = {
  appId: 'io.github.samuelalex3737.lapclicker',
  appName: 'LapClicker',
  webDir: 'dist-android',
  server: {
    // http, not https: the app talks to laptops on the LAN over plain ws:// and http://, which an
    // https page could not reach (mixed content). http://localhost still counts as secure, so
    // Web Crypto (auth.prove) works.
    androidScheme: 'http',
    hostname: 'localhost',
  },
  android: {
    // Web content debugging only in debug builds.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    AdMob: {},
  },
}

export default config
