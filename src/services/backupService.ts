import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const backupService = {

  // Backup completo de todas las colecciones
  exportFullBackup: async () => {
    const collections = [
      'vehicles', 'drivers', 'tables', 'schedules',
      'daily_operations', 'novedades', 'rodamiento_snapshots',
      'driver_assignments', 'shift_handovers', 'users'
    ];

    const backup: Record<string, any[]> = {};

    for (const col of collections) {
      try {
        const snapshot = await getDocs(collection(db, col));
        backup[col] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      } catch (error) {
        console.error(`Error backing up collection ${col}:`, error);
        backup[col] = [];
      }
    }

    const fecha = new Date().toISOString().split('T')[0];
    const hora = new Date().toTimeString().slice(0, 5).replace(':', '-');

    const blob = new Blob(
      [JSON.stringify({ fecha, hora, totalRegistros: Object.values(backup).flat().length, datos: backup }, null, 2)],
      { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_transunidos_completo_${fecha}_${hora}.json`;
    a.click();
    URL.revokeObjectURL(url);

    // Guardar fecha del último backup
    localStorage.setItem('lastBackupDate', new Date().toISOString());

    return { fecha, hora, totalRegistros: Object.values(backup).flat().length };
  },

  // Backup solo del día actual (operaciones)
  exportDailyBackup: async () => {
    const fecha = new Date().toISOString().split('T')[0];

    try {
      const [opsSnap, novedadesSnap, snapshotsSnap] = await Promise.all([
        getDocs(query(collection(db, 'daily_operations'), where('fecha', '==', fecha))),
        getDocs(query(collection(db, 'novedades'), where('fecha', '==', fecha))),
        getDocs(query(collection(db, 'rodamiento_snapshots'), where('fecha', '==', fecha)))
      ]);

      const backup = {
        fecha,
        daily_operations: opsSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        novedades: novedadesSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        rodamiento_snapshots: snapshotsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      };

      const hora = new Date().toTimeString().slice(0, 5).replace(':', '-');
      const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: 'application/json' }
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_dia_${fecha}_${hora}.json`;
      a.click();
      URL.revokeObjectURL(url);

      // Guardar fecha del último backup
      localStorage.setItem('lastBackupDate', new Date().toISOString());
    } catch (error) {
      console.error('Error in daily backup:', error);
      throw error;
    }
  },

  // Programar backup automático al cerrar el día
  scheduleAutoBackup: () => {
    const ahora = new Date();
    const medianoche = new Date();
    medianoche.setHours(23, 0, 0, 0); // 11 PM todos los días

    let msHastaMedianoche = medianoche.getTime() - ahora.getTime();
    
    // Si ya pasaron las 11 PM, programar para mañana
    if (msHastaMedianoche < 0) {
      msHastaMedianoche += 24 * 60 * 60 * 1000;
    }

    console.log(`Backup automático programado en ${Math.round(msHastaMedianoche / 1000 / 60)} minutos`);

    setTimeout(async () => {
      try {
        await backupService.exportDailyBackup();
      } catch (e) {
        console.error('Auto backup failed:', e);
      }
      
      // Repetir cada 24 horas
      setInterval(async () => {
        try {
          await backupService.exportDailyBackup();
        } catch (e) {
          console.error('Recurring auto backup failed:', e);
        }
      }, 24 * 60 * 60 * 1000);
    }, msHastaMedianoche);
  }
};
