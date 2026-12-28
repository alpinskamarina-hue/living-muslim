// The short letter to someone who asked for a code and never came in (28.12.2026, mockup /mnt/project-files/mail-safe).
// Plain JS, shared by the server that sends it (api/_mailwatch.js) and the Штаб that shows it before «Отправить».
export function missedLetter(en) {
  return en ? {
    subject: 'Living Muslim: did the code reach you?', hi: 'Assalamu alaikum!',
    p: ['A sign-in code for Living Muslim was requested for this email, but the sign-in was not finished.', 'The email with the code may be in Spam. A code lives for 10 minutes, so ask for a new one and use the latest email. Signing in with Google works without a code.'],
    btn: 'Try again', end: 'If something did not work, just reply to this email. If it was not you, you do not need to do anything: we will not write about this again.',
  } : {
    subject: 'Living Muslim: код дошёл до тебя?', hi: 'Ассаляму алейкум!',
    p: ['На эту почту запрашивали код для входа в Living Muslim, но вход не завершён.', 'Письмо с кодом могло попасть в «Спам». Код действует 10 минут, поэтому запроси новый и возьми его из последнего письма. А через Google можно войти без кода.'],
    btn: 'Войти ещё раз', end: 'Если что-то не получилось, просто ответь на это письмо. Если это был кто-то другой, ничего делать не нужно: больше об этом не напишем.',
  };
}
