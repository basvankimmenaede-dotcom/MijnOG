import { createClient } from '@supabase/supabase-js'
import { testBoxscore } from '../../../../lib/boxscore-test.mjs'

export const runtime = 'nodejs'
export const maxDuration = 45

const reply = (data, status) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
})

// Read-only diagnostic. Explicit POST to avoid triggering outbound requests on
// page prefetches. Follow the existing MijnOG admin members authorization model.
export async function POST(request) {
  try {
    const header = request.headers.get('authorization') || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (!token) return reply({ error: 'Niet ingelogd.' }, 401)
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key || !serviceKey) return reply({ error: 'Serverconfiguratie ontbreekt.' }, 500)
    const auth = { persistSession: false, autoRefreshToken: false }
    const client = createClient(url, key, { auth })
    const { data, error } = await client.auth.getUser(token)
    if (error || !data?.user) return reply({ error: 'Sessie is niet geldig.' }, 401)
    const service = createClient(url, serviceKey, { auth })
    const { data: profile, error: profileError } = await service.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
    if (profileError) return reply({ error: 'Beheerdersrechten konden niet worden gecontroleerd.' }, 500)
    if (profile?.role !== 'admin') return reply({ error: 'Alleen een clubbeheerder kan de test uitvoeren.' }, 403)
    const result = await testBoxscore()
    return reply(result, result.ok ? 200 : 502)
  } catch {
    return reply({ error: 'De verbindingstest kon niet worden uitgevoerd.' }, 500)
  }
}
