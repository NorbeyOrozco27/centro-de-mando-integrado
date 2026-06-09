import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://sgupbhemdlcavoehzfzy.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNndXBiaGVtZGxjYXZvZWh6Znp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0ODE1MTYsImV4cCI6MjA5MTA1NzUxNn0.yld1gtotgasY5ORC5EyETooZElQ37q3zkI2p_R7iaes';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
