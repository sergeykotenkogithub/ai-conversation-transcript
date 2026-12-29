import { MeetingWorkspace } from "@/components/meeting-workspace";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <div className="page-shell">
      <a className="skip-link" href="#transcript">
        Перейти к тексту встречи
      </a>

      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            С
          </span>
          <div>
            <h1 className="brand-name">Сводка</h1>
            <p className="brand-tag">резюме встречи и список задач</p>
          </div>
        </div>
        <div className="topbar-actions">
          <p className="topbar-note">Только факты из расшифровки</p>
          <ThemeToggle />
        </div>
      </header>

      <MeetingWorkspace />
    </div>
  );
}
