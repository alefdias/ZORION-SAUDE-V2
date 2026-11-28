import { createContext, useContext, useMemo } from "react";
import { EDITIONS, getEditionId } from "@/config/editions";

const EditionContext = createContext(null);

export function EditionProvider({ children }) {
  const editionId = useMemo(() => getEditionId(), []);
  const edition = EDITIONS[editionId] || EDITIONS.farmacia;

  const value = useMemo(
    () => ({
      editionId,
      edition,
      isReadOnly: Boolean(edition.readOnly),
      pages: new Set(edition.pages || []),
    }),
    [editionId, edition]
  );

  return <EditionContext.Provider value={value}>{children}</EditionContext.Provider>;
}

export function useEdition() {
  const context = useContext(EditionContext);
  if (!context) {
    const edition = EDITIONS.farmacia;
    return {
      editionId: "farmacia",
      edition,
      isReadOnly: false,
      pages: new Set(edition.pages || []),
    };
  }
  return context;
}
