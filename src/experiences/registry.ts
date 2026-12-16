/**
 * Driver interfaces an organisation can choose for its drivers. The organisation's choice comes from
 * the server at sign-in (and again after switching organisation); the app then opens that interface.
 * A new interface adds an entry here, its routes in App.tsx, and a resolver in ExperienceContext.
 */
export type ExperienceId = 'standard' | 'tinydrop';

export type Experience = {
  id: ExperienceId;
  /** Where the driver lands after sign-in. */
  home: string;
  /** Paths that belong to this interface; anything else redirects to `home`. */
  owns: (pathname: string) => boolean;
};

export const EXPERIENCES: Record<ExperienceId, Experience> = {
  standard: {
    id: 'standard',
    home: '/dashboard',
    owns: (p) => !p.startsWith('/school'),
  },
  tinydrop: {
    id: 'tinydrop',
    home: '/school',
    owns: (p) => p.startsWith('/school'),
  },
};
