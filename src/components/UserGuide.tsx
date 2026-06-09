import React, { useState } from 'react';
import { 
  Book, 
  Bus, 
  Users, 
  Trophy, 
  FileCheck, 
  Settings, 
  Navigation, 
  CalendarDays, 
  Monitor, 
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  Info,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  MessageSquare
} from 'lucide-react';
import { cn } from '../lib/utils';

interface GuideSectionProps {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
}

const GuideSection: React.FC<GuideSectionProps> = ({ title, icon: Icon, children, isOpen, onToggle }) => (
  <div className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden transition-all duration-300">
    <button 
      onClick={onToggle}
      className="w-full p-6 flex items-center justify-between hover:bg-slate-800/50 transition-colors text-left"
    >
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 bg-blue-600/20 rounded-xl flex items-center justify-center border border-blue-600/30">
          <Icon className="text-blue-400 w-5 h-5" />
        </div>
        <h3 className="text-lg font-bold text-white">{title}</h3>
      </div>
      {isOpen ? <ChevronDown className="w-5 h-5 text-slate-500" /> : <ChevronRight className="w-5 h-5 text-slate-500" />}
    </button>
    {isOpen && (
      <div className="p-6 pt-0 border-t border-slate-800/50 animate-in fade-in slide-in-from-top-2 duration-300">
        <div className="space-y-4 text-slate-300 leading-relaxed">
          {children}
        </div>
      </div>
    )}
  </div>
);

export const UserGuide: React.FC = () => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    'intro': true
  });

  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="bg-slate-900/50 p-8 rounded-3xl border border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 blur-[100px] -mr-32 -mt-32 rounded-full" />
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Book className="text-white w-8 h-8" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-white tracking-tight">Guía de Usuario</h1>
              <p className="text-slate-400 font-medium">Manual completo de funcionalidades del Sistema TransUnidos</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* Introducción */}
        <GuideSection 
          title="Introducción al Sistema" 
          icon={Info} 
          isOpen={openSections['intro']} 
          onToggle={() => toggleSection('intro')}
        >
          <p>
            Bienvenido al Sistema de Gestión de Operaciones de TransUnidos. Esta plataforma ha sido diseñada para centralizar y optimizar el control de rodamiento, programación de conductores, seguimiento GPS y gestión de méritos.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
              <h4 className="font-bold text-blue-400 mb-2 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Roles de Usuario
              </h4>
              <ul className="text-sm space-y-2 list-disc list-inside">
                <li><span className="text-white font-bold">Admin:</span> Acceso total a configuración y gestión.</li>
                <li><span className="text-white font-bold">Operador:</span> Gestión diaria de rodamiento y novedades.</li>
                <li><span className="text-white font-bold">Despachador:</span> Control de salidas y llegadas.</li>
                <li><span className="text-white font-bold">Viewer:</span> Solo lectura de información.</li>
              </ul>
            </div>
            <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
              <h4 className="font-bold text-emerald-400 mb-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Objetivos
              </h4>
              <ul className="text-sm space-y-2 list-disc list-inside">
                <li>Digitalización del rodamiento diario.</li>
                <li>Automatización de notificaciones vía Telegram.</li>
                <li>Sistema de incentivos basado en cumplimiento.</li>
                <li>Transparencia en la asignación de turnos.</li>
              </ul>
            </div>
          </div>
        </GuideSection>

        {/* Rodamiento y Novedades */}
        <GuideSection 
          title="Rodamiento y Gestión de Novedades" 
          icon={Bus} 
          isOpen={openSections['rodamiento']} 
          onToggle={() => toggleSection('rodamiento')}
        >
          <h4 className="font-bold text-white">Tabla de Rodamiento</h4>
          <p>
            Es el corazón del sistema. Aquí se registran las salidas y llegadas de los vehículos.
          </p>
          <ul className="list-disc list-inside space-y-2 ml-4">
            <li><span className="text-white font-bold">Registrar Salida:</span> Al marcar una salida, el sistema calcula automáticamente si es a tiempo, tarde o adelantada basándose en la hora programada.</li>
            <li><span className="text-white font-bold">Registrar Llegada:</span> Cierra el ciclo del servicio.</li>
            <li><span className="text-white font-bold">Novedades:</span> Permite registrar incidentes (pinchazos, retrasos en vía, etc.) que quedan asociados al servicio.</li>
          </ul>
          <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
            <p className="text-sm italic">
              Importante: Las salidas registradas fuera de tiempo afectan automáticamente la puntuación del conductor.
            </p>
          </div>
        </GuideSection>

        {/* Programación */}
        <GuideSection 
          title="Programación de Servicios" 
          icon={CalendarDays} 
          isOpen={openSections['prog']} 
          onToggle={() => toggleSection('prog')}
        >
          <p>
            Permite planificar los despachos de los próximos días.
          </p>
          <ul className="list-disc list-inside space-y-2 ml-4">
            <li><span className="text-white font-bold">Asignación:</span> Se selecciona el vehículo, conductor y hora de salida.</li>
            <li><span className="text-white font-bold">Carga Masiva:</span> Opción para importar programaciones desde archivos CSV/Excel (próximamente).</li>
            <li><span className="text-white font-bold">Visualización:</span> Calendario interactivo para ver la carga operativa por día.</li>
          </ul>
        </GuideSection>

        {/* Puntuación y Ranking */}
        <GuideSection 
          title="Sistema de Puntuación (Scoring)" 
          icon={Trophy} 
          isOpen={openSections['scoring']} 
          onToggle={() => toggleSection('scoring')}
        >
          <p>
            Sistema de gamificación para incentivar el buen desempeño de los conductores.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
              <h4 className="font-bold text-emerald-400 mb-2">Méritos Automáticos</h4>
              <ul className="text-xs space-y-1">
                <li>Salida a tiempo: +10 pts</li>
                <li>Salida adelantada: +5 pts</li>
                <li>Servicio completo: +8 pts</li>
              </ul>
            </div>
            <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
              <h4 className="font-bold text-rose-400 mb-2">Faltas Automáticas</h4>
              <ul className="text-xs space-y-1">
                <li>Salida tarde: -5 pts</li>
                <li>Cancelación: -15 pts</li>
              </ul>
            </div>
          </div>
          <h4 className="font-bold text-white mt-4">Eventos Manuales</h4>
          <p className="text-sm">
            Los administradores pueden registrar eventos específicos como:
          </p>
          <ul className="text-sm grid grid-cols-2 gap-2 ml-4">
            <li>• Ayuda en afluencia (+20)</li>
            <li>• Disposición (+15)</li>
            <li>• Camisa por fuera (-10)</li>
            <li>• No contesta tel. (-10)</li>
            <li>• Huye del tiquete (-8)</li>
          </ul>
        </GuideSection>

        {/* Gestión de Permisos */}
        <GuideSection 
          title="Gestión de Permisos y Telegram" 
          icon={FileCheck} 
          isOpen={openSections['permisos']} 
          onToggle={() => toggleSection('permisos')}
        >
          <p>
            Módulo para gestionar ausencias y solicitudes especiales de los conductores.
          </p>
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-blue-600/20 rounded-lg flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4 text-blue-400" />
              </div>
              <div>
                <h5 className="font-bold text-white text-sm">Tipos de Permiso</h5>
                <p className="text-xs text-slate-400">Citas médicas, temas legales, cumpleaños, excepciones de pernocta.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-emerald-600/20 rounded-lg flex items-center justify-center shrink-0">
                <Send className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <h5 className="font-bold text-white text-sm">Notificación Automática</h5>
                <p className="text-xs text-slate-400">Al ser aprobado por el Director de Operaciones, el sistema envía automáticamente un mensaje al Telegram del conductor con los detalles del permiso.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-slate-700/20 rounded-lg flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <h5 className="font-bold text-white text-sm">Rechazos</h5>
                <p className="text-xs text-slate-400">Si el permiso no es aprobado, el sistema genera un mensaje pre-formateado que puede ser copiado y enviado manualmente.</p>
              </div>
            </div>
          </div>
        </GuideSection>

        {/* Seguimiento GPS */}
        <GuideSection 
          title="Seguimiento GPS y Monitor" 
          icon={Navigation} 
          isOpen={openSections['gps']} 
          onToggle={() => toggleSection('gps')}
        >
          <h4 className="font-bold text-white">Mapa en Tiempo Real</h4>
          <p>
            Visualización de la flota en un mapa interactivo. Los vehículos cambian de color según su estado (En ruta, detenido, exceso de velocidad).
          </p>
          <h4 className="font-bold text-white mt-4">Pantalla TV (Monitor Aeropuerto)</h4>
          <p>
            Diseñada para ser proyectada en salas de espera. Muestra las próximas salidas, vehículos en plataforma y anuncios importantes con una estética de aeropuerto.
          </p>
        </GuideSection>

        {/* Configuración */}
        <GuideSection 
          title="Configuración y Bot de Telegram" 
          icon={Settings} 
          isOpen={openSections['settings']} 
          onToggle={() => toggleSection('settings')}
        >
          <p>
            Panel exclusivo para administradores para ajustar el comportamiento del sistema.
          </p>
          <ul className="list-disc list-inside space-y-2 ml-4">
            <li><span className="text-white font-bold">Bot de Telegram:</span> Configuración del Token y Chat ID para las notificaciones automáticas.</li>
            <li><span className="text-white font-bold">Consultas de Horario:</span> El bot permite a los conductores consultar su horario enviando su número de cédula directamente al bot de Telegram.</li>
            <li><span className="text-white font-bold">Gestión de Usuarios:</span> Creación y edición de perfiles con roles específicos.</li>
          </ul>
        </GuideSection>
      </div>

      {/* Footer Info */}
      <div className="bg-blue-600/10 border border-blue-600/20 p-6 rounded-3xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Info className="text-blue-400 w-6 h-6" />
          <p className="text-sm text-slate-400">
            ¿Necesitas ayuda adicional? Contacta al soporte técnico o utiliza el asistente de chat integrado.
          </p>
        </div>
        <div className="text-xs font-black text-blue-500 uppercase tracking-widest">
          v2.5.0 Build 2026
        </div>
      </div>
    </div>
  );
};
