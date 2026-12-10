/**
 * GudangLaju WMS — Google Apps Script Backend (Code.gs)
 *
 * Cara Pasang:
 * 1. Buka Google Sheets baru (sheets.new)
 * 2. Klik menu: Extensions -> Apps Script
 * 3. Hapus kode bawaan, tempel seluruh kode ini, lalu simpan (Ctrl+S)
 * 4. (Opsional) Di Project Settings -> Script Properties, tambahkan:
 *    Key: API_SECRET | Value: token-rahasia-anda
 * 5. Klik Deploy -> New deployment -> Type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Salin Web App URL (https://script.google.com/macros/s/.../exec)
 *    lalu masukkan ke halaman Integrasi aplikasi atau Vercel Env Var (GAS_WEB_APP_URL).
 * 7. Tab Google Sheets yang otomatis dibuat: Inventory, Transactions, Suppliers, dan Users.
 */

const SHEET_INVENTORY = 'Inventory';
const SHEET_TRANSACTIONS = 'Transactions';
const SHEET_SUPPLIERS = 'Suppliers';
const SHEET_USERS = 'Users';
const AUTH_SESSIONS_PROP_KEY = 'AUTH_SESSIONS_V1';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_HASH_ROUNDS = 1000;

const INVENTORY_HEADERS = [
  'id',
  'sku',
  'name',
  'category',
  'location',
  'unit',
  'stock',
  'minStock',
  'unitPrice',
  'supplier',
  'updatedAt',
  'imageUrl',
];

const TRANSACTION_HEADERS = [
  'id',
  'timestamp',
  'type',
  'sku',
  'itemName',
  'qty',
  'stockBefore',
  'stockAfter',
  'reference',
  'pic',
  'notes',
  'returnCondition',
];

const SUPPLIER_HEADERS = [
  'id',
  'code',
  'name',
  'contact',
  'phone',
  'email',
  'category',
  'leadTimeDays',
];

const USER_HEADERS = [
  'id',
  'username',
  'passwordHash',
  'salt',
  'fullName',
  'role',
  'active',
  'createdAt',
  'lastLoginAt',
];

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifySecret(providedSecret) {
  const props = PropertiesService.getScriptProperties();
  const expected = props.getProperty('API_SECRET');
  if (!expected) return true;
  return providedSecret === expected;
}

function toHex(bytes) {
  return bytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
}

function sha256Hex(input) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input || ''),
    Utilities.Charset.UTF_8
  );
  return toHex(digest);
}

function hashPasswordGas(password, salt) {
  var current = sha256Hex(String(salt || '') + ':' + String(password || ''));
  for (var i = 0; i < PASSWORD_HASH_ROUNDS; i++) {
    current = sha256Hex(current + ':' + String(salt || '') + ':' + String(password || ''));
  }
  return current;
}

function safeEqualsGas(a, b) {
  var s1 = String(a || '');
  var s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  var diff = 0;
  for (var i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function loadSessionsMap() {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(AUTH_SESSIONS_PROP_KEY);
  var parsed = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw) || {};
    } catch (e) {
      parsed = {};
    }
  }
  var nowMs = Date.now();
  var clean = {};
  var keys = Object.keys(parsed);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (parsed[k] && Number(parsed[k].expiresAt || 0) > nowMs) {
      clean[k] = parsed[k];
    }
  }
  return clean;
}

function saveSessionsMap(map) {
  var keys = Object.keys(map);
  if (keys.length > 40) {
    keys.sort(function (a, b) {
      return Number(map[b].expiresAt || 0) - Number(map[a].expiresAt || 0);
    });
    var trimmed = {};
    for (var i = 0; i < 40; i++) {
      trimmed[keys[i]] = map[keys[i]];
    }
    map = trimmed;
  }
  PropertiesService.getScriptProperties().setProperty(
    AUTH_SESSIONS_PROP_KEY,
    JSON.stringify(map)
  );
}

function createGasSession(user) {
  var rawToken = Utilities.getUuid() + '-' + Utilities.getUuid();
  var tokenHash = sha256Hex(rawToken);
  var sessions = loadSessionsMap();
  sessions[tokenHash] = {
    uid: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  saveSessionsMap(sessions);
  return rawToken;
}

function verifyGasSessionToken(rawToken) {
  var cleanToken = String(rawToken || '').trim();
  if (!cleanToken) return null;
  var tokenHash = sha256Hex(cleanToken);
  var sessions = loadSessionsMap();
  var sess = sessions[tokenHash];
  if (!sess) return null;
  if (Number(sess.expiresAt || 0) <= Date.now()) {
    delete sessions[tokenHash];
    saveSessionsMap(sessions);
    return null;
  }
  return sess;
}

function revokeGasSessionToken(rawToken) {
  var cleanToken = String(rawToken || '').trim();
  if (!cleanToken) return;
  var tokenHash = sha256Hex(cleanToken);
  var sessions = loadSessionsMap();
  if (sessions[tokenHash]) {
    delete sessions[tokenHash];
    saveSessionsMap(sessions);
  }
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function readSheetObjects(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(function (row) {
      return row.some(function (cell) {
        return cell !== '' && cell !== null;
      });
    })
    .map(function (row) {
      const obj = {};
      headers.forEach(function (key, idx) {
        obj[key] = row[idx];
      });
      return obj;
    });
}

function formatInventoryRow(raw) {
  return {
    id: String(raw.id || ''),
    sku: String(raw.sku || ''),
    name: String(raw.name || ''),
    category: String(raw.category || 'Umum'),
    location: String(raw.location || ''),
    unit: String(raw.unit || 'pcs'),
    stock: Number(raw.stock || 0),
    minStock: Number(raw.minStock || 0),
    unitPrice: Number(raw.unitPrice || 0),
    supplier: String(raw.supplier || ''),
    updatedAt: String(raw.updatedAt || ''),
    imageUrl: String(raw.imageUrl || ''),
  };
}

function formatTransactionRow(raw) {
  return {
    id: String(raw.id || ''),
    timestamp: String(raw.timestamp || ''),
    type: String(raw.type || 'IN'),
    sku: String(raw.sku || ''),
    itemName: String(raw.itemName || ''),
    qty: Number(raw.qty || 0),
    stockBefore: Number(raw.stockBefore || 0),
    stockAfter: Number(raw.stockAfter || 0),
    reference: String(raw.reference || ''),
    pic: String(raw.pic || ''),
    notes: String(raw.notes || ''),
    returnCondition: String(raw.returnCondition || ''),
  };
}

function formatSupplierRow(raw) {
  return {
    id: String(raw.id || ''),
    code: String(raw.code || ''),
    name: String(raw.name || ''),
    contact: String(raw.contact || ''),
    phone: String(raw.phone || ''),
    email: String(raw.email || ''),
    category: String(raw.category || ''),
    leadTimeDays: Number(raw.leadTimeDays || 1),
  };
}

function formatUserRow(raw) {
  var activeVal = String(raw.active === '' || raw.active === undefined ? 'TRUE' : raw.active).toUpperCase();
  return {
    id: String(raw.id || ''),
    username: String(raw.username || '').trim().toLowerCase(),
    passwordHash: String(raw.passwordHash || ''),
    salt: String(raw.salt || ''),
    fullName: String(raw.fullName || ''),
    role: String(raw.role || 'STAFF').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STAFF',
    active: activeVal !== 'FALSE' && activeVal !== '0',
    createdAt: String(raw.createdAt || ''),
    lastLoginAt: String(raw.lastLoginAt || ''),
  };
}

function toPublicUserRow(u) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

function checkGasAuth(ss, authToken) {
  var usersSheet = ensureSheet(ss, SHEET_USERS, USER_HEADERS);
  var users = readSheetObjects(usersSheet, USER_HEADERS).map(formatUserRow);
  if (users.length === 0) {
    return { ok: true, hasUsers: false, session: null, users: users };
  }
  var sess = verifyGasSessionToken(authToken);
  if (!sess) {
    return {
      ok: false,
      hasUsers: true,
      authRequired: true,
      error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk terlebih dahulu.',
      session: null,
      users: users,
    };
  }
  // Ensure user still exists and is active
  var matched = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].id === sess.uid) {
      matched = users[i];
      break;
    }
  }
  if (!matched || !matched.active) {
    return {
      ok: false,
      hasUsers: true,
      authRequired: true,
      error: 'Akun tidak ditemukan atau sudah dinonaktifkan.',
      session: null,
      users: users,
    };
  }
  return {
    ok: true,
    hasUsers: true,
    session: {
      uid: matched.id,
      username: matched.username,
      fullName: matched.fullName,
      role: matched.role,
    },
    users: users,
  };
}

function buildBootstrapPayload(ss) {
  const invSheet = ensureSheet(ss, SHEET_INVENTORY, INVENTORY_HEADERS);
  const txSheet = ensureSheet(ss, SHEET_TRANSACTIONS, TRANSACTION_HEADERS);
  const supSheet = ensureSheet(ss, SHEET_SUPPLIERS, SUPPLIER_HEADERS);
  ensureSheet(ss, SHEET_USERS, USER_HEADERS);

  const inventory = readSheetObjects(invSheet, INVENTORY_HEADERS).map(formatInventoryRow);
  const transactions = readSheetObjects(txSheet, TRANSACTION_HEADERS)
    .map(formatTransactionRow)
    .reverse();
  const suppliers = readSheetObjects(supSheet, SUPPLIER_HEADERS).map(formatSupplierRow);

  return {
    ok: true,
    spreadsheetName: ss.getName(),
    inventory: inventory,
    transactions: transactions,
    suppliers: suppliers,
    lastSync: new Date().toISOString(),
  };
}

function gasBootstrap(authToken) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const auth = checkGasAuth(ss, authToken);
  if (!auth.ok) {
    return {
      ok: false,
      authRequired: true,
      hasUsers: auth.hasUsers,
      error: auth.error,
    };
  }
  if (!auth.hasUsers) {
    return {
      ok: false,
      authRequired: true,
      hasUsers: false,
      spreadsheetName: ss.getName(),
      error: 'Belum ada akun terdaftar. Silakan masuk di halaman Login untuk memulai.',
    };
  }
  return buildBootstrapPayload(ss);
}

function gasAction(payload) {
  return executeGasAction(payload || {});
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Jika dibuka langsung di browser tanpa ?action=... dan file index.html ada di Apps Script, tampilkan UI Web App
    if (!params.action) {
      try {
        return HtmlService.createHtmlOutputFromFile('index')
          .setTitle('GudangLaju WMS — Manajemen Pergudangan')
          .addMetaTag('viewport', 'width=device-width, initial-scale=1')
          .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
      } catch (htmlErr) {
        // Fallback ke JSON bootstrap jika file index.html tidak dipasang di Apps Script
      }
    }

    if (!verifySecret(params.secret || '')) {
      return jsonResponse({ ok: false, error: 'Unauthorized: API secret tidak valid' });
    }

    if (params.action === 'ping') {
      ensureSheet(ss, SHEET_INVENTORY, INVENTORY_HEADERS);
      ensureSheet(ss, SHEET_TRANSACTIONS, TRANSACTION_HEADERS);
      ensureSheet(ss, SHEET_SUPPLIERS, SUPPLIER_HEADERS);
      ensureSheet(ss, SHEET_USERS, USER_HEADERS);
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        timestamp: new Date().toISOString(),
      });
    }

    if (params.action === 'authStatus') {
      var authCheck = checkGasAuth(ss, params.authToken || '');
      return jsonResponse({
        ok: true,
        hasUsers: authCheck.hasUsers,
        authenticated: Boolean(authCheck.hasUsers && authCheck.ok && authCheck.session),
        spreadsheetName: ss.getName(),
        user:
          authCheck.hasUsers && authCheck.ok && authCheck.session
            ? {
                id: authCheck.session.uid,
                username: authCheck.session.username,
                fullName: authCheck.session.fullName,
                role: authCheck.session.role,
              }
            : null,
      });
    }

    var bootstrapAuth = checkGasAuth(ss, params.authToken || '');
    if (!bootstrapAuth.ok || !bootstrapAuth.hasUsers) {
      return jsonResponse({
        ok: false,
        authRequired: true,
        hasUsers: bootstrapAuth.hasUsers,
        error:
          bootstrapAuth.error ||
          'Silakan login menggunakan username dan password di halaman Login.',
      });
    }

    return jsonResponse(buildBootstrapPayload(ss));
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function findRowIndexByIdOrSku(sheet, id, sku) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if ((id && String(rows[i][0]) === String(id)) || (sku && String(rows[i][1]) === String(sku))) {
      return i + 2;
    }
  }
  return -1;
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!verifySecret(body.secret || '')) {
      return jsonResponse({ ok: false, error: 'Unauthorized: API secret tidak valid' });
    }
    return jsonResponse(executeGasAction(body));
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function executeGasAction(body) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const invSheet = ensureSheet(ss, SHEET_INVENTORY, INVENTORY_HEADERS);
    const txSheet = ensureSheet(ss, SHEET_TRANSACTIONS, TRANSACTION_HEADERS);
    const supSheet = ensureSheet(ss, SHEET_SUPPLIERS, SUPPLIER_HEADERS);
    const usersSheet = ensureSheet(ss, SHEET_USERS, USER_HEADERS);

    const action = body.action;
    const now = new Date().toISOString();

    if (action === 'authStatus') {
      var statusCheck = checkGasAuth(ss, body.authToken || '');
      return {
        ok: true,
        hasUsers: statusCheck.hasUsers,
        authenticated: Boolean(statusCheck.hasUsers && statusCheck.ok && statusCheck.session),
        spreadsheetName: ss.getName(),
        user:
          statusCheck.hasUsers && statusCheck.ok && statusCheck.session
            ? {
                id: statusCheck.session.uid,
                username: statusCheck.session.username,
                fullName: statusCheck.session.fullName,
                role: statusCheck.session.role,
              }
            : null,
      };
    }

    if (action === 'setupFirstAdmin') {
      var existingUsers = readSheetObjects(usersSheet, USER_HEADERS).map(formatUserRow);
      if (existingUsers.length > 0) {
        return {
          ok: false,
          error: 'Akun admin awal sudah dibuat. Silakan login dengan username & password.',
        };
      }
      var initUsername = String(body.username || '').trim().toLowerCase();
      var initFullName = String(body.fullName || '').trim();
      var initPassword = String(body.password || '');
      if (!initUsername || initUsername.length < 3 || !/^[a-z0-9._-]+$/.test(initUsername)) {
        return {
          ok: false,
          error: 'Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
        };
      }
      if (!initFullName) {
        return { ok: false, error: 'Nama lengkap PIC wajib diisi.' };
      }
      if (initPassword.length < 6) {
        return { ok: false, error: 'Password minimal 6 karakter.' };
      }
      var initId = 'usr-' + Utilities.getUuid().slice(0, 8);
      var initSalt = Utilities.getUuid().replace(/-/g, '');
      var initHash = hashPasswordGas(initPassword, initSalt);
      usersSheet.appendRow([
        initId,
        initUsername,
        initHash,
        initSalt,
        initFullName,
        'ADMIN',
        'TRUE',
        now,
        now,
      ]);
      SpreadsheetApp.flush();
      var initUserObj = {
        id: initId,
        username: initUsername,
        fullName: initFullName,
        role: 'ADMIN',
      };
      var initToken = createGasSession(initUserObj);
      return { ok: true, token: initToken, user: initUserObj };
    }

    if (action === 'login') {
      var loginUsername = String(body.username || '').trim().toLowerCase();
      var loginPassword = String(body.password || '');
      if (!loginUsername || !loginPassword) {
        return { ok: false, error: 'Username dan password wajib diisi.' };
      }
      var allUsers = readSheetObjects(usersSheet, USER_HEADERS).map(formatUserRow);
      var matchedIdx = -1;
      for (var ui = 0; ui < allUsers.length; ui++) {
        if (allUsers[ui].username === loginUsername) {
          matchedIdx = ui;
          break;
        }
      }
      if (matchedIdx < 0) {
        return { ok: false, error: 'Username atau password salah.' };
      }
      var matchedUser = allUsers[matchedIdx];
      var isValidPassword = false;
      var needsHashMigration = false;
      if (matchedUser.salt) {
        var computedHash = hashPasswordGas(loginPassword, matchedUser.salt);
        isValidPassword = safeEqualsGas(computedHash, matchedUser.passwordHash);
      } else if (matchedUser.passwordHash && !/^[a-f0-9]{64}$/i.test(matchedUser.passwordHash)) {
        // Supports manually added initial passwords in Google Sheets (salt left blank), then immediately upgrades to salted hash
        isValidPassword = safeEqualsGas(loginPassword, matchedUser.passwordHash);
        needsHashMigration = isValidPassword;
      }
      if (!isValidPassword) {
        return { ok: false, error: 'Username atau password salah.' };
      }
      if (!matchedUser.active) {
        return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Admin.' };
      }
      var resolvedId = matchedUser.id || ('usr-' + Utilities.getUuid().slice(0, 8));
      var resolvedFullName = matchedUser.fullName || matchedUser.username;
      if (needsHashMigration || !matchedUser.id) {
        var migratedSalt = matchedUser.salt || Utilities.getUuid().replace(/-/g, '');
        var migratedHash = hashPasswordGas(loginPassword, migratedSalt);
        usersSheet.getRange(matchedIdx + 2, 1, 1, USER_HEADERS.length).setValues([
          [
            resolvedId,
            matchedUser.username,
            migratedHash,
            migratedSalt,
            resolvedFullName,
            matchedUser.role,
            matchedUser.active ? 'TRUE' : 'FALSE',
            matchedUser.createdAt || now,
            now,
          ],
        ]);
      } else {
        usersSheet.getRange(matchedIdx + 2, 9).setValue(now);
      }
      SpreadsheetApp.flush();
      var sessionUser = {
        id: resolvedId,
        username: matchedUser.username,
        fullName: resolvedFullName,
        role: matchedUser.role,
      };
      var sessionToken = createGasSession(sessionUser);
      return { ok: true, token: sessionToken, user: sessionUser };
    }

    if (action === 'logout') {
      revokeGasSessionToken(body.authToken || '');
      return { ok: true };
    }

    // All warehouse data & user management actions require valid session once users exist
    var authContext = checkGasAuth(ss, body.authToken || '');
    if (!authContext.ok || !authContext.hasUsers) {
      return {
        ok: false,
        authRequired: true,
        hasUsers: authContext.hasUsers,
        error:
          authContext.error ||
          'Silakan login terlebih dahulu untuk mengakses data gudang.',
      };
    }

    if (action === 'listUsers') {
      if (authContext.session.role !== 'ADMIN') {
        return { ok: false, error: 'Hanya Admin yang dapat melihat daftar akun.' };
      }
      return {
        ok: true,
        users: authContext.users.map(toPublicUserRow),
      };
    }

    if (action === 'upsertUser') {
      if (authContext.session.role !== 'ADMIN') {
        return { ok: false, error: 'Hanya Admin yang dapat menambah atau mengubah akun.' };
      }
      var uPayload = body.user || {};
      var uId = String(uPayload.id || '').trim();
      var uUsername = String(uPayload.username || '').trim().toLowerCase();
      var uFullName = String(uPayload.fullName || '').trim();
      var uPassword = typeof uPayload.password === 'string' ? uPayload.password : '';
      var uRole = String(uPayload.role || 'STAFF').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STAFF';
      var uActive = uPayload.active !== false && String(uPayload.active || 'TRUE').toUpperCase() !== 'FALSE';

      if (!uUsername || uUsername.length < 3 || !/^[a-z0-9._-]+$/.test(uUsername)) {
        return {
          ok: false,
          error: 'Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
        };
      }
      if (!uFullName) {
        return { ok: false, error: 'Nama lengkap wajib diisi.' };
      }

      var curUsers = authContext.users;
      if (uId) {
        var editIdx = -1;
        for (var ei = 0; ei < curUsers.length; ei++) {
          if (curUsers[ei].id === uId) editIdx = ei;
          else if (curUsers[ei].username === uUsername) {
            return { ok: false, error: 'Username sudah dipakai pengguna lain.' };
          }
        }
        if (editIdx < 0) {
          return { ok: false, error: 'Pengguna tidak ditemukan.' };
        }
        if (uId === authContext.session.uid && (!uActive || uRole !== 'ADMIN')) {
          return {
            ok: false,
            error: 'Anda tidak dapat menonaktifkan atau menurunkan role akun sendiri.',
          };
        }
        if (uPassword && uPassword.length < 6) {
          return { ok: false, error: 'Password baru minimal 6 karakter.' };
        }
        var oldU = curUsers[editIdx];
        var nextSalt = uPassword ? Utilities.getUuid().replace(/-/g, '') : oldU.salt;
        var nextHash = uPassword ? hashPasswordGas(uPassword, nextSalt) : oldU.passwordHash;
        usersSheet.getRange(editIdx + 2, 1, 1, USER_HEADERS.length).setValues([
          [
            oldU.id,
            uUsername,
            nextHash,
            nextSalt,
            uFullName,
            uRole,
            uActive ? 'TRUE' : 'FALSE',
            oldU.createdAt || now,
            oldU.lastLoginAt || '',
          ],
        ]);
        SpreadsheetApp.flush();
        return { ok: true, id: oldU.id };
      }

      if (uPassword.length < 6) {
        return { ok: false, error: 'Password akun baru minimal 6 karakter.' };
      }
      for (var ci = 0; ci < curUsers.length; ci++) {
        if (curUsers[ci].username === uUsername) {
          return { ok: false, error: 'Username "' + uUsername + '" sudah terdaftar.' };
        }
      }
      var createdId = 'usr-' + Utilities.getUuid().slice(0, 8);
      var createdSalt = Utilities.getUuid().replace(/-/g, '');
      var createdHash = hashPasswordGas(uPassword, createdSalt);
      usersSheet.appendRow([
        createdId,
        uUsername,
        createdHash,
        createdSalt,
        uFullName,
        uRole,
        uActive ? 'TRUE' : 'FALSE',
        now,
        '',
      ]);
      SpreadsheetApp.flush();
      return { ok: true, id: createdId };
    }

    if (action === 'deleteUser') {
      if (authContext.session.role !== 'ADMIN') {
        return { ok: false, error: 'Hanya Admin yang dapat menghapus akun.' };
      }
      var delId = String(body.id || '').trim();
      if (!delId) {
        return { ok: false, error: 'ID pengguna tidak valid.' };
      }
      if (delId === authContext.session.uid) {
        return { ok: false, error: 'Anda tidak dapat menghapus akun yang sedang login.' };
      }
      var delRowIdx = findRowIndexByIdOrSku(usersSheet, delId, null);
      if (delRowIdx < 0) {
        return { ok: false, error: 'Pengguna tidak ditemukan.' };
      }
      var activeAdminsLeft = 0;
      for (var ai = 0; ai < authContext.users.length; ai++) {
        var au = authContext.users[ai];
        if (au.id !== delId && au.role === 'ADMIN' && au.active) {
          activeAdminsLeft++;
        }
      }
      if (activeAdminsLeft === 0) {
        return { ok: false, error: 'Minimal harus ada satu akun Admin yang aktif.' };
      }
      usersSheet.deleteRow(delRowIdx);
      SpreadsheetApp.flush();
      return { ok: true };
    }

    if (action === 'upsertItem') {
      const item = body.item || {};
      const rowValues = [
        item.id || Utilities.getUuid(),
        String(item.sku || '').trim(),
        String(item.name || '').trim(),
        String(item.category || 'Umum'),
        String(item.location || ''),
        String(item.unit || 'pcs'),
        Number(item.stock || 0),
        Number(item.minStock || 0),
        Number(item.unitPrice || 0),
        String(item.supplier || ''),
        now,
        String(item.imageUrl || ''),
      ];
      const existingRow = findRowIndexByIdOrSku(invSheet, item.id, item.sku);
      if (existingRow > 0) {
        invSheet.getRange(existingRow, 1, 1, INVENTORY_HEADERS.length).setValues([rowValues]);
      } else {
        invSheet.appendRow(rowValues);
      }
      SpreadsheetApp.flush();
      return { ok: true, id: rowValues[0], updatedAt: now };
    }

    if (action === 'deleteItem') {
      const rowIdx = findRowIndexByIdOrSku(invSheet, body.id, body.sku);
      if (rowIdx > 0) {
        invSheet.deleteRow(rowIdx);
        SpreadsheetApp.flush();
      }
      return { ok: true };
    }

    if (action === 'bulkUpsertItems') {
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return { ok: false, error: 'Daftar SKU impor tidak boleh kosong.' };
      }
      var inserted = 0;
      var updated = 0;
      for (var i = 0; i < items.length; i++) {
        var it = items[i] || {};
        var cleanSku = String(it.sku || '').trim().toUpperCase();
        var cleanName = String(it.name || '').trim();
        if (!cleanSku || !cleanName) continue;

        var existingRow = findRowIndexByIdOrSku(invSheet, it.id, cleanSku);
        var existingId = existingRow > 0 ? String(invSheet.getRange(existingRow, 1).getValue() || '') : '';
        var existingImg = existingRow > 0 ? String(invSheet.getRange(existingRow, 12).getValue() || '') : '';
        var rowValues = [
          existingId || it.id || Utilities.getUuid(),
          cleanSku,
          cleanName,
          String(it.category || 'Umum').trim() || 'Umum',
          String(it.location || '').trim(),
          String(it.unit || 'pcs').trim() || 'pcs',
          Number(it.stock || 0),
          Number(it.minStock || 0),
          Number(it.unitPrice || 0),
          String(it.supplier || '').trim(),
          now,
          String(it.imageUrl || existingImg || ''),
        ];
        if (existingRow > 0) {
          invSheet.getRange(existingRow, 1, 1, INVENTORY_HEADERS.length).setValues([rowValues]);
          updated++;
        } else {
          invSheet.appendRow(rowValues);
          inserted++;
        }
      }
      SpreadsheetApp.flush();
      return { ok: true, inserted: inserted, updated: updated, updatedAt: now };
    }

    if (action === 'recordMovement') {
      const mv = body.movement || {};
      const rowIdx = findRowIndexByIdOrSku(invSheet, mv.itemId, mv.sku);
      if (rowIdx < 0) {
        return { ok: false, error: 'SKU tidak ditemukan di Google Sheets' };
      }

      const rowData = invSheet.getRange(rowIdx, 1, 1, INVENTORY_HEADERS.length).getValues()[0];
      const currentStock = Number(rowData[6] || 0);
      const qty = Number(mv.qty || 0);
      const returnCondition =
        mv.type === 'RETURN'
          ? mv.returnCondition === 'DAMAGED'
            ? 'DAMAGED'
            : 'GOOD'
          : '';
      let nextStock = currentStock;

      if (mv.type === 'IN') {
        nextStock = currentStock + qty;
      } else if (mv.type === 'OUT') {
        if (currentStock < qty) {
          return {
            ok: false,
            error: 'Stok tidak mencukupi (tersedia: ' + currentStock + ', diminta: ' + qty + ')',
          };
        }
        nextStock = currentStock - qty;
      } else if (mv.type === 'RETURN') {
        nextStock = returnCondition === 'DAMAGED' ? currentStock : currentStock + qty;
      } else if (mv.type === 'ADJUST') {
        nextStock = qty;
      }

      invSheet.getRange(rowIdx, 7).setValue(nextStock);
      invSheet.getRange(rowIdx, 11).setValue(now);

      const txRow = [
        mv.id || Utilities.getUuid(),
        mv.timestamp || now,
        mv.type,
        String(rowData[1]),
        String(rowData[2]),
        qty,
        currentStock,
        nextStock,
        String(mv.reference || ''),
        String(mv.pic || ''),
        String(mv.notes || ''),
        returnCondition,
      ];
      txSheet.appendRow(txRow);
      SpreadsheetApp.flush();

      return {
        ok: true,
        stockBefore: currentStock,
        stockAfter: nextStock,
        updatedAt: now,
      };
    }

    if (action === 'updateMovement') {
      const mv = body.movement || {};
      const txRowIdx = findRowIndexByIdOrSku(txSheet, mv.id, null);
      if (txRowIdx < 0) {
        return { ok: false, error: 'Transaksi mutasi tidak ditemukan di Google Sheets' };
      }

      const oldTxRow = txSheet.getRange(txRowIdx, 1, 1, TRANSACTION_HEADERS.length).getValues()[0];
      const oldType = String(oldTxRow[2] || 'IN');
      const oldSku = String(oldTxRow[3] || '');
      const oldQty = Number(oldTxRow[5] || 0);
      const oldBefore = Number(oldTxRow[6] || 0);
      const oldAfter = Number(oldTxRow[7] || 0);
      const oldCondition = String(oldTxRow[11] || '');

      let oldDelta = 0;
      if (oldType === 'IN') oldDelta = oldQty;
      else if (oldType === 'OUT') oldDelta = -oldQty;
      else if (oldType === 'RETURN') oldDelta = oldCondition === 'DAMAGED' ? 0 : oldQty;
      else if (oldType === 'ADJUST') oldDelta = oldAfter - oldBefore;

      const newInvRowIdx = findRowIndexByIdOrSku(invSheet, mv.itemId, mv.sku);
      if (newInvRowIdx < 0) {
        return { ok: false, error: 'SKU tujuan tidak ditemukan di Google Sheets' };
      }

      const newInvData = invSheet.getRange(newInvRowIdx, 1, 1, INVENTORY_HEADERS.length).getValues()[0];
      const newSku = String(newInvData[1] || '');
      const newItemName = String(newInvData[2] || '');
      const newInvCurrentStock = Number(newInvData[6] || 0);
      const newQty = Number(mv.qty || 0);
      const newType = String(mv.type || 'IN');
      const newCondition =
        newType === 'RETURN'
          ? mv.returnCondition === 'DAMAGED'
            ? 'DAMAGED'
            : 'GOOD'
          : '';

      let txBefore = 0;
      let txAfter = 0;

      if (newSku === oldSku) {
        let newDelta = 0;
        if (newType === 'IN') newDelta = newQty;
        else if (newType === 'OUT') newDelta = -newQty;
        else if (newType === 'RETURN') newDelta = newCondition === 'DAMAGED' ? 0 : newQty;
        else if (newType === 'ADJUST') newDelta = newQty - oldBefore;

        const nextStock = newInvCurrentStock - oldDelta + newDelta;
        if (nextStock < 0) {
          return {
            ok: false,
            error: 'Stok tidak mencukupi setelah perubahan mutasi (hasil stok: ' + nextStock + ')',
          };
        }

        txBefore = oldBefore;
        if (newType === 'IN') txAfter = oldBefore + newQty;
        else if (newType === 'OUT') txAfter = oldBefore - newQty;
        else if (newType === 'RETURN') txAfter = newCondition === 'DAMAGED' ? oldBefore : oldBefore + newQty;
        else txAfter = newQty;

        invSheet.getRange(newInvRowIdx, 7).setValue(nextStock);
        invSheet.getRange(newInvRowIdx, 11).setValue(now);
      } else {
        const oldInvRowIdx = findRowIndexByIdOrSku(invSheet, null, oldSku);
        if (oldInvRowIdx > 0) {
          const oldInvStock = Number(invSheet.getRange(oldInvRowIdx, 7).getValue() || 0);
          const revertedOldStock = oldInvStock - oldDelta;
          if (revertedOldStock < 0) {
            return {
              ok: false,
              error: 'Stok SKU sebelumnya (' + oldSku + ') tidak bisa dikembalikan karena sudah terpakai.',
            };
          }
          invSheet.getRange(oldInvRowIdx, 7).setValue(revertedOldStock);
          invSheet.getRange(oldInvRowIdx, 11).setValue(now);
        }

        let newInvNextStock = newInvCurrentStock;
        if (newType === 'IN') {
          newInvNextStock = newInvCurrentStock + newQty;
        } else if (newType === 'OUT') {
          if (newInvCurrentStock < newQty) {
            return {
              ok: false,
              error: 'Stok tidak mencukupi (tersedia: ' + newInvCurrentStock + ', diminta: ' + newQty + ')',
            };
          }
          newInvNextStock = newInvCurrentStock - newQty;
        } else if (newType === 'RETURN') {
          newInvNextStock =
            newCondition === 'DAMAGED' ? newInvCurrentStock : newInvCurrentStock + newQty;
        } else if (newType === 'ADJUST') {
          newInvNextStock = newQty;
        }

        txBefore = newInvCurrentStock;
        txAfter = newInvNextStock;

        invSheet.getRange(newInvRowIdx, 7).setValue(newInvNextStock);
        invSheet.getRange(newInvRowIdx, 11).setValue(now);
      }

      const updatedTxRow = [
        String(oldTxRow[0]),
        mv.timestamp || String(oldTxRow[1]),
        newType,
        newSku,
        newItemName,
        newQty,
        txBefore,
        txAfter,
        String(mv.reference || ''),
        String(mv.pic || ''),
        String(mv.notes || ''),
        newCondition,
      ];
      txSheet.getRange(txRowIdx, 1, 1, TRANSACTION_HEADERS.length).setValues([updatedTxRow]);
      SpreadsheetApp.flush();

      return {
        ok: true,
        stockBefore: txBefore,
        stockAfter: txAfter,
        updatedAt: now,
      };
    }

    if (action === 'recordBatchMovements') {
      const batch = body.batch || {};
      const items = Array.isArray(batch.items) ? batch.items : [];
      if (items.length === 0) {
        return { ok: false, error: 'Daftar barang mutasi tidak boleh kosong.' };
      }

      const mvType = String(batch.type || 'IN');
      const batchCondition =
        mvType === 'RETURN'
          ? batch.returnCondition === 'DAMAGED'
            ? 'DAMAGED'
            : 'GOOD'
          : '';
      const reference = String(batch.reference || '');
      const pic = String(batch.pic || 'Admin Gudang');
      const notes = String(batch.notes || '');
      const batchTimestamp = batch.timestamp || now;

      const invLastRow = invSheet.getLastRow();
      const invRows =
        invLastRow > 1
          ? invSheet.getRange(2, 1, invLastRow - 1, INVENTORY_HEADERS.length).getValues()
          : [];

      const workingByIdx = {};
      const newTxRows = [];

      for (var k = 0; k < items.length; k++) {
        const line = items[k];
        const qty = Number(line.qty || 0);
        if (mvType === 'ADJUST' ? qty < 0 : qty <= 0) {
          return {
            ok: false,
            error: 'Jumlah mutasi tidak valid pada baris ke-' + (k + 1),
          };
        }

        var matchedIdx = -1;
        for (var r = 0; r < invRows.length; r++) {
          if (
            (line.itemId && String(invRows[r][0]) === String(line.itemId)) ||
            (line.sku && String(invRows[r][1]) === String(line.sku))
          ) {
            matchedIdx = r;
            break;
          }
        }
        if (matchedIdx < 0) {
          return {
            ok: false,
            error: 'SKU tidak ditemukan di Google Sheets: ' + (line.sku || line.itemId),
          };
        }

        if (!workingByIdx[matchedIdx]) {
          workingByIdx[matchedIdx] = {
            rowNum: matchedIdx + 2,
            sku: String(invRows[matchedIdx][1] || ''),
            name: String(invRows[matchedIdx][2] || ''),
            stock: Number(invRows[matchedIdx][6] || 0),
          };
        }

        const entry = workingByIdx[matchedIdx];
        const beforeStock = entry.stock;
        var afterStock = beforeStock;

        if (mvType === 'IN') {
          afterStock = beforeStock + qty;
        } else if (mvType === 'OUT') {
          if (beforeStock < qty) {
            return {
              ok: false,
              error:
                'Stok ' +
                entry.sku +
                ' tidak mencukupi (tersedia: ' +
                beforeStock +
                ', diminta: ' +
                qty +
                ')',
            };
          }
          afterStock = beforeStock - qty;
        } else if (mvType === 'RETURN') {
          afterStock = batchCondition === 'DAMAGED' ? beforeStock : beforeStock + qty;
        } else if (mvType === 'ADJUST') {
          afterStock = qty;
        }

        entry.stock = afterStock;

        newTxRows.push([
          line.id || Utilities.getUuid(),
          batchTimestamp,
          mvType,
          entry.sku,
          entry.name,
          qty,
          beforeStock,
          afterStock,
          reference,
          pic,
          notes,
          batchCondition,
        ]);
      }

      const keys = Object.keys(workingByIdx);
      for (var w = 0; w < keys.length; w++) {
        const updated = workingByIdx[keys[w]];
        invSheet.getRange(updated.rowNum, 7).setValue(updated.stock);
        invSheet.getRange(updated.rowNum, 11).setValue(now);
      }

      if (newTxRows.length > 0) {
        const startRow = Math.max(2, txSheet.getLastRow() + 1);
        txSheet.getRange(startRow, 1, newTxRows.length, TRANSACTION_HEADERS.length).setValues(newTxRows);
      }
      SpreadsheetApp.flush();

      return {
        ok: true,
        count: newTxRows.length,
        updatedAt: now,
      };
    }

    if (action === 'deleteMovement') {
      const txRowIdx = findRowIndexByIdOrSku(txSheet, body.id, null);
      if (txRowIdx < 0) {
        return { ok: false, error: 'Transaksi mutasi tidak ditemukan di Google Sheets.' };
      }

      const oldTxRow = txSheet.getRange(txRowIdx, 1, 1, TRANSACTION_HEADERS.length).getValues()[0];
      const oldType = String(oldTxRow[2] || 'IN');
      const oldSku = String(oldTxRow[3] || '');
      const oldQty = Number(oldTxRow[5] || 0);
      const oldBefore = Number(oldTxRow[6] || 0);
      const oldAfter = Number(oldTxRow[7] || 0);
      const oldCondition = String(oldTxRow[11] || '');

      var oldDelta = 0;
      if (oldType === 'IN') oldDelta = oldQty;
      else if (oldType === 'OUT') oldDelta = -oldQty;
      else if (oldType === 'RETURN') oldDelta = oldCondition === 'DAMAGED' ? 0 : oldQty;
      else if (oldType === 'ADJUST') oldDelta = oldAfter - oldBefore;

      const invRowIdx = findRowIndexByIdOrSku(invSheet, null, oldSku);
      if (invRowIdx > 0) {
        const currentStock = Number(invSheet.getRange(invRowIdx, 7).getValue() || 0);
        const revertedStock = currentStock - oldDelta;
        if (revertedStock < 0) {
          return {
            ok: false,
            error:
              'Transaksi tidak dapat dihapus karena stok ' +
              oldSku +
              ' yang masuk sudah terpakai sebagian.',
          };
        }
        invSheet.getRange(invRowIdx, 7).setValue(revertedStock);
        invSheet.getRange(invRowIdx, 11).setValue(now);
      }

      txSheet.deleteRow(txRowIdx);
      SpreadsheetApp.flush();
      return { ok: true, updatedAt: now };
    }

    if (action === 'upsertSupplier') {
      const sup = body.supplier || {};
      const rowValues = [
        sup.id || Utilities.getUuid(),
        String(sup.code || ''),
        String(sup.name || ''),
        String(sup.contact || ''),
        String(sup.phone || ''),
        String(sup.email || ''),
        String(sup.category || ''),
        Number(sup.leadTimeDays || 1),
      ];
      const existingRow = findRowIndexByIdOrSku(supSheet, sup.id, null);
      if (existingRow > 0) {
        supSheet.getRange(existingRow, 1, 1, SUPPLIER_HEADERS.length).setValues([rowValues]);
      } else {
        supSheet.appendRow(rowValues);
      }
      SpreadsheetApp.flush();
      return { ok: true, id: rowValues[0] };
    }

    if (action === 'deleteSupplier') {
      const rowIdx = findRowIndexByIdOrSku(supSheet, body.id, null);
      if (rowIdx > 0) {
        supSheet.deleteRow(rowIdx);
        SpreadsheetApp.flush();
      }
      return { ok: true };
    }

    if (action === 'bulkImport') {
      const items = Array.isArray(body.inventory) ? body.inventory : [];
      const suppliers = Array.isArray(body.suppliers) ? body.suppliers : [];
      const transactions = Array.isArray(body.transactions) ? body.transactions : [];

      if (items.length > 0 && invSheet.getLastRow() <= 1) {
        const invRows = items.map(function (item) {
          return [
            item.id || Utilities.getUuid(),
            item.sku,
            item.name,
            item.category,
            item.location,
            item.unit,
            Number(item.stock || 0),
            Number(item.minStock || 0),
            Number(item.unitPrice || 0),
            item.supplier || '',
            item.updatedAt || now,
            item.imageUrl || '',
          ];
        });
        invSheet.getRange(2, 1, invRows.length, INVENTORY_HEADERS.length).setValues(invRows);
      }

      if (suppliers.length > 0 && supSheet.getLastRow() <= 1) {
        const supRows = suppliers.map(function (s) {
          return [
            s.id || Utilities.getUuid(),
            s.code,
            s.name,
            s.contact,
            s.phone,
            s.email,
            s.category,
            Number(s.leadTimeDays || 1),
          ];
        });
        supSheet.getRange(2, 1, supRows.length, SUPPLIER_HEADERS.length).setValues(supRows);
      }

      if (transactions.length > 0 && txSheet.getLastRow() <= 1) {
        const txRows = transactions
          .slice()
          .reverse()
          .map(function (t) {
            return [
              t.id || Utilities.getUuid(),
              t.timestamp || now,
              t.type,
              t.sku,
              t.itemName,
              Number(t.qty || 0),
              Number(t.stockBefore || 0),
              Number(t.stockAfter || 0),
              t.reference || '',
              t.pic || '',
              t.notes || '',
              t.returnCondition || '',
            ];
          });
        txSheet.getRange(2, 1, txRows.length, TRANSACTION_HEADERS.length).setValues(txRows);
      }

      SpreadsheetApp.flush();
      return { ok: true, importedItems: items.length };
    }

    return { ok: false, error: 'Action tidak dikenali: ' + action };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}
