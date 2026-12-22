import { pino } from 'pino';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { many, record, startFakeUpstream } from './fakeUpstream.js';

const API_KEY = 'secret-test-key';

let upstream;
let server;
let logs;

const get = async (path) => {
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}${path}`);
  return { status: response.status, body: await response.json() };
};

beforeEach(async () => {
  upstream = await startFakeUpstream();
  logs = '';
  const logger = pino({ level: 'info' }, { write: (line) => void (logs += line) });
  const config = loadConfig({ DATA_GOV_API_KEY: API_KEY, DATA_GOV_URL: upstream.url });
  server = createApp({ ...config, timeoutMs: 150 }, logger).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await upstream.close();
});

describe('GET /pincodes/:pincode/offices', () => {
  it.each([
    ['560001', 9, 1],
    ['110001', 23, 3],
    ['791001', 49, 5],
    ['400001', 10, 1],
    ['400002', 20, 2],
    ['400003', 11, 2],
  ])('%s: returns all %i offices in %i upstream calls', async (pincode, total, calls) => {
    upstream.data.set(pincode, many(total, pincode, 'BO'));
    const { status, body } = await get(`/pincodes/${pincode}/offices`);
    expect(status).toBe(200);
    expect(body.count).toBe(total);
    expect(new Set(body.offices.map((o) => o.name)).size).toBe(total);
    expect(upstream.state.calls).toHaveLength(calls);
  });

  it('still returns everything when the key allows fewer records per call', async () => {
    upstream.state.pageCap = 4;
    upstream.data.set('110001', many(23, '110001', 'BO'));
    const { body } = await get('/pincodes/110001/offices');
    expect(new Set(body.offices.map((o) => o.name)).size).toBe(23);
  });

  it('maps a record to the documented shape', async () => {
    upstream.data.set('560001', [
      record('560001', 'HO', {
        officename: 'Bengaluru G.P.O.',
        district: 'BENGALURU URBAN',
        statename: 'KARNATAKA',
        latitude: '12.9715990',
        longitude: '77.5945630',
      }),
    ]);
    const { body } = await get('/pincodes/560001/offices');
    expect(body).toEqual({
      pincode: '560001',
      count: 1,
      offices: [
        {
          name: 'Bengaluru G.P.O.',
          type: 'HO',
          delivery: 'Delivery',
          district: 'BENGALURU URBAN',
          state: 'KARNATAKA',
          latitude: 12.971599,
          longitude: 77.594563,
        },
      ],
    });
  });

  it('keeps an office with unusable coordinates, as null', async () => {
    upstream.data.set('791001', [
      record('791001', 'PO'),
      record('791001', 'BO', { latitude: 'NA', longitude: 'NA' }),
      record('791001', 'BO', { latitude: null, longitude: null }),
    ]);
    const { body } = await get('/pincodes/791001/offices');
    expect(body.count).toBe(3);
    expect(body.offices[1]).toMatchObject({ latitude: null, longitude: null });
    expect(body.offices[2]).toMatchObject({ latitude: null, longitude: null });
  });
});

describe('GET /pincodes/:pincode/location', () => {
  it('560001: returns the only HO', async () => {
    upstream.data.set('560001', [
      ...many(8, '560001', 'PO'),
      record('560001', 'HO', {
        officename: 'Bengaluru G.P.O.',
        latitude: '12.971599',
        longitude: '77.594563',
      }),
    ]);
    const { status, body } = await get('/pincodes/560001/location');
    expect(status).toBe(200);
    expect(body).toMatchObject({ pincode: '560001', level: 'HO', count: 1 });
    expect(body.offices[0]).toMatchObject({ latitude: 12.971599, longitude: 77.594563 });
  });

  it('110001: returns both HOs, even when they sit on different pages', async () => {
    upstream.data.set('110001', [
      record('110001', 'HO', {
        officename: 'Sansad Marg HO',
        latitude: '28.6225833',
        longitude: '77.2127222',
      }),
      ...many(21, '110001', 'PO'),
      record('110001', 'HO', { officename: 'New Delhi GPO', latitude: '28.626806', longitude: '77.20663' }),
    ]);
    const { body } = await get('/pincodes/110001/location');
    expect(body).toMatchObject({ level: 'HO', count: 2 });
    expect(body.offices.map((o) => o.name).sort()).toEqual(['New Delhi GPO', 'Sansad Marg HO']);
  });

  it('falls back to PO when the HO has latitude and longitude swapped', async () => {
    upstream.data.set('124001', [
      record('124001', 'HO', { officename: 'Rohtak HO', latitude: '76.5925278', longitude: '28.8955833' }),
      record('124001', 'PO', { officename: 'Bus Stand', latitude: '28.8955833', longitude: '76.5925278' }),
    ]);
    const { body } = await get('/pincodes/124001/location');
    expect(body).toMatchObject({ level: 'PO', count: 1, offices: [{ name: 'Bus Stand' }] });
  });

  it('answers 404 LOCATION_UNAVAILABLE when no office has coordinates', async () => {
    upstream.data.set('176060', [record('176060', 'PO', { latitude: 'NA', longitude: 'NA' })]);
    const { status, body } = await get('/pincodes/176060/location');
    expect(status).toBe(404);
    expect(body.error.code).toBe('LOCATION_UNAVAILABLE');
  });
});

describe('errors shared by both endpoints', () => {
  describe.each(['offices', 'location'])('/%s', (endpoint) => {
    it.each(['12345', '1234567', '012345', '56000a', '-60001', '%20560001', '５６０００１', '%ZZ'])(
      'rejects %s without calling upstream',
      async (pincode) => {
        const { status, body } = await get(`/pincodes/${pincode}/${endpoint}`);
        expect(status).toBe(400);
        expect(body.error.code).toBe('INVALID_PINCODE');
        expect(upstream.state.calls).toHaveLength(0);
      },
    );

    it('answers 404 for an unknown pincode', async () => {
      const { status, body } = await get(`/pincodes/999999/${endpoint}`);
      expect(status).toBe(404);
      expect(body.error.code).toBe('PINCODE_NOT_FOUND');
    });

    it('answers 502 when upstream keeps failing', async () => {
      upstream.state.intercept = ({ res }) => {
        res.writeHead(500).end();
        return true;
      };
      const { status, body } = await get(`/pincodes/560001/${endpoint}`);
      expect(status).toBe(502);
      expect(body.error.code).toBe('UPSTREAM_ERROR');
      expect(upstream.state.calls).toHaveLength(3);
    });
  });

  it('answers 404 for an unknown route', async () => {
    const { status, body } = await get('/nope');
    expect(status).toBe(404);
    expect(body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});

describe('an unreliable upstream', () => {
  it('recovers when a retry succeeds', async () => {
    upstream.data.set('560001', many(9, '560001', 'PO'));
    upstream.state.intercept = ({ call, res }) => {
      if (call > 1) return false;
      res.writeHead(503).end();
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(200);
    expect(upstream.state.calls).toHaveLength(2);
  });

  it('answers 504 when upstream hangs', async () => {
    upstream.state.intercept = () => true;
    const { status, body } = await get('/pincodes/560001/offices');
    expect(status).toBe(504);
    expect(body.error.code).toBe('UPSTREAM_TIMEOUT');
  });

  it('fails instead of returning a partial list when a later page fails', async () => {
    upstream.data.set('110001', many(23, '110001', 'BO'));
    upstream.state.intercept = ({ offset, res }) => {
      if (offset !== 20) return false;
      res.writeHead(500).end();
      return true;
    };
    const { status, body } = await get('/pincodes/110001/offices');
    expect(status).toBe(502);
    expect(body.offices).toBeUndefined();
  });

  it('fails when fewer records arrive than upstream promised', async () => {
    upstream.state.intercept = ({ res }) => {
      res.end(JSON.stringify({ status: 'ok', total: 5, records: many(3, '560001', 'PO') }));
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(502);
  });

  it('fails when a page is empty but more records were promised', async () => {
    upstream.state.intercept = ({ res }) => {
      res.end(JSON.stringify({ status: 'ok', total: 5, records: [] }));
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(502);
  });

  it('fails when upstream ignores the filter and sends another pincode', async () => {
    upstream.state.intercept = ({ res }) => {
      res.end(JSON.stringify({ status: 'ok', total: 1, records: many(1, '110001', 'PO') }));
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(502);
  });

  it('fails when upstream sends HTML with status 200', async () => {
    upstream.state.intercept = ({ res }) => {
      res.end('<html>maintenance</html>');
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(502);
  });

  it('never exposes the API key when it is rejected', async () => {
    upstream.state.intercept = ({ res }) => {
      res.writeHead(403).end(JSON.stringify({ error: 'Key not authorised' }));
      return true;
    };
    const { status, body } = await get('/pincodes/560001/offices');
    expect(status).toBe(502);
    expect(logs).toContain('HTTP 403');
    expect(JSON.stringify(body) + logs).not.toContain(API_KEY);
  });
});

describe('cache', () => {
  it('uses one upstream read for both endpoints', async () => {
    upstream.data.set('560001', many(9, '560001', 'PO'));
    await get('/pincodes/560001/offices');
    await get('/pincodes/560001/location');
    expect(upstream.state.calls).toHaveLength(1);
  });

  it('asks again after a failure', async () => {
    upstream.data.set('560001', many(9, '560001', 'PO'));
    upstream.state.intercept = ({ res }) => {
      res.writeHead(400).end();
      return true;
    };
    expect((await get('/pincodes/560001/offices')).status).toBe(502);
    upstream.state.intercept = undefined;
    expect((await get('/pincodes/560001/offices')).status).toBe(200);
  });
});
