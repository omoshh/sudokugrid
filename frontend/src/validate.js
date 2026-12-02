// Client-side checks that mirror the API's schema rules (app/schemas.py).
export function validateAccount({ username, email, password, confirm }, { passwordRequired = true } = {}) {
  const e = {}
  if (username !== undefined && !/^[A-Za-z0-9_]{3,32}$/.test(username.trim())) e.username = 'Use 3 to 32 letters, digits or _'
  if (email !== undefined && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) e.email = 'Enter an email like name@example.com'
  if (password || passwordRequired) {
    if (password.length < 8) e.password = 'Use at least 8 characters'
    else if (password.length > 72) e.password = 'Use at most 72 characters'
    if (confirm !== password) e.confirm = 'The passwords do not match'
  }
  return e
}
