import '../polyfills';

import { InferenceError } from '../errors';
import { logger } from '../logger';
import type { ExecutionProvider, ModelLoadProgress, InferenceOutput } from '../types';

import * as ort from 'onnxruntime-web';

// Configure ORT WASM paths for web app
// In Vite dev/prod, public/assets/ files are served from root
ort.env.wasm.wasmPaths = '/assets/';
ort.env.wasm.numThreads = 1;
ort.env.wasm.simd = true;
ort.env.logLevel = 'verbose';
console.log('[RmbgEngine] Configured ORT with WASM path:', ort.env.wasm.wasmPaths);
if (typeof self !== 'undefined' && !(self as any).ort) {
  (self as any).ort = ort;
  console.log('[RmbgEngine] Exposed ort globally');
}

type ProgressHandler = (progress: ModelLoadProgress) => void;

export class RmbgEngine {
  private session: ort.InferenceSession | null = null;
  private ready = false;
  private provider: ExecutionProvider = 'wasm';

  async loadModel(
    modelBuffer: ArrayBuffer,
    _preferWebGpu = true,
    onProgress?: ProgressHandler,
  ): Promise<ExecutionProvider> {
    if (this.session) {
      await this.session.release();
      this.session = null;
    }

    onProgress?.({
      phase: 'init',
      loaded: 0,
      total: 0,
      message: 'Initializing inference engine…',
    });

    let activeProvider: 'webgpu' | 'wasm' = 'wasm';
    let session: ort.InferenceSession;

    activeProvider = 'wasm';
    session = await ort.InferenceSession.create(modelBuffer, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    this.session = session;
    this.provider = activeProvider;
    this.ready = true;
    logger.info(`Engine ready (${activeProvider})`, 'RmbgEngine');
    return activeProvider;
  }

  async predict(
    tensor: Float32Array,
    shape: readonly number[],
  ): Promise<InferenceOutput> {
    if (!this.session || !this.ready) {
      throw new InferenceError('Engine not initialized');
    }

    try {
      const inputName = this.session.inputNames[0] ?? 'input';
      const inputTensor = new ort.Tensor('float32', tensor, [...shape]);
      const feeds: Record<string, ort.Tensor> = { [inputName]: inputTensor };

      const results = await this.session.run(feeds);
      const outputName = this.session.outputNames[0] ?? Object.keys(results)[0];
      const output = results[outputName];

      if (!output) {
        throw new InferenceError('Model returned no output');
      }

      const data = output.data as Float32Array;
      const dims = output.dims;
      const height = dims.length >= 2 ? Number(dims[dims.length - 2]) : 1024;
      const width = dims.length >= 1 ? Number(dims[dims.length - 1]) : 1024;

      return {
        mask: data,
        width,
        height,
      };
    } catch (error) {
      throw new InferenceError(error instanceof Error ? error.message : String(error));
    }
  }

  async dispose(): Promise<void> {
    if (this.session) {
      await this.session.release();
      this.session = null;
    }
    this.ready = false;
    logger.info('Engine disposed', 'RmbgEngine');
  }

  getProvider(): ExecutionProvider {
    return this.provider;
  }

  isReady(): boolean {
    return this.ready;
  }
}

export const rmbgEngine = new RmbgEngine();
