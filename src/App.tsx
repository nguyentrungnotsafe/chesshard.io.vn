import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { OpeningIntro } from './components/OpeningIntro';
import { AppProvider } from './context/AppContext';
import { AnalysisPage } from './pages/AnalysisPage';
import { AuthPage } from './pages/AuthPage';
import { ChessKidsPage } from './pages/ChessKidsPage';
import { CoachTrungPage } from './pages/CoachTrungPage';
import { CommunityPage } from './pages/CommunityPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { PlayAIPage } from './pages/PlayAIPage';
import { PlayHubPage } from './pages/PlayHubPage';
import { PlayLocalPage } from './pages/PlayLocalPage';
import { PlayOnlinePage } from './pages/PlayOnlinePage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <OpeningIntro />
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/kids" element={<ChessKidsPage />} />
            <Route element={<Layout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/play" element={<PlayHubPage />} />
              <Route path="/play/ai" element={<PlayAIPage />} />
              <Route path="/play/online" element={<PlayOnlinePage />} />
              <Route path="/play/local" element={<PlayLocalPage />} />
              <Route path="/coach-trung" element={<CoachTrungPage />} />
              <Route path="/community" element={<CommunityPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/analysis" element={<AnalysisPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
