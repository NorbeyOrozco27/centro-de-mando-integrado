import { firestoreService } from './firestoreService';
import { toast } from 'sonner';

export const notificationService = {
  sendTelegramMessage: async (message: string, options?: { token?: string, chat_id?: string, isTest?: boolean }) => {
    try {
      const globalConfig = await firestoreService.getNotificationConfig();
      
      // Use provided config or fallback to global config
      const token = options?.token || globalConfig?.telegramBotToken;
      const chat_id = options?.chat_id || globalConfig?.telegramChatId;

      // If it's an automated notification (no explicit test flag), check autoNotify flag
      if (!options?.isTest && (!globalConfig?.autoNotify || !token || !chat_id)) {
        console.log('Telegram notification skipped: autoNotify is off or config is missing');
        return false;
      }

      if (!token) {
        console.error('Telegram notification failed: token is missing');
        if (options?.isTest) {
          toast.error('Token del Bot de Telegram no configurado');
        }
        return false;
      }

      if (!chat_id) {
        console.error('Telegram notification failed: chat_id is missing');
        if (options?.isTest) {
          toast.error('ID de Chat de Telegram no configurado');
        }
        return false;
      }

      const response = await fetch('/api/telegram/proxy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          chat_id,
          text: message,
          parse_mode: 'HTML'
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Telegram Proxy Error:', errorData);
        if (options?.isTest) {
          toast.error(`Error de Telegram: ${errorData.description || 'Error desconocido'}`);
        }
      }

      return response.ok;
    } catch (error) {
      console.error('Error sending Telegram message:', error);
      if (options?.isTest) {
        toast.error('Error de red al enviar mensaje a Telegram');
      }
      return false;
    }
  },

  sendWhatsAppMessage: async (message: string) => {
    try {
      const config = await firestoreService.getNotificationConfig();
      if (!config?.autoNotify || !config.whatsappNumber) {
        return false;
      }

      console.log('Automated WhatsApp message would be sent to:', config.whatsappNumber);
      return false;
    } catch (error) {
      console.error('Error sending WhatsApp message:', error);
      return false;
    }
  },

  notifyNovedad: async (descripcion: string) => {
    const message = `<b>🔔 NUEVA NOVEDAD OPERATIVA</b>\n\n${descripcion}\n\n<i>Enviado desde TransUnidos System</i>`;
    
    // Try to send automatically
    const telegramSent = await notificationService.sendTelegramMessage(message);
    
    if (telegramSent) {
      toast.success('Notificación enviada a Telegram');
    } else {
      // Only show info if autoNotify was supposed to be on but failed
      const config = await firestoreService.getNotificationConfig();
      if (config?.autoNotify) {
        toast.error('Error al enviar notificación automática a Telegram');
      }
    }
    
    return { telegramSent };
  }
};
