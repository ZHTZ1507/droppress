export async function extractTextFromImageFile(
  fileOrBlob: Blob,
  onProgress?: (progress: number, status: string) => void
): Promise<string> {
  onProgress?.(0.05, 'Loading local OCR engine...');
  const { createWorker } = await import('tesseract.js');

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await createWorker('eng', 1, {
      logger: (msg: { status?: string; progress?: number }) => {
        if (typeof msg.progress === 'number') {
          onProgress?.(Math.max(0.08, Math.min(0.96, msg.progress)), msg.status || 'Recognizing text...');
        }
      },
    });
    const result = await worker.recognize(fileOrBlob);
    onProgress?.(1, 'Done');
    return (result?.data?.text || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      /fetch|network|load|traineddata|failed/i.test(rawMsg)
    ) {
      throw new Error(
        'Offline OCR language pack is not cached yet. Connect once to cache English OCR data, then it works offline.'
      );
    }
    throw err instanceof Error ? err : new Error('Failed to extract text from image.');
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore termination cleanup errors
      }
    }
  }
}
