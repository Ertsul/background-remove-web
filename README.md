# Background Remove Web Application

A simple web application for removing backgrounds from images using AI.

## Features

- Drag and drop or click to upload images
- Real-time processing with progress updates
- Preview original and processed images side by side
- Download results as PNG with transparent background
- Model caching for faster subsequent runs

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Copy WASM Assets

Copy the WASM files from the original extension project:

```bash
# From the project root
cp -r ../background-remove-plugin/public/assets/* public/assets/
```

Or manually copy these files from `../background-remove-plugin/public/assets/` to `public/assets/`:
- ort-wasm.wasm
- ort-wasm-simd.wasm
- ort-wasm-simd.jsep.wasm
- ort-wasm-threaded.wasm
- ort-wasm-simd-threaded.wasm
- ort-wasm-simd-threaded.jsep.wasm

### 3. Run Development Server

```bash
npm run dev
```

### 4. Build for Production

```bash
npm run build
```

## Usage

1. Open the application in your browser
2. Upload an image (JPG, PNG, WebP supported)
3. Click "Remove Background"
4. Wait for processing
5. Download your processed image!

## Technologies

- **Vue 3** - UI framework
- **Vite** - Build tool
- **TypeScript** - Type safety
- **ONNX Runtime Web** - AI model inference
- **IndexedDB** - Model caching

## How It Works

The application uses an ONNX model (RMBG-1.4) to perform semantic segmentation and remove the background from images. The model is downloaded and cached locally in IndexedDB for faster processing on subsequent uses.
