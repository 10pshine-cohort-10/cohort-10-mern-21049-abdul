/** @typedef {{ message: string }} ApiMessageResponse */
/** @typedef {ApiMessageResponse} VerifyEmailResponse */

/**
 * @param {unknown} value
 * @returns {value is ApiMessageResponse}
 */
function hasMessage(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string'
  )
}

/**
 * @param {{ fullName: string, email: string, password: string, confirmPassword: string }} registrationData
 * @returns {Promise<ApiMessageResponse>}
 */
export async function registerUser(registrationData) {
  let response

  try {
    response = await fetch('/api/auth/register', {
      method: 'POST',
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

  /** @type {unknown} */
  let result

  try {
    result = /** @type {unknown} */ (await response.json())
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!hasMessage(result)) {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    const error = Object.assign(
      new Error(result.message || 'Registration could not be completed.'),
      { status: response.status },
    )
    throw error
  }

  return result
}

/**
 * @param {string} token
 * @returns {Promise<VerifyEmailResponse>}
 */
export async function verifyEmail(token) {
  let response

  try {
    response = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token }),
    })
  } catch {
    throw new Error(
      'Unable to reach NoteNest. Check your connection and try again.',
    )
  }

  /** @type {unknown} */
  let result

  try {
    result = /** @type {unknown} */ (await response.json())
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!hasMessage(result)) {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    throw new Error(
      result.message || 'Email verification could not be completed.',
    )
  }

  return result
}
