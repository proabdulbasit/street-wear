import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";

import { cn } from "@/lib/utils";
import { useClavier } from "@/hooks/use-clavier";

const Popover = PopoverPrimitive.Root;

const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverAnchor = PopoverPrimitive.Anchor;

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, ...props }, ref) => {
  const zone = React.useRef<HTMLDivElement>(null);
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const [avecChamp, setAvecChamp] = React.useState(false);
  const [limite, setLimite] = React.useState<HTMLElement | null>(null);
  const attacher = React.useCallback((node: HTMLDivElement | null) => {
    zone.current = node; setElement(node);
    setAvecChamp(!!node?.querySelector("input, textarea, [contenteditable='true']"));
    setLimite(node ? document.documentElement : null);
    if (typeof ref === "function") ref(node); else if (ref) ref.current = node;
  }, [ref]);
  useClavier(element !== null && avecChamp, zone);
  return (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={attacher}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-(--radix-popover-content-transform-origin)",
        avecChamp && "max-h-[calc(100svh-2rem)] overflow-y-auto",
        className,
      )}
      {...props}
      data-clavier-fenetre={avecChamp ? "" : undefined}
      {...(avecChamp && limite ? { collisionBoundary: limite } : {})}
      onOpenAutoFocus={(e) => {
        props.onOpenAutoFocus?.(e);
        if (!e.defaultPrevented && zone.current?.querySelector("input, textarea, [contenteditable='true']")) {
          e.preventDefault(); zone.current.focus({ preventScroll: true });
        }
      }}
    />
  </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor };
