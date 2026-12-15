/** Reads a photo and shrinks it to a JPEG no wider than `max`, as bare base64 (what the proof endpoints decode). */
export async function photoToBase64(file: File, max = 1600, quality = 0.8): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('That file is not an image we can read.'));
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return stripDataUrl(canvas.toDataURL('image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function stripDataUrl(value: string): string {
  const comma = value.indexOf(',');
  return value.startsWith('data:') && comma > -1 ? value.slice(comma + 1) : value;
}
