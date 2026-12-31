const MAX_LENGTHS = {
  name: 120,
  phone: 40,
  email: 254,
  service: 120,
  message: 3000,
}

function getConfiguration() {
  const read = (name) => (process.env[name] || '').trim()
  const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']
  const optional = [
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'NOTIFICATION_EMAIL',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'TWILIO_ACCOUNT_SID',
    'TWILIO_AUTH_TOKEN',
    'TWILIO_FROM_NUMBER',
    'NOTIFICATION_PHONE',
  ]

  if (required.some((name) => !read(name))) {
    return { ok: false }
  }

  return {
    ok: true,
    values: Object.fromEntries([...required, ...optional].map((name) => [name, read(name)])),
  }
}

// Les nouvelles clés Supabase (sb_secret_...) vont uniquement dans l'en-tête apikey.
function supabaseHeaders(key) {
  return key.startsWith('eyJ')
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key }
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return ''
  const cleaned = value.trim().replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
  return cleaned.length <= maxLength ? cleaned : ''
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

function validateSubmission(body) {
  if (body.privacyNoticeAcknowledged !== true) {
    return {
      ok: false,
      error: 'Veuillez lire et confirmer l’avis de confidentialité avant l’envoi.',
    }
  }

  const submission = {
    name: cleanText(body.name, MAX_LENGTHS.name),
    phone: cleanText(body.phone, MAX_LENGTHS.phone),
    email: cleanText(body.email, MAX_LENGTHS.email),
    service: cleanText(body.service, MAX_LENGTHS.service),
    message: cleanText(body.message, MAX_LENGTHS.message),
    privacy_notice_acknowledged_at: new Date().toISOString(),
  }

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.email)
  const validPhone = /^[+()\d.\-\s]{7,40}$/.test(submission.phone)
  const validMessage = typeof body.message !== 'string' || body.message.length <= MAX_LENGTHS.message

  if (!submission.name || !validEmail || !validPhone || !submission.service || !validMessage) {
    return { ok: false, error: 'Vérifie les champs obligatoires du formulaire.' }
  }

  return { ok: true, submission }
}

async function createSubmission(body) {
  const validation = validateSubmission(body)
  if (!validation.ok) {
    return { ok: false, status: 400, error: validation.error }
  }

  const configuration = getConfiguration()
  if (!configuration.ok) {
    console.error('Submission service is missing required environment configuration.')
    return {
      ok: false,
      status: 503,
      error: 'Le formulaire est temporairement indisponible. Réessaie plus tard ou appelle-nous.',
    }
  }

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = configuration.values
  let databaseResponse

  try {
    databaseResponse = await fetch(
      `${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/submissions`,
      {
        method: 'POST',
        headers: {
          ...supabaseHeaders(SUPABASE_SERVICE_ROLE_KEY),
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(validation.submission),
      },
    )
  } catch {
    console.error('Could not reach the submissions database.')
    return {
      ok: false,
      status: 502,
      error: 'La demande n’a pas pu être enregistrée. Réessaie dans quelques instants.',
    }
  }

  if (!databaseResponse.ok) {
    console.error(`Database rejected submission with status ${databaseResponse.status}.`)
    return {
      ok: false,
      status: 502,
      error: 'La demande n’a pas pu être enregistrée. Réessaie dans quelques instants.',
    }
  }

  let rows
  try {
    rows = await databaseResponse.json()
  } catch {
    console.error('Database returned an invalid submission response.')
    return {
      ok: false,
      status: 502,
      error: 'La demande n’a pas pu être confirmée. Réessaie dans quelques instants.',
    }
  }

  if (!Array.isArray(rows) || !rows[0] || !rows[0].id) {
    console.error('Database did not return the saved submission.')
    return {
      ok: false,
      status: 502,
      error: 'La demande n’a pas pu être confirmée. Réessaie dans quelques instants.',
    }
  }

  return {
    ok: true,
    submission: { ...validation.submission, id: rows[0].id },
    configuration: configuration.values,
  }
}

async function sendEmail(submission, configuration) {
  if (!configuration.RESEND_API_KEY || !configuration.EMAIL_FROM || !configuration.NOTIFICATION_EMAIL) {
    const missing = ['RESEND_API_KEY', 'EMAIL_FROM', 'NOTIFICATION_EMAIL']
      .filter((name) => !configuration[name])
    console.error('Email notification is not configured.', { missing })
    return { ok: false }
  }

  const message = [
    'Nouvelle demande de soumission',
    '',
    `Nom : ${submission.name}`,
    `Téléphone : ${submission.phone}`,
    `Courriel : ${submission.email}`,
    `Service : ${submission.service}`,
    '',
    'Détails :',
    submission.message || 'Aucun détail fourni.',
  ].join('\n')

  const html = [
    '<h1>Nouvelle demande de soumission</h1>',
    `<p><strong>Nom :</strong> ${escapeHtml(submission.name)}</p>`,
    `<p><strong>Téléphone :</strong> ${escapeHtml(submission.phone)}</p>`,
    `<p><strong>Courriel :</strong> ${escapeHtml(submission.email)}</p>`,
    `<p><strong>Service :</strong> ${escapeHtml(submission.service)}</p>`,
    `<p><strong>Détails :</strong><br>${escapeHtml(submission.message || 'Aucun détail fourni.').replace(/\n/g, '<br>')}</p>`,
  ].join('')

  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${configuration.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: configuration.EMAIL_FROM,
        to: [configuration.NOTIFICATION_EMAIL],
        reply_to: submission.email,
        subject: `Nouvelle soumission — ${submission.service}`,
        text: message,
        html,
      }),
    })

    if (!result.ok) {
      let providerError
      try {
        const responseBody = await result.text()
        const parsed = JSON.parse(responseBody)
        providerError = [parsed.name, parsed.message]
          .filter((value) => typeof value === 'string')
          .join(': ')
      } catch (error) {
        console.error('Could not read email provider error details.', {
          status: result.status,
          error: error instanceof Error ? error.message : String(error),
        })
      }

      console.error('Email provider rejected notification.', {
        status: result.status,
        error: providerError
          ? providerError.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email redacted]').slice(0, 500)
          : undefined,
      })
      return { ok: false }
    }

    return { ok: true }
  } catch {
    console.error('Could not reach the email provider.')
    return { ok: false }
  }
}

async function sendTelegram(submission, configuration) {
  const text = [
    'Nouvelle demande de soumission',
    `Nom : ${submission.name}`,
    `Téléphone : ${submission.phone}`,
    `Service : ${submission.service}`,
  ].join('\n')

  try {
    const result = await fetch(
      `https://api.telegram.org/bot${configuration.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: configuration.TELEGRAM_CHAT_ID, text }),
      },
    )

    if (!result.ok) {
      console.error(`Telegram rejected notification with status ${result.status}.`)
      return { ok: false }
    }

    return { ok: true }
  } catch {
    console.error('Could not reach Telegram.')
    return { ok: false }
  }
}

async function sendSms(submission, configuration) {
  if (
    !configuration.TWILIO_ACCOUNT_SID || !configuration.TWILIO_AUTH_TOKEN
    || !configuration.TWILIO_FROM_NUMBER || !configuration.NOTIFICATION_PHONE
  ) {
    console.error('SMS notification is not configured.')
    return { ok: false }
  }

  const auth = Buffer.from(
    `${configuration.TWILIO_ACCOUNT_SID}:${configuration.TWILIO_AUTH_TOKEN}`,
  ).toString('base64')
  const body = `Nouvelle demande de ${submission.name} (${submission.service}). Consultez votre courriel pour les détails.`
  const form = new URLSearchParams({
    To: configuration.NOTIFICATION_PHONE,
    From: configuration.TWILIO_FROM_NUMBER,
    Body: body.slice(0, 300),
  })

  try {
    const result = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(configuration.TWILIO_ACCOUNT_SID)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
      },
    )

    if (!result.ok) {
      console.error(`SMS provider rejected notification with status ${result.status}.`)
      return { ok: false }
    }

    return { ok: true }
  } catch {
    console.error('Could not reach the SMS provider.')
    return { ok: false }
  }
}

async function sendNotifications(submission) {
  const configuration = getConfiguration()
  if (!configuration.ok) {
    return { email: { ok: false }, sms: { ok: false } }
  }

  const [email, sms] = await Promise.all([
    sendEmail(submission, configuration.values),
    // Alerte téléphone : Telegram s'il est configuré, sinon SMS Twilio.
    configuration.values.TELEGRAM_BOT_TOKEN && configuration.values.TELEGRAM_CHAT_ID
      ? sendTelegram(submission, configuration.values)
      : sendSms(submission, configuration.values),
  ])
  return { email, sms }
}

async function updateNotificationStatuses(submissionId, notifications) {
  const configuration = getConfiguration()
  if (!configuration.ok) return { ok: false }

  try {
    const result = await fetch(
      `${configuration.values.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/submissions?id=eq.${encodeURIComponent(submissionId)}`,
      {
        method: 'PATCH',
        headers: {
          ...supabaseHeaders(configuration.values.SUPABASE_SERVICE_ROLE_KEY),
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          email_status: notifications.email.ok ? 'sent' : 'failed',
          sms_status: notifications.sms.ok ? 'sent' : 'failed',
        }),
      },
    )

    if (!result.ok) {
      console.error(`Database could not save notification statuses (${result.status}).`)
      return { ok: false }
    }

    return { ok: true }
  } catch {
    console.error('Could not save notification statuses.')
    return { ok: false }
  }
}

module.exports = {
  createSubmission,
  sendNotifications,
  updateNotificationStatuses,
}
