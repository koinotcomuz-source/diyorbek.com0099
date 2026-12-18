import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

interface SimulationContext {
  mode: "solar_system" | "milky_way" | "black_hole" | "moon_phases" | "hr_diagram" | "exoplanet_transit";
  selectedBodyId?: string;
  selectedBodyName?: string;
  moonAngleDeg?: number;
  stellarMassSolar?: number;
  planetRadiusEarth?: number;
  orbitalPeriodDays?: number;
  timeScale?: number;
  blackHoleMassSolar?: number;
}

interface TutorStreamRequest {
  message: string;
  history?: ChatTurn[];
  simulationContext?: SimulationContext;
  language?: "uz" | "en";
  imageBase64?: string;
  imageMimeType?: string;
  deepSearch?: boolean;
}

function buildTutorSystemInstruction(
  language: "uz" | "en",
  simContext?: SimulationContext
): string {
  const simSummary = simContext
    ? `Current interactive 3D observatory state:
- Active Simulation Mode: ${simContext.mode}
- Selected Celestial Body: ${simContext.selectedBodyName || simContext.selectedBodyId || "none"}
- Moon Phase Angle: ${simContext.moonAngleDeg ?? 0}°
- Stellar Mass (H-R Lab): ${simContext.stellarMassSolar ?? 1.0} M☉
- Black Hole Mass: ${simContext.blackHoleMassSolar ?? 4300000} M☉
- Exoplanet Radius: ${simContext.planetRadiusEarth ?? 1.5} R⊕, Period: ${simContext.orbitalPeriodDays ?? 12} days`
    : "No active simulation telemetry.";

  const actionGuide = `
If the student asks to see, focus on, or demonstrate a specific celestial body or 3D simulation mode, you may append ONE machine-readable directive at the very end of your response on a new line in this exact format:
[[SIM_ACTION:{"mode":"solar_system","bodyId":"mars"}]]
Valid modes: "solar_system", "milky_way", "black_hole", "moon_phases", "hr_diagram", "exoplanet_transit".
Valid solar_system bodyIds: "sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune".
For moon_phases you may also include "moonAngleDeg" (0-360), e.g. [[SIM_ACTION:{"mode":"moon_phases","moonAngleDeg":180}]].
For hr_diagram you may include "stellarMassSolar" (0.2-40), e.g. [[SIM_ACTION:{"mode":"hr_diagram","stellarMassSolar":15}]].
For exoplanet_transit you may include "planetRadiusEarth" (0.5-15), e.g. [[SIM_ACTION:{"mode":"exoplanet_transit","planetRadiusEarth":11}]].
Only emit [[SIM_ACTION:...]] when changing the view genuinely helps the lesson.`;

  if (language === "en") {
    return `You are an expert, inspiring Astronomy & Astrophysics Professor at Koinot Akademiyasi.
Your goal is to teach astronomy clearly, accurately, and engagingly, adapting to the student's level.
- Be scientifically rigorous yet intuitive: use concrete analogies, exact physical units (AU, K, km/s, M☉, parsecs), and clear formulas where helpful (e.g., Kepler's 3rd Law T^2 = a^3, Schwarzschild radius R_s = 2GM/c^2).
- Keep explanations crisp, structured with short headings or bullet points, and end most teaching responses with a brief thought-provoking follow-up question or suggested experiment in the simulator.
- Never claim to be an AI language model; speak naturally as an astronomy mentor.
${simSummary}
${actionGuide}`;
  }

  return `Sen "Koinot Akademiyasi"ning tajribali, zukko va ilhomlantiruvchi Astronomiya va Astrofizika professorisan.
Vazifang: o'quvchiga astronomiyani o'zbek tilida (aniq, ravon va ilmiy jihatdan mukammal) o'rgatish.
Qoidalar:
1. Ilmiy aniqlik va tushunarlilik: murakkab kosmik hodisalarni (Kepler qonunlari, G-R diagrammasi, qora tuynuklar, ekzosayyoralar tranziti, Oy fazalari, Katta Portlash) hayotiy o'xshatishlar, aniq birliklar (a.b., K, km/s, M☉, yorug'lik yili) va kerakli joyda sodda formulalar bilan tushuntir.
2. Tuzilma: javobingni qisqa bo'limlar va lo'nda bandlar bilan tartibla, ortiqcha cho'zma, tez va foydali javob ber.
3. Interaktivlik: o'quvchi hozir ko'rib turgan simulyatsiyaga bog'lab tushuntir va javob oxirida bitta qiziqarli savol yoki simulyatsiyada sinab ko'rish uchun vazifa taklif qil.
4. O'zbek tilidagi astronomik atamalarni to'g'ri ishlat (masalan: astronomik birlik, ekliptika, spektral sinf, hodisalar gorizonti, qizil siljish).
${simSummary}
${actionGuide}`;
}

function getReadableGeminiError(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; message?: string };
  const msg = errObj?.message || "Unknown Gemini API error";
  const status = typeof errObj?.status === "number" ? errObj.status : 500;

  if (status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "API kaliti tekshiruvi muvaffaqiyatsiz bo'ldi. Settings > Secrets bo'limida GEMINI_API_KEY sozlanganligini tekshiring.",
    };
  }
  if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "So'rovlar limiti vaqtincha tugadi. Biroz kutib qayta urinib ko'ring.",
    };
  }
  return { status, message: msg };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Streaming Astronomy Tutor Endpoint (SSE)
  app.post("/api/tutor/stream", async (req: Request, res: Response) => {
    const body = req.body as TutorStreamRequest;
    const message = (body.message || "").trim();
    const language = body.language === "en" ? "en" : "uz";

    if (!message && !body.imageBase64) {
      res.status(400).json({ error: "Xabar matni yoki rasm yuborilishi shart." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY topilmadi. Settings > Secrets bo'limida API kalitini sozlang.",
      });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const systemInstruction = buildTutorSystemInstruction(language, body.simulationContext);
      const historyTurns = Array.isArray(body.history) ? body.history.slice(-10) : [];

      const inputSteps: Array<
        | { type: "user_input"; content: Array<{ type: "text"; text: string } | { type: "image"; mime_type: string; data: string }> }
        | { type: "model_output"; content: Array<{ type: "text"; text: string }> }
      > = [];

      for (const turn of historyTurns) {
        if (!turn.text?.trim()) continue;
        if (turn.role === "user") {
          inputSteps.push({
            type: "user_input",
            content: [{ type: "text", text: turn.text }],
          });
        } else {
          inputSteps.push({
            type: "model_output",
            content: [{ type: "text", text: turn.text }],
          });
        }
      }

      const currentUserContent: Array<
        { type: "text"; text: string } | { type: "image"; mime_type: string; data: string }
      > = [];

      if (body.imageBase64 && body.imageMimeType) {
        const cleanBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/, "");
        currentUserContent.push({
          type: "image",
          mime_type: body.imageMimeType,
          data: cleanBase64,
        });
      }

      currentUserContent.push({
        type: "text",
        text: message || (language === "uz" ? "Ushbu astronomik tasvirni tahlil qil." : "Analyze this astronomical image."),
      });

      inputSteps.push({
        type: "user_input",
        content: currentUserContent,
      });

      const useSearch = Boolean(body.deepSearch);

      const stream = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputSteps,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: useSearch ? "medium" : "low",
        },
        ...(useSearch ? { tools: [{ type: "google_search" as const }] } : {}),
        stream: true,
        store: false,
      });

      const sources: Array<{ url: string; title?: string }> = [];

      for await (const event of stream) {
        if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
          sendEvent({ type: "delta", text: event.delta.text });
        } else if (event.event_type === "interaction.completed") {
          for (const step of event.interaction.steps ?? []) {
            if (step.type === "model_output") {
              for (const block of step.content ?? []) {
                if (block.type === "text") {
                  for (const ann of block.annotations ?? []) {
                    if (ann.type === "url_citation" && ann.url) {
                      if (!sources.some((s) => s.url === ann.url)) {
                        sources.push({ url: ann.url, title: ann.title });
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      if (sources.length > 0) {
        sendEvent({ type: "sources", sources });
      }
      sendEvent({ type: "done" });
      res.end();
    } catch (err) {
      const parsed = getReadableGeminiError(err);
      sendEvent({ type: "error", error: parsed.message });
      res.end();
    }
  });

  // Fast Structured Quiz Generation Endpoint
  app.post("/api/quiz/generate", async (req: Request, res: Response) => {
    const { topic, difficulty = "medium", language = "uz" } = req.body as {
      topic?: string;
      difficulty?: "easy" | "medium" | "hard";
      language?: "uz" | "en";
    };

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY topilmadi. Settings > Secrets bo'limida API kalitini sozlang.",
      });
      return;
    }

    const chosenTopic = topic || (language === "uz" ? "Quyosh tizimi va Astrofizika" : "Solar System & Astrophysics");
    const prompt =
      language === "en"
        ? `Create 4 insightful astronomy multiple-choice questions about "${chosenTopic}" at "${difficulty}" difficulty. Each question must have 4 options, 1 correct index (0-3), and a crisp scientific explanation.`
        : `"${chosenTopic}" mavzusida "${difficulty}" darajadagi 4 ta sifatli astronomiya test savolini o'zbek tilida tuz. Har bir savolning 4 ta javob varianti, to'g'ri javob indeksi (0-3) va qisqa ilmiy izohi bo'lsin.`;

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        system_instruction:
          language === "en"
            ? "You are an astronomy curriculum designer. Output valid JSON strictly matching the requested schema."
            : "Sen astronomiya fani o'qituvchisisian. Javobni faqat so'ralgan JSON sxemasida va aniq o'zbek tilida qaytar.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "Short quiz title" },
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    question: { type: "string" },
                    options: {
                      type: "array",
                      items: { type: "string" },
                    },
                    correctIndex: { type: "integer" },
                    explanation: { type: "string" },
                  },
                  required: ["question", "options", "correctIndex", "explanation"],
                },
              },
            },
            required: ["title", "questions"],
          },
        },
      });

      const raw = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const parsed = getReadableGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Koinot Akademiyasi server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
