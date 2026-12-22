import express from 'express';
import { pinoHttp } from 'pino-http';
import { errorHandler, notFoundHandler } from './http/errorHandler.js';
import { pincodeRoutes } from './http/pincodeRoutes.js';
import { PincodeService } from './services/pincodeService.js';
import { PincodeDirectoryClient } from './upstream/pincodeDirectoryClient.js';

export function createApp(config, logger) {
  const client = new PincodeDirectoryClient(config);
  const service = new PincodeService(client);

  const app = express();

  app.use(pinoHttp({ logger }));
  app.use('/pincodes', pincodeRoutes(service));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
