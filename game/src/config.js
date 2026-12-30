// Sheet geometry, teams and difficulty for Last Stone at Northlight.
// World units are metres along the sheet (x) and across it (y). The view
// compresses x so the whole sheet fits a desktop screen; the house camera
// inset redraws the house at true aspect.
export const SHEET = {
  hackX: 2,
  nearHogX: 8,
  farHogX: 31.5,
  teeX: 36.5,
  backX: 38.6,
  endX: 40.6,
  halfWidth: 2.375,
  stoneRadius: 0.19,
  houseRadii: [1.83, 1.22, 0.61, 0.16],
};

export const TEAMS = {
  player: {
    id: 'player', name: 'You', club: 'Northlight', short: 'YOU',
    handle: '#e5484d', handleDark: '#9e2b31', ring: '#ff8a7a',
  },
  ai: {
    id: 'ai', name: 'Frostbyte', club: 'Frostbyte CC', short: 'FRB',
    handle: '#2563eb', handleDark: '#173a7d', ring: '#7db4ff',
  },
};

export const DIFFICULTIES = [
  { id: 'casual', name: 'Casual', aiError: 0.055, preview: 1, blurb: 'Frostbyte plays loose' },
  { id: 'club', name: 'Club', aiError: 0.028, preview: 0.78, blurb: 'A proper club match' },
  { id: 'pro', name: 'Pro', aiError: 0.013, preview: 0.55, blurb: 'Short preview, sharp AI' },
];

export const END_CHOICES = [2, 4, 8];
export const STONES_PER_END = 8;

// Release speed (m/s) for a power setting in [0, 1]. A draw to the tee
// sits near 0.55; take-out weight starts around 0.78.
export function powerToSpeed(power) {
  return 3.4 + power * 5.2;
}
export function speedToPower(speed) {
  return (speed - 3.4) / 5.2;
}
