// 1. Nightly backup of the recruitment portal into Google Drive.
// 2. Lets the portal keep the files recruits hand in here too (doPost).
// Runs on Google's servers (script.google.com), so no computer has to be on. It can only see Drive files it made itself.
// Set-up steps: RECRUITMENT.md, "Backups" and "Submitted files".
const ADDRESS = 'https://zkybcvyoggrjsyabqtej.supabase.co/functions/v1/backup';
const KEEP = 30; // copies of the data. Uploaded files are copied once and never removed
const WORK_MINUTES = 4.5; // Google stops a run after 6
const FOLDER = 'application/vnd.google-apps.folder';

/** Run once by hand: makes the password, shows it in the log, and starts the nightly job. Safe to run again. */
function setUp() {
  const saved = PropertiesService.getScriptProperties();
  if (!saved.getProperty('PASSWORD')) saved.setProperty('PASSWORD', Utilities.getUuid() + Utilities.getUuid());
  removeTriggers('backUp');
  ScriptApp.newTrigger('backUp').timeBased().everyDays(1).atHour(3).create();
  console.log('BACKUP_PASSWORD for Supabase: ' + saved.getProperty('PASSWORD'));
}

/**
 * The portal's server asks here for a short pass to this Drive (supabase/functions/files). The pass works for about an
 * hour at most and, like this script, only sees files the script or the portal made. Without the password: nothing.
 */
function doPost(e) {
  const answer = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
  const password = PropertiesService.getScriptProperties().getProperty('PASSWORD');
  let given;
  try { given = JSON.parse(e.postData.contents).password; } catch (_) { /* not from the portal */ }
  if (!password || given !== password) return answer({ error: 'Wrong password' });
  return answer({ token: ScriptApp.getOAuthToken(), folder: uploadFolder() });
}

/** Where the files go. Remembered by its id, so it can be renamed or moved in Drive. Made again if someone deletes it. */
function uploadFolder() {
  const saved = PropertiesService.getScriptProperties();
  const lock = LockService.getUserLock(); // not the backup's lock, which can be held for minutes
  lock.waitLock(20000);
  try {
    const id = saved.getProperty('UPLOADS');
    const found = id && UrlFetchApp.fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=trashed`, {
      headers: { authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true,
    });
    if (found && found.getResponseCode() !== 404 && !/"trashed": *true/.test(found.getContentText())) return id;
    const made = JSON.parse(request('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: 'ERA recruit submissions', mimeType: FOLDER }),
      headers: { authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    }).getContentText()).id;
    saved.setProperty('UPLOADS', made);
    return made;
  } finally {
    lock.releaseLock();
  }
}

/** Every night between 3 and 4 am. To test, run it by hand. */
function backUp() { run(true); }

/** Started by the script itself when there were too many new files for one run. */
function copyRemainingFiles() { run(false); }

// If anything here throws, Google emails the owner of the script.
function run(withData) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // another run is still busy
  const stopAt = Date.now() + WORK_MINUTES * 60000;
  removeTriggers('copyRemainingFiles');

  const text = ask({});
  const data = JSON.parse(text);
  if (!data.tables || !data.tables.profiles || !data.files) throw new Error('Supabase sent an incomplete backup');

  const drive = readDrive();
  if (withData) {
    const now = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH.mm');
    drive.save(`era-backup ${now}.json`, drive.root, 'application/json', text);
    drive.inside(drive.root).filter((f) => /^era-backup .*\.json$/.test(f.name))
      .sort((a, b) => (a.name < b.name ? 1 : -1)).slice(KEEP).forEach((f) => drive.trash(f));
  }

  const missing = data.files.filter((path) => !drive.has(path));
  const problems = [];
  let copied = 0;
  for (let i = 0; i < missing.length; i += 50) {
    for (const file of JSON.parse(ask({ files: missing.slice(i, i + 50) }))) {
      if (Date.now() > stopAt) {
        ScriptApp.newTrigger('copyRemainingFiles').timeBased().after(60000).create();
        console.log(`Copied ${copied} files, the rest follows in a minute`);
        return;
      }
      try {
        if (!file.url) throw new Error(file.error);
        const blob = request(file.url, {}).getBlob();
        const at = file.path.lastIndexOf('/');
        drive.save(file.path.slice(at + 1), drive.folder(file.path.slice(0, at)), blob.getContentType(), blob.getBytes());
        copied += 1;
      } catch (e) {
        problems.push(`${file.path}: ${e.message}`); // the others are still copied, and this one is tried again tomorrow
      }
    }
  }
  console.log(`Backup finished. ${data.tables.profiles.length} accounts, ${data.files.length} files, ${copied} of them new`);
  if (problems.length) throw new Error(`${problems.length} files were not copied. ${problems.slice(0, 5).join('; ')}`);
}

function removeTriggers(name) {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === name).forEach((t) => ScriptApp.deleteTrigger(t));
}

function ask(body) {
  const password = PropertiesService.getScriptProperties().getProperty('PASSWORD');
  if (!password) throw new Error('Run setUp first');
  return request(ADDRESS, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body), headers: { 'x-backup-password': password },
  }).getContentText();
}

/** One web request. Tries three times when the other side is busy. */
function request(url, options) {
  for (let attempt = 1; ; attempt += 1) {
    let status = 0, message;
    try {
      const answer = UrlFetchApp.fetch(url, { ...options, muteHttpExceptions: true });
      status = answer.getResponseCode();
      if (status < 300) return answer;
      message = answer.getContentText().slice(0, 200);
    } catch (e) {
      message = e.message; // no connection
    }
    if (attempt === 3 || (status && status !== 429 && status < 500)) {
      throw new Error(`${url.split('?')[0]} answered ${status || 'nothing'}: ${message}`);
    }
    Utilities.sleep(attempt * 5000);
  }
}

/** The backup folder and everything in it. */
function readDrive() {
  const API = 'https://www.googleapis.com/drive/v3/files';
  const google = (url, options) => request(url, {
    ...options, headers: { ...(options || {}).headers, authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
  });
  const send = (url, method, body) => JSON.parse(google(url, {
    method, contentType: 'application/json', payload: JSON.stringify(body),
  }).getContentText());

  const files = [];
  let page = '';
  do {
    const list = JSON.parse(google(`${API}?q=${encodeURIComponent('trashed=false')}&pageSize=1000`
      + `&fields=${encodeURIComponent('nextPageToken,files(id,name,parents,mimeType)')}${page}`).getContentText());
    files.push(...list.files);
    page = list.nextPageToken && `&pageToken=${encodeURIComponent(list.nextPageToken)}`;
  } while (page);

  const key = (name, parent) => `${parent}/${name}`;
  const known = new Map(files.map((f) => [key(f.name, (f.parents || [])[0]), f]));
  const makeFolder = (name, parent) => {
    const f = { ...send(`${API}?fields=id`, 'post', { name, mimeType: FOLDER, ...(parent && { parents: [parent] }) }), name, parents: [parent] };
    known.set(key(name, parent), f);
    return f;
  };

  // Remembered by its id, so the folder can be renamed or moved in Drive.
  const saved = PropertiesService.getScriptProperties();
  let root = saved.getProperty('FOLDER');
  if (!files.some((f) => f.id === root)) {
    root = makeFolder('ERA website backups').id;
    saved.setProperty('FOLDER', root);
  }

  // 'person/task/file.pdf' lives in the folders submissions > person > task.
  const find = (path) => `submissions/${path}`.split('/').reduce((at, name) => at && (known.get(key(name, at)) || {}).id, root);
  return {
    root,
    has: (path) => Boolean(find(path)),
    folder: (path) => `submissions/${path}`.split('/').reduce((at, name) => (known.get(key(name, at)) || makeFolder(name, at)).id, root),
    inside: (folder) => [...known.values()].filter((f) => (f.parents || [])[0] === folder),
    trash: (f) => { send(`${API}/${f.id}`, 'patch', { trashed: true }); known.delete(key(f.name, f.parents[0])); },
    save: (name, parent, type, content) => { // in two steps, which is how Drive takes files over 5 MB
      const start = google('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'post', contentType: 'application/json', payload: JSON.stringify({ name, parents: [parent] }),
        headers: { 'x-upload-content-type': type },
      }).getHeaders();
      const f = JSON.parse(google(start.Location || start.location, { method: 'put', contentType: type, payload: content }).getContentText());
      known.set(key(name, parent), { id: f.id, name, parents: [parent] });
    },
  };
}
