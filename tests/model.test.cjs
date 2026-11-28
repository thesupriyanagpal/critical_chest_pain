const test = require('node:test');
const assert = require('node:assert/strict');
const { queue, cut, envelope, months } = require('../src/model.js');

const near = (actual, expected, tolerance = 1e-12) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

test('M/M/1 matches closed form and Little’s law', () => {
  const result = queue(2, 3, 1);
  near(result.pw, 2 / 3);
  near(result.wq, 40);
  near(result.lq, 4 / 3);
  near(result.ls, 2);
  near(result.ws, 60);
});

test('M/M/3 matches an independently calculated Erlang C example', () => {
  const result = queue(6, 3, 3);
  near(result.pw, 4 / 9);
  near(result.wq, 80 / 9);
  near(result.lq, 8 / 9);
});

test('handles no arrivals, exact saturation and overload', () => {
  const empty = queue(0, 3, 3);
  near(empty.wq, 0);
  near(empty.ws, 20);
  for (const demand of [9, 10]) {
    const result = queue(demand, 3, 3);
    assert.equal(result.stable, false);
    assert.equal(result.wq, null);
    assert.ok(result.rho >= 1);
  }
});

test('pentagonal cut hits support, shoulders and core', () => {
  const knots = [0.09, 0.12, 0.16, 0.21, 0.28];
  assert.deepEqual(cut(knots, 0), [0.09, 0.28]);
  assert.deepEqual(cut(knots, 0.5), [0.12, 0.21]);
  assert.deepEqual(cut(knots, 1), [0.16, 0.16]);
  assert.throws(() => cut(knots, 1.01), RangeError);
  assert.throws(() => queue(0.16, 5.5, 0), RangeError);
});

test('study envelopes are nested and collapse to the modal queue', () => {
  let previous = envelope(0, 3);
  for (let index = 1; index <= 20; index++) {
    const next = envelope(index / 20, 3);
    for (const metric of ['rho', 'pw', 'wq', 'lq', 'ws', 'ls']) {
      assert.ok(previous.low[metric] <= next.low[metric]);
      assert.ok(previous.high[metric] >= next.high[metric]);
    }
    previous = next;
  }
  assert.deepEqual(previous.low, queue(0.16, 5.50, 3));
  assert.deepEqual(previous.high, previous.low);
});

test('stress scenario crosses capacity and monthly data cover all 12 months', () => {
  const stressed = envelope(0, 3, 40, 1.5);
  assert.equal(stressed.low.stable, true);
  assert.equal(stressed.high.stable, false);
  assert.equal(envelope(0, 5, 40, 1.5).high.stable, true);
  assert.equal(new Set(months.map(([month]) => month)).size, 12);
});
