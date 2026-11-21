const { expect } = require('chai')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const supertest = require('supertest')
const bcrypt = require('bcrypt')

const app = require('../src/app')
const User = require('../src/models/User')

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
})
