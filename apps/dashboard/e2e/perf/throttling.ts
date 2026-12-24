import type { BrowserContextOptions, CDPSession } from '@playwright/test';

/**
 * The mobile profile Lighthouse uses: a mid-range phone on a slow 4G link with a CPU four times
 * slower than the machine running the test.
 */
export const MOBILE_DEVICE: BrowserContextOptions = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36',
};

const CPU_SLOWDOWN = 4;
const LATENCY_MS = 150;
const KILOBIT_IN_BYTES = 1024 / 8;
const DOWNLOAD_KBPS = 1638.4;
const UPLOAD_KBPS = 750;

export const throttle = async (cdp: CDPSession) => {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: LATENCY_MS,
    downloadThroughput: DOWNLOAD_KBPS * KILOBIT_IN_BYTES,
    uploadThroughput: UPLOAD_KBPS * KILOBIT_IN_BYTES,
  });
};
