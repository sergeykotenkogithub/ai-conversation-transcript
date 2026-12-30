import {
  hasTranscriptLetters,
  MAX_TRANSCRIPT_LENGTH,
  summarizeRequestSchema,
} from "@/lib/schema";
import {
  SummarizeError,
  summarizeMeeting,
  unusableWithoutLetters,
} from "@/lib/summarize";

export const maxDuration = 60;

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Некорректный запрос. Отправьте текст встречи ещё раз." },
      { status: 400 },
    );
  }

  const parsed = summarizeRequestSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: "Нужно передать текст встречи." },
      { status: 400 },
    );
  }

  const transcript = parsed.data.transcript.trim();

  if (!transcript) {
    return Response.json(
      { error: "Введите текст встречи — поле пустое." },
      { status: 400 },
    );
  }

  if (transcript.length > MAX_TRANSCRIPT_LENGTH) {
    return Response.json(
      {
        error: `Текст слишком длинный. Сократите расшифровку до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов.`,
      },
      { status: 413 },
    );
  }

  if (!hasTranscriptLetters(transcript)) {
    return Response.json(unusableWithoutLetters());
  }

  try {
    const result = await summarizeMeeting(transcript);
    return Response.json(result);
  } catch (error) {
    if (error instanceof SummarizeError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    console.error("Unexpected summarize error", error);
    return Response.json(
      {
        error:
          "Во время обработки произошла ошибка. Текст сохранён — можно повторить запрос.",
      },
      { status: 500 },
    );
  }
}
