// Creates the tables, an admin, a test user, tips and a few sample reports.
// Safe to run more than once.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const pool = require('./db');

const tips = [
  ['Use a surge protector on every sensitive device', 'Surge Protection', 'Voltage spikes when power returns can damage TVs, laptops and fridges. Plug them into a surge-protected extension, not directly into the wall. Replace surge protectors every 2-3 years because the protection wears out.'],
  ['Unplug appliances when the lights go off', 'Surge Protection', 'Switch off or unplug fridges, TVs and computers as soon as power goes. Wait 3-5 minutes after it returns before plugging back in, in case it fluctuates.'],
  ['Use a voltage guard for your fridge', 'Surge Protection', 'Compressors are damaged by low and high voltage. A fridge guard delays switch-on after an outage and cuts power if voltage is unsafe.'],
  ['Stagger heavy appliances on backup power', 'Appliance Load', 'Add up the watts before you connect anything to an inverter or generator. Run the iron, kettle and water heater one at a time, never together.'],
  ['Switch to LED bulbs', 'Energy Saving', 'LED bulbs use about 80% less electricity than old bulbs, so your battery or fuel lasts much longer during an outage.'],
  ['Charge your power bank and phone early', 'Energy Saving', 'When you hear of a planned outage, charge phones, power banks and rechargeable lamps first. Lower screen brightness and close unused apps to stretch the battery.'],
  ['Keep inverter batteries cool and ventilated', 'Battery Care', 'Heat shortens battery life. Place the battery in a shaded, ventilated spot, away from direct sun, and keep the terminals clean and tight.'],
  ['Do not drain a lead-acid battery fully', 'Battery Care', 'Regularly draining a lead-acid battery to zero ruins it. Try to keep it above 50% charge, and top up distilled water if it is a flooded type.'],
  ['Generator safety: never run it indoors', 'Safety', 'Generators give off carbon monoxide, which is deadly. Run them outside, far from windows and doors. Let the engine cool before refuelling and store fuel safely away from the generator.'],
  ['Be careful with candles and kerosene lamps', 'Safety', 'Never leave a candle burning unattended or near curtains. Rechargeable lamps and torches are much safer, especially around children.'],
];

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const userHash = await bcrypt.hash('password123', 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, city, area, backup_setup) VALUES
     ('Admin', 'admin@gridwatch.com', $1, 'admin', 'Accra', 'East Legon', 'solar'),
     ('Test User', 'testuser@example.com', $2, 'user', 'Accra', 'Madina', 'inverter')
     ON CONFLICT (email) DO NOTHING`,
    [adminHash, userHash]
  );

  for (const [title, category, content] of tips) {
    await pool.query(
      'INSERT INTO tips (title, category, content) VALUES ($1,$2,$3) ON CONFLICT (title) DO NOTHING',
      [title, category, content]
    );
  }

  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM reports');
  if (rows[0].n === 0) {
    await pool.query(`
      INSERT INTO reports (user_id, area, status, notes, est_duration, created_at)
      SELECT u.id, v.area, v.status, v.notes, v.dur, NOW() - v.ago
      FROM users u,
      (VALUES
        ('Madina', 'Outage', 'Lights off since morning', '3 hours', INTERVAL '40 minutes'),
        ('East Legon', 'Power On', 'Power is back and stable', NULL, INTERVAL '2 hours'),
        ('Kumasi', 'Low Voltage', 'Bulbs are dim, fridge struggling', 'Unknown', INTERVAL '1 hour')
      ) AS v(area, status, notes, dur, ago)
      WHERE u.email = 'testuser@example.com'`);
  }

  console.log('Database ready. Admin: admin@gridwatch.com / Admin@123 | User: testuser@example.com / password123');
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
