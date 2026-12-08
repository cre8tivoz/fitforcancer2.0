/**
 * Size limits for one Athena request. The server (api/gemini.ts) rejects
 * anything over these, and the app checks them before sending so one long
 * message can never block the rest of the conversation.
 */
export const ATHENA_MAX_HISTORY_MESSAGES = 32;
export const ATHENA_MAX_MESSAGE_CHARS = 8000;
export const ATHENA_MAX_TOTAL_CHARS = 60000;
