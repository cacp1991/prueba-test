export interface SystemStatus {
  readonly status: 'ok' | 'degraded' | 'error';
  readonly service: string;
  readonly environment: string;
  readonly database: 'connected' | 'disconnected' | 'unconfigured';
  readonly timestamp: string;
}
