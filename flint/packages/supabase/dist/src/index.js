import { createClient } from '@supabase/supabase-js';
// Lazy initialization - client is created on first access
let supabaseInstance = null;
let supabaseAdminInstance = null;
let isInitialized = false;
function getSupabaseUrl() {
    if (typeof process !== 'undefined' && process.env) {
        return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
    }
    return '';
}
function getSupabaseAnonKey() {
    if (typeof process !== 'undefined' && process.env) {
        return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
    }
    return '';
}
function getSupabaseServiceKey() {
    if (typeof process !== 'undefined' && process.env) {
        return process.env.SUPABASE_SERVICE_KEY || '';
    }
    return '';
}
// Create Supabase client (lazy initialization)
// This function always returns a valid client (possibly a mock if not configured)
function getSupabaseClient() {
    if (!supabaseInstance && !isInitialized) {
        const url = getSupabaseUrl();
        const key = getSupabaseAnonKey();
        if (!url || !key) {
            console.warn('Supabase client not initialized: missing URL or key');
            console.warn('NEXT_PUBLIC_SUPABASE_URL:', url ? 'set' : 'missing');
            console.warn('NEXT_PUBLIC_SUPABASE_ANON_KEY:', key ? 'set' : 'missing');
            // Return a minimal mock client that throws on use
            supabaseInstance = {
                auth: {
                    getUser: async () => ({ data: { user: null }, error: new Error('Supabase not configured') }),
                    getSession: async () => ({ data: { session: null }, error: new Error('Supabase not configured') }),
                    onAuthStateChange: () => ({ data: { subscription: null } }),
                    signOut: async () => ({ error: new Error('Supabase not configured') }),
                },
                from: (table) => ({
                    select: (columns) => ({
                        eq: (column, value) => ({
                            single: () => Promise.resolve({ data: null, error: new Error('Supabase not configured') }),
                        }),
                    }),
                }),
                rpc: (fn, params) => Promise.resolve({ data: null, error: new Error('Supabase not configured') }),
            };
        }
        else {
            supabaseInstance = createClient(url, key, {
                auth: {
                    autoRefreshToken: true,
                    persistSession: true,
                },
            });
        }
        isInitialized = true;
    }
    return supabaseInstance;
}
// Server-side client with service key for admin operations
function getSupabaseAdminClient() {
    if (!supabaseAdminInstance && !isInitialized) {
        const url = getSupabaseUrl();
        const key = getSupabaseServiceKey();
        if (url && key) {
            supabaseAdminInstance = createClient(url, key, {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false,
                },
            });
        }
        else {
            supabaseAdminInstance = null;
        }
        isInitialized = true;
    }
    return supabaseAdminInstance;
}
// Export the client - will be initialized on first access
export const supabase = getSupabaseClient();
// Server-side client with service key for admin operations
export const supabaseAdmin = getSupabaseAdminClient();
// Helper function to get current user
export async function getCurrentUser() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user)
        return null;
    return user;
}
// Helper function to check if user has specific role
export async function hasRole(role) {
    const user = await getCurrentUser();
    if (!user)
        return false;
    // Get user role from profiles table
    const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
    return (profile === null || profile === void 0 ? void 0 : profile.role) === role;
}
// Helper function to get current user's role
export async function getUserRole() {
    const user = await getCurrentUser();
    if (!user)
        return null;
    const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
    return (profile === null || profile === void 0 ? void 0 : profile.role) || null;
}
