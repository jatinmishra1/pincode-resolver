import { parseCoordinates } from '../domain/coordinates.js';
import { findTopOffices } from '../domain/topOffices.js';
import { Cache } from '../lib/cache.js';
import { AppError } from '../lib/errors.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export class PincodeService {
  constructor(client) {
    this.client = client;
    this.cache = new Cache(ONE_DAY_MS);
  }

  async getOffices(pincode) {
    let offices = this.cache.get(pincode);
    if (!offices) {
      const records = await this.client.fetchAll(pincode);
      if (records.length === 0) {
        throw new AppError(404, 'PINCODE_NOT_FOUND', `No post office found for pincode ${pincode}.`);
      }
      offices = records.map(toOffice);
      this.cache.set(pincode, offices);
    }
    return { pincode, count: offices.length, offices };
  }

  async getLocation(pincode) {
    const { offices } = await this.getOffices(pincode);
    const top = findTopOffices(offices);
    if (!top) {
      throw new AppError(
        404,
        'LOCATION_UNAVAILABLE',
        `Pincode ${pincode} exists, but none of its post offices has usable coordinates.`,
      );
    }
    return { pincode, level: top.level, count: top.offices.length, offices: top.offices };
  }
}

function toOffice(record) {
  const position = parseCoordinates(record.latitude, record.longitude);
  return {
    name: record.officename?.trim(),
    type: record.officetype?.trim(),
    delivery: record.delivery,
    district: record.district,
    state: record.statename,
    latitude: position?.latitude ?? null,
    longitude: position?.longitude ?? null,
  };
}
