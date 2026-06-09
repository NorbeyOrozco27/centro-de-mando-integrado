import React from 'react';
import { Bus, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const Login: React.FC = () => {
  const { login } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[120px] rounded-full"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-600/10 blur-[120px] rounded-full"></div>
      </div>

      <div className="w-full max-w-md animate-in fade-in zoom-in duration-500">
        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 p-8 rounded-3xl shadow-2xl text-center">
          <div className="w-20 h-20 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-lg shadow-blue-600/20 rotate-3 hover:rotate-0 transition-transform duration-300">
            <Bus className="text-white w-10 h-10" />
          </div>

          <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">Bienvenido</h2>
          <p className="text-slate-400 mb-10 text-sm font-medium">Centro de Mando TransUnidos</p>

          <button
            onClick={login}
            className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-100 text-slate-950 font-bold py-4 rounded-2xl transition-all duration-300 shadow-lg shadow-white/5 active:scale-[0.98]"
          >
            <LogIn className="w-5 h-5" />
            Ingresar con Google
          </button>

          <div className="mt-10 pt-8 border-t border-slate-800 flex items-center justify-center gap-2 text-slate-500">
            <ShieldCheck className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Acceso Seguro</span>
          </div>
        </div>
        
        <p className="mt-8 text-center text-slate-600 text-[10px] font-mono tracking-[0.2em] uppercase">
          SISTEMA DE GESTIÓN DE RODAMIENTO v3.0
        </p>
      </div>
    </div>
  );
};
