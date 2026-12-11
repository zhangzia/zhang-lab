// Shared labels for the catalog and each MATLAB replay.
const modelLabels = {
  Original: 'NPCC 2013 Benchmark',
  Updated: 'NPCC 2026',
  'Future GFL': 'NPCC 2030 GFL',
  'Future GFM': 'NPCC 2030 GFM'
};

const caseDisplay = {
  model(key) {
    return modelLabels[key] ?? key;
  },
  dispatchKey(point) {
    return point.split('-').at(-1);
  },
  dispatch(point) {
    const key = this.dispatchKey(point);
    if (key === 'base') return 'Reference load';
    const extra = /^queue(\d+(?:p\d+)?)$/.exec(key);
    const pct = {half:'50', full:'100'}[key] ?? extra?.[1].replace('p','.');
    return pct ? pct + '% queue schedule' : point;
  },
  stability(status) {
    if (status === 'Completed') return 'Stable';
    if (status === 'Angle limit') return 'Unstable';
    return status ? 'Indeterminate' : 'Pending';
  },
  duration(scheduledMs, onset, end) {
    const actual = Math.max(0, Math.round((end - onset) * 1e6) / 1e3);
    if (actual + 0.01 < scheduledMs) return actual + ' ms of ' + scheduledMs + ' ms';
    return scheduledMs + ' ms';
  }
};

