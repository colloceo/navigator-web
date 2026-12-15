const ENV = import.meta.env as Record<string, string | undefined>;

export function config(key: string, defaultValue: any = undefined): any {
  const viteKey = key.startsWith('VITE_') ? key : `VITE_${key}`;
  const value = ENV[viteKey] ?? ENV[key];
  return value !== undefined && value !== '' ? value : defaultValue;
}

export function toBoolean(val: any): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return ['true', '1', 'yes', 'on'].includes(val.toLowerCase().trim());
  }
  return Boolean(val);
}

export function later(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
