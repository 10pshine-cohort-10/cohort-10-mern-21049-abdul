// @ts-check

const { expect } = require('chai')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const supertest = require('supertest')
const bcrypt = require('bcrypt')
const crypto = require('node:crypto')

const app = require('../src/app')
const User = require('../src/models/User')
const authService = require('../src/services/authService')
const emailService = require('../src/services/emailService')
const registrationLimiter = require('../src/middleware/registrationLimiter')

/** @typedef {{ email: string, token: string }} CapturedEmail */
/** @typedef {Record<string, string | undefined>} SavedEnvironment */
/** @typedef {(email: string, token: string) => Promise<void>} VerificationEmailSender */

/**
 * @template T
 * @param {T} document
 * @returns {NonNullable<T>}
 */
function requireDocument(document) {
  if (document == null) {
    throw new Error('Expected the user record to exist.')
  }
  return document
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function requireString(value) {
  if (typeof value !== 'string') {
    throw new Error('Expected the stored credential to be a string.')
  }
  return value
}

describe('User registration', function () {
  /** @type {import('mongodb-memory-server').MongoMemoryServer} */
  let mongoServer
  /** @type {ReturnType<typeof supertest>} */
  let request
  /** @type {CapturedEmail[]} */
  let deliveredEmails
  /** @type {VerificationEmailSender} */
  let originalSendVerificationEmail
  /** @type {SavedEnvironment} */
  let originalEnvironment

  before(async function () {
    this.timeout(180000)
    mongoServer = await MongoMemoryServer.create()
    await mongoose.connect(mongoServer.getUri())
    await User.init()
    request = supertest(app)

    const environmentKeys = [
      'SMTP_HOST',
      'SMTP_PORT',
      'SMTP_SECURE',
      'SMTP_USER',
      'SMTP_PASS',
      'SMTP_FROM',
      'CLIENT_URL',
    ]
    originalEnvironment = Object.fromEntries(
      environmentKeys.map((key) => [key, process.env[key]]),
    )
    process.env.SMTP_HOST = 'smtp.example.test'
    process.env.SMTP_PORT = '587'
    process.env.SMTP_SECURE = 'false'
    process.env.SMTP_USER = 'test-user'
    process.env.SMTP_PASS = 'test-password'
    process.env.SMTP_FROM = 'NoteNest <no-reply@example.test>'
    process.env.CLIENT_URL = 'http://localhost:5173'

    originalSendVerificationEmail = emailService.sendVerificationEmail
    /** @type {VerificationEmailSender} */
    const captureVerificationEmail = async (email, token) => {
      deliveredEmails.push({ email, token })
    }
    emailService.sendVerificationEmail = captureVerificationEmail
  })

  after(async function () {
    emailService.sendVerificationEmail = originalSendVerificationEmail
    if (originalEnvironment) {
      for (const [key, value] of Object.entries(originalEnvironment)) {
        if (value === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = value
        }
      }
    }
    if (mongoose.connection.readyState) {
      await mongoose.disconnect()
    }
    if (mongoServer) {
      await mongoServer.stop()
    }
  })

  beforeEach(async function () {
    deliveredEmails = []
    await User.deleteMany({})
    registrationLimiter.resetKey('127.0.0.1')
  })

  it('registers an unverified user and sends a verification email', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'User@Example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(202)
    expect(response.body.message).to.include('verification instructions')
    expect(response.body).not.to.have.property('user')
    expect(deliveredEmails).to.have.length(1)
    expect(deliveredEmails[0].email).to.equal('user@example.com')

    const storedUser = requireDocument(
      await User.findOne({ email: 'user@example.com' }).select(
        '+emailVerificationTokenHash +pendingCredentials +pendingCredentials.passwordHash +pendingCredentials.verificationTokenHash',
      ),
    )
    expect(storedUser.emailVerified).to.equal(false)
    expect(storedUser.fullName).to.equal(undefined)
    expect(storedUser.passwordHash).to.equal(undefined)
    const pendingCredentials = requireDocument(storedUser.pendingCredentials)
    const pendingPasswordHash = requireString(pendingCredentials.passwordHash)
    expect(pendingCredentials.fullName).to.equal('Example User')
    expect(pendingPasswordHash).not.to.equal('SecurePassword123')
    expect(
      await bcrypt.compare('SecurePassword123', pendingPasswordHash),
    ).to.equal(true)
    expect(pendingCredentials.verificationTokenHash).to.equal(
      storedUser.emailVerificationTokenHash,
    )
    expect(storedUser.emailVerificationTokenHash).to.equal(
      crypto
        .createHash('sha256')
        .update(deliveredEmails[0].token)
        .digest('hex'),
    )
    expect(storedUser.emailVerificationTokenHash).not.to.equal(
      deliveredEmails[0].token,
    )
  })

  it('rejects missing required fields', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('required')
  })

  it('rejects an invalid email', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'invalid-email',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('email')
  })

  it('rejects mismatched passwords', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'user@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'DifferentPassword123',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('do not match')
  })

  it('rejects passwords shorter than 8 characters', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'user@example.com',
      password: 'Short1',
      confirmPassword: 'Short1',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('at least 8 characters')
  })

  it('rejects a password provided as a number', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'number-password@example.com',
      password: 12345678,
      confirmPassword: '12345678',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('Password must be a string')
  })

  it('rejects a password provided as null', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'null-password@example.com',
      password: null,
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('Password must be a string')
  })

  it('rejects array confirmation passwords', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'array-confirm@example.com',
      password: 'SecurePassword123',
      confirmPassword: ['SecurePassword123'],
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include(
      'Confirm password must be a string',
    )
  })

  it('rejects object confirmation passwords', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'object-confirm@example.com',
      password: 'SecurePassword123',
      confirmPassword: { value: 'SecurePassword123' },
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include(
      'Confirm password must be a string',
    )
  })

  it('rejects a full name provided as a non-string value', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 12345,
      email: 'non-string-name@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('Full name must be a string')
  })

  it('rejects an email provided as a non-string value', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: ['user@example.com'],
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('Email must be a string')
  })

  it('returns HTTP 400 for a malformed JSON request body', async function () {
    const response = await request
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"fullName":')

    expect(response.status).to.equal(400)
    expect(response.body.message).to.equal('Malformed JSON request body.')
  })

  it('rejects a Unicode password exceeding 72 UTF-8 bytes', async function () {
    const password = 'é'.repeat(37)
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'unicode-password@example.com',
      password,
      confirmPassword: password,
    })

    expect(Buffer.byteLength(password, 'utf8')).to.equal(74)
    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('72-byte')
  })

  it("rejects passwords exceeding bcrypt's 72-byte limit", async function () {
    const password = 'a'.repeat(73)
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'user@example.com',
      password,
      confirmPassword: password,
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('72-byte')
  })

  it('returns the same public response for existing and new email addresses', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'Duplicate@Example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    const newAddressResponse = await request
      .post('/api/auth/register')
      .send(registration)

    const existingAddressResponse = await request.post('/api/auth/register').send({
      fullName: 'Another User',
      email: 'duplicate@example.COM',
      password: 'AnotherPassword123',
      confirmPassword: 'AnotherPassword123',
    })

    expect(newAddressResponse.status).to.equal(202)
    expect(existingAddressResponse.status).to.equal(202)
    expect(existingAddressResponse.body).to.deep.equal(newAddressResponse.body)
    expect(existingAddressResponse.body).not.to.have.property('email')
    expect(existingAddressResponse.body).not.to.have.property('user')
    expect(await User.countDocuments({})).to.equal(1)

    const storedUser = requireDocument(
      await User.findOne({
        email: 'duplicate@example.com',
      }).select(
        '+emailVerificationTokenHash +pendingCredentials +pendingCredentials.passwordHash +pendingCredentials.verificationTokenHash',
      ),
    )
    const pendingCredentials = requireDocument(storedUser.pendingCredentials)
    const pendingPasswordHash = requireString(pendingCredentials.passwordHash)
    expect(pendingCredentials.fullName).to.equal('Example User')
    expect(pendingCredentials.verificationTokenHash).to.equal(
      storedUser.emailVerificationTokenHash,
    )
    expect(
      await bcrypt.compare('SecurePassword123', pendingPasswordHash),
    ).to.equal(true)
    expect(
      await bcrypt.compare('AnotherPassword123', pendingPasswordHash),
    ).to.equal(false)
    expect(deliveredEmails).to.have.length(2)

    const staleTokenResponse = await request
      .post('/api/auth/verify-email')
      .send({ token: deliveredEmails[0].token })
    const currentTokenResponse = await request
      .post('/api/auth/verify-email')
      .send({ token: deliveredEmails[1].token })
    expect(staleTokenResponse.status).to.equal(400)
    expect(currentTokenResponse.status).to.equal(200)

    const verifiedUser = requireDocument(
      await User.findOne({ email: 'duplicate@example.com' }).select(
        '+passwordHash',
      ),
    )
    expect(verifiedUser.fullName).to.equal('Example User')
    expect(
      await bcrypt.compare(
        'SecurePassword123',
        requireString(verifiedUser.passwordHash),
      ),
    ).to.equal(true)
    expect(
      await bcrypt.compare(
        'AnotherPassword123',
        requireString(verifiedUser.passwordHash),
      ),
    ).to.equal(false)
  })

  it('returns the same public response for a verified email address', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'verified-duplicate@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    const newAddressResponse = await request
      .post('/api/auth/register')
      .send(registration)
    await request
      .post('/api/auth/verify-email')
      .send({ token: deliveredEmails[0].token })

    const existingAddressResponse = await request
      .post('/api/auth/register')
      .send({
        ...registration,
        fullName: 'Replacement Name',
        password: 'ReplacementPassword123',
        confirmPassword: 'ReplacementPassword123',
      })

    expect(existingAddressResponse.status).to.equal(newAddressResponse.status)
    expect(existingAddressResponse.body).to.deep.equal(newAddressResponse.body)
    expect(deliveredEmails).to.have.length(1)

    const storedUser = requireDocument(
      await User.findOne({
        email: registration.email,
      }).select('+passwordHash'),
    )
    expect(storedUser.fullName).to.equal(registration.fullName)
    expect(
      await bcrypt.compare(
        registration.password,
        requireString(storedUser.passwordHash),
      ),
    ).to.equal(true)
    expect(
      await bcrypt.compare(
        'ReplacementPassword123',
        requireString(storedUser.passwordHash),
      ),
    ).to.equal(false)
  })

  it('returns the generic response when the account is verified during registration', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'concurrent-verification@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    await request.post('/api/auth/register').send(registration)

    const originalUpdateOne = User.updateOne
    const runOriginalUpdateOne = originalUpdateOne.bind(User)
    let verificationInProgress = false
    let verificationCompleted = false
    // @ts-expect-error The wrapper simulates verification completing before the guarded update.
    User.updateOne = async function (filter, update) {
      if (verificationInProgress) {
        return runOriginalUpdateOne(filter, update)
      }

      if (
        !verificationCompleted &&
        typeof filter === 'object' &&
        filter !== null &&
        '_id' in filter &&
        'emailVerified' in filter
      ) {
        verificationCompleted = true
        verificationInProgress = true
        try {
          expect(
            await authService.verifyEmail(deliveredEmails[0].token),
          ).to.equal(true)
        } finally {
          verificationInProgress = false
        }
      }

      return runOriginalUpdateOne(filter, update)
    }

    try {
      const response = await request.post('/api/auth/register').send({
        ...registration,
        fullName: 'Replacement Name',
        password: 'ReplacementPassword123',
        confirmPassword: 'ReplacementPassword123',
      })

      expect(response.status).to.equal(202)
      expect(response.body.message).to.include('verification instructions')
      expect(verificationCompleted).to.equal(true)
      expect(deliveredEmails).to.have.length(1)

      const verifiedUser = requireDocument(
        await User.findOne({ email: registration.email }).select(
          '+passwordHash',
        ),
      )
      expect(verifiedUser.emailVerified).to.equal(true)
      expect(verifiedUser.fullName).to.equal(registration.fullName)
      expect(
        await bcrypt.compare(
          registration.password,
          requireString(verifiedUser.passwordHash),
        ),
      ).to.equal(true)
      expect(
        await bcrypt.compare(
          'ReplacementPassword123',
          requireString(verifiedUser.passwordHash),
        ),
      ).to.equal(false)
    } finally {
      User.updateOne = originalUpdateOne
    }
  })

  it('returns a generic response after a concurrent duplicate-key race', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'race@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    const originalFindOne = User.findOne
    let initialLookups = 0
    /** @type {() => void} */
    let releaseInitialLookups = () => {}
    /** @type {Promise<void>} */
    const initialLookupBarrier = new Promise((resolve) => {
      releaseInitialLookups = resolve
    })

    /** @param {Parameters<typeof User.findOne>[0]} filter */
    const synchronizedFindOne = (filter) => {
      if (
        typeof filter === 'object' &&
        filter !== null &&
        'email' in filter &&
        filter.email === registration.email &&
        initialLookups < 2
      ) {
        initialLookups += 1
        if (initialLookups === 2) {
          releaseInitialLookups()
        }

        return initialLookupBarrier.then(() =>
          originalFindOne.call(User, filter),
        )
      }

      return originalFindOne.call(User, filter)
    }
    // @ts-expect-error The promise wrapper is an awaitable test barrier for User.findOne.
    User.findOne = synchronizedFindOne

    try {
      const responses = await Promise.all([
        request.post('/api/auth/register').send(registration),
        request.post('/api/auth/register').send(registration),
      ])

      expect(initialLookups).to.equal(2)
      expect(responses.every((response) => response.status === 202)).to.equal(
        true,
      )
      expect(
        new Set(responses.map((response) => JSON.stringify(response.body))).size,
      ).to.equal(1)
      expect(deliveredEmails).to.have.length(1)
      expect(
        deliveredEmails.every(
          (deliveredEmail) => deliveredEmail.email === registration.email,
        ),
      ).to.equal(true)
      expect(
        await User.countDocuments({ email: registration.email }),
      ).to.equal(1)
    } finally {
      User.findOne = originalFindOne
    }
  })

  it('stores a bcrypt hash and never returns password fields', async function () {
    const password = 'SecurePassword123'
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'hash@example.com',
      password,
      confirmPassword: password,
    })

    expect(response.status).to.equal(202)
    expect(response.body).not.to.have.property('password')
    expect(response.body).not.to.have.property('passwordHash')
    expect(response.body).not.to.have.property('confirmPassword')

    const storedUser = requireDocument(
      await User.findOne({ email: 'hash@example.com' }).select(
        '+pendingCredentials +pendingCredentials.passwordHash',
      ),
    )
    const pendingCredentials = requireDocument(storedUser.pendingCredentials)
    const pendingPasswordHash = requireString(pendingCredentials.passwordHash)
    expect(pendingPasswordHash).to.be.a('string')
    expect(pendingPasswordHash).not.to.equal(password)
    expect(
      await bcrypt.compare(password, pendingPasswordHash),
    ).to.equal(
      true,
    )
  })

  it('verifies an email with a valid token and consumes the token', async function () {
    await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'verified@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })
    const { token } = deliveredEmails[0]

    const response = await request
      .post('/api/auth/verify-email')
      .send({ token })

    expect(response.status).to.equal(200)
    expect(response.body.message).to.equal('Email address verified.')
    const storedUser = requireDocument(
      await User.findOne({ email: 'verified@example.com' }).select(
        '+passwordHash +pendingCredentials +emailVerificationTokenHash',
      ),
    )
    expect(storedUser.emailVerified).to.equal(true)
    expect(storedUser.fullName).to.equal('Example User')
    expect(
      await bcrypt.compare(
        'SecurePassword123',
        requireString(storedUser.passwordHash),
      ),
    ).to.equal(true)
    expect(storedUser.pendingCredentials).to.equal(undefined)
    expect(storedUser.emailVerificationTokenHash).to.equal(undefined)
  })

  it('rejects invalid and reused verification tokens', async function () {
    await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'reused@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })
    const { token } = deliveredEmails[0]

    const invalidResponse = await request
      .post('/api/auth/verify-email')
      .send({ token: 'not-a-valid-token' })
    const firstUseResponse = await request
      .post('/api/auth/verify-email')
      .send({ token })
    const reusedResponse = await request
      .post('/api/auth/verify-email')
      .send({ token })

    expect(invalidResponse.status).to.equal(400)
    expect(firstUseResponse.status).to.equal(200)
    expect(reusedResponse.status).to.equal(400)
    expect(reusedResponse.body.message).to.equal(
      invalidResponse.body.message,
    )
  })

  it('rejects expired verification tokens', async function () {
    await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'expired@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })
    await User.updateOne(
      { email: 'expired@example.com' },
      { $set: { emailVerificationExpiresAt: new Date(Date.now() - 1000) } },
    )

    const response = await request
      .post('/api/auth/verify-email')
      .send({ token: deliveredEmails[0].token })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.equal(
      'Verification token is invalid or has expired.',
    )
    const storedUser = requireDocument(
      await User.findOne({ email: 'expired@example.com' }),
    )
    expect(storedUser.emailVerified).to.equal(false)
  })

  it('replaces an expired token on registration and verifies with the new token', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'renewed@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    await request.post('/api/auth/register').send(registration)
    const expiredToken = deliveredEmails[0].token

    await User.updateOne(
      { email: registration.email },
      { $set: { emailVerificationExpiresAt: new Date(Date.now() - 1000) } },
    )
    const registrationResponse = await request
      .post('/api/auth/register')
      .send(registration)
    const renewedToken = deliveredEmails[1].token

    const expiredTokenResponse = await request
      .post('/api/auth/verify-email')
      .send({ token: expiredToken })
    const renewedTokenResponse = await request
      .post('/api/auth/verify-email')
      .send({ token: renewedToken })

    expect(registrationResponse.status).to.equal(202)
    expect(deliveredEmails).to.have.length(2)
    expect(renewedToken).not.to.equal(expiredToken)
    expect(expiredTokenResponse.status).to.equal(400)
    expect(renewedTokenResponse.status).to.equal(200)
    const user = requireDocument(
      await User.findOne({ email: registration.email }),
    )
    expect(user.emailVerified).to.equal(true)
  })

  it('allows registration to retry after SMTP delivery fails', async function () {
    const registration = {
      fullName: 'Example User',
      email: 'smtp-retry@example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    }
    const originalSendVerificationEmail = emailService.sendVerificationEmail
    const environmentKeys = [
      'SMTP_HOST',
      'SMTP_PORT',
      'SMTP_SECURE',
      'SMTP_USER',
      'SMTP_PASS',
      'SMTP_FROM',
      'CLIENT_URL',
    ]
    /** @type {SavedEnvironment} */
    const originalEnvironment = Object.fromEntries(
      environmentKeys.map((key) => [key, process.env[key]]),
    )
    let deliveryAttempts = 0

    try {
      /** @type {VerificationEmailSender} */
      const failThenCaptureVerificationEmail = async (email, token) => {
        deliveryAttempts += 1
        if (deliveryAttempts === 1) {
          throw new Error('Test SMTP delivery failure.')
        }
        deliveredEmails.push({ email, token })
      }
      emailService.sendVerificationEmail = failThenCaptureVerificationEmail

      const failedResponse = await request
        .post('/api/auth/register')
        .send(registration)
      const unverifiedUser = requireDocument(
        await User.findOne({
          email: registration.email,
        }).select(
          '+emailVerificationTokenHash +pendingCredentials +pendingCredentials.passwordHash',
        ),
      )

      expect(failedResponse.status).to.equal(500)
      expect(unverifiedUser.emailVerified).to.equal(false)
      expect(unverifiedUser.emailVerificationTokenHash).to.be.a('string')

      const retryResponse = await request
        .post('/api/auth/register')
        .send(registration)
      const verificationResponse = await request
        .post('/api/auth/verify-email')
        .send({ token: deliveredEmails[0].token })

      expect(retryResponse.status).to.equal(202)
      expect(deliveryAttempts).to.equal(2)
      expect(deliveredEmails).to.have.length(1)
      expect(verificationResponse.status).to.equal(200)
    } finally {
      emailService.sendVerificationEmail = originalSendVerificationEmail
      for (const [key, value] of Object.entries(originalEnvironment)) {
        if (value === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = value
        }
      }
    }
  })

  it('fails safely when SMTP is not configured', async function () {
    const smtpHost = process.env.SMTP_HOST
    let response

    try {
      delete process.env.SMTP_HOST

      response = await request.post('/api/auth/register').send({
        fullName: 'Example User',
        email: 'no-smtp@example.com',
        password: 'SecurePassword123',
        confirmPassword: 'SecurePassword123',
      })
    } finally {
      process.env.SMTP_HOST = smtpHost
    }

    expect(response.status).to.equal(503)
    expect(await User.countDocuments({ email: 'no-smtp@example.com' })).to.equal(
      0,
    )
  })

  it('allows requests up to the configured registration limit', async function () {
    const responses = []
    for (let index = 0; index < 5; index += 1) {
      responses.push(
        await request.post('/api/auth/register').send({
          fullName: 'Example User',
          email: `allowed-${index}@example.com`,
          password: 'SecurePassword123',
          confirmPassword: 'SecurePassword123',
        }),
      )
    }

    expect(responses.map((response) => response.status)).to.deep.equal([
      202,
      202,
      202,
      202,
      202,
    ])
  })

  it('limits registration requests after five attempts per window', async function () {
    const responses = []
    for (let index = 0; index < 6; index += 1) {
      responses.push(
        await request.post('/api/auth/register').send({
          fullName: 'Example User',
          email: `limited-${index}@example.com`,
          password: 'SecurePassword123',
          confirmPassword: 'SecurePassword123',
        }),
      )
    }

    expect(responses.slice(0, 5).map((response) => response.status)).to.deep
      .equal([202, 202, 202, 202, 202])
    expect(responses[5].status).to.equal(429)
    expect(await User.countDocuments({})).to.equal(5)
  })

  it('keeps both existing health endpoints working', async function () {
    const healthResponse = await request.get('/api/health')
    const readinessResponse = await request.get('/api/health/ready')

    expect(healthResponse.status).to.equal(200)
    expect(healthResponse.body.status).to.equal('ok')
    expect(readinessResponse.status).to.equal(200)
    expect(readinessResponse.body.status).to.equal('ready')
  })
})
