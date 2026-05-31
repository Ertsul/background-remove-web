import { INFERENCE_CONFIG } from '../constants';
import { AppError } from '../errors';
import { logger } from '../logger';
import type { InferenceInput } from '../types';

const SUPPORTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

interface ChromeSerializedBlob {
  type: string;
  size: number;
  data: ArrayBuffer;
}

function isChromeSerializedBlob(obj: unknown): obj is ChromeSerializedBlob {
  if (obj === null || typeof obj !== 'object') return false;
  const o = obj as Record<string, unknown>;
  return (
    typeof o.type === 'string' &&
    typeof o.size === 'number' &&
    o.data instanceof ArrayBuffer
  );
}

export class ImagePreprocessor {
  private readonly inputSize = INFERENCE_CONFIG.inputSize;
  private readonly mean = INFERENCE_CONFIG.mean;
  private readonly std = INFERENCE_CONFIG.std;

  async preprocess(
    source: Blob | ArrayBuffer | ImageBitmap,
    _width: number,
    _height: number,
  ): Promise<InferenceInput> {
    const bitmap = await this.toImageBitmap(source);
    try {
      return this.bitmapToTensor(bitmap);
    } finally {
      bitmap.close();
    }
  }

  private async toImageBitmap(
    source: Blob | ArrayBuffer | ImageBitmap,
  ): Promise<ImageBitmap> {
    if (source instanceof ImageBitmap) {
      return source;
    }

    if (source instanceof Blob) {
      return this.blobToImageBitmap(source);
    }

    if (isChromeSerializedBlob(source)) {
      logger.debug('Detected Chrome serialized Blob, converting to Blob', 'Preprocessor');
      const blob = new Blob([source.data], { type: source.type });
      return this.blobToImageBitmap(blob);
    }

    if (
      source !== null &&
      typeof source === 'object' &&
      'type' in source &&
      'size' in source
    ) {
      const obj = source as Record<string, unknown>;
      if (obj.size && obj.type) {
        const blob = new Blob([], { type: String(obj.type) });
        return this.blobToImageBitmap(blob);
      }
    }

    if (source instanceof ArrayBuffer) {
      const blob = new Blob([source], { type: this.detectMime(source) });
      return this.blobToImageBitmap(blob);
    }

    if (ArrayBuffer.isView(source)) {
      const typedArray = source as Uint8Array;
      const arrayBuffer = typedArray.buffer.slice(
        typedArray.byteOffset,
        typedArray.byteOffset + typedArray.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([arrayBuffer], { type: this.detectMime(arrayBuffer) });
      return this.blobToImageBitmap(blob);
    }

    logger.error('Invalid image source type', 'Preprocessor', {
      type: typeof source,
    });
    throw new AppError('Invalid image source type', 'PREPROCESS_ERROR');
  }

  private async blobToImageBitmap(blob: Blob): Promise<ImageBitmap> {
    if (!SUPPORTED_MIME.has(blob.type) && blob.type !== '') {
      logger.warn(`Unsupported mime type: ${blob.type}, attempting decode`, 'Preprocessor');
    }

    try {
      return await createImageBitmap(blob);
    } catch {
      return this.decodeViaOffscreenCanvas(blob);
    }
  }

  private async decodeViaOffscreenCanvas(blob: Blob): Promise<ImageBitmap> {
    try {
      return await createImageBitmap(blob, {
        imageOrientation: 'none',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
    } catch {
      return await this.decodeViaHtmlImage(blob);
    }
  }

  private async decodeViaHtmlImage(blob: Blob): Promise<ImageBitmap> {
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    return bitmap;
  }

  private bitmapToTensor(bitmap: ImageBitmap): InferenceInput {
    const canvas = new OffscreenCanvas(this.inputSize, this.inputSize);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new AppError('Canvas context unavailable', 'PREPROCESS_ERROR');

    ctx.drawImage(bitmap, 0, 0, this.inputSize, this.inputSize);
    const imageData = ctx.getImageData(0, 0, this.inputSize, this.inputSize);
    const { data } = imageData;
    const pixelCount = this.inputSize * this.inputSize;
    const tensor = new Float32Array(3 * pixelCount);

    for (let i = 0; i < pixelCount; i++) {
      const offset = i * 4;
      const r = data[offset] / 255;
      const g = data[offset + 1] / 255;
      const b = data[offset + 2] / 255;

      tensor[i] = (r - this.mean[0]) / this.std[0];
      tensor[pixelCount + i] = (g - this.mean[1]) / this.std[1];
      tensor[2 * pixelCount + i] = (b - this.mean[2]) / this.std[2];
    }

    return {
      tensor,
      shape: INFERENCE_CONFIG.inputShape,
      originalWidth: bitmap.width,
      originalHeight: bitmap.height,
    };
  }

  private detectMime(buffer: ArrayBuffer): string {
    if (!buffer || typeof buffer !== 'object' || !('slice' in buffer)) {
      return 'image/png';
    }
    const view = new Uint8Array(buffer.slice(0, 12));
    if (view[0] === 0xff && view[1] === 0xd8) return 'image/jpeg';
    if (view[0] === 0x89 && view[1] === 0x50) return 'image/png';
    if (
      view[0] === 0x52 &&
      view[1] === 0x49 &&
      view[2] === 0x46 &&
      view[3] === 0x46
    ) {
      return 'image/webp';
    }
    return 'image/png';
  }
}

export const imagePreprocessor = new ImagePreprocessor();
