import { cookies } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'
import { db } from './db'
import bcrypt from 'bcryptjs'
import { randomBytes, scryptSync } from 'crypto'

const SECRET_KEY = process.env.JWT_SECRET || 'persona-secret-key-change-in-production'
const key = new TextEncoder().encode(SECRET_KEY)

export interface SessionUser {
  id: string
  email: string | null
  username: string
  avatarUrl: string | null
  role: string // user, mod, admin, owner
  securityVerified?: boolean  // Whether security key was verified this session
}

export interface StoredAccount {
  token: string
  user: SessionUser
}

export interface AccountsStore {
  accounts: Record<string, StoredAccount>
  activeAccountId: string | null
}

// Generate a secure random security key (16 characters, alphanumeric)
export function generateSecurityKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'  // Removed confusing chars like I, O, 0, 1
  let key = ''
  const randomBytesBuffer = randomBytes(16)
  for (let i = 0; i < 16; i++) {
    key += chars[randomBytesBuffer[i] % chars.length]
  }
  // Format as XXXX-XXXX-XXXX-XXXX for readability
  return `${key.slice(0, 4)}-${key.slice(4, 8)}-${key.slice(8, 12)}-${key.slice(12, 16)}`
}

// Hash security key for storage
export function hashSecurityKey(securityKey: string): string {
  return scryptSync(securityKey, 'security-key-salt', 64).toString('hex')
}

// Verify security key
export function verifySecurityKey(securityKey: string, hashedKey: string): boolean {
  const hashedInput = scryptSync(securityKey, 'security-key-salt', 64).toString('hex')
  return hashedInput === hashedKey
}

// Hash password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

// Verify password
export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword)
}

// Create session token
export async function createSession(user: SessionUser): Promise<string> {
  const token = await new SignJWT({ user })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d') // Session expires in 7 days
    .sign(key)
  
  return token
}

// Verify session token
export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, key)
    return payload.user as SessionUser
  } catch {
    return null
  }
}

// Get current session from cookies
export async function getSession(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('session')?.value
    
    if (!token) {
      return null
    }
    
    return verifySession(token)
  } catch (error) {
    console.error('[Auth] getSession error:', error)
    return null
  }
}

// Get session with fresh role from database (for admin checks)
export async function getSessionWithFreshRole(): Promise<SessionUser | null> {
  try {
    const sessionUser = await getSession()
    if (!sessionUser) return null
    
    // Fetch fresh role from database
    const dbUser = await db.user.findUnique({
      where: { id: sessionUser.id },
      select: { role: true }
    })
    
    if (!dbUser) return null
    
    // Return session with updated role
    return {
      ...sessionUser,
      role: dbUser.role
    }
  } catch (error) {
    console.error('[Auth] getSessionWithFreshRole error:', error)
    return null
  }
}

// Set session cookie (active session)
export async function setSessionCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set('session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
}

// Clear session cookie
export async function clearSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete('session')
}

// ==================== MULTI-ACCOUNT FUNCTIONS ====================

// Get all stored accounts from cookie
export async function getAccountsStore(): Promise<AccountsStore> {
  try {
    const cookieStore = await cookies()
    const accountsJson = cookieStore.get('accounts')?.value
    
    if (!accountsJson) {
      return { accounts: {}, activeAccountId: null }
    }
    
    return JSON.parse(accountsJson)
  } catch (error) {
    console.error('[Auth] getAccountsStore error:', error)
    return { accounts: {}, activeAccountId: null }
  }
}

// Set accounts cookie
export async function setAccountsCookie(store: AccountsStore) {
  const cookieStore = await cookies()
  cookieStore.set('accounts', JSON.stringify(store), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 days (longer for multi-account)
    path: '/',
  })
}

// Clear accounts cookie
export async function clearAccountsCookie() {
  const cookieStore = await cookies()
  cookieStore.delete('accounts')
}

// Add account to store (and set as active if first account)
export async function addAccountToStore(user: SessionUser, token: string): Promise<AccountsStore> {
  const store = await getAccountsStore()
  
  // Add or update the account
  store.accounts[user.id] = { token, user }
  
  // If this is the first account or no active account, set as active
  if (!store.activeAccountId || !store.accounts[store.activeAccountId]) {
    store.activeAccountId = user.id
  }
  
  // Save the store
  await setAccountsCookie(store)
  
  // Set as active session
  await setSessionCookie(token)
  
  return store
}

// Switch to a different account
export async function switchToAccount(userId: string): Promise<SessionUser | null> {
  const store = await getAccountsStore()
  
  const account = store.accounts[userId]
  if (!account) {
    return null
  }
  
  // Verify the token is still valid
  const user = await verifySession(account.token)
  if (!user) {
    // Token expired, remove this account
    delete store.accounts[userId]
    await setAccountsCookie(store)
    return null
  }
  
  // Set as active
  store.activeAccountId = userId
  await setAccountsCookie(store)
  await setSessionCookie(account.token)
  
  return user
}

// Remove an account from store
export async function removeAccountFromStore(userId: string): Promise<{ success: boolean; switchedTo: SessionUser | null }> {
  const store = await getAccountsStore()
  
  if (!store.accounts[userId]) {
    return { success: false, switchedTo: null }
  }
  
  delete store.accounts[userId]
  
  // If we removed the active account, switch to another one
  let switchedTo: SessionUser | null = null
  
  if (store.activeAccountId === userId) {
    const remainingIds = Object.keys(store.accounts)
    
    if (remainingIds.length > 0) {
      // Switch to the first remaining account
      const newActiveId = remainingIds[0]
      store.activeAccountId = newActiveId
      switchedTo = await verifySession(store.accounts[newActiveId].token)
      
      if (switchedTo) {
        await setSessionCookie(store.accounts[newActiveId].token)
      }
    } else {
      store.activeAccountId = null
      await clearSessionCookie()
    }
  }
  
  await setAccountsCookie(store)
  
  return { success: true, switchedTo }
}

// Get all accounts (for account switcher UI)
export async function getAllAccounts(): Promise<{ accounts: StoredAccount[]; activeAccountId: string | null }> {
  const store = await getAccountsStore()
  const accounts = Object.values(store.accounts)
  
  // Filter out expired accounts
  const validAccounts: StoredAccount[] = []
  let needsUpdate = false
  
  for (const account of accounts) {
    const user = await verifySession(account.token)
    if (user) {
      validAccounts.push(account)
    } else {
      delete store.accounts[account.user.id]
      needsUpdate = true
    }
  }
  
  if (needsUpdate) {
    await setAccountsCookie(store)
  }
  
  return { accounts: validAccounts, activeAccountId: store.activeAccountId }
}

// ==================== USER AUTH FUNCTIONS ====================

// Authenticate user by username and password (returns user without security verification)
export async function authenticateUserByUsername(username: string, password: string): Promise<{ user: SessionUser; needsSecurityKey: boolean } | null> {
  const user = await db.user.findUnique({
    where: { username }
  })
  
  if (!user) return null
  
  const isValid = await verifyPassword(password, user.password)
  if (!isValid) return null
  
  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
      role: user.role,
      securityVerified: false,
    },
    needsSecurityKey: true  // Always require security key
  }
}

// Verify security key for user
export async function verifyUserSecurityKey(userId: string, securityKey: string): Promise<SessionUser | null> {
  const user = await db.user.findUnique({
    where: { id: userId }
  })
  
  if (!user) return null
  
  const isValid = verifySecurityKey(securityKey, user.securityKey)
  if (!isValid) return null
  
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
    role: user.role,
    securityVerified: true,
  }
}

// Legacy: Authenticate user by email and password
export async function authenticateUser(email: string, password: string): Promise<SessionUser | null> {
  const user = await db.user.findUnique({
    where: { email }
  })
  
  if (!user) return null
  
  const isValid = await verifyPassword(password, user.password)
  if (!isValid) return null
  
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
    role: user.role,
  }
}

// Check if username exists
export async function usernameExists(username: string): Promise<boolean> {
  const user = await db.user.findUnique({
    where: { username }
  })
  return !!user
}

// Check if email exists
export async function emailExists(email: string): Promise<boolean> {
  if (!email) return false
  const user = await db.user.findUnique({
    where: { email }
  })
  return !!user
}

// Starting Chronos balance for new users
export const STARTING_CHRONOS = 100

// Create new user with username only (no email required)
export async function createUserWithUsername(
  username: string, 
  password: string,
  email?: string
): Promise<{ user: SessionUser; securityKey: string }> {
  const hashedPassword = await hashPassword(password)
  const securityKey = generateSecurityKey()
  const hashedSecurityKey = hashSecurityKey(securityKey)
  
  const user = await db.user.create({
    data: {
      email: email || null,
      username,
      password: hashedPassword,
      securityKey: hashedSecurityKey,
      chronos: STARTING_CHRONOS, // Give new users starting Chronos
    }
  })
  
  // Record the starting bonus as a transaction
  await db.chronosTransaction.create({
    data: {
      userId: user.id,
      amount: STARTING_CHRONOS,
      balance: STARTING_CHRONOS,
      type: 'bonus',
      category: 'welcome',
      description: 'Welcome bonus for new users',
    }
  })
  
  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
      role: user.role,
    },
    securityKey,  // Return the plain key to show ONCE
  }
}

// Legacy: Create new user with email
export async function createUser(email: string, username: string, password: string): Promise<SessionUser> {
  const hashedPassword = await hashPassword(password)
  const securityKey = generateSecurityKey()
  const hashedSecurityKey = hashSecurityKey(securityKey)
  
  const user = await db.user.create({
    data: {
      email,
      username,
      password: hashedPassword,
      securityKey: hashedSecurityKey,
      chronos: STARTING_CHRONOS, // Give new users starting Chronos
    }
  })
  
  // Record the starting bonus as a transaction
  await db.chronosTransaction.create({
    data: {
      userId: user.id,
      amount: STARTING_CHRONOS,
      balance: STARTING_CHRONOS,
      type: 'bonus',
      category: 'welcome',
      description: 'Welcome bonus for new users',
    }
  })
  
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
    role: user.role,
  }
}
