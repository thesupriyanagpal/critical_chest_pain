const QueueModel = (() => {
  const arrivals = [0.09, 0.12, 0.16, 0.21, 0.28];
  const service = [3.59, 4.38, 5.50, 6.67, 7.79];
  const levels = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const published = [
    [0.003, 0.47], [0.008, 0.19], [0.017, 0.14],
    [0.028, 0.11], [0.041, 0.07], [0.025, 0.025]
  ];
  const months = [
    ['Jan',104,11.7], ['Feb',110,11.4], ['Mar',118,10.6], ['Apr',102,10.8],
    ['May',96,10.3], ['Jun',102,10.2], ['Jul',108,10.0], ['Aug',112,10.1],
    ['Sep',116,10.5], ['Oct',124,10.9], ['Nov',130,11.5], ['Dec',134,11.9]
  ];

  function queue(lambda, mu, servers) {
    if (!Number.isFinite(lambda) || lambda < 0 || !Number.isFinite(mu) ||
        mu <= 0 || !Number.isInteger(servers) || servers < 1 || servers > 100) {
      throw new RangeError('Use a nonnegative arrival rate, a positive service rate and 1–100 servers.');
    }
    const capacity = servers * mu;
    const rho = lambda / capacity;
    if (rho >= 1) {
      return { stable: false, rho, pw: null, lq: null, wq: null, ls: null, ws: null };
    }
    const offered = lambda / mu;
    // Erlang B recurrence avoids factorials. Convert B to Erlang C.
    let blocking = 1;
    for (let server = 1; server <= servers; server++) {
      const numerator = offered * blocking;
      blocking = numerator / (server + numerator);
    }
    const pw = blocking / (1 - rho + rho * blocking);
    const waitHours = pw / (capacity - lambda);
    const lq = lambda * waitHours;
    return { stable: true, rho, pw, lq, wq: waitHours * 60,
      ls: lq + offered, ws: waitHours * 60 + 60 / mu };
  }

  function cut(knots, alpha) {
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
      throw new RangeError('Alpha must be between 0 and 1.');
    }
    const [a, b, c, d, e] = knots;
    return alpha <= 0.5
      ? [a + 2 * alpha * (b - a), e + 2 * alpha * (d - e)]
      : [b + (2 * alpha - 1) * (c - b), d + (2 * alpha - 1) * (c - d)];
  }

  function envelope(alpha, servers, demandFactor = 1, durationFactor = 1) {
    const lambda = cut(arrivals, alpha).map(value => value * demandFactor);
    const mu = cut(service, alpha).map(value => value / durationFactor);
    return { lambda, mu, low: queue(lambda[0], mu[1], servers),
      high: queue(lambda[1], mu[0], servers) };
  }

  return { queue, cut, envelope, levels, published, months };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QueueModel;
