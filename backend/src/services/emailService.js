// @ts-check

const nodemailer = require('nodemailer')

/** @returns {boolean} */
function isConfigured() {
  if (
    !process.env.SMTP_HOST ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS ||
    !process.env.SMTP_FROM ||
    !process.env.CLIENT_URL
  ) {
    return false
  }

  const port = Number(process.env.SMTP_PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return false
  }

  try {
    const clientUrl = new URL(process.env.CLIENT_URL)
    return clientUrl.protocol === 'http:' || clientUrl.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * @param {string} email
 * @param {string} token
 * @returns {Promise<void>}
 */
async function sendVerificationEmail(email, token) {
  if (
    !isConfigured() ||
    !process.env.SMTP_HOST ||
    !process.env.SMTP_PORT ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS ||
    !process.env.SMTP_FROM ||
    !process.env.CLIENT_URL
  ) {
    throw new Error('SMTP settings are incomplete.')
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  })

  const verificationUrl = new URL('/verify-email', process.env.CLIENT_URL)
  verificationUrl.hash = new URLSearchParams({ token }).toString()

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: 'Verify your NoteNest email address',
    text: `Verify your NoteNest email address by visiting: ${verificationUrl.toString()}`,
  })
}

module.exports = { isConfigured, sendVerificationEmail }
