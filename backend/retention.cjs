async function purgeExpiredSubmissions() {
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Submission retention is missing Supabase configuration.')
    return { ok: false, status: 503 }
  }

  const cutoff = new Date()
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1)

  const endpoint = new URL(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/submissions`)
  endpoint.searchParams.set('created_at', `lt.${cutoff.toISOString()}`)

  try {
    const result = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'return=minimal',
      },
    })

    if (!result.ok) {
      console.error(`Supabase rejected expired submission cleanup (${result.status}).`)
      return { ok: false, status: 502 }
    }

    return { ok: true }
  } catch {
    console.error('Could not reach Supabase for expired submission cleanup.')
    return { ok: false, status: 502 }
  }
}

module.exports = { purgeExpiredSubmissions }
