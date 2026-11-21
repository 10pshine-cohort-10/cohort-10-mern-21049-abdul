const bcrypt = require('bcrypt')
const User = require('../models/User')

class AuthError extends Error {
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

async function registerUser(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AuthError(400, 'Request body must be a valid JSON object.')
  }

  const { fullName, email, password, confirmPassword } = body

  if (typeof fullName !== 'string') {
    throw new AuthError(400, 'Full name must be a string.')
  }

  if (typeof email !== 'string') {
    throw new AuthError(400, 'Email must be a string.')
  }

  if (typeof password !== 'string') {
    throw new AuthError(400, 'Password must be a string.')
  }

  if (typeof confirmPassword !== 'string') {
    throw new AuthError(400, 'Confirm password must be a string.')
  }

  const normalizedFullName = fullName.trim()
  const normalizedEmail = normalizeEmail(email)

  if (!normalizedFullName || !normalizedEmail || !password || !confirmPassword) {
    throw new AuthError(
      400,
      'Full name, email, password, and confirm password are required.',
    )
  }

  if (normalizedFullName.length < 2 || normalizedFullName.length > 100) {
    throw new AuthError(
      400,
      'Full name must be between 2 and 100 characters.',
    )
  }

  if (!validateEmail(normalizedEmail)) {
    throw new AuthError(400, 'Invalid email format.')
  }

  if (password.length < 8) {
    throw new AuthError(400, 'Password must be at least 8 characters.')
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new AuthError(
      400,
      'Password must not exceed bcrypt\'s 72-byte limit.',
    )
  }

  if (password !== confirmPassword) {
    throw new AuthError(400, 'Password and confirm password do not match.')
  }

  const existingUser = await User.findOne({ email: normalizedEmail })
  if (existingUser) {
    throw new AuthError(409, 'An account with this email already exists.')
  }

  const passwordHash = await bcrypt.hash(password, 10)

  try {
    const user = await User.create({
      fullName: normalizedFullName,
      email: normalizedEmail,
      passwordHash,
    })

    return {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
    }
  } catch (error) {
    if (error && error.code === 11000) {
      throw new AuthError(409, 'An account with this email already exists.')
    }
    throw error
  }
}

module.exports = { AuthError, registerUser }
