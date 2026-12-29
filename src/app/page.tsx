import { MeetingWorkspace } from "@/components/meeting-workspace";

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
            <p className="brand-name">Сводка</p>
            <p className="brand-tag">резюме встречи и список задач</p>
          </div>
        </div>
        <p className="topbar-note">Только факты из расшифровки</p>
      </header>

      <MeetingWorkspace />
    </div>
  );
}
