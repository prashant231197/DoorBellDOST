const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'doorbelldost.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL DEFAULT 'DoorbellDost Member',
    email TEXT NOT NULL DEFAULT '',
    wallet_balance INTEGER NOT NULL DEFAULT 250,
    has_pass INTEGER NOT NULL DEFAULT 0,
    pass_visits_remaining INTEGER NOT NULL DEFAULT 0,
    referral_code TEXT NOT NULL,
    selected_app_icon TEXT NOT NULL DEFAULT 'default',
    last_device_id TEXT NOT NULL DEFAULT '',
    last_lat REAL NOT NULL DEFAULT 28.5245,
    last_lng REAL NOT NULL DEFAULT 77.2066,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    device_id TEXT NOT NULL DEFAULT '',
    sid TEXT NOT NULL DEFAULT '',
    tid TEXT NOT NULL DEFAULT '',
    lat REAL NOT NULL DEFAULT 28.5245,
    lng REAL NOT NULL DEFAULT 77.2066,
    expires_at INTEGER NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_tokens (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    line1 TEXT NOT NULL,
    area TEXT NOT NULL,
    city TEXT NOT NULL,
    pincode TEXT NOT NULL,
    contact_phone TEXT NOT NULL,
    lat REAL NOT NULL DEFAULT 28.5245,
    lng REAL NOT NULL DEFAULT 77.2066,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    category TEXT NOT NULL,
    icon_name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    base_price INTEGER NOT NULL,
    original_price INTEGER NOT NULL,
    eta_minutes INTEGER NOT NULL,
    rating REAL NOT NULL,
    reviews_label TEXT NOT NULL,
    included_tasks_json TEXT NOT NULL,
    how_it_works_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS addons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    duration_mins INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS partners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    rating REAL NOT NULL,
    completed_jobs INTEGER NOT NULL,
    vehicle_type TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    address_id TEXT NOT NULL,
    address_snapshot_json TEXT NOT NULL,
    items_json TEXT NOT NULL,
    mode TEXT NOT NULL,
    scheduled_slot TEXT,
    recurring_days_json TEXT,
    subtotal INTEGER NOT NULL,
    discount_amount INTEGER NOT NULL,
    wallet_used INTEGER NOT NULL DEFAULT 0,
    total_amount INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    status TEXT NOT NULL,
    partner_id TEXT NOT NULL,
    start_otp TEXT NOT NULL,
    rating_given INTEGER,
    feedback_given TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS trip_telemetry (
    booking_id TEXT PRIMARY KEY,
    trip_state TEXT NOT NULL,
    eta_seconds INTEGER NOT NULL,
    remaining_distance_meters INTEGER NOT NULL,
    progress_pct INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_quests (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    quest_key TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    reward_amount INTEGER NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL,
    claimed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    target_mobile TEXT NOT NULL,
    booking_id TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('bookings', 'assigned_helper_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('bookings', 'assigned_helper_phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('bookings', 'assigned_helper_vehicle', "TEXT NOT NULL DEFAULT ''");
ensureColumn('bookings', 'helper_assigned', 'INTEGER NOT NULL DEFAULT 0');

function seedCatalog() {
  const serviceCount = db.prepare('SELECT COUNT(*) AS cnt FROM services').get().cnt;
  if (serviceCount === 0) {
    const services = [
      {
        id: 'bathroom',
        name: 'Bathroom Cleaning',
        short_name: 'Bathroom Cleaning',
        category: 'deep_care',
        icon_name: 'shower-head',
        tagline: 'Tiles, washbasin, mirror & toilet sanitization',
        base_price: 49,
        original_price: 150,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '27.6k',
        included_tasks: [
          'Toilet bowl scrubbing and exterior sanitization',
          'Washbasin, taps, and mirror descaling',
          'Wall tiles, floor scrub, and finishing dry wipe',
        ],
        how_it_works: [
          'DoorbellDost Partner arrives in 15 mins for Instant booking',
          'Share 4-digit start OTP to begin session',
          'Quality checklist verified before completion',
        ],
      },
      {
        id: 'fridge',
        name: 'Fridge Cleaning',
        short_name: 'Fridge Cleaning',
        category: 'kitchen',
        icon_name: 'fridge-outline',
        tagline: 'Shelf wipe, spill removal & odor-free sanitization',
        base_price: 149,
        original_price: 250,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '3.9k',
        included_tasks: [
          'Emptying & wiping all glass shelves and door racks',
          'Vegetable crisper wash and rubber gasket cleaning',
          'Food-safe exterior polish & odor neutralizer wipe',
        ],
        how_it_works: [
          'Partner uses food-safe mild cleaning solution',
          'Shelves dried and organized neatly back inside',
          'Exterior handle and body left streak-free',
        ],
      },
      {
        id: 'packing',
        name: 'Packing or Unpacking',
        short_name: 'Packing or Unpacking',
        category: 'laundry',
        icon_name: 'bag-suitcase-outline',
        tagline: 'Neatly fold, pack or organize wardrobe & bags',
        base_price: 39,
        original_price: 125,
        eta_minutes: 15,
        rating: 5.0,
        reviews_label: '3k',
        included_tasks: [
          'Travel luggage packing or post-trip unpacking',
          'Wardrobe sorting, crisp folding & hanger arrangement',
          'Fragile item bubble/cloth wrapping care',
        ],
        how_it_works: [
          'Share packing checklist or suitcase preference',
          'Clothes folded neatly by outfit category',
          'Unpacked items placed straight into closets',
        ],
      },
      {
        id: 'utensils',
        name: 'Utensils',
        short_name: 'Utensils',
        category: 'kitchen',
        icon_name: 'silverware-fork-knife',
        tagline: 'Sparkling sink, scrub & hygienic re-racking',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '21k',
        included_tasks: [
          'Scrubbing daily cookware, plates, and glassware',
          'Sink & dishwashing slab wipe-down',
          'Wiping and neatly re-racking dried utensils',
        ],
        how_it_works: [
          'Partner uses your preferred dish soap & scrubber',
          'Grease & burnt residue soaked and cleaned gently',
          'Countertop left dry and sanitized',
        ],
      },
      {
        id: 'kitchen_prep',
        name: 'Kitchen Prep',
        short_name: 'Kitchen Prep',
        category: 'kitchen',
        icon_name: 'knife',
        tagline: 'Chopping veggies, kneading dough & meal prep',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '4.4k',
        included_tasks: [
          'Washing, peeling, and fine vegetable chopping',
          'Fresh atta dough kneading and portioning',
          'Basic marination prep and slab tidy-up',
        ],
        how_it_works: [
          'Share your menu prep instructions on arrival',
          'Hygienic prep with gloves & clean boards',
          'Prep bowls neatly stored & counter wiped',
        ],
      },
      {
        id: 'dusting',
        name: 'Dusting & Wiping',
        short_name: 'Dusting & Wiping',
        category: 'cleaning',
        icon_name: 'spray-bottle',
        tagline: 'Dry dusting for shelves, sofas, tables & decor',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '9.8k',
        included_tasks: [
          'Microfiber dry dusting of tables, TV units & beds',
          'Sofa cushion fluffing & cobweb removal',
          'Window sills and electronics safe wipe',
        ],
        how_it_works: [
          'Dust-trapping microfiber cloths used',
          'Careful handling around frames and electronics',
          'Quick refresh across all living spaces',
        ],
      },
      {
        id: 'hourly_service',
        name: 'Hourly Service',
        short_name: 'Hourly Service',
        category: 'cleaning',
        icon_name: 'account-clock-outline',
        tagline: 'Dedicated multi-chore house help by the hour',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '30.8k',
        included_tasks: [
          'Combine sweeping, mopping, utensils & dusting freely',
          'Flexible task priority directed by you',
          'Verified DoorbellDost uniform partner with hygiene kit',
        ],
        how_it_works: [
          'Book 1 to 4 hours of dedicated assistance',
          'Prioritize any household chores on arrival',
          'Extend duration seamlessly inside the app',
        ],
      },
      {
        id: 'sweeping_mopping',
        name: 'Sweeping & Mopping',
        short_name: 'Sweeping & Mopping',
        category: 'cleaning',
        icon_name: 'broom',
        tagline: 'Spotless floors with corner-to-corner mopping',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '71.2k',
        included_tasks: [
          'Dry sweeping across all rooms and hallways',
          'Light furniture movement for corner dust removal',
          'Disinfectant wet mopping with clean water rinse',
        ],
        how_it_works: [
          'DoorbellDost Partner arrives in 15 mins',
          'Double-rinse mopping for streak-free floors',
          'Corners & under-bed dust cleared thoroughly',
        ],
      },
      {
        id: 'kitchen_clean',
        name: 'Kitchen Cleaning',
        short_name: 'Kitchen Cleaning',
        category: 'kitchen',
        icon_name: 'stove',
        tagline: 'Stove, chimney exterior, tiles & cabinet wipe',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '31.6k',
        included_tasks: [
          'Gas stove burners, knobs & drip tray degreasing',
          'Kitchen slab and backsplash tile oil removal',
          'Exterior wipe-down of cabinets and appliances',
        ],
        how_it_works: [
          'Targeted degreasing for Indian cooking stains',
          'Safe wipe for granite, marble, and steel',
          'Final dry buff for streak-free shine',
        ],
      },
      {
        id: 'laundry_folding',
        name: 'Laundry & Folding',
        short_name: 'Laundry & Folding',
        category: 'laundry',
        icon_name: 'tshirt-crew',
        tagline: 'Machine load, drying, hanging & crisp folding',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.9,
        reviews_label: '29k',
        included_tasks: [
          'Sorting clothes & running washing machine cycle',
          'Hanging washed clothes neatly on drying rack',
          'Crisp wardrobe-ready folding of dried garments',
        ],
        how_it_works: [
          'Delicates and whites sorted separately',
          'Folded stacks arranged by family member',
          'Ironing available as quick add-on',
        ],
      },
      {
        id: 'balcony_window',
        name: 'Balcony & Windows',
        short_name: 'Balcony & Windows',
        category: 'deep_care',
        icon_name: 'window-open-variant',
        tagline: 'Balcony floor, parapet wall, glass & mesh wash',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.8,
        reviews_label: '27.6k',
        included_tasks: [
          'Balcony floor scrubbing & drain clearing',
          'Parapet wall, railing & grill dust wipe',
          'Window glass & mosquito mesh track cleaning',
        ],
        how_it_works: [
          'Removes monsoon/dust buildup effectively',
          'Sliding tracks cleared of grit',
          'Safe interior-side glass polishing',
        ],
      },
      {
        id: 'fan_staircase',
        name: 'Fans & Staircase',
        short_name: 'Fans & Staircase',
        category: 'deep_care',
        icon_name: 'fan',
        tagline: 'Ceiling fans, blades, railings & staircase sweep',
        base_price: 45,
        original_price: 125,
        eta_minutes: 15,
        rating: 4.7,
        reviews_label: '14.2k',
        included_tasks: [
          'Ceiling & exhaust fan blade dirt removal',
          'Staircase sweeping, mopping & railing wipe',
          'Switchboard & light fixture dry wipe',
        ],
        how_it_works: [
          'Dust-catch cloth prevents floor mess',
          'Safe reach cleaning for all standard ceilings',
          'Completed alongside daily chores effortlessly',
        ],
      },
    ];

    const insertSvc = db.prepare(`
      INSERT INTO services (
        id, name, short_name, category, icon_name, tagline,
        base_price, original_price, eta_minutes, rating, reviews_label,
        included_tasks_json, how_it_works_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of services) {
      insertSvc.run(
        s.id,
        s.name,
        s.short_name,
        s.category,
        s.icon_name,
        s.tagline,
        s.base_price,
        s.original_price,
        s.eta_minutes,
        s.rating,
        s.reviews_label,
        JSON.stringify(s.included_tasks),
        JSON.stringify(s.how_it_works)
      );
    }
  }

  const addonCount = db.prepare('SELECT COUNT(*) AS cnt FROM addons').get().cnt;
  if (addonCount === 0) {
    const insertAddon = db.prepare(
      'INSERT INTO addons (id, name, price, duration_mins) VALUES (?, ?, ?, ?)'
    );
    insertAddon.run('addon_ironing', 'Steam / Dry Ironing (10 pcs)', 79, 20);
    insertAddon.run('addon_fridge', 'Fridge Shelf Quick Wipe', 69, 15);
    insertAddon.run('addon_extra_bath', 'Extra Bathroom Sanitization', 99, 30);
    insertAddon.run('addon_eco_kit', 'DoorbellDost Eco Hygiene Kit', 49, 0);
  }

  const partnerCount = db.prepare('SELECT COUNT(*) AS cnt FROM partners').get().cnt;
  if (partnerCount === 0) {
    const insertPartner = db.prepare(
      'INSERT INTO partners (id, name, phone, rating, completed_jobs, vehicle_type) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertPartner.run('p1', 'Kavita Verma', '+91 98200 44556', 4.9, 640, 'EV Scooter');
    insertPartner.run('p2', 'Sunita Devi', '+91 98111 22334', 4.9, 890, 'EV Scooter');
    insertPartner.run('p3', 'Priya Nair', '+91 98450 77889', 4.8, 512, 'Cycle');
    insertPartner.run('p4', 'Meena Kumari', '+91 98711 90123', 4.9, 735, 'EV Scooter');
  }
}

seedCatalog();

// Safe column migrations for existing doorbelldost.db files
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('users', 'last_device_id', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'last_lat', 'REAL NOT NULL DEFAULT 28.5245');
ensureColumn('users', 'last_lng', 'REAL NOT NULL DEFAULT 77.2066');
ensureColumn('otp_sessions', 'device_id', "TEXT NOT NULL DEFAULT ''");
ensureColumn('otp_sessions', 'sid', "TEXT NOT NULL DEFAULT ''");
ensureColumn('otp_sessions', 'tid', "TEXT NOT NULL DEFAULT ''");
ensureColumn('otp_sessions', 'lat', 'REAL NOT NULL DEFAULT 28.5245');
ensureColumn('otp_sessions', 'lng', 'REAL NOT NULL DEFAULT 77.2066');

module.exports = { db, DB_PATH };
