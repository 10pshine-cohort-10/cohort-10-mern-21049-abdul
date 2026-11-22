const { expect } = require('chai')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const supertest = require('supertest')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

const testJwtSecret =
  'test-only-jwt-secret-with-more-than-thirty-two-characters'
const originalJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = testJwtSecret

const app = require('../src/app')
const User = require('../src/models/User')
const {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_ISSUER,
  getJwtSecret,
} = require('../src/config/auth')

function getSetCookie(response, cookieName) {
  return response.headers['set-cookie'].find((cookie) =>
    cookie.startsWith(`${cookieName}=`),
  )
}

function getCookieValue(setCookieHeader) {
  const cookieValue = setCookieHeader
    .split(';', 1)[0]
    .split('=')
    .slice(1)
    .join('=')
  return decodeURIComponent(cookieValue)
}

function getCookiePair(setCookieHeader) {
  return setCookieHeader.split(';', 1)[0]
}

describe('JWT configuration', function () {
  it('rejects missing, placeholder, and short secrets without disclosing them', function () {
    const invalidSecrets = [
      undefined,
      'replace-with-a-cryptographically-random-secret-at-least-32-characters-long',
      'too-short',
    ]

    for (const secret of invalidSecrets) {
      if (secret === undefined) {
        delete process.env.JWT_SECRET
      } else {
        process.env.JWT_SECRET = secret
      }

      expect(() => getJwtSecret()).to.throw(
        'A strong JWT_SECRET must be configured.',
      )
    }

    process.env.JWT_SECRET = testJwtSecret
    expect(getJwtSecret()).to.equal(testJwtSecret)
  })
})

describe('User registration', function () {
  let mongoServer
  let request

  before(async function () {
    mongoServer = await MongoMemoryServer.create()
    await mongoose.connect(mongoServer.getUri())
    request = supertest(app)
  })

  after(async function () {
    await mongoose.disconnect()
    await mongoServer.stop()
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET
    } else {
      process.env.JWT_SECRET = originalJwtSecret
    }
  })

  beforeEach(async function () {
    await User.deleteMany({})
  })

  it('registers a user successfully', async function () {
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'User@Example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    expect(response.status).to.equal(201)
    expect(response.body.message).to.equal('Registration successful')
    expect(response.body.user).to.include({
      fullName: 'Example User',
      email: 'user@example.com',
    })
    expect(response.body.user.id).to.be.a('string')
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

  it('rejects duplicate normalized email addresses', async function () {
    await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'Duplicate@Example.com',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
    })

    const response = await request.post('/api/auth/register').send({
      fullName: 'Another User',
      email: 'duplicate@example.COM',
      password: 'AnotherPassword123',
      confirmPassword: 'AnotherPassword123',
    })

    expect(response.status).to.equal(409)
    expect(response.body.message).to.include('already exists')
  })

  it('stores a bcrypt hash and never returns password fields', async function () {
    const password = 'SecurePassword123'
    const response = await request.post('/api/auth/register').send({
      fullName: 'Example User',
      email: 'hash@example.com',
      password,
      confirmPassword: password,
    })

    expect(response.status).to.equal(201)
    expect(response.body.user).not.to.have.property('password')
    expect(response.body.user).not.to.have.property('passwordHash')
    expect(response.body).not.to.have.property('token')
    expect(response.body.user).not.to.have.property('confirmPassword')

    const storedUser = await User.findOne({ email: 'hash@example.com' }).select(
      '+passwordHash',
    )
    expect(storedUser.passwordHash).to.be.a('string')
    expect(storedUser.passwordHash).not.to.equal(password)
    expect(await bcrypt.compare(password, storedUser.passwordHash)).to.equal(
      true,
    )
  })

  it('keeps both existing health endpoints working', async function () {
    const healthResponse = await request.get('/api/health')
    const readinessResponse = await request.get('/api/health/ready')

    expect(healthResponse.status).to.equal(200)
    expect(healthResponse.body.status).to.equal('ok')
    expect(readinessResponse.status).to.equal(200)
    expect(readinessResponse.body.status).to.equal('ready')
  })

  async function createLoginUser(email = 'login@example.com') {
    return User.create({
      fullName: 'Login User',
      email,
      passwordHash: await bcrypt.hash('LoginPassword123!', 10),
    })
  }

  it('logs in successfully and verifies the JWT identity and CSRF claim', async function () {
    const user = await createLoginUser()
    const response = await request.post('/api/auth/login').send({
      email: '  LOGIN@EXAMPLE.COM ',
      password: 'LoginPassword123!',
    })

    expect(response.status).to.equal(200)
    expect(response.body.message).to.equal('Login successful')
    expect(response.body.user).to.include({
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
    })
    expect(response.body.user).not.to.have.property('passwordHash')
    expect(response.body).not.to.have.property('token')

    const authCookie = getSetCookie(response, AUTH_COOKIE_NAME)
    const csrfCookie = getSetCookie(response, CSRF_COOKIE_NAME)
    const payload = jwt.verify(getCookieValue(authCookie), testJwtSecret, {
      algorithms: ['HS256'],
      audience: JWT_AUDIENCE,
      issuer: JWT_ISSUER,
    })

    expect(payload.sub).to.equal(user._id.toString())
    expect(payload.exp - payload.iat).to.equal(60 * 60)
    expect(payload.csrfToken).to.equal(getCookieValue(csrfCookie))
  })

  it('returns only public information for the authenticated user', async function () {
    const user = await createLoginUser()
    const loginResponse = await request.post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'LoginPassword123!',
    })
    const authCookie = getSetCookie(loginResponse, AUTH_COOKIE_NAME)

    const response = await request
      .get('/api/auth/me')
      .set('Cookie', getCookiePair(authCookie))

    expect(response.status).to.equal(200)
    expect(response.body.user).to.deep.equal({
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
    })
    expect(response.body).not.to.have.property('token')
    expect(response.body.user).not.to.have.property('passwordHash')
  })

  it('rejects missing, invalid, and expired authentication cookies for the current-user endpoint', async function () {
    const missingCookie = await request.get('/api/auth/me')
    const invalidCookie = await request
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=not-a-jwt`)
    const expiredToken = jwt.sign(
      { sub: new mongoose.Types.ObjectId().toString(), csrfToken: 'test-csrf' },
      testJwtSecret,
      {
        algorithm: 'HS256',
        audience: JWT_AUDIENCE,
        expiresIn: -1,
        issuer: JWT_ISSUER,
      },
    )
    const expiredResponse = await request
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`)

    expect(missingCookie.status).to.equal(401)
    expect(invalidCookie.status).to.equal(401)
    expect(expiredResponse.status).to.equal(401)
    expect(missingCookie.body.message).to.equal(
      'Authentication is required.',
    )
    expect(invalidCookie.body.message).to.equal(missingCookie.body.message)
    expect(expiredResponse.body.message).to.equal(missingCookie.body.message)
  })

  it('returns the same generic error for an incorrect password and unknown email', async function () {
    await createLoginUser()

    const incorrectPassword = await request
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'WrongPassword123!' })
    const unknownEmail = await request
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: 'WrongPassword123!' })

    expect(incorrectPassword.status).to.equal(401)
    expect(unknownEmail.status).to.equal(401)
    expect(incorrectPassword.body.message).to.equal(
      'Invalid email or password.',
    )
    expect(unknownEmail.body.message).to.equal(incorrectPassword.body.message)
  })

  it('rejects missing login credentials', async function () {
    const response = await request.post('/api/auth/login').send({})

    expect(response.status).to.equal(400)
    expect(response.body.message).to.equal('Email and password are required.')
  })

  it("rejects login passwords exceeding bcrypt's 72-byte limit", async function () {
    const response = await request.post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'é'.repeat(37),
    })

    expect(response.status).to.equal(400)
    expect(response.body.message).to.include('72-byte')
  })

  it('sets secure HttpOnly authentication cookie options in production', async function () {
    await createLoginUser()
    const originalNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'

    let response
    try {
      response = await request.post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'LoginPassword123!',
      })
    } finally {
      if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV
      } else {
        process.env.NODE_ENV = originalNodeEnv
      }
    }

    const authCookie = getSetCookie(response, AUTH_COOKIE_NAME)
    const csrfCookie = getSetCookie(response, CSRF_COOKIE_NAME)
    expect(authCookie).to.include('HttpOnly')
    expect(authCookie).to.include('Secure')
    expect(authCookie).to.include('SameSite=Lax')
    expect(authCookie).to.include('Path=/api')
    expect(authCookie).to.include('Max-Age=3600')
    expect(csrfCookie).not.to.include('HttpOnly')
    expect(csrfCookie).to.include('Secure')
    expect(csrfCookie).to.include('SameSite=Lax')
    expect(csrfCookie).to.include('Path=/')
    expect(csrfCookie).to.include('Max-Age=3600')
  })

  it('rejects logout requests without a valid authentication cookie', async function () {
    const missingCookie = await request.post('/api/auth/logout')
    const invalidCookie = await request
      .post('/api/auth/logout')
      .set('Cookie', `${AUTH_COOKIE_NAME}=not-a-jwt`)
    const expiredToken = jwt.sign(
      { sub: new mongoose.Types.ObjectId().toString(), csrfToken: 'test-csrf' },
      testJwtSecret,
      {
        algorithm: 'HS256',
        audience: JWT_AUDIENCE,
        expiresIn: -1,
        issuer: JWT_ISSUER,
      },
    )
    const expiredResponse = await request
      .post('/api/auth/logout')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`)
    const incorrectlySignedToken = jwt.sign(
      { sub: new mongoose.Types.ObjectId().toString(), csrfToken: 'test-csrf' },
      'another-test-secret-that-is-long-enough-to-sign-a-token',
      {
        algorithm: 'HS256',
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
        issuer: JWT_ISSUER,
      },
    )
    const invalidSignatureResponse = await request
      .post('/api/auth/logout')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${incorrectlySignedToken}`)

    expect(missingCookie.status).to.equal(401)
    expect(invalidCookie.status).to.equal(401)
    expect(expiredResponse.status).to.equal(401)
    expect(invalidSignatureResponse.status).to.equal(401)
  })

  it('requires a valid CSRF token for logout', async function () {
    await createLoginUser()
    const loginResponse = await request.post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'LoginPassword123!',
    })
    const authCookie = getSetCookie(loginResponse, AUTH_COOKIE_NAME)
    const csrfCookie = getSetCookie(loginResponse, CSRF_COOKIE_NAME)

    const response = await request
      .post('/api/auth/logout')
      .set('Cookie', getCookiePair(authCookie))
      .set('X-CSRF-Token', 'invalid-csrf-token')

    expect(response.status).to.equal(403)
    expect(response.body.message).to.equal('Invalid CSRF token.')
    expect(csrfCookie).to.exist
  })

  it('clears authentication and CSRF cookies on logout', async function () {
    await createLoginUser()
    const originalNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'

    let loginResponse
    let response
    try {
      loginResponse = await request.post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'LoginPassword123!',
      })
      const authCookie = getSetCookie(loginResponse, AUTH_COOKIE_NAME)
      const csrfCookie = getSetCookie(loginResponse, CSRF_COOKIE_NAME)
      const csrfToken = getCookieValue(csrfCookie)

      response = await request
        .post('/api/auth/logout')
        .set(
          'Cookie',
          `${getCookiePair(authCookie)}; ${getCookiePair(csrfCookie)}`,
        )
        .set('X-CSRF-Token', csrfToken)
    } finally {
      if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV
      } else {
        process.env.NODE_ENV = originalNodeEnv
      }
    }

    expect(response.status).to.equal(200)
    expect(response.body.message).to.equal('Logout successful')
    const issuedAuthCookie = getSetCookie(loginResponse, AUTH_COOKIE_NAME)
    const issuedCsrfCookie = getSetCookie(loginResponse, CSRF_COOKIE_NAME)
    const clearedAuthCookie = getSetCookie(response, AUTH_COOKIE_NAME)
    const clearedCsrfCookie = getSetCookie(response, CSRF_COOKIE_NAME)
    expect(issuedAuthCookie).to.include('HttpOnly')
    expect(issuedAuthCookie).to.include('Secure')
    expect(issuedAuthCookie).to.include('SameSite=Lax')
    expect(issuedAuthCookie).to.include('Path=/api')
    expect(clearedAuthCookie).to.include('HttpOnly')
    expect(clearedAuthCookie).to.include('Secure')
    expect(clearedAuthCookie).to.include('SameSite=Lax')
    expect(clearedAuthCookie).to.include('Path=/api')
    expect(clearedAuthCookie).to.include('Expires=Thu, 01 Jan 1970')
    expect(issuedCsrfCookie).not.to.include('HttpOnly')
    expect(issuedCsrfCookie).to.include('Secure')
    expect(issuedCsrfCookie).to.include('SameSite=Lax')
    expect(issuedCsrfCookie).to.include('Path=/')
    expect(clearedCsrfCookie).not.to.include('HttpOnly')
    expect(clearedCsrfCookie).to.include('Secure')
    expect(clearedCsrfCookie).to.include('SameSite=Lax')
    expect(clearedCsrfCookie).to.include('Path=/')
    expect(clearedCsrfCookie).to.include('Expires=Thu, 01 Jan 1970')
  })
})
