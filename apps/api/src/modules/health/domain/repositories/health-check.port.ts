export const HEALTH_CHECK_PORT = Symbol('HEALTH_CHECK_PORT');

export type DatabaseHealthState = 'connected' | 'disconnected' | 'unconfigured';

export interface HealthCheckPort {
  checkDatabase(): Promise<DatabaseHealthState>;
}
