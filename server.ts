import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";

import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync, existsSync } from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  console.log("Starting server...");
  const app = express();
  const PORT = 3000;

  let db: any = null;

  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (existsSync(configPath)) {
      const firebaseConfig = JSON.parse(readFileSync(configPath, "utf-8"));
      console.log("Loaded Firebase config for project:", firebaseConfig.projectId);

      initializeApp({
        projectId: firebaseConfig.projectId,
      });

      // For named databases in firebase-admin, we use getFirestore with the databaseId
      db = getFirestore(firebaseConfig.firestoreDatabaseId || "(default)");
      console.log("Firebase Admin initialized successfully with database:", firebaseConfig.firestoreDatabaseId || "(default)");
    } else {
      console.warn("firebase-applet-config.json not found, skipping Firebase Admin init");
    }
  } catch (error) {
    console.error("Failed to initialize Firebase Admin:", error);
  }

  app.use(express.json());

  // API Proxy for Wialon/Nimbus to avoid CORS
  app.post("/api/wialon/proxy", async (req, res) => {
    const { svc, params, sid, host } = req.body;
    
    if (!svc) {
      return res.status(400).json({ error: "Missing svc parameter" });
    }

    try {
      // Default to Wialon, but allow Nimbus host
      const isNimbus = host && host.includes('nimbus.wialon.com');
      let wialonUrl = "";

      if (isNimbus) {
        // Nimbus expects svc as part of the path: /api/<svc>?sid=<sid>
        const baseUrl = host.endsWith('/') ? host : `${host}/`;
        wialonUrl = `${baseUrl}${svc}?${sid ? `sid=${sid}` : ''}`;
      } else {
        // Wialon expects svc as query param: ajax.html?svc=<svc>&sid=<sid>
        const baseUrl = host || "https://hst-api.wialon.com/wialon/ajax.html";
        wialonUrl = `${baseUrl}?svc=${svc}${sid ? `&sid=${sid}` : ''}`;
      }

      const paramsString = typeof params === 'string' ? params : JSON.stringify(params);
      
      console.log(`Proxy Request [${isNimbus ? 'Nimbus' : 'Wialon'}]: ${wialonUrl}`);

      const response = await fetch(wialonUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: `params=${encodeURIComponent(paramsString)}`
      });
      
      const data = await response.json();
      res.status(response.status).json(data);
    } catch (error) {
      console.error("Proxy Error:", error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  // API Proxy for Telegram to avoid CORS
  app.post("/api/telegram/proxy", async (req, res) => {
    const { token, chat_id, text, parse_mode } = req.body;
    console.log("Telegram Proxy Request:", { chat_id, text, parse_mode });
    
    if (!token || !chat_id || !text) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    try {
      const url = `https://api.telegram.org/bot${token}/sendMessage`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id,
          text,
          parse_mode,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        console.error("Telegram API Error Response:", data);
      }
      res.status(response.status).json(data);
    } catch (error) {
      console.error("Telegram Proxy Error:", error);
      res.status(500).json({ error: "Internal Server Error" });
    }
  });

  // Set Webhook Endpoint
  app.post("/api/telegram/set-webhook", async (req, res) => {
    const { token, url } = req.body;
    if (!token || !url) return res.status(400).json({ error: "Missing token or url" });

    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  });

  // Telegram Webhook Handler
  app.post("/api/telegram/webhook", async (req, res) => {
    const update = req.body;
    console.log("Telegram Webhook Update:", JSON.stringify(update));

    if (!update.message || !update.message.text) {
      return res.sendStatus(200);
    }

    const chatId = update.message.chat.id;
    const text = update.message.text.trim();

    // Command: /start
    if (text.toLowerCase() === "/start") {
      const welcomeMessage = `👋 <b>¡HOLA! BIENVENIDO AL BOT DE TRANSPORTE</b>\n\n` +
        `Este bot te permite consultar tus horarios y recibir notificaciones personalizadas.\n\n` +
        `🆔 <b>TU CHAT ID:</b> <code>${chatId}</code>\n\n` +
        `⚠️ <b>IMPORTANTE:</b> Proporciona este ID al despachador para que puedas recibir tus asignaciones directamente aquí.\n\n` +
        `📌 <b>COMANDOS DISPONIBLES:</b>\n` +
        `• <code>/horario [móvil]</code> - Consulta la programación de un vehículo.\n` +
        `• <code>/miid</code> - Muestra tu ID de Telegram nuevamente.`;
      
      await sendTelegramResponse(chatId, welcomeMessage, update.message.message_id);
      return res.sendStatus(200);
    }

    // Command: /miid
    if (text.toLowerCase() === "/miid") {
      await sendTelegramResponse(chatId, `🆔 <b>TU CHAT ID:</b> <code>${chatId}</code>`, update.message.message_id);
      return res.sendStatus(200);
    }

    // Command: /horario [numero_interno]
    if (text.toLowerCase().startsWith("/horario")) {
      if (!db) {
        console.error("Firestore DB not initialized");
        return res.sendStatus(500);
      }
      const parts = text.split(" ");
      if (parts.length < 2) {
        await sendTelegramResponse(chatId, "Por favor, especifica el número interno. Ejemplo: `/horario 163`", update.message.message_id);
        return res.sendStatus(200);
      }

      const numeroInterno = parts[1];
      try {
        // 1. Find vehicle
        const vehicleSnap = await db.collection("vehicles")
          .where("numero_interno", "==", numeroInterno)
          .limit(1)
          .get();

        if (vehicleSnap.empty) {
          await sendTelegramResponse(chatId, `No encontré el vehículo con número interno <b>${numeroInterno}</b>.`, update.message.message_id);
          return res.sendStatus(200);
        }

        const vehicle = vehicleSnap.docs[0].data();
        const vehicleId = vehicleSnap.docs[0].id;

        // 2. Find today's operations
        const today = new Date().toISOString().split("T")[0];
        const opsSnap = await db.collection("daily_operations")
          .where("fecha", "==", today)
          .where("vehicle_id", "==", vehicleId)
          .get();

        if (opsSnap.empty) {
          await sendTelegramResponse(chatId, `El vehículo <b>${numeroInterno}</b> no tiene rodamientos asignados para hoy (${today}).`, update.message.message_id);
          return res.sendStatus(200);
        }

        // 3. Build response
        let responseText = `<b>📅 HORARIOS HOY (${today})</b>\n`;
        responseText += `🚌 <b>Móvil:</b> ${numeroInterno}\n`;
        responseText += `📍 <b>Placa:</b> ${vehicle.placa || 'N/A'}\n\n`;

        const ops = opsSnap.docs.map((d: any) => d.data());
        
        // Sort by schedule time if possible (need to fetch schedules)
        for (const op of ops) {
          const scheduleSnap = await db.collection("schedules").doc(op.schedule_id).get();
          const schedule = scheduleSnap.data();
          if (schedule) {
            const statusEmoji = op.status === 'OPERATIVO' ? '✅' : op.status === 'RETRASADO' ? '⚠️' : '❌';
            responseText += `${statusEmoji} <b>${schedule.hora}</b> | ${schedule.origen} - ${schedule.destino}\n`;
            responseText += `   Estado: ${op.status}\n`;
            if (op.new_time) responseText += `   Nueva Hora: ${op.new_time}\n`;
            if (op.observations) responseText += `   Obs: ${op.observations}\n`;
            responseText += `\n`;
          }
        }

        await sendTelegramResponse(chatId, responseText, update.message.message_id);
      } catch (error) {
        console.error("Error in webhook logic:", error);
        await sendTelegramResponse(chatId, "Ocurrió un error al consultar los horarios.", update.message.message_id);
      }
    } else if (text.toLowerCase() === "/start") {
      await sendTelegramResponse(chatId, "¡Hola! Soy el asistente de TransUnidos.\n\nPuedes consultarme los horarios de un vehículo usando:\n`/horario [numero_interno]`");
    }

    res.sendStatus(200);
  });

  async function sendTelegramResponse(chatId: number, text: string, replyToMessageId?: number) {
    if (!db) return;
    // We need the token. We'll fetch it from Firestore config
    const configSnap = await db.collection("config").doc("notifications").get();
    const config = configSnap.data();
    if (!config || !config.telegramBotToken) return;

    await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: "HTML",
        reply_to_message_id: replyToMessageId
      })
    });
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
