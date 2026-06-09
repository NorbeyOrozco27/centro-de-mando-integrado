import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { RodamientoTable } from './components/RodamientoTable';
import { Rotaciones } from './components/Rotaciones';
import { NovedadesHistory } from './components/NovedadesHistory';
import { Programming } from './components/Programming';
import { Settings } from './components/Settings';
import { Drivers } from './components/Drivers';
import { Vehicles } from './components/Vehicles';
import { Compliance } from './components/Compliance';
import { GPSTracking } from './components/GPSTracking';
import { DriverScoring } from './components/DriverScoring';
import { LeaveRequests } from './components/LeaveRequests';
import { TallerImpacto } from './components/TallerImpacto';
import { ShiftHandover } from './components/ShiftHandover';
import { AirportDisplay } from './components/AirportDisplay';
import { UserGuide } from './components/UserGuide';
import { Login } from './components/Login';
import { ChatAssistant } from './components/ChatAssistant';
import { RodamientoInSitu } from './components/RodamientoInSitu';
import ErrorBoundary from './components/ErrorBoundary';
import { Toaster } from 'sonner';
import { LogOut } from 'lucide-react';

const MainContent: React.FC = () => {
  const { user, loading, profile } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isRodamientoInSituOpen, setIsRodamientoInSituOpen] = useState(false);

  // Auto-switch to monitor tab if URL param present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('monitor') === 'true') {
      setActiveTab('monitor');
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400 font-medium animate-pulse">Iniciando sistema...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (activeTab === 'monitor') {
    return (
      <ErrorBoundary>
        <div className="fixed inset-0 z-50 bg-black">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className="fixed top-4 right-4 z-[60] bg-slate-800/50 hover:bg-slate-700 p-2 rounded-full text-slate-400 hover:text-white transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
          <AirportDisplay />
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen bg-slate-950 text-slate-200 selection:bg-blue-500/30 overflow-x-hidden">
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setIsSidebarOpen(false);
          }} 
          isOpen={isSidebarOpen}
          setIsOpen={setIsSidebarOpen}
        />
        
        <main className="flex-1 p-4 lg:p-8 overflow-y-auto max-h-screen custom-scrollbar w-full">
          <div className="max-w-7xl mx-auto">
            <Header onMenuClick={() => setIsSidebarOpen(true)} />
            
            <div className="mt-8">
              {activeTab === 'dashboard' && <Dashboard />}
              {activeTab === 'rodamiento' && <RodamientoTable />}
              {activeTab === 'rodamiento-situ' && (
                <div className="flex justify-center items-center py-10">
                  <button 
                    onClick={() => setIsRodamientoInSituOpen(true)}
                    className="px-10 py-5 bg-blue-600 hover:bg-blue-500 text-white rounded-3xl font-black text-xl shadow-2xl shadow-blue-900/40 transition-all active:scale-95"
                  >
                    ABRIR RODAMIENTO IN SITU
                  </button>
                </div>
              )}
              {activeTab === 'rotaciones' && <Rotaciones />}
              {activeTab === 'novedades' && <NovedadesHistory />}
              {activeTab === 'programacion' && <Programming />}
              {activeTab === 'conductores' && <Drivers />}
              {activeTab === 'scoring' && profile?.email !== 'apavas42@gmail.com' && <DriverScoring />}
              {activeTab === 'permisos' && <LeaveRequests />}
              {activeTab === 'vehiculos' && <Vehicles />}
              {activeTab === 'taller' && <TallerImpacto />}
              {activeTab === 'gps' && <GPSTracking />}
              {activeTab === 'entrega' && <ShiftHandover />}
              {activeTab === 'cumplimiento' && <Compliance />}
              {activeTab === 'guia' && <UserGuide />}
              {activeTab === 'settings' && profile?.email !== 'apavas42@gmail.com' && <Settings />}
            </div>
          </div>
        </main>
        <Toaster position="top-right" theme="dark" richColors />
        <ChatAssistant />
        
        {/* Rodamiento In Situ Modal */}
        {isRodamientoInSituOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md" onClick={() => setIsRodamientoInSituOpen(false)} />
            <div className="relative w-full max-w-6xl z-[101]">
              <RodamientoInSitu onClose={() => setIsRodamientoInSituOpen(false)} />
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainContent />
    </AuthProvider>
  );
}
