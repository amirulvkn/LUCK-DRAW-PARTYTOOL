export type EntryCategory =
  | 'Animals'
  | 'Dinosaurs'
  | 'Movies'
  | 'Heroes'
  | 'Cartoons'
  | 'Deep Sea'
  | 'Luxury'
  | 'Cars'
  | 'Custom';

export interface Entry {
  id: string;
  number: number;
  name: string;
  icon: string;
  category: EntryCategory;
  excluded: boolean;
}

export interface DrawRecord {
  id: string;
  entryId: string;
  round: number;
  drawnAt: string;
  // Snapshot keeps history legible even if entry is later renamed/deleted
  entryNumber: number;
  entryName: string;
  entryIcon: string;
  entryCategory: EntryCategory;
}

export type AnimationMode = 'reel' | 'wheel' | 'roulette3d' | 'grid' | 'gridgroup' | 'knockout';

export type DrawDuration = '10s' | '15s' | '20s';

export type RosterFilter = 'all' | 'eligible' | 'drawn' | 'excluded';

export type ThemeMode = 'dark' | 'light';

export interface RangeConfig {
  enabled: boolean;
  min: number;
  max: number;
}

export const CATEGORY_STYLE: Record<
  EntryCategory,
  { accent: string; softBg: string; ring: string; wheelColor: string; wheelAlt: string }
> = {
  Animals: {
    accent: '#6EE7B7',
    softBg: 'rgba(16, 185, 129, 0.14)',
    ring: 'rgba(110, 231, 183, 0.35)',
    wheelColor: '#133A31',
    wheelAlt: '#1B4D41',
  },
  Dinosaurs: {
    accent: '#FDBA74',
    softBg: 'rgba(249, 115, 22, 0.15)',
    ring: 'rgba(253, 186, 116, 0.35)',
    wheelColor: '#3F2414',
    wheelAlt: '#54301B',
  },
  Movies: {
    accent: '#FDA4AF',
    softBg: 'rgba(244, 63, 94, 0.15)',
    ring: 'rgba(253, 164, 175, 0.35)',
    wheelColor: '#3E1A26',
    wheelAlt: '#522233',
  },
  Heroes: {
    accent: '#7DD3FC',
    softBg: 'rgba(14, 165, 233, 0.15)',
    ring: 'rgba(125, 211, 252, 0.35)',
    wheelColor: '#132C47',
    wheelAlt: '#1B3D60',
  },
  Cartoons: {
    accent: '#5EEAD4',
    softBg: 'rgba(20, 184, 166, 0.15)',
    ring: 'rgba(94, 234, 212, 0.35)',
    wheelColor: '#12383A',
    wheelAlt: '#1A4B4E',
  },
  'Deep Sea': {
    accent: '#93C5FD',
    softBg: 'rgba(59, 130, 246, 0.15)',
    ring: 'rgba(147, 197, 253, 0.35)',
    wheelColor: '#172547',
    wheelAlt: '#203361',
  },
  Luxury: {
    accent: '#FDE68A',
    softBg: 'rgba(245, 185, 66, 0.16)',
    ring: 'rgba(253, 230, 138, 0.38)',
    wheelColor: '#3B2F13',
    wheelAlt: '#50401A',
  },
  Cars: {
    accent: '#FCA5A5',
    softBg: 'rgba(239, 68, 68, 0.15)',
    ring: 'rgba(252, 165, 165, 0.35)',
    wheelColor: '#3E1B1B',
    wheelAlt: '#542424',
  },
  Custom: {
    accent: '#CBD5E1',
    softBg: 'rgba(148, 163, 184, 0.15)',
    ring: 'rgba(203, 213, 225, 0.35)',
    wheelColor: '#1E293B',
    wheelAlt: '#2B3A52',
  },
};

export const DURATION_MS: Record<
  DrawDuration,
  { reel: number; wheel: number; roulette3d: number; grid: number; gridgroupTotal: number; knockoutTotal: number; label: string }
> = {
  '10s': { reel: 5400, wheel: 9200, roulette3d: 9600, grid: 5000, gridgroupTotal: 9700, knockoutTotal: 9700, label: '10s' },
  '15s': { reel: 8500, wheel: 14000, roulette3d: 14400, grid: 8000, gridgroupTotal: 14600, knockoutTotal: 14600, label: '15s' },
  '20s': { reel: 12000, wheel: 18800, roulette3d: 19200, grid: 11200, gridgroupTotal: 19500, knockoutTotal: 19500, label: '20s' },
};
