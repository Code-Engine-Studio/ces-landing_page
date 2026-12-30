// EXAMPLE ONLY: the live copy lives in the Apps Script project, not here.
// Contact form backend for cestudio.ai.
// Deploy: Deploy > Manage deployments > Edit > New version (keeps the same /exec URL).
// First deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".

var TO = "your-inbox@example.com"; // replace with the real inbox in the Apps Script editor
var HOURLY_LIMIT = 20;
var MAX = { name: 200, email: 200, subject: 200, message: 5000 };

// Returns "" when the form is valid, otherwise a short error.
function validate_(p) {
  for (var field in MAX) {
    var value = String(p[field] || "").trim();
    if (!value) return field + "_required";
    if (value.length > MAX[field]) return field + "_too_long";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email).trim())) return "email_invalid";
  return "";
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var p = (e && e.parameter) || {};

  // Hidden field humans never see: a bot filled it. Pretend success so it does not retry.
  if (p.website) return json_({ ok: true });

  var error = validate_(p);
  if (error) return json_({ ok: false, error: error });

  // Reserve the slot before sending so posts that overlap a slow send see the new count.
  // ponytail: posts landing within the same few ms can still share a slot; wrap in LockService if exact counts matter.
  var cache = CacheService.getScriptCache();
  var key = "sent_" + Math.floor(Date.now() / 3600000);
  var count = Number(cache.get(key) || 0);
  if (count >= HOURLY_LIMIT) return json_({ ok: false, error: "rate_limited" });
  cache.put(key, String(count + 1), 3600);

  var name = p.name.trim();
  var email = p.email.trim();
  var subject = p.subject.trim().replace(/[\r\n]+/g, " ");
  try {
    MailApp.sendEmail({
      to: TO,
      replyTo: email,
      name: name.replace(/[\r\n]+/g, " ") + " (via cestudio.ai)", // display name only; the address stays the script owner's
      subject: "[cestudio.ai] " + subject,
      body: "Name: " + name + "\nEmail: " + email + "\nSubject: " + subject + "\n\n" + p.message.trim(),
    });
  } catch (err) {
    return json_({ ok: false, error: "send_failed" });
  }
  return json_({ ok: true });
}
