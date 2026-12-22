import { pino } from 'pino';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);
const logger = pino();
const app = createApp(config, logger);

app.listen(config.port, (error) => {
  if (error) throw error;
  logger.info(`Server running on http://localhost:${config.port}`);
});
