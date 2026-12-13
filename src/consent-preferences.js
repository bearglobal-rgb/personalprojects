// Retire the former essential-only preference on entry to any page.
try {
  localStorage.removeItem('swan-academy:consent:v1');
} catch {
  // Storage may be blocked. No site functionality depends on this record.
}
