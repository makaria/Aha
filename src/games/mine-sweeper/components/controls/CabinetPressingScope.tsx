import { createContext, useContext, useState, type ReactNode } from "react";

const PressingStateContext = createContext<boolean>(false);
const PressingDispatchContext = createContext<(pressing: boolean) => void>(() => {});

/**
 * Isolates tile-press smiley animation state from `MineSweeperView` and `MineBoard`
 * by lifting `children` above the state boundary.
 */
export function CabinetPressingProvider({ children }: { children: ReactNode }) {
  const [pressing, setPressing] = useState(false);
  return (
    <PressingDispatchContext.Provider value={setPressing}>
      <PressingStateContext.Provider value={pressing}>{children}</PressingStateContext.Provider>
    </PressingDispatchContext.Provider>
  );
}

export function useCabinetPressing(): boolean {
  return useContext(PressingStateContext);
}

export function useCabinetPressingDispatch(): (pressing: boolean) => void {
  return useContext(PressingDispatchContext);
}
