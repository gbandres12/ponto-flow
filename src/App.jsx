import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ProtectedRoute from '@/components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import Layout from '@/components/Layout';
import Home from '@/pages/Home';
import PunchClock from '@/pages/PunchClock';
import TimeHistory from '@/pages/TimeHistory';
import HourBank from '@/pages/HourBank';
import Adjustments from '@/pages/Adjustments';
import Schedules from '@/pages/Schedules';
import Employees from '@/pages/Employees';
import BulkSalary from '@/pages/BulkSalary';
import BulkSchedules from '@/pages/BulkSchedules';
import Onboarding from '@/pages/Onboarding';
import Stores from '@/pages/Stores';
import JornadaConfig from '@/pages/JornadaConfig';
import ManagerPanel from '@/pages/ManagerPanel';
import AccessControl from '@/pages/AccessControl';
import Vacations from '@/pages/Vacations';
import Absences from '@/pages/Absences';
import Payroll from '@/pages/Payroll';
import Indicators from '@/pages/Indicators';
import CalcTests from '@/pages/CalcTests';
import Settings from '@/pages/Settings';
import SheetImport from '@/pages/SheetImport';
import OAuthConsent from '@/pages/OAuthConsent';
import EpiPanel from '@/pages/EpiPanel';
import Documents from '@/pages/Documents';
import ScheduleFolgas from '@/pages/ScheduleFolgas';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
// Add page imports here

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/oauth/consent" element={<OAuthConsent />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/ponto" element={<PunchClock />} />
        <Route path="/historico" element={<TimeHistory />} />
        <Route path="/banco-horas" element={<HourBank />} />
        <Route path="/ajustes" element={<Adjustments />} />
        <Route path="/escalas" element={<Schedules />} />
        <Route path="/escala-folgas" element={<ScheduleFolgas />} />
        <Route path="/escalas-em-massa" element={<BulkSchedules />} />
        <Route path="/funcionarios" element={<Employees />} />
        <Route path="/salarios-em-massa" element={<BulkSalary />} />
        <Route path="/lojas" element={<Stores />} />
        <Route path="/jornada" element={<JornadaConfig />} />
        <Route path="/painel-gerente" element={<ManagerPanel />} />
        <Route path="/acessos" element={<AccessControl />} />
        <Route path="/ferias" element={<Vacations />} />
        <Route path="/atestados" element={<Absences />} />
        <Route path="/folha" element={<Payroll />} />
        <Route path="/indicadores" element={<Indicators />} />
        <Route path="/testes-calculo" element={<CalcTests />} />
        <Route path="/configuracoes" element={<Settings />} />
        <Route path="/importar-folha" element={<SheetImport />} />
        <Route path="/epi" element={<EpiPanel />} />
        <Route path="/documentos" element={<Documents />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App