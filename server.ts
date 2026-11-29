import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REMINDER_STORE_PATH = path.join(os.tmpdir(), 'sk_sound_reminders_v1.json');

interface ReminderBookingRecord {
  id: string;
  bookingNumber: string;
  customerName: string;
  customerPhone: string;
  eventDate: string;
  eventEndDate?: string;
  location: string;
  exactLocation?: string;
  selectedItems?: { name: string; qty: number }[];
  totalAmount: number;
  balanceDue: number;
  status: string;
  createdAt?: string;
  businessName?: string;
  ownerPhone?: string;
  reminder24hSentAt?: string;
  reminder24hStatus?: 'sent' | 'not_configured' | 'failed';
  reminder24hDetail?: string;
}

const reminderStore = new Map<string, ReminderBookingRecord>();

function loadReminderStore() {
  try {
    if (fs.existsSync(REMINDER_STORE_PATH)) {
      const raw = fs.readFileSync(REMINDER_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const rec of parsed) {
          if (rec && rec.id) {
            reminderStore.set(rec.id, rec);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not load reminder store:', err);
  }
}

function saveReminderStore() {
  try {
    fs.writeFileSync(
      REMINDER_STORE_PATH,
      JSON.stringify(Array.from(reminderStore.values()), null, 2),
      'utf-8'
    );
  } catch (err) {
    console.warn('Could not save reminder store:', err);
  }
}

loadReminderStore();

function formatIndianWhatsAppNumber(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length > 10 && digits.startsWith('91')) return digits;
  if (digits.length > 10) return `91${digits.slice(-10)}`;
  return digits;
}

function getConfiguredWhatsAppProvider(): 'meta_cloud' | 'twilio' | 'webhook' | null {
  if (process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return 'meta_cloud';
  }
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_WHATSAPP_FROM
  ) {
    return 'twilio';
  }
  if (process.env.WHATSAPP_WEBHOOK_URL) {
    return 'webhook';
  }
  return null;
}

async function dispatchWhatsAppViaProvider(params: {
  waNumber: string;
  message: string;
  customerName?: string;
  bookingNumber?: string;
  type?: string;
}): Promise<{
  sent: boolean;
  configured: boolean;
  provider?: string;
  messageId?: string;
  reason?: string;
  error?: string;
  httpStatus?: number;
}> {
  const provider = getConfiguredWhatsAppProvider();
  if (!provider) {
    return {
      sent: false,
      configured: false,
      reason: 'WHATSAPP_API_NOT_CONFIGURED'
    };
  }

  try {
    if (provider === 'meta_cloud') {
      const token = process.env.WHATSAPP_CLOUD_API_TOKEN!;
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
      const templateName = process.env.WHATSAPP_TEMPLATE_NAME;

      const bodyPayload = templateName
        ? {
            messaging_product: 'whatsapp',
            to: params.waNumber,
            type: 'template',
            template: {
              name: templateName,
              language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [{ type: 'text', text: params.message.slice(0, 1000) }]
                }
              ]
            }
          }
        : {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: params.waNumber,
            type: 'text',
            text: { preview_url: false, body: params.message }
          };

      const response = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(bodyPayload)
        }
      );

      const data = (await response.json().catch(() => ({}))) as Record<string, any>;
      if (!response.ok) {
        return {
          sent: false,
          configured: true,
          provider,
          httpStatus: 502,
          error: data?.error?.message || 'Meta WhatsApp API rejected request'
        };
      }

      return {
        sent: true,
        configured: true,
        provider,
        messageId: data?.messages?.[0]?.id
      };
    }

    if (provider === 'twilio') {
      const sid = process.env.TWILIO_ACCOUNT_SID!;
      const authToken = process.env.TWILIO_AUTH_TOKEN!;
      const from = process.env.TWILIO_WHATSAPP_FROM!.startsWith('whatsapp:')
        ? process.env.TWILIO_WHATSAPP_FROM!
        : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM!}`;

      const formParams = new URLSearchParams();
      formParams.append('From', from);
      formParams.append('To', `whatsapp:+${params.waNumber}`);
      formParams.append('Body', params.message);

      const authHeader = Buffer.from(`${sid}:${authToken}`).toString('base64');
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: formParams.toString()
        }
      );

      const data = (await response.json().catch(() => ({}))) as Record<string, any>;
      if (!response.ok) {
        return {
          sent: false,
          configured: true,
          provider,
          httpStatus: 502,
          error: data?.message || 'Twilio WhatsApp API rejected request'
        };
      }

      return {
        sent: true,
        configured: true,
        provider,
        messageId: data?.sid
      };
    }

    const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL!;
    const webhookSecret = process.env.WHATSAPP_WEBHOOK_SECRET;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (webhookSecret) {
      headers['x-webhook-secret'] = webhookSecret;
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone: params.waNumber,
        e164: `+${params.waNumber}`,
        message: params.message,
        customerName: params.customerName || '',
        bookingNumber: params.bookingNumber || '',
        type: params.type || 'booking_success'
      })
    });

    if (!response.ok) {
      return {
        sent: false,
        configured: true,
        provider,
        httpStatus: 502,
        error: `Webhook returned HTTP ${response.status}`
      };
    }

    return {
      sent: true,
      configured: true,
      provider
    };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      provider,
      httpStatus: 500,
      error: err instanceof Error ? err.message : 'WhatsApp dispatch failed'
    };
  }
}

function buildServerReminder24hMessage(rec: ReminderBookingRecord): string {
  const bizName = rec.businessName || 'SK Sound DJ Bandhi';
  const ownerPhone = rec.ownerPhone || '9973492726';
  const dateText =
    rec.eventEndDate && rec.eventEndDate !== rec.eventDate
      ? `${rec.eventDate} से ${rec.eventEndDate}`
      : rec.eventDate;
  const itemsText =
    rec.selectedItems && rec.selectedItems.length > 0
      ? `\nसामान: ${rec.selectedItems.map((i) => `${i.name} × ${i.qty}`).join(', ')}`
      : '';
  const exactLocLine = rec.exactLocation?.trim() ? `\nसटीक पता: ${rec.exactLocation.trim()}` : '';
  const balanceLine =
    rec.totalAmount > 0
      ? rec.balanceDue > 0
        ? `\nबकाया राशि (Balance): ₹${rec.balanceDue.toLocaleString('en-IN')}`
        : '\nपेमेंट स्टेटस: पूरा भुगतान (Full Paid)'
      : '';

  return `नमस्ते ${rec.customerName} जी,\n*रिमाइंडर (24 Hours Left):* कल (${dateText}) ${bizName} में आपका कार्यक्रम बुक है!\nबुकिंग नंबर: ${rec.bookingNumber}\nस्थान: ${rec.location}${exactLocLine}${itemsText}${balanceLine}\nसमय या लोकेशन में कोई बदलाव हो तो तुरंत कॉल करें: +91 ${ownerPhone}`;
}

function isRecordDueFor24hReminder(rec: ReminderBookingRecord, nowMs = Date.now()): boolean {
  if (rec.status === 'cancelled' || rec.status === 'completed') return false;
  if (rec.reminder24hSentAt) return false;
  if (!rec.eventDate) return false;

  const parts = rec.eventDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;

  const anchorMs = new Date(parts[0], parts[1] - 1, parts[2], 9, 0, 0, 0).getTime();
  const msUntilEvent = anchorMs - nowMs;
  const oneDayMs = 24 * 60 * 60 * 1000;
  if (msUntilEvent <= 0 || msUntilEvent > oneDayMs) return false;

  if (rec.createdAt) {
    const createdMs = new Date(rec.createdAt).getTime();
    if (!isNaN(createdMs) && nowMs - createdMs < 10 * 60 * 1000) {
      return false;
    }
  }
  return true;
}

async function runAutomated24hReminderCycle(): Promise<number> {
  const nowMs = Date.now();
  let processed = 0;

  for (const [id, rec] of reminderStore.entries()) {
    if (!isRecordDueFor24hReminder(rec, nowMs)) continue;
    const waNumber = formatIndianWhatsAppNumber(rec.customerPhone);
    if (!waNumber || waNumber.length < 10) continue;

    const message = buildServerReminder24hMessage(rec);
    const result = await dispatchWhatsAppViaProvider({
      waNumber,
      message,
      customerName: rec.customerName,
      bookingNumber: rec.bookingNumber,
      type: 'event_reminder_24h'
    });

    const updated: ReminderBookingRecord = {
      ...rec,
      reminder24hSentAt: new Date().toISOString(),
      reminder24hStatus: result.sent ? 'sent' : !result.configured ? 'not_configured' : 'failed',
      reminder24hDetail: result.provider || result.reason || result.error || 'reminder_checked'
    };
    reminderStore.set(id, updated);
    processed += 1;
  }

  if (processed > 0) {
    saveReminderStore();
  }
  return processed;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/whatsapp/status', (_req, res) => {
    const provider = getConfiguredWhatsAppProvider();
    res.json({
      configured: provider !== null,
      provider
    });
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    const { phone, message, customerName, bookingNumber, type } = req.body || {};
    const waNumber = formatIndianWhatsAppNumber(phone);

    if (!waNumber || waNumber.length < 10 || !message || typeof message !== 'string') {
      res.status(400).json({
        sent: false,
        configured: getConfiguredWhatsAppProvider() !== null,
        error: 'Valid 10-digit mobile number and message are required.'
      });
      return;
    }

    const result = await dispatchWhatsAppViaProvider({
      waNumber,
      message,
      customerName,
      bookingNumber,
      type
    });

    res.status(result.httpStatus || 200).json({
      sent: result.sent,
      configured: result.configured,
      provider: result.provider,
      messageId: result.messageId,
      reason: result.reason,
      error: result.error
    });
  });

  app.get('/api/reminders/status', (_req, res) => {
    const provider = getConfiguredWhatsAppProvider();
    const records: Record<
      string,
      { reminder24hSentAt?: string; reminder24hStatus?: string; reminder24hDetail?: string }
    > = {};
    for (const [id, rec] of reminderStore.entries()) {
      if (rec.reminder24hSentAt) {
        records[id] = {
          reminder24hSentAt: rec.reminder24hSentAt,
          reminder24hStatus: rec.reminder24hStatus,
          reminder24hDetail: rec.reminder24hDetail
        };
      }
    }
    res.json({
      configured: provider !== null,
      provider,
      records
    });
  });

  app.post('/api/reminders/sync', async (req, res) => {
    const { bookings, businessName, ownerPhone } = req.body || {};
    if (Array.isArray(bookings)) {
      const incomingIds = new Set<string>();
      for (const b of bookings) {
        if (!b || !b.id) continue;
        incomingIds.add(b.id);
        const existing = reminderStore.get(b.id);
        reminderStore.set(b.id, {
          id: b.id,
          bookingNumber: String(b.bookingNumber || ''),
          customerName: String(b.customerName || ''),
          customerPhone: String(b.customerPhone || ''),
          eventDate: String(b.eventDate || ''),
          eventEndDate: b.eventEndDate ? String(b.eventEndDate) : undefined,
          location: String(b.location || ''),
          exactLocation: b.exactLocation ? String(b.exactLocation) : undefined,
          selectedItems: Array.isArray(b.selectedItems)
            ? b.selectedItems.map((it: any) => ({ name: String(it.name || ''), qty: Number(it.qty || 0) }))
            : undefined,
          totalAmount: Number(b.totalAmount || 0),
          balanceDue: Number(b.balanceDue || 0),
          status: String(b.status || 'pending_payment'),
          createdAt: b.createdAt ? String(b.createdAt) : undefined,
          businessName: businessName ? String(businessName) : existing?.businessName,
          ownerPhone: ownerPhone ? String(ownerPhone) : existing?.ownerPhone,
          reminder24hSentAt: b.reminder24hSentAt || existing?.reminder24hSentAt,
          reminder24hStatus: b.reminder24hStatus || existing?.reminder24hStatus,
          reminder24hDetail: existing?.reminder24hDetail
        });
      }

      for (const existingId of Array.from(reminderStore.keys())) {
        if (!incomingIds.has(existingId)) {
          reminderStore.delete(existingId);
        }
      }
      saveReminderStore();
    }

    await runAutomated24hReminderCycle();

    const records: Record<
      string,
      { reminder24hSentAt?: string; reminder24hStatus?: string; reminder24hDetail?: string }
    > = {};
    for (const [id, rec] of reminderStore.entries()) {
      if (rec.reminder24hSentAt) {
        records[id] = {
          reminder24hSentAt: rec.reminder24hSentAt,
          reminder24hStatus: rec.reminder24hStatus,
          reminder24hDetail: rec.reminder24hDetail
        };
      }
    }

    res.json({
      ok: true,
      configured: getConfiguredWhatsAppProvider() !== null,
      records
    });
  });

  app.post('/api/reminders/send-now', async (req, res) => {
    const { booking, businessName, ownerPhone } = req.body || {};
    if (!booking || !booking.id || !booking.customerPhone) {
      res.status(400).json({ sent: false, error: 'Valid booking details required.' });
      return;
    }

    const rec: ReminderBookingRecord = {
      id: String(booking.id),
      bookingNumber: String(booking.bookingNumber || ''),
      customerName: String(booking.customerName || ''),
      customerPhone: String(booking.customerPhone || ''),
      eventDate: String(booking.eventDate || ''),
      eventEndDate: booking.eventEndDate ? String(booking.eventEndDate) : undefined,
      location: String(booking.location || ''),
      exactLocation: booking.exactLocation ? String(booking.exactLocation) : undefined,
      selectedItems: Array.isArray(booking.selectedItems)
        ? booking.selectedItems.map((it: any) => ({ name: String(it.name || ''), qty: Number(it.qty || 0) }))
        : undefined,
      totalAmount: Number(booking.totalAmount || 0),
      balanceDue: Number(booking.balanceDue || 0),
      status: String(booking.status || 'confirmed'),
      createdAt: booking.createdAt ? String(booking.createdAt) : undefined,
      businessName: businessName ? String(businessName) : undefined,
      ownerPhone: ownerPhone ? String(ownerPhone) : undefined
    };

    const waNumber = formatIndianWhatsAppNumber(rec.customerPhone);
    const message = buildServerReminder24hMessage(rec);
    const result = await dispatchWhatsAppViaProvider({
      waNumber,
      message,
      customerName: rec.customerName,
      bookingNumber: rec.bookingNumber,
      type: 'event_reminder_24h'
    });

    const sentAt = new Date().toISOString();
    rec.reminder24hSentAt = sentAt;
    rec.reminder24hStatus = result.sent ? 'sent' : !result.configured ? 'not_configured' : 'failed';
    rec.reminder24hDetail = result.provider || result.reason || result.error || 'manual_trigger';
    reminderStore.set(rec.id, rec);
    saveReminderStore();

    res.status(result.httpStatus || 200).json({
      sent: result.sent,
      configured: result.configured,
      provider: result.provider,
      sentAt,
      status: rec.reminder24hStatus,
      reason: result.reason,
      error: result.error
    });
  });

  // Check every 60s for bookings entering the 24-hour pre-event window
  void runAutomated24hReminderCycle();
  setInterval(() => {
    void runAutomated24hReminderCycle();
  }, 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
