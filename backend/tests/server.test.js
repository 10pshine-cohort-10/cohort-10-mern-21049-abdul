// @ts-check

const { expect } = require('chai')
const { createServer } = require('node:http')

const app = require('../src/app')
const User = require('../src/models/User')

/** @typedef {Awaited<ReturnType<typeof User.init>>} UserInitResult */

describe('Server startup', function () {
  it('waits for User indexes to initialize before listening', async function () {
    const databaseModulePath = require.resolve('../src/config/database')
    /** @type {typeof import('../src/config/database')} */
    const originalConnectDatabase = require(databaseModulePath)
    const originalJwtSecret = process.env.JWT_SECRET
    const serverModulePath = require.resolve('../src/server')
    /** @type {NodeModule | undefined} */
    const originalServerModule = require.cache[serverModulePath]
    /** @type {NodeModule | undefined} */
    const databaseModule = require.cache[databaseModulePath]
    if (!databaseModule) {
      throw new Error('Database module was not loaded.')
    }

    /** @type {typeof app.listen} */
    const originalListen = app.listen
    /** @type {typeof User.init} */
    const originalUserInit = User.init
    /** @type {((value: UserInitResult) => void) | undefined} */
    let resolveUserInit
    /** @type {(() => void) | undefined} */
    let resolveUserInitStarted
    /** @type {Promise<void> | undefined} */
    let startup
    /** @type {boolean} */
    let listenCalled = false

    /** @type {Promise<void>} */
    const userInitStarted = new Promise((resolve) => {
      resolveUserInitStarted = () => resolve()
    })
    /** @type {Promise<UserInitResult>} */
    const pendingUserInit = new Promise((resolve) => {
      resolveUserInit = (value) => resolve(value)
    })
    const userInitResult = User.hydrate({
      fullName: 'Example User',
      email: 'example@example.com',
      passwordHash: 'hash',
    })
    /** @type {typeof import('../src/config/database')} */
    const mockConnectDatabase = async function () {}
    /** @type {(...args: unknown[]) => import('node:http').Server} */
    const mockListen = function (..._args) {
      listenCalled = true
      return createServer()
    }
    /** @type {typeof User.init} */
    const mockUserInit = function () {
      if (resolveUserInitStarted) {
        resolveUserInitStarted()
      }
      return pendingUserInit
    }

    try {
      process.env.JWT_SECRET =
        'test-only-jwt-secret-with-more-than-thirty-two-characters'
      databaseModule.exports = mockConnectDatabase
      app.listen = mockListen
      User.init = mockUserInit

      delete require.cache[serverModulePath]

      const startServer = require('../src/server')
      startup = startServer()

      await userInitStarted
      expect(listenCalled).to.equal(false)

      if (resolveUserInit) {
        resolveUserInit(userInitResult)
      }
      await startup
      expect(listenCalled).to.equal(true)
    } finally {
      if (resolveUserInit) {
        resolveUserInit(userInitResult)
      }

      if (startup) {
        try {
          await startup
        } catch {
          // Keep cleanup from replacing an assertion failure in the test body.
        }
      }

      app.listen = originalListen
      User.init = originalUserInit
      databaseModule.exports = originalConnectDatabase
      if (originalJwtSecret === undefined) {
        delete process.env.JWT_SECRET
      } else {
        process.env.JWT_SECRET = originalJwtSecret
      }
      if (originalServerModule) {
        require.cache[serverModulePath] = originalServerModule
      } else {
        delete require.cache[serverModulePath]
      }
    }
  })
})
