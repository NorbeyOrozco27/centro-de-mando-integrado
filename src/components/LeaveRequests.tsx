import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Plus, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Send, 
  Copy, 
  Search,
  Filter,
  Calendar,
  User as UserIcon,
  MessageSquare,
  AlertCircle
} from 'lucide-react';
import { firestoreService } from '../services/firestoreService';
import { notificationService } from '../services/notificationService';
import { useAuth } from '../contexts/AuthContext';
import { LeaveRequest, LeaveRequestType, Driver } from '../types';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '../lib/utils';

const REQUEST_TYPES: { value: LeaveRequestType; label: string }[] = [
  { value: 'CITA_MEDICA', label: 'Cita Médica' },
  { value: 'TEMA_LEGAL', label: 'Tema Legal' },
  { value: 'CUMPLEANOS_EUCARISTIA', label: 'Cumpleaños / Eucaristía' },
  { value: 'NO_ULTIMO_DOBLE', label: 'No hacer último doble (Exc. Pernoctas)' },
];

export const LeaveRequests: React.FC = () => {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Action Modal state
  const [actionModal, setActionModal] = useState<{
    request: LeaveRequest;
    type: 'APROBADO' | 'NO_APROBADO';
  } | null>(null);
  const [actionObservations, setActionObservations] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    driver_id: '',
    tipo: 'CITA_MEDICA' as LeaveRequestType,
    descripcion: '',
    fecha_permiso: format(new Date(), 'yyyy-MM-dd'),
  });

  const isDirector = profile?.role === 'admin' || profile?.role === 'operator';

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [reqs, drvs] = await Promise.all([
        firestoreService.getLeaveRequests(),
        firestoreService.getDrivers()
      ]);
      setRequests(reqs.sort((a, b) => (b.fecha_solicitud || '').localeCompare(a.fecha_solicitud || '')));
      setDrivers(drvs); // Keep all drivers for lookup, even inactive ones
    } catch (error) {
      console.error('Error loading leave requests:', error);
      toast.error('Error al cargar datos');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.driver_id || !formData.descripcion) {
      toast.error('Por favor complete todos los campos');
      return;
    }

    const selectedDriver = drivers.find(d => d.id === formData.driver_id);
    
    const newRequest: Omit<LeaveRequest, 'id'> = {
      driver_id: formData.driver_id,
      driver_nombre: selectedDriver?.nombre || 'Desconocido',
      tipo: formData.tipo,
      descripcion: formData.descripcion,
      fecha_permiso: formData.fecha_permiso,
      fecha_solicitud: new Date().toISOString(),
      status: 'PENDIENTE',
    };

    try {
      await firestoreService.createLeaveRequest(newRequest);
      toast.success('Solicitud enviada correctamente');
      setShowForm(false);
      setFormData({
        driver_id: '',
        tipo: 'CITA_MEDICA',
        descripcion: '',
        fecha_permiso: format(new Date(), 'yyyy-MM-dd'),
      });
      loadData();
    } catch (error) {
      console.error('Error creating request:', error);
      toast.error('Error al enviar la solicitud');
    }
  };

  const escapeHTML = (str: string) => {
    return str.replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m] || m));
  };

  const handleStatusUpdate = async (request: LeaveRequest, newStatus: 'APROBADO' | 'NO_APROBADO', observations: string = '') => {
    setIsProcessing(true);
    try {
      const update: Partial<LeaveRequest> = {
        status: newStatus,
        aprobado_por: profile?.nombre || profile?.email,
        fecha_aprobacion: new Date().toISOString(),
        observaciones_director: observations
      };

      await firestoreService.updateLeaveRequest(request.id!, update);
      
      if (newStatus === 'APROBADO') {
        // Send Telegram notification if approved
        const driver = drivers.find(d => d.id === request.driver_id);
        if (driver?.telegramChatId) {
          const typeLabel = REQUEST_TYPES.find(t => t.value === request.tipo)?.label;
          const message = `<b>✅ PERMISO APROBADO</b>\n\n` +
            `<b>Conductor:</b> ${escapeHTML(request.driver_nombre)}\n` +
            `<b>Tipo:</b> ${escapeHTML(typeLabel || '')}\n` +
            `<b>Fecha:</b> ${format(new Date(request.fecha_permiso + 'T00:00:00'), 'PPP', { locale: es })}\n` +
            `<b>Motivo:</b> ${escapeHTML(request.descripcion)}\n` +
            (observations ? `<b>Observaciones:</b> ${escapeHTML(observations)}\n` : '') +
            `\n<i>Autorizado por: ${escapeHTML(profile?.nombre || 'Dirección de Operaciones')}</i>`;
          
          const toastId = toast.loading('Enviando notificación por Telegram...');
          const sent = await notificationService.sendTelegramMessage(message, { chat_id: driver.telegramChatId });
          
          if (sent) {
            await firestoreService.updateLeaveRequest(request.id!, { telegram_sent: true });
            toast.success('Notificación enviada al conductor', { id: toastId });
          } else {
            toast.error('Error al enviar notificación por Telegram. Verifique la configuración del Bot.', { id: toastId });
          }
        } else {
          toast.info('Permiso aprobado. El conductor no tiene ID de Telegram configurado.', {
            description: 'Debe configurar el ID en la sección de Conductores para enviar notificaciones.'
          });
        }
      }

      toast.success(`Solicitud ${newStatus === 'APROBADO' ? 'aprobada' : 'rechazada'}`);
      setActionModal(null);
      setActionObservations('');
      loadData();
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Error al actualizar el estado');
    } finally {
      setIsProcessing(false);
    }
  };

  const copyRejectionMessage = (request: LeaveRequest) => {
    const typeLabel = REQUEST_TYPES.find(t => t.value === request.tipo)?.label;
    const message = `*SOLICITUD DE PERMISO NO APROBADA*\n\n` +
      `Hola ${request.driver_nombre}, tu solicitud de permiso para "${typeLabel}" el día ${request.fecha_permiso} no ha sido aprobada.\n\n` +
      (request.observaciones_director ? `Motivo: ${request.observaciones_director}\n\n` : '') +
      `Por favor comunícate con la oficina para más información.`;
    
    navigator.clipboard.writeText(message);
    toast.success('Mensaje copiado al portapapeles');
  };

  const filteredRequests = requests.filter(req => {
    const matchesSearch = req.driver_nombre.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         req.descripcion.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'ALL' || req.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileText className="text-blue-500" />
            Gestión de Permisos
          </h2>
          <p className="text-slate-400">Solicitudes y aprobaciones de permisos para conductores</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
        >
          {showForm ? <XCircle className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          {showForm ? 'Cancelar' : 'Nueva Solicitud'}
        </button>
      </div>

      {showForm && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 animate-in fade-in slide-in-from-top-4 duration-300">
          <h3 className="text-lg font-semibold text-white mb-4">Registrar Nueva Solicitud</h3>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-400">Conductor</label>
              <select
                value={formData.driver_id}
                onChange={(e) => setFormData({ ...formData, driver_id: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                required
              >
                <option value="">Seleccione un conductor...</option>
                {drivers.map(driver => (
                  <option key={driver.id} value={driver.id}>{driver.nombre} ({driver.cedula})</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-400">Tipo de Permiso</label>
              <select
                value={formData.tipo}
                onChange={(e) => setFormData({ ...formData, tipo: e.target.value as LeaveRequestType })}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                required
              >
                {REQUEST_TYPES.map(type => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-400">Fecha del Permiso</label>
              <input
                type="date"
                value={formData.fecha_permiso}
                onChange={(e) => setFormData({ ...formData, fecha_permiso: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium text-slate-400">Descripción / Situación</label>
              <textarea
                value={formData.descripcion}
                onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                placeholder="Describa brevemente la situación..."
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-blue-500 outline-none min-h-[100px]"
                required
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                Enviar Solicitud
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Buscar por conductor o descripción..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <Filter className="w-4 h-4 text-slate-500" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="ALL">Todos los estados</option>
              <option value="PENDIENTE">Pendientes</option>
              <option value="APROBADO">Aprobados</option>
              <option value="NO_APROBADO">No Aprobados</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-800/50 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="px-6 py-4">Conductor</th>
                <th className="px-6 py-4">Tipo / Fecha</th>
                <th className="px-6 py-4">Situación</th>
                <th className="px-6 py-4">Estado</th>
                <th className="px-6 py-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-slate-500">Cargando solicitudes...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    No se encontraron solicitudes de permiso.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-800/30 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center">
                          <UserIcon className="w-4 h-4 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-white">{req.driver_nombre}</p>
                          <p className="text-xs text-slate-500">Solicitado: {format(new Date(req.fecha_solicitud), 'dd/MM/yy HH:mm')}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                          {REQUEST_TYPES.find(t => t.value === req.tipo)?.label}
                        </span>
                        <div className="flex items-center gap-1 text-xs text-blue-400">
                          <Calendar className="w-3 h-3" />
                          {format(new Date(req.fecha_permiso + 'T00:00:00'), 'dd MMM yyyy', { locale: es })}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="max-w-xs">
                        <p className="text-sm text-slate-300 line-clamp-2 italic">"{req.descripcion}"</p>
                        {req.observaciones_director && (
                          <p className="text-xs text-amber-500 mt-1">Obs: {req.observaciones_director}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {req.status === 'PENDIENTE' && (
                          <span className="flex items-center gap-1 text-amber-500 text-xs font-medium">
                            <Clock className="w-3 h-3" /> Pendiente
                          </span>
                        )}
                        {req.status === 'APROBADO' && (
                          <div className="flex flex-col gap-1">
                            <span className="flex items-center gap-1 text-emerald-500 text-xs font-medium">
                              <CheckCircle2 className="w-3 h-3" /> Aprobado
                            </span>
                            {req.telegram_sent && (
                              <span className="text-[10px] text-blue-400 flex items-center gap-1">
                                <Send className="w-2 h-2" /> Telegram enviado
                              </span>
                            )}
                          </div>
                        )}
                        {req.status === 'NO_APROBADO' && (
                          <span className="flex items-center gap-1 text-red-500 text-xs font-medium">
                            <XCircle className="w-3 h-3" /> No Aprobado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {req.status === 'PENDIENTE' && isDirector && (
                          <>
                            <button
                              onClick={() => {
                                setActionModal({ request: req, type: 'APROBADO' });
                                setActionObservations('');
                              }}
                              className="p-2 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white rounded-lg transition-all"
                              title="Aprobar"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setActionModal({ request: req, type: 'NO_APROBADO' });
                                setActionObservations('');
                              }}
                              className="p-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-lg transition-all"
                              title="Rechazar"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {req.status === 'NO_APROBADO' && (
                          <button
                            onClick={() => copyRejectionMessage(req)}
                            className="p-2 bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white rounded-lg transition-all"
                            title="Copiar mensaje para conductor"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        )}
                        {req.status !== 'PENDIENTE' && (
                          <div className="text-[10px] text-slate-500 italic">
                            Por: {req.aprobado_por?.split('@')[0]}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Modal (Approve/Reject) */}
      {actionModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                {actionModal.type === 'APROBADO' ? (
                  <CheckCircle2 className="text-emerald-500 w-5 h-5" />
                ) : (
                  <XCircle className="text-red-500 w-5 h-5" />
                )}
                {actionModal.type === 'APROBADO' ? 'Aprobar Solicitud' : 'Rechazar Solicitud'}
              </h3>
              <button 
                onClick={() => setActionModal(null)}
                className="text-slate-500 hover:text-white transition-colors"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-500 uppercase font-black mb-1">Conductor</p>
                <p className="text-sm font-bold text-white">{actionModal.request.driver_nombre}</p>
                <p className="text-xs text-slate-400 mt-2">
                  {REQUEST_TYPES.find(t => t.value === actionModal.request.tipo)?.label} - {format(new Date(actionModal.request.fecha_permiso + 'T00:00:00'), 'dd/MM/yyyy')}
                </p>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2 ml-1">
                  {actionModal.type === 'APROBADO' ? 'Observaciones (Opcional)' : 'Motivo del Rechazo (Obligatorio)'}
                </label>
                <textarea
                  value={actionObservations}
                  onChange={(e) => setActionObservations(e.target.value)}
                  placeholder={actionModal.type === 'APROBADO' ? 'Ej: Se autoriza cambio de turno...' : 'Ej: No hay disponibilidad de relevo...'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all min-h-[100px] resize-none"
                  autoFocus
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setActionModal(null)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (actionModal.type === 'NO_APROBADO' && !actionObservations.trim()) {
                      toast.error('Debe indicar un motivo de rechazo');
                      return;
                    }
                    handleStatusUpdate(actionModal.request, actionModal.type, actionObservations);
                  }}
                  disabled={isProcessing}
                  className={cn(
                    "flex-[2] py-3 text-white font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2",
                    actionModal.type === 'APROBADO' 
                      ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/20" 
                      : "bg-red-600 hover:bg-red-500 shadow-red-900/20",
                    isProcessing && "opacity-50 cursor-not-allowed"
                  )}
                >
                  {isProcessing ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <>
                      {actionModal.type === 'APROBADO' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                      {actionModal.type === 'APROBADO' ? 'Confirmar Aprobación' : 'Confirmar Rechazo'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-blue-600/10 border border-blue-600/20 rounded-xl p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
        <div className="text-sm text-slate-300">
          <p className="font-semibold text-blue-400 mb-1">Información sobre Notificaciones</p>
          <p>Al aprobar una solicitud, el sistema intentará enviar automáticamente un mensaje de confirmación al Telegram del conductor si este tiene su ID configurado. Para las solicitudes rechazadas, puede copiar el mensaje formateado para enviárselo manualmente.</p>
        </div>
      </div>
    </div>
  );
};
