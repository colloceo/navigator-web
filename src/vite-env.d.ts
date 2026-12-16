/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'socketcluster-client';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface Window {
  __silicaInstallPrompt?: BeforeInstallPromptEvent;
}

interface Navigator {
  standalone?: boolean;
}

declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_BUILT_AT__: string;
