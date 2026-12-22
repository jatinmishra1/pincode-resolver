import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('needs only the API key', () => {
    expect(loadConfig({ DATA_GOV_API_KEY: 'k' })).toMatchObject({ apiKey: 'k', port: 3000 });
  });

  it('reads the port', () => {
    expect(loadConfig({ DATA_GOV_API_KEY: 'k', PORT: '4000' }).port).toBe(4000);
  });

  it.each([[{}], [{ DATA_GOV_API_KEY: '  ' }]])('refuses to start without a key: %j', (env) => {
    expect(() => loadConfig(env)).toThrow('DATA_GOV_API_KEY');
  });
});
