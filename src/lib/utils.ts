import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Compara dos strings de hora (HH:mm o HH:mm:ss) de forma numérica.
 * Maneja formatos con o sin ceros a la izquierda.
 */
export function compareTimes(timeA: string, timeB: string): number {
  const parseTime = (t: string) => {
    if (!t || t === 'N/A' || typeof t !== 'string') return 0;
    const parts = t.split(':').map(Number);
    const h = parts[0] || 0;
    const m = parts[1] || 0;
    const s = parts[2] || 0;
    return h * 3600 + m * 60 + s;
  };
  return parseTime(timeA) - parseTime(timeB);
}

export function generateWhatsAppLink(phone: string, message: string) {
  const cleanPhone = phone.replace(/\D/g, '');
  // Si no tiene código de país, asumimos Colombia (+57)
  const finalPhone = cleanPhone.length === 10 ? `57${cleanPhone}` : cleanPhone;
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${finalPhone}?text=${encodedMessage}`;
}
