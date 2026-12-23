/** Commentary written from ball data alone. Used when Gemini cannot answer. */
const LINES = {
  DOT: ['{bowler} to {striker}, no run.', 'Dot ball. {striker} cannot get {bowler} away.'],
  1: ['{striker} takes a single off {bowler}.', 'One run to {striker}, and the strike rotates.'],
  2: ['{striker} comes back for two.', 'Two runs to {striker} off {bowler}.'],
  3: ['Good running. {striker} collects three.'],
  4: ['Four runs! {striker} finds the boundary off {bowler}.', '{striker} beats the field for four.'],
  6: ['Six! {striker} clears the rope off {bowler}.', '{striker} goes all the way for six.'],
};

const WICKETS = {
  BOWLED: 'Bowled! {bowler} gets through {out}.',
  CAUGHT: 'Caught! {fielder} holds on and {out} has to go. {bowler} has the wicket.',
  LBW: 'Given out lbw! {bowler} traps {out} in front.',
  RUN_OUT: 'Run out! {fielder} is involved and {out} is short of the crease.',
  STUMPED: 'Stumped! {fielder} is quick and {out} is gone off {bowler}.',
};

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export function fallbackCommentary(event) {
  let line;
  if (event.isWicket) line = WICKETS[event.wicketType];
  else if (event.extraType === 'WIDE') line = `Wide from {bowler}, ${plural(event.extras, 'run')} added.`;
  else if (event.extraType === 'NO_BALL') {
    line = event.runs
      ? `No-ball from {bowler}, and {striker} scores ${event.runs} off the bat.`
      : 'No-ball from {bowler}. The next delivery is a free hit.';
  } else if (event.extraType === 'BYE') line = `${plural(event.extras, 'bye')} taken past the keeper.`;
  else if (event.extraType === 'LEG_BYE') line = `${plural(event.extras, 'leg bye')} off the pads of {striker}.`;
  else {
    const options = LINES[event.runs || 'DOT'];
    line = options[event.seq % options.length];
  }
  return line
    .replaceAll('{striker}', event.striker.name)
    .replaceAll('{bowler}', event.bowler.name)
    .replaceAll('{out}', event.dismissedPlayer?.name ?? 'the batter')
    .replaceAll('{fielder}', event.fielder?.name ?? 'the fielder');
}
