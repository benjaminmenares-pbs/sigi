const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me'

export class GoogleAuthError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

interface TokenResponse {
  access_token: string
  refresh_token?: string
  error?: string
  error_description?: string
}

async function requestToken(params: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      ...params,
    }),
  })
  const data: TokenResponse = await response.json()
  if (!response.ok || data.error) {
    throw new GoogleAuthError(
      data.error ?? 'token_error',
      data.error_description ?? 'Token request failed',
    )
  }
  return data
}

export function exchangeCode(code: string, redirectUri: string) {
  return requestToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
}

export async function refreshAccessToken(refreshToken: string) {
  const data = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken })
  return data.access_token
}

export async function revokeToken(token: string) {
  await fetch(REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
  })
}

export async function gmailGet<T>(path: string, accessToken: string): Promise<T> {
  const response = await fetch(`${GMAIL_API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new GoogleAuthError(`gmail_${response.status}`, await response.text())
  }
  return response.json()
}
