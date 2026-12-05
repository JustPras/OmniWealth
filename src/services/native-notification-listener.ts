export interface NativeCapturedNotification {
  id: string;
  packageName: string;
  title: string;
  text: string;
  timestamp: number;
}

export interface NativeListenerStatus {
  supported: boolean;
  permissionGranted: boolean;
  serviceConnected: boolean;
  syncEnabled: boolean;
  pendingCount: number;
  monitoredPackageCount: number;
}

interface NativeSyncModuleShape {
  isNotificationAccessEnabled(): Promise<boolean>;
  getListenerStatus(): Promise<NativeListenerStatus>;
  openNotificationAccessSettings(): Promise<boolean>;
  setSyncEnabled(enabled: boolean): Promise<void>;
  setMonitoredPackages(packages: string[]): Promise<void>;
  consumePendingNotifications(): Promise<NativeCapturedNotification[]>;
  scanActiveNotificationsNow?(): Promise<NativeCapturedNotification[]>;
}

const EVENT_PENDING = 'OmniNativeNotificationPending';

function getReactNativeModules(): {
  isAndroid: boolean;
  nativeModule: NativeSyncModuleShape | null;
  NativeEventEmitterCtor: (new (module: any) => any) | null;
} {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native');
    const isAndroid = rn?.Platform?.OS === 'android';
    const nativeModule = (rn?.NativeModules?.OmniNotificationSync ?? null) as NativeSyncModuleShape | null;
    const NativeEventEmitterCtor = rn?.NativeEventEmitter ?? null;
    return { isAndroid, nativeModule, NativeEventEmitterCtor };
  } catch {
    return { isAndroid: false, nativeModule: null, NativeEventEmitterCtor: null };
  }
}

export const NativeNotificationListener = {
  isSupported(): boolean {
    const { isAndroid, nativeModule } = getReactNativeModules();
    return Boolean(isAndroid && nativeModule);
  },

  async isNotificationAccessEnabled(): Promise<boolean> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return false;
    try {
      return Boolean(await nativeModule.isNotificationAccessEnabled());
    } catch {
      return false;
    }
  },

  async getListenerStatus(): Promise<NativeListenerStatus> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) {
      return {
        supported: false,
        permissionGranted: false,
        serviceConnected: false,
        syncEnabled: false,
        pendingCount: 0,
        monitoredPackageCount: 0,
      };
    }
    try {
      return await nativeModule.getListenerStatus();
    } catch {
      return {
        supported: true,
        permissionGranted: false,
        serviceConnected: false,
        syncEnabled: false,
        pendingCount: 0,
        monitoredPackageCount: 0,
      };
    }
  },

  async openNotificationAccessSettings(): Promise<boolean> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return false;
    try {
      return Boolean(await nativeModule.openNotificationAccessSettings());
    } catch {
      return false;
    }
  },

  async setSyncEnabled(enabled: boolean): Promise<void> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return;
    try {
      await nativeModule.setSyncEnabled(enabled);
    } catch {
      // Non-fatal on unsupported runtimes
    }
  },

  async setMonitoredPackages(packages: string[]): Promise<void> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return;
    try {
      await nativeModule.setMonitoredPackages(packages);
    } catch {
      // Non-fatal on unsupported runtimes
    }
  },

  async consumePendingNotifications(): Promise<NativeCapturedNotification[]> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return [];
    try {
      const items = await nativeModule.consumePendingNotifications();
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },

  async scanActiveNotificationsNow(): Promise<NativeCapturedNotification[]> {
    const { isAndroid, nativeModule } = getReactNativeModules();
    if (!isAndroid || !nativeModule) return [];
    try {
      if (typeof nativeModule.scanActiveNotificationsNow === 'function') {
        const items = await nativeModule.scanActiveNotificationsNow();
        return Array.isArray(items) ? items : [];
      }
      return await this.consumePendingNotifications();
    } catch {
      return [];
    }
  },

  subscribePending(listener: (pendingCount: number) => void): () => void {
    const { isAndroid, nativeModule, NativeEventEmitterCtor } = getReactNativeModules();
    if (!isAndroid || !nativeModule || !NativeEventEmitterCtor) {
      return () => {};
    }
    const emitter = new NativeEventEmitterCtor(nativeModule);
    const sub = emitter.addListener(EVENT_PENDING, (payload: { pendingCount?: number } | undefined) => {
      listener(typeof payload?.pendingCount === 'number' ? payload.pendingCount : 1);
    });
    return () => {
      sub?.remove?.();
    };
  },
};
