import { setTimeout as sleep } from 'node:timers/promises';
import { AppError } from '../lib/errors.js';

const PAGE_SIZE = 10;
const MAX_TRIES = 3;
const RETRY_DELAY_MS = 300;

export class PincodeDirectoryClient {
  constructor({ apiUrl, apiKey, timeoutMs = 8000 }) {
    this.apiUrl = apiUrl;
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
  }

  async fetchAll(pincode) {
    const records = [];
    let total;

    do {
      const page = await this.fetchPage(pincode, records.length);
      total = Number(page.total);
      if (page.records.length === 0) break;
      records.push(...page.records);
    } while (records.length < total);

    if (records.length !== total) {
      throw upstreamError(new Error(`Expected ${total} records but got ${records.length}`));
    }
    if (records.some((record) => String(record.pincode) !== pincode)) {
      throw upstreamError(new Error('Got records for a different pincode'));
    }
    return records;
  }

  async fetchPage(pincode, offset) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.callApi(pincode, offset);
      } catch (error) {
        if (attempt === MAX_TRIES) throw upstreamError(error);
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  async callApi(pincode, offset) {
    const url = new URL(this.apiUrl);
    url.searchParams.set('api-key', this.apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', PAGE_SIZE);
    url.searchParams.set('offset', offset);
    url.searchParams.set('filters[pincode]', pincode);

    const response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (data.status !== 'ok' || !Array.isArray(data.records)) {
      throw new Error('Unexpected response from data.gov.in');
    }
    return data;
  }
}

function upstreamError(cause) {
  if (cause.name === 'TimeoutError') {
    return new AppError(504, 'UPSTREAM_TIMEOUT', 'The post office directory took too long to respond.', {
      cause,
    });
  }
  return new AppError(502, 'UPSTREAM_ERROR', 'The post office directory could not be read.', { cause });
}
