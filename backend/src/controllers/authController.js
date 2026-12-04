// @ts-check

const { registerUser, verifyEmail } = require('../services/authService')

/** @typedef {{ fullName?: unknown, email?: unknown, password?: unknown, confirmPassword?: unknown }} RegistrationRequestBody */
/** @typedef {{ token?: unknown }} VerificationRequestBody */

/**
 * @param {import('express').Request<{}, unknown, RegistrationRequestBody>} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
async function register(req, res, next) {
  try {
    const result = await registerUser(req.body)

    res.status(202).json(result)
  } catch (error) {
    next(error)
  }
}

/**
 * @param {import('express').Request<{}, unknown, VerificationRequestBody>} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
async function verifyEmailAddress(req, res, next) {
  try {
    const verified = await verifyEmail(req.body && req.body.token)
    if (!verified) {
      res.status(400).json({
        message: 'Verification token is invalid or has expired.',
      })
      return
    }

    res.status(200).json({ message: 'Email address verified.' })
  } catch (error) {
    next(error)
  }
}

module.exports = { register, verifyEmailAddress }
