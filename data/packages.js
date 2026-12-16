/* ============================================================
   TC TACOS — PACKAGE DATA   data/packages.js
   ------------------------------------------------------------
   Single source of truth for catering packages, the comparison
   table and add-ons. Rendered by packages-render.js on the
   homepage (#packages preview), /packages and the booking section.
   Shaped like future database records: swap this file for an API
   response with the same shape and the renderers keep working.

   Verification rules (CLAUDE.md):
   • Only verified starting prices: $1,000 / $2,000 / $3,000.
   • A starting price is never a final quote. Tony reviews every
     booking and confirms the total.
   • Never add per-person prices, guest limits, included quantities,
     service lengths or capabilities that TC Tacos hasn't confirmed.
     Use { type: 'quote' } ("Set in your quote") instead.
   • Add-ons are published only when `approved: true` AND confirmed
     by TC Tacos. Unapproved ideas must not be listed as services.
   ============================================================ */

/**
 * @typedef {{ en: string, es: string }} LocalizedText
 *
 * @typedef {Object} CateringPackage
 * @property {string} id               Stable slug (URLs, analytics, booking note)
 * @property {number} order
 * @property {LocalizedText} name      Configurable display name
 * @property {LocalizedText} idealFor  Who it suits (occasions only, no guest counts)
 * @property {number} startingPrice    Whole US dollars, "starting at"
 * @property {boolean} featured        Visual emphasis only (no "most popular" claim)
 *
 * @typedef {Object} ComparisonCell
 * @property {'check'|'text'|'quote'|'price'|'idealFor'} type
 * @property {LocalizedText} [text]
 *
 * @typedef {Object} ComparisonRow
 * @property {string} id
 * @property {LocalizedText} label
 * @property {LocalizedText} [note]
 * @property {ComparisonCell|Object<string, ComparisonCell>} cells
 *           One cell for every package, or a map keyed by package id
 *
 * @typedef {Object} AddOn
 * @property {string} id
 * @property {LocalizedText} name
 * @property {LocalizedText} description
 * @property {boolean} approved        Must be true (and confirmed) to be shown
 * @property {LocalizedText|null} priceNote  e.g. "Priced in your quote"; never invented
 *
 * @typedef {Object} LabeledText
 * @property {string} id
 * @property {LocalizedText} title
 * @property {LocalizedText} body
 */

window.TC_PACKAGES = {
  version: '2026-12-09',
  currency: 'USD',

  /** @type {CateringPackage[]} */
  packages: [
    { id: 'backyard-fiesta', order: 1, featured: false, startingPrice: 1000,
      name: { en: 'Backyard Fiesta', es: 'Fiesta en el Patio' },
      idealFor: { en: 'Backyard parties, family dinners and casual get-togethers.',
                  es: 'Fiestas en el patio, cenas familiares y reuniones casuales.' } },
    { id: 'grand-fiesta', order: 2, featured: true, startingPrice: 2000,
      name: { en: 'Grand Fiesta', es: 'Gran Fiesta' },
      idealFor: { en: 'Birthdays, company events, graduation parties and weekend celebrations.',
                  es: 'Cumpleaños, eventos de empresa, graduaciones y celebraciones de fin de semana.' } },
    { id: 'signature-celebration', order: 3, featured: false, startingPrice: 3000,
      name: { en: 'Signature Celebration', es: 'Celebración Signature' },
      idealFor: { en: 'Weddings, receptions, block parties and community events.',
                  es: 'Bodas, recepciones, fiestas de barrio y eventos comunitarios.' } }
  ],

  /** Verified, and true of every package. @type {LabeledText[]} */
  included: [
    { id: 'onsite',
      title: { en: 'Cooked fresh on-site', es: 'Cocinado fresco en el lugar' },
      body:  { en: 'We arrive with the food truck, cook at your event and serve your guests.',
               es: 'Llegamos con el food truck, cocinamos en tu evento y servimos a tus invitados.' } },
    { id: 'menu',
      title: { en: 'Your menu, your choice', es: 'Tu menú, a tu gusto' },
      body:  { en: 'Choose from our catering menu: tacos, quesadillas, quesabirria, taco boxes and sodas. Options can vary by event.',
               es: 'Elige de nuestro menú de catering: tacos, quesadillas, quesabirria, cajas de tacos y refrescos. Las opciones pueden variar según el evento.' } },
    { id: 'deposit',
      title: { en: '{deposit} reserves your date', es: '{deposit} apartan tu fecha' },
      body:  { en: 'A {deposit} deposit holds your date while your event details are reviewed.',
               es: 'Un depósito de {deposit} aparta tu fecha mientras se revisan los detalles de tu evento.' } },
    { id: 'review',
      title: { en: 'Reviewed by Tony', es: 'Revisado por Tony' },
      body:  { en: 'Tony reviews every booking and confirms your final total.',
               es: 'Tony revisa cada reserva y confirma tu total final.' } }
  ],

  /** Comparison table rows. @type {ComparisonRow[]} */
  comparison: [
    { id: 'price', label: { en: 'Starting price', es: 'Precio inicial' }, cells: { type: 'price' } },
    { id: 'idealFor', label: { en: 'Best suited for', es: 'Ideal para' }, cells: { type: 'idealFor' } },
    { id: 'onsite', label: { en: 'Cooked fresh on-site and served to your guests', es: 'Cocinado fresco en el lugar y servido a tus invitados' }, cells: { type: 'check' } },
    { id: 'menu', label: { en: 'Menu choices from our catering menu', es: 'Platillos de nuestro menú de catering' },
      note: { en: 'Options can vary by event.', es: 'Las opciones pueden variar según el evento.' }, cells: { type: 'check' } },
    { id: 'guests', label: { en: 'Guest count', es: 'Número de invitados' }, cells: { type: 'quote' } },
    { id: 'quantities', label: { en: 'Food quantities and service time', es: 'Cantidades de comida y tiempo de servicio' }, cells: { type: 'quote' } },
    { id: 'deposit', label: { en: '{deposit} deposit reserves your date', es: 'Depósito de {deposit} para apartar tu fecha' }, cells: { type: 'check' } },
    { id: 'final', label: { en: 'Final total', es: 'Total final' },
      cells: { type: 'text', text: { en: 'Confirmed by Tony', es: 'Confirmado por Tony' } } }
  ],

  /** What customers can tailor (verified booking flow). @type {LabeledText[]} */
  customization: [
    { id: 'dishes',
      title: { en: 'Pick your dishes', es: 'Elige tus platillos' },
      body:  { en: 'Mix tacos, quesadillas, quesabirria, taco boxes and sodas to suit your crowd.',
               es: 'Combina tacos, quesadillas, quesabirria, cajas de tacos y refrescos al gusto de tus invitados.' } },
    { id: 'details',
      title: { en: 'Share your event details', es: 'Comparte los detalles de tu evento' },
      body:  { en: 'Tell us your guest count, location and the kind of celebration you are planning.',
               es: 'Cuéntanos el número de invitados, la ubicación y el tipo de celebración que planeas.' } },
    { id: 'requests',
      title: { en: 'Ask about anything else', es: 'Pregunta por cualquier otra cosa' },
      body:  { en: 'Special requests or dietary needs? Add them to your booking notes or ask in our chat, and Tony will let you know what is possible.',
               es: '¿Peticiones especiales o necesidades alimentarias? Agrégalas a las notas de tu reserva o pregunta en el chat, y Tony te dirá qué es posible.' } }
  ],

  /** Factors that set the final price (verified). @type {LocalizedText[]} */
  priceFactors: [
    { en: 'Guest count', es: 'Número de invitados' },
    { en: 'Menu choices', es: 'Platillos elegidos' },
    { en: 'Event location', es: 'Ubicación del evento' },
    { en: 'Event details', es: 'Detalles del evento' }
  ],

  /** How to get a personalized quote (current booking flow). @type {LabeledText[]} */
  quoteSteps: [
    { id: 'date',
      title: { en: 'Pick your date', es: 'Elige tu fecha' },
      body:  { en: 'Choose an open date on our booking calendar.', es: 'Elige una fecha disponible en nuestro calendario.' } },
    { id: 'tell',
      title: { en: 'Tell us about your event', es: 'Cuéntanos sobre tu evento' },
      body:  { en: 'Your package, guest count, location and menu choices.', es: 'Tu paquete, número de invitados, ubicación y platillos.' } },
    { id: 'deposit',
      title: { en: 'Reserve with {deposit}', es: 'Aparta con {deposit}' },
      body:  { en: 'The deposit holds your date. It is not your final total.', es: 'El depósito aparta tu fecha. No es tu total final.' } },
    { id: 'confirm',
      title: { en: 'Get your confirmed quote', es: 'Recibe tu cotización confirmada' },
      body:  { en: 'Tony reviews your details and confirms your final total.', es: 'Tony revisa tus detalles y confirma tu total final.' } }
  ],

  /**
   * Catering upgrades. Shown only when approved by TC Tacos.
   * None are approved yet, so nothing is published.
   * @type {AddOn[]}
   */
  addons: []
};
