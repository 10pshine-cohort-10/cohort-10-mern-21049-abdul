const AUTH_COOKIE_NAME = 'notenest_auth'
const CSRF_COOKIE_NAME = 'notenest_csrf'
const JWT_EXPIRES_IN = '1h'
const JWT_EXPIRES_IN_MS = 60 * 60 * 1000
const JWT_ISSUER = 'notenest-api'
const JWT_AUDIENCE = 'notenest-client'

function getJwtSecret() {
  const { JWT_SECRET } = process.env

  if (
    typeof JWT_SECRET !== 'string' ||
    JWT_SECRET.trim() !== JWT_SECRET ||
    JWT_SECRET.length < 32 ||
    JWT_SECRET.startsWith('replace-with-')
  ) {
    throw new Error('A strong JWT_SECRET must be configured.')
  }

  return JWT_SECRET
}

function getCookieSecurityOptions() {
  return {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  }
}

function getAuthCookieOptions() {
  return {
    ...getCookieSecurityOptions(),
    httpOnly: true,
    maxAge: JWT_EXPIRES_IN_MS,
    path: '/api',
  }
}

function getCsrfCookieOptions() {
  return {
    ...getCookieSecurityOptions(),
    httpOnly: false,
    maxAge: JWT_EXPIRES_IN_MS,
    path: '/',
  }
}

function getClearAuthCookieOptions() {
  const { secure, sameSite } = getCookieSecurityOptions()
  return { secure, sameSite, httpOnly: true, path: '/api' }
}

function getClearCsrfCookieOptions() {
  const { secure, sameSite } = getCookieSecurityOptions()
  return { secure, sameSite, httpOnly: false, path: '/' }
}

module.exports = {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_EXPIRES_IN,
  JWT_ISSUER,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  getClearCsrfCookieOptions,
  getCsrfCookieOptions,
  getJwtSecret,
}
