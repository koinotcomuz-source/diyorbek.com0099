import React, { useMemo, useState } from "react";
import { Search, Sparkles, Orbit } from "lucide-react";
import {
  CELESTIAL_BODIES,
  type Language,
  type SimulationMode,
} from "../data/astronomyData";

interface EncyclopediaEntry {
  id: string;
  title: Record<Language, string>;
  category: Record<Language, string>;
  metricLabel: Record<Language, string>;
  metricValue: string;
  description: Record<Language, string>;
  targetMode: SimulationMode;
  targetBodyId?: string;
}

const DEEP_SPACE_ENTRIES: EncyclopediaEntry[] = [
  {
    id: "milky-way-galaxy",
    title: { uz: "Somon Yo'li Galaktikasi", en: "Milky Way Galaxy" },
    category: { uz: "SBbc Spiral Galaktika", en: "SBbc Barred Spiral Galaxy" },
    metricLabel: { uz: "Yoshi / Diametri", en: "Age / Diameter" },
    metricValue: "13.6 mlrd yil · 105,700 y.y.",
    description: {
      uz: "200–400 milliard yulduzdan iborat spiral galaktikamiz. Markaziy bar va 4 asosiy tarmoqqa ega; Quyosh tizimi Orion tarmog'ida joylashgan.",
      en: "Our home barred spiral galaxy of 200–400 billion stars. The Solar System orbits inside the Orion-Cygnus Spur.",
    },
    targetMode: "milky_way",
  },
  {
    id: "sagittarius-a",
    title: { uz: "Sagittarius A*", en: "Sagittarius A*" },
    category: { uz: "O'ta massiv qora tuynuk", en: "Supermassive Black Hole" },
    metricLabel: { uz: "Massasi", en: "Mass" },
    metricValue: "4.3 × 10⁶ M☉",
    description: {
      uz: "Somon Yo'li markazidagi ulkan qora tuynuk. Event Horizon Telescope (EHT) tomonidan bevosita surati olingan.",
      en: "The supermassive black hole anchoring the Milky Way center, directly imaged by the Event Horizon Telescope.",
    },
    targetMode: "black_hole",
  },
  {
    id: "asteroid-belt",
    title: { uz: "Asosiy Asteroidlar Belbog'i", en: "Main Asteroid Belt" },
    category: { uz: "Quyosh tizimi tuzilmasi", en: "Circumstellar Debris Disc" },
    metricLabel: { uz: "Masofa", en: "Distance" },
    metricValue: "2.2 – 3.2 a.b.",
    description: {
      uz: "Mars va Yupiter orbitalari orasidagi millionlab toshli va metall jismlar hududi. Eng yirigi — Serera karlik sayyorasi.",
      en: "Region between Mars and Jupiter populated by millions of rocky remnants, including dwarf planet Ceres.",
    },
    targetMode: "solar_system",
    targetBodyId: "mars",
  },
  {
    id: "kepler-186f",
    title: { uz: "Ekzosayyoralar va Hayot Zonasi", en: "Exoplanets & Habitable Zone" },
    category: { uz: "Boshqa yulduz tizimlari", en: "Extrasolar Worlds" },
    metricLabel: { uz: "Kashf etilgan", en: "Confirmed" },
    metricValue: "5,700+ ekzosayyora",
    description: {
      uz: "Boshqa yulduzlar atrofida aylanuvchi sayyoralar. Ularning aksariyati tranzit fotometriyasi yordamida topilgan.",
      en: "Planets orbiting other stars, mostly discovered via the transit photometry brightness-dip method.",
    },
    targetMode: "exoplanet_transit",
  },
];

interface EncyclopediaPanelProps {
  language: Language;
  onJumpTo3D: (mode: SimulationMode, bodyId?: string) => void;
  onAskTutor: (prompt: string) => void;
}

export const EncyclopediaPanel: React.FC<EncyclopediaPanelProps> = ({
  language,
  onJumpTo3D,
  onAskTutor,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "planets" | "deepspace">("all");

  const combinedEntries = useMemo<EncyclopediaEntry[]>(() => {
    const planetEntries: EncyclopediaEntry[] = CELESTIAL_BODIES.map((b) => ({
      id: b.id,
      title: b.name,
      category: b.category,
      metricLabel: { uz: "Diametri / Masofa", en: "Diameter / Distance" },
      metricValue: `${b.diameterKm.toLocaleString()} km · ${b.distanceAU} AU`,
      description: b.summary,
      targetMode: "solar_system",
      targetBodyId: b.id,
    }));

    return [...planetEntries, ...DEEP_SPACE_ENTRIES];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combinedEntries.filter((item) => {
      if (filter === "planets" && item.targetMode !== "solar_system") return false;
      if (filter === "deepspace" && item.targetMode === "solar_system" && item.id !== "asteroid-belt") {
        return false;
      }
      if (!q) return true;
      return (
        item.title[language].toLowerCase().includes(q) ||
        item.category[language].toLowerCase().includes(q) ||
        item.description[language].toLowerCase().includes(q)
      );
    });
  }, [combinedEntries, query, filter, language]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="p-3 border-b border-slate-800 space-y-2.5 bg-[#0F141F]/60">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              language === "uz"
                ? "Sayyora, galaktika yoki hodisani qidiring..."
                : "Search planets, galaxies, phenomena..."
            }
            className="w-full rounded-md border border-slate-800 bg-[#07090E] pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/70"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded bg-[#07090E] border border-slate-800 w-fit">
          {(
            [
              { id: "all", uz: "Barchasi", en: "All" },
              { id: "planets", uz: "Quyosh tizimi", en: "Solar System" },
              { id: "deepspace", uz: "Chuqur Koinot", en: "Deep Space" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === f.id
                  ? "bg-slate-800 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {f[language]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {filtered.map((item) => (
          <article
            key={item.id}
            className="rounded-lg border border-slate-800 bg-[#0F141F] p-3.5 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <span>{item.category[language]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-cyan-400">{item.metricValue}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100 font-display mt-0.5">
                  {item.title[language]}
                </h3>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {item.description[language]}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onJumpTo3D(item.targetMode, item.targetBodyId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Orbit className="w-3.5 h-3.5 text-cyan-400" />
                <span>{language === "uz" ? "3D da ko'rish" : "View in 3D"}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskTutor(
                    language === "uz"
                      ? `${item.title.uz} haqida batafsil ilmiy ma'lumot va qiziqarli faktlar aytib ber.`
                      : `Tell me detailed astrophysics facts and insights about ${item.title.en}.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{language === "uz" ? "AI Ustoz" : "Ask Mentor"}</span>
              </button>
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-8 text-xs text-slate-400">
            {language === "uz"
              ? "So'rovingiz bo'yicha ma'lumot topilmadi."
              : "No astronomy entries matched your search."}
          </div>
        )}
      </div>
    </div>
  );
};
