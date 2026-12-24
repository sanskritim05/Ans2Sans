import { useEffect, useState } from "react";
import { Smartphone, Download, Share } from "lucide-react";
import { Card, pillButton } from "./ui";

import { readInstallPrompt, clearInstallPrompt, type InstallEvent } from "@/lib/install-prompt";

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(readInstallPrompt);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setInstalled(standalone);
    setIos(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
    const receive = () => setPrompt(readInstallPrompt());
    receive();
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("ans2sans:install-available", receive);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("ans2sans:install-available", receive);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);
  return (
    <Card className="mt-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sea-soft text-sea">
          <Smartphone className="size-5" />
        </span>
        <div>
          <h2 className="font-sans font-bold">Keep Ans2Sans on your device</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {installed
              ? "You're using the installed app."
              : "Install the web app for quick access from your home screen."}
          </p>
        </div>
      </div>
      {!installed &&
        (prompt ? (
          <button
            className={pillButton({ className: "mt-4" })}
            onClick={async () => {
              try {
                await prompt.prompt();
                const choice = await prompt.userChoice;
                if (choice.outcome === "accepted") setInstalled(true);
              } catch {
                // If browser declines, fall back to manual instructions.
              } finally {
                clearInstallPrompt();
                setPrompt(null);
              }
            }}
          >
            <Download className="size-4" /> Install app
          </button>
        ) : (
          <p className="mt-3 rounded-xl bg-secondary p-3 text-sm">
            {ios ? (
              <>
                In Safari, tap <Share className="inline size-4" /> Share, then{" "}
                <strong>Add to Home Screen</strong>.
              </>
            ) : (
              <>
                Open your browser menu and look for <strong>Install app</strong> or{" "}
                <strong>Add to Home Screen</strong>. Availability depends on your browser.
              </>
            )}
          </p>
        ))}
    </Card>
  );
}
