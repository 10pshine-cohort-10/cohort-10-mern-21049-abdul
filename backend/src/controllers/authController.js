const { registerUser, verifyEmail } = require('../services/authService')

async function register(req, res, next) {
  try {
    const result = await registerUser(req.body)

    res.status(202).json(result)
  } catch (error) {
    next(error)
  }
}

async function verifyEmailAddress(req, res, next) {
  try {
    const verified = await verifyEmail(req.body && req.body.token)
    if (!verified) {
      return res.status(400).json({
        message: 'Verification token is invalid or has expired.',
      })
    }

    return res.status(200).json({ message: 'Email address verified.' })
  } catch (error) {
    next(error)
  }
}

module.exports = { register, verifyEmailAddress }
