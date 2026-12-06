import { requireOptionalNativeModule } from 'expo-modules-core';
import { DynamicIconKey } from '../types/app';

interface DynamicAppIconNative {
  getAvailableIcons(): string[];
  getAppIcon(): string;
  setAppIcon(name: string): void;
}

interface SplashDownloadNative {
  download(url: string, destinationPath: string, maxBytes: number, timeoutMs: number): Promise<void>;
}

const dynamicIconModule = requireOptionalNativeModule<DynamicAppIconNative>('DoorbellDostDynamicAppIcon');
const splashDownloadModule = requireOptionalNativeModule<SplashDownloadNative>('DoorbellDostSplashDownload');

export const DoorbellDostNative = {
  isDynamicIconSupported: Boolean(dynamicIconModule),

  getAvailableIcons(): DynamicIconKey[] {
    if (dynamicIconModule) {
      try {
        return dynamicIconModule.getAvailableIcons() as DynamicIconKey[];
      } catch {
        // Fallback for Expo Go / Web preview
      }
    }
    return ['default', 'diwali', 'independence_day', 'navratri'];
  },

  getCurrentAppIcon(): DynamicIconKey {
    if (dynamicIconModule) {
      try {
        const current = dynamicIconModule.getAppIcon();
        return (current === 'doorbelldost' ? 'default' : current) as DynamicIconKey;
      } catch {
        // Fallback
      }
    }
    return 'default';
  },

  setAppIcon(iconKey: DynamicIconKey): { appliedNatively: boolean } {
    if (dynamicIconModule) {
      try {
        dynamicIconModule.setAppIcon(iconKey === 'default' ? 'doorbelldost' : iconKey);
        return { appliedNatively: true };
      } catch {
        return { appliedNatively: false };
      }
    }
    return { appliedNatively: false };
  },

  async prefetchSplashAsset(url: string, localPath: string): Promise<boolean> {
    if (!splashDownloadModule) return false;
    try {
      await splashDownloadModule.download(url, localPath, 2_000_000, 10_000);
      return true;
    } catch {
      return false;
    }
  },
};
