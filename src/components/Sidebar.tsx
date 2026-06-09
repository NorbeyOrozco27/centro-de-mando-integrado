import React from 'react';
import { 
  LayoutDashboard, 
  Bus, 
  Users, 
  CalendarDays, 
  Settings, 
  LogOut,
  ShieldCheck,
  FileText,
  Monitor,
  Navigation,
  Trophy,
  FileCheck,
  Book,
  Menu,
  X,
  Wrench,
  RotateCw,
  Camera
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, isOpen, setIsOpen }) => {
  const { logout, profile } = useAuth();

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'rodamiento', label: 'Rodamiento', icon: Bus, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'rodamiento-situ', label: 'Rodamiento In Situ', icon: Camera, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'rotaciones', label: 'Rotaciones', icon: RotateCw, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'gps', label: 'Seguimiento GPS', icon: Navigation, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'novedades', label: 'Novedades', icon: FileText, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'conductores', label: 'Conductores', icon: Users, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'scoring', label: 'Puntuación', icon: Trophy, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'permisos', label: 'Permisos', icon: FileCheck, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'vehiculos', label: 'Vehículos', icon: Bus, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'taller', label: 'Taller', icon: Wrench, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'entrega', label: 'Entrega de Turno', icon: FileText, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'monitor', label: 'Pantalla TV', icon: Monitor, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'programacion', label: 'Programación', icon: CalendarDays, roles: ['admin', 'operator', 'dispatcher'] },
    { id: 'cumplimiento', label: 'Cumplimiento', icon: ShieldCheck, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'guia', label: 'Guía de Usuario', icon: Book, roles: ['admin', 'operator', 'viewer', 'dispatcher'] },
    { id: 'settings', label: 'Configuración', icon: Settings, roles: ['admin'] },
  ];

  const filteredItems = menuItems.filter(item => {
    // Restricción específica solicitada por el usuario
    if (profile?.email === 'apavas42@gmail.com' && (item.id === 'scoring' || item.id === 'settings')) {
      return false;
    }
    return item.roles.includes(profile?.role || 'viewer');
  });

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[25] lg:hidden animate-in fade-in duration-300"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-30 w-64 bg-slate-900 text-slate-300 flex flex-col h-screen border-r border-slate-800 transition-all duration-300 lg:relative lg:translate-x-0 lg:w-20 lg:hover:w-64 group",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
              <Bus className="text-white w-6 h-6" />
            </div>
            <span className="lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-300 font-bold text-white text-xl truncate whitespace-nowrap">TransUnidos</span>
          </div>
          <button 
            onClick={() => setIsOpen(false)}
            className="lg:hidden p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

      <nav className="flex-1 px-4 py-6 space-y-2">
        {filteredItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-200 group/item",
              activeTab === item.id 
                ? "bg-blue-600/20 text-blue-400 border border-blue-600/30" 
                : "hover:bg-slate-800 hover:text-white"
            )}
          >
            <item.icon className={cn(
              "w-6 h-6 shrink-0",
              activeTab === item.id ? "text-blue-400" : "text-slate-400 group-hover/item:text-white"
            )} />
            <span className="lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-300 font-medium whitespace-nowrap">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-800">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 p-3 rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-all duration-200"
        >
          <LogOut className="w-6 h-6 shrink-0" />
          <span className="lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-300 font-medium whitespace-nowrap">Cerrar Sesión</span>
        </button>
      </div>
    </aside>
    </>
  );
};
