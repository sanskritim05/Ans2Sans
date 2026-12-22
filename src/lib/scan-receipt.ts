import { createWorker, OEM } from "tesseract.js";
import { readReceipt } from "./receipt";

export async function scanReceipt(file: File, signal: AbortSignal) {
  if (file.size > 20 * 1024 * 1024) throw Error("Image too large");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  signal.throwIfAborted();
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/tesseract-core-lstm.wasm.js",
    langPath: "/ocr",
    workerBlobURL: false,
    errorHandler: () => {},
  });
  const stop = () => void worker.terminate();
  signal.addEventListener("abort", stop);
  try {
    signal.throwIfAborted();
    const { data } = await worker.recognize(canvas);
    return readReceipt(data.text);
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
