import { useCallback, useEffect, useState } from 'react';
import type { AnalysisJob, HealthResponse } from './types';
import { api } from './services/api';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { NewAnalysisPage } from './pages/NewAnalysisPage';
import { ProcessingPage } from './pages/ProcessingPage';
import { ReportPage } from './pages/ReportPage';

type ViewState =
  | { view: 'dashboard' }
  | { view: 'new' }
  | { view: 'processing'; jobId: string }
  | { view: 'report'; jobId: string };

export default function App() {
  const [route, setRoute] = useState<ViewState>({ view: 'dashboard' });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);

  const refreshJobs = useCallback(() => {
    api.listJobs().then(setJobs).catch(() => {});
  }, []);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
    refreshJobs();
  }, [refreshJobs]);

  const handleNavigate = (view: 'dashboard' | 'new') => {
    setRoute({ view });
    if (view === 'dashboard') refreshJobs();
  };

  const handleOpenJob = (job: AnalysisJob) => {
    if (job.reportId && (job.status === 'completed' || job.status === 'completed_with_warnings')) {
      setRoute({ view: 'report', jobId: job.id });
    } else {
      setRoute({ view: 'processing', jobId: job.id });
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await api.deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch {
      // ignore
    }
  };

  return (
    <Layout activeView={route.view} onNavigate={handleNavigate} health={health}>
      {route.view === 'dashboard' && (
        <DashboardPage
          jobs={jobs}
          health={health}
          onNewAnalysis={() => handleNavigate('new')}
          onOpenJob={handleOpenJob}
          onDeleteJob={(id) => void handleDeleteJob(id)}
        />
      )}

      {route.view === 'new' && (
        <NewAnalysisPage
          health={health}
          onBack={() => handleNavigate('dashboard')}
          onJobStarted={(jobId) => setRoute({ view: 'processing', jobId })}
        />
      )}

      {route.view === 'processing' && (
        <ProcessingPage
          jobId={route.jobId}
          onBack={() => handleNavigate('dashboard')}
          onViewReport={(jobId) => setRoute({ view: 'report', jobId })}
        />
      )}

      {route.view === 'report' && (
        <ReportPage jobId={route.jobId} onBack={() => handleNavigate('dashboard')} />
      )}
    </Layout>
  );
}
