import type { SharePayload } from "@/hooks/useShare";
import type { GameOverBannerAction } from "./GameOverBanner.types";

export interface GameOverActionsProps {
  onDismiss: () => void;
  getSharePayload: () => string | SharePayload;
  secondaryAction?: GameOverBannerAction;
  primaryAction: GameOverBannerAction;
}
