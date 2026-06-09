import React, { useState, useEffect } from 'react';
import { 
  Wrench, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Calendar, 
  Search, 
  Plus, 
  History, 
  TrendingUp,
  ArrowRight,
  Printer,
  Pencil,
  Trash2,
  X
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { firestoreService } from '../services/firestoreService';
import { TallerRegistro, Vehicle, ScheduleTable } from '../types';
import { format, differenceInHours, parseISO, startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { cn } from '../lib/utils';

export const TallerImpacto: React.FC = () => {
  const { profile } = useAuth();
  const [activos, setActivos] = useState<TallerRegistro[]>([]);
  const [registrosFecha, setRegistrosFecha] = useState<TallerRegistro[]>([]);
  const [historial, setHistorial] = useState<TallerRegistro[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tables, setTables] = useState<ScheduleTable[]>([]);
  const [fechaConsulta, setFechaConsulta] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [showEntradaForm, setShowEntradaForm] = useState(false);
  const [showSalidaModal, setShowSalidaModal] = useState(false);
  const [selectedRegistro, setSelectedRegistro] = useState<TallerRegistro | null>(null);

  // Form states
  const [newRegistro, setNewRegistro] = useState({
    vehicle_id: '',
    tabla_id: '',
    fecha_entrada: format(new Date(), 'yyyy-MM-dd'),
    hora_entrada: format(new Date(), 'HH:mm')
  });

  const [salidaData, setSalidaData] = useState({
    fecha_salida: format(new Date(), 'yyyy-MM-dd'),
    hora_salida: format(new Date(), 'HH:mm')
  });

  // Edit states
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRegistro, setEditingRegistro] = useState<TallerRegistro | null>(null);
  const [editFormData, setEditFormData] = useState({
    vehicle_id: '',
    tabla_id: '',
    fecha_entrada: '',
    hora_entrada: '',
    fecha_salida: '',
    hora_salida: '',
    horas_parado: 0,
    turnos_cancelados: 0,
    activo: false
  });

  const [currentTime, setCurrentTime] = useState(new Date());

  const loadData = async () => {
    try {
      setLoading(true);
      const [allVehicles, allTables, allRegistros, activosRes] = await Promise.all([
        firestoreService.getVehicles(),
        firestoreService.getTables(),
        firestoreService.getTallerRegistros(),
        firestoreService.getTallerActivos()
      ]);

      setVehicles(allVehicles);
      setTables(allTables);
      setActivos(activosRes);
      
      // Historial: últimos 30 cerrados ordenados por horas_parado desc
      const closed = allRegistros
        .filter(r => !r.activo)
        .sort((a, b) => (b.horas_parado || 0) - (a.horas_parado || 0))
        .slice(0, 30);
      setHistorial(closed);

      // Registros por fecha: activos ese día o que entraron ese día
      const porFecha = allRegistros.filter(r => {
        const entraEseDia = r.fecha_entrada === fechaConsulta;
        const estabaActivo = r.fecha_entrada <= fechaConsulta && (r.activo || (r.fecha_salida && r.fecha_salida >= fechaConsulta));
        return entraEseDia || estabaActivo;
      });
      setRegistrosFecha(porFecha);

    } catch (error) {
      console.error('Error loading workshop data:', error);
      toast.error('Error al cargar datos del taller');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5 * 60 * 1000);
    const timeInterval = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => {
      clearInterval(interval);
      clearInterval(timeInterval);
    };
  }, [fechaConsulta]);

  const diffHoras = (start: string, end: string) => {
    try {
      const startDate = new Date(start.replace(' ', 'T'));
      const endDate = new Date(end.replace(' ', 'T'));
      return Math.max(0, differenceInHours(endDate, startDate));
    } catch (e) {
      return 0;
    }
  };

  const contarTurnosCancelados = async (vehicleId: string, fechaInicio: string, fechaFin: string): Promise<number> => {
    const ops = await firestoreService.getDailyOperationsByVehicle(vehicleId, fechaInicio, fechaFin);
    return ops.filter(op => op.status === 'TALLER' || op.status === 'CANCELADO').length;
  };

  const handleCreateRegistro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRegistro.vehicle_id) {
      toast.error('Seleccione un vehículo');
      return;
    }

    const vehicle = vehicles.find(v => v.id === newRegistro.vehicle_id);
    const table = tables.find(t => t.id === newRegistro.tabla_id);

    const registro: Omit<TallerRegistro, 'id'> = {
      vehicle_id: newRegistro.vehicle_id,
      numero_interno: vehicle?.numero_interno || 'N/A',
      tabla_id: newRegistro.tabla_id || undefined,
      tabla_numero: table?.numero_tabla || undefined,
      fecha_entrada: newRegistro.fecha_entrada,
      hora_entrada: newRegistro.hora_entrada,
      activo: true,
      registrado_por: profile?.nombre || profile?.email || 'Sistema',
      created_at: new Date().toISOString()
    };

    try {
      await firestoreService.createTallerRegistro(registro);
      toast.success('Vehículo ingresado al taller');
      setShowEntradaForm(false);
      setNewRegistro({
        vehicle_id: '',
        tabla_id: '',
        fecha_entrada: format(new Date(), 'yyyy-MM-dd'),
        hora_entrada: format(new Date(), 'HH:mm')
      });
      loadData();
    } catch (error) {
      toast.error('Error al registrar entrada');
    }
  };

  const handleCloseRegistro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegistro) return;

    try {
      const horasParado = diffHoras(
        `${selectedRegistro.fecha_entrada} ${selectedRegistro.hora_entrada}`,
        `${salidaData.fecha_salida} ${salidaData.hora_salida}`
      );
      
      const turnosCancelados = await contarTurnosCancelados(
        selectedRegistro.vehicle_id,
        selectedRegistro.fecha_entrada,
        salidaData.fecha_salida
      );

      await firestoreService.closeTallerRegistro(
        selectedRegistro.id!,
        selectedRegistro.vehicle_id,
        salidaData.fecha_salida,
        salidaData.hora_salida,
        horasParado,
        turnosCancelados
      );

      toast.success('Salida de taller registrada');
      setShowSalidaModal(false);
      setSelectedRegistro(null);
      loadData();
    } catch (error) {
      toast.error('Error al registrar salida');
    }
  };

  const handleOpenEdit = (reg: TallerRegistro) => {
    setEditingRegistro(reg);
    setEditFormData({
      vehicle_id: reg.vehicle_id,
      tabla_id: reg.tabla_id || '',
      fecha_entrada: reg.fecha_entrada,
      hora_entrada: reg.hora_entrada,
      fecha_salida: reg.fecha_salida || '',
      hora_salida: reg.hora_salida || '',
      horas_parado: reg.horas_parado || 0,
      turnos_cancelados: reg.turnos_cancelados || 0,
      activo: reg.activo
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRegistro || !editingRegistro.id) return;

    try {
      const vehicle = vehicles.find(v => v.id === editFormData.vehicle_id);
      const table = tables.find(t => t.id === editFormData.tabla_id);

      const updates: Partial<TallerRegistro> = {
        vehicle_id: editFormData.vehicle_id,
        numero_interno: vehicle?.numero_interno || editingRegistro.numero_interno,
        tabla_id: editFormData.tabla_id || null as any,
        tabla_numero: table?.numero_tabla || null as any,
        fecha_entrada: editFormData.fecha_entrada,
        hora_entrada: editFormData.hora_entrada,
        activo: editFormData.activo,
        horas_parado: editFormData.activo ? 0 : Number(editFormData.horas_parado),
        turnos_cancelados: editFormData.activo ? 0 : Number(editFormData.turnos_cancelados),
      };

      if (!editFormData.activo) {
        updates.fecha_salida = editFormData.fecha_salida || format(new Date(), 'yyyy-MM-dd');
        updates.hora_salida = editFormData.hora_salida || format(new Date(), 'HH:mm');
      } else {
        updates.fecha_salida = null as any;
        updates.hora_salida = null as any;
      }

      await firestoreService.updateTallerRegistro(editingRegistro.id, updates);

      // If status changed (e.g. from active to inactive, or vice versa), update the vehicle status if needed
      if (editingRegistro.activo !== editFormData.activo) {
        await firestoreService.updateVehicle(
          editFormData.vehicle_id, 
          { status: editFormData.activo ? 'TALLER' : 'OPERATIVO' }
        );
      }

      toast.success('Registro de taller actualizado con éxito');
      setShowEditModal(false);
      setEditingRegistro(null);
      loadData();
    } catch (error) {
      console.error('Error updating taller registro:', error);
      toast.error('Error al actualizar el registro');
    }
  };

  const handleDeleteRegistro = async (id: string, vehicleId: string, isActive: boolean) => {
    if (!window.confirm('¿Está seguro de que desea eliminar este registro del taller? Esta acción no se puede deshacer.')) {
      return;
    }

    try {
      await firestoreService.deleteTallerRegistro(id, vehicleId, isActive);
      toast.success('Registro de taller eliminado');
      loadData();
    } catch (error) {
      console.error('Error deleting taller registro:', error);
      toast.error('Error al eliminar el registro');
    }
  };

  useEffect(() => {
    if (!editFormData.activo && editFormData.fecha_entrada && editFormData.hora_entrada && editFormData.fecha_salida && editFormData.hora_salida) {
      const hrs = diffHoras(
        `${editFormData.fecha_entrada} ${editFormData.hora_entrada}`,
        `${editFormData.fecha_salida} ${editFormData.hora_salida}`
      );
      setEditFormData(prev => ({ ...prev, horas_parado: hrs }));
    }
  }, [
    editFormData.activo,
    editFormData.fecha_entrada,
    editFormData.hora_entrada,
    editFormData.fecha_salida,
    editFormData.hora_salida
  ]);

  const formatElapsedTime = (fechaEntrada: string, horaEntrada: string) => {
    try {
      const start = new Date(`${fechaEntrada}T${horaEntrada}`);
      const diff = differenceInHours(currentTime, start);
      const days = Math.floor(diff / 24);
      const hours = diff % 24;
      
      if (days > 0) return `${days}d ${hours}h`;
      return `${hours}h`;
    } catch (e) {
      return 'N/A';
    }
  };

  const exportExecutivePDF = () => {
    try {
      const doc = new jsPDF();
      
      // 1. Header & Title block
      doc.setFillColor(30, 41, 59); // Slate-800
      doc.rect(0, 0, 210, 40, 'F');
      
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text('INFORME EJECUTIVO DE TALLER E IMPACTO', 14, 18);
      
      doc.setFontSize(10);
      doc.setTextColor(241, 245, 249);
      doc.setFont('helvetica', 'normal');
      doc.text(`Sistema de Control de Disponibilidad e Impacto Operativo - Rodamiento`, 14, 25);
      doc.text(`Emitido el: ${format(new Date(), 'dd/MM/yyyy HH:mm')} | Responsable: ${profile?.nombre || profile?.email || 'Sistema'}`, 14, 32);

      // 2. Summary KPI Cards (Simulated boxes with border)
      doc.setFillColor(248, 250, 252); // Background gray
      doc.rect(14, 48, 182, 38, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(14, 48, 182, 38, 'D');

      doc.setFontSize(11);
      doc.setTextColor(249, 115, 22); // Orange-600
      doc.setFont('helvetica', 'bold');
      doc.text('RESUMEN DE DESEMPEÑO E IMPACTO (MÉTRICAS CLAVE)', 20, 56);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105); // slate-600

      // Column 1
      doc.setFont('helvetica', 'bold');
      doc.text('Vehiculos en taller hoy:', 20, 66);
      doc.setFont('helvetica', 'normal');
      doc.text(`${totalEnTallerHoy} moviles`, 75, 66);

      doc.setFont('helvetica', 'bold');
      doc.text('Tiempo prom. inactividad:', 20, 74);
      doc.setFont('helvetica', 'normal');
      doc.text(`${promedioHoras} horas`, 75, 74);

      // Column 2
      doc.setFont('helvetica', 'bold');
      doc.text('Turnos cancelados (mes):', 110, 66);
      doc.setFont('helvetica', 'normal');
      doc.text(`${turnosCanceladosMes} turnos perdidos`, 165, 66);

      doc.setFont('helvetica', 'bold');
      doc.text('Mayor afectacion hist.:', 110, 74);
      doc.setFont('helvetica', 'normal');
      doc.text(
        vehiculoMasTiempo 
          ? `Movil ${vehiculoMasTiempo.numero_interno} (${vehiculoMasTiempo.horas_parado}h)` 
          : 'Ninguno', 
        165, 
        74
      );

      let currentY = 94;

      // 3. TABLE 1: VEHÍCULOS ACTIVOS EN TALLER
      doc.setFontSize(12);
      doc.setTextColor(249, 115, 22); // Orange-600
      doc.setFont('helvetica', 'bold');
      doc.text('1. VEHICULOS ACTUALMENTE EN TALLER (ACTIVOS)', 14, currentY);
      
      const activosHeaders = [['Movil', 'Tabla Asignada', 'Fecha Entrada', 'Hora Entrada', 'Tiempo Transcurrido']];
      const activosRows = activos.map(reg => [
        `Movil ${reg.numero_interno}`,
        reg.tabla_numero || 'Sin tabla',
        reg.fecha_entrada,
        reg.hora_entrada,
        formatElapsedTime(reg.fecha_entrada, reg.hora_entrada)
      ]);

      autoTable(doc, {
        startY: currentY + 4,
        head: activosHeaders,
        body: activosRows.length > 0 ? activosRows : [['-', 'No hay vehiculos en taller actualmente', '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [249, 115, 22], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 3 },
        alternateRowStyles: { fillColor: [255, 247, 237] },
      });

      // Update Y Position dynamically
      currentY = (doc as any).lastAutoTable.finalY + 12;

      // 4. TABLE 2: REGISTROS DE FECHA SELECCIONADA
      doc.setFontSize(12);
      doc.setTextColor(37, 99, 235); // Blue-600
      doc.setFont('helvetica', 'bold');
      doc.text(`2. REGISTROS OPERATIVOS EN FECHA: ${fechaConsulta}`, 14, currentY);

      const fechaHeaders = [['Movil', 'Tabla', 'Entrada', 'Salida', 'H. Parado', 'Turnos Perdidos']];
      const fechaRows = registrosFecha.map(reg => [
        `Movil ${reg.numero_interno}`,
        reg.tabla_numero || 'N/A',
        `${reg.fecha_entrada} ${reg.hora_entrada}`,
        reg.activo ? 'En Taller' : `${reg.fecha_salida} ${reg.hora_salida}`,
        reg.activo ? formatElapsedTime(reg.fecha_entrada, reg.hora_entrada) : `${reg.horas_parado}h`,
        reg.turnos_cancelados || 0
      ]);

      autoTable(doc, {
        startY: currentY + 4,
        head: fechaHeaders,
        body: fechaRows.length > 0 ? fechaRows : [['-', 'No se registran talleres para este dia', '-', '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 3 },
        alternateRowStyles: { fillColor: [239, 246, 255] },
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      // Check if we need a new page for Historical Logs
      if (currentY > 210) {
        doc.addPage();
        currentY = 22;
      }

      // 5. TABLE 3: HISTORIAL DE AFECTACIÓN (TOP 30)
      doc.setFontSize(12);
      doc.setTextColor(5, 150, 105); // Emerald-600
      doc.setFont('helvetica', 'bold');
      doc.text('3. HISTORIAL DE MAYOR AFECTACION Y HORAS PARADO', 14, currentY);

      const histHeaders = [['Movil', 'Tabla', 'Ingreso', 'Salida', 'Hs Parado', 'Turnos Perdidos', 'Responsable']];
      const histRows = historial.map(reg => [
        `Movil ${reg.numero_interno}`,
        reg.tabla_numero || 'N/A',
        `${reg.fecha_entrada} ${reg.hora_entrada}`,
        reg.activo ? 'En Taller' : `${reg.fecha_salida} ${reg.hora_salida}`,
        `${reg.horas_parado || 0}h`,
        reg.turnos_cancelados || 0,
        reg.registrado_por || 'Sistema'
      ]);

      autoTable(doc, {
        startY: currentY + 4,
        head: histHeaders,
        body: histRows.length > 0 ? histRows : [['-', 'No hay registros historicos', '-', '-', '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 2.5 },
        alternateRowStyles: { fillColor: [240, 253, 250] },
      });

      // Header on Page 2 if exists
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`Pagina ${i} de ${pageCount} | Generado por Sistema Autogestionado de Talleres`, 140, 287);
      }

      doc.save(`informe_ejecutivo_taller_${fechaConsulta}.pdf`);
      toast.success('Informe Ejecutivo PDF generado con éxito');
    } catch (error) {
      console.error('Error al generar PDF de taller:', error);
      toast.error('Error al exportar los datos a PDF');
    }
  };

  // Stats calculations
  const totalEnTallerHoy = activos.length;
  const promedioHoras = historial.length > 0 
    ? Math.round(historial.reduce((acc, curr) => acc + (curr.horas_parado || 0), 0) / historial.length)
    : 0;
  
  const startMonth = format(startOfMonth(new Date()), 'yyyy-MM-dd');
  const endMonth = format(endOfMonth(new Date()), 'yyyy-MM-dd');
  
  const turnosCanceladosMes = historial
    .filter(r => r.fecha_entrada >= startMonth && r.fecha_entrada <= endMonth)
    .reduce((acc, curr) => acc + (curr.turnos_cancelados || 0), 0);

  const vehiculoMasTiempo = historial.length > 0
    ? historial.reduce((prev, current) => ((prev.horas_parado || 0) > (current.horas_parado || 0)) ? prev : current)
    : null;

  if (loading && vehicles.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      {/* Header & Stats */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-white flex items-center gap-3 tracking-tighter">
            <Wrench className="w-8 h-8 text-orange-500" />
            GESTIÓN DE TALLER e IMPACTO
          </h2>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-[0.2em] mt-1">Control de disponibilidad y afectación operativa</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <button
            onClick={exportExecutivePDF}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-500 text-slate-100 font-bold rounded-2xl transition-all shadow-lg shadow-slate-900/40 active:scale-95 whitespace-nowrap"
          >
            <Printer className="w-5 h-5 text-orange-500" />
            Exportar Informe Ejecutivo
          </button>
          <button
            onClick={() => setShowEntradaForm(true)}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-2xl transition-all shadow-lg shadow-orange-600/20 active:scale-95 whitespace-nowrap"
          >
            <Plus className="w-5 h-5" />
            Registrar Entrada
          </button>
        </div>
      </div>

      {/* Section D - Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-[2rem] relative overflow-hidden group">
          <div className="relative z-10">
            <div className="p-3 bg-orange-500/10 rounded-2xl w-fit mb-4">
              <Wrench className="w-6 h-6 text-orange-500" />
            </div>
            <p className="text-3xl font-black text-white tracking-tighter">{totalEnTallerHoy}</p>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Vehículos en Taller Hoy</p>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Wrench className="w-24 h-24 text-orange-500" />
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-[2rem] relative overflow-hidden group">
          <div className="relative z-10">
            <div className="p-3 bg-blue-500/10 rounded-2xl w-fit mb-4">
              <Clock className="w-6 h-6 text-blue-500" />
            </div>
            <p className="text-3xl font-black text-white tracking-tighter">{promedioHoras}h</p>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Promedio Horas Parado</p>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Clock className="w-24 h-24 text-blue-500" />
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-[2rem] relative overflow-hidden group">
          <div className="relative z-10">
            <div className="p-3 bg-rose-500/10 rounded-2xl w-fit mb-4">
              <AlertTriangle className="w-6 h-6 text-rose-500" />
            </div>
            <p className="text-3xl font-black text-white tracking-tighter">{turnosCanceladosMes}</p>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Turnos Perdidos (Mes)</p>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <AlertTriangle className="w-24 h-24 text-rose-500" />
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-[2rem] relative overflow-hidden group">
          <div className="relative z-10">
            <div className="p-3 bg-emerald-500/10 rounded-2xl w-fit mb-4">
              <TrendingUp className="w-6 h-6 text-emerald-500" />
            </div>
            <p className="text-3xl font-black text-white tracking-tighter">{vehiculoMasTiempo?.numero_interno || 'N/A'}</p>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Mayor Afectación (Mes)</p>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <TrendingUp className="w-24 h-24 text-emerald-500" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Section A - Current Workshop */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
              <div className="flex flex-col">
                <h3 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-orange-500" />
                  Vehículos Actualmente en Taller
                </h3>
                <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Control en tiempo real</p>
              </div>
              <span className="px-3 py-1 bg-orange-500/10 text-orange-500 text-[10px] font-black rounded-full uppercase tracking-widest">
                {activos.length} Activos
              </span>
            </div>
            
            {/* Mobile Cards View */}
            <div className="block md:hidden p-4 space-y-4">
              {activos.length === 0 ? (
                <div className="p-8 text-center text-slate-500 font-medium italic">
                  No hay vehículos en taller
                </div>
              ) : (
                activos.map((reg) => (
                  <div key={reg.id} className="bg-slate-950/50 border border-slate-800 rounded-2xl p-4 space-y-4">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center font-black text-orange-500 text-xl">
                          {reg.numero_interno}
                        </div>
                        <div>
                          <p className="text-sm font-black text-white">Tabla {reg.tabla_numero || 'N/A'}</p>
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Ingreso: {reg.hora_entrada}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black text-orange-500">{formatElapsedTime(reg.fecha_entrada, reg.hora_entrada)}</p>
                        <p className="text-[9px] text-slate-600 font-black uppercase tracking-widest">En servicio</p>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => {
                        setSelectedRegistro(reg);
                        setShowSalidaModal(true);
                      }}
                      className="w-full py-3 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white text-xs font-black rounded-xl transition-all border border-emerald-600/30 uppercase tracking-widest"
                    >
                      Registrar Salida
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/50">
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Móvil</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Tabla</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Entrada</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Tiempo Transcurrido</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {activos.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-12 text-center text-slate-500 font-medium italic">
                        No hay vehículos en taller en este momento
                      </td>
                    </tr>
                  ) : (
                    activos.map((reg) => (
                      <tr key={reg.id} className="hover:bg-slate-800/30 transition-colors group">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center font-black text-white border border-slate-700">
                              {reg.numero_interno}
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="px-2 py-1 bg-slate-800 text-slate-400 text-[10px] font-bold rounded-lg border border-slate-700">
                            {reg.tabla_numero || 'N/A'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">{reg.fecha_entrada}</span>
                            <span className="text-[10px] text-slate-500 font-medium">{reg.hora_entrada}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                            <span className="text-sm font-black text-orange-500">
                              {formatElapsedTime(reg.fecha_entrada, reg.hora_entrada)}
                            </span>
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedRegistro(reg);
                              setShowSalidaModal(true);
                            }}
                            className="px-4 py-2 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white text-[10px] font-black rounded-xl transition-all border border-emerald-600/30 uppercase tracking-widest"
                          >
                            Registrar Salida
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section C - Query by Date */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/30">
              <h3 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-500" />
                Consulta por Fecha
              </h3>
              <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                <Calendar className="w-3.5 h-3.5 text-slate-500 ml-2" />
                <input 
                  type="date"
                  value={fechaConsulta}
                  onChange={(e) => setFechaConsulta(e.target.value)}
                  className="bg-transparent text-white text-xs font-bold outline-none px-2 py-1"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/50">
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Móvil</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Tabla</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Entrada</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Salida</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">H. Parado</th>
                    <th className="p-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-rose-500">T. Perdidos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {registrosFecha.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-12 text-center text-slate-500 font-medium italic">
                        No hay registros para esta fecha
                      </td>
                    </tr>
                  ) : (
                    registrosFecha.map((reg) => (
                      <tr key={reg.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="p-4 font-black text-white">{reg.numero_interno}</td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 bg-slate-800 text-slate-400 text-[10px] font-bold rounded border border-slate-700">
                            {reg.tabla_numero || 'N/A'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">{reg.fecha_entrada}</span>
                            <span className="text-[10px] text-slate-500">{reg.hora_entrada}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          {reg.activo ? (
                            <span className="text-[10px] font-black text-orange-500 uppercase tracking-widest animate-pulse">En Taller</span>
                          ) : (
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-white">{reg.fecha_salida}</span>
                              <span className="text-[10px] text-slate-500">{reg.hora_salida}</span>
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="text-sm font-black text-blue-400">
                            {reg.activo ? formatElapsedTime(reg.fecha_entrada, reg.hora_entrada) : `${reg.horas_parado}h`}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className="px-2 py-1 bg-rose-500/10 text-rose-500 text-xs font-black rounded-lg">
                            {reg.turnos_cancelados || 0}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sidebar - History */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-900/50 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 bg-slate-900/30">
              <h3 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-500" />
                Historial de Afectación
              </h3>
              <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Top 30 registros con más horas parado</p>
            </div>
            <div className="p-4 space-y-3">
              {historial.map((reg) => (
                <div key={reg.id} className="p-4 bg-slate-950/50 border border-slate-800 rounded-2xl hover:border-slate-700 transition-all group">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center font-black text-white text-xs">
                        {reg.numero_interno}
                      </div>
                      <div>
                        <p className="text-xs font-black text-white uppercase tracking-tighter">Tabla {reg.tabla_numero || 'N/A'}</p>
                        <p className="text-[10px] text-slate-500 font-bold">{reg.fecha_entrada}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-orange-500">{reg.horas_parado}h</p>
                      <p className="text-[9px] text-slate-600 font-black uppercase tracking-widest">Parado</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/50">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 text-rose-500" />
                      <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest">
                        {reg.turnos_cancelados} turnos perdidos
                      </span>
                    </div>
                    <span className="text-[9px] text-slate-700 font-bold uppercase">{reg.registrado_por}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Entrada */}
      {showEntradaForm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
              <h3 className="text-lg font-black text-white uppercase tracking-tighter flex items-center gap-2">
                <Plus className="w-5 h-5 text-orange-500" />
                Ingreso a Taller
              </h3>
              <button onClick={() => setShowEntradaForm(false)} className="p-2 hover:bg-slate-800 rounded-xl text-slate-500 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRegistro} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Vehículo</label>
                <select
                  required
                  value={newRegistro.vehicle_id}
                  onChange={(e) => setNewRegistro({...newRegistro, vehicle_id: e.target.value})}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-orange-500/50 transition-all"
                >
                  <option value="">Seleccionar vehículo...</option>
                  {vehicles
                    .filter(v => v.status !== 'TALLER' && v.active)
                    .sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '', undefined, { numeric: true }))
                    .map(v => (
                      <option key={v.id} value={v.id}>{v.numero_interno} ({v.placa})</option>
                    ))
                  }
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Tabla Asignada (Opcional)</label>
                <select
                  value={newRegistro.tabla_id}
                  onChange={(e) => setNewRegistro({...newRegistro, tabla_id: e.target.value})}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-orange-500/50 transition-all"
                >
                  <option value="">Ninguna</option>
                  {Array.from(new Set(tables.map(t => t.zona))).sort().map(zona => (
                    <optgroup key={zona} label={zona} className="bg-slate-900 text-slate-500 font-black uppercase tracking-widest text-[10px]">
                      {tables
                        .filter(t => t.zona === zona)
                        .sort((a, b) => (a.numero_tabla || '').localeCompare(b.numero_tabla || '', undefined, { numeric: true }))
                        .map(t => (
                          <option key={t.id} value={t.id} className="bg-slate-950 text-white font-bold">
                            Tabla {t.numero_tabla}
                          </option>
                        ))
                      }
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Fecha</label>
                  <input
                    type="date"
                    required
                    value={newRegistro.fecha_entrada}
                    onChange={(e) => setNewRegistro({...newRegistro, fecha_entrada: e.target.value})}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-orange-500/50 transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Hora</label>
                  <input
                    type="time"
                    required
                    value={newRegistro.hora_entrada}
                    onChange={(e) => setNewRegistro({...newRegistro, hora_entrada: e.target.value})}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-orange-500/50 transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-4 bg-orange-600 hover:bg-orange-500 text-white font-black rounded-2xl transition-all shadow-lg shadow-orange-600/20 uppercase tracking-widest mt-4"
              >
                Confirmar Ingreso
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Salida */}
      {showSalidaModal && selectedRegistro && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="p-6 border-b border-slate-800 bg-slate-900/50">
              <h3 className="text-lg font-black text-white uppercase tracking-tighter flex items-center gap-2">
                <ArrowRight className="w-5 h-5 text-emerald-500" />
                Registrar Salida de Taller
              </h3>
              <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Móvil {selectedRegistro.numero_interno}</p>
            </div>
            <form onSubmit={handleCloseRegistro} className="p-6 space-y-4">
              <div className="p-4 bg-orange-500/5 border border-orange-500/10 rounded-2xl mb-4">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-bold uppercase tracking-widest">Ingreso:</span>
                  <span className="text-white font-black">{selectedRegistro.fecha_entrada} {selectedRegistro.hora_entrada}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Fecha Salida</label>
                  <input
                    type="date"
                    required
                    value={salidaData.fecha_salida}
                    onChange={(e) => setSalidaData({...salidaData, fecha_salida: e.target.value})}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-emerald-500/50 transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Hora Salida</label>
                  <input
                    type="time"
                    required
                    value={salidaData.hora_salida}
                    onChange={(e) => setSalidaData({...salidaData, hora_salida: e.target.value})}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-emerald-500/50 transition-all"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowSalidaModal(false)}
                  className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-slate-400 font-black rounded-2xl transition-all uppercase tracking-widest"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-2 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl transition-all shadow-lg shadow-emerald-600/20 uppercase tracking-widest"
                >
                  Liberar Vehículo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
