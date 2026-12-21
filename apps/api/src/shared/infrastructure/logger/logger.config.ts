import { ConsoleLogger } from '@nestjs/common';

export function createAppLogger(): ConsoleLogger {
  return new ConsoleLogger({
    json: process.env.NODE_ENV === 'production',
    prefix: 'API',
  });
}
