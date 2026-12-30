"use client";

import { FormEvent, KeyboardEvent, useMemo, useRef, useState } from "react";
import { highlightFacts } from "@/lib/highlight";
import {
  MAX_TRANSCRIPT_LENGTH,
  UNUSABLE_NOT_MEETING_REASON,
  type MeetingSummary,
  type MeetingTask,
  type SummarizeResponse,
} from "@/lib/schema";
import { SAMPLE_TRANSCRIPTS } from "@/lib/samples";

type Status = "idle" | "loading" | "success" | "warning" | "error";
type TaskView = "all" | "people";

const UNASSIGNED_LABEL = "не назначен";

export function MeetingWorkspace() {
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<MeetingSummary | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const [checkedTasks, setCheckedTasks] = useState<Record<number, boolean>>({});
  const [taskView, setTaskView] = useState<TaskView>("all");
  const resultRef = useRef<HTMLElement>(null);

  const isLoading = status === "loading";
  const usage = Math.min(transcript.length / MAX_TRANSCRIPT_LENGTH, 1);
  const overLimit = transcript.length > MAX_TRANSCRIPT_LENGTH;

  const canSubmit = useMemo(
    () => !isLoading && transcript.length <= MAX_TRANSCRIPT_LENGTH,
    [isLoading, transcript.length],
  );

  function revealResult() {
    if (window.matchMedia("(max-width: 900px)").matches) {
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      resultRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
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
    setWarning(null);
    setCopied(null);
    setCheckedTasks({});
    setTaskView("all");
    setStatus("loading");
    revealResult();

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: trimmed }),
      });

      const payload = (await response.json()) as SummarizeResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          russianErrorMessage(
            payload.error,
            "Не получилось обработать встречу. Попробуйте ещё раз.",
          ),
        );
      }

      if (payload.usable === false) {
        setResult(null);
        setWarning(payload.reason || UNUSABLE_NOT_MEETING_REASON);
        setStatus("warning");
        revealResult();
        return;
      }

      setResult({
        summary: payload.summary,
        tasks: payload.tasks ?? [],
      });
      setStatus("success");
      revealResult();
    } catch (caught) {
      setError(toUserErrorMessage(caught));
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

  async function copyMarkdown(summary: MeetingSummary) {
    const copiedOk = await writeClipboard(buildMarkdown(summary));
    setCopied(copiedOk ? "ok" : "fail");
  }

  return (
    <div className="workspace">
      <section className="panel panel-input">
        <div className="panel-heading">
          <h2>Текст встречи</h2>
          <p>Вставьте расшифровку. Сроки и ответственные появятся только если их назвали.</p>
        </div>

        <div className="sample-toolbar">
          <span className="sample-label">Примеры</span>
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
              <p
                id="transcript-hint"
                className={overLimit ? "counter is-over" : "counter"}
              >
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
                Очистить
              </button>
              <button type="submit" className="primary" disabled={!canSubmit}>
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
            <button
              type="button"
              className="tool-button"
              onClick={() => void copyMarkdown(result)}
            >
              {copied === "ok"
                ? "Скопировано"
                : copied === "fail"
                  ? "Не скопировалось"
                  : "Копировать в Markdown"}
            </button>
          ) : null}
        </div>

        <div className="result-body">
          {status === "idle" ? <EmptyState /> : null}
          {status === "loading" ? <LoadingState /> : null}
          {status === "error" && error ? (
            <ErrorState
              message={error}
              onRetry={() => void processTranscript()}
            />
          ) : null}
          {status === "warning" && warning ? (
            <WarningState message={warning} />
          ) : null}
          {status === "success" && result ? (
            <ResultState
              result={result}
              checkedTasks={checkedTasks}
              taskView={taskView}
              onTaskViewChange={setTaskView}
              onToggleTask={(index) =>
                setCheckedTasks((current) => ({
                  ...current,
                  [index]: !current[index],
                }))
              }
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}

const NETWORK_ERROR_MESSAGE =
  "Сеть недоступна. Проверьте соединение и повторите запрос.";
const GENERIC_ERROR_MESSAGE =
  "Не получилось обработать встречу. Попробуйте ещё раз.";

function hasRussianText(value: string) {
  return /[А-Яа-яЁё]/.test(value);
}

function russianErrorMessage(value: string | undefined, fallback: string) {
  const trimmed = value?.trim() ?? "";
  return trimmed && hasRussianText(trimmed) ? trimmed : fallback;
}

function toUserErrorMessage(caught: unknown) {
  if (!(caught instanceof Error)) {
    return NETWORK_ERROR_MESSAGE;
  }

  const message = caught.message.trim();
  if (
    caught instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network request failed/i.test(
      message,
    )
  ) {
    return NETWORK_ERROR_MESSAGE;
  }

  return russianErrorMessage(message, GENERIC_ERROR_MESSAGE);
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

function buildMarkdown(summary: MeetingSummary) {
  const lines = ["# Резюме", "", summary.summary, "", "# Задачи", ""];

  if (summary.tasks.length === 0) {
    lines.push("На встрече задачи не обсуждали.");
    return lines.join("\n");
  }

  for (const task of summary.tasks) {
    const assignee = task.assignee ?? UNASSIGNED_LABEL;
    const deadline = task.deadline ?? UNASSIGNED_LABEL;
    lines.push(`- [ ] ${task.action}`);
    lines.push(`  - Исполнитель: ${assignee}`);
    lines.push(`  - Срок: ${deadline}`);
  }

  return lines.join("\n");
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 1).toLocaleUpperCase("ru-RU");
  }
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toLocaleUpperCase(
    "ru-RU",
  );
}

function EmptyState() {
  return (
    <div className="empty-preview">
      <p className="preview-kicker">
        После обработки здесь появятся резюме и список задач.
      </p>
      <article className="summary-block">
        <p className="eyebrow">Резюме</p>
        <p className="summary-text">
          Краткий пересказ встречи: решения и договорённости.
        </p>
      </article>
      <article className="tasks-block">
        <p className="eyebrow">Задачи</p>
        <ul className="task-list">
          <PreviewTask action="Что нужно сделать" assignee="Исполнитель" deadline="срок" />
          <PreviewTask action="Ещё одно поручение" assignee="Исполнитель" />
        </ul>
      </article>
    </div>
  );
}

function PreviewTask({
  action,
  assignee,
  deadline,
}: {
  action: string;
  assignee: string;
  deadline?: string;
}) {
  return (
    <li>
      <span className="preview-check" aria-hidden="true" />
      <div className="task-body">
        <p className="task-action">{action}</p>
        <p className="task-meta">
          <span className="assignee">
            <span className="avatar" aria-hidden="true">
              {assignee.slice(0, 1)}
            </span>
            {assignee}
          </span>
          {deadline ? (
            <span className="deadline-badge">{deadline}</span>
          ) : (
            <span className="meta-missing">Срок: не назначен</span>
          )}
        </p>
      </div>
    </li>
  );
}

function LoadingState() {
  return (
    <div className="preview-state" role="status">
      <p className="preview-kicker">Читаем расшифровку</p>
      <ResultSkeleton />
    </div>
  );
}

function ResultSkeleton() {
  return (
    <div className="result-skeleton">
      <div className="skeleton-summary">
        <span />
        <span />
        <span />
      </div>
      <div className="skeleton-tasks">
        <SkeletonTask />
        <SkeletonTask />
        <SkeletonTask />
      </div>
    </div>
  );
}

function SkeletonTask() {
  return (
    <div className="skeleton-task">
      <span className="skeleton-check" />
      <div className="skeleton-task-body">
        <span className="skeleton-line" />
        <span className="skeleton-meta">
          <span className="skeleton-avatar" />
          <span className="skeleton-badge" />
        </span>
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
    <div className="error-state" role="alert">
      <h3>Не удалось обработать встречу</h3>
      <p>{message}</p>
      <p className="muted">Введённый текст остался на месте — можно повторить запрос.</p>
      <button type="button" className="primary" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}

function WarningState({ message }: { message: string }) {
  return (
    <div className="warning-state" role="status">
      <h3>Сводку составить нельзя</h3>
      <p>{message}</p>
      <p className="muted">Исправьте текст слева и составьте сводку ещё раз.</p>
    </div>
  );
}

function ResultState({
  result,
  checkedTasks,
  taskView,
  onTaskViewChange,
  onToggleTask,
}: {
  result: MeetingSummary;
  checkedTasks: Record<number, boolean>;
  taskView: TaskView;
  onTaskViewChange: (view: TaskView) => void;
  onToggleTask: (index: number) => void;
}) {
  const indexedTasks = result.tasks.map((task, index) => ({ task, index }));

  return (
    <div className="result-stack">
      <article className="summary-block">
        <p className="eyebrow">Резюме</p>
        <p className="summary-text">{highlightFacts(result.summary)}</p>
      </article>

      <article className="tasks-block">
        <div className="tasks-heading">
          <p className="eyebrow">Задачи</p>
          {result.tasks.length > 0 ? (
            <div className="view-toggle" role="group" aria-label="Как показать задачи">
              <button
                type="button"
                className={taskView === "all" ? "chip chip-active" : "chip"}
                aria-pressed={taskView === "all"}
                onClick={() => onTaskViewChange("all")}
              >
                Все
              </button>
              <button
                type="button"
                className={taskView === "people" ? "chip chip-active" : "chip"}
                aria-pressed={taskView === "people"}
                onClick={() => onTaskViewChange("people")}
              >
                По людям
              </button>
            </div>
          ) : null}
        </div>

        {result.tasks.length === 0 ? (
          <p className="empty-tasks">На встрече задачи не обсуждали.</p>
        ) : taskView === "people" ? (
          <PeopleTaskList
            items={indexedTasks}
            checkedTasks={checkedTasks}
            onToggleTask={onToggleTask}
          />
        ) : (
          <ul className="task-list">
            {indexedTasks.map(({ task, index }) => (
              <TaskRow
                key={`${task.action}-${index}`}
                task={task}
                checked={Boolean(checkedTasks[index])}
                onToggle={() => onToggleTask(index)}
              />
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}

function PeopleTaskList({
  items,
  checkedTasks,
  onToggleTask,
}: {
  items: { task: MeetingTask; index: number }[];
  checkedTasks: Record<number, boolean>;
  onToggleTask: (index: number) => void;
}) {
  const groups = new Map<string, { task: MeetingTask; index: number }[]>();

  for (const item of items) {
    const key = item.task.assignee ?? UNASSIGNED_LABEL;
    const current = groups.get(key) ?? [];
    current.push(item);
    groups.set(key, current);
  }

  return (
    <div className="people-groups">
      {[...groups.entries()].map(([name, groupItems]) => (
        <section key={name} className="people-group">
          <header className="people-group-heading">
            {name === UNASSIGNED_LABEL ? (
              <span className="avatar avatar-empty" aria-hidden="true">
                —
              </span>
            ) : (
              <span className="avatar" aria-hidden="true">
                {initials(name)}
              </span>
            )}
            <h3 className={name === UNASSIGNED_LABEL ? "is-missing" : undefined}>
              {name}
            </h3>
          </header>
          <ul className="task-list">
            {groupItems.map(({ task, index }) => (
              <TaskRow
                key={`${task.action}-${index}`}
                task={task}
                checked={Boolean(checkedTasks[index])}
                onToggle={() => onToggleTask(index)}
                hideAssignee
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TaskRow({
  task,
  checked,
  onToggle,
  hideAssignee = false,
}: {
  task: MeetingTask;
  checked: boolean;
  onToggle: () => void;
  hideAssignee?: boolean;
}) {
  return (
    <li className={checked ? "is-done" : undefined}>
      <label className="task-check">
        <input type="checkbox" checked={checked} onChange={onToggle} />
        <span className="sr-only">Отметить задачу: {task.action}</span>
      </label>
      <div className="task-body">
        <p className="task-action">{task.action}</p>
        <p className="task-meta">
          {hideAssignee ? null : task.assignee ? (
            <span className="assignee">
              <span className="avatar" aria-hidden="true">
                {initials(task.assignee)}
              </span>
              {task.assignee}
            </span>
          ) : (
            <span className="meta-missing">Исполнитель: {UNASSIGNED_LABEL}</span>
          )}
          {task.deadline ? (
            <span className="deadline-badge">{task.deadline}</span>
          ) : (
            <span className="meta-missing">Срок: {UNASSIGNED_LABEL}</span>
          )}
        </p>
      </div>
    </li>
  );
}
