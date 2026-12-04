const {
  getAuthenticatedUser,
  registerUser,
  loginUser,
} = require('../services/authService')
const {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  getClearCsrfCookieOptions,
  getCsrfCookieOptions,
} = require('../config/auth')

async function register(req, res, next) {
  try {
    const user = await registerUser(req.body)

    res.status(201).json({
      message: 'Registration successful',
      user,
    })
  } catch (error) {
    next(error)
  }
}

async function login(req, res, next) {
  try {
    const { token, csrfToken, user } = await loginUser(req.body)

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions())
    res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions())
    res.status(200).json({
      message: 'Login successful',
      user,
    })
  } catch (error) {
    next(error)
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const user = await getAuthenticatedUser(req.auth.userId)
    res.status(200).json({ user })
  } catch (error) {
    next(error)
  }
}

function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions())
  res.clearCookie(CSRF_COOKIE_NAME, getClearCsrfCookieOptions())
  res.status(200).json({ message: 'Logout successful' })
}

module.exports = { getCurrentUser, login, logout, register }
