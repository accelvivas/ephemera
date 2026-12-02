// Run with Node 24. Uses isolated SQLite and a simulated image store.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

const files = new Set();
const intents = new Set();
const source = 'test-draft.jpg';
let failCopy = false;
let failCleanup = false;
const imageStorage = {
  isAppOwnedImageRef: (ref) => /^images\/[a-z0-9-]+\.jpg$/.test(ref),
  isPreparedDraftImage: (uri) => uri === source,
  imageExists: (ref) => files.has(ref),
  listSealImageIntents: () => [...intents],
  clearSealImageIntent(ref) {
    if (failCleanup) throw new Error('Injected marker cleanup error');
    intents.delete(ref);
  },
  async deleteTicketImage(ref) { return files.delete(ref); },
  async saveTicketImage(uri, id, trackIntent) {
    assert.equal(uri, source);
    assert.equal(trackIntent, true);
    const imageRef = `images/${id}.jpg`;
    assert.ok(!files.has(imageRef));
    intents.add(imageRef);
    files.add(imageRef);
    if (failCopy) throw new Error('Injected partial copy');
    return { imageRef };
  },
};

const modules = new Map();
function load(alias) {
  if (alias === 'react-native') return {
    Platform: { OS: 'android' },
    Image: { getSize: (_uri, onSuccess) => onSuccess(120, 100) },
  };
  if (alias === 'expo-crypto') return { randomUUID: () => require('node:crypto').randomUUID() };
  if (alias === '@/services/imageStorage') return imageStorage;
  if (alias === '@/services/archivePhoto') return { deleteThermalArchivePhotoCache: async () => undefined };
  assert.ok(alias.startsWith('@/'), alias);
  if (modules.has(alias)) return modules.get(alias).exports;
  const module = { exports: {} };
  modules.set(alias, module);
  const filename = path.join(__dirname, '..', 'src', alias.slice(2) + '.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  new Function('require', 'module', 'exports', outputText)(load, module, module.exports);
  return module.exports;
}

const { initializeDatabase } = load('@/database/migrations');
const { peekNextSerialNumber } = load('@/database/serialRepository');
const { deleteTicketRecord, getTicketById, countTickets, getArchiveCollection } = load('@/database/ticketRepository');
const { recoverSealImageIntents, saveValidatedTicket } = load('@/services/ticketPersistence');

async function verify() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ephemera-seal-'));
  const filename = path.join(folder, 'archive.db');
  let sqlite = new DatabaseSync(filename);
  let loseCommitAcknowledgement = false;
  let failRead = false;
  const db = {
    async execAsync(sql) { sqlite.exec(sql); },
    async runAsync(sql, params) { return sqlite.prepare(sql).run(...params); },
    async getFirstAsync(sql, params = []) {
      if (failRead) throw new Error('Injected read failure');
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async getAllAsync(sql, params) {
      if (failRead) throw new Error('Injected read failure');
      return sqlite.prepare(sql).all(...params);
    },
    async withExclusiveTransactionAsync(task) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        await task(db);
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
      if (loseCommitAcknowledgement) {
        loseCommitAcknowledgement = false;
        failRead = true;
        throw new Error('Injected lost commit acknowledgement');
      }
    },
  };
  const input = (id, templateType = 'classic_stub') => ({
    id, title: 'A test memory', templateType, caption: 'Caption', backNote: 'Private',
    sourceImageUri: source, momentAt: '2024-01-01T00:00:00.000Z',
  });

  try {
    await initializeDatabase(db);
    assert.equal(await peekNextSerialNumber(db), 1);
    await assert.rejects(
      saveValidatedTicket(db, { ...input('missing-photo'), sourceImageUri: 'missing' }),
      { code: 'IMAGE_NOT_FOUND' }
    );
    failCopy = true;
    await assert.rejects(saveValidatedTicket(db, input('copy-failure')));
    assert.equal(files.size, 0);
    assert.equal(await countTickets(db), 0);
    failCopy = false;

    sqlite.exec("CREATE TRIGGER reject_ticket BEFORE INSERT ON stubs BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    await assert.rejects(saveValidatedTicket(db, input('rollback')));
    assert.equal(await peekNextSerialNumber(db), 1);
    assert.equal(files.size, 0);
    sqlite.exec('DROP TRIGGER reject_ticket');

    sqlite.exec("CREATE TRIGGER reject_sequence BEFORE UPDATE ON serial_sequences BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    await assert.rejects(saveValidatedTicket(db, input('sequence-failure')));
    assert.equal(await peekNextSerialNumber(db), 1);
    assert.equal(await countTickets(db), 0);
    assert.equal(files.size, 0);
    sqlite.exec('DROP TRIGGER reject_sequence');

    const classic = saveValidatedTicket(db, input('classic'));
    const duplicate = saveValidatedTicket(db, input('classic'));
    assert.equal(classic, duplicate);
    const [first, second] = await Promise.all([classic, saveValidatedTicket(db, input('thermal', 'thermal_receipt'))]);
    assert.deepEqual([first.serialNumber, second.serialNumber].sort(), [1, 2]);
    assert.equal(first.backNote, 'Private');
    assert.notEqual(first.momentAt, first.validatedAt);
    assert.deepEqual(await saveValidatedTicket(db, input('classic')), first);
    assert.equal(await countTickets(db), 2);

    loseCommitAcknowledgement = true;
    await assert.rejects(saveValidatedTicket(db, input('uncertain')), { code: 'SAVE_OUTCOME_UNKNOWN' });
    assert.ok(files.has('images/uncertain.jpg'));
    failRead = false;
    assert.equal((await saveValidatedTicket(db, input('uncertain'))).serialNumber, 3);
    failCleanup = true;
    assert.equal((await saveValidatedTicket(db, input('marker'))).serialNumber, 4);
    failCleanup = false;
    await deleteTicketRecord(db, 'classic');
    files.add('images/abandoned.jpg');
    intents.add('images/abandoned.jpg');
    sqlite.close();
    sqlite = new DatabaseSync(filename);
    await initializeDatabase(db);
    await recoverSealImageIntents(db);
    assert.ok(files.has((await getTicketById(db, 'thermal')).imageUri));
    assert.ok(files.has('images/marker.jpg'));
    assert.ok(!files.has('images/abandoned.jpg'));
    assert.equal(intents.size, 0);
    assert.equal((await saveValidatedTicket(db, input('after-restart'))).serialNumber, 5);
    await verifyArchive(db, sqlite);
  } finally {
    sqlite.close();
    for (const entry of fs.readdirSync(folder)) fs.unlinkSync(path.join(folder, entry));
    fs.rmdirSync(folder);
  }
  console.log('Seal and Archive verification passed.');
}

async function verifyArchive(db, sqlite) {
  const insert = sqlite.prepare(`
    INSERT INTO stubs (id, serial_number, title, template_type, location_name, image_uri,
      moment_at, created_at, validated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const validationTime = '2090-01-01T00:00:00.000Z';
  for (let size = 4, nextSerial = 6; size < 500;) {
    const serial = nextSerial++;
    const id = `fixture-${serial}`;
    const title = serial === 6 ? "Coffee 100%_ O'Brien" : 'Weekday coffee';
    const location = serial === 6 ? 'Lipa City' : 'Tagaytay';
    const template = serial % 2 ? 'classic_stub' : 'thermal_receipt';
    insert.run(id, serial, title, template, location, `images/${id}.jpg`,
      serial === 6 ? '2026-01-01' : '2020-01-01', validationTime, validationTime);
    size++;
    if (![10, 50, 100, 500].includes(size)) continue;

    const start = performance.now();
    const all = await getArchiveCollection(db, '', 'all');
    const matching = await getArchiveCollection(db, ' TAGAYTAY ', 'classic_stub');
    const elapsed = performance.now() - start;
    assert.equal(all.total, size);
    assert.equal(all.tickets[0].serialNumber, serial);
    assert.equal(matching.total, size);
    assert.ok(matching.tickets.length > 0);
    assert.ok(matching.tickets.every((ticket) => ticket.templateType === 'classic_stub'));
    assert.ok(!('backNote' in all.tickets[0]));
    console.log(`Archive ${size} rows, unfiltered and filtered queries with mapping: ${elapsed.toFixed(2)} ms`);
  }

  for (const query of ['  COFFEE 100  ', '%_', "O'BRIEN", 'LIPA']) {
    const result = await getArchiveCollection(db, query, 'thermal_receipt');
    assert.deepEqual(result.tickets.map((ticket) => ticket.id), ['fixture-6']);
    assert.equal(result.total, 500);
  }
  assert.equal((await getArchiveCollection(db, 'lipa', 'classic_stub')).tickets.length, 0);
  assert.equal((await getArchiveCollection(db, "x' OR 1=1 --", 'all')).tickets.length, 0);
  await assert.rejects(getArchiveCollection({ ...db, getAllAsync: async () => { throw Error('read failure'); } }, '', 'all'));

  const plan = sqlite.prepare(`
    EXPLAIN QUERY PLAN SELECT id, title FROM stubs WHERE template_type = ?
    ORDER BY validated_at DESC, serial_number DESC
  `).all('thermal_receipt');
  assert.ok(plan.some((step) => step.detail.includes('idx_stubs_template_validated_at')));
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
