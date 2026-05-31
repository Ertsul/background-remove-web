import { TASK_QUEUE_CONFIG } from '../constants';
import { TaskCancelledError, normalizeError } from '../errors';
import { logger } from '../logger';
import type { ProgressInfo, TaskStatus } from '../types';

export interface QueuedTask<T> {
  id: string;
  execute: (signal: AbortSignal, onProgress: (info: ProgressInfo) => void) => Promise<T>;
}

type ProgressListener = (taskId: string, info: ProgressInfo) => void;
type CompleteListener<T> = (taskId: string, result: T) => void;
type ErrorListener = (taskId: string, error: Error) => void;

export class TaskQueue<T> {
  private queue: QueuedTask<T>[] = [];
  private running = 0;
  private activeTasks = new Map<string, AbortController>();
  private progressListeners = new Set<ProgressListener>();
  private completeListeners = new Set<CompleteListener<T>>();
  private errorListeners = new Set<ErrorListener>();

  enqueue(task: QueuedTask<T>): string {
    this.queue.push(task);
    logger.debug(`Task enqueued: ${task.id}`, 'TaskQueue');
    void this.processNext();
    return task.id;
  }

  cancel(taskId: string): boolean {
    const controller = this.activeTasks.get(taskId);
    if (controller) {
      controller.abort();
      return true;
    }
    const index = this.queue.findIndex((t) => t.id === taskId);
    if (index >= 0) {
      this.queue.splice(index, 1);
      this.notifyProgress(taskId, {
        status: 'cancelled',
        progress: 0,
        message: 'Task cancelled',
      });
      return true;
    }
    return false;
  }

  cancelAll(): void {
    for (const taskId of this.activeTasks.keys()) {
      this.cancel(taskId);
    }
    this.queue = [];
  }

  onProgress(listener: ProgressListener): () => void {
    this.progressListeners.add(listener);
    return () => this.progressListeners.delete(listener);
  }

  onComplete(listener: CompleteListener<T>): () => void {
    this.completeListeners.add(listener);
    return () => this.completeListeners.delete(listener);
  }

  onError(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  get activeCount(): number {
    return this.activeTasks.size;
  }

  private async processNext(): Promise<void> {
    if (this.running >= TASK_QUEUE_CONFIG.maxConcurrent || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift();
    if (!task) return;

    this.running += 1;
    const controller = new AbortController();
    this.activeTasks.set(task.id, controller);
    const startTime = Date.now();

    const onProgress = (info: ProgressInfo): void => {
      this.notifyProgress(task.id, {
        ...info,
        elapsedMs: Date.now() - startTime,
      });
    };

    try {
      const result = await task.execute(controller.signal, onProgress);
      if (controller.signal.aborted) {
        throw new TaskCancelledError();
      }
      this.notifyComplete(task.id, result);
    } catch (error) {
      const normalized = normalizeError(error);
      if (normalized instanceof TaskCancelledError) {
        this.notifyProgress(task.id, {
          status: 'cancelled',
          progress: 0,
          message: 'Task cancelled',
          elapsedMs: Date.now() - startTime,
        });
      } else {
        this.notifyError(task.id, normalized);
      }
    } finally {
      this.activeTasks.delete(task.id);
      this.running -= 1;
      void this.processNext();
    }
  }

  private notifyProgress(taskId: string, info: ProgressInfo): void {
    for (const listener of this.progressListeners) {
      listener(taskId, info);
    }
  }

  private notifyComplete(taskId: string, result: T): void {
    for (const listener of this.completeListeners) {
      listener(taskId, result);
    }
  }

  private notifyError(taskId: string, error: Error): void {
    for (const listener of this.errorListeners) {
      listener(taskId, error);
    }
  }
}

export function createProgressUpdate(
  status: TaskStatus,
  progress: number,
  message: string,
): ProgressInfo {
  return { status, progress, message };
}
