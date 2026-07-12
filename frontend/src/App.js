import { useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import { SettingsProvider } from "@/lib/settings";
import { ChatNotificationsProvider } from "@/lib/chatNotifications";
import ProtectedRoute from "@/components/ProtectedRoute";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Teachers from "@/pages/Teachers";
import Subjects from "@/pages/Subjects";
import Sections from "@/pages/Sections";
import Students from "@/pages/Students";
import Grades from "@/pages/Grades";
import Formulas from "@/pages/Formulas";
import ExamQuestions from "@/pages/ExamQuestions";
import Reports from "@/pages/Reports";
import CustomReport from "@/pages/CustomReport";
import Backup from "@/pages/Backup";
import Guide from "@/pages/Guide";
import Profile from "@/pages/Profile";
import GradeCategories from "@/pages/GradeCategories";
import Lessons from "@/pages/Lessons";
import Schedule from "@/pages/Schedule";
import QuickEntry from "@/pages/QuickEntry";
import Settings from "@/pages/Settings";
import Snapshots from "@/pages/Snapshots";
import Chat from "@/pages/Chat";
import Landing from "@/pages/Landing";
import InstallPrompt from "@/components/InstallPrompt";
import "@/App.css";

function App() {
  useEffect(() => {
    document.documentElement.setAttribute("dir", "rtl");
    document.documentElement.setAttribute("lang", "ar");
  }, []);

  return (
    <ThemeProvider>
      <SettingsProvider>
        <AuthProvider>
          <ChatNotificationsProvider>
          <BrowserRouter>
            <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/teachers" element={<ProtectedRoute requireAdmin><Teachers /></ProtectedRoute>} />
              <Route path="/subjects" element={<ProtectedRoute requireAdmin><Subjects /></ProtectedRoute>} />
              <Route path="/sections" element={<ProtectedRoute requireAdmin><Sections /></ProtectedRoute>} />
              <Route path="/students" element={<Students />} />
              <Route path="/grades" element={<Grades />} />
              <Route path="/quick-entry" element={<QuickEntry />} />
              <Route path="/categories" element={<GradeCategories />} />
              <Route path="/formulas" element={<Formulas />} />
              <Route path="/exam-questions" element={<ExamQuestions />} />
              <Route path="/lessons" element={<Lessons />} />
              <Route path="/schedule" element={<Schedule />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/custom-report" element={<ProtectedRoute requireAdmin><CustomReport /></ProtectedRoute>} />
              <Route path="/backup" element={<ProtectedRoute requireAdmin><Backup /></ProtectedRoute>} />
              <Route path="/snapshots" element={<ProtectedRoute requireAdmin><Snapshots /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute requireAdmin><Settings /></ProtectedRoute>} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/guide" element={<Guide />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster richColors position="top-center" />
        <InstallPrompt />
        </ChatNotificationsProvider>
      </AuthProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}

export default App;
