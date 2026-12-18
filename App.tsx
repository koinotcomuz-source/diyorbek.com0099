import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  Sparkles,
  BookOpen,
  Award,
  MessageSquare,
  Compass,
  Library,
} from "lucide-react";
import {
  CELESTIAL_BODIES,
  type AstronomyLesson,
  type Language,
  type SimulationMode,
} from "./data/astronomyData";
import { ObservatoryCanvas } from "./components/ObservatoryCanvas";
import { SolarSystem3D } from "./components/SolarSystem3D";
import {
  TutorPanel,
  type SimActionDirective,
  type TutorMessage,
} from "./components/TutorPanel";
import { LessonsPanel, QuizPanel } from "./components/LessonsAndQuizPanel";
import { EncyclopediaPanel } from "./components/EncyclopediaPanel";

type RightTab = "tutor" | "lessons" | "encyclopedia" | "quiz";

const STORAGE_LESSONS_KEY = "koinot_completed_lessons_v1";
const STORAGE_SCORE_KEY = "koinot_best_quiz_score_v1";

function getInitialWelcome(lang: Language): TutorMessage {
  return {
    id: "welcome-1",
    role: "assistant",
    text:
      lang === "uz"
        ? "**Xush kelibsiz!** Men sizning Koinot Akademiyasidagi astronomiya ustozingizman.\n\nChap tomondagi **3D Observatoriya**da **Quyosh tizimi 3D**, **Somon Yo'li 3D** va **Qora tuynuk 3D** modellarini aylantirib ko'ring, sayyoralarni tanlang yoki **3D Sayohat** rejimini yoqing.\n\nIstagan savolingizni bering — masalan: *\"Saturn halqalari nimadan iborat?\"*, *\"Somon Yo'li markazida nima bor?\"* yoki *\"Qora tuynukni ko'rsat\"*."
        : "**Welcome to Koinot Akademiyasi!** I am your interactive astronomy mentor.\n\nExplore the **3D Solar System**, **Milky Way 3D**, and **Relativistic Black Hole** on the left, click any planet, or launch **3D Tour**.\n\nAsk me anything — for example: *\"What are Saturn's rings made of?\"*, *\"What lies at the center of the Milky Way?\"*, or *\"Show me a black hole\"*.",
  };
}

export default function App() {
  const [language, setLanguage] = useState<Language>("uz");
  const [simMode, setSimMode] = useState<SimulationMode>("solar_system");
  const [rightTab, setRightTab] = useState<RightTab>("tutor");

  const [isPlaying, setIsPlaying] = useState(true);
  const [timeScale, setTimeScale] = useState(1);
  const [showOrbits, setShowOrbits] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  const [selectedBodyId, setSelectedBodyId] = useState("earth");
  const [moonAngleDeg, setMoonAngleDeg] = useState(135);
  const [stellarMassSolar, setStellarMassSolar] = useState(1.0);
  const [planetRadiusEarth, setPlanetRadiusEarth] = useState(2.2);
  const [orbitalPeriodDays, setOrbitalPeriodDays] = useState(14);
  const [blackHoleMassSolar, setBlackHoleMassSolar] = useState(4300000);

  const [messages, setMessages] = useState<TutorMessage[]>(() => [
    getInitialWelcome("uz"),
  ]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LESSONS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SCORE_KEY);
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeCaptureRef = useRef<(() => string | null) | null>(null);
  const tutorInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LESSONS_KEY, JSON.stringify(completedLessons));
    } catch {
      // ignore storage quota errors
    }
  }, [completedLessons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCORE_KEY, String(bestScore));
    } catch {
      // ignore storage quota errors
    }
  }, [bestScore]);

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome-1") {
        return [getInitialWelcome(nextLang)];
      }
      return prev;
    });
  };

  const selectedBody = useMemo(
    () => CELESTIAL_BODIES.find((b) => b.id === selectedBodyId) || CELESTIAL_BODIES[3],
    [selectedBodyId]
  );

  const stellarStats = useMemo(() => {
    const m = stellarMassSolar;
    const lum = Math.pow(m, 3.5);
    const temp = Math.round(5778 * Math.pow(m, 0.54));
    const lifetimeGyr = 10 * Math.pow(m, -2.5);
    const spectral =
      temp >= 30000
        ? "O"
        : temp >= 10000
        ? "B"
        : temp >= 7500
        ? "A"
        : temp >= 6000
        ? "F"
        : temp >= 5200
        ? "G"
        : temp >= 3700
        ? "K"
        : "M";
    return { lum, temp, lifetimeGyr, spectral };
  }, [stellarMassSolar]);

  const transitDepthPct = useMemo(() => {
    return Math.pow(planetRadiusEarth / 109, 2) * 100;
  }, [planetRadiusEarth]);

  const schwarzschildKm = useMemo(() => {
    // R_s = 2.95 km * (M / M_sun)
    return 2.95 * blackHoleMassSolar;
  }, [blackHoleMassSolar]);

  const handleApplySimAction = (action: SimActionDirective) => {
    if (action.mode) setSimMode(action.mode);
    if (action.bodyId && CELESTIAL_BODIES.some((b) => b.id === action.bodyId)) {
      setSelectedBodyId(action.bodyId);
    }
    if (typeof action.moonAngleDeg === "number") {
      setMoonAngleDeg(Math.max(0, Math.min(360, action.moonAngleDeg)));
      setIsPlaying(false);
    }
    if (typeof action.stellarMassSolar === "number") {
      setStellarMassSolar(Math.max(0.2, Math.min(40, action.stellarMassSolar)));
    }
    if (typeof action.planetRadiusEarth === "number") {
      setPlanetRadiusEarth(Math.max(0.5, Math.min(15, action.planetRadiusEarth)));
    }
  };

  const is3DMode =
    simMode === "solar_system" || simMode === "milky_way" || simMode === "black_hole";

  const handleCaptureCanvas = (): string | null => {
    if (is3DMode) {
      return threeCaptureRef.current ? threeCaptureRef.current() : null;
    }
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      return canvas.toDataURL("image/png");
    } catch {
      return null;
    }
  };

  const handleLaunchLessonSim = (lesson: AstronomyLesson) => {
    setSimMode(lesson.simMode);
    if (lesson.focusBodyId) setSelectedBodyId(lesson.focusBodyId);
    if (typeof lesson.moonAngleDeg === "number") setMoonAngleDeg(lesson.moonAngleDeg);
    if (typeof lesson.stellarMassSolar === "number") setStellarMassSolar(lesson.stellarMassSolar);
    if (typeof lesson.planetRadiusEarth === "number") setPlanetRadiusEarth(lesson.planetRadiusEarth);
  };

  const handleAskTutorLesson = (lesson: AstronomyLesson) => {
    handleLaunchLessonSim(lesson);
    setRightTab("tutor");
    setPendingPrompt(lesson.tutorPrompt[language]);
  };

  const handleToggleLessonComplete = (id: string) => {
    setCompletedLessons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRecordQuizScore = (correct: number, total: number) => {
    if (total <= 0) return;
    const pct = Math.round((correct / total) * 100);
    setBestScore((prev) => Math.max(prev, pct));
  };

  const focusTutorInput = () => {
    setRightTab("tutor");
    setTimeout(() => {
      tutorInputRef.current?.focus();
    }, 60);
  };

  const activeTopicHint = useMemo(() => {
    if (simMode === "solar_system") {
      return language === "uz"
        ? `${selectedBody.name.uz} · 3D Quyosh tizimi`
        : `${selectedBody.name.en} · 3D Solar System`;
    }
    if (simMode === "milky_way") {
      return language === "uz" ? "Somon Yo'li 3D Galaktikasi" : "Milky Way 3D Galaxy";
    }
    if (simMode === "black_hole") {
      return language === "uz" ? "Qora Tuynuk va Nisbiylik" : "Black Holes & Relativity";
    }
    if (simMode === "moon_phases") {
      return language === "uz" ? "Oy fazalari va Tutilishlar" : "Lunar Phases & Eclipses";
    }
    if (simMode === "hr_diagram") {
      return language === "uz"
        ? "Yulduzlar evolyutsiyasi va G-R diagrammasi"
        : "Stellar Evolution & H-R Diagram";
    }
    return language === "uz"
      ? "Ekzosayyoralar va Tranzit fotometriyasi"
      : "Exoplanet Transit Photometry";
  }, [simMode, selectedBody, language]);

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/90 bg-[#07090E]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#observatory"
            onClick={(e) => {
              e.preventDefault();
              setSimMode("solar_system");
              setRightTab("tutor");
            }}
            className="text-lg font-bold tracking-tight text-slate-50 font-display whitespace-nowrap shrink-0"
          >
            Koinot Akademiyasi
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => {
                setSimMode("solar_system");
                setRightTab("tutor");
              }}
              className={`hover:text-slate-100 transition-colors pb-0.5 whitespace-nowrap shrink-0 ${
                is3DMode && rightTab === "tutor"
                  ? "text-cyan-300 border-b border-cyan-400"
                  : ""
              }`}
            >
              {language === "uz" ? "3D Observatoriya" : "3D Observatory"}
            </button>
            <button
              type="button"
              onClick={() => setRightTab("lessons")}
              className={`hover:text-slate-100 transition-colors pb-0.5 whitespace-nowrap shrink-0 ${
                rightTab === "lessons" ? "text-cyan-300 border-b border-cyan-400" : ""
              }`}
            >
              {language === "uz" ? "Darsliklar" : "Curriculum"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSimMode((m) =>
                  m === "solar_system" ? "milky_way" : m === "milky_way" ? "black_hole" : "hr_diagram"
                );
              }}
              className={`hover:text-slate-100 transition-colors pb-0.5 whitespace-nowrap shrink-0 ${
                !is3DMode ? "text-cyan-300 border-b border-cyan-400" : ""
              }`}
            >
              {language === "uz" ? "Laboratoriya" : "Physics Lab"}
            </button>
            <button
              type="button"
              onClick={() => setRightTab("quiz")}
              className={`hover:text-slate-100 transition-colors pb-0.5 whitespace-nowrap shrink-0 ${
                rightTab === "quiz" ? "text-cyan-300 border-b border-cyan-400" : ""
              }`}
            >
              {language === "uz" ? "Viktorina" : "Quiz"}
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={focusTutorInput}
              className="px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {language === "uz" ? "Savol berish" : "Ask Mentor"}
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Controls Toolbar (Below Header) */}
      <div className="border-b border-slate-800/80 bg-[#0B0F17]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Simulation Mode Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#07090E] border border-slate-800 overflow-x-auto max-w-full">
            {(
              [
                { id: "solar_system", uz: "Quyosh tizimi 3D", en: "Solar System 3D" },
                { id: "milky_way", uz: "Somon Yo'li 3D", en: "Milky Way 3D" },
                { id: "black_hole", uz: "Qora tuynuk 3D", en: "Black Hole 3D" },
                { id: "moon_phases", uz: "Oy va Tutilish", en: "Moon & Eclipses" },
                { id: "hr_diagram", uz: "G-R Diagramma", en: "H-R Diagram" },
                { id: "exoplanet_transit", uz: "Ekzosayyora", en: "Exoplanet" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSimMode(tab.id)}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  simMode === tab.id
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab[language]}
              </button>
            ))}
          </div>

          {/* Playback, Layers & Language */}
          <div className="flex items-center gap-2 flex-wrap">
            {simMode !== "hr_diagram" && (
              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-800 bg-[#0F141F] text-xs font-medium text-slate-200 hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-amber-400" />
                      <span>{language === "uz" ? "To'xtatish" : "Pause"}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{language === "uz" ? "Davom etish" : "Play"}</span>
                    </>
                  )}
                </button>
                <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#07090E] border border-slate-800">
                  {[0.5, 1, 3, 10].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setTimeScale(spd)}
                      className={`px-2 py-1 rounded text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                        timeScale === spd
                          ? "bg-slate-800 text-cyan-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {simMode === "solar_system" && (
                <button
                  type="button"
                  onClick={() => setShowOrbits((v) => !v)}
                  className={`px-2.5 py-1.5 rounded border text-xs transition-colors whitespace-nowrap shrink-0 ${
                    showOrbits
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                      : "border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {language === "uz" ? "Orbitalar" : "Orbits"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`px-2.5 py-1.5 rounded border text-xs transition-colors whitespace-nowrap shrink-0 ${
                  showLabels
                    ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                    : "border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {language === "uz" ? "Nomlar" : "Labels"}
              </button>
              {simMode !== "black_hole" && (
                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  className={`px-2.5 py-1.5 rounded border text-xs transition-colors whitespace-nowrap shrink-0 ${
                    showGrid
                      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                      : "border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {language === "uz" ? "To'r" : "Grid"}
                </button>
              )}
            </div>

            {/* Language Switcher */}
            <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#07090E] border border-slate-800 ml-1">
              {(["uz", "en"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={`px-2 py-1 rounded text-[11px] font-mono uppercase transition-colors whitespace-nowrap shrink-0 ${
                    language === lang
                      ? "bg-slate-800 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Observatory Workspace */}
      <main
        id="observatory"
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
      >
        {/* Left Interactive Observatory & Telemetry Stage */}
        <section className="lg:col-span-7 flex flex-col gap-3 min-w-0">
          <div className="h-[430px] sm:h-[490px] lg:h-[520px] w-full">
            {is3DMode ? (
              <SolarSystem3D
                mode={simMode as "solar_system" | "milky_way" | "black_hole"}
                language={language}
                isPlaying={isPlaying}
                timeScale={timeScale}
                showOrbits={showOrbits}
                showLabels={showLabels}
                showGrid={showGrid}
                selectedBodyId={selectedBodyId}
                onSelectBody={setSelectedBodyId}
                onSwitchMode={setSimMode}
                blackHoleMassSolar={blackHoleMassSolar}
                captureRef={threeCaptureRef}
              />
            ) : (
              <ObservatoryCanvas
                mode={simMode as "moon_phases" | "hr_diagram" | "exoplanet_transit"}
                language={language}
                isPlaying={isPlaying}
                timeScale={timeScale}
                showOrbits={showOrbits}
                showLabels={showLabels}
                showGrid={showGrid}
                selectedBodyId={selectedBodyId}
                onSelectBody={setSelectedBodyId}
                moonAngleDeg={moonAngleDeg}
                onChangeMoonAngle={setMoonAngleDeg}
                stellarMassSolar={stellarMassSolar}
                planetRadiusEarth={planetRadiusEarth}
                orbitalPeriodDays={orbitalPeriodDays}
                canvasRefOut={canvasRef}
              />
            )}
          </div>

          {/* Mode-Specific Interactive Controls */}
          <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-3">
            {simMode === "solar_system" && (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
                  {CELESTIAL_BODIES.map((body) => (
                    <button
                      key={body.id}
                      type="button"
                      onClick={() => setSelectedBodyId(body.id)}
                      className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selectedBodyId === body.id
                          ? "bg-cyan-500 text-slate-950 font-semibold"
                          : "bg-[#07090E] text-slate-300 border border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      {body.name[language]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRightTab("tutor");
                    setPendingPrompt(
                      language === "uz"
                        ? `${selectedBody.name.uz} haqida ilmiy ma'lumot ber, uning atmosferasi, gravitatsiyasi va orbitasidagi o'ziga xosliklarni tushuntir.`
                        : `Explain the astrophysics, atmosphere, gravity, and orbital characteristics of ${selectedBody.name.en}.`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {language === "uz"
                      ? `${selectedBody.name.uz} haqida so'ra`
                      : `Ask about ${selectedBody.name.en}`}
                  </span>
                </button>
              </div>
            )}

            {simMode === "milky_way" && (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs text-slate-300">
                  {language === "uz"
                    ? "Somon Yo'li galaktikasi — spiral tarmoqlardagi Quyosh tizimi (moviy belgi) yoki Sagittarius A* markazini bosing."
                    : "Milky Way Galaxy — click the Solar System beacon in the Orion Spur or Sagittarius A* at the galactic core."}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRightTab("tutor");
                    setPendingPrompt(
                      language === "uz"
                        ? "Somon Yo'li galaktikasining tuzilishi, 4 ta spiral tarmog'i, Quyosh tizimining Orion tarmog'idagi o'rni va markazdagi Sagittarius A* haqida dars ber."
                        : "Teach me about the Milky Way's structure, spiral arms, the Solar System's location in the Orion Spur, and Sagittarius A*."
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === "uz" ? "Galaktikani o'rganish" : "Study Milky Way"}</span>
                </button>
              </div>
            )}

            {simMode === "black_hole" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                  <span className="text-slate-300 font-medium">
                    {language === "uz" ? "Qora tuynuk massasi (M☉):" : "Black Hole Mass (M☉):"}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { mass: 10, uz: "10 M☉ (Stellyar)", en: "10 M☉ (Stellar)" },
                      { mass: 4300000, uz: "4.3M M☉ (Sgr A*)", en: "4.3M M☉ (Sgr A*)" },
                      { mass: 6500000000, uz: "6.5B M☉ (M87*)", en: "6.5B M☉ (M87*)" },
                    ].map((preset) => (
                      <button
                        key={preset.mass}
                        type="button"
                        onClick={() => setBlackHoleMassSolar(preset.mass)}
                        className={`px-2.5 py-1 rounded border text-xs transition-colors whitespace-nowrap shrink-0 ${
                          blackHoleMassSolar === preset.mass
                            ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                            : "border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {preset[language]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {simMode === "moon_phases" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="moon-angle" className="text-slate-300 font-medium">
                    {language === "uz"
                      ? "Oyning orbital burchagi (0° = Yangi oy, 180° = To'lin oy)"
                      : "Lunar Orbital Phase Angle (0° = New Moon, 180° = Full Moon)"}
                  </label>
                  <span className="font-mono text-cyan-300">{moonAngleDeg}°</span>
                </div>
                <input
                  id="moon-angle"
                  type="range"
                  min={0}
                  max={360}
                  value={moonAngleDeg}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setMoonAngleDeg(Number(e.target.value));
                  }}
                  className="w-full accent-cyan-400"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { deg: 0, uz: "0° Yangi oy", en: "0° New" },
                    { deg: 90, uz: "90° Birinchi chorak", en: "90° 1st Quarter" },
                    { deg: 180, uz: "180° To'lin oy", en: "180° Full Moon" },
                    { deg: 270, uz: "270° Oxirgi chorak", en: "270° Last Quarter" },
                  ].map((p) => (
                    <button
                      key={p.deg}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setMoonAngleDeg(p.deg);
                      }}
                      className="px-2.5 py-1 rounded bg-[#07090E] border border-slate-800 hover:border-cyan-500/50 text-xs text-slate-300 whitespace-nowrap shrink-0"
                    >
                      {p[language]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {simMode === "hr_diagram" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="stellar-mass" className="text-slate-300 font-medium">
                    {language === "uz"
                      ? "Yulduz massasi (Quyosh massasiga nisbatan)"
                      : "Stellar Mass (Solar Masses, M☉)"}
                  </label>
                  <span className="font-mono text-cyan-300">
                    {stellarMassSolar.toFixed(1)} M☉ ·{" "}
                    {language === "uz" ? "Spektr sinfi:" : "Spectral Class:"} {stellarStats.spectral}
                  </span>
                </div>
                <input
                  id="stellar-mass"
                  type="range"
                  min={0.2}
                  max={40}
                  step={0.2}
                  value={stellarMassSolar}
                  onChange={(e) => setStellarMassSolar(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
            )}

            {simMode === "exoplanet_transit" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="planet-rad" className="text-slate-300 font-medium">
                      {language === "uz" ? "Sayyora radiusi (R⊕)" : "Planet Radius (R⊕)"}
                    </label>
                    <span className="font-mono text-cyan-300">{planetRadiusEarth.toFixed(1)} R⊕</span>
                  </div>
                  <input
                    id="planet-rad"
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.1}
                    value={planetRadiusEarth}
                    onChange={(e) => setPlanetRadiusEarth(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="orb-period" className="text-slate-300 font-medium">
                      {language === "uz" ? "Orbital davr (kun)" : "Orbital Period (days)"}
                    </label>
                    <span className="font-mono text-cyan-300">{orbitalPeriodDays} d</span>
                  </div>
                  <input
                    id="orb-period"
                    type="range"
                    min={3}
                    max={60}
                    step={1}
                    value={orbitalPeriodDays}
                    onChange={(e) => setOrbitalPeriodDays(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4-Column Calibrated Telemetry & Formula Row */}
          {simMode === "solar_system" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 space-y-3">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span>{selectedBody.category[language]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-amber-300">{selectedBody.keyFormula}</span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-50 font-display mt-0.5">
                    {selectedBody.name[language]}
                  </h2>
                </div>
                <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                  {selectedBody.summary[language]}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
                <div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {language === "uz" ? "MASOFA" : "DISTANCE"}
                  </div>
                  <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                    {selectedBody.distanceAU.toFixed(2)}
                    <span className="text-xs text-slate-400 ml-1">
                      {language === "uz" ? "a.b." : "AU"}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {language === "uz" ? "ORBITAL TEZLIK" : "ORBITAL SPEED"}
                  </div>
                  <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                    {selectedBody.orbitalVelocityKms.toFixed(2)}
                    <span className="text-xs text-slate-400 ml-1">km/s</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {language === "uz" ? "HARORAT" : "TEMPERATURE"}
                  </div>
                  <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                    {selectedBody.tempK}
                    <span className="text-xs text-slate-400 ml-1">K</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {language === "uz" ? "YO'LDOSHLAR" : "MOONS"}
                  </div>
                  <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                    {selectedBody.moonsCount}
                    <span className="text-xs text-slate-400 ml-1">
                      {language === "uz" ? "ta" : "known"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {simMode === "milky_way" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "DIAMETRI" : "DIAMETER"}
                </div>
                <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5">
                  105,700
                  <span className="text-xs text-slate-400 ml-1">
                    {language === "uz" ? "y.y." : "ly"}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "YULDUZLAR SONI" : "STARS"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  200–400
                  <span className="text-xs text-slate-400 ml-1">
                    {language === "uz" ? "mlrd" : "B"}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "QUYOSH MASOFASI" : "SOLAR RADIUS"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  26,000
                  <span className="text-xs text-slate-400 ml-1">
                    {language === "uz" ? "y.y." : "ly"}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "GALAKTIK TEZLIK" : "ORBIT SPEED"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  230
                  <span className="text-xs text-slate-400 ml-1">km/s</span>
                </div>
              </div>
            </div>
          )}

          {simMode === "black_hole" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "MASSA" : "MASS"}
                </div>
                <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5">
                  {blackHoleMassSolar >= 1e6
                    ? blackHoleMassSolar.toExponential(1)
                    : blackHoleMassSolar}
                  <span className="text-xs text-slate-400 ml-1">M☉</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "SHVARTSSHILD R_s" : "SCHWARZSCHILD R_s"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {schwarzschildKm >= 1e6
                    ? (schwarzschildKm / 1e6).toFixed(1) + "M"
                    : schwarzschildKm.toFixed(0)}
                  <span className="text-xs text-slate-400 ml-1">km</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "FOTON SFERASI" : "PHOTON SPHERE"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  1.5 × R_s
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "TENGLAMA" : "EQUATION"}
                </div>
                <div className="text-sm font-mono text-amber-300 mt-1">R_s = 2GM / c²</div>
              </div>
            </div>
          )}

          {simMode === "hr_diagram" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "SPEKTR SINFI" : "SPECTRAL CLASS"}
                </div>
                <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5">
                  {stellarStats.spectral}-Type
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "HARORAT" : "TEMP"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {stellarStats.temp.toLocaleString()}
                  <span className="text-xs text-slate-400 ml-1">K</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "YORQINLIK" : "LUMINOSITY"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {stellarStats.lum >= 100
                    ? stellarStats.lum.toExponential(1)
                    : stellarStats.lum.toFixed(2)}
                  <span className="text-xs text-slate-400 ml-1">L☉</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "UMR DAVRI" : "LIFESPAN"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {stellarStats.lifetimeGyr >= 1
                    ? stellarStats.lifetimeGyr.toFixed(1)
                    : (stellarStats.lifetimeGyr * 1000).toFixed(0)}
                  <span className="text-xs text-slate-400 ml-1">
                    {stellarStats.lifetimeGyr >= 1 ? "Gyr" : "Myr"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {simMode === "exoplanet_transit" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "TRANZIT CHUQURLIGI" : "TRANSIT DEPTH"}
                </div>
                <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5">
                  {transitDepthPct.toFixed(4)}
                  <span className="text-xs text-slate-400 ml-1">%</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "PPM KO'RSATKICH" : "DEPTH (PPM)"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {Math.round(transitDepthPct * 10000).toLocaleString()}
                  <span className="text-xs text-slate-400 ml-1">ppm</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "SAYYORA TURI" : "PLANET CLASS"}
                </div>
                <div className="text-sm font-semibold text-slate-100 mt-1">
                  {planetRadiusEarth < 1.6
                    ? language === "uz"
                      ? "Toshli (Yer turi)"
                      : "Rocky Terrestrial"
                    : planetRadiusEarth < 4
                    ? language === "uz"
                      ? "Super-Yer / Mini-Neptun"
                      : "Super-Earth"
                    : language === "uz"
                    ? "Gaz giganti"
                    : "Gas Giant"}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "FORMULA" : "FORMULA"}
                </div>
                <div className="text-sm font-mono text-amber-300 mt-1">ΔF = (R_p / R_*)²</div>
              </div>
            </div>
          )}

          {simMode === "moon_phases" && (
            <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "BURCHAK" : "PHASE ANGLE"}
                </div>
                <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5">
                  {Math.round(moonAngleDeg)}°
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "YORITILISH" : "ILLUMINATION"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  {Math.round(((1 - Math.cos((moonAngleDeg * Math.PI) / 180)) / 2) * 100)}
                  <span className="text-xs text-slate-400 ml-1">%</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "SINODIK DAVR" : "SYNODIC PERIOD"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  29.53
                  <span className="text-xs text-slate-400 ml-1">
                    {language === "uz" ? "kun" : "d"}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {language === "uz" ? "OG'ISH" : "INCLINATION"}
                </div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5">
                  5.14°
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right AI Tutor, Curriculum & Quiz Panel */}
        <aside className="lg:col-span-5 flex flex-col rounded-lg border border-slate-800 bg-[#0B0F17] overflow-hidden h-[620px] lg:h-[750px]">
          <div className="px-3 py-2 border-b border-slate-800 bg-[#0F141F] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded bg-[#07090E] border border-slate-800 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setRightTab("tutor")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === "tutor"
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{language === "uz" ? "AI Ustoz" : "AI Mentor"}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("lessons")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === "lessons"
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{language === "uz" ? "Darsliklar" : "Lessons"}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("encyclopedia")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === "encyclopedia"
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Library className="w-3.5 h-3.5" />
                <span>{language === "uz" ? "Ensiklopediya" : "Atlas"}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("quiz")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rightTab === "quiz"
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>{language === "uz" ? "Viktorina" : "Quiz"}</span>
              </button>
            </div>

            <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span className="truncate max-w-[110px]">{activeTopicHint}</span>
            </div>
          </div>

          {rightTab === "tutor" && (
            <TutorPanel
              language={language}
              messages={messages}
              setMessages={setMessages}
              isStreaming={isStreaming}
              setIsStreaming={setIsStreaming}
              simulationContext={{
                mode: simMode,
                selectedBodyId: selectedBody.id,
                selectedBodyName: selectedBody.name[language],
                moonAngleDeg,
                stellarMassSolar,
                planetRadiusEarth,
                orbitalPeriodDays,
                timeScale,
                blackHoleMassSolar,
              }}
              onApplySimAction={handleApplySimAction}
              onCaptureCanvas={handleCaptureCanvas}
              pendingPrompt={pendingPrompt}
              onClearPendingPrompt={() => setPendingPrompt(null)}
              inputRef={tutorInputRef}
            />
          )}

          {rightTab === "lessons" && (
            <LessonsPanel
              language={language}
              completedIds={completedLessons}
              onToggleComplete={handleToggleLessonComplete}
              onLaunchLessonSim={handleLaunchLessonSim}
              onAskTutorLesson={handleAskTutorLesson}
            />
          )}

          {rightTab === "encyclopedia" && (
            <EncyclopediaPanel
              language={language}
              onJumpTo3D={(mode, bodyId) => {
                setSimMode(mode);
                if (bodyId) setSelectedBodyId(bodyId);
              }}
              onAskTutor={(prompt) => {
                setRightTab("tutor");
                setPendingPrompt(prompt);
              }}
            />
          )}

          {rightTab === "quiz" && (
            <QuizPanel
              language={language}
              activeTopicHint={activeTopicHint}
              bestScore={bestScore}
              onRecordScore={handleRecordQuizScore}
            />
          )}
        </aside>
      </main>
    </div>
  );
}
