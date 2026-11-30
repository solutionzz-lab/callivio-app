"use client";

import { Plug } from "lucide-react";
import { forwardRef, useImperativeHandle, type HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export interface PlugIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

interface PlugIconProps extends HTMLAttributes<HTMLDivElement> {
  size?: number;
}

/** Same handle contract as the other navigation icons, without an animation. */
const PlugIcon = forwardRef<PlugIconHandle, PlugIconProps>(({ className, size = 28, ...props }, ref) => {
  useImperativeHandle(ref, () => ({ startAnimation: () => undefined, stopAnimation: () => undefined }), []);
  return <div className={cn(className)} {...props}><Plug aria-hidden="true" size={size} /></div>;
});
PlugIcon.displayName = "PlugIcon";

export { PlugIcon };
