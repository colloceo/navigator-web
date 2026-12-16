import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Rear-camera QR reader for bus cards. Uses the browser's BarcodeDetector where there is one
 * (Chrome on Android) and the small jsQR library elsewhere (iPhone), loaded only when needed.
 * Calls onCode once per card; the same card is ignored for a few seconds after a read.
 */
export function CardScanner({ paused, onCode }: { paused: boolean; onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const pausedRef = useRef(paused);
  const onCodeRef = useRef(onCode);
  pausedRef.current = paused;
  onCodeRef.current = onCode;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: number | undefined;
    let last = { text: '', at: 0 };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('This phone cannot open the camera here. Type the number under the QR code instead.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch {
        setError('The camera is blocked. Allow the camera for this app, or type the number under the QR code.');
        return;
      }
      if (stopped || !video.current) return;
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);

      const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      const detector: Detector | null = Native ? new Native({ formats: ['qr_code'] }) : null;
      const jsQR = detector ? null : (await import('jsqr')).default;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const tick = async () => {
        if (stopped) return;
        const v = video.current;
        if (v && !pausedRef.current && v.readyState >= 2 && v.videoWidth) {
          let text: string | null = null;
          try {
            if (detector) {
              text = (await detector.detect(v))[0]?.rawValue ?? null;
            } else if (jsQR && ctx) {
              // A centred square is enough and keeps phones cool.
              const side = Math.min(v.videoWidth, v.videoHeight, 720);
              canvas.width = side;
              canvas.height = side;
              ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, side, side);
              text = jsQR(ctx.getImageData(0, 0, side, side).data, side, side, { inversionAttempts: 'dontInvert' })?.data ?? null;
            }
          } catch {
            text = null;
          }
          const now = Date.now();
          if (text && (text !== last.text || now - last.at > 4000)) {
            last = { text, at: now };
            navigator.vibrate?.(40);
            onCodeRef.current(text);
          }
        }
        timer = window.setTimeout(tick, 180);
      };
      void tick();
    };

    void start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-line p-4 text-[15px]">
        <CameraOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-2xl bg-black">
      <video ref={video} className="h-full w-full object-cover" muted playsInline aria-label="Camera view for the bus card" />
      {/* Aim box in the livery colour */}
      <div className="pointer-events-none absolute inset-[14%] rounded-xl border-4 border-accent" aria-hidden="true" />
      {paused && <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-[16px] font-bold text-white">Checking the card</div>}
    </div>
  );
}

/** Same as the server: the card's code, from a QR (`TDC1:…`) or typed (`TD-7K3Q-…`), any case. */
export function normalizeCardCode(text: string) {
  let raw = text.trim().toUpperCase();
  if (raw.startsWith('TDC1:')) raw = raw.slice(5);
  raw = raw.replace(/[^A-Z0-9]/g, '');
  if (raw.length === 14 && raw.startsWith('TD')) raw = raw.slice(2);
  return raw;
}

/** The short hash the driver's trip carries for each child's card, so a card can be matched with no signal. */
export async function cardHash(text: string) {
  const code = normalizeCardCode(text);
  if (code.length !== 12 || !crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}
