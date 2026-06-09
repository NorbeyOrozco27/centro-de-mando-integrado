import React, { useState, memo, useRef, useEffect } from 'react';
import { Database, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { UserProfile } from '../types';

interface MigrationPanelProps {
  profile: UserProfile | null;
  db: any;
}

const MigrationPanel: React.FC<MigrationPanelProps> = ({ profile, db }) => {
  const [migrando, setMigrando] = useState(false);
  const [migrationDone, setMigrationDone] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  // Función para añadir logs directamente al DOM para evitar errores de React insertBefore
  const appendLog = (msg: string, type: 'info' | 'success' | 'error' = 'info') => {
    if (!logRef.current) return;
    
    const div = document.createElement('div');
    div.className = `whitespace-pre-wrap break-all border-b border-white/5 last:border-0 py-1 font-mono text-[10px] ${
      type === 'error' ? 'text-red-400' : type === 'success' ? 'text-green-400' : 'text-slate-300'
    }`;
    div.textContent = msg;
    logRef.current.appendChild(div);
    logRef.current.scrollTop = logRef.current.scrollHeight;
  };

  const handleMigrar = async () => {
    setMigrando(true);
    setShowConfirm(false);
    
    // Limpiar logs previos si existen
    if (logRef.current) {
      logRef.current.innerHTML = '';
      logRef.current.classList.remove('hidden');
    }
    
    appendLog('🚀 Iniciando proceso de migración...');
    
    try {
      const { migrarDatosAiStudioADefault } = await import('../services/migrationService');
      const result = await migrarDatosAiStudioADefault(
        db,
        (msg) => appendLog(msg)
      );
      
      appendLog(`✅ MIGRACIÓN COMPLETA: ${result.total} documentos procesados`, 'success');
      setMigrationDone(true);
      toast.success(`Migración exitosa: ${result.total} documentos`);
    } catch (error) {
      console.error('Migration error:', error);
      appendLog(`❌ ERROR FATAL: ${error}`, 'error');
      toast.error('Error en la migración');
    } finally {
      setMigrando(false);
    }
  };

  if (profile?.role !== 'admin') {
    return null;
  }

  return (
    <div 
      className="bg-slate-900/50 border border-yellow-500/30 rounded-2xl p-6 mt-6"
      translate="no"
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-yellow-500/20 border border-yellow-500/30 flex items-center justify-center">
          <Database className="w-5 h-5 text-yellow-400" />
        </div>
        <div>
          <h3 className="text-lg font-black text-yellow-400 uppercase tracking-wider">
            Migración de base de datos
          </h3>
          <p className="text-xs text-slate-500 uppercase tracking-widest font-bold">
            Zona de Administración
          </p>
        </div>
      </div>
      
      <p className="text-xs text-slate-400 mb-6 leading-relaxed">
        Esta herramienta copia los datos de la base de datos antigua a la nueva. 
        Es un proceso seguro que no borra información original.
      </p>

      {!showConfirm && !migrando && !migrationDone && (
        <button
          type="button"
          onClick={() => setShowConfirm(true)}
          className="bg-yellow-600 hover:bg-yellow-500 text-white px-6 py-3 rounded-xl font-black uppercase text-xs tracking-widest flex items-center gap-2 transition-all active:scale-95"
        >
          <Database className="w-4 h-4" />
          Iniciar migración
        </button>
      )}

      {showConfirm && !migrando && (
        <div className="flex flex-col gap-4 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center gap-2 text-yellow-400">
            <AlertTriangle className="w-5 h-5" />
            <span className="text-xs font-black uppercase tracking-wider">¿Estás seguro?</span>
          </div>
          <p className="text-[11px] text-slate-300">El proceso puede tardar varios minutos dependiendo del volumen de datos.</p>
          <div className="flex gap-2">
            <button
              onClick={handleMigrar}
              className="bg-yellow-600 hover:bg-yellow-500 text-white px-4 py-2 rounded-lg font-black uppercase text-[10px] tracking-widest transition-colors"
            >
              Sí, proceder
            </button>
            <button
              onClick={() => setShowConfirm(false)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-lg font-black uppercase text-[10px] tracking-widest transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {(migrando || migrationDone) && (
        <div className="flex items-center gap-3 mb-4">
          <div className={cn(
            "px-4 py-2 rounded-lg font-black uppercase text-[10px] tracking-widest flex items-center gap-2",
            migrando ? "bg-blue-500/20 text-blue-400" : "bg-green-500/20 text-green-400"
          )}>
            {migrando ? (
              <>
                <RefreshCw className="w-3 h-3 animate-spin" />
                Migrando...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3 h-3" />
                Completado
              </>
            )}
          </div>
        </div>
      )}
      
      <div 
        ref={logRef}
        className="mt-4 bg-black/80 border border-slate-800 rounded-xl p-4 max-h-60 overflow-y-auto hidden"
        style={{ scrollBehavior: 'smooth' }}
      >
        {/* Los logs se insertan aquí directamente vía DOM para máxima estabilidad */}
      </div>
    </div>
  );
};

function cn(...classes: any[]) {
  return classes.filter(Boolean).join(' ');
}


export default memo(MigrationPanel);
