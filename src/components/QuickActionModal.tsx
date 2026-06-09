import React, { useState, useMemo } from 'react';
import { 
  X, 
  Send, 
  Bus, 
  User, 
  Clock, 
  MapPin, 
  AlertCircle, 
  CheckCircle2,
  MessageSquare,
  Zap,
  RefreshCw,
  ArrowRightLeft,
  Moon,
  ChevronDown
} from 'lucide-react';
import { DailyOperation, Vehicle, Driver } from '../types';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { notificationService } from '../services/notificationService';

interface QuickActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  drivers: Driver[];
  vehicles: Vehicle[];
  selectedDate: string;
  onSave: (op: Partial<DailyOperation>, actionType?: string) => Promise<void>;
  onRefresh: () => void;
}

type ActionType = 'ADICIONAL' | 'CAMBIO_RUTA' | 'DISPONIBLE' | 'BAJA_AFLUENCIA' | 'MADRUGA_VACIO' | 'CAMBIO_CONDUCTOR' | 'SALIDA_TARDE';

const COMMON_ROUTES = [
  'MEDELLÍN',
  'RIONEGRO',
  'LA CEJA',
  'LA UNIÓN',
  'ABEJORRAL'
];

export const QuickActionModal: React.FC<QuickActionModalProps> = ({
  isOpen,
  onClose,
  drivers,
  vehicles,
  selectedDate,
  onSave,
  onRefresh
}) => {
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [actionType, setActionType] = useState<ActionType>('ADICIONAL');
  const [time, setTime] = useState(format(new Date(), 'HH:mm'));
  const [route, setRoute] = useState('');
  const [observations, setObservations] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTelegram, setIsSendingTelegram] = useState(false);

  const selectedDriver = useMemo(() => drivers.find(d => d.id === selectedDriverId), [drivers, selectedDriverId]);
  const selectedVehicle = useMemo(() => vehicles.find(v => v.id === selectedVehicleId), [vehicles, selectedVehicleId]);

  const message = useMemo(() => {
    const driverName = selectedDriver?.nombre || 'CONDUCTOR';
    const vehicleNum = selectedVehicle?.numero_interno || 'MÓVIL';
    
    switch (actionType) {
      case 'ADICIONAL':
        return `📋 *VIAJE ADICIONAL*\n\nHola ${driverName}, se le ha asignado un viaje adicional en el móvil ${vehicleNum}.\n\n📍 *Ruta:* ${route || 'Por definir'}\n⏰ *Hora:* ${time}\n📅 *Fecha:* ${selectedDate}\n\n${observations ? `📝 *Obs:* ${observations}` : ''}\n\nFavor confirmar recibido. 👍`;
      case 'CAMBIO_RUTA':
        return `🔄 *CAMBIO DE RUTA*\n\nHola ${driverName}, hay un cambio en su ruta para el móvil ${vehicleNum}.\n\n📍 *Nueva Ruta:* ${route || 'Por definir'}\n⏰ *Hora:* ${time}\n\n${observations ? `📝 *Motivo:* ${observations}` : ''}\n\nFavor estar atento. 🚌`;
      case 'DISPONIBLE':
        return `✅ *DISPONIBILIDAD*\n\nHola ${driverName}, queda disponible en el móvil ${vehicleNum}.\n\n⏰ *Hora de inicio:* ${time}\n\n${observations ? `📝 *Nota:* ${observations}` : ''}\n\nFavor reportarse al despacho. 📞`;
      case 'BAJA_AFLUENCIA':
        return `📉 *BAJA AFLUENCIA*\n\nHola ${driverName}, debido a baja afluencia de pasajeros, su turno en el móvil ${vehicleNum} ha sido cancelado.\n\n${observations ? `📝 *Nota:* ${observations}` : ''}\n\nFavor estar pendiente de nuevas instrucciones. 🛌`;
      case 'MADRUGA_VACIO':
        return `🌙 *MADRUGA VACÍO*\n\nHola ${driverName}, para su próximo turno en el móvil ${vehicleNum}, debe madrugar vacío.\n\n⏰ *Hora de salida:* ${time}\n📍 *Destino:* ${route || 'Por definir'}\n\nFavor confirmar. ☕`;
      case 'CAMBIO_CONDUCTOR':
        return `👤 *CAMBIO DE CONDUCTOR*\n\nSe informa cambio de conductor para el móvil ${vehicleNum}.\n\n👤 *Nuevo Conductor:* ${driverName}\n⏰ *Hora de cambio:* ${time}\n\n${observations ? `📝 *Nota:* ${observations}` : ''}`;
      case 'SALIDA_TARDE':
        return `⏰ *SALIDA TARDE*\n\nHola ${driverName}, se reporta salida tarde para el móvil ${vehicleNum}.\n\n⏰ *Hora reportada:* ${time}\n📍 *Ruta:* ${route || 'Por definir'}\n\n${observations ? `📝 *Motivo:* ${observations}` : ''}\n\nFavor agilizar el despacho. 🏁`;
      default:
        return '';
    }
  }, [actionType, selectedDriver, selectedVehicle, route, time, selectedDate, observations]);

  const handleSendTelegram = async () => {
    if (!selectedDriver?.telegramChatId) {
      toast.error('El conductor no tiene un Chat ID de Telegram registrado.');
      return;
    }
    
    setIsSendingTelegram(true);
    try {
      // Convert markdown-like message to HTML for Telegram
      const htmlMessage = message
        .replace(/\*(.*?)\*/g, '<b>$1</b>')
        .replace(/\n/g, '\n');
      
      const success = await notificationService.sendTelegramMessage(htmlMessage, {
        chat_id: selectedDriver.telegramChatId
      });

      if (success) {
        toast.success('Notificación enviada a Telegram');
      } else {
        toast.error('Error al enviar notificación. Verifique que el Bot Token esté configurado en Ajustes.');
      }
    } catch (error) {
      console.error(error);
      toast.error('Error al enviar notificación.');
    } finally {
      setIsSendingTelegram(false);
    }
  };

  const handleSave = async () => {
    if (!selectedVehicleId) {
      toast.error('Debe seleccionar un vehículo.');
      return;
    }
    
    setIsSaving(true);
    try {
      await onSave({
        fecha: selectedDate,
        vehicle_id: selectedVehicleId,
        driver_id: selectedDriverId,
        status: actionType === 'BAJA_AFLUENCIA' ? 'CANCELADO' : 'OPERATIVO',
        new_time: time,
        observations: `[${actionType}] ${route ? `Ruta: ${route}. ` : ''}${observations}`,
        created_at: new Date().toISOString(),
        is_relevante: true
      }, actionType);
      toast.success('Acción guardada correctamente.');
      onRefresh();
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Error al guardar la acción.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
      <div className="bg-[#0f172a] border border-slate-800 w-full max-w-2xl mx-4 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
        {/* Header */}
        <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
              <Zap className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white tracking-tighter uppercase">Acción Rápida de Despacho</h3>
              <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-0.5">Generar viajes, cambios y notificaciones</p>
            </div>
          </div>
          <button onClick={onClose} className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-all">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[60vh] sm:max-h-[70vh] overflow-y-auto custom-scrollbar">
          {/* Action Selector */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-3">
            {[
              { id: 'ADICIONAL', label: 'Viaje Adicional', icon: Zap, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
              { id: 'CAMBIO_RUTA', label: 'Cambio Ruta', icon: ArrowRightLeft, color: 'text-blue-400', bg: 'bg-blue-500/10' },
              { id: 'DISPONIBLE', label: 'Disponible', icon: CheckCircle2, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
              { id: 'BAJA_AFLUENCIA', label: 'Baja Afluencia', icon: AlertCircle, color: 'text-rose-400', bg: 'bg-rose-500/10' },
              { id: 'MADRUGA_VACIO', label: 'Madruga Vacío', icon: Moon, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
              { id: 'CAMBIO_CONDUCTOR', label: 'Cambio Cond.', icon: User, color: 'text-amber-400', bg: 'bg-amber-500/10' },
              { id: 'SALIDA_TARDE', label: 'Salida Tarde', icon: Clock, color: 'text-rose-400', bg: 'bg-rose-500/10' },
            ].map(action => (
              <button
                key={action.id}
                onClick={() => setActionType(action.id as ActionType)}
                className={cn(
                  "p-2 sm:p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all group",
                  actionType === action.id 
                    ? `border-emerald-500 bg-emerald-500/10` 
                    : "border-slate-800 bg-slate-900/30 hover:border-slate-700"
                )}
              >
                <action.icon className={cn("w-5 h-5 sm:w-6 sm:h-6", actionType === action.id ? action.color : "text-slate-500 group-hover:text-slate-400")} />
                <span className={cn("text-[8px] sm:text-[9px] font-black uppercase tracking-widest", actionType === action.id ? "text-white" : "text-slate-500")}>{action.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6">
            {/* Driver & Vehicle */}
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Vehículo / Móvil</label>
                <div className="relative">
                  <Bus className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10" />
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl pl-10 pr-10 py-3 text-white font-bold outline-none focus:border-emerald-500/50 transition-all appearance-none"
                  >
                    <option value="">Seleccionar Móvil...</option>
                    {vehicles.sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '')).map(v => (
                      <option 
                        key={v.id} 
                        value={v.id}
                        disabled={v.status === 'TALLER'}
                        style={{ color: v.status === 'TALLER' ? '#ef4444' : 'inherit' }}
                      >
                        {v.numero_interno} {v.status === 'TALLER' ? '(EN TALLER)' : (v.placa ? `(${v.placa})` : '')}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Conductor</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10" />
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl pl-10 pr-10 py-3 text-white font-bold outline-none focus:border-emerald-500/50 transition-all appearance-none"
                  >
                    <option value="">Seleccionar Conductor...</option>
                    {drivers.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')).map(d => (
                      <option key={d.id} value={d.id}>{d.nombre}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Hora</label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10" />
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      style={{ colorScheme: 'dark' }}
                      className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl pl-10 pr-4 py-3 text-white font-bold outline-none focus:border-emerald-500/50 transition-all min-h-[48px] touch-manipulation"
                    />
                  </div>
                </div>

                <div className="col-span-1">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Ruta / Destino</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10" />
                    <select
                      value={route}
                      onChange={(e) => setRoute(e.target.value)}
                      className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl pl-10 pr-10 py-3 text-white font-bold outline-none focus:border-emerald-500/50 transition-all appearance-none"
                    >
                      <option value="">Seleccionar...</option>
                      {COMMON_ROUTES.sort().map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                      <option value="OTRO">OTRO</option>
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* Preview */}
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Observaciones Adicionales</label>
                <textarea
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Escriba detalles adicionales aquí..."
                  className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl px-4 py-3 text-white text-xs font-medium outline-none focus:border-emerald-500/50 transition-all h-24 resize-none"
                />
              </div>

              <div className="bg-slate-950/50 border border-slate-800 rounded-2xl p-4 hidden sm:block">
                <div className="flex items-center gap-2 mb-3">
                  <Send className="w-4 h-4 text-sky-400" />
                  <span className="text-[10px] font-black text-white uppercase tracking-widest">Vista Previa Telegram</span>
                </div>
                <div className="bg-sky-500/5 border border-sky-500/20 rounded-xl p-3">
                  <p className="text-[11px] text-slate-300 whitespace-pre-wrap font-medium leading-relaxed">
                    {message}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 bg-slate-900/50 border-t border-slate-800 flex flex-col gap-3">
          <button
            onClick={handleSendTelegram}
            disabled={isSendingTelegram || !selectedDriverId}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-blue-600/20 min-h-[52px]"
          >
            {isSendingTelegram ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            Enviar Notificación Telegram
          </button>
          
          <button
            onClick={handleSave}
            disabled={isSaving || !selectedVehicleId}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-emerald-600/20 min-h-[52px]"
          >
            {isSaving ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Bus className="w-5 h-5" />}
            Guardar en Sistema
          </button>
        </div>
      </div>
    </div>
  );
};
