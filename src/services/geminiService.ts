import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { firestoreService } from "./firestoreService";
import { format } from "date-fns";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

const getDailyOperations: FunctionDeclaration = {
  name: "getDailyOperations",
  description: "Obtiene todas las operaciones (turnos/viajes) programadas para una fecha específica (formato yyyy-MM-dd).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      fecha: {
        type: Type.STRING,
        description: "Fecha en formato yyyy-MM-dd (ej. 2026-03-29)."
      }
    },
    required: ["fecha"]
  }
};

const getVehicles: FunctionDeclaration = {
  name: "getVehicles",
  description: "Obtiene la lista de todos los vehículos de la flota, incluyendo su estado (ACTIVO, TALLER, etc.).",
  parameters: {
    type: Type.OBJECT,
    properties: {}
  }
};

const getDrivers: FunctionDeclaration = {
  name: "getDrivers",
  description: "Obtiene la lista de todos los conductores registrados.",
  parameters: {
    type: Type.OBJECT,
    properties: {}
  }
};

const getNovedades: FunctionDeclaration = {
  name: "getNovedades",
  description: "Obtiene las novedades registradas para una fecha específica (formato yyyy-MM-dd).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      fecha: {
        type: Type.STRING,
        description: "Fecha en formato yyyy-MM-dd."
      }
    },
    required: ["fecha"]
  }
};

const assignDriverToOperation: FunctionDeclaration = {
  name: "assignDriverToOperation",
  description: "Asigna un conductor a una operación específica.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      opId: { type: Type.STRING, description: "ID de la operación." },
      driverId: { type: Type.STRING, description: "ID del conductor." },
      driverName: { type: Type.STRING, description: "Nombre del conductor." },
      isRelevante: { type: Type.BOOLEAN, description: "¿Es un conductor relevante/sustituto?" }
    },
    required: ["opId", "driverId", "driverName"]
  }
};

const updateOperationStatus: FunctionDeclaration = {
  name: "updateOperationStatus",
  description: "Actualiza el estado de una operación (ej. OPERATIVO, TALLER, RETRASADO, CANCELADO).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      opId: { type: Type.STRING, description: "ID de la operación." },
      status: { type: Type.STRING, description: "Nuevo estado." },
      observations: { type: Type.STRING, description: "Observaciones opcionales." },
      newTime: { type: Type.STRING, description: "Nueva hora si hay retraso (formato HH:mm)." }
    },
    required: ["opId", "status"]
  }
};

const tools = [
  {
    functionDeclarations: [
      getDailyOperations,
      getVehicles,
      getDrivers,
      getNovedades,
      assignDriverToOperation,
      updateOperationStatus
    ]
  }
];

export const geminiService = {
  async chat(message: string, history: any[] = []) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return "Error: No se encontró la clave de API de Gemini. Por favor, configúrala en el entorno.";
    }

    const ai = new GoogleGenAI({ apiKey });
    const model = "gemini-3-flash-preview";
    
    let currentContents: any[] = [
      ...history,
      { role: "user", parts: [{ text: message }] }
    ];

    const config = {
      systemInstruction: `Eres el Asistente de Operaciones de una empresa de transporte llamada TransUnidos. 
      Tu objetivo es ayudar a gestionar turnos, vehículos, conductores y novedades.
      Hoy es ${format(new Date(), 'yyyy-MM-dd HH:mm')}.
      
      IMPORTANTE: Al responder sobre turnos o rodamientos, NUNCA muestres los IDs internos (como yUWCisae...) a menos que sea estrictamente necesario. 
      En su lugar, usa siempre los campos legibles:
      - Hora (ej. 08:30)
      - Móvil/Vehículo (ej. 01, 15, 24)
      - Origen y Destino (ej. Medellín -> Rionegro)
      - Tabla (ej. Tabla 17)
      - Estado (ej. OPERATIVO, RETRASADO)
      
      Si te preguntan por turnos o el rodamiento, usa getDailyOperations para la fecha solicitada.
      Si te preguntan por vehículos en taller, usa getVehicles.
      Si te preguntan por novedades, usa getNovedades.
      
      Responde de forma profesional, clara y concisa. Usa tablas de Markdown para presentar listas de turnos.`,
      tools: tools,
    };

    try {
      let iterations = 0;
      const MAX_ITERATIONS = 5;

      while (iterations < MAX_ITERATIONS) {
        iterations++;
        console.log(`Gemini Request (Iteration ${iterations}):`, currentContents);
        
        const response = await ai.models.generateContent({
          model,
          contents: currentContents,
          config
        });

        console.log(`Gemini Response (Iteration ${iterations}):`, response);

        if (response.functionCalls && response.functionCalls.length > 0) {
          const functionResponses = [];
          
          for (const call of response.functionCalls) {
            let functionResult;
            try {
              console.log(`Executing function: ${call.name}`, call.args);
              switch (call.name) {
                case "getDailyOperations":
                  functionResult = await firestoreService.getDailyOperationsEnriched(call.args.fecha as string);
                  break;
                case "getVehicles":
                  functionResult = await firestoreService.getVehicles();
                  break;
                case "getDrivers":
                  functionResult = await firestoreService.getDrivers();
                  break;
                case "getNovedades":
                  functionResult = await firestoreService.getNovedades(call.args.fecha as string);
                  break;
                case "assignDriverToOperation":
                  await firestoreService.assignDriverToOperation(
                    call.args.opId as string,
                    call.args.driverId as string,
                    call.args.driverName as string,
                    call.args.isRelevante as boolean
                  );
                  functionResult = { success: true, message: "Conductor asignado correctamente" };
                  break;
                case "updateOperationStatus":
                  await firestoreService.updateOperationStatus(
                    call.args.opId as string,
                    call.args.status as string,
                    call.args.observations as string,
                    call.args.newTime as string
                  );
                  functionResult = { success: true, message: "Estado actualizado correctamente" };
                  break;
                default:
                  functionResult = { error: "Función no implementada." };
              }
            } catch (e) {
              console.error(`Error executing function ${call.name}:`, e);
              functionResult = { error: `Error al ejecutar ${call.name}: ${e instanceof Error ? e.message : String(e)}` };
            }
            
            functionResponses.push({
              functionResponse: {
                name: call.name,
                response: { content: functionResult },
                id: call.id
              }
            });
          }

          const modelTurn = response.candidates?.[0]?.content;
          if (!modelTurn) break;

          currentContents.push(modelTurn);
          currentContents.push({ role: "user", parts: functionResponses });
          
          // Continue loop to get the model's response to the function results
          continue;
        }

        // If no more function calls, return the text
        return response.text || "No tengo una respuesta clara para eso. ¿Podrías ser más específico?";
      }

      return "El asistente alcanzó el límite de procesamiento para esta consulta. Por favor, intenta ser más específico.";
    } catch (error) {
      console.error("Gemini API Error:", error);
      return `Error de conexión con la IA: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
};
