import { Router } from 'express';
import { AppError } from '../lib/errors.js';

const PINCODE = /^[1-9]\d{5}$/;

function parsePincode(value) {
  if (!PINCODE.test(value)) {
    throw new AppError(400, 'INVALID_PINCODE', 'Pincode must be 6 digits and must not start with 0.');
  }
  return value;
}

export function pincodeRoutes(service) {
  const router = Router();

  router.get('/:pincode/offices', async (req, res) => {
    res.json(await service.getOffices(parsePincode(req.params.pincode)));
  });

  router.get('/:pincode/location', async (req, res) => {
    res.json(await service.getLocation(parsePincode(req.params.pincode)));
  });

  return router;
}
