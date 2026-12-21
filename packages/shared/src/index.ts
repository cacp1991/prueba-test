export interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  path: string;
  timestamp: string;
}

export interface HealthStatusDto {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  environment: string;
  database: 'connected' | 'disconnected' | 'unconfigured';
  timestamp: string;
}
