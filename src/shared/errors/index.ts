export class AppError extends Error {
  readonly code: string;
  readonly recoverable: boolean;

  constructor(message: string, code: string, recoverable = true) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.recoverable = recoverable;
  }
}

export class ModelLoadError extends AppError {
  constructor(message: string) {
    super(message, 'MODEL_LOAD_ERROR', true);
    this.name = 'ModelLoadError';
  }
}

export class ImageFetchError extends AppError {
  constructor(message: string) {
    super(message, 'IMAGE_FETCH_ERROR', true);
    this.name = 'ImageFetchError';
  }
}

export class InferenceError extends AppError {
  constructor(message: string) {
    super(message, 'INFERENCE_ERROR', true);
    this.name = 'InferenceError';
  }
}

export class TaskCancelledError extends AppError {
  constructor() {
    super('Task was cancelled', 'TASK_CANCELLED', true);
    this.name = 'TaskCancelledError';
  }
}

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof Error) {
    return new AppError(error.message, 'UNKNOWN_ERROR');
  }
  return new AppError(String(error), 'UNKNOWN_ERROR');
}

export function getErrorMessage(error: unknown): string {
  return normalizeError(error).message;
}
