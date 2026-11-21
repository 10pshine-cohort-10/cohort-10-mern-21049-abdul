function errorHandler(error, _req, res, _next) {
  if (
    error &&
    (error.type === 'entity.parse.failed' ||
      (error instanceof SyntaxError && error.status === 400))
  ) {
    return res.status(400).json({
      message: 'Malformed JSON request body.',
    })
  }

  if (error && error.statusCode) {
    return res.status(error.statusCode).json({
      message: error.message,
    })
  }

  if (error && error.name === 'ValidationError') {
    const message = Object.values(error.errors)[0]?.message || 'Invalid input.'
    return res.status(400).json({ message })
  }

  return res.status(500).json({
    message: 'An unexpected error occurred.',
  })
}

module.exports = errorHandler
