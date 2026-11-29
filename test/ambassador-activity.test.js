const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const test = require('node:test');

const root = path.join(__dirname, '..');
const previewPassword = 'preview-pass';
const previewHash = crypto.createHash('sha256').update(previewPassword, 'utf8').digest('hex');

function load() {
  const context = {
    Intl, Date, JSON, Math, Number, String, Object, Array, Error, isFinite, parseInt,
    ABA_SHA256: function (text) {
      return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
    }
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/PortalDashboard.gs'), 'utf8'), context, { filename: 'PortalDashboard.gs' });
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/AmbassadorActivity.gs'), 'utf8'), context, { filename: 'AmbassadorActivity.gs' });
  return context;
}

const aba = load();

function lock() {
  var held = false;
  var waiters = [];
  return {
    waitLock: function () {
      return new Promise(function (resolve) {
        if (!held) { held = true; resolve(); return; }
        waiters.push(resolve);
      });
    },
    releaseLock: function () {
      var next = waiters.shift();
      if (next) next();
      else held = false;
    }
  };
}

function store() {
  return {
    owners: [{ company: 'Harbor & Co.', ambassador: 'Blake Placeholder', claimedAt: '2026-10-02' }],
    deliveries: [{ company: 'Northwind Cafe', status: 'Not started', ambassador: '', completedOn: '', completedBy: '' }],
    audit: []
  };
}

function body(action, extra) {
  return Object.assign({ action: action, password: previewPassword }, extra || {});
}

test('a second claim is rejected, including a concurrent attempt', async () => {
  const data = store();
  const shared = lock();
  const deps = { passwordHash: previewHash, store: data, lock: shared };
  const first = aba.ambassadorActivityAction_(body('claimCompany', { company: 'Northwind Cafe', ambassador: 'Avery Sample' }), deps);
  const second = aba.ambassadorActivityAction_(body('claimCompany', { company: 'Northwind Cafe', ambassador: 'Blake Placeholder' }), deps);
  const results = await Promise.all([first, second]);
  assert.equal(results.filter(function (row) { return row.ok; }).length, 1);
  assert.equal(results.filter(function (row) { return !row.ok; }).length, 1);
  assert.equal(data.owners.filter(function (row) { return row.company === 'Northwind Cafe'; }).length, 1);
  assert.equal(data.audit.filter(function (row) { return row.action === 'claimCompany'; }).length, 1);
  assert.equal(JSON.stringify(data).includes('@'), false);
});

test('folder completion does not change the owner', () => {
  const data = store();
  const deps = { passwordHash: previewHash, store: data };
  const before = data.owners.map(function (row) { return row.company + ':' + row.ambassador; }).join('|');
  const done = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Donny Nguyen', completedOn: '2026-11-20' }), deps);
  assert.equal(done.ok, true);
  assert.equal(data.owners.map(function (row) { return row.company + ':' + row.ambassador; }).join('|'), before);
  assert.equal(data.deliveries[0].status, 'Delivered');
  assert.equal(data.deliveries[0].completedBy, 'Donny Nguyen');
  assert.equal(data.deliveries[0].assignedTo, 'Donny Nguyen');
  assert.equal(data.deliveries[0].ambassador || '', '');
  const blocked = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Elm Goods', actor: 'Blake Placeholder' }), deps);
  assert.equal(blocked.ok, false);
  const reassigned = aba.ambassadorActivityAction_(body('reassignCompany', { company: 'Harbor & Co.', ambassador: 'Avery Sample', actor: 'Blake Placeholder' }), deps);
  assert.equal(reassigned.ok, false);
  assert.equal(data.owners[0].ambassador, 'Blake Placeholder');
  const allowed = aba.ambassadorActivityAction_(body('reassignCompany', { company: 'Harbor & Co.', ambassador: 'Avery Sample', actor: 'Donny Nguyen' }), deps);
  assert.equal(allowed.ok, true);
  assert.equal(data.owners[0].ambassador, 'Avery Sample');
});

test('the folder ambassador follows the owner after a claim and a reassign', () => {
  const data = store();
  data.deliveries.push({ company: 'Harbor & Co.', status: 'Assigned', assignedTo: 'Casey Demo', completedOn: '', completedBy: '' });
  const deps = { passwordHash: previewHash, store: data };
  assert.equal(aba.ambassadorActivityAction_(body('claimCompany', { company: 'Northwind Cafe', ambassador: 'Avery Sample' }), deps).ok, true);
  let read = aba.ambassadorActivityAction_(body('ambassadorActivity'), deps);
  const north = read.deliveries.filter(function (row) { return row.company === 'Northwind Cafe'; })[0];
  let harbor = read.deliveries.filter(function (row) { return row.company === 'Harbor & Co.'; })[0];
  assert.equal(north.ambassador, 'Avery Sample');
  assert.equal(north.assignedTo, '');
  assert.equal(harbor.ambassador, 'Blake Placeholder');
  assert.equal(harbor.assignedTo, 'Casey Demo');
  assert.equal(aba.ambassadorActivityAction_(body('reassignCompany', { company: 'Harbor & Co.', ambassador: 'Drew Fictitious', actor: 'Donny Nguyen' }), deps).ok, true);
  read = aba.ambassadorActivityAction_(body('ambassadorActivity'), deps);
  harbor = read.deliveries.filter(function (row) { return row.company === 'Harbor & Co.'; })[0];
  assert.equal(harbor.ambassador, 'Drew Fictitious');
  assert.equal(harbor.assignedTo, 'Casey Demo');
  assert.equal(harbor.completedBy, '');
});

test('a live sheet with no role list rejects lead and folder writes', () => {
  const data = store();
  const deps = { passwordHash: previewHash, store: data, spreadsheet: { getSheetByName: function () { return null; } } };
  const lead = aba.ambassadorActivityAction_(body('reassignCompany', { company: 'Harbor & Co.', ambassador: 'Casey Demo', actor: 'Avery Sample' }), deps);
  const folder = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Casey Demo' }), deps);
  assert.equal(lead.ok, false);
  assert.equal(folder.ok, false);
  assert.equal(data.owners[0].ambassador, 'Blake Placeholder');
  assert.equal(data.deliveries[0].status, 'Not started');
  const byLead = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Donny Nguyen', completedOn: '2026-11-20' }), deps);
  assert.equal(byLead.ok, true);
  assert.equal(data.owners[0].ambassador, 'Blake Placeholder');
  const read = aba.ambassadorActivityAction_(body('ambassadorActivity'), { passwordHash: previewHash, store: data });
  assert.equal(read.ok, true);
  assert.equal(read.roles.committeeLeads.length, 1);
  assert.equal(read.roles.committeeLeads[0], 'Donny Nguyen');
  assert.equal(read.roles.folderTeam.length, 0);
  assert.equal(JSON.stringify(read).includes('email'), false);
});

test('the shared password plus a supplied lead name is trusted', () => {
  const data = store();
  const deps = { passwordHash: previewHash, store: data };
  const spoofed = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Donny Nguyen', completedOn: '2026-11-20' }), deps);
  assert.equal(spoofed.ok, true);
  assert.equal(data.deliveries[0].completedBy, 'Donny Nguyen');
  const replaced = aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Elm Goods', actor: 'Casey Demo', completedOn: '2026-11-21' }), Object.assign({}, deps, {
    resolveActor: function () { return 'Donny Nguyen'; }
  }));
  assert.equal(replaced.ok, true);
  assert.equal(data.deliveries.filter(function (row) { return row.company === 'Elm Goods'; })[0].completedBy, 'Donny Nguyen');
});

test('a settings tab replaces the configured lead list', () => {
  const data = store();
  const deps = {
    passwordHash: previewHash,
    store: data,
    spreadsheet: {
      getSheetByName: function (title) {
        if (title !== 'Ambassador Settings') return null;
        return { getDataRange: function () { return { getValues: function () { return [['role', 'name'], ['committee lead', 'Avery Sample'], ['folder team', 'Casey Demo']]; } }; } };
      }
    }
  };
  assert.equal(aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Donny Nguyen' }), deps).ok, false);
  assert.equal(aba.ambassadorActivityAction_(body('recordFolderDelivery', { company: 'Northwind Cafe', actor: 'Casey Demo', completedOn: '2026-11-20' }), deps).ok, true);
  assert.equal(data.deliveries[0].completedBy, 'Casey Demo');
});

test('ambassadorActivity returns signups without email or phone', () => {
  const data = store();
  const read = aba.ambassadorActivityAction_(body('ambassadorActivity'), {
    passwordHash: previewHash,
    store: data,
    signups: [{
      name: 'Avery Sample',
      email: 'hidden@example.com',
      phone: '555-0100',
      token: 'secret',
      event: 'Lunch & Learn',
      date: '2026-11-19',
      task: 'Set-Up',
      startTime: '11:00 AM',
      endTime: '11:25 AM',
      status: 'active'
    }]
  });
  assert.equal(read.ok, true);
  const packed = JSON.stringify(read);
  assert.equal(packed.toLowerCase().includes('email'), false);
  assert.equal(packed.includes('hidden@example.com'), false);
  assert.equal(packed.includes('555-0100'), false);
  assert.equal(packed.includes('secret'), false);
  assert.equal(read.signups.length, 1);
  assert.equal(read.signups[0].name, 'Avery Sample');
  assert.equal(read.signups[0].role, 'Set-Up');
  assert.equal(read.signups[0].email, undefined);
});

test('asOf calls a today function instead of stringifying it', () => {
  const data = store();
  const read = aba.ambassadorActivityAction_(body('ambassadorActivity'), {
    passwordHash: previewHash,
    store: data,
    today: function () { return '2026-11-28'; }
  });
  assert.equal(read.asOf, '2026-11-28');
});

test('a wrong password is rejected', () => {
  const data = store();
  const denied = aba.ambassadorActivityAction_({ action: 'claimCompany', password: 'nope', company: 'Elm Goods', ambassador: 'Avery Sample' }, { passwordHash: previewHash, store: data });
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 401);
  assert.equal(data.owners.length, 1);
});
