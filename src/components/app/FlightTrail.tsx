import { Plane } from "lucide-react";
import { cn } from "@/lib/utils";

export function FlightTrail({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none relative", className)}>
      <svg className="h-full w-full" viewBox="0 0 210 90" fill="none">
        <path
          className="flight-path"
          d="M3 75C35 63 47 9 77 25S83 80 119 62 163 18 187 20"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <Plane
        className="flight-plane absolute right-1 top-[3%] size-8 -rotate-12"
        strokeWidth={1.6}
      />
    </div>
  );
}
