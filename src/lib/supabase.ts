import { createClient } from '@supabase/supabase-js';

// आपका नया Supabase Project URL और Publishable Key
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://wmthontidmwquyfdqwib.supabase.co';

const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_BAjnB_yeTgeFYu1pN21shQ_ab7wIfK4';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
