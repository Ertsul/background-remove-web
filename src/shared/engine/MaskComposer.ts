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
      let processedMask = mask;
      
      if (antialias && featherRadius > 0) {
        processedMask = this.applyGaussianFeather(mask, maskWidth, maskHeight, featherRadius);
      }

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
        const maskValue = this.bilinearInterpolate(mask, maskWidth, maskHeight, (x / width) * (maskWidth - 1), (y / height) * (maskHeight - 1));
        const alpha = Math.round(Math.min(1, Math.max(0, maskValue)) * 255);
        data[(y * width + x) * 4 + 3] = alpha;
      }
    }
  }

  private bilinearInterpolate(
    mask: Float32Array,
    maskWidth: number,
    maskHeight: number,
    x: number,
    y: number,
  ): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, maskWidth - 1);
    const y1 = Math.min(y0 + 1, maskHeight - 1);
    const fx = x - x0;
    const fy = y - y0;

    const v00 = mask[y0 * maskWidth + x0];
    const v10 = mask[y0 * maskWidth + x1];
    const v01 = mask[y1 * maskWidth + x0];
    const v11 = mask[y1 * maskWidth + x1];

    const v0 = v00 * (1 - fx) + v10 * fx;
    const v1 = v01 * (1 - fx) + v11 * fx;
    return v0 * (1 - fy) + v1 * fy;
  }

  private createGaussianKernel(radius: number): Float32Array {
    const size = radius * 2 + 1;
    const kernel = new Float32Array(size);
    const sigma = radius / 2;
    let sum = 0;

    for (let i = 0; i < size; i++) {
      const x = i - radius;
      const value = Math.exp(-(x * x) / (2 * sigma * sigma));
      kernel[i] = value;
      sum += value;
    }

    for (let i = 0; i < size; i++) {
      kernel[i] /= sum;
    }

    return kernel;
  }

  private applyGaussianFeather(
    mask: Float32Array,
    width: number,
    height: number,
    radius: number,
  ): Float32Array {
    if (radius <= 0) return mask;

    const kernel = this.createGaussianKernel(radius);
    const temp = new Float32Array(mask.length);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = Math.min(Math.max(x + k, 0), width - 1);
          value += mask[y * width + sx] * kernel[k + radius];
        }
        temp[y * width + x] = value;
      }
    }

    const result = new Float32Array(mask.length);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = Math.min(Math.max(y + k, 0), height - 1);
          value += temp[sy * width + x] * kernel[k + radius];
        }
        result[y * width + x] = value;
      }
    }

    return result;
  }
}

export const maskComposer = new MaskComposer();
