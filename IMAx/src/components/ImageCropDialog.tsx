import { useState, useRef, useCallback, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui";
import { Button } from "@/components";
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface ImageCropDialogProps {
  open: boolean;
  onClose: () => void;
  onCrop: (croppedBase64: string) => void;
  imageFile: File | null;
}

/**
 * Canvas-based circular image cropper dialog.
 * User can drag to pan and use slider/buttons to zoom.
 * Produces a square PNG cropped to the visible circle area.
 */
export const ImageCropDialog = ({
  open,
  onClose,
  onCrop,
  imageFile,
}: ImageCropDialogProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const CANVAS_SIZE = 280;
  const CROP_RADIUS = CANVAS_SIZE / 2 - 10;

  // Load image when file changes
  useEffect(() => {
    if (!imageFile) return;
    const img = new Image();
    const url = URL.createObjectURL(imageFile);
    img.onload = () => {
      setImage(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      URL.revokeObjectURL(url);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  // Draw the canvas with circle mask
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;

    ctx.clearRect(0, 0, w, h);

    // Calculate scaled image dimensions
    const scale = Math.max(w / image.width, h / image.height) * zoom;
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    const drawX = cx - drawW / 2 + offset.x;
    const drawY = cy - drawH / 2 + offset.y;

    // Draw image
    ctx.save();
    ctx.drawImage(image, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Draw dark overlay outside the circle
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx, cy, CROP_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw circle border
    ctx.beginPath();
    ctx.arc(cx, cy, CROP_RADIUS, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [image, zoom, offset, CROP_RADIUS]);

  useEffect(() => {
    draw();
  }, [draw]);

  // Mouse/touch handlers for panning
  const handlePointerDown = (e: React.PointerEvent) => {
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setOffset({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  // Crop and export
  const handleCrop = () => {
    if (!image) return;

    const outputSize = 256; // Output avatar size
    const offscreen = document.createElement("canvas");
    offscreen.width = outputSize;
    offscreen.height = outputSize;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    // Calculate the visible portion within the crop circle
    const scale = Math.max(CANVAS_SIZE / image.width, CANVAS_SIZE / image.height) * zoom;
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    const cx = CANVAS_SIZE / 2;
    const cy = CANVAS_SIZE / 2;
    const drawX = cx - drawW / 2 + offset.x;
    const drawY = cy - drawH / 2 + offset.y;

    // Map crop circle to source image coordinates
    const cropX = cx - CROP_RADIUS;
    const cropY = cy - CROP_RADIUS;
    const cropSize = CROP_RADIUS * 2;

    // Draw only the circular crop area
    ctx.beginPath();
    ctx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
    ctx.clip();

    // Map crop circle area to output canvas
    ctx.drawImage(
      image,
      (cropX - drawX) / scale,
      (cropY - drawY) / scale,
      cropSize / scale,
      cropSize / scale,
      0,
      0,
      outputSize,
      outputSize,
    );

    const base64 = offscreen.toDataURL("image/png", 0.9);
    onCrop(base64);
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Crop Profile Photo</DialogTitle>
          <DialogDescription>
            Drag to reposition and use the slider to zoom
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          {/* Canvas */}
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="rounded-lg cursor-grab active:cursor-grabbing bg-muted"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{ touchAction: "none" }}
          />

          {/* Zoom controls */}
          <div className="flex items-center gap-3 w-full max-w-[280px]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}
              className="cursor-pointer"
            >
              <ZoomOut className="size-4" />
            </Button>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="flex-1 accent-primary"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.min(3, z + 0.1))}
              className="cursor-pointer"
            >
              <ZoomIn className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              title="Reset"
              className="cursor-pointer"
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="cursor-pointer">
            Cancel
          </Button>
          <Button onClick={handleCrop} disabled={!image} className="cursor-pointer">
            Save Photo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
