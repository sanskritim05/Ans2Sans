import { useEffect } from "react";

export type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
let availablePrompt: InstallEvent | null = null;

// Called by the root so we capture Chromium's one-time prompt even before
// the traveler opens Settings.
export function useInstallPromptCapture() {
  useEffect(() => {
    const receive = (event: Event) => {
      event.preventDefault();
      availablePrompt = event as InstallEvent;
      window.dispatchEvent(new Event("ans2sans:install-available"));
    };
    const complete = () => {
      availablePrompt = null;
    };
    window.addEventListener("beforeinstallprompt", receive);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("beforeinstallprompt", receive);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);
}
export const readInstallPrompt = () => availablePrompt;
export const clearInstallPrompt = () => {
  availablePrompt = null;
};
