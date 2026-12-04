export async function registerUser(registrationData) {
  let response

  try {
    response = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(registrationData),
    })
  } catch {
    throw new Error(
      'Unable to reach NoteNest. Check your connection and try again.',
    )
  }

  let result

  try {
    result = await response.json()
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    const error = new Error(
      result.message || 'Registration could not be completed.',
    )
    error.status = response.status
    throw error
  }

  return result
}

const validEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidUser(user) {
  return (
    user !== null &&
    typeof user === 'object' &&
    !Array.isArray(user) &&
    typeof user.id === 'string' &&
    Boolean(user.id.trim()) &&
    typeof user.fullName === 'string' &&
    Boolean(user.fullName.trim()) &&
    typeof user.email === 'string' &&
    user.email.trim() === user.email &&
    validEmailPattern.test(user.email)
  )
}

function getPublicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
  }
}

function getErrorMessage(result, fallback) {
  return result &&
    typeof result === 'object' &&
    typeof result.message === 'string' &&
    result.message.trim()
    ? result.message
    : fallback
}

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('notenest_csrf='))

  return csrfCookie
    ? decodeURIComponent(csrfCookie.slice('notenest_csrf='.length))
    : ''
}

export async function loginUser(loginData) {
  let response

  try {
    response = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(loginData),
    })
  } catch {
    throw new Error(
      'Unable to reach NoteNest. Check your connection and try again.',
    )
  }

  let result

  try {
    result = await response.json()
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    const error = new Error(
      getErrorMessage(result, 'Login could not be completed.'),
    )
    error.status = response.status
    throw error
  }

  if (!result || !isValidUser(result.user)) {
    throw new Error(
      'The server returned an incomplete login response. Please try again.',
    )
  }

  return { user: getPublicUser(result.user) }
}

export async function getCurrentUser() {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10000)

  try {
    let response

    try {
      response = await fetch('/api/auth/me', {
        credentials: 'include',
        signal: controller.signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(
          'Checking your session timed out. You can try logging in.',
        )
      }

      throw new Error(
        'Unable to reach NoteNest. Check your connection and try again.',
      )
    }

    if (response.status === 401) {
      return null
    }

    let result

    try {
      result = await response.json()
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(
          'Checking your session timed out. You can try logging in.',
        )
      }

      throw new Error('The server returned an unexpected response.')
    }

    if (!response.ok) {
      throw new Error(
        getErrorMessage(result, 'Unable to verify your session.'),
      )
    }

    if (!result || !isValidUser(result.user)) {
      throw new Error(
        'The server returned an incomplete session response.',
      )
    }

    return getPublicUser(result.user)
  } finally {
    clearTimeout(timeoutId)
  }
}

export async function logoutUser() {
  const csrfToken = getCsrfToken()
  if (!csrfToken) {
    throw new Error('Unable to verify this request. Please log in again.')
  }

  let response

  try {
    response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    })
  } catch {
    throw new Error(
      'Unable to reach NoteNest. Check your connection and try again.',
    )
  }

  let result

  try {
    result = await response.json()
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    const error = new Error(
      getErrorMessage(result, 'Logout could not be completed.'),
    )
    error.status = response.status
    throw error
  }

  return result
}
