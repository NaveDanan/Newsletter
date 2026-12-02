var PROJECT_STATUSES = ['pending', 'in-progress', 'completed', 'delayed'];
var NEWSLETTER_STATUSES = ['draft', 'published'];
var NEWSLETTER_MUTATION_ROLES = ['author', 'manager', 'general_manager', 'admin'];
var PROJECT_ADMIN_ROLES = ['admin', 'general_manager'];

function includes(list, value) {
  return list.indexOf(value) !== -1;
}

function asString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringArray(value) {
  if (typeof value === 'string') {
    try {
      return asStringArray(JSON.parse(value));
    } catch (_) {
      return [];
    }
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    try {
      return asStringArray(JSON.parse(String(value)));
    } catch (_) {
      return [];
    }
  }

  return Array.isArray(value)
    ? value.filter(function (item) { return typeof item === 'string' && item.length > 0; })
    : [];
}

function asArray(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === 'string') {
    try {
      return asArray(JSON.parse(value));
    } catch (_) {
      return [];
    }
  }

  if (value && typeof value === 'object') {
    try {
      var cloned = JSON.parse(JSON.stringify(value));
      if (Array.isArray(cloned)) {
        return cloned;
      }
    } catch (_) {
      // Fall through to array-like handling.
    }

    if (typeof value.length === 'number') {
      var result = [];
      for (var index = 0; index < value.length; index += 1) {
        result.push(value[index]);
      }
      return result;
    }

    try {
      return asArray(JSON.parse(String(value)));
    } catch (_) {
      return [];
    }
  }

  return [];
}

function asObject(value) {
  if (typeof value === 'string') {
    try {
      var parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    try {
      var cloned = JSON.parse(JSON.stringify(value));
      if (cloned && typeof cloned === 'object' && !Array.isArray(cloned) && Object.keys(cloned).length > 0) {
        return cloned;
      }
    } catch (_) {
      // Fall through to other PocketBase JSON raw parsing strategies.
    }

    try {
      var parsedObject = JSON.parse(String(value));
      return parsedObject && typeof parsedObject === 'object' && !Array.isArray(parsedObject) ? parsedObject : {};
    } catch (_) {
      return Object.keys(value).length > 0 ? value : {};
    }
  }

  return {};
}

function getRecordValue(record, field) {
  if (record && typeof record.get === 'function') {
    return record.get(field);
  }

  return record ? record[field] : undefined;
}

function setRecordValues(record, values) {
  Object.keys(values).forEach(function (field) {
    var value = values[field];
    if (value && typeof value === 'object') {
      value = JSON.stringify(value);
    }

    if (typeof record.set === 'function') {
      record.set(field, value);
    } else {
      record[field] = value;
    }
  });
}

function getRole(auth) {
  return auth && typeof auth.getString === 'function' ? auth.getString('role') : '';
}

function getAuthId(auth) {
  return auth && auth.id ? String(auth.id) : '';
}

// `badge` is a comma-separated list of On-Prem division and field ids. An
// article matches when it carries any selected division (if any is selected)
// and any selected field (if any is selected). Ids that are no longer in the
// library are ignored; a selection of only unknown ids matches nothing.
var MAX_FILTER_BADGES = 50;

function buildBadgeFilter(e, raw, params) {
  if (!raw) return { filter: '', sql: '' };
  var ids = String(raw).split(',').map(function (id) { return id.trim(); }).filter(function (id, index, list) {
    return id && list.indexOf(id) === index;
  });
  if (ids.length > MAX_FILTER_BADGES) throw new BadRequestError('Too many newsletter badges.');
  ids.forEach(function (id) {
    if (!/^[a-zA-Z0-9_]{1,64}$/.test(id)) throw new BadRequestError('Unknown newsletter badge.');
  });
  if (ids.length === 0) return { filter: '', sql: '' };

  var kinds = { division: [], field: [] };
  var records = [];
  try { records = e.app.findRecordsByIds('onprem_badges', ids); } catch (_) { records = []; }
  records.forEach(function (record) {
    kinds[record.getString('kind') === 'field' ? 'field' : 'division'].push(record.id);
  });
  if (kinds.division.length === 0 && kinds.field.length === 0) {
    return { filter: ' && id = ""', sql: " AND id = ''" };
  }

  var filter = '';
  var sql = '';
  ['division', 'field'].forEach(function (kind) {
    var names = kinds[kind].map(function (id, index) {
      var name = 'badge_' + kind + '_' + index;
      params[name] = id;
      return name;
    });
    if (names.length === 0) return;
    filter += ' && (' + names.map(function (name) { return 'badges ?= {:' + name + '}'; }).join(' || ') + ')';
    sql += " AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(badges) THEN badges ELSE '[]' END) WHERE value IN ("
      + names.map(function (name) { return '{:' + name + '}'; }).join(', ') + '))';
  });
  return { filter: filter, sql: sql };
}

function getQueryValue(e, key, fallback) {
  try {
    var query = e.requestInfo && e.requestInfo().query;
    if (query && query[key] !== undefined && query[key] !== null && query[key] !== '') {
      return String(query[key]);
    }
  } catch (_) {
    // Fall through to the raw URL query helper used by PocketBase JSVM.
  }

  try {
    var value = e.request.url.query().get(key);
    return value === null || value === undefined || value === '' ? fallback : String(value);
  } catch (_) {
    return fallback;
  }
}

function getPathValue(e, key) {
  if (e.request && typeof e.request.pathValue === 'function') {
    return e.request.pathValue(key);
  }

  return '';
}

function nowIso() {
  return new Date().toISOString();
}

function todayDate() {
  return nowIso().slice(0, 10);
}

function createId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

function assertStatus(status, allowed, label) {
  if (!includes(allowed, status)) {
    throw new BadRequestError('Unknown ' + label + ' status.');
  }
}

function normalizeDate(value) {
  var raw = asString(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    var parsed = new Date(raw + 'T00:00:00.000Z');
    if (!Number.isNaN(parsed.getTime())) {
      return formatDate(toWorkday(parsed));
    }
  }

  return formatDate(toWorkday(new Date()));
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function isRestDay(date) {
  var day = date.getUTCDay();
  return day === 5 || day === 6;
}

function toWorkday(date) {
  var next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  while (isRestDay(next)) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next;
}

function addWorkdays(dateString, days) {
  var date = new Date(dateString + 'T00:00:00.000Z');
  var remaining = Math.max(0, days);
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    date = toWorkday(date);
    remaining -= 1;
  }
  return formatDate(date);
}

function countWorkdaysInclusive(startDateString, endDateString) {
  var start = toWorkday(new Date(startDateString + 'T00:00:00.000Z'));
  var end = new Date(normalizeDate(endDateString) + 'T00:00:00.000Z');
  if (end.getTime() < start.getTime()) return 1;

  var count = 0;
  var current = new Date(start.getTime());
  while (current.getTime() <= end.getTime()) {
    if (!isRestDay(current)) count += 1;
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return Math.max(1, count);
}

function normalizeTask(task, options) {
  var source = asObject(task);
  var milestone = options && options.forceMilestone ? true : Boolean(source.milestone);
  var duration = Number(source.durationDays);
  if (!Number.isFinite(duration)) {
    duration = milestone ? 0 : 1;
  }
  duration = milestone ? 0 : Math.max(1, Math.round(duration));

  var startDate = normalizeDate(source.startDate);
  var status = asString(source.status) || 'pending';
  assertStatus(status, PROJECT_STATUSES, 'task');

  return {
    id: asString(source.id) || createId('task'),
    name: typeof source.name === 'string' ? source.name : '',
    startDate: startDate,
    endDate: milestone ? startDate : addWorkdays(startDate, duration - 1),
    durationDays: duration,
    progress: Number.isFinite(Number(source.progress))
      ? Math.max(0, Math.min(100, Math.round(Number(source.progress))))
      : 0,
    status: status,
    indentLevel: options && Number.isFinite(Number(options.indentLevel))
      ? Math.max(0, Math.round(Number(options.indentLevel)))
      : Number.isFinite(Number(source.indentLevel))
        ? Math.max(0, Math.round(Number(source.indentLevel)))
        : 0,
    predecessorIds: asStringArray(source.predecessorIds),
    resourceId: asString(source.resourceId) || null,
    milestone: milestone,
  };
}

function normalizeGantt(rawGantt) {
  var source = asObject(rawGantt);
  if ((!source.tasks || asArray(source.tasks).length === 0) && String(rawGantt || '').indexOf('"tasks"') !== -1) {
    try {
      source = JSON.parse(String(rawGantt));
    } catch (_) {
      // Keep the generic normalized source if the raw value is not valid JSON.
    }
  }

  return {
    tasks: asArray(source.tasks).map(function (task) { return normalizeTask(task); }),
    resources: asArray(source.resources),
    roles: asArray(source.roles),
    zoom: includes(['day', 'week', 'month', 'quarter'], source.zoom) ? source.zoom : 'day',
    lastEditedAt: typeof source.lastEditedAt === 'string' ? source.lastEditedAt : null,
  };
}

function validateTaskReferences(tasks) {
  var ids = {};
  tasks.forEach(function (task) {
    if (ids[task.id]) {
      throw new BadRequestError('Duplicate task id "' + task.id + '".');
    }
    ids[task.id] = true;
  });
  tasks.forEach(function (task) {
    task.predecessorIds.forEach(function (predecessorId) {
      if (predecessorId === task.id) {
        throw new BadRequestError('A task cannot depend on itself.');
      }
      if (!ids[predecessorId]) {
        throw new BadRequestError('Task predecessor references a missing task.');
      }
    });
  });

  var visiting = {};
  var visited = {};
  function visit(taskId) {
    if (visiting[taskId]) return true;
    if (visited[taskId]) return false;
    visiting[taskId] = true;
    var task = tasks.find(function (candidate) { return candidate.id === taskId; });
    if (task) {
      for (var index = 0; index < task.predecessorIds.length; index += 1) {
        if (visit(task.predecessorIds[index])) return true;
      }
    }
    visiting[taskId] = false;
    visited[taskId] = true;
    return false;
  }

  if (tasks.some(function (task) { return visit(task.id); })) {
    throw new BadRequestError('Task predecessor references create a circular dependency.');
  }
}

function cleanupTaskReferences(tasks) {
  var ids = {};
  tasks.forEach(function (task) { ids[task.id] = true; });
  return tasks.map(function (task) {
    return Object.assign({}, task, {
      predecessorIds: task.predecessorIds.filter(function (predecessorId) { return ids[predecessorId]; }),
    });
  });
}

function getTaskIndex(tasks, taskId) {
  for (var index = 0; index < tasks.length; index += 1) {
    if (tasks[index].id === taskId) {
      return index;
    }
  }

  return -1;
}

function getDescendantIds(tasks, taskId) {
  var startIndex = getTaskIndex(tasks, taskId);
  if (startIndex === -1) {
    throw new NotFoundError('Task not found.');
  }

  var parentIndent = tasks[startIndex].indentLevel;
  var ids = {};
  ids[taskId] = true;

  for (var index = startIndex + 1; index < tasks.length; index += 1) {
    if (tasks[index].indentLevel <= parentIndent) {
      break;
    }

    ids[tasks[index].id] = true;
  }

  return ids;
}

function getDescendantList(tasks, taskId) {
  var ids = getDescendantIds(tasks, taskId);
  delete ids[taskId];
  return tasks.filter(function (task) { return ids[task.id]; });
}

function getTaskEndDate(task) {
  return normalizeDate(task.endDate || addWorkdays(task.startDate, Math.max(0, task.durationDays - 1)));
}

function rollupParentTasks(tasks) {
  var nextTasks = tasks.map(function (task) { return Object.assign({}, task); });
  for (var index = nextTasks.length - 1; index >= 0; index -= 1) {
    var task = nextTasks[index];
    var descendants = getDescendantList(nextTasks, task.id);
    if (descendants.length === 0) continue;

    var latestEnd = descendants
      .map(getTaskEndDate)
      .sort()
      .pop();
    var status = descendants.some(function (descendant) { return descendant.status === 'delayed'; })
      ? 'delayed'
      : descendants.every(function (descendant) { return descendant.status === 'completed'; })
        ? 'completed'
        : descendants.some(function (descendant) {
          return descendant.status === 'in-progress' || descendant.status === 'completed' || Number(descendant.progress) > 0;
        })
          ? 'in-progress'
          : 'pending';
    var progress = status === 'completed'
      ? 100
      : status === 'pending' || status === 'delayed'
        ? 0
        : Math.round(descendants.reduce(function (total, descendant) {
          return total + (descendant.status === 'completed' ? 100 : descendant.status === 'in-progress' ? (Number(descendant.progress) || 50) : 0);
        }, 0) / descendants.length);

    nextTasks[index] = normalizeTask(Object.assign({}, task, {
      milestone: false,
      durationDays: countWorkdaysInclusive(task.startDate, latestEnd),
      endDate: latestEnd,
      status: status,
      progress: progress,
    }));
  }
  return nextTasks;
}

function getMinimumStartFromPredecessors(task, taskMap) {
  var starts = task.predecessorIds
    .map(function (predecessorId) { return taskMap[predecessorId]; })
    .filter(Boolean)
    .map(function (predecessor) {
      var end = new Date(getTaskEndDate(predecessor) + 'T00:00:00.000Z');
      end.setUTCDate(end.getUTCDate() + 1);
      return formatDate(toWorkday(end));
    });

  if (starts.length === 0) return null;
  return starts.sort().pop();
}

function scheduleDependentTasks(tasks, changedTaskId) {
  var nextTasks = tasks.map(function (task) { return normalizeTask(task); });
  var taskMap = {};
  var dependentsMap = {};

  nextTasks.forEach(function (task) {
    taskMap[task.id] = task;
    task.predecessorIds.forEach(function (predecessorId) {
      dependentsMap[predecessorId] = dependentsMap[predecessorId] || [];
      dependentsMap[predecessorId].push(task.id);
    });
  });

  var queue = changedTaskId ? [changedTaskId] : nextTasks.map(function (task) { return task.id; });
  var queued = {};
  queue.forEach(function (taskId) { queued[taskId] = true; });

  while (queue.length > 0) {
    var taskId = queue.shift();
    queued[taskId] = false;
    var task = taskMap[taskId];
    if (!task) continue;

    var minimumStart = getMinimumStartFromPredecessors(task, taskMap);
    if (minimumStart && task.startDate < minimumStart) {
      taskMap[taskId] = normalizeTask(Object.assign({}, task, { startDate: minimumStart }));
    }

    (dependentsMap[taskId] || []).forEach(function (dependentId) {
      var dependent = taskMap[dependentId];
      if (!dependent) return;
      var dependentMinimumStart = getMinimumStartFromPredecessors(dependent, taskMap);
      if (dependentMinimumStart && dependent.startDate < dependentMinimumStart) {
        taskMap[dependentId] = normalizeTask(Object.assign({}, dependent, { startDate: dependentMinimumStart }));
      }
      if (!queued[dependentId]) {
        queue.push(dependentId);
        queued[dependentId] = true;
      }
    });
  }

  return nextTasks.map(function (task) { return taskMap[task.id] || task; });
}

function applyGanttScheduling(tasks, changedTaskId) {
  var scheduledTasks = scheduleDependentTasks(tasks, changedTaskId);
  var maxIterations = Math.max(tasks.length, 1);

  for (var iteration = 0; iteration < maxIterations; iteration += 1) {
    var rolledUpTasks = rollupParentTasks(scheduledTasks);
    var nextTasks = rollupParentTasks(scheduleDependentTasks(rolledUpTasks));

    if (JSON.stringify(nextTasks) === JSON.stringify(scheduledTasks)) {
      return nextTasks;
    }

    scheduledTasks = nextTasks;
  }

  return scheduledTasks;
}

function listDirectSubtasks(tasks, taskId) {
  var startIndex = getTaskIndex(tasks, taskId);
  if (startIndex === -1) {
    throw new NotFoundError('Task not found.');
  }

  var parentIndent = tasks[startIndex].indentLevel;
  var childIndent = parentIndent + 1;
  var results = [];

  for (var index = startIndex + 1; index < tasks.length; index += 1) {
    if (tasks[index].indentLevel <= parentIndent) {
      break;
    }
    if (tasks[index].indentLevel === childIndent) {
      results.push(tasks[index]);
    }
  }

  return results;
}

function serializeRecord(record) {
  if (record && typeof record.publicExport === 'function') {
    return record.publicExport();
  }

  return record;
}

function getRecordOwnerId(record) {
  return asString(getRecordValue(record, 'createdById')) || asString(getRecordValue(record, 'createdBy'));
}

function canCreateNewsletter(auth) {
  return Boolean(auth && includes(NEWSLETTER_MUTATION_ROLES, getRole(auth)));
}

function canEditNewsletter(auth, record) {
  if (!auth || !record) return false;
  if (getRole(auth) === 'admin') return true;
  return includes(NEWSLETTER_MUTATION_ROLES, getRole(auth)) && getRecordOwnerId(record) === getAuthId(auth);
}

function canDeleteNewsletter(auth) {
  return getRole(auth) === 'admin';
}

function canReadNewsletter(auth, record) {
  if (getRecordValue(record, 'status') === 'published') return true;
  return canEditNewsletter(auth, record);
}

function canAccessProject(auth, record) {
  if (!auth || !record) return false;
  if (includes(PROJECT_ADMIN_ROLES, getRole(auth))) return true;
  var authId = getAuthId(auth);
  if (asString(getRecordValue(record, 'createdBy')) === authId) return true;
  var allowed = asStringArray(getRecordValue(record, 'allowedUserIds'));
  if (!allowed.length && typeof record.getString === 'function') allowed = asStringArray(record.getString('allowedUserIds'));
  return includes(allowed, authId);
}

function readRecordJsonArray(record, field) {
  // JSON fields come back from PocketBase as byte slices; getString yields their text.
  var text = record && typeof record.getString === 'function' ? record.getString(field) : '';
  return text ? asArray(text) : asArray(getRecordValue(record, field));
}

// The caller's own id is the only one a write may add to or remove from an
// engagement list; every other id keeps its stored state. Like notifications
// trust each newly added id as the actor, so this is what keeps them honest.
function applyOwnToggle(storedIds, requestedIds, callerId) {
  var next = asStringArray(storedIds).filter(function (id) { return id !== callerId; });
  if (callerId && includes(asStringArray(requestedIds), callerId)) next.push(callerId);
  return next;
}

function adjustedCount(storedCount, storedIds, nextIds) {
  var base = typeof storedCount === 'number' && isFinite(storedCount) ? storedCount : storedIds.length;
  return Math.max(0, base + nextIds.length - storedIds.length);
}

function constrainEngagementToCaller(payload, existing, callerId) {
  ['likedByUserIds', 'bookmarkedByUserIds'].forEach(function (field) {
    if (!Object.prototype.hasOwnProperty.call(payload, field)) return;
    var stored = asStringArray(readRecordJsonArray(existing, field));
    payload[field] = applyOwnToggle(stored, payload[field], callerId);
    if (field === 'likedByUserIds' && Object.prototype.hasOwnProperty.call(payload, 'likes')) {
      payload.likes = adjustedCount(Number(getRecordValue(existing, 'likes')), stored, payload[field]);
    }
  });

  if (!Object.prototype.hasOwnProperty.call(payload, 'commentItems')) return;
  var storedComments = Object.create(null);
  readRecordJsonArray(existing, 'commentItems').forEach(function (comment) {
    if (comment && comment.id) storedComments[comment.id] = comment;
  });
  payload.commentItems = asArray(payload.commentItems).map(function (comment) {
    if (!comment || typeof comment !== 'object') return comment;
    var stored = comment.id && Object.prototype.hasOwnProperty.call(storedComments, comment.id)
      ? storedComments[comment.id] : null;
    var storedIds = stored ? asStringArray(stored.likedByUserIds) : [];
    var nextIds = applyOwnToggle(storedIds, comment.likedByUserIds, callerId);
    var next = Object.assign({}, comment, {
      likedByUserIds: nextIds,
      likes: adjustedCount(stored ? stored.likes : 0, storedIds, nextIds),
    });
    // A new comment is always the caller's; a stored one keeps its author.
    next.authorId = stored ? asString(stored.authorId) : callerId;
    return next;
  });
}

var ENGAGEMENT_FIELDS = ['likes', 'likedByUserIds', 'bookmarkedByUserIds', 'commentItems'];

// The collection record API is a second write path into newsletters. Every
// caller except a superuser gets the same caller-only engagement limits as
// PATCH /api/newsletters/{id}, so like and comment alerts name the real actor.
function handleNewsletterRecordUpdateRequest(e) {
  if (!e.hasSuperuserAuth()) {
    // The body only says which fields were sent: PocketBase hands JSON fields
    // over as raw bytes there. The loaded record holds the readable values.
    var sent = asObject(e.requestInfo().body);
    var payload = {};
    ENGAGEMENT_FIELDS.forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(sent, field)) return;
      payload[field] = field === 'likes' ? e.record.get(field) : e.record.getString(field);
    });
    constrainEngagementToCaller(payload, e.record.original(), getAuthId(e.auth));
    setRecordValues(e.record, payload);
  }
  return e.next();
}

var NEWSLETTER_EDITIONS = ['internet', 'onprem'];

// Articles saved before editions existed have no edition and belong to Internet.
function normalizeEdition(value, strict) {
  var edition = asString(value).toLowerCase();
  if (!edition) return 'internet';
  if (includes(NEWSLETTER_EDITIONS, edition)) return edition;
  if (strict) throw new BadRequestError('Unknown newsletter edition.');
  return 'internet';
}

function buildNewsletterPayload(body, auth, existing) {
  var source = asObject(body);
  var status = asString(source.status) || (existing ? getRecordValue(existing, 'status') : 'draft');
  assertStatus(status, NEWSLETTER_STATUSES, 'newsletter');

  var payload = {};
  [
    'title',
    'subtitle',
    'content',
    'excerpt',
    'author',
    'readTime',
    'coverImage',
    'textAlignment',
    'tags',
    'likes',
    'comments',
    'shares',
    'likedByUserIds',
    'bookmarkedByUserIds',
    'commentItems',
    'presentationFiles',
    'presentationPreviewManifest',
    'poll',
    'event',
  ].forEach(function (field) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      payload[field] = source[field];
    }
  });

  payload.status = status;
  if (Object.prototype.hasOwnProperty.call(source, 'edition')) {
    payload.edition = normalizeEdition(source.edition, true);
  }
  if (Object.prototype.hasOwnProperty.call(source, 'badges')) {
    // On-Prem covers show at most one division and one field image.
    payload.badges = asStringArray(source.badges).filter(function (id, index, list) {
      return /^[a-zA-Z0-9_]{1,64}$/.test(id) && list.indexOf(id) === index;
    }).slice(0, 2);
  }
  if (existing) {
    constrainEngagementToCaller(payload, existing, getAuthId(auth));
  }
  if (!existing) {
    payload.createdById = asString(source.createdById) || getAuthId(auth);
    payload.authorAvatar = Object.prototype.hasOwnProperty.call(source, 'authorAvatar') ? source.authorAvatar : '';
    payload.publishedAt = asString(source.publishedAt) || todayDate();
  }

  return payload;
}

function listRecords(app, collection, filter, sort, limit, offset) {
  return app.findRecordsByFilter(collection, filter || 'id != ""', sort, limit, offset);
}

function findRecord(app, collection, id) {
  return app.findRecordById(collection, id);
}

function saveRecord(app, record) {
  app.save(record);
  return record;
}

function createRecord(app, collectionName, values) {
  var collection = app.findCollectionByNameOrId(collectionName);
  var record = new Record(collection);
  setRecordValues(record, values);
  return saveRecord(app, record);
}

function handleNewsletterList(e) {
  if (getQueryValue(e, 'view', '') === 'summary' && typeof e.app.store === 'function') {
    var key = $security.sha256(JSON.stringify({ query: e.requestInfo().query, user: getAuthId(e.auth), role: getRole(e.auth) }));
    var result = require(__hooks + '/lib/newsletter-read-cache.js').read(e.app, key, function () { return newsletterListData(e); });
    return e.json(200, result);
  }
  return e.json(200, newsletterListData(e));
}

function newsletterListData(e, publishedOnly) {
  var requestedStatus = publishedOnly ? 'published' : getQueryValue(e, 'status', '');
  if (requestedStatus) {
    assertStatus(requestedStatus, NEWSLETTER_STATUSES, 'newsletter');
  }

  var page = Math.max(1, parseInt(getQueryValue(e, 'page', '1'), 10) || 1);
  var perPage = Math.max(1, Math.min(100, parseInt(getQueryValue(e, 'perPage', '50'), 10) || 50));
  var sort = publishedOnly ? '-publishedAt,-created,-id' : getQueryValue(e, 'sort', '-created');
  var filters = [];

  if (requestedStatus) {
    filters.push('status = "' + requestedStatus + '"');
  }

  if (!publishedOnly && !canCreateNewsletter(e.auth)) {
    filters.push('status = "published"');
  } else if (!publishedOnly && getRole(e.auth) !== 'admin') {
    filters.push('(status = "published" || createdById = "' + getAuthId(e.auth) + '")');
  }

  var filter = filters.join(' && ') || 'id != ""';
  var sqlFilter = filter.replace(/&&/g, ' AND ').replace(/\|\|/g, ' OR ');
  var params = {};
  var feed = getQueryValue(e, 'feed', '');
  if (feed && ['latest', 'top', 'discussions', 'bookmarks'].indexOf(feed) === -1) throw new BadRequestError('Unknown newsletter feed.');
  if (feed) sort = (feed === 'discussions' ? '-comments,' : '') + '-publishedAt,-created,-id';
  var search = String(getQueryValue(e, 'q', '')).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (search) {
    search.split(' ').forEach(function (term, index) {
      var name = 'search' + index;
      params[name] = term;
      filter += ' && (' + ['title', 'subtitle', 'author', 'tags', 'searchText'].map(function (field) { return field + ' ~ {:' + name + '}'; }).join(' || ') + ')';
      var searchable = ['title', 'subtitle', 'author', 'tags', 'searchText'].map(function (field) { return "COALESCE(" + field + ", '')"; }).join(" || ' ' || ");
      sqlFilter += ' AND INSTR(LOWER(' + searchable + '), LOWER({:' + name + '})) > 0';
    });
  }
  if (feed === 'bookmarks') {
    params.bookmarkUser = getAuthId(e.auth);
    filter += ' && bookmarkedByUserIds ?= {:bookmarkUser}';
    sqlFilter += " AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(bookmarkedByUserIds) THEN bookmarkedByUserIds ELSE '[]' END) WHERE value = {:bookmarkUser})";
    if (!e.auth) { filter += ' && id = ""'; sqlFilter += " AND id = ''"; }
  }
  var requestedEdition = getQueryValue(e, 'edition', '');
  if (requestedEdition) {
    var edition = normalizeEdition(requestedEdition, true);
    if (edition === 'onprem') {
      filter += ' && edition = "onprem"';
      sqlFilter += " AND COALESCE(edition, '') = 'onprem'";
    } else {
      filter += ' && edition != "onprem"';
      sqlFilter += " AND COALESCE(edition, '') != 'onprem'";
    }
  }
  var badgeFilter = buildBadgeFilter(e, getQueryValue(e, 'badge', ''), params);
  filter += badgeFilter.filter;
  sqlFilter += badgeFilter.sql;
  // These predicates are constructed above from validated statuses and record
  // IDs. Record filters use &&/||; dbx expressions use SQL AND/OR.
  var total = e.app.countRecords('newsletters', $dbx.exp(sqlFilter, params));
  var summary = publishedOnly || getQueryValue(e, 'view', '') === 'summary';
  var compact = publishedOnly || getQueryValue(e, 'compact', '') === '1';
  var rows = summary ? listNewsletterSummaries(e.app, filter, sort, perPage, (page - 1) * perPage, sqlFilter, params, feed === 'top', compact)
    : e.app.findRecordsByFilter('newsletters', filter, sort, perPage, (page - 1) * perPage, params);
  var items = rows.map(summary ? serializeNewsletterSummary : serializeRecord);
  if (summary && compact) items.forEach(function (item) {
    // Full search text and engagement identities are used on the server. Cards
    // need only the short excerpt and counts, not entire article text or polls.
    delete item.searchText;
    delete item.likedByUserIds;
    delete item.bookmarkedByUserIds;
    delete item.poll;
    delete item.event;
  });
  return {
    page: page,
    perPage: perPage,
    totalItems: total,
    totalPages: Math.ceil(total / perPage),
    items: items,
  };
}

function readableNewsletterText(content) {
  content = String(content || '');
  var fragments = [], cursor = 0;
  while (cursor < content.length) {
    var open = content.indexOf('<', cursor);
    if (open < 0) { fragments.push(content.slice(cursor)); break; }
    fragments.push(content.slice(cursor, open));
    var close = content.indexOf('>', open);
    if (close < 0) { fragments.push(content.slice(open)); break; }
    cursor = close + 1;
  }
  return fragments.join(' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function listNewsletterSummaries(app, filter, sort, limit, offset, sqlFilter, params, rankEngagement, compact) {
  if (typeof app.recordQuery !== 'function') return app.findRecordsByFilter('newsletters', filter, sort, limit, offset, params);
  try {
    var collection = app.findCollectionByNameOrId('newsletters');
    if (!collection.fields.getByName('searchText')) return app.findRecordsByFilter('newsletters', filter, sort, limit, offset, params);
    var columns = ['id', 'created', 'updated', 'title', 'subtitle', 'author', 'authorAvatar', 'createdById', 'publishedAt', 'textAlignment', 'searchText', 'status', 'tags', 'likes', 'comments', 'shares', 'likedByUserIds', 'bookmarkedByUserIds', 'poll', 'event', 'hasAudio', 'audioDuration', 'edition', 'badges'];
    columns = columns.filter(function (name) { return (name === 'id' || Boolean(collection.fields.getByName(name))) && (!compact || ['likedByUserIds', 'bookmarkedByUserIds', 'poll', 'event'].indexOf(name) === -1); });
    var embeddedCover = ['png', 'jpeg', 'jpg', 'gif', 'webp', 'avif'].map(function (type) {
      var prefix = 'data:image/' + type + ';base64,';
      return "lower(substr(coverImage, 1, " + prefix.length + ")) = '" + prefix + "'";
    }).join(' OR ');
    columns.push("CASE WHEN (" + embeddedCover + ") THEN '/api/newsletters/' || id || '/cover?v=' || updated ELSE coverImage END AS coverImage");
    var order = String(sort).split(',').map(function (term) {
      var name = term.replace(/^[-+]/, '');
      if (!/^[a-zA-Z0-9_]+$/.test(name) || (name !== 'id' && !collection.fields.getByName(name))) throw new BadRequestError('Unknown newsletter sort field.');
      return name + ' ' + (term[0] === '-' ? 'DESC' : 'ASC');
    });
    var records = arrayOf(new Record(collection));
    var query = app.recordQuery(collection);
    if (rankEngagement) order.unshift('COALESCE(likes, 0) + COALESCE(comments, 0) + COALESCE(shares, 0) DESC');
    query.select.apply(query, columns).andWhere($dbx.exp(sqlFilter, params));
    query.orderBy.apply(query, order).limit(limit).offset(offset).all(records);
    return records;
  } catch (error) {
    // Older standalone deployments keep functioning until their schema sync.
    if (typeof app.recordQuery === 'function') throw error;
    return listRecords(app, 'newsletters', filter, sort, limit, offset);
  }
}

function serializeNewsletterSummary(record) {
  var value = serializeRecord(record);
  var text = String(getRecordValue(record, 'searchText') || '') || readableNewsletterText(value.content);
  value.searchText = text;
  value.excerpt = text ? text.slice(0, 200) + '...' : '';
  value.readTime = Math.max(1, Math.ceil((text ? text.split(/\s+/).length : 0) / 200)) + ' min read';
  value.contentLoaded = false;
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(value.coverImage || '')) {
    value.coverImage = '/api/newsletters/' + encodeURIComponent(record.id) + '/cover?v=' + encodeURIComponent(value.updated || value.created || '');
  }
  delete value.content;
  delete value.commentItems;
  delete value.presentationPreviewManifest;
  delete value.presentationFiles;
  return value;
}

function handleNewsletterCover(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canReadNewsletter(e.auth, record)) throw new ForbiddenError('Newsletter access denied.');
  var match = String(getRecordValue(record, 'coverImage') || '').match(/^data:(image\/(?:png|jpe?g|gif|webp|avif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) throw new NotFoundError('Embedded newsletter cover not found.');
  var header = e.response.header();
  var etag = '"cover-' + record.id + '-' + $security.sha256(match[2]) + '"';
  header.set('Cache-Control', 'private, max-age=0, must-revalidate');
  header.set('ETag', etag);
  header.set('X-Content-Type-Options', 'nosniff');
  if (e.request.header.get('If-None-Match') === etag) return e.noContent(304);
  try {
    // Decode once with Node's native base64 decoder, then stream the binary
    // with PocketBase's native reader. The original newsletter stays intact.
    var directory = $filepath.join(e.app.dataDir(), 'newsletter-cover-cache');
    $os.mkdirAll(directory, 448);
    var key = $security.sha256(etag);
    var filename = $filepath.join(directory, key);
    try { $os.stat(filename); } catch (_) {
      var input = $filepath.join(directory, key + '-' + $security.randomString(12) + '.input');
      $os.writeFile(input, match[2], 384);
      try {
        var worker = String($os.getenv('APP_ROOT') || __hooks + '/..') + '/scripts/pocketbase/newsletter-cover.mjs';
        $os.cmd(String($os.getenv('NODE_BINARY') || 'node'), worker, input, filename).output();
      } finally { try { $os.remove(input); } catch (_) { /* Already removed. */ } }
    }
  } catch (_) { /* Standalone PocketBase without Node can use the JS decoder. */ }
  if (typeof filename !== 'undefined') {
    try { $os.stat(filename); } catch (_) { filename = undefined; }
    if (filename) {
      header.set('Content-Type', match[1].toLowerCase().replace('image/jpg', 'image/jpeg'));
      return e.fileFS($os.dirFS(directory), key);
    }
  }
  // PocketBase's JSVM has no browser atob. Decode directly into the byte array
  // accepted by RequestEvent.blob, keeping large images out of list JSON.
  var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var encoded = match[2].replace(/\s+/g, '');
  var bytes = [], bits = 0, buffer = 0;
  for (var index = 0; index < encoded.length; index++) {
    if (encoded[index] === '=') break;
    buffer = (buffer << 6) | alphabet.indexOf(encoded[index]);
    bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); }
  }
  return e.blob(200, match[1].toLowerCase().replace('image/jpg', 'image/jpeg'), bytes);
}

function handleNewsletterCreate(e) {
  if (!canCreateNewsletter(e.auth)) {
    throw new ForbiddenError('A newsletter authoring role is required.');
  }

  var payload = buildNewsletterPayload(e.requestInfo().body || {}, e.auth);
  if (isAuthoringTokenRequest(e)) payload.createdById = getAuthId(e.auth);
  var record = createRecord(e.app, 'newsletters', payload);
  return e.json(201, isAuthoringTokenRequest(e) ? authoringRecord(record) : serializeRecord(record));
}

function authoringRecord(record) {
  return { id: record.id, title: record.getString('title'), status: record.getString('status'), updated: record.getString('updated') };
}

function handleNewsletterGet(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canReadNewsletter(e.auth, record)) {
    throw new ForbiddenError('Newsletter access denied.');
  }

  var offset = getQueryValue(e, 'contentOffset', '');
  if (offset !== '' && isAuthoringTokenRequest(e)) {
    if (!/^\d{1,9}$/.test(offset)) throw new BadRequestError('Invalid content offset.');
    var content = record.getString('content');
    var start = Number(offset);
    var end = Math.min(start + 8000, content.length);
    if (end < content.length && /[\uD800-\uDBFF]/.test(content.charAt(end - 1))) end--;
    var article = authoringRecord(record);
    article.subtitle = record.getString('subtitle').slice(0, 500);
    article.author = record.getString('author').slice(0, 255);
    article.content = content.slice(start, end);
    article.nextContentOffset = end < content.length ? end : null;
    return e.json(200, article);
  }
  return e.json(200, serializeRecord(record));
}

function handleNewsletterPatch(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canEditNewsletter(e.auth, record)) {
    throw new ForbiddenError('Newsletter edit access denied.');
  }

  setRecordValues(record, buildNewsletterPayload(e.requestInfo().body || {}, e.auth, record));
  var saved = saveRecord(e.app, record);
  return e.json(200, isAuthoringTokenRequest(e) ? authoringRecord(saved) : serializeRecord(saved));
}

function handleNewsletterDelete(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canDeleteNewsletter(e.auth)) {
    throw new ForbiddenError('Admin role is required to delete newsletters.');
  }

  e.app.delete(record);
  return e.json(200, { status: 'deleted', id: getPathValue(e, 'id') });
}

function handleNewsletterMakePublic(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canEditNewsletter(e.auth, record)) {
    throw new ForbiddenError('Newsletter edit access denied.');
  }

  setRecordValues(record, { status: 'published' });
  return e.json(200, serializeRecord(saveRecord(e.app, record)));
}

function handleNewsletterMakeDraft(e) {
  var record = findRecord(e.app, 'newsletters', getPathValue(e, 'id'));
  if (!canEditNewsletter(e.auth, record)) {
    throw new ForbiddenError('Newsletter edit access denied.');
  }

  setRecordValues(record, { status: 'draft' });
  return e.json(200, serializeRecord(saveRecord(e.app, record)));
}

function isAuthoringTokenRequest(e) {
  return typeof e.get === 'function' && require(__hooks + '/lib/access-tokens.js').isAuthoringTokenRequest(e);
}

function registerNewsletterRoutes(routerAdd, appApis) {
  var authenticateAuthoring = function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateAuthoringRequest(e); };
  routerAdd('GET', '/api/newsletters', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterList(e);
  }, authenticateAuthoring, appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/newsletters', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterCreate(e);
  }, appApis.bodyLimit(0), authenticateAuthoring, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/newsletters/{id}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterGet(e);
  }, authenticateAuthoring, appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/newsletters/{id}/cover', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterCover(e);
  }, appApis.skipSuccessActivityLog());

  routerAdd('PATCH', '/api/newsletters/{id}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterPatch(e);
  }, appApis.bodyLimit(0), authenticateAuthoring, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('DELETE', '/api/newsletters/{id}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterDelete(e);
  }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/newsletters/{id}/make-public', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterMakePublic(e);
  }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/newsletters/{id}/make-draft', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleNewsletterMakeDraft(e);
  }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());
}

function getProjectOrDeny(e, projectId) {
  var record = findRecord(e.app, 'projects', projectId);
  if (!canAccessProject(e.auth, record)) {
    throw new ForbiddenError('Project access denied.');
  }
  return record;
}

function saveProjectGantt(e, projectRecord, gantt) {
  gantt.tasks = cleanupTaskReferences(gantt.tasks);
  validateTaskReferences(gantt.tasks);
  gantt.tasks = applyGanttScheduling(gantt.tasks);
  validateTaskReferences(gantt.tasks);
  gantt.lastEditedAt = nowIso();
  setRecordValues(projectRecord, { gantt: gantt });
  saveRecord(e.app, projectRecord);
  return gantt;
}

function getProjectGantt(record) {
  return normalizeGantt(getRecordValue(record, 'gantt'));
}

function buildProjectPayload(body, auth, existing) {
  var source = asObject(body);
  var payload = {};
  ['title', 'description', 'department', 'devision', 'field', 'isVisibleInGantt', 'allowedUserIds'].forEach(function (field) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      payload[field] = source[field];
    }
  });

  if (Object.prototype.hasOwnProperty.call(source, 'status')) {
    var status = asString(source.status);
    assertStatus(status, PROJECT_STATUSES, 'project');
    payload.status = status;
  }

  if (Object.prototype.hasOwnProperty.call(source, 'gantt')) {
    payload.gantt = normalizeGantt(source.gantt);
    validateTaskReferences(payload.gantt.tasks);
    payload.gantt.tasks = applyGanttScheduling(cleanupTaskReferences(payload.gantt.tasks));
    validateTaskReferences(payload.gantt.tasks);
  }

  if (!existing) {
    payload.status = payload.status || 'pending';
    payload.isVisibleInGantt = Object.prototype.hasOwnProperty.call(payload, 'isVisibleInGantt') ? payload.isVisibleInGantt : true;
    payload.gantt = normalizeGantt(source.gantt || {});
    validateTaskReferences(payload.gantt.tasks);
    payload.gantt.tasks = applyGanttScheduling(cleanupTaskReferences(payload.gantt.tasks));
    payload.createdBy = getAuthId(auth);
    payload.allowedUserIds = asStringArray(source.allowedUserIds);
  }

  return payload;
}

function handleProjectList(e) {
  var records = listRecords(e.app, 'projects', '', '-created', 0, 0).filter(function (record) {
    return canAccessProject(e.auth, record);
  });
  var summary = getQueryValue(e, 'view', '') === 'summary' && isAuthoringTokenRequest(e);
  return e.json(200, { items: records.map(summary ? authoringRecord : serializeRecord) });
}

function handleProjectCreate(e) {
  var payload = buildProjectPayload(e.requestInfo().body || {}, e.auth);
  if (isAuthoringTokenRequest(e)) payload.allowedUserIds = [];
  var record = createRecord(e.app, 'projects', payload);
  return e.json(201, isAuthoringTokenRequest(e) ? authoringRecord(record) : serializeRecord(record));
}

function handleProjectGet(e) {
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  var project = serializeRecord(record);
  if (isAuthoringTokenRequest(e)) {
    project.updated = record.getString('updated');
    project.description = record.getString('description').slice(0, 4000);
    project.gantt = getProjectGantt(record);
  }
  return e.json(200, project);
}

function handleProjectPatch(e) {
  if (isAuthoringTokenRequest(e)) {
    var body = e.requestInfo().body || {};
    if (Object.prototype.hasOwnProperty.call(body, 'allowedUserIds')) throw new ForbiddenError('API tokens cannot change project sharing.');
    var updated;
    e.app.runInTransaction(function (tx) {
      var record = getProjectOrDeny({ app: tx, auth: e.auth }, getPathValue(e, 'projectId'));
      var payload = buildProjectPayload(body, e.auth, record);
      if (payload.gantt) {
        if (asString(body.expectedUpdatedAt) !== record.getString('updated')) throw new ApiError(409, 'The project changed. Fetch it again before replacing its Gantt.');
        payload.gantt.lastEditedAt = nowIso();
      }
      setRecordValues(record, payload);
      updated = authoringRecord(saveRecord(tx, record));
    });
    return e.json(200, updated);
  }
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  setRecordValues(record, buildProjectPayload(e.requestInfo().body || {}, e.auth, record));
  return e.json(200, serializeRecord(saveRecord(e.app, record)));
}

function handleProjectStatus(e) {
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  var status = asString((e.requestInfo().body || {}).status);
  assertStatus(status, PROJECT_STATUSES, 'project');
  setRecordValues(record, { status: status });
  return e.json(200, serializeRecord(saveRecord(e.app, record)));
}

function handleProjectTasks(e) {
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  return e.json(200, { items: getProjectGantt(record).tasks });
}

// All task edits read and write the embedded Gantt within one transaction.
// Concurrent integration requests therefore cannot overwrite each other's tasks.
function mutateProjectGantt(e, change) {
  var result;
  e.app.runInTransaction(function (tx) {
    var event = { app: tx, auth: e.auth };
    var record = getProjectOrDeny(event, getPathValue(e, 'projectId'));
    var gantt = getProjectGantt(record);
    var changed = change(gantt, record);
    var saved = saveProjectGantt(event, record, gantt);
    result = changed && changed.taskId
      ? saved.tasks.filter(function (task) { return task.id === changed.taskId; })[0]
      : changed;
  });
  return result;
}

function handleProjectTaskCreate(e) {
  var task = mutateProjectGantt(e, function (gantt) {
    var created = normalizeTask(e.requestInfo().body || {}, { indentLevel: 0 });
    gantt.tasks.push(created);
    return { taskId: created.id };
  });
  return e.json(201, task);
}

function handleProjectTaskPatch(e) {
  var task = mutateProjectGantt(e, function (gantt) {
    var index = getTaskIndex(gantt.tasks, getPathValue(e, 'taskId'));
    if (index === -1) throw new NotFoundError('Task not found.');
    gantt.tasks[index] = normalizeTask(Object.assign({}, gantt.tasks[index], e.requestInfo().body || {}, { id: gantt.tasks[index].id }));
    return { taskId: gantt.tasks[index].id };
  });
  return e.json(200, task);
}

function handleProjectTaskStatus(e) {
  var task = mutateProjectGantt(e, function (gantt) {
    var index = getTaskIndex(gantt.tasks, getPathValue(e, 'taskId'));
    if (index === -1) throw new NotFoundError('Task not found.');
    var status = asString((e.requestInfo().body || {}).status);
    assertStatus(status, PROJECT_STATUSES, 'task');
    gantt.tasks[index].status = status;
    if (status === 'completed') gantt.tasks[index].progress = 100;
    return { taskId: gantt.tasks[index].id };
  });
  return e.json(200, task);
}

function handleProjectTaskDelete(e) {
  var result = mutateProjectGantt(e, function (gantt) {
    var deleted = getDescendantIds(gantt.tasks, getPathValue(e, 'taskId'));
    gantt.tasks = gantt.tasks.filter(function (task) { return !deleted[task.id]; }).map(function (task) {
      return Object.assign({}, task, { predecessorIds: task.predecessorIds.filter(function (id) { return !deleted[id]; }) });
    });
    return { status: 'deleted', deletedTaskIds: Object.keys(deleted) };
  });
  return e.json(200, result);
}

function handleProjectSubtasks(e) {
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  return e.json(200, { items: listDirectSubtasks(getProjectGantt(record).tasks, getPathValue(e, 'taskId')) });
}

function handleProjectSubtaskCreate(e) {
  var child = mutateProjectGantt(e, function (gantt) {
    var parentIndex = getTaskIndex(gantt.tasks, getPathValue(e, 'taskId'));
    if (parentIndex === -1) throw new NotFoundError('Task not found.');
    var created = normalizeTask(e.requestInfo().body || {}, { indentLevel: gantt.tasks[parentIndex].indentLevel + 1 });
    var index = parentIndex + 1;
    while (index < gantt.tasks.length && gantt.tasks[index].indentLevel > gantt.tasks[parentIndex].indentLevel) index++;
    gantt.tasks.splice(index, 0, created);
    return { taskId: created.id };
  });
  return e.json(201, child);
}

function handleProjectMilestones(e) {
  var record = getProjectOrDeny(e, getPathValue(e, 'projectId'));
  return e.json(200, { items: getProjectGantt(record).tasks.filter(function (task) { return task.milestone; }) });
}

function handleProjectMilestoneCreate(e) {
  var milestone = mutateProjectGantt(e, function (gantt) {
    var created = normalizeTask(e.requestInfo().body || {}, { indentLevel: 0, forceMilestone: true });
    gantt.tasks.push(created);
    return { taskId: created.id };
  });
  return e.json(201, milestone);
}

function projectProgress(record) {
  var gantt = getProjectGantt(record), total = 0, done = 0;
  gantt.tasks.forEach(function (task) {
    var duration = task.milestone ? 0 : Math.max(1, task.durationDays);
    var progress = task.status === 'completed' ? 100 : task.status === 'in-progress' ? (task.progress > 0 ? task.progress : 50) : 0;
    total += duration;
    done += duration * progress / 100;
  });
  return { projectId: record.id, status: getRecordValue(record, 'status'), progress: total ? Math.round(done / total * 100) : 0,
    taskCount: gantt.tasks.length, completedTaskCount: gantt.tasks.filter(function (task) { return task.status === 'completed'; }).length, lastEditedAt: gantt.lastEditedAt };
}

function handleProjectProgress(e) {
  return e.json(200, projectProgress(getProjectOrDeny(e, getPathValue(e, 'projectId'))));
}

function handleProjectProgressPatch(e) {
  var body = e.requestInfo().body || {};
  if (Object.keys(body).some(function (key) { return ['status', 'tasks'].indexOf(key) === -1; })) throw new BadRequestError('Update project status or task progress; overall progress is calculated from tasks.');
  if (!body.status && (!Array.isArray(body.tasks) || body.tasks.length === 0)) throw new BadRequestError('Provide a project status or task progress updates.');
  if (body.tasks !== undefined && !Array.isArray(body.tasks)) throw new BadRequestError('Tasks must be an array.');
  var result;
  e.app.runInTransaction(function (tx) {
    var event = { app: tx, auth: e.auth }, record = getProjectOrDeny(event, getPathValue(e, 'projectId'));
    var gantt = getProjectGantt(record), seen = Object.create(null);
    (body.tasks || []).forEach(function (patch) {
      if (!patch || typeof patch.id !== 'string' || seen[patch.id]) throw new BadRequestError('Provide unique task ids.');
      seen[patch.id] = true;
      if (Object.keys(patch).some(function (key) { return ['id', 'status', 'progress'].indexOf(key) === -1; })) throw new BadRequestError('Only task status and progress can be updated here.');
      if (patch.progress !== undefined && (typeof patch.progress !== 'number' || !Number.isFinite(patch.progress) || patch.progress < 0 || patch.progress > 100)) throw new BadRequestError('Task progress must be a number between 0 and 100.');
      var index = getTaskIndex(gantt.tasks, patch.id);
      if (index === -1) throw new NotFoundError('Task not found.');
      var values = Object.assign({}, patch);
      if (values.progress !== undefined && values.status === undefined) values.status = values.progress === 100 ? 'completed' : values.progress > 0 ? 'in-progress' : 'pending';
      gantt.tasks[index] = normalizeTask(Object.assign({}, gantt.tasks[index], values));
      if (patch.status === 'completed') gantt.tasks[index].progress = 100;
    });
    if (body.status) { assertStatus(body.status, PROJECT_STATUSES, 'project'); record.set('status', body.status); }
    saveProjectGantt(event, record, gantt);
    result = projectProgress(record);
  });
  return e.json(200, result);
}

function handleAllProjectTasks(e) {
  var items = [], projectCount = 0;
  listRecords(e.app, 'projects', '', '-created', 0, 0).forEach(function (record) {
    if (!canAccessProject(e.auth, record)) return;
    projectCount++;
    getProjectGantt(record).tasks.forEach(function (task) { items.push(Object.assign({}, task, { projectId: record.id, projectTitle: getRecordValue(record, 'title') })); });
  });
  return e.json(200, { items: items, totalItems: items.length, projectCount: projectCount });
}

function registerProjectRoutes(routerAdd, appApis) {
  routerAdd('GET', '/api/projects/tasks', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleAllProjectTasks(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());
  routerAdd('GET', '/api/projects/{projectId}/progress', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectProgress(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());
  routerAdd('PATCH', '/api/projects/{projectId}/progress', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectProgressPatch(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());
  routerAdd('GET', '/api/projects', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectList(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/projects', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectCreate(e);
  }, appApis.bodyLimit(0), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/projects/{projectId}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectGet(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('PATCH', '/api/projects/{projectId}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectPatch(e);
  }, appApis.bodyLimit(0), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('PATCH', '/api/projects/{projectId}/status', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectStatus(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/projects/{projectId}/tasks', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectTasks(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/projects/{projectId}/tasks', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectTaskCreate(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('PATCH', '/api/projects/{projectId}/tasks/{taskId}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectTaskPatch(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('PATCH', '/api/projects/{projectId}/tasks/{taskId}/status', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectTaskStatus(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('DELETE', '/api/projects/{projectId}/tasks/{taskId}', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectTaskDelete(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/projects/{projectId}/tasks/{taskId}/subtasks', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectSubtasks(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/projects/{projectId}/tasks/{taskId}/subtasks', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectSubtaskCreate(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('GET', '/api/projects/{projectId}/milestones', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectMilestones(e);
  }, function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());

  routerAdd('POST', '/api/projects/{projectId}/milestones', function (e) {
    return require(__hooks + '/lib/api-manager.js').handleProjectMilestoneCreate(e);
  }, appApis.bodyLimit(16384), function (e) { return require(__hooks + '/lib/access-tokens.js').authenticateProjectRequest(e); }, appApis.requireAuth('users'), appApis.skipSuccessActivityLog());
}

function registerApiManager(routerAdd, appApis) {
  registerNewsletterRoutes(routerAdd, appApis);
  registerProjectRoutes(routerAdd, appApis);
}

module.exports = {
  PROJECT_STATUSES: PROJECT_STATUSES,
  NEWSLETTER_STATUSES: NEWSLETTER_STATUSES,
  normalizeTask: normalizeTask,
  normalizeGantt: normalizeGantt,
  getDescendantIds: getDescendantIds,
  listDirectSubtasks: listDirectSubtasks,
  cleanupTaskReferences: cleanupTaskReferences,
  canCreateNewsletter: canCreateNewsletter,
  canEditNewsletter: canEditNewsletter,
  canDeleteNewsletter: canDeleteNewsletter,
  canReadNewsletter: canReadNewsletter,
  canAccessProject: canAccessProject,
  buildNewsletterPayload: buildNewsletterPayload,
  handleNewsletterRecordUpdateRequest: handleNewsletterRecordUpdateRequest,
  buildProjectPayload: buildProjectPayload,
  handleNewsletterList: handleNewsletterList,
  listPublishedNewsletters: function (e) { return newsletterListData(e, true); },
  handleNewsletterCreate: handleNewsletterCreate,
  handleNewsletterGet: handleNewsletterGet,
  handleNewsletterCover: handleNewsletterCover,
  readableNewsletterText: readableNewsletterText,
  handleNewsletterPatch: handleNewsletterPatch,
  handleNewsletterDelete: handleNewsletterDelete,
  handleNewsletterMakePublic: handleNewsletterMakePublic,
  handleNewsletterMakeDraft: handleNewsletterMakeDraft,
  handleAllProjectTasks: handleAllProjectTasks,
  handleProjectProgress: handleProjectProgress,
  handleProjectProgressPatch: handleProjectProgressPatch,
  handleProjectList: handleProjectList,
  handleProjectCreate: handleProjectCreate,
  handleProjectGet: handleProjectGet,
  handleProjectPatch: handleProjectPatch,
  handleProjectStatus: handleProjectStatus,
  handleProjectTasks: handleProjectTasks,
  handleProjectTaskCreate: handleProjectTaskCreate,
  handleProjectTaskPatch: handleProjectTaskPatch,
  handleProjectTaskStatus: handleProjectTaskStatus,
  handleProjectTaskDelete: handleProjectTaskDelete,
  handleProjectSubtasks: handleProjectSubtasks,
  handleProjectSubtaskCreate: handleProjectSubtaskCreate,
  handleProjectMilestones: handleProjectMilestones,
  handleProjectMilestoneCreate: handleProjectMilestoneCreate,
  registerApiManager: registerApiManager,
};
