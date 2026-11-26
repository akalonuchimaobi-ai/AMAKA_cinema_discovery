import { useState } from "react";
import { Film } from "lucide-react";
import { cn } from "@/lib/utils";

export function MediaImage({ src, alt, className, eager }: { src: string | null | undefined; alt: string; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-secondary to-surface-deep p-3 text-center", className)}>
        <Film className="size-6 text-primary/70" aria-hidden />
        <span className="font-display text-sm text-muted-foreground line-clamp-2">{alt}</span>
      </div>
    );
  return (
    <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : "auto"}
      onError={() => setFailed(true)} className={cn("object-cover", className)} />
  );
}
