import OpenAI from "openai";
import { extractJsonObject } from "@/lib/extract-json";
import { buildUserPrompt, SYSTEM_PROMPT } from "@/lib/prompt";
import {
  hasTranscriptLetters,
  meetingSummarySchema,
  modelMeetingResponseSchema,
  UNUSABLE_GARBAGE_REASON,
  UNUSABLE_NOT_MEETING_REASON,
  type SummarizeResponse,
} from "@/lib/schema";

export class SummarizeError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SummarizeError";
  }
}

function isOpenRouterKey(apiKey: string): boolean {
  return apiKey.startsWith("sk-or-");
}

function getProviderConfig() {
  const apiKey = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new SummarizeError(
      "На сервере не настроен ключ языковой модели. Добавьте OPENAI_API_KEY и перезапустите приложение.",
      500,
    );
  }

  const openRouter = isOpenRouterKey(apiKey);

  return {
    apiKey,
    baseURL:
      process.env.OPENAI_BASE_URL ||
      (openRouter ? "https://openrouter.ai/api/v1" : undefined),
    model:
      process.env.OPENAI_MODEL || (openRouter ? "openai/gpt-4o" : "gpt-4o"),
  };
}

function getClient(): OpenAI {
  const { apiKey, baseURL } = getProviderConfig();

  return new OpenAI({
    apiKey,
    baseURL,
  });
}

const UNUSABLE_SUMMARY_PATTERN =
  /(does not contain any meaningful|no meaningful content|not (a |an )?(meeting|transcript)|cannot (summarize|be summarized)|не содержит (никакого )?(осмысленн|полезн)|нет (осмысленн|полезн).{0,40}(содержан|обсужден)|не (является|похож).{0,40}(встреч|расшифровк)|невозможно составить сводк)/i;

function looksLikeUnusableSummary(summary: string): boolean {
  return UNUSABLE_SUMMARY_PATTERN.test(summary);
}

function russianReason(reason: string, fallback: string): string {
  return /[А-Яа-яЁё]/.test(reason) ? reason : fallback;
}

function unusableResult(reason: string): SummarizeResponse {
  return {
    usable: false,
    reason,
  };
}

export function unusableWithoutLetters(): SummarizeResponse {
  return unusableResult(UNUSABLE_GARBAGE_REASON);
}

export async function summarizeMeeting(
  transcript: string,
): Promise<SummarizeResponse> {
  if (!hasTranscriptLetters(transcript)) {
    return unusableWithoutLetters();
  }

  const client = getClient();
  const { model } = getProviderConfig();

  let content: string | null | undefined;

  try {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(transcript) },
      ],
    });

    content = completion.choices[0]?.message?.content;
  } catch (error) {
    console.error("LLM request failed", error);
    throw new SummarizeError(
      "Не удалось получить ответ от языковой модели. Проверьте ключ API и попробуйте ещё раз.",
      502,
    );
  }

  if (!content) {
    throw new SummarizeError(
      "Модель вернула пустой ответ. Попробуйте обработать текст ещё раз.",
      502,
    );
  }

  try {
    const parsed = modelMeetingResponseSchema.parse(extractJsonObject(content));
    const reason = parsed.reason?.trim() ?? "";
    const summary = parsed.summary?.trim() ?? "";
    const tasks = (parsed.tasks ?? []).filter((task) => task.action.length > 0);

    if (parsed.usable === false) {
      return unusableResult(
        russianReason(reason, UNUSABLE_NOT_MEETING_REASON),
      );
    }

    if (summary.length > 0 && looksLikeUnusableSummary(summary)) {
      return unusableResult(UNUSABLE_NOT_MEETING_REASON);
    }

    const usable = meetingSummarySchema.parse({
      summary,
      tasks,
    });

    return {
      usable: true,
      summary: usable.summary,
      tasks: usable.tasks,
    };
  } catch (error) {
    console.error("Failed to parse model response", error);
    throw new SummarizeError(
      "Не удалось разобрать ответ модели. Попробуйте обработать текст ещё раз.",
      502,
    );
  }
}
