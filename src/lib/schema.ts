import * as z from "zod";

export const MAX_TRANSCRIPT_LENGTH = 20_000;

export const UNUSABLE_GARBAGE_REASON =
  "В этом тексте нет расшифровки встречи. Вставьте разговор или заметки созвона.";

export const UNUSABLE_NOT_MEETING_REASON =
  "Этот текст не похож на расшифровку встречи, поэтому сводку составить нельзя.";

export const summarizeRequestSchema = z.object({
  transcript: z.string(),
});

const optionalText = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (typeof value !== "string") {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

export const meetingTaskSchema = z.object({
  action: z.string().trim().min(1),
  assignee: optionalText,
  deadline: optionalText,
});

export const usableMeetingSchema = z.object({
  usable: z.literal(true),
  summary: z.string().trim().min(1),
  tasks: z.array(meetingTaskSchema),
});

export const unusableMeetingSchema = z.object({
  usable: z.literal(false),
  reason: z.string().trim().min(1),
});

export const summarizeResponseSchema = z.discriminatedUnion("usable", [
  usableMeetingSchema,
  unusableMeetingSchema,
]);

export const meetingSummarySchema = z.object({
  summary: z.string().trim().min(1),
  tasks: z.array(meetingTaskSchema),
});

const optionalBoolean = z
  .union([z.boolean(), z.literal("true"), z.literal("false"), z.null()])
  .optional()
  .transform((value) => {
    if (value === true || value === "true") {
      return true;
    }
    if (value === false || value === "false") {
      return false;
    }
    return undefined;
  });

export const modelMeetingResponseSchema = z.object({
  usable: optionalBoolean,
  summary: z.string().optional(),
  tasks: z.array(meetingTaskSchema).optional(),
  reason: z.string().optional(),
});

export type MeetingTask = z.infer<typeof meetingTaskSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;
export type UsableMeeting = z.infer<typeof usableMeetingSchema>;
export type UnusableMeeting = z.infer<typeof unusableMeetingSchema>;
export type SummarizeResponse = z.infer<typeof summarizeResponseSchema>;

export type ApiErrorBody = {
  error: string;
};

const LETTER_PATTERN = /[A-Za-zА-Яа-яЁё]/;

export function hasTranscriptLetters(text: string): boolean {
  return LETTER_PATTERN.test(text);
}
