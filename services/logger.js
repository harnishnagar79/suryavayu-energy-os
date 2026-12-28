// Deliberately omit error messages, SQL, body, headers, OTPs and personal records.
function safeError(label, error) {
  console.error(JSON.stringify({event: label, code: /^[A-Z0-9_]{1,60}$/.test(error?.code || '') ? error.code : 'REQUEST_FAILED', time: new Date().toISOString()}));
}
module.exports = {safeError};
