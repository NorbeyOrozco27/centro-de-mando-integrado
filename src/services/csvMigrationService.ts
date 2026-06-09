import { collection, addDoc, getDocs, query, where, writeBatch, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const csvMigrationService = {
  migrateTables: async (csvData: string) => {
    const lines = csvData.trim().split('\n');
    const headers = lines[0].split(',');
    const results = { created: 0, skipped: 0 };
    
    // Map SQL ID to Firestore ID for schedules migration
    const idMap: Record<string, string> = {};

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      if (values.length < 5) continue;

      const sqlId = values[0];
      const numero_tabla = values[2];
      const descripcion = values[3];
      const zona = values[4];

      const q = query(
        collection(db, 'tables'), 
        where('numero_tabla', '==', numero_tabla),
        where('zona', '==', zona)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        const docRef = await addDoc(collection(db, 'tables'), {
          numero_tabla,
          descripcion,
          zona,
          active: true
        });
        idMap[sqlId] = docRef.id;
        results.created++;
      } else {
        idMap[sqlId] = snap.docs[0].id;
        results.skipped++;
      }
    }
    return { results, idMap };
  },

  migrateVehicles: async (csvData: string) => {
    const lines = csvData.trim().split('\n');
    const results = { created: 0, skipped: 0 };

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      if (values.length < 3) continue;

      const numero_interno = values[2];
      const placa = values[3] || '';

      const q = query(collection(db, 'vehicles'), where('numero_interno', '==', numero_interno));
      const snap = await getDocs(q);

      if (snap.empty) {
        await addDoc(collection(db, 'vehicles'), {
          numero_interno,
          placa,
          active: true
        });
        results.created++;
      } else {
        results.skipped++;
      }
    }
    return results;
  },

  migrateSchedules: async (csvData: string, tableIdMap: Record<string, string>) => {
    const lines = csvData.trim().split('\n');
    const results = { created: 0, skipped: 0 };

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      if (values.length < 7) continue;

      const horaRaw = values[2]; // 07:00:00
      const hora = horaRaw.substring(0, 5); // 07:00
      const origen = values[3];
      const destino = values[4];
      const via = values[5];
      const sqlTableId = values[6];
      
      const firestoreTableId = tableIdMap[sqlTableId];
      if (!firestoreTableId) {
        results.skipped++;
        continue;
      }

      const q = query(
        collection(db, 'schedules'),
        where('table_id', '==', firestoreTableId),
        where('hora', '==', hora),
        where('origen', '==', origen),
        where('destino', '==', destino)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        await addDoc(collection(db, 'schedules'), {
          table_id: firestoreTableId,
          hora,
          origen,
          destino,
          via: via || ''
        });
        results.created++;
      } else {
        results.skipped++;
      }
    }
    return results;
  },

  clearAllSchedules: async () => {
    const snapshot = await getDocs(collection(db, 'schedules'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    // Firestore batch limit is 500
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearAllTables: async () => {
    const snapshot = await getDocs(collection(db, 'tables'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearAllOperations: async () => {
    const snapshot = await getDocs(collection(db, 'daily_operations'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearAllDriverAssignments: async () => {
    const snapshot = await getDocs(collection(db, 'driver_assignments'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearAllNovedades: async () => {
    const snapshot = await getDocs(collection(db, 'novedades'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearOperationsByDate: async (date: string) => {
    const q = query(collection(db, 'daily_operations'), where('fecha', '==', date));
    const snapshot = await getDocs(q);
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearDriverAssignmentsByDate: async (date: string) => {
    const q = query(collection(db, 'driver_assignments'), where('fecha', '==', date));
    const snapshot = await getDocs(q);
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  },

  clearAllVehicles: async () => {
    const snapshot = await getDocs(collection(db, 'vehicles'));
    const docs = snapshot.docs;
    let deletedCount = 0;
    
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + 500);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  }
};
