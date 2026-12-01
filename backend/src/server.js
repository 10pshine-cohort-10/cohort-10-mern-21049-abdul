// @ts-check

require('dotenv').config()

const app = require('./app')
const connectDatabase = require('./config/database')
const User = require('./models/User')

const port = process.env.PORT || 5000

/** @returns {Promise<void>} */
async function startServer() {
  try {
    await connectDatabase()
    await User.init()
  } catch (error) {
    console.error(
      'Database initialization failed. The NoteNest API server will not start.',
      error,
    )
    process.exit(1)
  }

  app.listen(
    port,
    () => {
      console.log(`NoteNest API is listening on port ${port}`)
    },
  )
}

if (require.main === module) {
  startServer()
}

module.exports = startServer
