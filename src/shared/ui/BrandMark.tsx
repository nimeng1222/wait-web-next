import { cn } from "@/shared/utils/cn";

type BrandMarkProps = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

const sizeMap = {
  sm: "h-7 w-7 rounded-lg",
  md: "h-8 w-8 rounded-[10px]",
  lg: "h-10 w-10 rounded-xl",
} as const;

export function BrandMark({ size = "md", className }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-primary text-primary-foreground shadow-sm ring-1 ring-inset ring-white/15",
        sizeMap[size],
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="h-[68%] w-[68%]" fill="none">
        <path
          d="M4.5 16.5h4.6l2.8-6.8 4.2 12.2 3-5.4h8.4"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
