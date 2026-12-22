export const colors = {
  bg: '#070c17',
  surface: '#0f182c',
  surface2: '#14203a',
  border: '#1e2d4d',
  borderStrong: '#2c4370',
  input: '#0a1222',
  text: '#e9effc',
  text2: '#b6c4e0',
  muted: '#8093b7',
  brand: '#4f8cff',
  cyan: '#22d3ee',
  gold: '#f5b942',
  green: '#34d399',
  amber: '#fbbf24',
  red: '#fb7185',
  violet: '#a78bfa',
};

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'cyan' | 'gold' | 'slate';

export const tones: Record<Tone, { bg: string; fg: string; border: string }> = {
  green: { bg: 'rgba(52,211,153,0.12)', fg: '#6ee7b7', border: 'rgba(52,211,153,0.3)' },
  amber: { bg: 'rgba(251,191,36,0.12)', fg: '#fcd34d', border: 'rgba(251,191,36,0.3)' },
  red: { bg: 'rgba(251,113,133,0.12)', fg: '#fda4af', border: 'rgba(251,113,133,0.32)' },
  blue: { bg: 'rgba(79,140,255,0.14)', fg: '#9dc2ff', border: 'rgba(79,140,255,0.32)' },
  violet: { bg: 'rgba(167,139,250,0.14)', fg: '#c4b5fd', border: 'rgba(167,139,250,0.32)' },
  cyan: { bg: 'rgba(34,211,238,0.12)', fg: '#67e8f9', border: 'rgba(34,211,238,0.3)' },
  gold: { bg: 'rgba(245,185,66,0.13)', fg: '#f8d07a', border: 'rgba(245,185,66,0.32)' },
  slate: { bg: 'rgba(148,163,184,0.12)', fg: '#cbd5e1', border: 'rgba(148,163,184,0.25)' },
};
