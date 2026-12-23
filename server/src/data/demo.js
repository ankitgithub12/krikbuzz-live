/** Fictional teams and players, so the demo never attributes made-up scores to real people. */
export const DEMO_MATCH_ID = 'demo';

const squad = (teamId, names) =>
  names.map((name, index) => ({
    id: `${teamId}-${index + 1}`,
    name,
    battingOrder: index + 1,
    canBowl: index >= 5,
  }));

export const TEAMS = [
  {
    id: 'mariners',
    name: 'Mumbai Mariners',
    shortName: 'MUM',
    color: '#2E8FE0',
    players: squad('mariners', [
      'Aarav Deshpane', 'Kabir Solanke', 'Rohan Tirodkar', 'Imraan Shaikhani', 'Devan Kulkarne', 'Yash Bhosare',
      'Neel Parabkar', 'Farhan Mirzani', 'Omkar Jadhare', 'Tejas Waghmode', 'Arjun Salvekar',
    ]),
  },
  {
    id: 'falcons',
    name: 'Jaipur Falcons',
    shortName: 'JAI',
    color: '#E0672F',
    players: squad('falcons', [
      'Vihaan Rathaur', 'Ishaan Shekhani', 'Kunal Bhatiwal', 'Samar Qureshani', 'Dhruv Meenawat', 'Aditya Khandal',
      'Raghav Solanwal', 'Zaid Pathania', 'Manav Choudhar', 'Harsh Gurjarwal', 'Pranav Ranawal',
    ]),
  },
];

export const DEMO_MATCH = {
  id: DEMO_MATCH_ID,
  title: 'Mumbai Mariners v Jaipur Falcons',
  venue: 'Harbour Road Ground, Mumbai',
  homeTeamId: 'mariners',
  awayTeamId: 'falcons',
  oversPerInnings: 20,
};
