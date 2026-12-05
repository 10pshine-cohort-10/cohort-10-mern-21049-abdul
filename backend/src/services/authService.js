// @ts-check

const bcrypt = require('bcrypt')
const crypto = require('node:crypto')
const User = require('../models/User')
const emailService = require('./emailService')

/** @typedef {{ _id: import('mongoose').Types.ObjectId, email: string }} VerificationRecipient */
/** @typedef {{ token: string, tokenHash: string, expiresAt: Date }} EmailVerificationToken */

const EMAIL_VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
const REGISTRATION_MESSAGE =
  'If registration is possible for this address, verification instructions will be sent.'

class AuthError extends Error {
  /** @param {number} statusCode @param {string} message */
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

/** @param {unknown} email @returns {string} */
function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

/** @param {string} email @returns {boolean} */
function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** @returns {EmailVerificationToken} */
function createEmailVerificationToken() {
  const token = crypto.randomBytes(32).toString('hex')

  return {
    token,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TOKEN_TTL_MS),
  }
}

/**
 * Persist a token bound to the pending credential set before sending it.
 * Legacy unverified records are moved into the pending set during this update.
 * @param {VerificationRecipient} user
 * @returns {Promise<void>}
 */
async function sendEmailVerification(user) {
  const verification = createEmailVerificationToken()

  const result = await User.updateOne(
    {
      _id: user._id,
      emailVerified: { $ne: true },
      $or: [
        {
          'pendingCredentials.fullName': { $type: 'string' },
          'pendingCredentials.passwordHash': { $type: 'string' },
        },
        {
          fullName: { $type: 'string' },
          passwordHash: { $type: 'string' },
        },
      ],
    },
    [
      {
        $set: {
          pendingCredentials: {
            fullName: {
              $ifNull: ['$pendingCredentials.fullName', '$fullName'],
            },
            passwordHash: {
              $ifNull: [
                '$pendingCredentials.passwordHash',
                '$passwordHash',
              ],
            },
            verificationTokenHash: verification.tokenHash,
          },
          emailVerificationTokenHash: verification.tokenHash,
          emailVerificationExpiresAt: verification.expiresAt,
        },
      },
      { $unset: ['fullName', 'passwordHash'] },
    ],
  )

  if (result.matchedCount !== 1) {
    const currentUser = await User.findById(user._id).select('emailVerified')
    if (currentUser?.emailVerified === true) {
      return
    }

    throw new Error('Pending credentials could not be prepared for verification.')
  }

  await emailService.sendVerificationEmail(user.email, verification.token)
}

/** @param {unknown} body @returns {Promise<{ message: string }>} */
async function registerUser(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AuthError(400, 'Request body must be a valid JSON object.')
  }

  const { fullName, email, password, confirmPassword } =
    /** @type {Record<string, unknown>} */ (body)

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
  const verification = createEmailVerificationToken()

  let user
  try {
    user = await User.create({
      email: normalizedEmail,
      emailVerified: false,
      emailVerificationTokenHash: verification.tokenHash,
      emailVerificationExpiresAt: verification.expiresAt,
      pendingCredentials: {
        fullName: normalizedFullName,
        passwordHash,
        verificationTokenHash: verification.tokenHash,
      },
    })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      return { message: REGISTRATION_MESSAGE }
    }
    throw error
  }

  await emailService.sendVerificationEmail(user.email, verification.token)
  return { message: REGISTRATION_MESSAGE }
}

/**
 * Promote pending credentials only when both stored token hashes match.
 * @param {unknown} token
 * @returns {Promise<boolean>}
 */
async function verifyEmail(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
    return false
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const result = await User.updateOne(
    {
      emailVerificationTokenHash: tokenHash,
      'pendingCredentials.verificationTokenHash': tokenHash,
      'pendingCredentials.fullName': { $type: 'string' },
      'pendingCredentials.passwordHash': { $type: 'string' },
      emailVerificationExpiresAt: {
        $gt: new Date(),
      },
      emailVerified: { $ne: true },
    },
    [
      {
        $set: {
          emailVerified: true,
          fullName: '$pendingCredentials.fullName',
          passwordHash: '$pendingCredentials.passwordHash',
        },
      },
      {
        $unset: [
          'pendingCredentials',
          'emailVerificationTokenHash',
          'emailVerificationExpiresAt',
        ],
      },
    ],
  )

  return result.modifiedCount === 1
}

module.exports = { AuthError, registerUser, verifyEmail }
