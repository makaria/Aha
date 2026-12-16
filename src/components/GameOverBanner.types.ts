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
  getSharePayload: () => string | SharePayload;
  secondaryAction?: GameOverBannerAction;
  primaryAction: GameOverBannerAction;
}
