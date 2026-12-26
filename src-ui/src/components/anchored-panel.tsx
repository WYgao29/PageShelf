import { useEffect, useId, useRef, useState } from "react";

export function AnchoredPanel({ className, label, trigger, children, disabled = false }: {
  className: string;
  label: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    const onOutside = (event: Event) => {
      if (event.target instanceof Node && !anchor.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector('dialog[open], [role="menu"]')) return;
      event.preventDefault();
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [expanded]);

  return (
    <div ref={anchor} className={"panel-anchor " + className}>
      <button
        ref={button}
        type="button"
        className="panel-trigger"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
      >{trigger}</button>
      {expanded ? <div id={panelId} className="anchored-panel">{children}</div> : null}
    </div>
  );
}
