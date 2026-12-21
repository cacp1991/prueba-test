import type { SystemStatus } from '../models/system-status.model';

export interface SystemStatusRepository {
  getHealth(): Promise<SystemStatus>;
}
