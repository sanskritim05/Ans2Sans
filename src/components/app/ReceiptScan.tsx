import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";
import type { ExpenseCategory } from "@/lib/types";
import { pillButton } from "./ui";

export function ReceiptScan({
  onRead,
  onBusy,
}: {
  onRead: (data: { amount: string; category: ExpenseCategory }) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function scan(file: File) {
    request.current?.abort();
    const job = new AbortController();
    request.current = job;
    onBusy(true);
    setStatus("Reading receipt… The first scan may take a moment.");
    setPreview(URL.createObjectURL(file));
    const timeout = setTimeout(() => {
      job.abort();
      onBusy(false);
      setStatus("Scanning timed out. Enter the amount or try another photo.");
    }, 45000);
    job.signal.addEventListener("abort", () => clearTimeout(timeout));
    try {
      const { scanReceipt } = await import("@/lib/scan-receipt");
      const result = await scanReceipt(file, job.signal);
      if (job.signal.aborted) return;
      onRead(result);
      setStatus(
        result.amount
          ? "Check the total, tip, currency and category before saving."
          : "No clear total found. Enter the amount and check the category.",
      );
    } catch {
      if (!job.signal.aborted)
        setStatus(
          "Couldn’t read this photo. Try a clear JPG or PNG under 20 MB, or enter the amount.",
        );
    } finally {
      clearTimeout(timeout);
      if (!job.signal.aborted) onBusy(false);
    }
  }
  return (
    <div className="space-y-2 rounded-2xl bg-secondary p-3">
      <p className="text-sm font-bold">
        Receipt photo <span className="font-normal">(optional)</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {([true, false] as const).map((camera) => (
          <label
            key={String(camera)}
            className={pillButton({
              variant: "outline",
              size: "sm",
              className: "cursor-pointer focus-within:ring-2",
            })}
          >
            {camera ? <Camera className="size-4" /> : <ImagePlus className="size-4" />}
            {camera ? "Take photo" : "Upload receipt"}
            <input
              type="file"
              accept="image/*"
              capture={camera ? "environment" : undefined}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void scan(file);
              }}
            />
          </label>
        ))}
      </div>
      {preview && (
        <div className="flex items-center gap-3">
          <img
            src={preview}
            alt="Receipt preview"
            className="h-32 max-w-[60%] rounded-lg object-contain"
          />
          <button
            className="text-xs underline"
            onClick={() => {
              request.current?.abort();
              setPreview("");
              setStatus("");
              onBusy(false);
            }}
          >
            Remove photo
          </button>
        </div>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {status || "Scanned on this device. Photos aren’t saved or shared."}
      </p>
    </div>
  );
}
