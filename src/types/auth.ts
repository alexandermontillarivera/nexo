export interface AuthUser {
	id: number
	email: string
	name: string
	mustChangePassword: boolean
}
export interface AuthResult {
	user: AuthUser
	token: string
	expiresAt: Date
}
