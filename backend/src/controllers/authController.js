const { registerUser } = require('../services/authService')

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

module.exports = { register }
