import { DailyOperation, Vehicle, ScheduleEntry } from '../types';
import { firestoreService } from './firestoreService';

export const nimbusService = {
  syncOperations: async (date: string, operations: any[]) => {
    const config = await firestoreService.getNotificationConfig();
    
    if (!config?.nimbusToken || !config?.nimbusResourceId) {
      throw new Error('Nimbus no está configurado. Verifique el Token y Resource ID en Ajustes.');
    }

    // Group operations by vehicle
    const vehicleGroups: Record<string, any[]> = {};
    operations.forEach(op => {
      if (op.vehicle?.nimbus_unit_id) {
        if (!vehicleGroups[op.vehicle.nimbus_unit_id]) {
          vehicleGroups[op.vehicle.nimbus_unit_id] = [];
        }
        vehicleGroups[op.vehicle.nimbus_unit_id].push(op);
      }
    });

    const results = {
      success: 0,
      failed: 0,
      details: [] as string[]
    };

    // This is a placeholder for the actual Nimbus API call
    // In a real scenario, we would use fetch to call the Nimbus API
    for (const [unitId, ops] of Object.entries(vehicleGroups)) {
      try {
        console.log(`Sincronizando unidad ${unitId} con Nimbus...`, ops);
        
        // Example API Call (Placeholder)
        /*
        const response = await fetch(`${config.nimbusBaseUrl}/nimbus/update_unit_schedule`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${config.nimbusToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            resourceId: config.nimbusResourceId,
            unitId: unitId,
            date: date,
            schedules: ops.map(op => ({
              time: op.schedule?.hora,
              route: `${op.origen} - ${op.destino}`,
              status: op.status
            }))
          })
        });
        
        if (!response.ok) throw new Error('Error en la respuesta de Nimbus');
        */

        // Simulate success for now
        results.success++;
      } catch (error) {
        results.failed++;
        results.details.push(`Error en unidad ${unitId}: ${error instanceof Error ? error.message : 'Error desconocido'}`);
      }
    }

    return results;
  },

  fetchResources: async (token: string) => {
    try {
      const config = await firestoreService.getNotificationConfig();
      const host = config?.nimbusBaseUrl || 'https://nimbus.wialon.com/api';

      // 1. Login to get SID (Using Nimbus host if configured)
      const loginRes = await fetch('/api/wialon/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: host,
          svc: 'token/login',
          params: { token }
        })
      });
      const loginData = await loginRes.json();
      
      if (loginData.error) {
        throw new Error(`Error de Login (Wialon/Nimbus): ${loginData.error}`);
      }

      const sid = loginData.eid;

      // 2. Fetch Nimbus Resources (Projects)
      const searchRes = await fetch('/api/wialon/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: host,
          svc: 'nimbus/get_resources',
          sid: sid,
          params: {}
        })
      });
      const searchData = await searchRes.json();

      if (searchData.error) {
        throw new Error(`Error de Nimbus (Resources): ${searchData.error}`);
      }

      // Nimbus returns resources in a different format
      return (searchData.resources || []).map((item: any) => ({
        id: item.id,
        name: item.nm
      }));
    } catch (error) {
      console.error('Error fetching Nimbus resources:', error);
      throw error;
    }
  },

  fetchUnits: async (token: string) => {
    try {
      const config = await firestoreService.getNotificationConfig();
      if (!config?.nimbusResourceId) {
        throw new Error('Debe configurar el Resource ID en Ajustes primero.');
      }
      const host = config?.nimbusBaseUrl || 'https://nimbus.wialon.com/api';

      // 1. Login to get SID
      const loginRes = await fetch('/api/wialon/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: host,
          svc: 'token/login',
          params: { token }
        })
      });
      const loginData = await loginRes.json();
      
      if (loginData.error) {
        throw new Error(`Error de Login (Wialon/Nimbus): ${loginData.error}`);
      }

      const sid = loginData.eid;

      // 2. Fetch Nimbus Units for the selected Resource
      const searchRes = await fetch('/api/wialon/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: host,
          svc: 'nimbus/get_units',
          sid: sid,
          params: {
            resourceId: parseInt(config.nimbusResourceId)
          }
        })
      });
      const searchData = await searchRes.json();

      if (searchData.error) {
        throw new Error(`Error de Nimbus (Units): ${searchData.error}`);
      }

      return (searchData.units || []).map((item: any) => ({
        id: item.id,
        name: item.nm
      }));
    } catch (error) {
      console.error('Error fetching Nimbus units:', error);
      throw error;
    }
  },

  getGeofenceEvents: async (date: string, unitId: string) => {
    const config = await firestoreService.getNotificationConfig();
    if (!config?.nimbusToken) throw new Error('Token de Nimbus no configurado');

    // Placeholder for Nimbus API call to get geofence events
    // In a real scenario:
    /*
    const response = await fetch(`${config.nimbusBaseUrl}/nimbus/get_unit_events?unitId=${unitId}&date=${date}`, {
      headers: { 'Authorization': `Bearer ${config.nimbusToken}` }
    });
    return await response.json();
    */

    // Mock data for demonstration
    return [
      { geofence: 'Terminal La Ceja', type: 'exit', time: '06:05:12' },
      { geofence: 'Punto Control 1', type: 'enter', time: '06:22:45' },
      { geofence: 'Terminal Medellín', type: 'enter', time: '07:42:10' }
    ];
  },

  analyzeCompliance: async (date: string) => {
    const config = await firestoreService.getNotificationConfig();
    if (!config?.nimbusToken) throw new Error('Token de Nimbus no configurado');

    // This would fetch all events and compare with daily_operations
    const operations = await firestoreService.getDailyOperations(date);
    
    const analysis = operations.map(op => {
      // Mock comparison logic
      const plannedTime = op.schedule?.hora;
      const actualTime = "06:05"; // Mocked from Nimbus
      
      return {
        ...op,
        actualTime,
        diff: 5, // minutes
        status_nimbus: 'COMPLETED'
      };
    });

    return analysis;
  }
};
