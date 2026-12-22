import { createServer } from 'node:http';

export const record = (pincode, officetype, overrides = {}) => ({
  officename: `${officetype} office`,
  pincode,
  officetype,
  delivery: 'Delivery',
  district: 'DISTRICT',
  statename: 'STATE',
  latitude: '20.5',
  longitude: '78.5',
  ...overrides,
});

export const many = (count, pincode, officetype, overrides = {}) =>
  Array.from({ length: count }, (_, i) =>
    record(pincode, officetype, { officename: `${officetype} ${i + 1}`, ...overrides }),
  );

/** A local HTTP server that behaves like data.gov.in, including its cap of 10 records per call. */
export async function startFakeUpstream() {
  const data = new Map();
  const state = { calls: [], intercept: undefined, pageCap: 10 };

  const server = createServer((req, res) => {
    const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
    const offset = Number(query.get('offset'));
    state.calls.push(offset);
    if (state.intercept?.({ offset, call: state.calls.length, res })) return;

    const all = data.get(query.get('filters[pincode]') ?? '') ?? [];
    const limit = Math.min(Number(query.get('limit')), state.pageCap);
    const records = all.slice(offset, offset + limit);
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        status: 'ok',
        total: all.length,
        count: records.length,
        limit: String(limit),
        offset: String(offset),
        records,
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}/resource/test`,
    data,
    state,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
