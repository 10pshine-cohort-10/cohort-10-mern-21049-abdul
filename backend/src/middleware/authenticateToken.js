const jwt = require('jsonwebtoken')
const { timingSafeEqual } = require('node:crypto')
const {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_ISSUER,
  getJwtSecret,
} = require('../config/auth')

function tokensMatch(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') {
    return false
  }

  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  )
}

function authenticateToken(req, res, next) {
  const token = req.cookies && req.cookies[AUTH_COOKIE_NAME]

  if (!token) {
    return res.status(401).json({ message: 'Authentication is required.' })
  }

  let secret
  try {
    secret = getJwtSecret()
  } catch (error) {
    return next(error)
  }

  let payload
  try {
    payload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      audience: JWT_AUDIENCE,
      issuer: JWT_ISSUER,
    })
  } catch (_error) {
    return res.status(401).json({ message: 'Authentication is required.' })
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    typeof payload.csrfToken !== 'string'
  ) {
    return res.status(401).json({ message: 'Authentication is required.' })
  }

  req.auth = { userId: payload.sub }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const cookieToken = req.cookies[CSRF_COOKIE_NAME]
    const headerToken = req.get('X-CSRF-Token')

    if (
      !tokensMatch(cookieToken, headerToken) ||
      !tokensMatch(payload.csrfToken, headerToken)
    ) {
      return res.status(403).json({ message: 'Invalid CSRF token.' })
    }
  }

  return next()
}

module.exports = authenticateToken
