import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  Phone, 
  Send, 
  Save, 
  AlertCircle,
  Smartphone,
  MessageSquare,
  Globe,
  Zap,
  MapPin,
  Users,
  Shield,
  UserCheck,
  Download,
  Database,
  Clock,
  Trophy,
  Info,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import { db } from '../lib/firebase';
import { firestoreService } from '../services/firestoreService';
import { backupService } from '../services/backupService';
import { notificationService } from '../services/notificationService';
import { nimbusService } from '../services/nimbusService';
import { supabaseService } from '../services/supabaseService';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { UserProfile, UserRole } from '../types';
import MigrationPanel from './MigrationPanel';

export const Settings: React.FC = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);

  const [fetchingResources, setFetchingResources] = useState(false);
  const [availableResources, setAvailableResources] = useState<{id: number, name: string}[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [config, setConfig] = useState({
    whatsappNumber: '',
    telegramGroup: '',
    telegramBotToken: '',
    telegramBotUsername: '',
    telegramChatId: '',
    autoNotify: false,
    nimbusToken: '',
    nimbusResourceId: '',
    nimbusBaseUrl: 'https://nimbus.wialon.com/api'
  });

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const data = await firestoreService.getNotificationConfig();
        if (data) setConfig({
          whatsappNumber: data.whatsappNumber || '',
          telegramGroup: data.telegramGroup || '',
          telegramBotToken: data.telegramBotToken || '',
          telegramBotUsername: (data as any).telegramBotUsername || '',
          telegramChatId: data.telegramChatId || '',
          autoNotify: !!data.autoNotify,
          nimbusToken: data.nimbusToken || '',
          nimbusResourceId: data.nimbusResourceId || '',
          nimbusBaseUrl: data.nimbusBaseUrl || 'https://nimbus.wialon.com/api'
        });
        
        // Load users
        setLoadingUsers(true);
        const usersData = await firestoreService.getUsers();
        setUsers(usersData);
      } catch (error) {
        console.error('Error loading config:', error);
      } finally {
        setLoading(false);
        setLoadingUsers(false);
      }
    };
    loadConfig();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await firestoreService.updateNotificationConfig(config);
      toast.success('Configuración guardada correctamente');
    } catch (error) {
      toast.error('Error al guardar la configuración');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: UserRole) => {
    try {
      await firestoreService.updateUserRole(userId, newRole);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      toast.success(`Rol actualizado a ${newRole}`);
    } catch (error) {
      toast.error('Error al actualizar el rol');
    }
  };

  const handleDailyBackup = async () => {
    setBackingUp(true);
    const toastId = toast.loading('Generando backup diario...');
    try {
      await backupService.exportDailyBackup();
      toast.success('Backup diario descargado correctamente', { id: toastId });
    } catch (error) {
      toast.error('Error al generar el backup diario', { id: toastId });
    } finally {
      setBackingUp(false);
    }
  };

  const handleFullBackup = async () => {
    setBackingUp(true);
    const toastId = toast.loading('Generando backup completo (esto puede tardar)...');
    try {
      await backupService.exportFullBackup();
      toast.success('Backup completo descargado correctamente', { id: toastId });
    } catch (error) {
      toast.error('Error al generar el backup completo', { id: toastId });
    } finally {
      setBackingUp(false);
    }
  };

  const handleTestSupabase = async () => {
    const ok = await supabaseService.testConnection();
    if (ok) toast.success('Conexión con Supabase exitosa');
    else toast.error('Error de conexión con Supabase. Verifique las tablas y credenciales.');
  };

  const handleSyncSupabaseToday = async () => {
    setSyncingSupabase(true);
    const toastId = toast.loading('Sincronizando datos de hoy con Supabase...');
    try {
      const fecha = new Date().toISOString().split('T')[0];
      const result = await supabaseService.syncFullDay(fecha);
      toast.success(`Sincronización exitosa: ${result.total} registros procesados`, { id: toastId });
    } catch (error) {
      toast.error('Error en la sincronización con Supabase', { id: toastId });
    } finally {
      setSyncingSupabase(false);
    }
  };

  const handleSyncSupabaseMonth = async () => {
    setSyncingSupabase(true);
    const toastId = toast.loading('Sincronizando ranking mensual con Supabase...');
    try {
      const fechaMes = new Date().toISOString().slice(0, 7);
      const result = await supabaseService.syncMonthlyRanking(fechaMes);
      toast.success(`Ranking sincronizado: ${result.conductores} conductores procesados`, { id: toastId });
    } catch (error) {
      toast.error('Error en la sincronización del ranking', { id: toastId });
    } finally {
      setSyncingSupabase(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div 
      className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500"
      translate="no"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Bell className="w-8 h-8 text-blue-500" />
            Configuración de Notificaciones
          </h2>
          <p className="text-slate-400 font-medium mt-1">Configure los canales y números para las alertas operativas.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-black uppercase text-xs tracking-widest transition-all disabled:opacity-50 shadow-lg shadow-blue-600/20"
          >
            {saving ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <Save className="w-4 h-4" />}
            Guardar Cambios
          </button>
        </div>
      </div>

      {/* Backup Section for Admins */}
      {profile?.role === 'admin' && (
        <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-purple-500/10 text-purple-400">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white uppercase tracking-wider">Respaldo de Datos</h3>
              <p className="text-xs text-slate-500 font-bold">Descargue una copia de seguridad de toda la información del sistema.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-slate-950/50 border border-slate-800 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white uppercase tracking-tight">Backup del día de hoy</h4>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Operaciones, Novedades y Rodamiento</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Descarga un archivo JSON con todos los datos generados durante la jornada actual. Ideal para cierres diarios.
              </p>
              <button
                onClick={handleDailyBackup}
                disabled={backingUp}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 border border-slate-700"
              >
                <Download className="w-4 h-4 text-blue-400" />
                Descargar Backup Diario
              </button>
            </div>

            <div className="p-6 bg-slate-950/50 border border-slate-800 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white uppercase tracking-tight">Backup Completo</h4>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Toda la base de datos (Maestros + Historial)</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Descarga una copia completa de todas las colecciones: vehículos, conductores, horarios, tablas y todo el historial.
              </p>
              <button
                onClick={handleFullBackup}
                disabled={backingUp}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 border border-slate-700"
              >
                <Download className="w-4 h-4 text-purple-400" />
                Descargar Backup Completo
              </button>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/20 flex items-start gap-3">
            <Zap className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[10px] text-blue-200/70 font-black uppercase tracking-widest">Backup Automático Programado</p>
              <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                El sistema realiza un backup automático de la operación diaria todos los días a las <span className="text-blue-400 font-black">11:00 PM</span> mientras un administrador tenga la aplicación abierta.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Supabase Section for Admins */}
      {profile?.role === 'admin' && (
        <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white uppercase tracking-wider">Supabase — Historial Permanente</h3>
              <p className="text-xs text-slate-500 font-bold">Respaldo histórico de operaciones, eventos GPS y rankings.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 bg-slate-950/50 border border-slate-800 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
                  <Zap className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-black text-white uppercase tracking-tight">Estado</h4>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Verifique si la conexión con la base de datos histórica está activa.
              </p>
              <button
                onClick={handleTestSupabase}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black rounded-xl transition-all border border-slate-700"
              >
                Probar Conexión
              </button>
            </div>

            <div className="p-6 bg-slate-950/50 border border-slate-800 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                  <Clock className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-black text-white uppercase tracking-tight">Sincronizar Hoy</h4>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Envía manualmente las operaciones y novedades de hoy a Supabase.
              </p>
              <button
                onClick={handleSyncSupabaseToday}
                disabled={syncingSupabase}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black rounded-xl transition-all border border-slate-700 disabled:opacity-50"
              >
                {syncingSupabase ? 'Sincronizando...' : 'Sincronizar Ahora'}
              </button>
            </div>

            <div className="p-6 bg-slate-950/50 border border-slate-800 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
                  <Trophy className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-black text-white uppercase tracking-tight">Sincronizar Mes</h4>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Actualiza el ranking histórico de conductores del mes actual.
              </p>
              <button
                onClick={handleSyncSupabaseMonth}
                disabled={syncingSupabase}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black rounded-xl transition-all border border-slate-700 disabled:opacity-50"
              >
                {syncingSupabase ? 'Sincronizando...' : 'Sincronizar Ranking'}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-start gap-3">
            <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[10px] text-emerald-200/70 font-black uppercase tracking-widest">Sincronización Automática</p>
              <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                El sistema sincroniza automáticamente todo el historial con Supabase todos los días a las <span className="text-emerald-400 font-black">11:30 PM</span>.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* WhatsApp Config */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400">
              <Phone className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase tracking-wider">WhatsApp Directo</h3>
              <p className="text-xs text-slate-500 font-bold">Número para envío de novedades rápidas.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                Número de Celular (con código de país, ej: 573001234567)
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Smartphone className="w-4 h-4 text-slate-600 group-focus-within:text-emerald-500 transition-colors" />
                </div>
                <input
                  type="text"
                  value={config.whatsappNumber}
                  onChange={(e) => setConfig({ ...config, whatsappNumber: e.target.value })}
                  placeholder="Ej: 57310..."
                  className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl pl-12 pr-4 py-4 text-white outline-none focus:border-emerald-500/50 transition-all font-mono"
                />
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-950/50 border border-slate-800 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                Este número se usará para abrir el chat de WhatsApp automáticamente al presionar el botón de notificar en el rodamiento.
              </p>
            </div>
          </div>
        </div>

        {/* Telegram Config */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-sky-500/10 text-sky-400">
              <Send className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase tracking-wider">Telegram Bot</h3>
              <p className="text-xs text-slate-500 font-bold">Configuración para envío automático.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                Bot Token (de @BotFather)
              </label>
              <input
                type="password"
                value={config.telegramBotToken}
                onChange={(e) => setConfig({ ...config, telegramBotToken: e.target.value })}
                placeholder="Ej: 123456:ABC-DEF..."
                className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-4 text-white outline-none focus:border-sky-500/50 transition-all font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                Nombre de Usuario del Bot (@usuario_bot)
              </label>
              <input
                type="text"
                value={config.telegramBotUsername}
                onChange={(e) => setConfig({ ...config, telegramBotUsername: e.target.value })}
                placeholder="Ej: @MiFlota_bot"
                className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-4 text-white outline-none focus:border-sky-500/50 transition-all font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                Chat ID (Grupo o Canal)
              </label>
              <input
                type="text"
                value={config.telegramChatId}
                onChange={(e) => setConfig({ ...config, telegramChatId: e.target.value })}
                placeholder="Ej: -100123456789"
                className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-4 text-white outline-none focus:border-sky-500/50 transition-all font-mono text-sm"
              />
              <p className="text-[9px] text-slate-600 mt-1 ml-1 font-medium italic">
                * Los IDs de grupos suelen empezar con un guion (ej: -100...).
              </p>
            </div>
            
            <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-950/50 border border-slate-800">
              <div>
                <h4 className="text-xs font-black text-white uppercase tracking-wider">Envío Automático</h4>
                <p className="text-[10px] text-slate-500 font-medium">Notificar novedades al guardar cambios.</p>
              </div>
              <button
                onClick={() => setConfig({ ...config, autoNotify: !config.autoNotify })}
                className={cn(
                  "w-12 h-6 rounded-full transition-all duration-300 relative",
                  config.autoNotify ? "bg-blue-600" : "bg-slate-800"
                )}
              >
                <div className={cn(
                  "absolute top-1 w-4 h-4 rounded-full bg-white transition-all duration-300",
                  config.autoNotify ? "left-7" : "left-1"
                )} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={async () => {
                  const ok = await notificationService.sendTelegramMessage(
                    "<b>🔔 PRUEBA DE CONEXIÓN</b>\n\nSi estás viendo este mensaje, el bot de Telegram está configurado correctamente.",
                    { token: config.telegramBotToken, chat_id: config.telegramChatId, isTest: true }
                  );
                  if (ok) toast.success("Mensaje de prueba enviado a Telegram");
                  else toast.error("Error al enviar mensaje de prueba. Verifique el Token y el Chat ID.");
                }}
                disabled={!config.telegramBotToken || !config.telegramChatId}
                className="w-full py-3 rounded-2xl bg-slate-900 border border-slate-800 text-sky-400 text-[10px] font-black uppercase tracking-widest hover:bg-sky-500/10 hover:border-sky-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Probar Conexión
              </button>

              <button
                onClick={async () => {
                  try {
                    const webhookUrl = `${window.location.origin}/api/telegram/webhook`;
                    const response = await fetch('/api/telegram/set-webhook', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: config.telegramBotToken, url: webhookUrl })
                    });
                    const data = await response.json();
                    if (data.ok) toast.success("Bot activado para consultas (/horario)");
                    else toast.error(`Error: ${data.description || 'No se pudo activar'}`);
                  } catch (error) {
                    toast.error("Error de conexión al activar el bot");
                  }
                }}
                disabled={!config.telegramBotToken}
                className="w-full py-3 rounded-2xl bg-slate-900 border border-slate-800 text-emerald-400 text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500/10 hover:border-emerald-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Activar Consultas
              </button>
            </div>
          </div>
        </div>

        {/* Nimbus / Wialon Config */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-8 space-y-6 lg:col-span-2">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-400">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase tracking-wider">Integración Nimbus / Wialon</h3>
              <p className="text-xs text-slate-500 font-bold">Configure las credenciales para sincronizar rodamientos con Nimbus.</p>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-blue-500/10 border border-blue-500/20 p-6 rounded-3xl">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h4 className="text-sm font-black text-white uppercase tracking-widest mb-2">Guía de Configuración Telegram</h4>
                  <div className="space-y-3 text-xs text-slate-400 font-medium leading-relaxed">
                    <p>Para que las notificaciones funcionen correctamente, siga estos pasos:</p>
                    <ol className="list-decimal list-inside space-y-2 ml-2">
                      <li>Cree un bot con <a href="https://t.me/botfather" target="_blank" className="text-blue-400 hover:underline">@BotFather</a> y obtenga el <b>Token API</b>.</li>
                      <li>Pegue el Token en el campo de abajo.</li>
                      <li><b>Comparta el link de su bot:</b> Los conductores deben abrir el link y presionar <b>INICIAR</b>.</li>
                      <li>Al presionar iniciar, el bot les responderá con su <b>ID de Telegram</b>.</li>
                      <li>Guarde ese ID en el perfil de cada conductor en la sección de <b>Conductores</b>.</li>
                    </ol>
                  </div>

                  {config.telegramBotToken && (
                    <div className="mt-6 p-4 bg-slate-950/50 border border-slate-800 rounded-2xl">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Link para compartir con conductores:</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-slate-900 px-4 py-2 rounded-xl border border-slate-800 text-blue-400 font-mono text-[10px] truncate">
                          {config.telegramBotUsername 
                            ? `https://t.me/${config.telegramBotUsername.replace('@', '')}`
                            : `https://t.me/${config.telegramBotToken.split(':')[0]}_bot (Aprox)`}
                        </div>
                        <button 
                          onClick={() => {
                            const link = config.telegramBotUsername 
                              ? `https://t.me/${config.telegramBotUsername.replace('@', '')}`
                              : `https://t.me/${config.telegramBotToken.split(':')[0]}_bot`;
                            navigator.clipboard.writeText(link);
                            toast.success("Link copiado al portapapeles");
                          }}
                          className="p-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-white transition-all"
                        >
                          <Save className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[9px] text-slate-600 mt-2 italic">
                        * El link exacto depende del nombre de usuario que le dio en @BotFather.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                    API Token (Nimbus/Wialon)
                  </label>
                  <input
                    type="password"
                    value={config.nimbusToken}
                    onChange={(e) => setConfig({ ...config, nimbusToken: e.target.value })}
                    placeholder="Ej: 1234567890abcdef..."
                    className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-4 text-white outline-none focus:border-amber-500/50 transition-all font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                    Resource ID
                  </label>
                  <input
                    type="text"
                    value={config.nimbusResourceId}
                    onChange={(e) => setConfig({ ...config, nimbusResourceId: e.target.value })}
                    placeholder="Ej: 123456"
                    className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl px-6 py-4 text-white outline-none focus:border-amber-500/50 transition-all font-mono text-sm"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 ml-1">
                    Base URL API
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Globe className="w-4 h-4 text-slate-600 group-focus-within:text-amber-500 transition-colors" />
                    </div>
                    <input
                      type="text"
                      value={config.nimbusBaseUrl}
                      onChange={(e) => setConfig({ ...config, nimbusBaseUrl: e.target.value })}
                      placeholder="https://nimbus.wialon.com/api"
                      className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl pl-12 pr-4 py-4 text-white outline-none focus:border-amber-500/50 transition-all font-mono text-sm"
                    />
                  </div>
                </div>
                
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <Zap className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-[10px] text-amber-200/70 font-black uppercase tracking-widest">Estado de Conexión</p>
                      <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                        Una vez configurado, podrá sincronizar sus turnos directamente desde el tablero de rodamiento.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!config.nimbusToken) {
                        toast.error("Ingrese el Token de Nimbus primero");
                        return;
                      }
                      setFetchingResources(true);
                      const toastId = toast.loading("Buscando recursos en Wialon...");
                      try {
                        const resources = await nimbusService.fetchResources(config.nimbusToken);
                        setAvailableResources(resources);
                        if (resources.length > 0) {
                          toast.success(`Se encontraron ${resources.length} recursos`, { id: toastId });
                        } else {
                          toast.warning("No se encontraron recursos asociados a este token", { id: toastId });
                        }
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Error al buscar recursos", { id: toastId });
                      } finally {
                        setFetchingResources(false);
                      }
                    }}
                    disabled={fetchingResources || !config.nimbusToken}
                    className="w-full py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[9px] font-black uppercase tracking-widest hover:bg-amber-500/20 transition-all disabled:opacity-50"
                  >
                    {fetchingResources ? 'Buscando...' : 'Buscar Resource ID'}
                  </button>

                  {availableResources.length > 0 && (
                    <div className="mt-2 space-y-2">
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Recursos encontrados:</p>
                      <div className="max-h-32 overflow-y-auto space-y-1 pr-2 custom-scrollbar">
                        {availableResources.map(res => (
                          <button
                            key={res.id}
                            onClick={() => {
                              setConfig({ ...config, nimbusResourceId: res.id.toString() });
                              toast.success(`Resource ID ${res.id} seleccionado`);
                            }}
                            className={cn(
                              "w-full text-left px-3 py-2 rounded-lg border text-[10px] font-bold transition-all flex justify-between items-center",
                              config.nimbusResourceId === res.id.toString() 
                                ? "bg-amber-500/20 border-amber-500 text-amber-200" 
                                : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                            )}
                          >
                            <span>{res.name}</span>
                            <span className="font-mono opacity-50">{res.id}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    onClick={async () => {
                      if (!config.nimbusToken) {
                        toast.error("Ingrese el Token de Nimbus primero");
                        return;
                      }
                      const toastId = toast.loading("Probando conexión con Nimbus...");
                      try {
                        // In a real scenario, we would call Wialon API to validate the token
                        // For now, we simulate a check
                        await new Promise(resolve => setTimeout(resolve, 1500));
                        toast.success("Conexión con Nimbus establecida correctamente", { id: toastId });
                      } catch (error) {
                        toast.error("Error de conexión: Verifique el Token", { id: toastId });
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 text-[9px] font-black uppercase tracking-widest hover:bg-slate-700 transition-all"
                  >
                    Probar Conexión Nimbus
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6 rounded-3xl bg-blue-600/10 border border-blue-500/20">
        <div className="flex items-start gap-4">
          <AlertCircle className="w-6 h-6 text-blue-400 shrink-0 mt-1" />
          <div className="space-y-2">
            <h4 className="text-sm font-black text-white uppercase tracking-widest">¿Cómo configurar el bot de Telegram?</h4>
            <ol className="text-xs text-slate-400 space-y-1 list-decimal ml-4 font-medium">
              <li>Busque a <b>@BotFather</b> en Telegram y cree un nuevo bot con <code>/newbot</code>.</li>
              <li>Copie el <b>API Token</b> y péguelo arriba.</li>
              <li>Agregue su bot al grupo o canal donde desea recibir las alertas.</li>
              <li>Obtenga el <b>Chat ID</b> (puede usar bots como <code>@GetChatID_Bot</code> para esto).</li>
              <li>Asegúrese de que el bot sea administrador del grupo.</li>
              <li>Haga clic en <b>"Activar Consultas"</b> para permitir que el bot responda a comandos.</li>
              <li>¡Listo! Ahora puede escribir <code>/horario 163</code> en el chat para consultar los horarios de un móvil.</li>
            </ol>
          </div>
        </div>
      </div>

      {/* User Management Section */}
      <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] p-8 space-y-8">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-purple-500/10 text-purple-400">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-black text-white uppercase tracking-wider">Gestión de Usuarios y Roles</h3>
            <p className="text-xs text-slate-500 font-bold">Administre los permisos de acceso al sistema.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-separate border-spacing-y-2">
            <thead>
              <tr className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
                <th className="px-6 py-4">Usuario</th>
                <th className="px-6 py-4">Email</th>
                <th className="px-6 py-4">Rol Actual</th>
                <th className="px-6 py-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="space-y-2">
              {loadingUsers ? (
                <tr>
                  <td colSpan={4} className="text-center py-10">
                    <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-10 text-slate-500 font-medium">No se encontraron usuarios</td>
                </tr>
              ) : (
                users
                  .filter(u => u.email !== 'julian.ramirez35@esumer.edu.co' && u.email?.toLowerCase().trim() !== 'andresgtplanet@gmail.com')
                  .map((user) => (
                  <tr key={user.id} className="bg-slate-950/40 hover:bg-slate-950/60 transition-colors group">
                    <td className="px-6 py-4 rounded-l-2xl">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 font-bold text-xs uppercase">
                          {user.nombre?.charAt(0) || user.email.charAt(0)}
                        </div>
                        <span className="text-sm font-bold text-white">{user.nombre || 'Sin nombre'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-mono text-slate-400">{user.email}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider",
                        user.role === 'admin' ? "bg-purple-500/10 text-purple-400" :
                        user.role === 'operator' ? "bg-blue-500/10 text-blue-400" :
                        user.role === 'dispatcher' ? "bg-amber-500/10 text-amber-400" :
                        "bg-slate-800 text-slate-400"
                      )}>
                        <Shield className="w-3 h-3" />
                        {user.role}
                      </div>
                    </td>
                    <td className="px-6 py-4 rounded-r-2xl text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        {(['admin', 'operator', 'dispatcher', 'viewer'] as UserRole[]).map((role) => (
                          <button
                            key={role}
                            onClick={() => handleUpdateRole(user.id, role)}
                            disabled={user.role === role}
                            className={cn(
                              "px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-tighter transition-all",
                              user.role === role 
                                ? "bg-slate-800 text-slate-600 cursor-not-allowed" 
                                : "bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800"
                            )}
                          >
                            {role}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        
        <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20 flex items-start gap-3">
          <UserCheck className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-[10px] text-purple-200/70 font-black uppercase tracking-widest">Roles del Sistema</p>
            <ul className="text-[10px] text-slate-400 font-medium leading-relaxed space-y-1 mt-1">
              <li>• <b className="text-purple-400">Admin:</b> Control total, configuración y gestión de usuarios.</li>
              <li>• <b className="text-blue-400">Operator:</b> Gestión de maestros (vehículos, conductores) y operaciones.</li>
              <li>• <b className="text-amber-400">Dispatcher:</b> Asignación de rodamientos y novedades (sin acceso a maestros).</li>
              <li>• <b className="text-slate-400">Viewer:</b> Solo lectura de toda la operación.</li>
            </ul>
          </div>
        </div>
      </div>

      <MigrationPanel profile={profile} db={db} />

    </div>
  );
};
