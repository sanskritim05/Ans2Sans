import { cn } from "@/lib/utils";

const widths = {
  sm: "w-28 sm:w-32",
  md: "w-36 sm:w-44",
  lg: "w-48 sm:w-56",
};

export function Logo({
  size = "md",
  className,
}: {
  size?: keyof typeof widths;
  className?: string;
}) {
  return (
    <img
      src="/ans2sans-web.png"
      width={640}
      height={360}
      alt="Ans 2 Sans"
      className={cn("inline-block h-auto max-w-full object-contain", widths[size], className)}
    />
  );
}
