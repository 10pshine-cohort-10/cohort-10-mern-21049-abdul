const { expect } = require('chai')

const app = require('../src/app')
const User = require('../src/models/User')

describe('Server startup', function () {
  it('waits for User indexes to initialize before listening', async function () {
    const databaseModulePath = require.resolve('../src/config/database')
    const originalConnectDatabase = require(databaseModulePath)
    const serverModulePath = require.resolve('../src/server')
    const originalServerModule = require.cache[serverModulePath]
    const originalListen = app.listen
    const originalUserInit = User.init
    let resolveUserInit
    let resolveUserInitStarted
    let startup
    let listenCalled = false

    const userInitStarted = new Promise((resolve) => {
      resolveUserInitStarted = resolve
    })
    const pendingUserInit = new Promise((resolve) => {
      resolveUserInit = resolve
    })

    try {
      require.cache[databaseModulePath].exports = async function () {}
      app.listen = function () {
        listenCalled = true
      }
      User.init = function () {
        resolveUserInitStarted()
        return pendingUserInit
      }

      delete require.cache[serverModulePath]

      const startServer = require('../src/server')
      startup = startServer()

      await userInitStarted
      expect(listenCalled).to.equal(false)

      resolveUserInit()
      await startup
      expect(listenCalled).to.equal(true)
    } finally {
      resolveUserInit()

      if (startup) {
        try {
          await startup
        } catch {
          // Keep cleanup from replacing an assertion failure in the test body.
        }
      }

      app.listen = originalListen
      User.init = originalUserInit
      require.cache[databaseModulePath].exports = originalConnectDatabase
      if (originalServerModule) {
        require.cache[serverModulePath] = originalServerModule
      } else {
        delete require.cache[serverModulePath]
      }
    }
  })
})
