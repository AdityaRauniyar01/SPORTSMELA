import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Footer } from "./components/Footer";
import { Navbar } from "./components/Navbar";
import { AuthProvider } from "./context/AuthContext";
import { AboutPage } from "./pages/AboutPage";
import { AdminPanelPage } from "./pages/AdminPanelPage";
import { AuctionControlRoomPage } from "./pages/AuctionControlRoomPage";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { DashboardPage } from "./pages/DashboardPage";
import { AuctionHistoryPage, LeagueReportPage } from "./pages/HistoryAndReportsPage";
import { HomePage } from "./pages/HomePage";
import { LeagueDetailPage } from "./pages/LeagueDetailPage";
import { LeaguesPage } from "./pages/LeaguesPage";
import { LiveAuctionsHubPage } from "./pages/LiveAuctionsHubPage";
import { LiveAuctionSpectatorPage } from "./pages/LiveAuctionSpectatorPage";
import { PlayersPage } from "./pages/PlayersPage";
import { TeamDashboardPage } from "./pages/TeamDashboardPage";
import { TeamsPage } from "./pages/TeamsPage";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/leagues" element={<LeaguesPage />} />
              <Route path="/leagues/:id" element={<LeagueDetailPage />} />
              <Route path="/leagues/:id/reports" element={<LeagueReportPage />} />
              <Route path="/auctions" element={<LiveAuctionsHubPage />} />
              <Route path="/auctions/:leagueId/live" element={<LiveAuctionSpectatorPage />} />
              <Route path="/auctions/:leagueId/control" element={<AuctionControlRoomPage />} />
              <Route path="/teams" element={<TeamsPage />} />
              <Route path="/teams/:id" element={<TeamDashboardPage />} />
              <Route path="/players" element={<PlayersPage />} />
              <Route path="/history" element={<AuctionHistoryPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin" element={<AdminPanelPage />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
