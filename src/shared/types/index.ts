export type ExecutionProvider = 'webgpu' | 'wasm';

export type TaskStatus =
  | 'idle'
  | 'downloading'
  | 'loading-model'
  | 'preprocessing'
  | 'inferring'
  | 'postprocessing'
  | 'downloading-result'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface ProgressInfo {
  status: TaskStatus;
  progress: number;
  message: string;
  elapsedMs?: number;
}

export interface ImageFetchRequest {
  url: string;
  pageUrl: string;
}

export interface RemoveBackgroundRequest {
  url: string;
  pageUrl: string;
}

export interface RemoveBackgroundResponse {
  taskId: string;
}

export interface TaskProgressMessage {
  taskId: string;
  progress: ProgressInfo;
}

export interface TaskErrorMessage {
  taskId: string;
  error: string;
}

export interface ImageFetchResult {
  blobUrl: string;
  width: number;
  height: number;
  mimeType: string;
  sourceUrl: string;
}

export interface ImageSourceInfo {
  url: string;
  element: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
}

export interface UserSettings {
  autoDownload: boolean;
  featherRadius: number;
  preferWebGpu: boolean;
  showToast: boolean;
}

export interface ExtensionStats {
  totalProcessed: number;
  lastProcessedAt: number | null;
}

export interface BackgroundMessage<T = unknown> {
  type: string;
  payload?: T;
  requestId?: string;
}

export interface BackgroundResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface InferenceInput {
  tensor: Float32Array;
  shape: readonly [number, number, number, number];
  originalWidth: number;
  originalHeight: number;
}

export interface InferenceOutput {
  mask: Float32Array;
  width: number;
  height: number;
}

export interface CachedModelRecord {
  version: string;
  data: ArrayBuffer;
  cachedAt: number;
  size: number;
}

export interface ModelLoadProgress {
  phase: 'download' | 'cache' | 'init';
  loaded: number;
  total: number;
  message: string;
}

export interface RmbgTask {
  id: string;
  imageUrl: string;
  status: TaskStatus;
  abortController: AbortController;
  createdAt: number;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: number;
  context?: string;
  data?: unknown;
}
