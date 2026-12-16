import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib";

type ButtonVariant = "primary" | "secondary" | "ghost";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  active?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: "bg-brand text-white hover:bg-brand-hover active:opacity-90",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-subtle active:bg-hover",
  ghost: "text-ink-secondary hover:bg-subtle active:bg-hover",
};

const activeVariantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-white hover:bg-brand-hover active:opacity-90 ring-2 ring-brand ring-offset-1 ring-offset-surface",
  secondary: "border border-brand bg-brand-soft text-brand-ink hover:opacity-90 active:opacity-80",
  ghost: "border border-brand bg-brand-soft text-brand-ink hover:opacity-90 active:opacity-80",
};

export function Button({
  variant = "secondary",
  active = false,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        "disabled:cursor-not-allowed disabled:opacity-50",
        (active ? activeVariantStyles : variantStyles)[variant],
        className,
      )}
      {...props}
    />
  );
}
