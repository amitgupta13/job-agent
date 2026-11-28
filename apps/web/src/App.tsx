import { useSyncExternalStore } from 'react';
import { AnalysisPage } from './pages/AnalysisPage';
import { NewPage } from './pages/NewPage';
import { ResumePage } from './pages/ResumePage';
import { TrackerPage } from './pages/TrackerPage';

// Hash routing is enough here, and keeps an analysis open across page reloads.
const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

const TABS = [
  ['#/resume', 'Resume'],
  ['#/new', 'New analysis'],
  ['#/tracker', 'Tracker'],
] as const;

export function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash || '#/new');
  const analysisId = hash.startsWith('#/analysis/') ? hash.slice('#/analysis/'.length) : null;

  return (
    <main>
      <h1>Job Hunt Copilot</h1>
      <nav>
        {TABS.map(([href, label]) => (
          <a key={href} href={href} aria-current={hash === href ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      {analysisId ? (
        <AnalysisPage key={analysisId} id={analysisId} />
      ) : hash === '#/resume' ? (
        <ResumePage />
      ) : hash === '#/tracker' ? (
        <TrackerPage />
      ) : (
        <NewPage />
      )}
    </main>
  );
}
