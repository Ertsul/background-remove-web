import '../polyfills';

import { imagePreprocessor } from '../engine/ImagePreprocessor';
import { maskComposer } from '../engine/MaskComposer';
import { rmbgEngine } from '../engine/RmbgEngine';
import { getErrorMessage, TaskCancelledError } from '../errors';
import { logger } from '../logger';
import type { ProgressInfo, UserSettings } from '../types';
import { downloadBlob, formatDuration, generateFilename } from '../utils';
import { modelCacheService } from './ModelCacheService';
import { createProgressUpdate, TaskQueue } from './TaskQueue';

export interface PipelineResult {
  blob: Blob;
  elapsedMs: number;
  filename: string;
}

type DownloadHandler = (blob: Blob, filename: string) => void;

export interface PipelineInput {
  blobUrl?: string;
  blob?: Blob;
  arrayBuffer?: ArrayBuffer;
  width: number;
  height: number;
  mimeType: string;
  sourceUrl: string;
}

export class RemoveBgPipeline {
  private queue = new TaskQueue<PipelineResult>();
  private modelLoaded = false;
  private settings: UserSettings = {
    autoDownload: false,
    featherRadius: 2,
    preferWebGpu: true,
    showToast: true,
  };
  private downloadHandler: DownloadHandler = downloadBlob;

  constructor() {
    this.queue.onProgress((_taskId, info) => {
      logger.debug(`Progress: ${info.message}`, 'Pipeline');
    });
  }

  setSettings(settings: Partial<UserSettings>): void {
    this.settings = { ...this.settings, ...settings };
  }

  setDownloadHandler(handler: DownloadHandler): void {
    this.downloadHandler = handler;
  }

  getQueue(): TaskQueue<PipelineResult> {
    return this.queue;
  }

  process(
    input: PipelineInput,
    onProgress?: (info: ProgressInfo) => void,
    taskId?: string,
  ): string {
    const id = taskId ?? crypto.randomUUID();

    this.queue.enqueue({
      id,
      execute: async (signal, report) => {
        const emit = (info: ProgressInfo): void => {
          report(info);
          onProgress?.(info);
        };
        return this.runInference(input, signal, emit);
      },
    });

    return id;
  }

  cancel(taskId: string): boolean {
    return this.queue.cancel(taskId);
  }

  dispose(): void {
    this.queue.cancelAll();
    void rmbgEngine.dispose();
    this.modelLoaded = false;
  }

  private async loadBlob(input: PipelineInput): Promise<Blob> {
    if (input.blob) {
      return input.blob;
    }
    if (input.blobUrl) {
      const response = await fetch(input.blobUrl);
      return response.blob();
    }
    if (input.arrayBuffer) {
      return new Blob([input.arrayBuffer], { type: input.mimeType });
    }
    throw new Error('No valid input provided');
  }

  private async runInference(
    input: PipelineInput,
    signal: AbortSignal,
    emit: (info: ProgressInfo) => void,
  ): Promise<PipelineResult> {
    const startTime = Date.now();

    const checkCancelled = (): void => {
      if (signal.aborted) throw new TaskCancelledError();
    };

    try {
      checkCancelled();
      emit(createProgressUpdate('downloading', 5, 'Checking model cache…'));

      const modelBuffer = await modelCacheService.getModel((cacheProgress) => {
        emit(
          createProgressUpdate(
            cacheProgress.phase === 'download' ? 'downloading' : 'loading-model',
            cacheProgress.total
              ? Math.round((cacheProgress.loaded / cacheProgress.total) * 30)
              : 15,
            cacheProgress.message,
          ),
        );
      });

      checkCancelled();

      if (!this.modelLoaded || !rmbgEngine.isReady()) {
        emit(createProgressUpdate('loading-model', 35, 'Loading AI model…'));
        await rmbgEngine.loadModel(modelBuffer, this.settings.preferWebGpu, (p) => {
          emit(createProgressUpdate('loading-model', 40, p.message));
        });
        this.modelLoaded = true;
      }

      checkCancelled();
      emit(createProgressUpdate('preprocessing', 50, 'Preprocessing image…'));

      const blob = await this.loadBlob(input);
      const inferenceInput = await imagePreprocessor.preprocess(
        blob,
        input.width,
        input.height,
      );

      checkCancelled();
      emit(createProgressUpdate('inferring', 65, 'Removing background…'));

      const inferenceOutput = await rmbgEngine.predict(
        inferenceInput.tensor,
        inferenceInput.shape,
      );

      checkCancelled();
      emit(createProgressUpdate('postprocessing', 85, 'Generating transparent PNG…'));

      const sourceBitmap = await createImageBitmap(blob);
      let resultBlob: Blob;
      try {
        resultBlob = await maskComposer.compose(
          sourceBitmap,
          inferenceOutput.mask,
          inferenceOutput.width,
          inferenceOutput.height,
          { featherRadius: this.settings.featherRadius },
        );
      } finally {
        sourceBitmap.close();
      }

      const elapsedMs = Date.now() - startTime;
      const filename = generateFilename(input.sourceUrl);

      if (this.settings.autoDownload) {
        emit(createProgressUpdate('downloading-result', 95, 'Downloading result…'));
        this.downloadHandler(resultBlob, filename);
      }

      emit(
        createProgressUpdate('completed', 100, `Done in ${formatDuration(elapsedMs)}`),
      );

      return { blob: resultBlob, elapsedMs, filename };
    } catch (error) {
      const message = getErrorMessage(error);
      emit(createProgressUpdate('error', 0, message));
      throw error;
    }
  }
}

export const removeBgPipeline = new RemoveBgPipeline();
