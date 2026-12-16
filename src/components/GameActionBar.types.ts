import type { ReactNode } from "react";

export interface GameActionBarProps {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  footer?: ReactNode;
  className?: string;
}
