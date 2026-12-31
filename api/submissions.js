const {
  createSubmission,
  sendNotifications,
  updateNotificationStatuses,
} = require('../backend/submissions.cjs')

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return response.status(405).json({ ok: false, error: 'Méthode non autorisée.' })
  }

  const body = request.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return response.status(400).json({ ok: false, error: 'Données invalides.' })
  }

  if (typeof body.website === 'string' && body.website.trim()) {
    return response.status(400).json({ ok: false, error: 'Données invalides.' })
  }

  try {
    const result = await createSubmission(body)
    if (!result.ok) {
      return response.status(result.status).json({ ok: false, error: result.error })
    }

    const notifications = await sendNotifications(result.submission)
    const updateResult = await updateNotificationStatuses(result.submission.id, notifications)
    if (!updateResult.ok) {
      console.error('Could not update notification status for submission.')
    }

    return response.status(201).json({
      ok: true,
      notifications: {
        email: notifications.email.ok ? 'sent' : 'failed',
        sms: notifications.sms.ok ? 'sent' : 'failed',
      },
    })
  } catch (error) {
    console.error('Submission request failed unexpectedly.', {
      error: error instanceof Error ? error.message : String(error),
    })
    return response.status(500).json({
      ok: false,
      error: 'Une erreur est survenue pendant le traitement. Réessaie plus tard.',
    })
  }
}
