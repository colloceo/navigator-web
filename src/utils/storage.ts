const PREFIX = 'silica_drive_';

export const storage = {
  getString(key: string): string | null {
    try {
      return window.localStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  },
  setString(key: string, value: string): void {
    try {
      window.localStorage.setItem(PREFIX + key, value);
    } catch {
      // Ignore storage quota errors
    }
  },
  getMap<T = any>(key: string): T | null {
    const raw = this.getString(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setMap(key: string, value: any): void {
    if (value === null || value === undefined) {
      this.removeItem(key);
      return;
    }
    this.setString(key, JSON.stringify(value));
  },
  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // Ignore
    }
  },
  clearStore(): void {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(PREFIX) && !k.startsWith(PREFIX + 'td_queue:') && !k.startsWith(PREFIX + 'status_queue:')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore
    }
  },
};
