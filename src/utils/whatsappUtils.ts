import { Booking } from '../types';

export function formatWhatsAppMobile(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 10) {
    return `91${digits.slice(-10)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const waPhone = formatWhatsAppMobile(phone);
  if (!waPhone) {
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  }
  return `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(message)}`;
}

export function buildBookingSuccessMessage(
  booking: Booking,
  businessName: string,
  ownerPhone: string,
  rewardPercent: number = 5
): string {
  const dateText =
    booking.eventEndDate && booking.eventEndDate !== booking.eventDate
      ? `${booking.eventDate} से ${booking.eventEndDate}`
      : booking.eventDate;
  const amountLine =
    booking.totalAmount > 0
      ? `कुल राशि: ₹${booking.totalAmount.toLocaleString('en-IN')}`
      : 'रेट मालिक (Owner) द्वारा जल्द तय किया जाएगा';
  const rewardLine =
    booking.rewardEarned && booking.rewardEarned > 0
      ? `\nआपको ${rewardPercent}% रिवॉर्ड (₹${booking.rewardEarned.toLocaleString('en-IN')}) मिला है जो आपकी अगली बुकिंग में ऑफ़ होगा।`
      : `\nइस बुकिंग पर ${rewardPercent}% रिवॉर्ड ऑफर लागू है (अगली बुकिंग में ऑफ़ होगा)।`;
  const exactLocLine = booking.exactLocation?.trim()
    ? `\nसटीक पता (Exact Location): ${booking.exactLocation.trim()}`
    : '';
  const mapLine = booking.locationMapUrl ? `\nMap Pin: ${booking.locationMapUrl}` : '';

  return `नमस्ते ${booking.customerName} जी,\n${businessName} में आपका बुकिंग सफल हो गया है! (Booking Successful)\nबुकिंग नंबर: ${booking.bookingNumber}\nतारीख: ${dateText}\nस्थान: ${booking.location}${exactLocLine}${mapLine}\n${amountLine}${rewardLine}\nसंपर्क: +91 ${ownerPhone}`;
}

export function buildBookingCancelMessage(
  booking: Booking,
  businessName: string,
  ownerPhone: string
): string {
  const dateText =
    booking.eventEndDate && booking.eventEndDate !== booking.eventDate
      ? `${booking.eventDate} से ${booking.eventEndDate}`
      : booking.eventDate;

  return `नमस्ते ${booking.customerName} जी,\n${businessName} की आपकी बुकिंग (${booking.bookingNumber}, तारीख: ${dateText}) रद्द (Cancelled) कर दी गई है।\nयदि आपको दोबारा बुकिंग करनी हो या कोई सहायता चाहिए, तो संपर्क करें: +91 ${ownerPhone}`;
}

export function buildEventReminder24hMessage(
  booking: Booking,
  businessName: string,
  ownerPhone: string
): string {
  const dateText =
    booking.eventEndDate && booking.eventEndDate !== booking.eventDate
      ? `${booking.eventDate} से ${booking.eventEndDate}`
      : booking.eventDate;
  const itemsText =
    booking.selectedItems && booking.selectedItems.length > 0
      ? `\nसामान: ${booking.selectedItems.map((i) => `${i.name} × ${i.qty}`).join(', ')}`
      : '';
  const exactLocLine = booking.exactLocation?.trim()
    ? `\nसटीक पता: ${booking.exactLocation.trim()}`
    : '';
  const balanceLine =
    booking.totalAmount > 0
      ? booking.balanceDue > 0
        ? `\nबकाया राशि (Balance): ₹${booking.balanceDue.toLocaleString('en-IN')}`
        : '\nपेमेंट स्टेटस: पूरा भुगतान (Full Paid)'
      : '';

  return `नमस्ते ${booking.customerName} जी,\n*रिमाइंडर (24 Hours Left):* कल (${dateText}) ${businessName} में आपका कार्यक्रम बुक है!\nबुकिंग नंबर: ${booking.bookingNumber}\nस्थान: ${booking.location}${exactLocLine}${itemsText}${balanceLine}\nसमय या लोकेशन में कोई बदलाव हो तो तुरंत कॉल करें: +91 ${ownerPhone}`;
}

export function getBookingEventAnchorMs(eventDate: string): number | null {
  if (!eventDate) return null;
  const parts = eventDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  // Event day 09:00 AM local time anchor (24h prior = previous day 09:00 AM)
  return new Date(parts[0], parts[1] - 1, parts[2], 9, 0, 0, 0).getTime();
}

export function isBookingDueFor24hReminder(booking: Booking, nowMs = Date.now()): boolean {
  if (booking.status === 'cancelled' || booking.status === 'completed') return false;
  if (booking.reminder24hSentAt) return false;
  const anchorMs = getBookingEventAnchorMs(booking.eventDate);
  if (!anchorMs) return false;
  const msUntilEvent = anchorMs - nowMs;
  const oneDayMs = 24 * 60 * 60 * 1000;
  if (msUntilEvent <= 0 || msUntilEvent > oneDayMs) return false;

  // Prevent firing in the immediate first 10 minutes right after booking creation confirmation
  if (booking.createdAt) {
    const createdMs = new Date(booking.createdAt).getTime();
    if (!isNaN(createdMs) && nowMs - createdMs < 10 * 60 * 1000) {
      return false;
    }
  }
  return true;
}

export function buildOfferBroadcastMessage(
  offerPercent: number,
  businessName: string,
  ownerPhone: string,
  customNote?: string
): string {
  const noteLine = customNote?.trim() ? `\n${customNote.trim()}` : '';

  return `*${businessName} — स्पेशल ऑफर!*\nअभी बुकिंग करने पर *${offerPercent}% डिस्काउंट / रिवॉर्ड* मिल रहा है (यह ऑफर अभी चालू है)।${noteLine}\nतुरंत बुकिंग करें या कॉल करें: +91 ${ownerPhone}`;
}

export interface WhatsAppAutoSendResult {
  sent: boolean;
  configured: boolean;
  provider?: string;
  messageId?: string;
  reason?: string;
  error?: string;
}

export async function sendAutomaticWhatsAppMessage(payload: {
  phone: string;
  message: string;
  customerName?: string;
  bookingNumber?: string;
  type?: 'booking_success' | 'booking_cancelled' | 'offer_broadcast' | 'event_reminder_24h';
}): Promise<WhatsAppAutoSendResult> {
  try {
    const res = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = (await res.json().catch(() => ({}))) as WhatsAppAutoSendResult;
    return {
      sent: Boolean(data.sent),
      configured: Boolean(data.configured),
      provider: data.provider,
      messageId: data.messageId,
      reason: data.reason,
      error: data.error
    };
  } catch (err) {
    return {
      sent: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Network error'
    };
  }
}
