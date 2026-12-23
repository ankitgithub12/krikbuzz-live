import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { bucketForRuns, nextPredictableOver, pointsFor, predictionWindow } from '../../src/domain/predictions.js';

describe('prediction scoring', () => {
  it('maps runs to buckets at the boundaries', () => {
    assert.deepEqual([0, 5, 6, 10, 11, 36].map(bucketForRuns), ['0-5', '0-5', '6-10', '6-10', '11+', '11+']);
  });
  it('gives 10, 3 and 0 points', () => {
    assert.equal(pointsFor('6-10', '6-10'), 10);
    assert.equal(pointsFor('0-5', '6-10'), 3);
    assert.equal(pointsFor('11+', '6-10'), 3);
    assert.equal(pointsFor('0-5', '11+'), 0);
    assert.equal(pointsFor('11+', '0-5'), 0);
  });
});

describe('prediction window', () => {
  const current = { number: 3, lastStartedOver: 4, isComplete: false };
  const at = (innings, over, now = current) => predictionWindow({ innings, over, maxOvers: 20, current: now });
  it('locks an over as soon as it has started', () => {
    assert.equal(at(3, 4), 'LOCKED');
    assert.equal(at(3, 5), 'OPEN');
    assert.equal(at(2, 5), 'LOCKED');
  });
  it('opens the first over of the next innings only', () => {
    assert.equal(at(4, 1), 'OPEN');
    assert.equal(at(4, 2), 'INVALID');
    assert.equal(at(5, 1), 'INVALID');
    assert.equal(at(3, 21), 'INVALID');
  });
  it('locks every over of a finished innings', () => {
    assert.equal(at(3, 9, { ...current, isComplete: true }), 'LOCKED');
  });
  it('points at the over to predict next', () => {
    assert.deepEqual(nextPredictableOver({ ...current, maxOvers: 20 }), { innings: 3, over: 5 });
    assert.deepEqual(nextPredictableOver({ ...current, lastStartedOver: 20, maxOvers: 20 }), { innings: 4, over: 1 });
  });
});
