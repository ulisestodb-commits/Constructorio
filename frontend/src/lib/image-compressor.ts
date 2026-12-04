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
      reject(new Error("No se pudo leer la imagen seleccionada."));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No se pudo comprimir la imagen a WebP."));
      },
      "image/webp",
      quality
    );
  });
}

export async function compressImageToWebp(
  file: File,
  maxWidth = 1600,
  quality = 0.8
): Promise<File> {
  const img = await loadImageFromFile(file);
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no soporta compresión Canvas.");

  ctx.drawImage(img, 0, 0, width, height);
  const blob = await canvasToWebpBlob(canvas, quality);
  const baseName = file.name.replace(/\.[^/.]+$/, "") || "obra-foto";
  return new File([blob], `${baseName}.webp`, { type: "image/webp" });
}
