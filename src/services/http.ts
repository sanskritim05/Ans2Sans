/** Abort a request after `ms`, or earlier if the caller's signal aborts. */
export function timeoutSignal(ms: number, signal?: AbortSignal): AbortSignal {
  if (signal?.aborted) return signal;
  if (typeof AbortSignal.timeout === "function" && typeof AbortSignal.any === "function") {
    const timeout = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }
  // Older mobile browsers may support geolocation but lack AbortSignal.any.
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, ms);
  signal?.addEventListener("abort", cancel, { once: true });
  controller.signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    },
    { once: true },
  );
  return controller.signal;
}
