"use client";

import { listePays } from "@/data/pays";
import { useLanguage } from "@/lib/LanguageContext";
import { nomPays } from "@/lib/libelles";

interface SelectPaysProps {
  value: string;
  onChange: (pays: string) => void;
  className?: string;
}

export default function SelectPays({ value, onChange, className }: SelectPaysProps) {
  const { t, langue } = useLanguage();
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className || "input"}
      style={{ backgroundColor: "#334155", color: "#ffffff" }}
    >
      <option value="" style={{ backgroundColor: "#334155", color: "#ffffff" }}>
        {t("tous_les_pays")}
      </option>
      {listePays.map((pays) => (
        <option key={pays} value={pays} style={{ backgroundColor: "#334155", color: "#ffffff" }}>
          {nomPays(pays, langue)}
        </option>
      ))}
    </select>
  );
}
