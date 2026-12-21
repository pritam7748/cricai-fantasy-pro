/**
 * Verified official announced series squads for upcoming pre-toss matches where
 * Sportmonks only exposes the full-year 36-man season squad until toss/lineup drops.
 *
 * Once the official Playing XI is announced at toss (`lineupStatus === 'confirmed'`),
 * the server automatically uses the live Sportmonks `fixture.lineup` instead.
 */

export const SERIES_SQUAD_OVERRIDES = {
  // India vs Sri Lanka T20I Series (Dec 22, 2026 — Rajkot, 7:00 PM IST)
  // Source: BCCI & SLC official 15-man squad announcements (Indian Express / Cricbuzz)
  '71110': {
    sourceLabel: {
      en: 'Official 15-Man Series Squad (BCCI & SLC)',
      bn: 'অফিসিয়াল ১৫ জনের সিরিজ স্কোয়াড (BCCI ও SLC)',
    },
    teamA: [
      'shreyas iyer',
      'tilak varma',
      'abhishek sharma',
      'vaibhav sooryavanshi',
      'ishan kishan',
      'prabhsimran singh',
      'naman dhir',
      'shivam dube',
      'axar patel',
      'shahbaz ahmed',
      'arshdeep singh',
      'varun chakaravarthy',
      'mohammed siraj',
      'gurnoor brar',
      'prince yadav',
    ],
    teamB: [
      'kusal mendis',
      'pathum nissanka',
      'lahiru udara',
      'kamindu mendis',
      'sineth jayawardene',
      'dasun shanaka',
      'janith liyanage',
      'maheesh theekshana',
      'vijayakanth viyaskanth',
      'dushmantha chameera',
      'binura fernando',
      'eshan malinga',
      'nuwan thushara',
      'chamindu wickramasinghe',
      'tharindu ratnayake',
    ],
  },
};

export function matchesSquadName(playerFullName = '', allowedNames = []) {
  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const p = norm(playerFullName);
  if (!p) return false;
  return allowedNames.some((allowed) => {
    const a = norm(allowed);
    if (p === a) return true;
    // Handle minor spelling differences like "Chakravarthy" vs "Chakaravarthy"
    const pParts = p.split(' ');
    const aParts = a.split(' ');
    if (pParts.length >= 2 && aParts.length >= 2) {
      return pParts[0] === aParts[0] && pParts[pParts.length - 1].slice(0, 4) === aParts[aParts.length - 1].slice(0, 4);
    }
    return false;
  });
}
