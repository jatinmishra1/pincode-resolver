import { describe, expect, it } from 'vitest';
import { parseCoordinates } from '../src/domain/coordinates.js';
import { findTopOffices } from '../src/domain/topOffices.js';

describe('parseCoordinates', () => {
  it('turns numeric strings into numbers', () => {
    expect(parseCoordinates('12.971599', '77.594563')).toEqual({ latitude: 12.971599, longitude: 77.594563 });
  });

  it.each([
    ['Port Blair', '11.66', '92.73'],
    ['Leh', '34.16', '77.58'],
    ['Kanyakumari', '8.08', '77.55'],
  ])('accepts the far ends of India: %s', (_place, lat, lon) => {
    expect(parseCoordinates(lat, lon)).not.toBeNull();
  });

  it.each([
    ['NA', 'NA', 'NA'],
    ['blank', '', ''],
    ['only one value', '28.6', 'NA'],
    ['trailing minus', '38.0621050-', '77.2'],
    ['compass letter', '21.9161 N', '77.2'],
    ['zero', '0', '0'],
    ['swapped', '76.5925278', '28.8955833'],
    ['outside India', '51.5', '-0.12'],
    ['infinite', 'Infinity', '77.2'],
  ])('rejects %s', (_case, lat, lon) => {
    expect(parseCoordinates(lat, lon)).toBeNull();
  });
});

describe('findTopOffices', () => {
  const office = (type, located = true) => ({
    name: type,
    type,
    delivery: 'Delivery',
    district: 'D',
    state: 'S',
    latitude: located ? 20 : null,
    longitude: located ? 78 : null,
  });

  it.each([
    ['HO beats PO and BO, whatever the order', [office('BO'), office('PO'), office('HO')], 'HO', 1],
    ['PO when there is no HO', [office('BO'), office('PO'), office('PO')], 'PO', 2],
    ['BO when there is nothing else', [office('BO')], 'BO', 1],
    [
      'falls to PO when the HO has no coordinates',
      [office('HO', false), office('PO'), office('BO')],
      'PO',
      1,
    ],
    [
      'falls to BO when HO and PO have none',
      [office('HO', false), office('PO', false), office('BO')],
      'BO',
      1,
    ],
    ['drops only the unusable one of two HOs', [office('HO', false), office('HO'), office('PO')], 'HO', 1],
  ])('%s', (_case, offices, level, count) => {
    const top = findTopOffices(offices);
    expect(top?.level).toBe(level);
    expect(top?.offices).toHaveLength(count);
  });

  it('returns null when nothing can be located', () => {
    expect(findTopOffices([office('HO', false), office('BO', false)])).toBeNull();
    expect(findTopOffices([])).toBeNull();
  });

  it('ignores an unknown office type', () => {
    expect(findTopOffices([office('XX')])).toBeNull();
  });
});
