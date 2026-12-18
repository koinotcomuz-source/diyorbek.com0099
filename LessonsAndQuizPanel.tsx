import React, { useState } from "react";
import {
  ASTRONOMY_LESSONS,
  type AstronomyLesson,
  type Language,
} from "../data/astronomyData";
import { Play, MessageSquare, CheckCircle2, RefreshCw, Compass } from "lucide-react";

interface LessonsPanelProps {
  language: Language;
  completedIds: string[];
  onToggleComplete: (id: string) => void;
  onLaunchLessonSim: (lesson: AstronomyLesson) => void;
  onAskTutorLesson: (lesson: AstronomyLesson) => void;
}

export const LessonsPanel: React.FC<LessonsPanelProps> = ({
  language,
  completedIds,
  onToggleComplete,
  onLaunchLessonSim,
  onAskTutorLesson,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800/80">
        <span>
          {language === "uz" ? "Tizimli astronomiya dasturi" : "Structured Astronomy Curriculum"}
        </span>
        <span className="font-mono text-cyan-400">
          {completedIds.length}/{ASTRONOMY_LESSONS.length}{" "}
          {language === "uz" ? "tugallandi" : "completed"}
        </span>
      </div>

      {ASTRONOMY_LESSONS.map((lesson) => {
        const done = completedIds.includes(lesson.id);
        return (
          <article
            key={lesson.id}
            className="rounded-lg border border-slate-800 bg-[#0F141F] overflow-hidden"
          >
            {lesson.image && (
              <div className="relative h-32 w-full bg-gradient-to-br from-slate-900 to-[#07090E] overflow-hidden">
                <img
                  src={lesson.image}
                  alt={lesson.title[language]}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F141F] via-transparent to-transparent" />
              </div>
            )}

            <div className="p-4 space-y-3">
              {/* Quiet metadata line without pill wrappers */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                  <span className="text-cyan-400">{lesson.number}.</span>
                  <span>{lesson.level[language]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lesson.durationMin} min</span>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleComplete(lesson.id)}
                  className={`inline-flex items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    done ? "text-emerald-400" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {done
                      ? language === "uz"
                        ? "O'zlashtirildi"
                        : "Completed"
                      : language === "uz"
                      ? "Belgilash"
                      : "Mark done"}
                  </span>
                </button>
              </div>

              <div>
                <h3 className="text-base font-semibold text-slate-100 font-display">
                  {lesson.title[language]}
                </h3>
                <p className="text-xs text-slate-400 mt-1">{lesson.subtitle[language]}</p>
              </div>

              <div className="px-3 py-2 rounded bg-[#07090E] border border-slate-800/80 flex items-center justify-between gap-3">
                <code className="text-xs font-mono text-amber-300">{lesson.formula}</code>
                <span className="text-[11px] text-slate-400 text-right">
                  {lesson.formulaLabel[language]}
                </span>
              </div>

              <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                {lesson.concepts[language].map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>

              <div className="pt-1 flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onLaunchLessonSim(lesson)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{language === "uz" ? "Simulyatsiyada ochish" : "Open Simulation"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAskTutorLesson(lesson)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{language === "uz" ? "AI Ustozdan dars olish" : "Learn with AI Mentor"}</span>
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface QuizPanelProps {
  language: Language;
  activeTopicHint: string;
  bestScore: number;
  onRecordScore: (score: number, total: number) => void;
}

export const QuizPanel: React.FC<QuizPanelProps> = ({
  language,
  activeTopicHint,
  bestScore,
  onRecordScore,
}) => {
  const [topic, setTopic] = useState(activeTopicHint);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState<string>("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const presetTopics =
    language === "uz"
      ? [
          "Quyosh tizimi va Kepler qonunlari",
          "Oy fazalari va Tutilishlar",
          "Yulduzlar evolyutsiyasi va G-R diagrammasi",
          "Qora tuynuklar va Nisbiylik",
          "Ekzosayyoralar va Kosmologiya",
        ]
      : [
          "Solar System & Kepler's Laws",
          "Lunar Phases & Eclipses",
          "Stellar Evolution & H-R Diagram",
          "Black Holes & Relativity",
          "Exoplanets & Cosmology",
        ];

  const generateQuiz = async (chosenTopic?: string) => {
    setLoading(true);
    setError(null);
    setAnswers({});
    try {
      const res = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: chosenTopic || topic || activeTopicHint,
          difficulty,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quiz yaratishda xatolik");
      setQuizTitle(data.title || chosenTopic || topic);
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik yuz berdi");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (qIdx: number, optIdx: number) => {
    if (answers[qIdx] !== undefined) return;
    const next = { ...answers, [qIdx]: optIdx };
    setAnswers(next);
    if (Object.keys(next).length === questions.length && questions.length > 0) {
      const correctCount = questions.reduce(
        (acc, q, idx) => (next[idx] === q.correctIndex ? acc + 1 : acc),
        0
      );
      onRecordScore(correctCount, questions.length);
    }
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.reduce(
    (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {/* Controls */}
      <div className="rounded-lg border border-slate-800 bg-[#0F141F] p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{language === "uz" ? "Moslashuvchan AI Viktorina" : "Adaptive AI Quiz"}</span>
          <span className="font-mono text-emerald-400">
            {language === "uz" ? "Eng yaxshi natija:" : "Best score:"} {bestScore}%
          </span>
        </div>

        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={language === "uz" ? "Mavzuni kiriting..." : "Enter astronomy topic..."}
          className="w-full rounded border border-slate-800 bg-[#07090E] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/70"
        />

        <div className="flex items-center gap-1.5 flex-wrap">
          {presetTopics.map((pt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setTopic(pt);
                void generateQuiz(pt);
              }}
              className="px-2 py-1 rounded bg-[#07090E] border border-slate-800 hover:border-cyan-500/50 text-[11px] text-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              {pt}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 rounded bg-[#07090E] border border-slate-800">
            {(["easy", "medium", "hard"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficulty(lvl)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  difficulty === lvl
                    ? "bg-slate-800 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {lvl === "easy"
                  ? language === "uz"
                    ? "Oson"
                    : "Easy"
                  : lvl === "medium"
                  ? language === "uz"
                    ? "O'rta"
                    : "Medium"
                  : language === "uz"
                  ? "Qiyin"
                  : "Hard"}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void generateQuiz()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>
              {loading
                ? language === "uz"
                  ? "Tuzilmoqda..."
                  : "Generating..."
                : language === "uz"
                ? "Test yaratish"
                : "Generate Quiz"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {questions.length === 0 && !loading && (
        <div className="rounded-lg border border-slate-800/80 bg-[#0F141F]/60 p-6 text-center space-y-2">
          <Compass className="w-7 h-7 text-cyan-400 mx-auto" />
          <p className="text-sm font-medium text-slate-200">
            {language === "uz"
              ? "Bilimingizni tekshirishga tayyormisiz?"
              : "Ready to test your astrophysics knowledge?"}
          </p>
          <p className="text-xs text-slate-400">
            {language === "uz"
              ? "Mavzuni tanlang va «Test yaratish» tugmasini bosing — AI soniyalar ichida 4 ta savol tayyorlaydi."
              : "Pick a topic above and generate a 4-question diagnostic quiz in seconds."}
          </p>
        </div>
      )}

      {questions.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-slate-100 text-sm">{quizTitle}</span>
            <span className="font-mono text-cyan-400">
              {correctCount}/{questions.length} {language === "uz" ? "to'g'ri" : "correct"}
            </span>
          </div>

          {questions.map((q, qIdx) => {
            const picked = answers[qIdx];
            const isAnswered = picked !== undefined;
            return (
              <div
                key={qIdx}
                className="rounded-lg border border-slate-800 bg-[#0F141F] p-3.5 space-y-2.5"
              >
                <p className="text-sm font-medium text-slate-100 leading-snug">
                  <span className="font-mono text-cyan-400 mr-1.5">0{qIdx + 1}.</span>
                  {q.question}
                </p>

                <div className="space-y-1.5">
                  {q.options.map((opt, oIdx) => {
                    const isCorrect = oIdx === q.correctIndex;
                    const isPicked = oIdx === picked;
                    let cls =
                      "border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600";
                    if (isAnswered) {
                      if (isCorrect) {
                        cls = "border-emerald-500/60 bg-emerald-950/35 text-emerald-200";
                      } else if (isPicked) {
                        cls = "border-rose-500/60 bg-rose-950/35 text-rose-200";
                      } else {
                        cls = "border-slate-800/60 bg-[#07090E]/60 text-slate-500";
                      }
                    }
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectOption(qIdx, oIdx)}
                        className={`w-full text-left px-3 py-2 rounded border text-xs transition-colors flex items-center justify-between gap-2 ${cls}`}
                      >
                        <span>{opt}</span>
                        {isAnswered && isCorrect && (
                          <span className="font-mono text-[11px] text-emerald-400 shrink-0">
                            ✓ {language === "uz" ? "To'g'ri" : "Correct"}
                          </span>
                        )}
                        {isAnswered && isPicked && !isCorrect && (
                          <span className="font-mono text-[11px] text-rose-400 shrink-0">
                            ✕ {language === "uz" ? "Xato" : "Incorrect"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {isAnswered && (
                  <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-300 leading-relaxed">
                    <span className="font-semibold text-cyan-300 mr-1">
                      {language === "uz" ? "Ilmiy izoh:" : "Explanation:"}
                    </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}

          {answeredCount === questions.length && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-3.5 flex items-center justify-between">
              <div className="text-xs text-slate-200">
                <span className="font-semibold">
                  {language === "uz" ? "Yakuniy natija:" : "Final Score:"}
                </span>{" "}
                <span className="font-mono text-cyan-300">
                  {Math.round((correctCount / questions.length) * 100)}%
                </span>
              </div>
              <button
                type="button"
                onClick={() => void generateQuiz()}
                className="px-3 py-1.5 rounded bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors"
              >
                {language === "uz" ? "Yangi test" : "Next Quiz"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
