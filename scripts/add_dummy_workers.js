let sqlite3Module;
try {
  sqlite3Module = require('sqlite3');
} catch (error) {
  sqlite3Module = require('../api/node_modules/sqlite3');
}
const sqlite3 = sqlite3Module.verbose();
const path = require('path');

const TARGET_COUNT = 50;
const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const dbPath = path.join(__dirname, '../database/workers.db');
const db = new sqlite3.Database(dbPath);

const get = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => {
    if (err) {
      return reject(err);
    }
    resolve(row);
  });
});

const run = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function callback(err) {
    if (err) {
      return reject(err);
    }
    resolve(this);
  });
});

(async () => {
  try {
    const row = await get('SELECT COUNT(*) AS count FROM workers');
    const existing = row?.count || 0;
    const toCreate = TARGET_COUNT - existing;

    if (toCreate <= 0) {
      console.log(`Already have ${existing} workers (target ${TARGET_COUNT}).`);
      db.close();
      return;
    }

    console.log(`Creating ${toCreate} dummy workers to reach ${TARGET_COUNT}...`);

    for (let i = 1; i <= toCreate; i += 1) {
      const index = existing + i;
      const name = `Deneme Personel ${index.toString().padStart(3, '0')}`;
      const position = index % 3 === 0 ? 'Operatör' : index % 5 === 0 ? 'Sürücü' : 'Temizlik Görevlisi';
      const email = `deneme${index}@erzurum-temizlik.test`;
      const phone = `+90 555 ${String(1000 + index).padStart(4, '0')} ${String(1000 + index * 3).slice(-4)}`;
      const startDate = '2024-01-01';
      const status = 'available';
      const hoursWorked = Math.floor(Math.random() * 12);
      const overtimeHours = Math.floor(Math.random() * 3);
      const homeRegionId = (index % 4) + 1;
      const shiftPreferenceWeight = [1, 1.2, 1.5, 2][index % 4];
      const mobilityLevel = (index % 5) + 1;

      const workerInsert = await run(
        `INSERT INTO workers (
          name, position, email, phone, start_date, status, shift_id,
          hours_worked_this_week, overtime_hours, last_work_date, notes,
          home_region_id, fixed_region, fixed_shift_id, shift_preference_weight,
          mobility_level, unavailable_regions, preferred_roles, is_backup,
          consecutive_night_duties, last_region_id, last_assigned_region_id, last_assigned_shift_id,
          region_rotation_index, region_rotation_locked, region_experience
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, NULL, ?, 0, NULL, ?, ?, NULL, NULL, 0, 0, NULL, NULL, NULL, 0, 0, NULL)`,
        [
          name,
          position,
          email,
          phone,
          startDate,
          status,
          hoursWorked,
          overtimeHours,
          homeRegionId,
          shiftPreferenceWeight,
          mobilityLevel
        ]
      );

      const workerId = workerInsert.lastID;

      await run(
        'INSERT INTO worker_performance (worker_id, efficiency, reliability, rating) VALUES (?, ?, ?, ?)',
        [workerId, 90 + (index % 10), 88 + (index % 10), 4 + ((index % 5) * 0.1)]
      );

      await run(
        'INSERT INTO worker_preferences (worker_id, preferred_shifts, max_hours_per_week, notes) VALUES (?, ?, ?, ?)',
        [workerId, index % 2 === 0 ? '1,2' : '1', 40, null]
      );

      const shiftPref = (index % 3) + 1;
      await run(
        'INSERT INTO worker_shift_preferences (worker_id, shift_id, preference_level, priority, notes) VALUES (?, ?, ?, ?, ?)',
        [workerId, shiftPref, 3 + (index % 3), 1 + (index % 2), null]
      );

      for (const day of DAY_KEYS) {
        const isWeekday = !['saturday', 'sunday'].includes(day);
        await run(
          'INSERT INTO worker_availability (worker_id, day_of_week, is_available, shift_slots) VALUES (?, ?, ?, ?)',
          [workerId, day, isWeekday ? 1 : 0, isWeekday ? '1' : null]
        );
      }

      if (index % 4 === 0) {
        await run(
          'INSERT INTO worker_skills (worker_id, skill_code) VALUES (?, ?)',
          [workerId, position === 'Sürücü' ? 'driver' : 'operator']
        );
      }

      if (index % 6 === 0) {
        await run(
          'INSERT INTO worker_region_preferences (worker_id, region_id, preference_level) VALUES (?, ?, ?)',
          [workerId, homeRegionId, 4]
        );
      }
    }

    console.log('Dummy workers inserted successfully.');
  } catch (error) {
    console.error('Failed to seed workers:', error);
  } finally {
    db.close();
  }
})();
