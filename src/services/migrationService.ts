import { collection, getDocs, setDoc, doc } from 'firebase/firestore';
import { initializeFirestore, persistentLocalCache, getFirestore } from 'firebase/firestore';
import { getApp } from 'firebase/app';

const OLD_DB_ID = 'ai-studio-9d69173f-4033-49fe-b814-46bd03140018';

const COLECCIONES = [
  'vehicles', 'drivers', 'tables', 'schedules',
  'daily_operations', 'novedades', 'rodamiento_snapshots',
  'driver_assignments', 'shift_handovers', 'users', 'config',
  'taller_registros', 'driver_scores', 'driver_score_events'
];

export const migrarDatosAiStudioADefault = async (
  dbDefault: any,
  onProgress: (msg: string) => void
): Promise<{ total: number, errores: string[] }> => {

  let dbAntigua;
  try {
    const app = getApp();
    // Intentamos obtener la instancia si ya existe, o la inicializamos
    dbAntigua = initializeFirestore(app, {
      localCache: persistentLocalCache()
    }, OLD_DB_ID);
  } catch (e) {
    // Si ya estaba inicializada, la obtenemos directamente
    const app = getApp();
    dbAntigua = getFirestore(app, OLD_DB_ID);
  }

  let total = 0;
  const errores: string[] = [];

  for (const coleccion of COLECCIONES) {
    try {
      onProgress(`Migrando ${coleccion}...`);
      const snap = await getDocs(collection(dbAntigua, coleccion));
      for (const documento of snap.docs) {
        await setDoc(doc(dbDefault, coleccion, documento.id), documento.data());
        total++;
      }
      onProgress(`✅ ${coleccion}: ${snap.docs.length} documentos`);
    } catch (error) {
      const msg = `❌ Error en ${coleccion}: ${error}`;
      errores.push(msg);
      onProgress(msg);
    }
  }

  return { total, errores };
};
