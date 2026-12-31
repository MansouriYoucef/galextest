const { timingSafeEqual } = require('node:crypto')
const { purgeExpiredSubmissions } = require('../../backend/retention.cjs')

module.exports = async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    return response.status(405).json({ ok: false, error: 'Méthode non autorisée.' })
  }

  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('Submission retention is missing its cron secret.')
    return response.status(503).json({ ok: false, error: 'Service indisponible.' })
  }

  const expected = Buffer.from(`Bearer ${secret}`)
  const provided = Buffer.from(request.headers.authorization || '')
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return response.status(401).json({ ok: false, error: 'Non autorisé.' })
  }

  const result = await purgeExpiredSubmissions()
  if (!result.ok) {
    return response.status(result.status).json({ ok: false, error: 'Nettoyage impossible.' })
  }

  return response.status(200).json({ ok: true })
}
