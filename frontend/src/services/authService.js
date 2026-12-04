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

  let result

  try {
    result = await response.json()
  } catch {
    throw new Error('The server returned an unexpected response.')
  }

  if (!response.ok) {
    throw new Error(result.message || 'Email verification could not be completed.')
  }

  return result
}
