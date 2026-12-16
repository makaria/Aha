import type { ReactNode } from "react";

export interface GameOverStatusProps {
  tone: "win" | "lose";
  /** Visible status title (visual mode only). */
  title?: ReactNode;
  /** Visible status subtitle (visual mode only). */
  subtitle?: ReactNode;
  /** Plain-text sentence announced through the persistent live region. */
  announcement?: string;
  /** Whether the banner is currently shown (undismissed). */
  visible: boolean;
  /** Render only the sr-only live region (mounted persistently, outside the visual banner). */
  liveOnly?: boolean;
}
