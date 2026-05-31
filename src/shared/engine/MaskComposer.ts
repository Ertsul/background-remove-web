import { MASK_CONFIG } from '../constants';
import { AppError } from '../errors';

export interface ComposeOptions {
  featherRadius?: number;
  antialias?: boolean;
}

export class MaskComposer {
  async compose(
    source: Blob | ImageBitmap,
    mask: Float32Array,
    maskWidth: number,
    maskHeight: number,
    options: ComposeOptions = {},
  ): Promise<Blob> {
    const featherRadius = options.featherRadius ?? MASK_CONFIG.featherRadius;
    const antialias = options.antialias ?? MASK_CONFIG.antialias;

    const bitmap = await this.toBitmap(source);
    try {
      const processedMask = antialias
        ? this.applyFeather(mask, maskWidth, maskHeight, featherRadius)
        : mask;

      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new AppError('Canvas context unavailable', 'COMPOSE_ERROR');

      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      this.applyMask(imageData, processedMask, maskWidth, maskHeight);
      ctx.putImageData(imageData, 0, 0);

      return canvas.convertToBlob({ type: 'image/png' });
    } finally {
      bitmap.close();
    }
  }

  private async toBitmap(source: Blob | ImageBitmap): Promise<ImageBitmap> {
    if (source instanceof ImageBitmap) return source;
    return createImageBitmap(source);
  }

  private applyMask(
    imageData: ImageData,
    mask: Float32Array,
    maskWidth: number,
    maskHeight: number,
  ): void {
    const { width, height, data } = imageData;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const mx = Math.min(Math.floor((x / width) * maskWidth), maskWidth - 1);
        const my = Math.min(Math.floor((y / height) * maskHeight), maskHeight - 1);
        const maskValue = mask[my * maskWidth + mx];
        const alpha = Math.round(Math.min(1, Math.max(0, maskValue)) * 255);
        data[(y * width + x) * 4 + 3] = alpha;
      }
    }
  }

  private applyFeather(
    mask: Float32Array,
    width: number,
    height: number,
    radius: number,
  ): Float32Array {
    if (radius <= 0) return mask;

    const output = new Float32Array(mask.length);
    const kernelSize = radius * 2 + 1;
    const kernel = new Float32Array(kernelSize);
    let sum = 0;
    for (let i = 0; i < kernelSize; i++) {
      kernel[i] = 1;
      sum += 1;
    }
    for (let i = 0; i < kernelSize; i++) kernel[i] /= sum;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = Math.min(Math.max(x + k, 0), width - 1);
          value += mask[y * width + sx] * kernel[k + radius];
        }
        output[y * width + x] = value;
      }
    }

    const result = new Float32Array(mask.length);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = Math.min(Math.max(y + k, 0), height - 1);
          value += output[sy * width + x] * kernel[k + radius];
        }
        result[y * width + x] = value;
      }
    }

    return result;
  }
}

export const maskComposer = new MaskComposer();
