"use client";

import { createContext, useContext } from "react";

// Interrupteurs du site lus sur le serveur (app/layout.tsx) et partages avec toutes les pages.
interface Reglages {
  hotelsVisibles: boolean;
}

const ContexteReglages = createContext<Reglages>({ hotelsVisibles: false });

export function ReglagesSiteProvider({ hotelsVisibles, children }: Reglages & { children: React.ReactNode }) {
  return <ContexteReglages.Provider value={{ hotelsVisibles }}>{children}</ContexteReglages.Provider>;
}

// Section Hotels visible par les visiteurs (Admin > Parametres).
export function useHotelsVisibles(): boolean {
  return useContext(ContexteReglages).hotelsVisibles;
}
