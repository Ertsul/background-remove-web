import type { ExecutionProvider, InferenceOutput, ModelLoadProgress } from '../../types';

export interface WorkerInitMessage {
  type: 'init';
  modelBuffer: ArrayBuffer;
  preferWebGpu: boolean;
}

export interface WorkerPredictMessage {
  type: 'predict';
  tensor: Float32Array;
  shape: readonly number[];
  requestId: string;
}

export interface WorkerDisposeMessage {
  type: 'dispose';
}

export interface WorkerProgressMessage {
  type: 'progress';
  phase: ModelLoadProgress['phase'];
  message: string;
  provider?: ExecutionProvider;
}

export interface WorkerReadyMessage {
  type: 'ready';
  provider: ExecutionProvider;
}

export interface WorkerPredictResultMessage {
  type: 'predict-result';
  requestId: string;
  mask: Float32Array;
  width: number;
  height: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  requestId?: string;
  message: string;
}

export type WorkerInboundMessage =
  | WorkerInitMessage
  | WorkerPredictMessage
  | WorkerDisposeMessage;

export type WorkerOutboundMessage =
  | WorkerProgressMessage
  | WorkerReadyMessage
  | WorkerPredictResultMessage
  | WorkerErrorMessage;

export type PredictResult = InferenceOutput & {
  provider: ExecutionProvider;
};
