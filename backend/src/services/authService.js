const bcrypt = require('bcrypt')
const crypto = require('node:crypto')
const User = require('../models/User')
const emailService = require('./emailService')

const EMAIL_VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
const REGISTRATION_MESSAGE =
  'If registration is possible for this address, verification instructions will be sent.'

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

function createEmailVerificationToken() {
  const token = crypto.randomBytes(32).toString('hex')

  return {
    token,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TOKEN_TTL_MS),
  }
}

async function sendEmailVerification(user) {
  const verification = createEmailVerificationToken()

  user.emailVerificationTokenHash = verification.tokenHash
  user.emailVerificationExpiresAt = verification.expiresAt
  await user.save()
  await emailService.sendVerificationEmail(user.email, verification.token)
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

  if (!emailService.isConfigured()) {
    throw new AuthError(
      503,
      'Email verification is not configured. Contact the administrator.',
    )
  }

  const existingUser = await User.findOne({ email: normalizedEmail })
  if (existingUser) {
    if (!existingUser.emailVerified) {
      await sendEmailVerification(existingUser)
    }

    return { message: REGISTRATION_MESSAGE }
  }

  const passwordHash = await bcrypt.hash(password, 10)

  let user
  try {
    user = await User.create({
      fullName: normalizedFullName,
      email: normalizedEmail,
      passwordHash,
    })
  } catch (error) {
    if (error && error.code === 11000) {
      return { message: REGISTRATION_MESSAGE }
    }
    throw error
  }

  await sendEmailVerification(user)
  return { message: REGISTRATION_MESSAGE }
}

async function verifyEmail(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
    return false
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const user = await User.findOneAndUpdate(
    {
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: {
        $gt: new Date(),
      },
      emailVerified: false,
    },
    {
      $set: { emailVerified: true },
      $unset: {
        emailVerificationTokenHash: 1,
        emailVerificationExpiresAt: 1,
      },
    },
    { new: true },
  )

  return Boolean(user)
}

module.exports = { AuthError, registerUser, verifyEmail }
