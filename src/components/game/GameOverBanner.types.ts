import type { ReactNode } from "react";
import type { SharePayload } from "@/hooks/useShare";

export interface GameOverBannerAction {
  label: string;
  onClick: () => void;
}

export interface GameOverBannerProps {
  visible: boolean;
  tone: "win" | "lose";
  placement?: "top" | "bottom";
  dismissKey: string;
  title: ReactNode;
  subtitle: ReactNode;
  /** Plain-text win/loss sentence for the persistent live region. */
  announcement?: string;
  getSharePayload: () => string | SharePayload;
  secondaryAction?: GameOverBannerAction;
  primaryAction: GameOverBannerAction;
}
