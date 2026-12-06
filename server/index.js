const http = require('node:http');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { db } = require('./db');

const PORT = Number(process.env.PORT || 4546);
const HOST = process.env.HOST || '0.0.0.0';
const sseClients = new Map(); // bookingId -> Set<ServerResponse>
const rateBuckets = new Map(); // key -> { count, resetAt }

function getClientIp(req) {
  const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cfIp) return cfIp;
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (xff) return xff;
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(req, scope, maxRequests, windowMs) {
  const key = `${scope}:${getClientIp(req)}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > maxRequests;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
}, 60_000);

function nowIso() {
  return new Date().toISOString();
}

const ALLOWED_HEADERS =
  'Content-Type, Authorization, deviceId, swuid, Tid, tid, sid, lat, lng, x-channel, category, app-version, version-code, os-version, pl-version, token, x-swiggy-auth, x-swiggy-auth, faw-flags, x-aws-waf-token, manufacturer, model-name, User-Agent, Accept-Encoding, Connection';

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Expose-Headers':
      'lat, lng, swuid, deviceId, Tid, sid, token, x-swiggy-auth, x-aws-waf-token',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.* FROM auth_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.token = ? AND t.expires_at > ?`
    )
    .get(token, Date.now());
  return row || null;
}

function formatUser(u) {
  return {
    id: u.id,
    mobile: u.mobile,
    name: u.name,
    email: u.email,
    walletBalance: u.wallet_balance,
    hasPass: Boolean(u.has_pass),
    passVisitsRemaining: u.pass_visits_remaining,
    referralCode: u.referral_code,
    selectedAppIcon: u.selected_app_icon,
    lastDeviceId: u.last_device_id || '',
    lastLat: Number(u.last_lat || 28.5245),
    lastLng: Number(u.last_lng || 77.2066),
    createdAt: u.created_at,
  };
}

function formatBooking(b) {
  const partner = db.prepare('SELECT * FROM partners WHERE id = ?').get(b.partner_id);
  const telemetry = db.prepare('SELECT * FROM trip_telemetry WHERE booking_id = ?').get(b.id);
  const bookingUser = db.prepare('SELECT name, mobile FROM users WHERE id = ?').get(b.user_id);
  const helperAssigned = Boolean(b.helper_assigned);
  return {
    id: b.id,
    items: JSON.parse(b.items_json),
    address: JSON.parse(b.address_snapshot_json),
    mode: b.mode,
    scheduledSlot: b.scheduled_slot,
    recurringDays: b.recurring_days_json ? JSON.parse(b.recurring_days_json) : undefined,
    subtotal: b.subtotal,
    discountAmount: b.discount_amount,
    walletUsed: b.wallet_used,
    totalAmount: b.total_amount,
    paymentMethod: b.payment_method,
    status: b.status,
    partnerName: b.assigned_helper_name || (partner ? partner.name : 'Kavita Verma'),
    partnerRating: partner ? partner.rating : 4.9,
    partnerPhone: b.assigned_helper_phone || (partner ? partner.phone : '+91 98200 44556'),
    partnerVehicle: b.assigned_helper_vehicle || (partner ? partner.vehicle_type : 'EV Scooter'),
    helperAssigned,
    userName: bookingUser ? bookingUser.name : 'DoorbellDost Member',
    userMobile: bookingUser ? bookingUser.mobile : '',
    startOtp: b.start_otp,
    ratingGiven: b.rating_given || undefined,
    feedbackGiven: b.feedback_given || undefined,
    createdAt: b.created_at,
    telemetry: telemetry
      ? {
        bookingId: telemetry.booking_id,
        tripState: telemetry.trip_state,
        etaSeconds: telemetry.eta_seconds,
        remainingDistanceMeters: telemetry.remaining_distance_meters,
        progressPct: telemetry.progress_pct,
        updatedAt: telemetry.updated_at,
      }
      : null,
  };
}

function createNotification({ targetMobile, bookingId = null, title, message, type = 'info' }) {
  const id = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const ts = nowIso();
  db.prepare(
    `INSERT INTO notifications (id, target_mobile, booking_id, title, message, type, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(id, targetMobile, bookingId, title, message, type, ts);
  return id;
}

function bootstrapNewUser(userId, mobile, lat = 28.5245, lng = 77.2066) {
  const ts = nowIso();
  db.prepare(
    `INSERT INTO addresses (id, user_id, label, line1, area, city, pincode, contact_phone, lat, lng, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    `addr_${userId}_1`,
    userId,
    'Home',
    '431, Saket, New Delhi',
    'Saket',
    'New Delhi',
    '110017',
    mobile,
    lat,
    lng,
    ts
  );

  db.prepare(
    `INSERT INTO wallet_transactions (user_id, type, amount, description, created_at)
     VALUES (?, 'credit', 250, 'swiggy Welcome Wallet Bonus', ?)`
  ).run(userId, ts);

  const quests = [
    ['q1', 'First swiggy Instant Booking', 'Complete 1 instant booking under 15 mins arrival', 100, 0, 1],
    ['q2', 'Weekly Sparkle Streak', 'Book 3 home care sessions this week', 250, 0, 3],
    ['q3', 'Refer a Neighbour', 'Invite a friend to swiggy for ₹100 reward', 100, 0, 1],
  ];
  const insQ = db.prepare(
    `INSERT INTO user_quests (id, user_id, quest_key, title, description, reward_amount, progress, target, claimed, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );
  for (const [key, title, desc, reward, prog, target] of quests) {
    insQ.run(`${key}_${userId}`, userId, key, title, desc, reward, prog, target, ts);
  }
}

function notifyBookingStream(bookingId) {
  const clients = sseClients.get(bookingId);
  if (!clients || clients.size === 0) return;
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  if (!booking) return;
  const payload = `data: ${JSON.stringify(formatBooking(booking))}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}

// Real-time background telemetry engine: advances active live trips in SQLite
setInterval(() => {
  const activeRows = db
    .prepare(
      `SELECT t.*, b.status AS booking_status
       FROM trip_telemetry t
       JOIN bookings b ON b.id = t.booking_id
       WHERE b.status IN ('live', 'upcoming') AND t.trip_state IN ('assigning', 'en_route')`
    )
    .all();

  for (const row of activeRows) {
    const ts = nowIso();
    if (row.trip_state === 'assigning') {
      db.prepare(
        `UPDATE trip_telemetry
         SET trip_state = 'en_route', progress_pct = 20, updated_at = ?
         WHERE booking_id = ?`
      ).run(ts, row.booking_id);
      notifyBookingStream(row.booking_id);
    } else if (row.trip_state === 'en_route') {
      const nextEta = Math.max(0, row.eta_seconds - 20);
      const nextDist = Math.max(60, row.remaining_distance_meters - 180);
      const nextPct = Math.min(95, row.progress_pct + 15);
      if (nextEta === 0 || nextDist <= 100) {
        db.prepare(
          `UPDATE trip_telemetry
           SET trip_state = 'arrived', eta_seconds = 0, remaining_distance_meters = 50, progress_pct = 100, updated_at = ?
           WHERE booking_id = ?`
        ).run(ts, row.booking_id);
      } else {
        db.prepare(
          `UPDATE trip_telemetry
           SET eta_seconds = ?, remaining_distance_meters = ?, progress_pct = ?, updated_at = ?
           WHERE booking_id = ?`
        ).run(nextEta, nextDist, nextPct, ts, row.booking_id);
      }
      notifyBookingStream(row.booking_id);
    }
  }
}, 3000);

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': ALLOWED_HEADERS,
      'Access-Control-Expose-Headers':
        'lat, lng, swuid, deviceId, Tid, sid, token, x-swiggy-auth, x-aws-waf-token',
    });
    return res.end();
  }

  const parsed = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = parsed.pathname;

  try {
    if (isRateLimited(req, 'global', 180, 60_000)) {
      return sendJson(res, 429, { error: 'Too many requests. Please slow down.' });
    }

    if (
      pathname.startsWith('/api/v3/app/') ||
      pathname === '/api/auth/superuser-login' ||
      pathname === '/api/auth/send-otp'
    ) {
      if (isRateLimited(req, 'auth', 20, 5 * 60_000)) {
        return sendJson(res, 429, { error: 'Too many login attempts. Please wait a few minutes.' });
      }
    }

    // Health
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'swiggy-api', db: 'sqlite' });
    }

    // Direct Superuser Login without OTP (6204507166)
    if (req.method === 'POST' && pathname === '/api/auth/superuser-login') {
      const body = await readBody(req);
      const mobile = String(body.mobile || '').replace(/\D/g, '').slice(-10);
      if (mobile !== '6204507166') {
        return sendJson(res, 403, { error: 'Forbidden. Not a superuser mobile number.' });
      }

      const finalDeviceId =
        String(req.headers.deviceid || req.headers.swuid || body.deviceId || '').trim() ||
        `dd-${crypto.randomUUID()}`;
      const sid = String(req.headers.sid || body.sid || '').trim() || `sid_${crypto.randomBytes(12).toString('hex')}`;
      const tid = String(req.headers.tid || body.tid || '').trim() || `tid_${crypto.randomBytes(12).toString('hex')}`;
      const lat = Number(req.headers.lat ?? body.lat ?? 28.5245) || 28.5245;
      const lng = Number(req.headers.lng ?? body.lng ?? 77.2066) || 77.2066;
      const name = String(body.name || '').trim() || 'Super User';

      let user = db.prepare('SELECT * FROM users WHERE mobile = ?').get(mobile);
      const ts = nowIso();
      if (!user) {
        const refCode = `SUPER${mobile.slice(-4)}`;
        const info = db
          .prepare(
            `INSERT INTO users (
              mobile, name, email, wallet_balance, has_pass, pass_visits_remaining,
              referral_code, selected_app_icon, last_device_id, last_lat, last_lng, created_at, updated_at
            ) VALUES (?, ?, '', 500, 1, 10, ?, 'default', ?, ?, ?, ?, ?)`
          )
          .run(mobile, name, refCode, finalDeviceId, lat, lng, ts, ts);
        const userId = Number(info.lastInsertRowid);
        bootstrapNewUser(userId, mobile, lat, lng);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      } else {
        db.prepare(
          `UPDATE users
           SET name = ?, last_device_id = ?, last_lat = ?, last_lng = ?, updated_at = ?
           WHERE id = ?`
        ).run(name || user.name, finalDeviceId, lat, lng, ts, user.id);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      }

      const token = crypto.randomBytes(24).toString('hex');
      db.prepare(
        `INSERT INTO auth_tokens (token, user_id, created_at, expires_at)
         VALUES (?, ?, ?, ?)`
      ).run(token, user.id, ts, Date.now() + 30 * 24 * 60 * 60 * 1000);

      return sendJson(res, 200, {
        statusCode: 0,
        statusMessage: 'done successfully',
        superUser: true,
        token,
        'x-swiggy-auth': token,
        sid,
        tid,
        deviceId: finalDeviceId,
        lat,
        lng,
        user: formatUser(user),
      });
    }

    // Send OTP (supports both GET /api/v3/app/sms_otp?mobile=... and POST /api/auth/send-otp)
    if (
      (req.method === 'GET' && pathname === '/api/v3/app/sms_otp') ||
      (req.method === 'POST' && pathname === '/api/auth/send-otp')
    ) {
      const body = req.method === 'POST' ? await readBody(req) : {};
      const rawMobile = parsed.searchParams.get('mobile') || body.mobile || '';
      const mobile = String(rawMobile).replace(/\D/g, '').slice(-10);
      if (mobile.length !== 10) {
        return sendJson(res, 400, { error: 'Enter a valid 10-digit mobile number.' });
      }

      const deviceId =
        String(req.headers.deviceid || req.headers.swuid || body.deviceId || '').trim() ||
        `dd-${crypto.randomUUID()}`;
      const sid = String(req.headers.sid || body.sid || '').trim() || `sid_${crypto.randomBytes(12).toString('hex')}`;
      const tid = String(req.headers.tid || body.tid || '').trim() || `tid_${crypto.randomBytes(12).toString('hex')}`;
      const lat = Number(req.headers.lat ?? parsed.searchParams.get('lat') ?? body.lat ?? 28.5245) || 28.5245;
      const lng = Number(req.headers.lng ?? parsed.searchParams.get('lng') ?? body.lng ?? 77.2066) || 77.2066;

      const otpCode = String(Math.floor(1000 + Math.random() * 9000));
      const expiresAt = Date.now() + 5 * 60 * 1000;
      db.prepare(
        `INSERT INTO otp_sessions (mobile, otp_code, device_id, sid, tid, lat, lng, expires_at, verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(mobile, otpCode, deviceId, sid, tid, lat, lng, expiresAt, nowIso());

      console.log(`[swiggy OTP] mobile=+91${mobile} otp=${otpCode} sid=${sid} tid=${tid} loc=${lat},${lng}`);
      const wafToken =
        String(req.headers['x-aws-waf-token'] || '').trim() || `waf_${crypto.randomBytes(10).toString('hex')}`;
      return sendJson(
        res,
        200,
        {
          ok: true,
          statusCode: 0,
          statusMessage: 'done successfully',
          mobile,
          deviceId,
          swuid: deviceId,
          sid,
          tid,
          Tid: tid,
          lat,
          lng,
          'x-aws-waf-token': wafToken,
          expiresInSeconds: 300,
          devOtpCode: otpCode,
          message: `OTP generated in SQLite for +91 ${mobile}`,
        },
        {
          lat: String(lat),
          lng: String(lng),
          swuid: deviceId,
          deviceId,
          Tid: tid,
          sid,
          'x-aws-waf-token': wafToken,
        }
      );
    }

    // Verify OTP (supports both POST /api/v3/app/login/verify and POST /api/auth/verify-otp)
    if (
      req.method === 'POST' &&
      (pathname === '/api/v3/app/login/verify' || pathname === '/api/auth/verify-otp')
    ) {
      const body = await readBody(req);
      const headerSid = String(req.headers.sid || body.sid || '').trim();
      const headerTid = String(req.headers.tid || body.tid || '').trim();
      const headerDeviceId = String(req.headers.deviceid || req.headers.swuid || body.deviceId || '').trim();
      const lat = Number(req.headers.lat ?? body.lat ?? 28.5245) || 28.5245;
      const lng = Number(req.headers.lng ?? body.lng ?? 77.2066) || 77.2066;

      const rawMobile = parsed.searchParams.get('mobile') || body.mobile || '';
      let mobile = String(rawMobile).replace(/\D/g, '').slice(-10);
      const otp = String(body.otp || '').trim();
      const name = String(body.name || '').trim();

      if (otp.length < 4) {
        return sendJson(res, 400, { error: 'Valid 4-digit OTP is required.' });
      }

      // Look up OTP session by sid/tid/deviceId or mobile
      let session = null;
      if (headerSid && headerTid) {
        session = db
          .prepare(
            `SELECT * FROM otp_sessions
             WHERE sid = ? AND tid = ? AND verified = 0
             ORDER BY id DESC LIMIT 1`
          )
          .get(headerSid, headerTid);
        if (session && !mobile) {
          mobile = session.mobile;
        }
      } else if (mobile.length === 10) {
        session = db
          .prepare(
            `SELECT * FROM otp_sessions
             WHERE mobile = ? AND verified = 0
             ORDER BY id DESC LIMIT 1`
          )
          .get(mobile);
      }

      if (!session) {
        return sendJson(res, 400, { error: 'No active OTP session found (sid/tid mismatch or expired).' });
      }
      if (headerDeviceId && session.device_id && session.device_id !== headerDeviceId) {
        return sendJson(res, 403, { error: 'Device ID mismatch for this OTP session.' });
      }
      if (Date.now() > session.expires_at) {
        return sendJson(res, 400, { error: 'OTP expired. Please request a new OTP.' });
      }
      if (session.otp_code !== otp) {
        return sendJson(res, 401, { error: 'Incorrect OTP. Please check and try again.' });
      }

      db.prepare('UPDATE otp_sessions SET verified = 1 WHERE id = ?').run(session.id);

      const finalDeviceId = headerDeviceId || session.device_id;
      let user = db.prepare('SELECT * FROM users WHERE mobile = ?').get(session.mobile);
      const ts = nowIso();
      if (!user) {
        const refCode = `DOST${session.mobile.slice(-4)}`;
        const info = db
          .prepare(
            `INSERT INTO users (
              mobile, name, email, wallet_balance, has_pass, pass_visits_remaining,
              referral_code, selected_app_icon, last_device_id, last_lat, last_lng, created_at, updated_at
            ) VALUES (?, ?, '', 250, 0, 0, ?, 'default', ?, ?, ?, ?, ?)`
          )
          .run(session.mobile, name || 'swiggy Member', refCode, finalDeviceId, lat, lng, ts, ts);
        const userId = Number(info.lastInsertRowid);
        bootstrapNewUser(userId, session.mobile, lat, lng);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      } else {
        const updatedName = name || user.name;
        db.prepare(
          `UPDATE users
           SET name = ?, last_device_id = ?, last_lat = ?, last_lng = ?, updated_at = ?
           WHERE id = ?`
        ).run(updatedName, finalDeviceId, lat, lng, ts, user.id);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      }

      const token = crypto.randomBytes(24).toString('hex');
      const wafToken =
        String(req.headers['x-aws-waf-token'] || '').trim() || `waf_${crypto.randomBytes(10).toString('hex')}`;
      db.prepare(
        `INSERT INTO auth_tokens (token, user_id, created_at, expires_at)
         VALUES (?, ?, ?, ?)`
      ).run(token, user.id, ts, Date.now() + 30 * 24 * 60 * 60 * 1000);

      return sendJson(
        res,
        200,
        {
          statusCode: 0,
          statusMessage: 'done successfully',
          token,
          'x-swiggy-auth': token,
          'x-aws-waf-token': wafToken,
          sid: session.sid,
          tid: session.tid,
          deviceId: finalDeviceId,
          swuid: finalDeviceId,
          lat,
          lng,
          cloningSignalsVerified: Boolean(body.cloningSignalsData),
          user: formatUser(user),
        },
        {
          lat: String(lat),
          lng: String(lng),
          swuid: finalDeviceId,
          deviceId: finalDeviceId,
          Tid: session.tid,
          sid: session.sid,
          token,
          'x-swiggy-auth': token,
          'x-aws-waf-token': wafToken,
        }
      );
    }

    // Address recommend endpoint (mirrors GET https://maps.DOORABELL.com/address/recommend?latlng=<lat>,<lng>)
    if (req.method === 'GET' && pathname === '/address/recommend') {
      const latlng = String(parsed.searchParams.get('latlng') || '28.5245,77.2066');
      const [rawLat, rawLng] = latlng.split(',');
      const lat = Number(rawLat) || 28.5245;
      const lng = Number(rawLng) || 77.2066;

      try {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            String(lat)
          )}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`,
          {
            headers: { Accept: 'application/json', 'User-Agent': 'DoorbellDost/2.0' },
            signal: AbortSignal.timeout(4000),
          }
        );
        if (nomRes.ok) {
          const nom = await nomRes.json();
          const addr = nom.address || {};
          const line1 = String(
            addr.road || addr.residential || addr.building || addr.suburb || `Near (${lat.toFixed(4)}, ${lng.toFixed(4)})`
          ).trim();
          const area = String(
            addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || addr.town || 'Current Locality'
          ).trim();
          const city = String(addr.city || addr.town || addr.state_district || 'New Delhi').trim();
          const pincode = String(addr.postcode || '110017').trim();
          return sendJson(res, 200, {
            statusCode: 0,
            statusMessage: 'done successfully',
            data: {
              formatted_address: nom.display_name || `${line1}, ${area}, ${city} ${pincode}`,
              line1,
              area,
              city,
              pincode,
              lat,
              lng,
            },
          });
        }
      } catch {
        // Fallback if Nominatim is unreachable
      }

      return sendJson(res, 200, {
        statusCode: 0,
        statusMessage: 'done successfully',
        data: {
          formatted_address: `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          line1: `Main Road (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          area: 'Detected Locality',
          city: 'New Delhi',
          pincode: '110017',
          lat,
          lng,
        },
      });
    }

    // Public catalog endpoints
    if (req.method === 'GET' && pathname === '/api/services') {
      const rows = db.prepare('SELECT * FROM services').all();
      const addons = db.prepare('SELECT * FROM addons').all();
      return sendJson(res, 200, {
        services: rows.map((s) => ({
          id: s.id,
          name: s.name,
          shortName: s.short_name,
          category: s.category,
          iconName: s.icon_name,
          tagline: s.tagline,
          basePrice: s.base_price,
          originalPrice: s.original_price,
          etaMinutes: s.eta_minutes,
          rating: s.rating,
          reviewsLabel: s.reviews_label,
          includedTasks: JSON.parse(s.included_tasks_json),
          howItWorks: JSON.parse(s.how_it_works_json),
        })),
        addons: addons.map((a) => ({
          id: a.id,
          name: a.name,
          price: a.price,
          durationMins: a.duration_mins,
        })),
      });
    }

    // Protected endpoints require Bearer token
    const user = getAuthUser(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const token = (req.headers.authorization || '').slice(7).trim();
      db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(token);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && pathname === '/api/me') {
      return sendJson(res, 200, { user: formatUser(user) });
    }

    if (req.method === 'PATCH' && pathname === '/api/me') {
      const body = await readBody(req);
      const nextName = body.name !== undefined ? String(body.name).trim() || user.name : user.name;
      const nextEmail = body.email !== undefined ? String(body.email).trim() : user.email;
      const nextIcon =
        body.selectedAppIcon !== undefined
          ? String(body.selectedAppIcon)
          : user.selected_app_icon;

      db.prepare(
        `UPDATE users SET name = ?, email = ?, selected_app_icon = ?, updated_at = ? WHERE id = ?`
      ).run(nextName, nextEmail, nextIcon, nowIso(), user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 200, { user: formatUser(updated) });
    }

    // Addresses CRUD
    if (req.method === 'GET' && pathname === '/api/addresses') {
      const rows = db
        .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, rowid DESC')
        .all(user.id);
      return sendJson(res, 200, {
        addresses: rows.map((a) => ({
          id: a.id,
          label: a.label,
          line1: a.line1,
          area: a.area,
          city: a.city,
          pincode: a.pincode,
          contactPhone: a.contact_phone,
          lat: Number(a.lat || user.last_lat || 28.5245),
          lng: Number(a.lng || user.last_lng || 77.2066),
          isDefault: Boolean(a.is_default),
        })),
      });
    }

    if (req.method === 'POST' && pathname === '/api/addresses') {
      const body = await readBody(req);
      const line1 = String(body.line1 || '').trim();
      const area = String(body.area || '').trim();
      const city = String(body.city || 'New Delhi').trim();
      const pincode = String(body.pincode || '110017').trim();
      const label = String(body.label || line1.split(',')[0] || 'Home').trim().slice(0, 16);
      const lat = Number(body.lat ?? user.last_lat ?? 28.5245) || 28.5245;
      const lng = Number(body.lng ?? user.last_lng ?? 77.2066) || 77.2066;

      if (!line1 || !area) {
        return sendJson(res, 400, { error: 'Address line and area are required.' });
      }
      const id = `addr_${user.id}_${Date.now()}`;
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
      db.prepare(
        `INSERT INTO addresses (id, user_id, label, line1, area, city, pincode, contact_phone, lat, lng, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(id, user.id, label, line1, area, city, pincode, user.mobile, lat, lng, nowIso());

      return sendJson(res, 201, {
        address: {
          id,
          label,
          line1,
          area,
          city,
          pincode,
          contactPhone: user.mobile,
          lat,
          lng,
          isDefault: true,
        },
      });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/addresses/') && pathname.endsWith('/default')) {
      const addrId = pathname.split('/')[3];
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
      db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?').run(addrId, user.id);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/addresses/')) {
      const addrId = pathname.split('/')[3];
      db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(addrId, user.id);
      return sendJson(res, 200, { ok: true });
    }

    // Wallet & Transactions
    if (req.method === 'GET' && pathname === '/api/wallet') {
      const txns = db
        .prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 30')
        .all(user.id);
      return sendJson(res, 200, {
        balance: user.wallet_balance,
        transactions: txns.map((t) => ({
          id: t.id,
          type: t.type,
          amount: t.amount,
          description: t.description,
          createdAt: t.created_at,
        })),
      });
    }

    if (req.method === 'POST' && pathname === '/api/wallet/topup') {
      const body = await readBody(req);
      const amount = Math.max(0, Math.min(10000, Math.round(Number(body.amount) || 0)));
      if (amount <= 0) return sendJson(res, 400, { error: 'Invalid top-up amount.' });

      db.prepare('UPDATE users SET wallet_balance = wallet_balance + ?, updated_at = ? WHERE id = ?').run(
        amount,
        nowIso(),
        user.id
      );
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, type, amount, description, created_at)
         VALUES (?, 'credit', ?, 'Added money to swiggy Wallet', ?)`
      ).run(user.id, amount, nowIso());

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 200, { balance: updated.wallet_balance });
    }

    // Pass Activation
    if (req.method === 'POST' && pathname === '/api/pass/activate') {
      if (user.has_pass && user.pass_visits_remaining > 0) {
        return sendJson(res, 200, { user: formatUser(user) });
      }
      db.prepare(
        `UPDATE users SET has_pass = 1, pass_visits_remaining = 8, updated_at = ? WHERE id = ?`
      ).run(nowIso(), user.id);
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, type, amount, description, created_at)
         VALUES (?, 'info', 199, 'swiggy Pass Activated (8 Visits)', ?)`
      ).run(user.id, nowIso());
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 200, { user: formatUser(updated) });
    }

    // Quests
    if (req.method === 'GET' && pathname === '/api/quests') {
      const rows = db
        .prepare('SELECT * FROM user_quests WHERE user_id = ? AND claimed = 0')
        .all(user.id);
      return sendJson(res, 200, {
        quests: rows.map((q) => ({
          id: q.id,
          questKey: q.quest_key,
          title: q.title,
          description: q.description,
          rewardAmount: q.reward_amount,
          progress: q.progress,
          target: q.target,
          unlocked: q.progress >= q.target,
        })),
      });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/quests/') && pathname.endsWith('/claim')) {
      const questId = pathname.split('/')[3];
      const q = db
        .prepare('SELECT * FROM user_quests WHERE id = ? AND user_id = ?')
        .get(questId, user.id);
      if (!q || q.claimed || q.progress < q.target) {
        return sendJson(res, 400, { error: 'Quest not eligible to claim.' });
      }
      db.prepare('UPDATE user_quests SET claimed = 1, updated_at = ? WHERE id = ?').run(nowIso(), q.id);
      db.prepare('UPDATE users SET wallet_balance = wallet_balance + ?, updated_at = ? WHERE id = ?').run(
        q.reward_amount,
        nowIso(),
        user.id
      );
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, type, amount, description, created_at)
         VALUES (?, 'credit', ?, ?, ?)`
      ).run(user.id, q.reward_amount, `Quest Reward: ${q.title}`, nowIso());
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 200, { user: formatUser(updated) });
    }

    // Bookings list & create
    if (req.method === 'GET' && pathname === '/api/bookings') {
      const rows = db
        .prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC')
        .all(user.id);
      return sendJson(res, 200, { bookings: rows.map(formatBooking) });
    }

    if (req.method === 'POST' && pathname === '/api/bookings') {
      const body = await readBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      const address = body.address;
      const paymentMethod = String(body.paymentMethod || 'Google Pay (UPI)');
      const useWallet = Boolean(body.useWallet);

      if (items.length === 0 || !address) {
        return sendJson(res, 400, { error: 'Cart items and service address are required.' });
      }

      const subtotal = items.reduce((sum, it) => sum + Number(it.unitPrice || 0), 0);
      const passDiscount =
        user.has_pass && user.pass_visits_remaining > 0 ? Math.round(subtotal * 0.2) : 0;
      const afterPass = Math.max(0, subtotal - passDiscount);
      const walletUsed = useWallet ? Math.min(user.wallet_balance, afterPass) : 0;
      const totalAmount = afterPass - walletUsed;
      const mode = items[0].mode || 'instant';

      const partners = db.prepare('SELECT * FROM partners').all();
      const partner = partners[Math.floor(Math.random() * partners.length)];
      const bookingId = `DD-${Math.floor(10000 + Math.random() * 89999)}`;
      const startOtp = String(Math.floor(1000 + Math.random() * 9000));
      const ts = nowIso();

      db.prepare(
        `INSERT INTO bookings (
          id, user_id, address_id, address_snapshot_json, items_json, mode,
          scheduled_slot, recurring_days_json, subtotal, discount_amount, wallet_used,
          total_amount, payment_method, status, partner_id, start_otp, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        bookingId,
        user.id,
        address.id || 'custom',
        JSON.stringify(address),
        JSON.stringify(items),
        mode,
        items[0].scheduledSlot || null,
        items[0].recurringDays ? JSON.stringify(items[0].recurringDays) : null,
        subtotal,
        passDiscount,
        walletUsed,
        totalAmount,
        paymentMethod,
        mode === 'instant' ? 'live' : 'upcoming',
        partner.id,
        startOtp,
        ts,
        ts
      );

      db.prepare(
        `INSERT INTO trip_telemetry (booking_id, trip_state, eta_seconds, remaining_distance_meters, progress_pct, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        bookingId,
        mode === 'instant' ? 'assigning' : 'scheduled',
        mode === 'instant' ? 100 : 0,
        mode === 'instant' ? 960 : 0,
        mode === 'instant' ? 5 : 0,
        ts
      );

      if (walletUsed > 0) {
        db.prepare(
          `UPDATE users SET wallet_balance = wallet_balance - ?, updated_at = ? WHERE id = ?`
        ).run(walletUsed, ts, user.id);
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, type, amount, description, created_at)
           VALUES (?, 'debit', ?, ?, ?)`
        ).run(user.id, walletUsed, `Booking #${bookingId} payment`, ts);
      }

      if (passDiscount > 0) {
        db.prepare(
          `UPDATE users SET pass_visits_remaining = MAX(0, pass_visits_remaining - 1), updated_at = ? WHERE id = ?`
        ).run(ts, user.id);
      }

      // Progress user quests in SQLite
      db.prepare(
        `UPDATE user_quests
         SET progress = MIN(target, progress + 1), updated_at = ?
         WHERE user_id = ? AND quest_key IN ('q1', 'q2') AND claimed = 0`
      ).run(ts, user.id);

      // Notify Superuser (6204507166) with new order details & location
      const itemsSummary = items.map((i) => i.service?.shortName || i.service?.name || 'Service').join(', ');
      const addrLat = Number(address.lat ?? user.last_lat ?? 28.5245).toFixed(4);
      const addrLng = Number(address.lng ?? user.last_lng ?? 77.2066).toFixed(4);
      createNotification({
        targetMobile: '6204507166',
        bookingId,
        type: 'new_order',
        title: `New Order #${bookingId}`,
        message: `${user.name} (+91 ${user.mobile}) • ${itemsSummary} • ₹${totalAmount} • ${address.line1}, ${address.area} (${addrLat}, ${addrLng})`,
      });

      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 201, {
        booking: formatBooking(booking),
        user: formatUser(updatedUser),
      });
    }

    // Notifications (Superuser order alerts + User helper assignment alerts)
    if (req.method === 'GET' && pathname === '/api/notifications') {
      const rows = db
        .prepare('SELECT * FROM notifications WHERE target_mobile = ? ORDER BY created_at DESC LIMIT 30')
        .all(user.mobile);
      return sendJson(res, 200, {
        notifications: rows.map((n) => ({
          id: n.id,
          targetMobile: n.target_mobile,
          bookingId: n.booking_id || undefined,
          title: n.title,
          message: n.message,
          type: n.type,
          read: Boolean(n.read),
          createdAt: n.created_at,
        })),
      });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/notifications/') && pathname.endsWith('/read')) {
      const notifId = pathname.split('/')[3];
      db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND target_mobile = ?').run(notifId, user.mobile);
      return sendJson(res, 200, { ok: true });
    }

    // Superuser Dispatch Console endpoints (6204507166)
    if (req.method === 'GET' && pathname === '/api/superuser/orders') {
      if (user.mobile !== '6204507166') {
        return sendJson(res, 403, { error: 'Superuser access only.' });
      }
      const rows = db.prepare('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 40').all();
      return sendJson(res, 200, { orders: rows.map(formatBooking) });
    }

    if (
      req.method === 'POST' &&
      pathname.startsWith('/api/superuser/orders/') &&
      pathname.endsWith('/assign-helper')
    ) {
      if (user.mobile !== '6204507166') {
        return sendJson(res, 403, { error: 'Superuser access only.' });
      }
      const bookingId = pathname.split('/')[4];
      const body = await readBody(req);
      const helperName = String(body.helperName || 'Sunita Devi').trim();
      const helperPhone = String(body.helperPhone || '+91 98111 22334').trim();
      const helperVehicle = String(body.helperVehicle || 'EV Scooter').trim();

      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      if (!booking) return sendJson(res, 404, { error: 'Order not found.' });

      const ts = nowIso();
      db.prepare(
        `UPDATE bookings
         SET assigned_helper_name = ?, assigned_helper_phone = ?, assigned_helper_vehicle = ?,
             helper_assigned = 1, status = 'live', updated_at = ?
         WHERE id = ?`
      ).run(helperName, helperPhone, helperVehicle, ts, bookingId);

      db.prepare(
        `UPDATE trip_telemetry
         SET trip_state = 'en_route', eta_seconds = 600, remaining_distance_meters = 850, progress_pct = 35, updated_at = ?
         WHERE booking_id = ?`
      ).run(ts, bookingId);

      const bookingOwner = db.prepare('SELECT * FROM users WHERE id = ?').get(booking.user_id);
      if (bookingOwner) {
        createNotification({
          targetMobile: bookingOwner.mobile,
          bookingId,
          type: 'helper_assigned',
          title: `Helper Assigned for #${bookingId}`,
          message: `You have assigned new helper (${helperName}) will get back soon.`,
        });
      }

      notifyBookingStream(bookingId);
      const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      return sendJson(res, 200, { booking: formatBooking(updated) });
    }

    // Live Booking SSE Stream
    if (req.method === 'GET' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/stream')) {
      const bookingId = pathname.split('/')[3];
      const booking = db
        .prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?')
        .get(bookingId, user.id);
      if (!booking) return sendJson(res, 404, { error: 'Booking not found' });

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });

      if (!sseClients.has(bookingId)) sseClients.set(bookingId, new Set());
      sseClients.get(bookingId).add(res);
      res.write(`data: ${JSON.stringify(formatBooking(booking))}\n\n`);

      req.on('close', () => {
        const set = sseClients.get(bookingId);
        if (set) set.delete(res);
      });
      return;
    }

    // Live polling fallback
    if (req.method === 'GET' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/live')) {
      const bookingId = pathname.split('/')[3];
      const booking = db
        .prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?')
        .get(bookingId, user.id);
      if (!booking) return sendJson(res, 404, { error: 'Booking not found' });
      return sendJson(res, 200, { booking: formatBooking(booking) });
    }

    // Verify Start OTP & Start/Complete session
    if (req.method === 'POST' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/start')) {
      const bookingId = pathname.split('/')[3];
      const body = await readBody(req);
      const booking = db
        .prepare('SELECT * FROM bookings WHERE id = ? AND user_id = ?')
        .get(bookingId, user.id);
      if (!booking) return sendJson(res, 404, { error: 'Booking not found' });
      if (String(body.otp || '').trim() !== booking.start_otp) {
        return sendJson(res, 400, { error: 'Start OTP does not match.' });
      }
      const ts = nowIso();
      db.prepare(`UPDATE bookings SET status = 'live', updated_at = ? WHERE id = ?`).run(ts, bookingId);
      db.prepare(
        `UPDATE trip_telemetry SET trip_state = 'in_progress', eta_seconds = 0, remaining_distance_meters = 0, progress_pct = 100, updated_at = ? WHERE booking_id = ?`
      ).run(ts, bookingId);
      notifyBookingStream(bookingId);
      return sendJson(res, 200, { booking: formatBooking(db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId)) });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/complete')) {
      const bookingId = pathname.split('/')[3];
      const ts = nowIso();
      db.prepare(`UPDATE bookings SET status = 'completed', updated_at = ? WHERE id = ? AND user_id = ?`).run(
        ts,
        bookingId,
        user.id
      );
      db.prepare(
        `UPDATE trip_telemetry SET trip_state = 'completed', eta_seconds = 0, remaining_distance_meters = 0, progress_pct = 100, updated_at = ? WHERE booking_id = ?`
      ).run(ts, bookingId);
      notifyBookingStream(bookingId);
      return sendJson(res, 200, { booking: formatBooking(db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId)) });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/cancel')) {
      const bookingId = pathname.split('/')[3];
      const ts = nowIso();
      db.prepare(`UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ?`).run(
        ts,
        bookingId,
        user.id
      );
      db.prepare(
        `UPDATE trip_telemetry SET trip_state = 'cancelled', updated_at = ? WHERE booking_id = ?`
      ).run(ts, bookingId);
      notifyBookingStream(bookingId);
      return sendJson(res, 200, { booking: formatBooking(db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId)) });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/bookings/') && pathname.endsWith('/rate')) {
      const bookingId = pathname.split('/')[3];
      const body = await readBody(req);
      const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
      const feedback = String(body.feedback || '').trim();
      db.prepare(
        `UPDATE bookings SET rating_given = ?, feedback_given = ?, updated_at = ? WHERE id = ? AND user_id = ?`
      ).run(rating, feedback, nowIso(), bookingId, user.id);
      return sendJson(res, 200, { booking: formatBooking(db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId)) });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`DoorbellDost Real SQLite API running on http://${HOST}:${PORT}`);
});

function shutdown() {
  console.log('Shutting down DoorbellDost server...');
  server.close(() => {
    try {
      db.close?.();
    } catch {}
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
