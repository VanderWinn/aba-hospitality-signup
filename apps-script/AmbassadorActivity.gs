/**
 * Ambassador company ownership and folder deliveries.
 * The shared portal password is the only login. It does not identify a person.
 * resolveActor_ is the only place that turns a request into a name. A later
 * per-person login replaces that function and leaves claim, reassign, and
 * delivery logic alone.
 *
 * Role names are read from the Ambassador Settings tab when it has rows,
 * otherwise from the AMBASSADOR_ROLE_LISTS script property (JSON), otherwise
 * from the constant below. The folder team list is empty until names are added,
 * so only a committee lead can record a completion. Names only. No emails.
 *
 * Not deployed with this change.
 */

var AMBASSADOR_ROLES_PROPERTY = 'AMBASSADOR_ROLE_LISTS';

var AMBASSADOR_ROLE_LISTS = {
  committeeLeads: ['Donny Nguyen'],
  folderTeam: []
};

function ambassadorPasswordOk_(body, deps) {
  var expected = deps && deps.passwordHash;
  if (expected == null && typeof portalPasswordStatus_ === 'function') {
    return portalPasswordStatus_(body && body.password, (function () {
      try { return PropertiesService.getScriptProperties().getProperty(PORTAL_PASSWORD_KEY); }
      catch (err) { return ''; }
    })()) === 'ok';
  }
  if (typeof portalPasswordStatus_ === 'function') return portalPasswordStatus_(body && body.password, expected) === 'ok';
  return String(body && body.password || '') !== '' && body.password === expected;
}

function ambassadorRoleLists_(parsed) {
  return {
    committeeLeads: [].concat(parsed && parsed.committeeLeads || []),
    folderTeam: [].concat(parsed && parsed.folderTeam || [])
  };
}

function ambassadorConfiguredRoles_(deps) {
  var raw = deps && deps.roleProperty;
  if (raw == null) {
    try {
      if (typeof PropertiesService !== 'undefined') {
        raw = PropertiesService.getScriptProperties().getProperty(AMBASSADOR_ROLES_PROPERTY);
      }
    } catch (err) {
      raw = '';
    }
  }
  if (raw) {
    try {
      var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && (parsed.committeeLeads || parsed.folderTeam)) return ambassadorRoleLists_(parsed);
    } catch (err2) {
      raw = '';
    }
  }
  return ambassadorRoleLists_(AMBASSADOR_ROLE_LISTS);
}

function ambassadorRoles_(deps) {
  if (deps && deps.roles) return deps.roles;
  var sheet = ambassadorSheet_(deps, 'Ambassador Settings', ['role', 'name'], true);
  if (sheet) {
    var roles = { committeeLeads: [], folderTeam: [] };
    ambassadorRows_(sheet).forEach(function (row) {
      var role = String(row.role || '').toLowerCase();
      var name = String(row.name || '').trim();
      if (!name) return;
      if (role === 'committee lead' || role === 'committeelead') roles.committeeLeads.push(name);
      if (role === 'folder team' || role === 'folderteam') roles.folderTeam.push(name);
    });
    if (roles.committeeLeads.length || roles.folderTeam.length) return roles;
  }
  return ambassadorConfiguredRoles_(deps);
}

function resolveActor_(body, deps) {
  if (deps && typeof deps.resolveActor === 'function') return String(deps.resolveActor(body) || '').trim();
  return String((body && (body.actor || body.ambassador)) || '').trim();
}

function ambassadorMayRecord_(actor, roles) {
  var team = (roles && roles.folderTeam) || [];
  if (team.length) return team.indexOf(actor) !== -1;
  return ((roles && roles.committeeLeads) || []).indexOf(actor) !== -1;
}

function ambassadorStore_(deps) {
  if (deps && deps.store) return deps.store;
  return null;
}

function ambassadorSheet_(deps, title, headers, readOnly) {
  var book = deps && deps.spreadsheet;
  if (!book && typeof dashboardSpreadsheet_ === 'function') book = dashboardSpreadsheet_(deps);
  if (!book) return null;
  var sheet = book.getSheetByName(title);
  if (sheet || readOnly) return sheet;
  sheet = book.insertSheet(title);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  return sheet;
}

function ambassadorRows_(sheet) {
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];
  var headers = values[0].map(function (cell) { return String(cell || '').trim().toLowerCase().replace(/\s+/g, '_'); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = { _row: r + 1 };
    var empty = true;
    headers.forEach(function (header, index) {
      if (!header) return;
      row[header] = values[r][index];
      if (row[header] !== '' && row[header] != null) empty = false;
    });
    if (!empty) rows.push(row);
  }
  return rows;
}

function ambassadorAudit_(deps, actor, action, company, detail) {
  var store = ambassadorStore_(deps);
  var entry = { at: new Date().toISOString(), actor: actor || '', action: action, company: company || '', detail: detail || '' };
  if (store) {
    store.audit.push(entry);
    return;
  }
  var sheet = ambassadorSheet_(deps, 'Ambassador Audit', ['at', 'actor', 'action', 'company', 'detail'], false);
  if (sheet) sheet.appendRow([entry.at, entry.actor, entry.action, entry.company, entry.detail]);
}

function ambassadorOwners_(deps) {
  var store = ambassadorStore_(deps);
  if (store) return store.owners;
  return ambassadorRows_(ambassadorSheet_(deps, 'Company Owners', ['company', 'ambassador', 'claimed_at'], true)).map(function (row) {
    return { company: String(row.company || ''), ambassador: String(row.ambassador || ''), claimedAt: String(row.claimed_at || ''), _row: row._row };
  });
}

function ambassadorSaveOwner_(deps, owner) {
  var store = ambassadorStore_(deps);
  if (store) {
    var found = false;
    store.owners.forEach(function (row) {
      if (row.company === owner.company) { row.ambassador = owner.ambassador; found = true; }
    });
    if (!found) store.owners.push({ company: owner.company, ambassador: owner.ambassador, claimedAt: owner.claimedAt });
    return;
  }
  var sheet = ambassadorSheet_(deps, 'Company Owners', ['company', 'ambassador', 'claimed_at'], false);
  if (owner._row) sheet.getRange(owner._row, 2).setValue(owner.ambassador);
  else sheet.appendRow([owner.company, owner.ambassador, owner.claimedAt]);
}

function ambassadorClaimUnlocked_(body, deps) {
  var company = String(body.company || '').trim();
  var ambassador = resolveActor_(body, deps);
  if (!company || !ambassador) return { ok: false, error: 'Choose a company and an ambassador.' };
  var owners = ambassadorOwners_(deps);
  for (var i = 0; i < owners.length; i++) {
    if (owners[i].company === company && owners[i].ambassador) {
      return { ok: false, error: 'That company already has an owner.' };
    }
  }
  ambassadorSaveOwner_(deps, { company: company, ambassador: ambassador, claimedAt: new Date().toISOString() });
  ambassadorAudit_(deps, ambassador, 'claimCompany', company, ambassador);
  return { ok: true };
}

function ambassadorOwnerOf_(owners, company) {
  var name = '';
  (owners || []).forEach(function (row) {
    if (row.company === company) name = row.ambassador || '';
  });
  return name;
}

function ambassadorDeliveryRows_(deps) {
  var store = ambassadorStore_(deps);
  if (store) return store.deliveries || [];
  return ambassadorRows_(ambassadorSheet_(deps, 'Folder Deliveries', [], true)).map(function (row) {
    return {
      company: String(row.company || ''),
      status: String(row.status || ''),
      assignedTo: String(row.assigned_to || ''),
      completedOn: String(row.completed_on || ''),
      completedBy: String(row.completed_by || '')
    };
  });
}

function ambassadorDeliveryViews_(deps) {
  var owners = ambassadorOwners_(deps);
  return ambassadorDeliveryRows_(deps).map(function (row) {
    return {
      company: String(row.company || ''),
      status: String(row.status || ''),
      ambassador: ambassadorOwnerOf_(owners, String(row.company || '')),
      assignedTo: String(row.assignedTo || ''),
      completedOn: String(row.completedOn || ''),
      completedBy: String(row.completedBy || '')
    };
  });
}

function ambassadorReassignUnlocked_(body, deps) {
  var actor = resolveActor_(body, deps);
  var roles = ambassadorRoles_(deps);
  if (roles.committeeLeads.indexOf(actor) === -1) return { ok: false, error: 'Only a committee lead can reassign a company.' };
  var company = String(body.company || '').trim();
  var ambassador = String(body.ambassador || '').trim();
  var owners = ambassadorOwners_(deps);
  var current = null;
  owners.forEach(function (row) { if (row.company === company) current = row; });
  if (!current) return { ok: false, error: 'That company is uncovered.' };
  var previous = current.ambassador;
  current.ambassador = ambassador;
  ambassadorSaveOwner_(deps, current);
  ambassadorAudit_(deps, actor, 'reassignCompany', company, previous + ' -> ' + ambassador);
  return { ok: true };
}

function ambassadorDeliverUnlocked_(body, deps) {
  var actor = resolveActor_(body, deps);
  var roles = ambassadorRoles_(deps);
  if (!ambassadorMayRecord_(actor, roles)) return { ok: false, error: 'Only the committee lead can record a folder delivery until the folder team is named.' };
  var company = String(body.company || '').trim();
  var when = String(body.completedOn || '').trim() || new Date().toISOString().slice(0, 10);
  var store = ambassadorStore_(deps);
  if (store) {
    var row = null;
    store.deliveries.forEach(function (item) { if (item.company === company) row = item; });
    if (!row) {
      row = { company: company, status: 'Not started', assignedTo: '', completedOn: '', completedBy: '' };
      store.deliveries.push(row);
    }
    row.status = 'Delivered';
    row.completedOn = when;
    row.completedBy = actor;
    if (!row.assignedTo) row.assignedTo = actor;
  } else {
    var sheet = ambassadorSheet_(deps, 'Folder Deliveries', ['company', 'status', 'assigned_to', 'completed_on', 'completed_by'], false);
    var rows = ambassadorRows_(sheet);
    var existing = null;
    rows.forEach(function (item) { if (String(item.company || '') === company) existing = item; });
    if (existing) {
      sheet.getRange(existing._row, 2, 1, 4).setValues([['Delivered', existing.assigned_to || actor, when, actor]]);
    } else sheet.appendRow([company, 'Delivered', actor, when, actor]);
  }
  ambassadorAudit_(deps, actor, 'recordFolderDelivery', company, when);
  return { ok: true };
}

function ambassadorAsOf_(deps) {
  if (deps && deps.today) return String(typeof deps.today === 'function' ? deps.today() : deps.today).slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function ambassadorPublicSignups_(deps) {
  var rows = deps && deps.signups;
  if (!rows && typeof readState_ === 'function') {
    try { rows = readState_().signups; } catch (err) { rows = []; }
  }
  return (rows || []).map(function (row) {
    return {
      name: String(row.name || ''),
      event: String(row.event || ''),
      eventType: String(row.eventType || row.event || ''),
      role: String(row.task || row.role || ''),
      date: String(row.date || '').slice(0, 10),
      start: String(row.startTime || row.start || ''),
      end: String(row.endTime || row.end || ''),
      status: String(row.status || '')
    };
  }).filter(function (row) { return row.name && row.date; });
}

function ambassadorCompanies_(deps) {
  if (deps && deps.companies) {
    return deps.companies.map(function (row) {
      return { company: String(row.company || row || '') };
    }).filter(function (row) { return row.company; });
  }
  var book = null;
  try {
    if (typeof dashboardSpreadsheet_ === 'function') book = dashboardSpreadsheet_(deps);
  } catch (err) {
    book = null;
  }
  if (!book || !book.getSheetByName || typeof portalCompanyNames_ !== 'function') return [];
  var sheet = book.getSheetByName('Members') || book.getSheetByName('Membership Roster');
  if (!sheet) return [];
  return portalCompanyNames_(sheet).map(function (name) { return { company: name }; });
}

function ambassadorDirectory_(deps) {
  var names = ambassadorCompanies_(deps);
  var seen = {};
  names.forEach(function (row) { seen[row.company] = true; });
  ambassadorOwners_(deps).forEach(function (row) {
    if (row.company && !seen[row.company]) {
      seen[row.company] = true;
      names.push({ company: row.company });
    }
  });
  return names;
}

function ambassadorActivityAction_(body, deps) {
  deps = deps || {};
  if (!ambassadorPasswordOk_(body, deps)) {
    return { ok: false, status: 401, error: 'That password is not correct.' };
  }
  var action = body.action;
  if (action === 'ambassadorActivity') {
    return {
      ok: true,
      asOf: ambassadorAsOf_(deps),
      roles: ambassadorRoles_(deps),
      signups: ambassadorPublicSignups_(deps),
      companies: ambassadorDirectory_(deps),
      owners: ambassadorOwners_(deps).map(function (row) {
        return { company: row.company, ambassador: row.ambassador };
      }),
      deliveries: ambassadorDeliveryViews_(deps),
      attendanceVerified: false,
      roleNote: 'The shared portal password cannot distinguish ambassadors, committee leads, and the folder team. AMBASSADOR_ROLE_LISTS, or the Ambassador Settings tab, is the working list.'
    };
  }
  var result = { ok: false, error: 'Could not lock the record. Try again.' };
  var run = function () {
    if (action === 'claimCompany') result = ambassadorClaimUnlocked_(body, deps);
    else if (action === 'reassignCompany') result = ambassadorReassignUnlocked_(body, deps);
    else if (action === 'recordFolderDelivery') result = ambassadorDeliverUnlocked_(body, deps);
  };
  if (deps.lock) {
    var waited = deps.lock.waitLock();
    if (waited && typeof waited.then === 'function') {
      return waited.then(function () {
        try { run(); return result; }
        finally { deps.lock.releaseLock(); }
      });
    }
    try { run(); } finally { deps.lock.releaseLock(); }
    return result;
  }
  if (typeof withScriptLock_ === 'function') {
    var locked = withScriptLock_(run);
    if (!locked) return { ok: false, error: 'Could not lock the record. Try again.' };
    return result;
  }
  run();
  return result;
}
