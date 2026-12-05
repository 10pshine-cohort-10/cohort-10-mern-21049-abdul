const express = require('express')
const {
  register,
  verifyEmailAddress,
} = require('../controllers/authController')
const registrationLimiter = require('../middleware/registrationLimiter')

const router = express.Router()

router.post('/register', registrationLimiter, register)
router.post('/verify-email', verifyEmailAddress)

module.exports = router
