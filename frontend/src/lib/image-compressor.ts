const MAX_TARGET_BYTES = 4.8 * 1024 * 1024;
const FALLBACK_JPEG_QUALITY = 0.65;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo leer la imagen seleccionada. Probá con otra foto JPG o PNG."));
    };
    img.src = objectUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const byteString = atob(parts[1] ?? "");
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i += 1) {
    bytes[i] = byteString.charCodeAt(i);
  }
  return new Blob([bytes], { type: "image/jpeg" });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const fallbackEncode = () => {
      try {
        resolve(dataUrlToBlob(canvas.toDataURL("image/jpeg", quality)));
      } catch {
        reject(new Error("No se pudo comprimir la imagen a JPEG."));
      }
    };
    if (typeof canvas.toBlob !== "function") {
      fallbackEncode();
      return;
    }
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) resolve(blob);
        else fallbackEncode();
      },
      "image/jpeg",
      quality
    );
  });
}

function drawResizedCanvas(img: HTMLImageElement, maxWidth: number): HTMLCanvasElement {
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error("La imagen seleccionada no tiene dimensiones válidas.");
  }
  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no soporta compresión Canvas.");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

export async function compressImageToJpeg(
  file: File,
  maxWidth = 1600,
  quality = 0.8
): Promise<File> {
  if (file.size === 0) {
    throw new Error("El archivo seleccionado está vacío.");
  }
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("Seleccioná un archivo de imagen válido (JPG, PNG o WebP).");
  }
  const img = await loadImageFromFile(file);
  const canvas = drawResizedCanvas(img, maxWidth);
  try {
    let blob = await canvasToJpegBlob(canvas, quality);
    if (blob.size > MAX_TARGET_BYTES && quality > FALLBACK_JPEG_QUALITY) {
      blob = await canvasToJpegBlob(canvas, FALLBACK_JPEG_QUALITY);
    }
    const baseName = file.name.replace(/\.[^/.]+$/, "") || "obra-foto";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
