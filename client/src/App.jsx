import { Link, Route, Routes } from 'react-router';
import { Layout } from '@/components/Layout';
import { RequireAuth } from '@/components/RequireAuth';
import { EmptyState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { AdminPage } from '@/pages/AdminPage';
import { AuthPage } from '@/pages/AuthPage';
import { ChatPage } from '@/pages/ChatPage';
import { HomePage } from '@/pages/HomePage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { MatchesPage } from '@/pages/MatchesPage';
import { MatchPage } from '@/pages/MatchPage';
import { PredictionsPage } from '@/pages/PredictionsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { ForgotPage, ResetPage } from '@/pages/ResetPage';

export const App = () => (
  <Routes>
    <Route element={<Layout />}>
      <Route index element={<HomePage />} />
      <Route path="matches" element={<MatchesPage />} />
      <Route path="matches/:matchId" element={<MatchPage />} />
      <Route path="leaderboard" element={<LeaderboardPage />} />
      <Route path="login" element={<AuthPage key="login" mode="login" />} />
      <Route path="signup" element={<AuthPage key="signup" mode="signup" />} />
      <Route path="forgot-password" element={<ForgotPage />} />
      <Route path="reset-password" element={<ResetPage />} />
      <Route path="predictions" element={<PredictionsPage />} />
      <Route path="chat" element={<ChatPage />} />
      <Route element={<RequireAuth />}>
        <Route path="profile" element={<ProfilePage />} />
        <Route path="admin" element={<AdminPage />} />
      </Route>
      <Route path="*" element={<EmptyState title="Page not found" action={<Button asChild><Link to="/">Go to the live match</Link></Button>} />} />
    </Route>
  </Routes>
);
