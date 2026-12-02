/**
 * Thin wrapper around @react-native-async-storage/async-storage so that the
 * app can also run in a plain Node/Jest context without the native module.
 */
import AsyncStorageNative from '@react-native-async-storage/async-storage';

const memoryFallback = new Map<string, string>();

function impl(): {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
} {
  try {
    // Accessing .getItem on the native module throws early in JS-only envs.
    if (AsyncStorageNative && typeof AsyncStorageNative.getItem === 'function') {
      return AsyncStorageNative;
    }
  } catch (e) {
    // fall through
  }
  return {
    getItem: async k => memoryFallback.get(k) ?? null,
    setItem: async (k, v) => {
      memoryFallback.set(k, v);
    },
    removeItem: async k => {
      memoryFallback.delete(k);
    },
  };
}

export const AsyncStorage = {
  getItem: (k: string) => impl().getItem(k),
  setItem: (k: string, v: string) => impl().setItem(k, v),
  removeItem: (k: string) => impl().removeItem(k),
};
