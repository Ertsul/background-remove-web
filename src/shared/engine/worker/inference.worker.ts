/// <reference lib="webworker" />

import * as ort from 'onnxruntime-web';
import type {
  WorkerDisposeMessage,
  WorkerErrorMessage,
  WorkerInboundMessage,
  WorkerInitMessage,
  WorkerOutboundMessage,
  WorkerPredictMessage,
  WorkerPredictResultMessage,
  WorkerProgressMessage,
  WorkerReadyMessage,
} from './types';

let session: ort.InferenceSession | null = null;
let activeProvider: 'webgpu' | 'wasm' = 'wasm';

function post(message: WorkerOutboundMessage): void {
  self.postMessage(message);
}

function postError(message: string, requestId?: string): void {
  const errorMessage: WorkerErrorMessage = { type: 'error', message, requestId };
  post(errorMessage);
}

async function createSession(
  modelBuffer: ArrayBuffer,
  preferWebGpu: boolean,
): Promise<ort.InferenceSession> {
  post({
    type: 'progress',
    phase: 'init',
    message: 'Initializing inference engine…',
  } satisfies WorkerProgressMessage);

  if (preferWebGpu) {
    try {
      activeProvider = 'webgpu';
      return await ort.InferenceSession.create(modelBuffer, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      });
    } catch {
      post({
        type: 'progress',
        phase: 'init',
        message: 'WebGPU unavailable, falling back to WASM…',
        provider: 'wasm',
      } satisfies WorkerProgressMessage);
    }
  }

  try {
    activeProvider = 'wasm';
    return await ort.InferenceSession.create(modelBuffer, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
  } catch {
    throw new Error('Failed to initialize WASM inference session');
  }
}

async function handleInit(message: WorkerInitMessage): Promise<void> {
  if (session) {
    await session.release();
    session = null;
  }

  session = await createSession(message.modelBuffer, message.preferWebGpu);

  const readyMessage: WorkerReadyMessage = {
    type: 'ready',
    provider: activeProvider,
  };
  post(readyMessage);
}

async function handlePredict(message: WorkerPredictMessage): Promise<void> {
  if (!session) {
    postError('Inference session not initialized', message.requestId);
    return;
  }

  try {
    const inputName = session.inputNames[0] ?? 'input';
    const inputTensor = new ort.Tensor('float32', message.tensor, [...message.shape]);
    const feeds: Record<string, ort.Tensor> = { [inputName]: inputTensor };

    const results = await session.run(feeds);
    const outputName = session.outputNames[0] ?? Object.keys(results)[0];
    const output = results[outputName];

    if (!output) {
      postError('Model returned no output', message.requestId);
      return;
    }

    const data = output.data as Float32Array;
    const dims = output.dims;
    const height = dims.length >= 2 ? Number(dims[dims.length - 2]) : 1024;
    const width = dims.length >= 1 ? Number(dims[dims.length - 1]) : 1024;

    const resultMessage: WorkerPredictResultMessage = {
      type: 'predict-result',
      requestId: message.requestId,
      mask: data,
      width,
      height,
    };
    post(resultMessage);
  } catch (error) {
    postError(error instanceof Error ? error.message : String(error), message.requestId);
  }
}

async function handleDispose(_message: WorkerDisposeMessage): Promise<void> {
  if (session) {
    await session.release();
    session = null;
  }
}

self.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const message = event.data;
  try {
    switch (message.type) {
      case 'init':
        await handleInit(message);
        break;
      case 'predict':
        await handlePredict(message);
        break;
      case 'dispose':
        await handleDispose(message);
        break;
      default:
        postError('Unknown worker message type');
    }
  } catch (error) {
    postError(error instanceof Error ? error.message : String(error));
  }
};
