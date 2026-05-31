<script setup lang="ts">
import { ref, computed } from 'vue';
import { removeBgPipeline } from './shared/services/RemoveBgPipeline';
import { downloadBlob } from './shared/utils';
import type { PipelineResult } from './shared/services/RemoveBgPipeline';
import type { ProgressInfo } from './shared/types';

const state = ref<'idle' | 'uploading' | 'processing' | 'completed' | 'error'>('idle');
const progress = ref<ProgressInfo | null>(null);
const originalImage = ref<string | null>(null);
const originalFile = ref<File | null>(null);
const processedImage = ref<string | null>(null);
const resultBlob = ref<Blob | null>(null);
const errorMessage = ref<string>('');
const resultFilename = ref<string>('');

const isProcessing = computed(() => state.value === 'processing');

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  if (!target.files || target.files.length === 0) return;
  
  const file = target.files[0];
  if (!file.type.startsWith('image/')) {
    errorMessage.value = 'Please select a valid image file';
    state.value = 'error';
    return;
  }

  originalFile.value = file;
  originalImage.value = URL.createObjectURL(file);
  processedImage.value = null;
  resultBlob.value = null;
  state.value = 'idle';
}

function clearAll() {
  if (originalImage.value) {
    URL.revokeObjectURL(originalImage.value);
  }
  if (processedImage.value) {
    URL.revokeObjectURL(processedImage.value);
  }
  originalImage.value = null;
  originalFile.value = null;
  processedImage.value = null;
  resultBlob.value = null;
  state.value = 'idle';
  progress.value = null;
  errorMessage.value = '';
}

async function processImage() {
  if (!originalFile.value || !originalImage.value) return;

  state.value = 'processing';

  try {
    const img = new Image();
    img.src = originalImage.value;
    await new Promise((resolve) => (img.onload = resolve));

    const taskId = removeBgPipeline.process(
      {
        blob: originalFile.value,
        width: img.naturalWidth,
        height: img.naturalHeight,
        mimeType: originalFile.value.type,
        sourceUrl: originalFile.value.name,
      },
      (p) => {
        progress.value = p;
      }
    );

    const queue = removeBgPipeline.getQueue();
    const result = await new Promise<PipelineResult>((resolve, reject) => {
      const unsubscribeComplete = queue.onComplete((id, res) => {
        if (id === taskId) {
          unsubscribeComplete();
          unsubscribeError();
          resolve(res);
        }
      });

      const unsubscribeError = queue.onError((id, err) => {
        if (id === taskId) {
          unsubscribeComplete();
          unsubscribeError();
          reject(err);
        }
      });
    });

    resultBlob.value = result.blob;
    resultFilename.value = result.filename;
    processedImage.value = URL.createObjectURL(result.blob);
    state.value = 'completed';
  } catch (error) {
    state.value = 'error';
    errorMessage.value = error instanceof Error ? error.message : 'An error occurred';
  }
}

function downloadResult() {
  if (resultBlob.value) {
    downloadBlob(resultBlob.value, resultFilename.value);
  }
}
</script>

<template>
  <div class="app-container">
    <header class="header">
      <h1>Background Remove</h1>
      <p>Remove backgrounds from your images with ease</p>
    </header>

    <main class="main-content">
      <div v-if="state === 'error'" class="error-message">
        <p>{{ errorMessage }}</p>
        <button @click="clearAll" class="btn">Try Again</button>
      </div>

      <div v-else-if="state === 'idle' && !originalImage" class="upload-area">
        <label for="file-input" class="upload-label">
          <div class="upload-icon">📷</div>
          <h3>Drop your image here</h3>
          <p>or click to select</p>
          <input
            id="file-input"
            type="file"
            accept="image/*"
            @change="handleFileChange"
            class="file-input"
          />
        </label>
      </div>

      <div v-else class="preview-section">
        <div class="preview-container">
          <div class="preview-item">
            <h4>Original</h4>
            <div class="image-wrapper">
              <img v-if="originalImage" :src="originalImage" alt="Original" />
            </div>
          </div>

          <div class="preview-item">
            <h4>Result</h4>
            <div class="image-wrapper">
              <img v-if="processedImage" :src="processedImage" alt="Result" />
              <div v-else-if="isProcessing" class="processing-indicator">
                <div class="progress-bar-container">
                  <div
                    class="progress-bar"
                    :style="{ width: `${progress?.progress || 0}%` }"
                  ></div>
                </div>
                <p>{{ progress?.message || 'Processing...' }}</p>
              </div>
              <div v-else class="placeholder">
                <span>Result will appear here</span>
              </div>
            </div>
          </div>
        </div>

        <div class="actions">
          <button v-if="state === 'idle'" @click="processImage" class="btn btn-primary" :disabled="isProcessing">
            Remove Background
          </button>

          <button v-if="state === 'completed'" @click="downloadResult" class="btn btn-success">
            Download Image
          </button>

          <button @click="clearAll" class="btn">
            Upload New Image
          </button>
        </div>
      </div>
    </main>

    <footer class="footer">
      <p>Built with AI-powered background removal</p>
    </footer>
  </div>
</template>

<style scoped>
.app-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 2rem;
}

.header {
  text-align: center;
  margin-bottom: 2rem;
  color: white;
}

.header h1 {
  font-size: 2.5rem;
  margin-bottom: 0.5rem;
  font-weight: 700;
}

.header p {
  font-size: 1.1rem;
  opacity: 0.9;
}

.main-content {
  flex: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
}

.error-message {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 1rem;
  padding: 2rem;
  text-align: center;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.error-message p {
  color: #dc2626;
  margin-bottom: 1rem;
  font-size: 1.1rem;
}

.upload-area {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 1rem;
  padding: 4rem 2rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.upload-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  gap: 1rem;
}

.upload-icon {
  font-size: 4rem;
}

.upload-label h3 {
  font-size: 1.5rem;
  color: #333;
}

.upload-label p {
  color: #666;
}

.file-input {
  display: none;
}

.preview-section {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 1rem;
  padding: 2rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.preview-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-bottom: 2rem;
}

.preview-item {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.preview-item h4 {
  font-size: 1.1rem;
  color: #333;
  text-align: center;
}

.image-wrapper {
  aspect-ratio: 1;
  background: 
    linear-gradient(45deg, #f0f0f0 25%, transparent 25%),
    linear-gradient(-45deg, #f0f0f0 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #f0f0f0 75%),
    linear-gradient(-45deg, transparent 75%, #f0f0f0 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid #e0e0e0;
}

.image-wrapper img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.processing-indicator {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 2rem;
  width: 100%;
}

.progress-bar-container {
  width: 100%;
  height: 8px;
  background: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #667eea, #764ba2);
  transition: width 0.3s ease;
}

.placeholder {
  color: #999;
  font-size: 0.9rem;
}

.actions {
  display: flex;
  justify-content: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.btn {
  padding: 0.75rem 2rem;
  border: none;
  border-radius: 0.5rem;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  background: #f0f0f0;
  color: #333;
}

.btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 5px 20px rgba(0, 0, 0, 0.15);
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: linear-gradient(135deg, #5a6fd6, #6a4190);
}

.btn-success {
  background: linear-gradient(135deg, #10b981, #059669);
  color: white;
}

.btn-success:hover:not(:disabled) {
  background: linear-gradient(135deg, #0da271, #047857);
}

.footer {
  text-align: center;
  margin-top: 2rem;
  color: white;
  opacity: 0.8;
  font-size: 0.9rem;
}
</style>
