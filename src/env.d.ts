declare namespace App {
	interface Locals {
		user: import("@/types/auth").AuthUser | null
		logistics: import("@/types/logistics").LogisticsData | null
		databaseError: string | null
	}
}
