const express = require('express')
const {
  getCurrentUser,
  login,
  logout,
  register,
} = require('../controllers/authController')
const authenticateToken = require('../middleware/authenticateToken')

const router = express.Router()

router.post('/register', register)
router.post('/login', login)
router.get('/me', authenticateToken, getCurrentUser)
router.post('/logout', authenticateToken, logout)

module.exports = router
