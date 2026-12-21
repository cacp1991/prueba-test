export interface HealthSnapshotProps {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  environment: string;
  database: 'connected' | 'disconnected' | 'unconfigured';
  timestamp: string;
}

export class HealthSnapshot {
  readonly status: HealthSnapshotProps['status'];
  readonly service: string;
  readonly environment: string;
  readonly database: HealthSnapshotProps['database'];
  readonly timestamp: string;

  constructor(props: HealthSnapshotProps) {
    this.status = props.status;
    this.service = props.service;
    this.environment = props.environment;
    this.database = props.database;
    this.timestamp = props.timestamp;
  }
}
