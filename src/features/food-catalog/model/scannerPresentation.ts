import type { BarcodeContext, BarcodeLookupState } from '../application/BarcodeLookupController';
import type { getScannerMessages } from './scannerMessages';

export function scannerErrorTitle(error: Extract<BarcodeLookupState, { status: 'error' }>['error'],
  copy: ReturnType<typeof getScannerMessages>, rateLimited: string) {
  switch (error) {
    case 'rateLimited': return rateLimited;
    case 'invalidFood': return copy.unusable;
    case 'network': return copy.network;
    case 'timeout': return copy.timeout;
    default: return copy.lookupError;
  }
}

/** Leave local storage errors to recovery: a personal food may already exist for this code. */
export function personalFoodFromScan(state: BarcodeLookupState, context: BarcodeContext) {
  if (state.status === 'notFound' || (state.status === 'error' && [
    'invalidFood', 'network', 'timeout', 'server', 'rateLimited', 'malformedResponse', 'providerUnavailable',
  ].includes(state.error))) {
    return { ...context, barcode: state.lookupCode };
  }
  return null;
}

export type CameraPermissionState = 'checking' | 'request' | 'granted' | 'denied' | 'settings';
export function cameraPermissionState(permission: null | { granted: boolean; canAskAgain: boolean; status: string }): CameraPermissionState {
  if (!permission) return 'checking';
  if (permission.granted) return 'granted';
  if (!permission.canAskAgain) return 'settings';
  return permission.status === 'undetermined' ? 'request' : 'denied';
}
export function shouldMountScanner(input: { focused: boolean; foreground: boolean; permission: CameraPermissionState; unavailable: boolean; manual: boolean; lookupStatus: string }) {
  return input.focused && input.foreground && input.permission === 'granted' && !input.unavailable && !input.manual && input.lookupStatus === 'idle';
}
