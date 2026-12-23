export const BUCKETS = ['0-5', '6-10', '11+'];

export const POINTS = { EXACT: 10, ADJACENT: 3, MISS: 0 };

export const bucketForRuns = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');

export function pointsFor(predicted, actual) {
  const distance = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(actual));
  return distance === 0 ? POINTS.EXACT : distance === 1 ? POINTS.ADJACENT : POINTS.MISS;
}

/**
 * Decide whether an over can still be predicted.
 *
 * An over is locked from its first delivery, including a wide or no-ball.
 * Overs later in the current innings are open, and so is the first over of the
 * next innings, which is the "next over" once an innings is about to end.
 *
 * @returns {'OPEN'|'LOCKED'|'INVALID'}
 */
export function predictionWindow({ innings, over, maxOvers, current }) {
  if (over < 1 || over > maxOvers) return 'INVALID';
  if (!current) return innings === 1 && over === 1 ? 'OPEN' : 'INVALID';
  if (innings < current.number) return 'LOCKED';
  if (innings === current.number) {
    return current.isComplete || over <= current.lastStartedOver ? 'LOCKED' : 'OPEN';
  }
  return innings === current.number + 1 && over === 1 ? 'OPEN' : 'INVALID';
}

/** The over fans are invited to predict right now. */
export function nextPredictableOver({ number, isComplete, lastStartedOver, maxOvers }) {
  return isComplete || lastStartedOver >= maxOvers
    ? { innings: number + 1, over: 1 }
    : { innings: number, over: lastStartedOver + 1 };
}
