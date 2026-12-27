/**
 * A deliberately simple estimate of the batting side's chance of winning, from
 * the scoreboard alone. It is not a trained model, and the UI calls it an estimate.
 */
const PAR_RATE = 8;
const clamp = (value) => Math.min(99, Math.max(1, Math.round(value)));
const logistic = (x) => 100 / (1 + Math.exp(-x));

export function winProbability({ runs, wickets, legalBalls, target, isComplete }, maxOvers) {
  if (target !== null && runs >= target) return 100;
  if (target !== null && isComplete) return runs === target - 1 ? 50 : 0;

  const ballsLeft = maxOvers * 6 - legalBalls;
  const strength = Math.sqrt(Math.max(0, 10 - wickets) / 10);
  if (target === null) {
    // Trust the current rate more as the innings goes on.
    const weight = legalBalls / (maxOvers * 6);
    const current = legalBalls ? (runs * 6) / legalBalls : PAR_RATE;
    const rate = (PAR_RATE * (1 - weight) + current * weight) * (0.4 + 0.6 * strength);
    const total = runs + (ballsLeft / 6) * rate;
    return clamp(logistic((total - maxOvers * PAR_RATE) / (maxOvers * 1.2)));
  }
  const reachable = (ballsLeft / 6) * (PAR_RATE + 1) * strength;
  return clamp(logistic((reachable - (target - runs)) / (2 + Math.sqrt(ballsLeft))));
}
