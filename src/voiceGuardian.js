const SENSITIVE_ACTIONS = new Set(['dial', 'sms', 'open_settings', 'set_alarm', 'set_timer']);
const DEVICE_ACTIONS = new Set(['dial', 'sms', 'open_app', 'open_url', 'open_settings', 'set_alarm', 'set_timer']);

function normalizeTranscript(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[।!?.,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Repeated-transcript protection; this is not biometric speaker identification. */
function createEchoGuard(options = {}) {
  const windowMs = Math.max(250, Number(options.windowMs) || 2200);
  let lastTranscript = '';
  let lastAcceptedAt = 0;
  return {
    accept(transcript, now = Date.now()) {
      const normalized = normalizeTranscript(transcript);
      if (!normalized) return false;
      const duplicate = normalized === lastTranscript && now - lastAcceptedAt < windowMs;
      if (duplicate) {
        lastAcceptedAt = now;
        return false;
      }
      lastTranscript = normalized;
      lastAcceptedAt = now;
      return true;
    },
    reset() { lastTranscript = ''; lastAcceptedAt = 0; }
  };
}

/**
 * Speech-to-text alone cannot reliably identify a speaker.
 * Keep all device actions behind a visible, user-operated confirmation.
 */
function getVoiceGuardianPolicy(action) {
  const type = String(action?.type || '');
  return {
    isDeviceAction: DEVICE_ACTIONS.has(type),
    isSensitive: SENSITIVE_ACTIONS.has(type),
    requiresUserConfirmation: DEVICE_ACTIONS.has(type),
    biometricSpeakerVerificationAvailable: false
  };
}

module.exports = { createEchoGuard, normalizeTranscript, getVoiceGuardianPolicy };
