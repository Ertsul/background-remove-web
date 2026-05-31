export const APP_NAME = 'Background Remove';

export const MODEL_CONFIG = {
  version: '1.0.0',
  url: 'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model.onnx',
  dbName: 'bg-remove-model-cache',
  storeName: 'models',
  cacheKey: 'rmbg-v1',
} as const;

export const INFERENCE_CONFIG = {
  inputSize: 1024,
  inputShape: [1, 3, 1024, 1024] as const,
  mean: [0.485, 0.456, 0.406] as const,
  std: [0.229, 0.224, 0.225] as const,
} as const;

export const MASK_CONFIG = {
  featherRadius: 2,
  antialias: true,
} as const;

export const TASK_QUEUE_CONFIG = {
  maxConcurrent: 1,
} as const;

export const MESSAGE_TYPES = {
  FETCH_IMAGE: 'FETCH_IMAGE',
  DOWNLOAD_PNG: 'DOWNLOAD_PNG',
  DOWNLOAD_BLOB: 'DOWNLOAD_BLOB',
  GET_SETTINGS: 'GET_SETTINGS',
  SET_SETTINGS: 'SET_SETTINGS',
  GET_STATS: 'GET_STATS',
  REMOVE_BACKGROUND: 'REMOVE_BACKGROUND',
  CANCEL_TASK: 'CANCEL_TASK',
  TASK_PROGRESS: 'TASK_PROGRESS',
  TASK_COMPLETE: 'TASK_COMPLETE',
  TASK_ERROR: 'TASK_ERROR',
} as const;

export type MessageType = (typeof MESSAGE_TYPES)[keyof typeof MESSAGE_TYPES];
