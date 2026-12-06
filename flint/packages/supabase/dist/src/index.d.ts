import type { SupabaseClient, Session, User } from '@supabase/supabase-js';
export declare const supabase: SupabaseClient<any, "public", "public", any, any>;
export declare const supabaseAdmin: SupabaseClient | null;
export type { Session, User };
export declare function getCurrentUser(): Promise<User | null>;
export declare function hasRole(role: 'customer' | 'agent' | 'admin'): Promise<boolean>;
export declare function getUserRole(): Promise<'customer' | 'agent' | 'admin' | null>;
//# sourceMappingURL=index.d.ts.map