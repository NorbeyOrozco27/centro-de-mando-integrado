import React from 'react';
import { User, Clock, Menu } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface HeaderProps {
  onMenuClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const { profile } = useAuth();
  const [currentTime, setCurrentTime] = React.useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4 bg-transparent pt-4 lg:pt-0">
      <div className="flex items-center gap-4 w-full sm:w-auto">
        <button 
          onClick={onMenuClick}
          className="lg:hidden p-2 bg-slate-800/50 border border-slate-700 rounded-lg text-slate-400 hover:text-white"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Centro de Mando</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            {format(currentTime, "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 w-full sm:w-auto justify-end">
        <div className="flex items-center gap-2 bg-slate-800/50 border border-slate-700 p-2 px-4 rounded-lg shadow-sm">
          <Clock className="w-5 h-5 text-blue-400" />
          <span className="font-mono font-bold text-white text-lg">
            {format(currentTime, 'HH:mm:ss')}
          </span>
        </div>

        <div className="flex items-center gap-3 bg-slate-800/50 border border-slate-700 p-2 px-4 rounded-lg shadow-sm">
          <div className="w-8 h-8 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-400">
            <User className="w-5 h-5" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-bold text-white">{profile?.nombre || 'Usuario'}</span>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
              {profile?.role || 'Viewer'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
