import OpenAI from "openai";
import { extractJsonObject } from "@/lib/extract-json";
import { buildUserPrompt, SYSTEM_PROMPT } from "@/lib/prompt";
import { meetingSummarySchema, type MeetingSummary } from "@/lib/schema";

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

export async function summarizeMeeting(
  transcript: string,
): Promise<MeetingSummary> {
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
    const parsed = meetingSummarySchema.parse(extractJsonObject(content));

    return {
      summary: parsed.summary,
      tasks: parsed.tasks.filter((task) => task.action.length > 0),
    };
  } catch (error) {
    console.error("Failed to parse model response", error);
    throw new SummarizeError(
      "Не удалось разобрать ответ модели. Попробуйте обработать текст ещё раз.",
      502,
    );
  }
}
