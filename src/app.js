(() => {
  const { queue, envelope, levels, published, months } = QueueModel;
  const byId = id => document.getElementById(id);
  const metrics = {
    wq: { label: 'Mean queue wait', unit: 'min' },
    rho: { label: 'Utilization', unit: '%', scale: 100 },
    pw: { label: 'Probability of wait', unit: '%', scale: 100 },
    lq: { label: 'Mean queue length', unit: 'patients' },
    ls: { label: 'Mean system occupancy', unit: 'patients' },
    ws: { label: 'Mean total time', unit: 'min' }
  };
  const presets = { study: [3, 0, 1, 1], surge: [3, 0.25, 15, 1.5], edge: [3, 0, 40, 1.5] };
  const fields = ['servers', 'alpha', 'demand', 'duration'];
  const presetButtons = [...document.querySelectorAll('[data-preset]')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let alphaFrame = null;
  let sweepAlpha = null;
  let mappedDemand;
  const number = value => {
    if (value === null) return '—';
    if (value === 0) return '0';
    if (value < 0.001 || value >= 100000) return value.toExponential(2);
    return new Intl.NumberFormat('en', { maximumSignificantDigits: 3 }).format(value);
  };
  const converted = (metric, value) => value === null ? null : value * (metrics[metric].scale || 1);
  const display = (metric, value) => number(converted(metric, value));
  const state = () => Object.fromEntries(fields.map(name => [name, Number(byId(name).value)]));
  const bounds = (s, alpha = s.alpha, servers = s.servers) => envelope(alpha, servers, s.demand, s.duration);

  function frame(canvas, labels, min, max, { discrete = false, ticks = 4, tickLabel = number } = {}) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.font = '11px system-ui';
    const left = width <= 330 ? 54 : 62;
    const right = width - 15;
    const bottom = height - 28;
    const top = 13;
    const x = index => left + (right - left) * (index + (discrete ? 0.5 : 0)) /
      (labels.length - (discrete ? 0 : 1));
    const y = value => bottom - (bottom - top) * (value - min) / (max - min);
    for (let tick = 0; tick <= ticks; tick++) {
      const value = min + (max - min) * tick / ticks;
      ctx.strokeStyle = '#dce6df';
      ctx.beginPath();
      ctx.moveTo(left, y(value));
      ctx.lineTo(right, y(value));
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#516762';
      ctx.fillText(tickLabel(value), left - 8, y(value));
    }
    ctx.textAlign = 'center';
    labels.forEach((label, index) => {
      if (width > 370 || !discrete || index % 2 === 0 || index === labels.length - 1) {
        ctx.fillText(label, x(index), bottom + 15);
      }
    });
    return { ctx, x, y, left, right, bottom, top };
  }

  function reveal(plot, progress, draw) {
    const { ctx, left, right, bottom } = plot;
    if (progress >= 1) {
      draw();
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 4, 0, 4 + (right - left + 4) * progress, bottom + 5);
    ctx.clip();
    draw();
    ctx.restore();
  }

  function line(ctx, points, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    let connected = false;
    for (const point of points) {
      if (!point) {
        connected = false;
      } else if (connected) {
        ctx.lineTo(...point);
      } else {
        ctx.moveTo(...point);
        connected = true;
      }
    }
    ctx.stroke();
  }

  function drawEnvelope(s, progress) {
    const canvas = byId('envelope');
    const metric = byId('metric').value;
    byId('envelope-units').textContent = 'Bounds by membership level α · ' + metrics[metric].unit;
    const series = Array.from({ length: 51 }, (_, index) => bounds(s, index / 50));
    const low = series.map(cut => converted(metric, cut.low[metric]));
    const high = series.map(cut => converted(metric, cut.high[metric]));
    const cut = bounds(s);
    const values = [...low, ...high, converted(metric, cut.low[metric]), converted(metric, cut.high[metric])];
    const max = Math.max(...values.filter(value => value !== null), 0);
    const plot = frame(canvas,
      ['0','0.2','0.4','0.6','0.8','1'], 0, max ? max * 1.08 : 1);
    const { ctx, x, y, bottom, top } = plot;
    const coordinate = (value, index) => value === null ? null : [x(index / 10), y(value)];
    const lower = low.map(coordinate);
    const upper = high.map(coordinate);
    const selected = x(s.alpha * 5);
    ctx.strokeStyle = '#687983';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(selected, top);
    ctx.lineTo(selected, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    reveal(plot, progress, () => {
      line(ctx, lower, '#008474');
      line(ctx, upper, '#b3522f');
    });
    if (!max && low.every(value => value === null)) {
      ctx.fillStyle = '#82391e';
      ctx.fillText('No steady-state values', x(2.5), (top + bottom) / 2);
    }
    for (const [result, color] of [[cut.low, '#008474'], [cut.high, '#b3522f']]) {
      const value = converted(metric, result[metric]);
      if (value === null) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(selected, y(value), 3.4, 0, 2 * Math.PI);
      ctx.fill();
    }
    canvas.setAttribute('aria-label', metrics[metric].label + ' (' + metrics[metric].unit +
      ') by alpha. At selected alpha ' + s.alpha + ', lower ' + display(metric, cut.low[metric]) +
      ' and upper ' + display(metric, cut.high[metric]) + '. Gaps indicate no steady-state estimate.');
  }

  function drawMonthly(progress) {
    const index = Number(byId('monthly-metric').value);
    const values = months.map(row => row[index]);
    const canvas = byId('monthly');
    const isCases = index === 1;
    const plot = frame(canvas, months.map(row => row[0]),
      isCases ? 0 : 9, isCases ? 160 : 13, { discrete: true });
    const { ctx, x, y, bottom } = plot;
    if (isCases) {
      const width = (x(1) - x(0)) * 0.68;
      const peak = Math.max(...values);
      values.forEach((value, i) => {
        const growth = Math.min(1, Math.max(0, (progress - i * 0.035) / 0.615));
        const height = (bottom - y(value)) * growth;
        ctx.fillStyle = value === peak ? '#b3522f' : '#008474';
        ctx.fillRect(x(i) - width / 2, bottom - height, width, height);
      });
    } else {
      const points = values.map((value, i) => [x(i), y(value)]);
      reveal(plot, progress, () => {
        line(ctx, points, '#008474');
        for (const [px, py] of points) dot(ctx, px, py, '#008474');
      });
    }
    canvas.setAttribute('aria-label', 'Monthly ' + (isCases ? 'case counts' : 'assessment times in minutes') +
      '. Values are listed in the monthly data table.');
  }

  function dot(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
    ctx.fill();
  }

  function drawMembership(s, progress) {
    const key = byId('membership-metric').value;
    const canvas = byId('membership');
    const support = bounds(s, 0)[key];
    const shoulders = bounds(s, 0.5)[key];
    const [mode] = bounds(s, 1)[key];
    const displayAlpha = sweepAlpha ?? s.alpha;
    const [low, high] = bounds(s, displayAlpha)[key];
    const unit = key === 'lambda' ? 'patients/hour' : 'patients/hour/nurse';
    const range = support[1] - support[0];
    const min = support[0] - range * 0.09;
    const max = support[1] + range * 0.09;
    const ticks = Array.from({ length: 4 }, (_, index) => number(min + (max - min) * index / 3));
    const plot = frame(canvas, ticks, 0, 1);
    const { ctx, x, y } = plot;
    const rateX = rate => x(3 * (rate - min) / (max - min));
    const vertices = [[support[0],0], [shoulders[0],0.5], [mode,1], [shoulders[1],0.5], [support[1],0]];
    const points = vertices.map(([rate, level]) => [rateX(rate), y(level)]);
    reveal(plot, progress, () => {
      ctx.fillStyle = '#e1efe6';
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const point of points.slice(1)) ctx.lineTo(...point);
      ctx.fill();
      line(ctx, points, '#008474');
      const cutY = y(displayAlpha);
      line(ctx, [[rateX(low), cutY], [rateX(high), cutY]], '#aa6517');
      dot(ctx, rateX(low), cutY, '#aa6517');
      dot(ctx, rateX(high), cutY, '#aa6517');
    });
    const selected = bounds(s)[key];
    byId('membership-unit').textContent = 'Membership level by rate · ' + unit;
    const cutLabel = 'α = ' + s.alpha.toFixed(2) + ' · ' +
      (s.alpha === 1 ? number(selected[0]) : selected.map(number).join('–')) + ' ' + unit;
    byId('membership-cut').textContent = cutLabel;
    canvas.setAttribute('aria-label', 'Pentagonal membership curve. Selected cut: ' + cutLabel);
  }

  function drawAudit(progress) {
    const minimum = -5;
    const maximum = 0;
    const plot = frame(byId('audit-chart'), levels.map(alpha => alpha.toFixed(1)),
      minimum, maximum, { ticks: maximum - minimum, tickLabel: power => (10 ** power).toFixed(-power) });
    const { ctx, x, y } = plot;
    const series = [
      [levels.map(alpha => envelope(alpha, 3).high.wq), '#008474'],
      [published.map(([, upper]) => upper), '#b3522f']
    ];
    reveal(plot, progress, () => {
      for (const [values, color] of series) {
        const points = values.map((value, index) => [x(index), y(Math.log10(value))]);
        line(ctx, points, color);
        for (const [px, py] of points) dot(ctx, px, py, color);
      }
    });
  }

  function heatmapButton(s, nurses, demand, mobile = false) {
    const rho = envelope(s.alpha, nurses, demand, s.duration).high.rho;
    const grade = rho >= 1 ? 'over' : rho >= 0.85 ? 'near' : rho >= 0.60 ? 'rising' : 'light';
    const percent = rho < 1 && rho >= 0.9995 ? '&lt;100%' : (100 * rho).toFixed(1) + '%';
    const staffLabel = nurses + (nurses === 1 ? ' nurse' : ' nurses');
    const label = staffLabel + ', ' + demand + '× arrivals, ' + percent +
      ' upper utilization' + (rho >= 1 ? ', at or above capacity' : '');
    const content = mobile ? '<span>' + staffLabel + '</span><strong>' + percent + '</strong>' : percent;
    return '<button type="button" class="load-' + grade + '" data-nurses="' + nurses +
      '" data-demand="' + demand + '" aria-label="' + label + '" aria-pressed="' +
      (nurses === s.servers && demand === s.demand) + '">' + content + '</button>';
  }

  function drawMobileHeatmap(s) {
    const demand = Number(byId('heatmap-demand').value);
    byId('heatmap-touch').innerHTML = Array.from({ length: 6 }, (_, index) =>
      heatmapButton(s, index + 1, demand, true)).join('');
  }

  function drawHeatmap(s) {
    const demands = [...new Set([0.5, 1, 5, 10, 15, 25, 40, 60, s.demand])].sort((a, b) => a - b);
    byId('heatmap-head').innerHTML = '<tr><th scope="col">Nurses</th>' + demands
      .map(demand => '<th scope="col">' + demand + '×</th>').join('') + '</tr>';
    byId('heatmap-body').innerHTML = Array.from({ length: 6 }, (_, index) => {
      const nurses = index + 1;
      return '<tr><th scope="row">' + nurses + '</th>' + demands.map(demand =>
        '<td>' + heatmapButton(s, nurses, demand) + '</td>').join('') + '</tr>';
    }).join('');
    const picker = byId('heatmap-demand');
    if (mappedDemand !== s.demand) {
      picker.innerHTML = demands.map(demand => '<option value="' + demand + '">' + demand + '×</option>').join('');
      picker.value = String(s.demand);
      mappedDemand = s.demand;
    }
    drawMobileHeatmap(s);
    byId('heatmap-context').textContent = 'Fixed at α = ' + s.alpha.toFixed(2) +
      ' and ' + s.duration.toFixed(2) + '× assessment duration. An outline marks the current scenario when shown.';
  }

  function update() {
    const s = state();
    const cut = bounds(s);
    const label = byId('stability');
    for (const key of ['alpha','demand','duration']) {
      byId(key + '-value').value = s[key].toFixed(2) + (key === 'alpha' ? '' : '×');
    }
    for (const button of presetButtons) {
      button.setAttribute('aria-pressed', String(presets[button.dataset.preset]
        .every((value, index) => value === s[fields[index]])));
    }
    byId('input-ranges').textContent =
      'Arrivals · ' + cut.lambda.map(number).join('–') + ' patients/hour\n' +
      'Service · ' + cut.mu.map(number).join('–') + ' patients/hour/nurse';
    byId('stats').innerHTML = ['rho', 'wq', 'ws'].map(key => {
      const metric = metrics[key];
      return '<div class="stat card"><span>' + metric.label + ' (' + metric.unit +
        ')</span><strong>' + display(key, cut.low[key]) + ' to ' +
        display(key, cut.high[key]) + '</strong></div>';
    }).join('');
    label.dataset.alert = String(!cut.high.stable);
    const statusText = cut.high.stable
      ? 'The selected cut is stable. Chart gaps mark operating points without a steady-state estimate.'
      : cut.low.stable
        ? 'This cut includes operating points at or above capacity. Upper steady-state delay is unbounded.'
        : 'Even the lowest-load point is at or above capacity. This cut has no steady-state delay.';
    if (label.textContent !== statusText) label.textContent = statusText;
    byId('comparison-label').textContent = 'Same demand and service range at α = ' + s.alpha.toFixed(2) + '.';
    byId('staffing').innerHTML = Array.from({ length: 6 }, (_, index) => {
      const nurses = index + 1;
      const { low, high } = bounds(s, s.alpha, nurses);
      const status = high.stable ? 'Stable' : (low.stable ? 'Partly unstable' : 'Unstable');
      return '<tr' + (s.servers === nurses ? ' class="selected"' : '') +
        '><th scope="row">' + nurses + (s.servers === nurses ? ' · Selected' : '') +
        '</th><td>' + display('rho', high.rho) + '%</td><td>' + display('wq', low.wq) +
        ' min</td><td>' + (high.stable ? display('wq', high.wq) + ' min' : 'No finite bound') +
        '</td><td>' + status + '</td></tr>';
    }).join('').replaceAll('— min', '—');
    paintChart('envelope');
    paintChart('membership');
    drawHeatmap(s);
  }

  function stopAlphaSweep() {
    if (alphaFrame === null) return;
    cancelAnimationFrame(alphaFrame);
    alphaFrame = null;
    sweepAlpha = null;
    byId('cut-play').textContent = 'Play α sweep';
    paintChart('membership');
  }

  function toggleAlphaSweep() {
    if (alphaFrame !== null) {
      stopAlphaSweep();
      return;
    }
    if (reducedMotion.matches) return;
    const alpha = byId('alpha');
    const startAlpha = Number(alpha.value) === 1 ? 0 : Number(alpha.value);
    if (Number(alpha.value) !== startAlpha) {
      alpha.value = '0';
      update();
    }
    chartObserver?.unobserve(byId('membership'));
    finishChart('membership');
    byId('cut-play').textContent = 'Pause α sweep';
    const step = Number(alpha.step);
    let startTime;
    function tick(now) {
      startTime ??= now;
      sweepAlpha = Math.min(1, startAlpha + (now - startTime) / 3200);
      // Keep scenario calculations on the slider's selectable increments.
      const selectedAlpha = Math.round(sweepAlpha / step) * step;
      if (Number(alpha.value).toFixed(2) !== selectedAlpha.toFixed(2)) {
        alpha.value = selectedAlpha.toFixed(2);
        update();
      } else {
        paintChart('membership');
      }
      if (sweepAlpha === 1) stopAlphaSweep();
      else alphaFrame = requestAnimationFrame(tick);
    }
    alphaFrame = requestAnimationFrame(tick);
  }

  function exportCsv() {
    const s = state();
    const keys = Object.keys(metrics);
    const columnNames = ['wait_minutes','utilization_fraction','wait_probability_fraction',
      'queue_patients','system_patients','system_minutes'];
    const header = ['nurses','alpha','demand_multiplier','duration_multiplier','bound','stable',
      'arrivals_per_hour','service_per_hour_per_nurse',...columnNames];
    const rows = [header];
    for (let nurses = 1; nurses <= 6; nurses++) {
      const cut = bounds(s, s.alpha, nurses);
      for (const [index, bound] of ['low','high'].entries()) {
        const result = cut[bound];
        rows.push([nurses,s.alpha,s.demand,s.duration,bound,result.stable,
          cut.lambda[index],cut.mu[1 - index],...keys.map(key => result[key])]);
      }
    }
    const url = URL.createObjectURL(new Blob([rows.map(row => row.join(',')).join('\r\n') + '\r\n'],
      { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'triage-scenario.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const charts = {
    envelope: { draw: progress => drawEnvelope(state(), progress) },
    monthly: { draw: drawMonthly },
    membership: { draw: progress => drawMembership(state(), progress) },
    'audit-chart': { draw: drawAudit }
  };

  function paintChart(id) {
    const chart = charts[id];
    chart.draw(chart.progress ?? 1);
  }

  function finishChart(id) {
    const chart = charts[id];
    if (chart.frame !== undefined) cancelAnimationFrame(chart.frame);
    chart.frame = undefined;
    chart.progress = 1;
    paintChart(id);
  }

  function playChart(id) {
    chartObserver?.unobserve(byId(id));
    if (reducedMotion.matches) {
      finishChart(id);
      return;
    }
    const chart = charts[id];
    if (chart.frame !== undefined) cancelAnimationFrame(chart.frame);
    chart.progress = 0;
    paintChart(id);
    let start;
    function tick(now) {
      start ??= now;
      const elapsed = Math.min(1, (now - start) / 620);
      chart.progress = 1 - (1 - elapsed) ** 2;
      paintChart(id);
      chart.frame = elapsed < 1 ? requestAnimationFrame(tick) : undefined;
    }
    chart.frame = requestAnimationFrame(tick);
  }

  const chartObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) playChart(entry.target.id);
      }
    }, { threshold: 0.1 })
    : null;

  const baseline = queue(1366 / 8760, 60 / 10.9, 3);
  const modal = envelope(1, 3).low;
  byId('baseline-util').textContent = display('rho', baseline.rho) + '%';
  byId('baseline-text').textContent =
    'The annual model uses 1,366 ÷ 8,760 arrivals/hour and a 10.9-minute mean assessment. ' +
    'Its mean queue wait is ' + number(baseline.wq * 60) + ' seconds. The α = 1 modal scenario ' +
    'uses 0.16 arrivals/hour and a service rate of 5.50 per hour per nurse. Its mean queue wait is ' +
    number(modal.wq * 60) + ' seconds.';
  byId('month-rows').innerHTML = months.map(([month,cases,time]) =>
    '<tr><th scope="row">' + month + '</th><td>' + cases + '</td><td>' + time.toFixed(1) + '</td></tr>').join('');
  byId('audit').innerHTML = levels.map((alpha, index) => {
    const { low, high } = envelope(alpha, 3);
    return '<tr><th scope="row">' + alpha.toFixed(1) + '</th><td>' + published[index].join(' to ') +
      '</td><td>' + display('wq', low.wq) + ' to ' + display('wq', high.wq) + '</td></tr>';
  }).join('');

  for (const field of fields) {
    byId(field).addEventListener('input', () => {
      stopAlphaSweep();
      update();
    });
  }
  for (const button of presetButtons) {
    button.addEventListener('click', () => {
      stopAlphaSweep();
      presets[button.dataset.preset].forEach((value, index) => {
        byId(fields[index]).value = value;
      });
      update();
    });
  }
  byId('metric').addEventListener('change', () => playChart('envelope'));
  byId('monthly-metric').addEventListener('change', () => playChart('monthly'));
  byId('membership-metric').addEventListener('change', () => {
    if (alphaFrame === null) playChart('membership');
    else paintChart('membership');
  });
  byId('cut-play').addEventListener('click', toggleAlphaSweep);
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    stopAlphaSweep();
    for (const id of Object.keys(charts)) finishChart(id);
  });
  byId('flow-replay').addEventListener('click', () => {
    if (reducedMotion.matches) return;
    const flow = byId('patient-flow');
    flow.classList.remove('is-playing');
    // Commit the removal before starting a new CSS animation.
    void flow.offsetWidth;
    flow.classList.add('is-playing');
  });
  byId('heatmap-panel').addEventListener('focusin', stopAlphaSweep);
  byId('heatmap-demand').addEventListener('change', () => drawMobileHeatmap(state()));
  for (const containerId of ['heatmap-body', 'heatmap-touch']) {
    const container = byId(containerId);
    container.addEventListener('click', event => {
      const button = event.target.closest('button[data-nurses]');
      if (!button) return;
      stopAlphaSweep();
      byId('servers').value = button.dataset.nurses;
      byId('demand').value = button.dataset.demand;
      update();
      container.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
  }
  byId('export').addEventListener('click', exportCsv);
  const viewer = byId('figure-viewer');
  const viewport = byId('figure-viewport');
  const actualSize = byId('figure-actual-size');
  byId('figure-close').addEventListener('click', () => viewer.close());
  function setFigureSize(fullSize) {
    viewport.dataset.fullSize = String(fullSize);
    actualSize.setAttribute('aria-pressed', String(fullSize));
    viewport.scrollTop = 0;
    viewport.scrollLeft = 0;
  }
  actualSize.addEventListener('click', () => setFigureSize(viewport.dataset.fullSize !== 'true'));
  byId('paper-gallery').addEventListener('click', event => {
    const trigger = event.target.closest('button[data-figure]');
    if (!trigger) return;
    const figure = trigger.closest('figure');
    const original = figure.querySelector('img');
    const preview = byId('figure-viewer-image');
    preview.src = original.src;
    preview.alt = original.alt;
    byId('figure-viewer-title').textContent = figure.querySelector('figcaption strong').textContent;
    const download = byId('figure-download');
    download.href = original.src;
    download.download = 'figure-' + trigger.dataset.figure + '.jpg';
    setFigureSize(false);
    viewer.showModal();
  });
  for (const id of Object.keys(charts)) {
    const canvas = byId(id);
    new ResizeObserver(() => paintChart(id)).observe(canvas.parentElement);
    if (chartObserver && !reducedMotion.matches) charts[id].progress = 0;
    chartObserver?.observe(canvas);
  }
  update();
  paintChart('monthly');
  paintChart('audit-chart');
})();
