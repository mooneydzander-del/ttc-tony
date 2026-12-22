/**
 * Default wording (EN/ES) for every automatic message. The Manager can
 * change any of them (app.message_templates overrides by key).
 *
 * Tokens: {name} {first} {date} {time} {total} {deposit} {amount} {balance}
 * {due} {no} {event} {message} {portal_link} {policy}
 * {portal_link} stays a placeholder until the moment of sending, so no
 * working private link is ever stored.
 */
export interface Text { en: string; es: string }
export interface Template { audience: 'customer' | 'team'; topic: Topic; subject: Text; body: Text; sms?: Text; link?: string }
export const TOPICS = ['requests', 'quotes', 'bookings', 'payments', 'messages', 'reminders', 'account', 'marketing'] as const;
export type Topic = (typeof TOPICS)[number];

const c = (topic: Topic, subject: Text, body: Text, sms?: Text): Template => ({ audience: 'customer', topic, subject, body, sms });
const t = (topic: Topic, subject: Text, body: Text, link: string): Template => ({ audience: 'team', topic, subject, body, link });

export const TEMPLATES = {
  'customer.request_received': c('requests',
    { en: 'We got your event request', es: 'Recibimos tu solicitud' },
    { en: 'Hi {first},\n\nThanks for your request for {date}. Tony reviews every event personally and will prepare your quote.\n\nYour request number is {no}. You can follow it, add details or send a message here:\n{portal_link}\n\nYour date is not reserved yet. It is reserved once you accept your quote and pay the deposit.',
      es: 'Hola {first}:\n\nGracias por tu solicitud para el {date}. Tony revisa cada evento personalmente y preparará tu cotización.\n\nTu número de solicitud es {no}. Aquí puedes ver su estado, agregar detalles o enviar un mensaje:\n{portal_link}\n\nTu fecha todavía no está apartada. Se aparta cuando aceptas la cotización y pagas el depósito.' },
    { en: 'TC Tacos Catering: we got your request {no} for {date}. Follow it here: {portal_link}', es: 'TC Tacos Catering: recibimos tu solicitud {no} para el {date}. Síguela aquí: {portal_link}' }),
  'customer.instant_booking': c('bookings',
    { en: 'Your date is held: finish your booking', es: 'Tu fecha está apartada: termina tu reserva' },
    { en: 'Hi {first},\n\nGreat news: {date} is held for your event. Your total is {total}.\n\nSign the agreement and pay the {deposit} deposit here to lock in your date:\n{portal_link}\n\nThe hold is temporary. Your booking is confirmed the moment your deposit goes through.',
      es: 'Hola {first}:\n\nBuenas noticias: el {date} está apartado para tu evento. Tu total es {total}.\n\nFirma el acuerdo y paga el depósito de {deposit} aquí para asegurar tu fecha:\n{portal_link}\n\nEl apartado es temporal. Tu reserva queda confirmada en cuanto se procesa tu depósito.' },
    { en: 'TC Tacos Catering: {date} is held for you. Sign and pay the {deposit} deposit to lock it in: {portal_link}', es: 'TC Tacos Catering: el {date} está apartado para ti. Firma y paga el depósito de {deposit} para asegurarlo: {portal_link}' }),
  'customer.portal_link': c('account',
    { en: 'Your private TC Tacos link', es: 'Tu enlace privado de TC Tacos' },
    { en: 'Hi {first},\n\nOpen your events, quotes and messages here:\n{portal_link}\n\nThe link is private and works for 7 days. If you did not ask for it, you can ignore this email.',
      es: 'Hola {first}:\n\nAbre tus eventos, cotizaciones y mensajes aquí:\n{portal_link}\n\nEl enlace es privado y funciona por 7 días. Si no lo pediste, puedes ignorar este correo.' }),
  'customer.quote_sent': c('quotes',
    { en: 'Your catering quote for {date}', es: 'Tu cotización de catering para el {date}' },
    { en: 'Hi {first},\n\nYour quote is ready. The total is {total}, and a {deposit} deposit reserves your date.\n\n{message}\n\nSee every detail, accept it and reserve your date here:\n{portal_link}',
      es: 'Hola {first}:\n\nTu cotización está lista. El total es {total}, y un depósito de {deposit} aparta tu fecha.\n\n{message}\n\nMira todos los detalles, acéptala y aparta tu fecha aquí:\n{portal_link}' },
    { en: 'TC Tacos Catering: your quote for {date} is ready: {portal_link}', es: 'TC Tacos Catering: tu cotización para el {date} está lista: {portal_link}' }),
  'customer.payment_received': c('payments',
    { en: 'Payment received: {amount}', es: 'Pago recibido: {amount}' },
    { en: 'Hi {first},\n\nWe received your payment of {amount} for booking {no} ({date}). Remaining balance: {balance}.\n\nYour receipt and booking are here:\n{portal_link}',
      es: 'Hola {first}:\n\nRecibimos tu pago de {amount} para la reserva {no} ({date}). Saldo restante: {balance}.\n\nTu recibo y tu reserva están aquí:\n{portal_link}' }),
  'customer.payment_failed': c('payments',
    { en: 'Your payment did not go through', es: 'Tu pago no se completó' },
    { en: 'Hi {first},\n\nYour payment of {amount} for {date} did not go through, so nothing was charged. You can try again here:\n{portal_link}',
      es: 'Hola {first}:\n\nTu pago de {amount} para el {date} no se completó, así que no se cobró nada. Puedes intentarlo de nuevo aquí:\n{portal_link}' }),
  'customer.booking_confirmed': c('bookings',
    { en: 'Confirmed: TC Tacos on {date}', es: 'Confirmado: TC Tacos el {date}' },
    { en: 'Hi {first},\n\nYour date is reserved. TC Tacos will be at your event on {date} at {time}.\n\nBooking {no}. Total {total}, paid so far {amount}, remaining {balance}.\n\nEverything about your event is here:\n{portal_link}',
      es: 'Hola {first}:\n\nTu fecha está apartada. TC Tacos estará en tu evento el {date} a las {time}.\n\nReserva {no}. Total {total}, pagado hasta ahora {amount}, restante {balance}.\n\nTodo sobre tu evento está aquí:\n{portal_link}' },
    { en: 'TC Tacos Catering: your date is reserved! {date}, {time}. Details: {portal_link}', es: 'TC Tacos Catering: ¡tu fecha está apartada! {date}, {time}. Detalles: {portal_link}' }),
  'customer.booking_rescheduled': c('bookings',
    { en: 'Your event has a new date: {date}', es: 'Tu evento tiene nueva fecha: {date}' },
    { en: 'Hi {first},\n\nBooking {no} is now on {date} at {time}.\n\nDetails:\n{portal_link}', es: 'Hola {first}:\n\nLa reserva {no} ahora es el {date} a las {time}.\n\nDetalles:\n{portal_link}' }),
  'customer.booking_cancelled': c('bookings',
    { en: 'Booking {no} is cancelled', es: 'La reserva {no} está cancelada' },
    { en: 'Hi {first},\n\nBooking {no} for {date} has been cancelled. If you have questions, reply here:\n{portal_link}', es: 'Hola {first}:\n\nLa reserva {no} para el {date} fue cancelada. Si tienes preguntas, responde aquí:\n{portal_link}' }),
  'customer.payment_refunded': c('payments',
    { en: 'Refund of {amount}', es: 'Reembolso de {amount}' },
    { en: 'Hi {first},\n\nWe refunded {amount} for booking {no}. Your bank decides when it appears on your statement.\n\n{portal_link}', es: 'Hola {first}:\n\nReembolsamos {amount} de la reserva {no}. Tu banco decide cuándo aparece en tu estado de cuenta.\n\n{portal_link}' }),
  'customer.message': c('messages',
    { en: 'New message from TC Tacos', es: 'Nuevo mensaje de TC Tacos' },
    { en: 'Hi {first},\n\n{message}\n\nReply here:\n{portal_link}', es: 'Hola {first}:\n\n{message}\n\nResponde aquí:\n{portal_link}' }),
  'customer.event_reminder': c('reminders',
    { en: 'Your event is coming up: {date}', es: 'Tu evento se acerca: {date}' },
    { en: 'Hi {first},\n\nA reminder that TC Tacos will be at your event on {date} at {time}. Please check that the address and guest count are still right:\n{portal_link}',
      es: 'Hola {first}:\n\nTe recordamos que TC Tacos estará en tu evento el {date} a las {time}. Revisa que la dirección y el número de invitados sigan siendo correctos:\n{portal_link}' },
    { en: 'TC Tacos Catering: see you {date} at {time}. Check your details: {portal_link}', es: 'TC Tacos Catering: nos vemos el {date} a las {time}. Revisa tus detalles: {portal_link}' }),
  'customer.balance_reminder': c('payments',
    { en: 'Balance due {due}: {balance}', es: 'Saldo a pagar el {due}: {balance}' },
    { en: 'Hi {first},\n\nThe remaining balance for booking {no} is {balance}, due {due}.\n\n{portal_link}', es: 'Hola {first}:\n\nEl saldo restante de la reserva {no} es {balance}, con fecha límite {due}.\n\n{portal_link}' }),
  'customer.thank_you': c('reminders',
    { en: 'Thank you from TC Tacos', es: 'Gracias de parte de TC Tacos' },
    { en: 'Hi {first},\n\nThank you for having TC Tacos at your event. If anything could have been better, tell Tony here:\n{portal_link}', es: 'Hola {first}:\n\nGracias por invitar a TC Tacos a tu evento. Si algo pudo haber sido mejor, díselo a Tony aquí:\n{portal_link}' }),

  'team.request_received': t('requests', { en: 'New request: {date}', es: 'Nueva solicitud: {date}' }, { en: '{name} · {event} · request {no}', es: '{name} · {event} · solicitud {no}' }, '/manager#/requests/{request}'),
  'team.quote_accepted': t('quotes', { en: 'Quote accepted: {date}', es: 'Cotización aceptada: {date}' }, { en: '{name} accepted {total}. Waiting for the deposit.', es: '{name} aceptó {total}. Falta el depósito.' }, '/manager#/bookings/{booking}'),
  'team.quote_declined': t('quotes', { en: 'Quote declined: {date}', es: 'Cotización rechazada: {date}' }, { en: '{name} declined the quote. {message}', es: '{name} rechazó la cotización. {message}' }, '/manager#/requests/{request}'),
  'team.booking_confirmed': t('bookings', { en: 'Booked: {date}, {time}', es: 'Reservado: {date}, {time}' }, { en: '{name} paid {amount}. The date is reserved.', es: '{name} pagó {amount}. La fecha está apartada.' }, '/manager#/bookings/{booking}'),
  'team.booking_attention': t('bookings', { en: 'Needs you: booking {no}', es: 'Te necesita: reserva {no}' }, { en: '{message}', es: '{message}' }, '/manager#/bookings/{booking}'),
  'team.payment_failed': t('payments', { en: 'Payment failed: {amount}', es: 'Pago fallido: {amount}' }, { en: '{name} · {date}', es: '{name} · {date}' }, '/manager#/bookings/{booking}'),
  'team.payment_received': t('payments', { en: 'Payment received: {amount}', es: 'Pago recibido: {amount}' }, { en: '{name} · {date} · remaining {balance}', es: '{name} · {date} · restante {balance}' }, '/manager#/bookings/{booking}'),
  'team.message_received': t('messages', { en: 'Message from {name}', es: 'Mensaje de {name}' }, { en: '{message}', es: '{message}' }, '/manager#/messages/{customer}'),
  'team.weekly_report': t('reminders', { en: 'Your week: {received} received', es: 'Tu semana: {received} recibidos' }, { en: 'Requests {requests}, quotes sent {quotes}, dates booked {booked}, cancelled {cancelled}. Still to collect: {outstanding}.', es: 'Solicitudes {requests}, cotizaciones enviadas {quotes}, fechas reservadas {booked}, canceladas {cancelled}. Por cobrar: {outstanding}.' }, '/manager#/reports'),
  'team.automation_alert': t('account', { en: 'Automatic messages need a look', es: 'Los mensajes automáticos necesitan revisión' }, { en: '{message}', es: '{message}' }, '/manager#/sent'),
} as const satisfies Record<string, Template>;
export type TemplateKey = keyof typeof TEMPLATES;

export const render = (text: string, data: Record<string, string>): string =>
  text.replace(/\{([a-z_]+)\}/g, (all, k: string) => (k === 'portal_link' ? all : data[k] ?? '')).replace(/\n{3,}/g, '\n\n').trim();
