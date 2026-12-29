import * as z from "zod";

export const MAX_TRANSCRIPT_LENGTH = 20_000;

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

export const meetingSummarySchema = z.object({
  summary: z.string().trim().min(1),
  tasks: z.array(meetingTaskSchema),
});

export type MeetingTask = z.infer<typeof meetingTaskSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;

export type ApiErrorBody = {
  error: string;
};
