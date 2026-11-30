"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { transformUrl } from "@/utils/cloudflare";
import { cn } from "@/utils/common";

export interface TooltipPosition {
  below: boolean;
  left: number;
  top: number;
  bottom: number;
  arrow: number;
}

export interface ComputeTooltipPositionOptions {
  rect: Pick<DOMRect, "top" | "bottom" | "left" | "width">;
  viewportWidth: number;
  viewportHeight: number;
  rem?: number;
  dialogHeight?: number;
}

/**
 * Computes viewport-fixed coordinates for a keyword tooltip card so it stays
 * horizontally clamped within the viewport and flips below the trigger when
 * there is not enough room above.
 */
export function computeTooltipPosition({
  rect,
  viewportWidth,
  viewportHeight,
  rem = 16,
  dialogHeight = 220,
}: ComputeTooltipPositionOptions): TooltipPosition {
  const safeRem = Number.isFinite(rem) && rem > 0 ? rem : 16;
  const gap = 0.5 * safeRem;
  const cardWidth = Math.max(
    0,
    Math.min(18 * safeRem, viewportWidth - 2 * safeRem),
  );
  const center = rect.left + rect.width / 2;
  const maxLeft = Math.max(safeRem, viewportWidth - cardWidth - safeRem);
  const left = Math.max(safeRem, Math.min(center - cardWidth / 2, maxLeft));
  const arrow = Math.max(
    safeRem,
    Math.min(center - left, Math.max(safeRem, cardWidth - safeRem)),
  );

  const requiredSpace = dialogHeight + gap + safeRem;
  const spaceAbove = rect.top;
  const spaceBelow = viewportHeight - rect.bottom;
  const below = spaceAbove < requiredSpace && spaceBelow > spaceAbove;

  return {
    below,
    left,
    top: rect.bottom + gap,
    bottom: viewportHeight - rect.top + gap,
    arrow,
  };
}

/**
 * Checks whether an event target or focused node belongs to either the inline
 * trigger container or the portaled tooltip dialog.
 */
export function isNodeInsideTooltip(
  target: EventTarget | Node | null,
  container: Pick<Node, "contains"> | null,
  dialog: Pick<Node, "contains"> | null,
): boolean {
  if (!target) return false;
  if (typeof Node !== "undefined" && !(target instanceof Node)) {
    return false;
  }
  const node = target as Node;
  return Boolean(container?.contains(node) || dialog?.contains(node));
}

/**
 * Determines whether clicking a tooltip trigger nested inside a wrapping link
 * should open the tooltip instead of navigating immediately.
 * Touch and pen users cannot hover, so their first tap opens the card and a
 * second tap while open follows the link. Mouse users can hover to preview and
 * click directly to navigate.
 */
export function shouldPreventLinkNavigation({
  isInsideLink,
  isOpen,
  pointerType,
  hoverNone = false,
}: {
  isInsideLink: boolean;
  isOpen: boolean;
  pointerType: string | null;
  hoverNone?: boolean;
}): boolean {
  if (!isInsideLink || isOpen) return false;
  if (pointerType === "touch" || pointerType === "pen") return true;
  return pointerType === null && hoverNone;
}

export type TooltipTabAction =
  | "focus-link"
  | "focus-trigger"
  | "exit-forward"
  | "none";

/**
 * Resolves Tab navigation between the inline trigger and the interactive link
 * inside a portaled tooltip dialog, preserving reading order when the dialog is
 * mounted under `document.body`.
 */
export function resolveTooltipTabAction({
  source,
  key,
  shiftKey,
  isOpen,
  hasReadMoreLink,
}: {
  source: "trigger" | "link";
  key: string;
  shiftKey: boolean;
  isOpen: boolean;
  hasReadMoreLink: boolean;
}): TooltipTabAction {
  if (key !== "Tab") return "none";

  if (source === "trigger") {
    return !shiftKey && isOpen && hasReadMoreLink ? "focus-link" : "none";
  }

  return shiftKey ? "focus-trigger" : "exit-forward";
}

export interface KeywordTooltipProps {
  /** The keyword or phrase displayed in text (if children not provided) */
  keyword?: string;
  /** Title shown inside the tooltip card */
  title: string;
  /** Description or definition of the keyword */
  description: string;
  /** Optional image URL */
  imageUrl?: string;
  /** Optional image alt text */
  imageAlt?: string;
  /** Optional link to read more about the keyword */
  href?: string;
  /** Custom trigger styling */
  className?: string;
  /** Custom trigger content */
  children?: ReactNode;
}

/**
 * Shows an interactive keyword definition on hover, keyboard focus, or activation.
 */
export default function KeywordTooltip({
  keyword,
  title,
  description,
  imageUrl,
  imageAlt,
  href,
  className,
  children,
}: KeywordTooltipProps) {
  const t = useTranslations("common");
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({
    below: false,
    left: 0,
    top: 0,
    bottom: 0,
    arrow: 0,
  });
  const dialogId = useId();
  const containerRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLSpanElement>(null);
  const readMoreLinkRef = useRef<HTMLAnchorElement>(null);
  const skipNextFocusOpenRef = useRef(false);
  const lastPointerTypeRef = useRef<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const root = document.documentElement;
    const rem = Number.parseFloat(getComputedStyle(root).fontSize);
    const measuredHeight = dialogRef.current?.getBoundingClientRect().height;
    const dialogHeight =
      measuredHeight && measuredHeight > 0
        ? measuredHeight
        : imageUrl
          ? 280
          : 220;

    const next = computeTooltipPosition({
      rect,
      viewportWidth: root.clientWidth,
      viewportHeight: root.clientHeight,
      rem,
      dialogHeight,
    });

    setPosition((previous) =>
      previous.below === next.below &&
      previous.left === next.left &&
      previous.top === next.top &&
      previous.bottom === next.bottom &&
      previous.arrow === next.arrow
        ? previous
        : next,
    );
  }, [imageUrl]);

  const scheduleOpen = () => {
    clearTimer();
    timeoutRef.current = setTimeout(() => {
      updatePosition();
      setIsOpen(true);
    }, 120);
  };

  const handlePointerEnter = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") scheduleOpen();
  };

  const handlePointerLeave = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    clearTimer();
    if (
      isNodeInsideTooltip(
        document.activeElement,
        containerRef.current,
        dialogRef.current,
      )
    ) {
      return;
    }
    timeoutRef.current = setTimeout(() => setIsOpen(false), 150);
  };

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (
      isNodeInsideTooltip(
        event.relatedTarget,
        containerRef.current,
        dialogRef.current,
      )
    ) {
      return;
    }
    clearTimer();
    setIsOpen(false);
  };

  const handleTriggerPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    lastPointerTypeRef.current = event.pointerType || null;
  };

  const handleTriggerClick = (event: MouseEvent<HTMLButtonElement>) => {
    const pointerType = lastPointerTypeRef.current;
    lastPointerTypeRef.current = null;
    const isInsideLink = Boolean(event.currentTarget.closest("a[href]"));
    const hoverNone =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: none)").matches;

    if (isInsideLink) {
      if (
        shouldPreventLinkNavigation({
          isInsideLink,
          isOpen,
          pointerType,
          hoverNone,
        })
      ) {
        event.preventDefault();
        event.stopPropagation();
        clearTimer();
        updatePosition();
        setIsOpen(true);
        return;
      }

      clearTimer();
      setIsOpen(false);
      return;
    }

    clearTimer();
    if (!isOpen) updatePosition();
    setIsOpen((previous) => !previous);
  };

  const handleTriggerKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    const action = resolveTooltipTabAction({
      source: "trigger",
      key: event.key,
      shiftKey: event.shiftKey,
      isOpen,
      hasReadMoreLink: Boolean(href),
    });
    if (action === "focus-link") {
      event.preventDefault();
      readMoreLinkRef.current?.focus();
    }
  };

  const handleReadMoreKeyDown = (
    event: ReactKeyboardEvent<HTMLAnchorElement>,
  ) => {
    const action = resolveTooltipTabAction({
      source: "link",
      key: event.key,
      shiftKey: event.shiftKey,
      isOpen,
      hasReadMoreLink: Boolean(href),
    });
    if (action === "focus-trigger") {
      event.preventDefault();
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (action === "exit-forward") {
      // Return focus to the inline trigger without preventing default so the
      // browser's Tab navigation advances to the next focusable element in the
      // article instead of tabbing out from the end of document.body.
      skipNextFocusOpenRef.current = true;
      clearTimer();
      setIsOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLSpanElement>) => {
    if (event.target !== dialogRef.current || event.key !== "Tab") return;
    if (event.shiftKey) {
      event.preventDefault();
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!href) {
      skipNextFocusOpenRef.current = true;
      clearTimer();
      setIsOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  useEffect(() => {
    return clearTimer;
  }, [clearTimer]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      skipNextFocusOpenRef.current = true;
      triggerRef.current?.focus({ preventScroll: true });
      clearTimer();
      setIsOpen(false);
    };

    const dismissOnOutsidePointer = (event: globalThis.PointerEvent) => {
      if (
        isNodeInsideTooltip(
          event.target,
          containerRef.current,
          dialogRef.current,
        )
      ) {
        return;
      }
      clearTimer();
      setIsOpen(false);
    };

    window.addEventListener("keydown", dismissOnEscape);
    window.addEventListener("pointerdown", dismissOnOutsidePointer);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("keydown", dismissOnEscape);
      window.removeEventListener("pointerdown", dismissOnOutsidePointer);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, clearTimer, updatePosition]);

  const triggerContent = children || keyword || title;
  const dialogStyle = position.below
    ? { left: position.left, top: position.top }
    : { left: position.left, bottom: position.bottom };

  return (
    <span ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          "inline cursor-help rounded-sm border-b border-dashed border-primary-500 bg-transparent p-0 font-medium text-primary-700 transition-colors duration-150 hover:border-primary-700 hover:text-primary-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:text-primary-900 motion-reduce:transition-none",
          className,
        )}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handleTriggerPointerDown}
        onKeyDown={handleTriggerKeyDown}
        onBlur={handleBlur}
        onFocus={(event) => {
          if (skipNextFocusOpenRef.current) {
            skipNextFocusOpenRef.current = false;
            return;
          }
          if (!event.currentTarget.matches(":focus-visible")) return;
          clearTimer();
          updatePosition();
          setIsOpen(true);
        }}
        onClick={handleTriggerClick}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? dialogId : undefined}
      >
        {triggerContent}
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            ref={dialogRef}
            id={dialogId}
            role="dialog"
            tabIndex={-1}
            aria-label={title}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onKeyDown={handleDialogKeyDown}
            onBlur={handleBlur}
            style={dialogStyle}
            className={cn(
              "fixed z-50 w-72 max-w-[calc(100vw-2rem)] animate-in rounded-xl border border-gray-200 bg-white p-3.5 not-italic shadow-xl duration-200 zoom-in-95 fade-in focus:outline-none motion-reduce:animate-none",
            )}
          >
            {/* Arrow */}
            <span
              style={{ left: position.arrow }}
              className={cn(
                "absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-gray-200 bg-white",
                position.below
                  ? "-top-1.5 border-t border-l"
                  : "-bottom-1.5 border-r border-b",
              )}
            />

            <span className="relative flex flex-col gap-2.5 text-left">
              {imageUrl && (
                <span className="relative block h-36 w-full overflow-hidden rounded-lg bg-gray-100">
                  <Image
                    src={transformUrl(imageUrl, {
                      width: "320",
                      quality: "85",
                    })}
                    alt={imageAlt || title}
                    fill
                    className="object-cover transition-transform duration-200 hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
                    sizes="(max-width: 768px) 100vw, 300px"
                  />
                </span>
              )}

              <span className="flex flex-col gap-1">
                <span className="leading-snug font-semibold text-gray-900">
                  {title}
                </span>
                <span className="line-clamp-3 text-xs leading-relaxed text-gray-600">
                  {description}
                </span>
              </span>

              {href && (
                <span className="mt-1 flex justify-end border-t border-gray-100 pt-1.5">
                  <Link
                    ref={readMoreLinkRef}
                    href={href}
                    className="rounded-sm text-xs font-medium text-primary-700 transition-colors duration-150 hover:text-primary-900 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:text-primary-950 motion-reduce:transition-none"
                    onKeyDown={handleReadMoreKeyDown}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t("readMore")} →
                  </Link>
                </span>
              )}
            </span>
          </span>,
          document.body,
        )}
    </span>
  );
}
