"use client";

import { FormEvent, KeyboardEvent, useMemo, useRef, useState } from "react";
import { highlightFacts } from "@/lib/highlight";
import { MAX_TRANSCRIPT_LENGTH, type MeetingSummary } from "@/lib/schema";
import { SAMPLE_TRANSCRIPTS } from "@/lib/samples";

type Status = "idle" | "loading" | "success" | "error";

export function MeetingWorkspace() {
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<MeetingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkedTasks, setCheckedTasks] = useState<Record<number, boolean>>({});
  const resultRef = useRef<HTMLElement>(null);

  const isLoading = status === "loading";
  const usage = Math.min(transcript.length / MAX_TRANSCRIPT_LENGTH, 1);

  const canSubmit = useMemo(
    () => !isLoading && transcript.length <= MAX_TRANSCRIPT_LENGTH,
    [isLoading, transcript.length],
  );

  function revealResult() {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function clearTranscript() {
    setTranscript("");
    setSelectedSampleId(null);
    setFieldError(null);
  }

  async function processTranscript() {
    const trimmed = transcript.trim();

    if (!trimmed) {
      setFieldError("Введите текст встречи — без него сводку составить нельзя.");
      setError(null);
      return;
    }

    if (trimmed.length > MAX_TRANSCRIPT_LENGTH) {
      setFieldError(
        `Текст слишком длинный. Сократите его до ${MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")} символов.`,
      );
      return;
    }

    setFieldError(null);
    setError(null);
    setCopiedKey(null);
    setCheckedTasks({});
    setStatus("loading");
    revealResult();

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: trimmed }),
      });

      const payload = (await response.json()) as MeetingSummary & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          payload.error ||
            "Не получилось обработать встречу. Попробуйте ещё раз.",
        );
      }

      setResult({
        summary: payload.summary,
        tasks: payload.tasks ?? [],
      });
      setStatus("success");
      revealResult();
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : "Сеть недоступна. Проверьте соединение и повторите запрос.";

      setError(message);
      setStatus("error");
      revealResult();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void processTranscript();
  }

  function handleTranscriptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void processTranscript();
    }
  }

  async function copyText(key: string, text: string) {
    const copiedOk = await writeClipboard(text);
    setCopiedKey(copiedOk ? key : `${key}-failed`);
  }

  function buildSummaryText(summary: MeetingSummary) {
    return summary.summary;
  }

  function buildTasksText(summary: MeetingSummary) {
    if (summary.tasks.length === 0) {
      return "На встрече задачи не обсуждали.";
    }

    return summary.tasks
      .map((task, index) => {
        const details = [
          task.assignee,
          task.deadline ? `срок: ${task.deadline}` : null,
        ]
          .filter(Boolean)
          .join(", ");

        return `${index + 1}. ${task.action}${details ? ` — ${details}` : ""}`;
      })
      .join("\n");
  }

  function buildAllText(summary: MeetingSummary) {
    return [
      "Резюме встречи",
      summary.summary,
      "",
      "Задачи",
      buildTasksText(summary),
    ].join("\n");
  }

  function downloadMarkdown(summary: MeetingSummary) {
    const blob = new Blob([buildAllText(summary)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "svodka.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="workspace">
      <section className="panel panel-input">
        <div className="panel-heading">
          <h1>Текст встречи</h1>
          <p>Вставьте расшифровку. Сроки и ответственные появятся только если их назвали.</p>
        </div>

        <div className="sample-toolbar">
          <span className="sample-label">Примеры:</span>
          <div className="sample-row" aria-label="Примеры текста">
            {SAMPLE_TRANSCRIPTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className={
                  selectedSampleId === sample.id ? "chip chip-active" : "chip"
                }
                aria-pressed={selectedSampleId === sample.id}
                onClick={() => {
                  setTranscript(sample.text);
                  setSelectedSampleId(sample.id);
                  setFieldError(null);
                }}
                disabled={isLoading}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <form className="input-form" onSubmit={handleSubmit} noValidate>
          <label className="sr-only" htmlFor="transcript">
            Расшифровка или заметки
          </label>
          <textarea
            id="transcript"
            name="transcript"
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              setSelectedSampleId(null);
              if (fieldError) {
                setFieldError(null);
              }
            }}
            onKeyDown={handleTranscriptKeyDown}
            placeholder="Например: Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму."
            disabled={isLoading}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={
              fieldError ? "transcript-error" : "transcript-hint"
            }
          />

          <div className="composer-meta">
            <div className="counter-block">
              <p id="transcript-hint" className="counter">
                {transcript.length.toLocaleString("ru-RU")} /{" "}
                {MAX_TRANSCRIPT_LENGTH.toLocaleString("ru-RU")}
              </p>
              <div className="progress" aria-hidden="true">
                <span style={{ width: `${usage * 100}%` }} />
              </div>
            </div>

            <div className="actions">
              <button
                type="button"
                className="text-button"
                onClick={clearTranscript}
                disabled={isLoading || transcript.length === 0}
              >
                <TrashIcon />
                Очистить
              </button>
              <button type="submit" className="primary" disabled={!canSubmit}>
                <SparkIcon />
                {isLoading ? "Собираем сводку…" : "Составить сводку"}
                <kbd>Ctrl + Enter</kbd>
              </button>
            </div>
          </div>

          {fieldError ? (
            <p id="transcript-error" className="field-error" role="alert">
              {fieldError}
            </p>
          ) : null}
        </form>
      </section>

      <section
        ref={resultRef}
        className="panel panel-result"
        aria-live="polite"
        aria-busy={isLoading}
      >
        <div className="panel-heading result-heading">
          <div>
            <h2>Результат</h2>
            <p>Резюме и задачи по фактам из текста.</p>
          </div>
          {status === "success" && result ? (
            <div className="result-tools">
              <button
                type="button"
                className="tool-button"
                onClick={() => void copyText("all", buildAllText(result))}
              >
                <CopyIcon />
                {copiedKey === "all"
                  ? "Скопировано"
                  : copiedKey === "all-failed"
                    ? "Не скопировалось"
                    : "Скопировать всё"}
              </button>
              <button
                type="button"
                className="tool-button"
                onClick={() => downloadMarkdown(result)}
              >
                <DownloadIcon />
                .md
              </button>
            </div>
          ) : null}
        </div>

        {status === "idle" ? <EmptyState /> : null}
        {status === "loading" ? <LoadingState /> : null}
        {status === "error" && error ? (
          <ErrorState message={error} onRetry={() => void processTranscript()} />
        ) : null}
        {status === "success" && result ? (
          <ResultState
            result={result}
            copiedKey={copiedKey}
            checkedTasks={checkedTasks}
            onToggleTask={(index) =>
              setCheckedTasks((current) => ({
                ...current,
                [index]: !current[index],
              }))
            }
            onCopySummary={() =>
              void copyText("summary", buildSummaryText(result))
            }
            onCopyTasks={() => void copyText("tasks", buildTasksText(result))}
          />
        ) : null}
      </section>
    </div>
  );
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();

    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
}

function EmptyState() {
  return (
    <div className="state-card">
      <div className="state-icon" aria-hidden="true">
        <SparkIcon />
      </div>
      <h3>Здесь появится сводка</h3>
      <p>
        После обработки вы увидите договорённости и список задач. Если поручений
        не было, мы скажем об этом прямо.
      </p>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="state-card loading-card" role="status">
      <div className="spinner" aria-hidden="true" />
      <h3>Читаем расшифровку</h3>
      <p>Собираем резюме и проверяем, какие задачи действительно прозвучали.</p>
      <div className="skeleton-stack" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="state-card error-card" role="alert">
      <h3>Не удалось обработать встречу</h3>
      <p>{message}</p>
      <p className="muted">Введённый текст остался на месте — можно повторить запрос.</p>
      <button type="button" className="primary" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}

function ResultState({
  result,
  copiedKey,
  checkedTasks,
  onToggleTask,
  onCopySummary,
  onCopyTasks,
}: {
  result: MeetingSummary;
  copiedKey: string | null;
  checkedTasks: Record<number, boolean>;
  onToggleTask: (index: number) => void;
  onCopySummary: () => void;
  onCopyTasks: () => void;
}) {
  return (
    <div className="result-stack">
      <article className="result-block">
        <div className="block-heading">
          <p className="eyebrow">Резюме встречи</p>
          <button type="button" className="text-button" onClick={onCopySummary}>
            <CopyIcon />
            {copiedKey === "summary" ? "Скопировано" : "Скопировать"}
          </button>
        </div>
        <p className="summary-text">{highlightFacts(result.summary)}</p>
      </article>

      <article className="result-block">
        <div className="block-heading">
          <p className="eyebrow">Задачи</p>
          <button type="button" className="text-button" onClick={onCopyTasks}>
            <CopyIcon />
            {copiedKey === "tasks" ? "Скопировано" : "Скопировать"}
          </button>
        </div>
        {result.tasks.length === 0 ? (
          <div className="empty-tasks">
            <span className="empty-check" aria-hidden="true">
              <CheckIcon />
            </span>
            <p>На встрече задачи не обсуждали.</p>
          </div>
        ) : (
          <ul className="task-list">
            {result.tasks.map((task, index) => {
              const checked = Boolean(checkedTasks[index]);

              return (
                <li key={`${task.action}-${index}`} className={checked ? "is-done" : undefined}>
                  <label className="task-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleTask(index)}
                    />
                    <span className="sr-only">Отметить задачу: {task.action}</span>
                  </label>
                  <div>
                    <p className="task-action">{task.action}</p>
                    {task.assignee || task.deadline ? (
                      <p className="task-meta">
                        {task.assignee ? (
                          <span className="tag tag-person">
                            <span className="avatar" aria-hidden="true">
                              {task.assignee.slice(0, 1)}
                            </span>
                            {task.assignee}
                          </span>
                        ) : null}
                        {task.deadline ? (
                          <span className="tag tag-deadline">
                            <CalendarIcon />
                            {task.deadline}
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </article>
    </div>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M10 2.5 11.4 7 16 8.4 11.4 9.8 10 14.3 8.6 9.8 4 8.4 8.6 7 10 2.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M7 3.5h6M4.5 6h11M8 8.5v5M12 8.5v5M6 6l.6 9.2A1.5 1.5 0 0 0 8.1 16.5h3.8a1.5 1.5 0 0 0 1.5-1.3L14 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="7" y="7" width="8.5" height="8.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.5 13H5A1.5 1.5 0 0 1 3.5 11.5V5A1.5 1.5 0 0 1 5 3.5h6.5A1.5 1.5 0 0 1 13 5v.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3.5v9M6.5 9.5 10 13l3.5-3.5M4 16.5h12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4.5 10.5 8 14l7.5-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="3.5" y="4.5" width="13" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 8h13M7 3.5v2.5M13 3.5v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
